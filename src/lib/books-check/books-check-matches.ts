import { writeAuditEvent } from "@/lib/audit";
import { parseIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";
import { type EntryCounts, type EntryView, ENTRY_VIEWS, PAGE_SIZE, parseIds, requirePerson } from "@/lib/books-check/books-check-entries";
import { dec, toFixedString } from "@/lib/money/decimal";
import { JOURNAL_SOURCES_SQL, type JournalSource, journalSource, SOURCE_COLUMNS, SOURCE_JOINS, type SourceRow } from "@/lib/reports/journal-sources";
import { optionalString, requireOneOf } from "@/lib/validation";

/**
 * Books check, bank matches (BC11): each bank line matched to something in the
 * books, side by side: by an AI, or by anyone in the month. The amounts always agree, or Tohyee refuses the
 * match, so what's left to judge is whether it's the right one. A line
 * coded as new spending or income is an entry, not a match.
 */

/** Further apart than this and it may be another month's. */
const DAYS_APART = 10;

export type MatchToCheck = {
  reconciliationId: string;
  lineDate: string;
  bankText: string;
  amount: string;
  accountId: string;
  accountName: string;
  matched: Array<{ source: JournalSource; date: string; amount: string; description: string | null }>;
  /** The AI app or key, or null when it wasn't one. */
  via: string | null;
  matchedByEmail: string | null;
  reasons: string[];
  check: { status: "checked" | "query"; note: string | null; byEmail: string; at: string } | null;
};

export type MatchPage = { matches: MatchToCheck[]; counts: EntryCounts; page: number; pages: number };

type Row = SourceRow & {
  reconciliation_id: string;
  line_date: string;
  bank_text: string;
  bank_words: string;
  amount: string;
  account_id: string;
  account_name: string;
  via: string | null;
  actor_email: string | null;
  adjusted: boolean;
  days_apart: number;
  item_amount: string;
  journal_id: string;
  posting_date: string;
  origin: string;
  reference: string;
  correction_kind: string | null;
  description: string | null;
  check_status: "checked" | "query" | null;
  check_note: string | null;
  checked_by_email: string | null;
  checked_at: string | null;
};

const COMMON_WORDS = new Set(["limited", "ltd", "the", "and", "company", "group", "new", "zealand", "payment", "from", "for", "bill", "invoice", "direct", "debit", "credit", "bank", "transfer", "automatic", "eftpos", "visa", "card", "services"]);

/** Words of three letters or more, without accents, for comparing names. */
function wordsOf(text: string): string[] {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length >= 3 && !COMMON_WORDS.has(word));
}

/**
 * Whether the bank's text could be this contact or number. Banks cut names
 * short and run them together, so a word counts when either starts the other
 * or the bank's text has it inside.
 */
export function looksLike(bankText: string, contactName: string, number: string): boolean {
  const bank = wordsOf(bankText);
  const joined = bank.join("");
  const name = wordsOf(contactName);
  if (bank.length === 0 || name.length === 0) return true;
  if (name.some((word) => joined.includes(word) || bank.some((other) => other.length >= 4 && word.startsWith(other)))) return true;
  const plainNumber = number.toLowerCase().replace(/[^a-z0-9]/g, "");
  return plainNumber.length >= 3 && bankText.toLowerCase().replace(/[^a-z0-9]/g, "").includes(plainNumber);
}

async function loadMatches(tx: OrgTx, asAt: string): Promise<Array<{ view: EntryView; match: MatchToCheck }>> {
  const { rows } = await tx.query<Row>(
    `with ${JOURNAL_SOURCES_SQL},
     logged as (
       select distinct on (e.details->>'reconciliationId') (e.details->>'reconciliationId')::bigint as reconciliation_id,
              case when e.details->>'via' ~ '^AI (key|app) "' then e.details->>'via' end as via, e.actor_email,
              coalesce((e.details->>'adjusted')::boolean, false) as adjusted
         from audit_events e
        where e.entity_type = 'bank_statement_line' and e.event_type = 'statement_line.reconciled'
        order by e.details->>'reconciliationId', e.id
     )
     select r.id::text as reconciliation_id, b.line_date::text, coalesce(nullif(b.payee, ''), b.description) as bank_text,
            concat_ws(' ', b.payee, b.description, b.particulars, b.code, b.reference) as bank_words,
            b.amount::text, a.id::text as account_id, a.name as account_name, logged.via, logged.actor_email, coalesce(logged.adjusted, false) as adjusted,
            abs(b.line_date - j.posting_date) as days_apart, i.amount::text as item_amount,
            j.id::text as journal_id, j.posting_date::text, j.origin, j.reference, j.correction_kind, j.description, ${SOURCE_COLUMNS},
            k.status as check_status, k.note as check_note, k.checked_by_email, k.checked_at
       from bank_reconciliations r left join logged on logged.reconciliation_id = r.id
       join bank_statement_lines b on b.id = r.statement_line_id and b.line_date <= $1
        and (logged.via is not null or b.line_date >= date_trunc('month', $1::date))
       join accounts a on a.id = b.account_id
       join bank_reconciliation_items i on i.reconciliation_id = r.id
       join ledger_journal_lines l on l.id = i.journal_line_id
       join ledger_journals j on j.id = l.journal_id
       ${SOURCE_JOINS}
       left join bank_match_checks k on k.reconciliation_id = r.id
      where r.status = 'active' and r.kind <> 'bank_transaction'
      order by b.line_date desc, r.id desc, i.id`,
    [asAt],
  );
  const money = (value: string) => toFixedString(dec(value), 2);
  const found = new Map<string, { row: Row; match: MatchToCheck; unlike: string[]; far: number }>();
  for (const row of rows) {
    const entry = found.get(row.reconciliation_id) ?? {
      row, unlike: [], far: 0,
      match: {
        reconciliationId: row.reconciliation_id, lineDate: row.line_date, bankText: row.bank_text, amount: money(row.amount),
        accountId: row.account_id, accountName: row.account_name, matched: [], via: row.via, matchedByEmail: row.actor_email, reasons: [],
        check: row.check_status && row.checked_by_email && row.checked_at ? { status: row.check_status, note: row.check_note, byEmail: row.checked_by_email, at: row.checked_at } : null,
      },
    };
    const source = journalSource({ id: row.journal_id, origin: row.origin, reference: row.reference, correctionKind: row.correction_kind }, row);
    entry.match.matched.push({ source, date: row.posting_date, amount: money(row.item_amount), description: row.description });
    if (source.contactName && !looksLike(row.bank_words, source.contactName, source.number)) entry.unlike.push(source.contactName);
    entry.far = Math.max(entry.far, row.days_apart);
    found.set(row.reconciliation_id, entry);
  }
  return [...found.values()].map(({ row, match, unlike, far }) => {
    if (unlike.length > 0) match.reasons.push(`The bank's name doesn't look like ${[...new Set(unlike)].join(", ")}`);
    if (far > DAYS_APART) match.reasons.push(`${far} days apart`);
    if (row.adjusted) match.reasons.push("A difference was written off to make it fit");
    return { match, view: match.check ? match.check.status : match.reasons.length > 0 ? "look" : "routine" };
  });
}

function countViews(loaded: Array<{ view: EntryView }>): EntryCounts {
  const counts: EntryCounts = { look: 0, routine: 0, query: 0, checked: 0 };
  for (const { view } of loaded) counts[view] += 1;
  return counts;
}

export async function matchCounts(tx: OrgTx, asAt: string): Promise<EntryCounts> {
  return countViews(await loadMatches(tx, asAt));
}

export async function matchesToCheck(tx: OrgTx, input: { asAt: unknown; view?: unknown; page?: unknown }): Promise<MatchPage> {
  const asAt = parseIsoDate(input.asAt, "asAt");
  const view = requireOneOf(input.view ?? "look", "view", ENTRY_VIEWS);
  const wanted = /^\d{1,5}$/.test(String(input.page ?? "1")) ? Math.max(1, Number(input.page ?? 1)) : 1;
  const loaded = await loadMatches(tx, asAt);
  const shown = loaded.filter((entry) => entry.view === view).map((entry) => entry.match);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const page = Math.min(wanted, pages);
  return { counts: countViews(loaded), page, pages, matches: shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) };
}

/** Marks bank matches checked, or a query with what's wrong. A wrong one is undone on its bank account. */
export async function checkMatches(tx: OrgTx, input: { ids: unknown; status: unknown; note?: unknown }): Promise<{ changed: number }> {
  const person = requirePerson(tx);
  const ids = parseIds(input.ids);
  const status = requireOneOf(input.status, "status", ["checked", "query"] as const);
  const note = optionalString(input.note, "note", { maxLength: 500 });
  if (status === "query" && !note) throw new ValidationError("Say what needs looking into.");
  const live = await tx.query("select 1 from bank_reconciliations where id = any($1::bigint[]) and status = 'active'", [ids]);
  if (live.rowCount !== ids.length) throw new ValidationError("A match here has since been undone. Reload the page and try again.");
  for (const id of ids) {
    await tx.query(
      `insert into bank_match_checks (reconciliation_id, status, note, checked_by_user_id, checked_by_email) values ($1, $2, $3, $4, $5)
       on conflict (reconciliation_id) do update set status = excluded.status, note = excluded.note,
         checked_by_user_id = excluded.checked_by_user_id, checked_by_email = excluded.checked_by_email, checked_at = now()`,
      [id, status, note, person.userId, person.email],
    );
    await writeAuditEvent(tx, { eventType: status === "checked" ? "books_check.match_checked" : "books_check.match_queried", entityType: "bank_reconciliation", entityId: id, details: { note } });
  }
  return { changed: ids.length };
}

export async function uncheckMatches(tx: OrgTx, input: { ids: unknown }): Promise<{ changed: number }> {
  requirePerson(tx);
  const removed = await tx.query<{ id: string }>("delete from bank_match_checks where reconciliation_id = any($1::bigint[]) returning reconciliation_id::text as id", [parseIds(input.ids)]);
  for (const row of removed.rows) await writeAuditEvent(tx, { eventType: "books_check.match_unchecked", entityType: "bank_reconciliation", entityId: row.id });
  return { changed: removed.rows.length };
}
