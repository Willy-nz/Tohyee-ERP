import { isAiVia } from "@/lib/ai/journal-void";
import { writeAuditEvent } from "@/lib/audit";
import { parseIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ForbiddenError, ValidationError } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { currencyMinorUnits } from "@/lib/money/currency";
import { dec, toFixedString } from "@/lib/money/decimal";
import { JOURNAL_SOURCES_SQL, type JournalSource, journalSource, SOURCE_COLUMNS, type SourceRow } from "@/lib/reports/journal-sources";
import { optionalString, requireArray, requireId, requireOneOf } from "@/lib/validation";

/**
 * Books check, entries (BC1-BC5, BC10): what an AI app or key posted, for a
 * person to look over, in two lists. Transactions have a document or the bank
 * behind them. Journals don't, so people's manual journals for the month are
 * there too. The ones with something unusual about them come first. Nothing
 * here changes a journal.
 */

export const ENTRY_SETS = ["transactions", "journals"] as const;
export type EntrySet = (typeof ENTRY_SETS)[number];

/** A contact's entry is much bigger than usual at this many times its biggest one before (BC2). */
const BIGGER_TIMES = 2;
/** With nothing earlier to go by, an entry of this much or more is worth a look. */
export const LARGE_ENTRY = "5000";
/** Smaller entries than this are never "much bigger than usual". */
const BIGGER_FROM = "500";
/** Payments of invoices and bills, and transfers, follow an amount already looked at. */
const FOLLOWS_ANOTHER = "('customer_payment', 'customer_payment_batch', 'supplier_payment', 'supplier_payment_batch', 'bank_transfer')";
/** Two entries this many days apart or closer can be the same one twice. Under a week, so weekly bills don't count. */
const DUPLICATE_DAYS = 5;
/** A manual journal dated this long before it was posted is worth a look (BC10). */
const BACKDATED_DAYS = 45;
/** Accounts kept by documents, payroll or the bank: a manual journal to one puts it out with them (BC10). */
const KEPT_BY_TOHYEE = `(a.account_type in ('bank', 'credit_card')
  or coalesce(a.system_key, '') in ('accounts_receivable', 'accounts_payable', 'gst', 'inventory', 'expense_claims_payable', 'paye_payable', 'kiwisaver_payable', 'esct_payable', 'student_loan_payable', 'wages_payable', 'conversion_clearing')
  or a.id in (select unnest(array[prepayment_account_id, income_in_advance_account_id, accrued_expense_account_id, accrued_income_account_id]) from spreading_settings))`;
/** The bank and the control accounts entries always touch, which nobody chose. */
const NOT_CHOSEN = `(a.account_type in ('bank', 'credit_card')
  or coalesce(a.system_key, '') in ('accounts_receivable', 'accounts_payable', 'gst', 'inventory', 'realised_fx', 'fx_rounding'))`;
/** How many earlier entries a contact needs before a new account for it is unusual. */
const USUAL_AFTER = 2;

export const PAGE_SIZE = 50;
export const ENTRY_VIEWS = ["look", "routine", "query", "checked"] as const;
export type EntryView = (typeof ENTRY_VIEWS)[number];

export type EntryToCheck = {
  journalId: string;
  postingDate: string;
  total: string;
  description: string | null;
  source: JournalSource;
  /** The AI app or key, e.g. 'AI app "Claude"', or null for a person's own journal. */
  via: string | null;
  postedByEmail: string | null;
  /** Why it's worth a closer look, in words; none for a routine entry. */
  reasons: string[];
  /** The accounts someone chose, without the bank and control accounts; all of them when it only has those. */
  codedTo: string[];
  lines: Array<{ accountCode: string; accountName: string; debit: string; credit: string; description: string | null }>;
  check: { status: "checked" | "query"; note: string | null; byEmail: string; at: string } | null;
};

export type EntryCounts = Record<EntryView, number>;
export type EntryPage = { entries: EntryToCheck[]; counts: EntryCounts; page: number; pages: number };

type Row = SourceRow & {
  id: string;
  origin: string;
  reference: string;
  correction_kind: string | null;
  posting_date: string;
  total: string;
  description: string | null;
  via: string | null;
  created_by_email: string | null;
  kept_accounts: string | null;
  posted_on: string;
  backdated: boolean;
  no_words: boolean;
  new_accounts: string | null;
  has_twin: boolean;
  size: "bigger" | "large" | null;
  view: EntryView;
  check_status: "checked" | "query" | null;
  check_note: string | null;
  checked_by_email: string | null;
  checked_at: string | null;
};

/**
 * `ai`: the journals an AI posted. Left out: an AI entry that has been
 * voided, and an AI's void of its own entry, as the two come to nothing. An
 * AI's void of a person's entry stays in. `entries` are one of the two lists
 * ($2), up to $1; a person's manual journals are in it for $1's month only.
 */
const ENTRIES_SQL = `
ai (journal_id, via) as (
  select distinct on (e.entity_id) e.entity_id::bigint, e.details->>'via'
    from audit_events e
   where e.entity_type = 'ledger_journal' and e.event_type = 'ledger.journal_posted' and e.details->>'via' ~ '^AI (key|app) "'
   order by e.entity_id, e.id
),
entries as (
  select j.id, j.origin, j.reference, j.correction_kind, j.posting_date, j.total_debit, j.description, j.created_at, j.created_by_email, ai.via
    from ledger_journals j left join ai on ai.journal_id = j.id
   where j.posting_date <= $1::date
     and (ai.journal_id is not null
       or (j.origin in ('manual', 'correction') and j.posting_date >= date_trunc('month', $1::date) and not exists (select 1 from sources s where s.journal_id = j.id)))
     and $2 = case when j.origin in ('inventory', 'sales_when_sent', 'recode') then 'transactions'
                   when exists (select 1 from sources s where s.journal_id = j.id and s.source_type not in ('fixed_asset_depreciation', 'fixed_asset_disposal', 'spreading')) then 'transactions'
                   else 'journals' end
     and not exists (select 1 from ledger_journals r where r.related_journal_id = j.id and r.correction_kind = 'reversal')
     and not (j.correction_kind is not distinct from 'reversal' and (ai.journal_id is null or exists (select 1 from ai original where original.journal_id = j.related_journal_id)))
)`;

/**
 * `firsts`: entries coded to an account their contact hadn't used before,
 * though it had at least USUAL_AFTER earlier entries. The bank and the control
 * accounts every entry touches don't count. `twins`: entries with another of
 * the same kind, contact and amount beside them. Both read each contact's
 * entries once, in date order, so a long history stays quick.
 */
const REASONS_SQL = `
watched as (
  select distinct s.contact_id from entries e join sources s on s.journal_id = e.id where s.contact_id is not null
),
live as (
  select distinct s.contact_id, s.source_type, j.id, j.posting_date, j.total_debit
    from sources s join ledger_journals j on j.id = s.journal_id
   where s.contact_id in (select contact_id from watched) and j.correction_kind is null
     and not exists (select 1 from ledger_journals r where r.related_journal_id = j.id and r.correction_kind = 'reversal')
),
coded as (
  select distinct live.contact_id, live.id, live.posting_date, l.account_id
    from live join ledger_journal_lines l on l.journal_id = live.id join accounts a on a.id = l.account_id
   where not ${NOT_CHOSEN}
),
ranked as (
  select id, account_id,
         dense_rank() over (partition by contact_id order by posting_date, id) - 1 as earlier,
         row_number() over (partition by contact_id, account_id order by posting_date, id) as nth_use
    from coded
),
firsts as (
  select r.id, string_agg(a.code || ' ' || a.name, ', ' order by a.code) as accounts
    from ranked r join accounts a on a.id = r.account_id
   where r.nth_use = 1 and r.earlier >= ${USUAL_AFTER} group by r.id
),
twins as (
  select id from (
    select id, posting_date - lag(posting_date) over beside as before, lead(posting_date) over beside - posting_date as after
      from live window beside as (partition by contact_id, source_type, total_debit order by posting_date, id)
  ) spaced where before <= ${DUPLICATE_DAYS} or after <= ${DUPLICATE_DAYS}
),
sized as (
  select id, bool_or(biggest_before is not null and total_debit >= ${BIGGER_FROM} and total_debit >= biggest_before * ${BIGGER_TIMES}) as bigger,
         bool_or(biggest_before is not null) as has_earlier
    from (select id, total_debit,
                 max(total_debit) over (partition by contact_id, source_type order by posting_date, id rows between unbounded preceding and 1 preceding) as biggest_before
            from live) running
   group by id
),
judged as (
  select e.*, ${SOURCE_COLUMNS}, firsts.accounts as new_accounts,
         case when coalesce(s.source_type, '') in ${FOLLOWS_ANOTHER} or e.correction_kind = 'reversal' then null
              when e.origin not in ('manual', 'correction') and s.contact_id is null and s.source_type is distinct from 'bank_transaction' then null
              when sized.bigger then 'bigger'
              when not coalesce(sized.has_earlier, false) and e.total_debit >= ${LARGE_ENTRY} then 'large' end as size,
         case when e.origin in ('manual', 'correction') and s.journal_id is null and e.correction_kind is distinct from 'reversal' then
           (select string_agg(distinct a.code || ' ' || a.name, ', ') from ledger_journal_lines l join accounts a on a.id = l.account_id where l.journal_id = e.id and ${KEPT_BY_TOHYEE}) end as kept_accounts,
         to_char(e.created_at, 'YYYY-MM-DD') as posted_on,
         (e.origin = 'manual' and s.journal_id is null and e.created_at::date - e.posting_date > ${BACKDATED_DAYS}) as backdated,
         (e.origin = 'manual' and s.journal_id is null and coalesce(btrim(e.description), '') = ''
           and not exists (select 1 from ledger_journal_lines l where l.journal_id = e.id and coalesce(btrim(l.description), '') <> '')) as no_words, exists (select 1 from twins where twins.id = e.id) as has_twin,
         k.status as check_status, k.note as check_note, k.checked_by_email, k.checked_at
    from entries e
    left join sources s on s.journal_id = e.id
    left join contacts sc on sc.id = s.contact_id
    left join firsts on firsts.id = e.id
    left join sized on sized.id = e.id
    left join journal_checks k on k.journal_id = e.id
),
placed as (
  select judged.*,
         case when check_status is not null then check_status
              when new_accounts is not null or has_twin or size is not null
                or kept_accounts is not null or backdated or no_words or correction_kind = 'reversal' then 'look'
              else 'routine' end as view
    from judged
)`;

const WITH = `with ${JOURNAL_SOURCES_SQL}, ${ENTRIES_SQL}, ${REASONS_SQL}`;

function reasonsFor(row: Row): string[] {
  const reasons: string[] = [];
  if (row.correction_kind === "reversal") reasons.push("Undid an entry the AI didn't make");
  if (row.has_twin) reasons.push("Might be a duplicate: same contact and amount within a few days");
  if (row.new_accounts) reasons.push(`First time ${row.source_contact_name} has gone to ${row.new_accounts}`);
  if (row.kept_accounts) reasons.push(`Straight to ${row.kept_accounts}, which Tohyee keeps itself`);
  if (row.backdated) reasons.push(`Backdated: posted on ${formatDate(row.posted_on)}`);
  if (row.no_words) reasons.push("No description");
  if (row.size === "bigger") reasons.push(`Much bigger than usual for ${row.source_contact_name}`);
  if (row.size === "large") reasons.push("Large amount");
  return reasons;
}

/** One page of a list's entries dated on or before `asAt`, and how many are in each view (BC1-BC3). */
export async function entriesToCheck(tx: OrgTx, input: { asAt: unknown; set?: unknown; view?: unknown; page?: unknown }): Promise<EntryPage> {
  const asAt = parseIsoDate(input.asAt, "asAt");
  const set = requireOneOf(input.set ?? "transactions", "set", ENTRY_SETS);
  const view = requireOneOf(input.view ?? "look", "view", ENTRY_VIEWS);
  const wanted = /^\d{1,5}$/.test(String(input.page ?? "1")) ? Math.max(1, Number(input.page ?? 1)) : 1;
  const counts = await entryCounts(tx, asAt, set);
  const pages = Math.max(1, Math.ceil(counts[view] / PAGE_SIZE));
  const page = Math.min(wanted, pages);
  const { rows } = await tx.query<Row>(
    `${WITH}
     select id::text, origin, reference, correction_kind, posting_date::text, total_debit::text as total, description, via, created_by_email, kept_accounts, posted_on, backdated, no_words,
            source_type, source_link_id, source_number, source_contact_id, source_contact_name,
            new_accounts, has_twin, size, view, check_status, check_note, checked_by_email, checked_at
       from placed where view = $3
      order by placed.posting_date desc, placed.id desc limit ${PAGE_SIZE} offset $4`,
    [asAt, set, view, (page - 1) * PAGE_SIZE],
  );
  const lines = await linesOf(tx, rows.map((row) => row.id));
  const scale = currencyMinorUnits(tx.baseCurrency);
  const money = (value: string) => toFixedString(dec(value), scale);
  return {
    counts,
    page,
    pages,
    entries: rows.map((row) => ({
      codedTo: codedTo(lines.get(row.id) ?? []),
      journalId: row.id,
      postingDate: row.posting_date,
      total: money(row.total),
      description: row.description,
      source: journalSource({ id: row.id, origin: row.origin, reference: row.reference, correctionKind: row.correction_kind }, row),
      via: row.via,
      postedByEmail: row.created_by_email,
      reasons: reasonsFor(row),
      lines: (lines.get(row.id) ?? []).map(({ accountCode, accountName, debit, credit, description }) => ({ accountCode, accountName, debit: money(debit), credit: money(credit), description })),
      check: row.check_status && row.checked_by_email && row.checked_at
        ? { status: row.check_status, note: row.check_note, byEmail: row.checked_by_email, at: row.checked_at }
        : null,
    })),
  };
}

function codedTo(lines: Array<{ accountCode: string; accountName: string; chosen: boolean }>): string[] {
  const chosen = lines.filter((line) => line.chosen);
  return [...new Set((chosen.length > 0 ? chosen : lines).map((line) => `${line.accountCode} ${line.accountName}`))];
}

export async function entryCounts(tx: OrgTx, asAt: string, set: EntrySet): Promise<EntryCounts> {
  const { rows } = await tx.query<{ view: EntryView; count: number }>(`${WITH} select view, count(*)::int as count from placed group by view`, [asAt, set]);
  const counts: EntryCounts = { look: 0, routine: 0, query: 0, checked: 0 };
  for (const row of rows) counts[row.view] = row.count;
  return counts;
}

async function linesOf(tx: OrgTx, journalIds: string[]) {
  const found = new Map<string, Array<EntryToCheck["lines"][number] & { chosen: boolean }>>();
  if (journalIds.length === 0) return found;
  const { rows } = await tx.query<{ journal_id: string; code: string; name: string; debit: string; credit: string; description: string | null; chosen: boolean }>(
    `select l.journal_id::text, a.code, a.name, not ${NOT_CHOSEN} as chosen, l.debit_amount::text as debit, l.credit_amount::text as credit, l.description
       from ledger_journal_lines l join accounts a on a.id = l.account_id
      where l.journal_id = any($1::bigint[]) order by l.journal_id, l.line_order`,
    [journalIds],
  );
  for (const row of rows) {
    const list = found.get(row.journal_id) ?? [];
    list.push({ accountCode: row.code, accountName: row.name, debit: row.debit, credit: row.credit, description: row.description, chosen: row.chosen });
    found.set(row.journal_id, list);
  }
  return found;
}

/** The point is that a person looked, so an AI can't tick anything here (BC5). */
export function requirePerson(tx: OrgTx): { userId: string; email: string } {
  if (isAiVia(tx.actor.via) || tx.actor.agentOf) throw new ForbiddenError("Books check is for a person: an AI can't check its own work.");
  if (!tx.actor.userId) throw new ForbiddenError("Sign in to check the books.");
  return { userId: tx.actor.userId, email: tx.actor.email };
}

export function parseIds(input: unknown): string[] {
  const ids = [...new Set(requireArray(input, "ids", 200).map((id) => requireId(id, "ids")))];
  if (ids.length === 0) throw new ValidationError("Choose at least one.");
  return ids;
}

/** Marks entries as checked, or as a query with what's wrong (BC4). */
export async function checkEntries(tx: OrgTx, input: { ids: unknown; status: unknown; note?: unknown }): Promise<{ changed: number }> {
  const person = requirePerson(tx);
  const ids = parseIds(input.ids);
  const status = requireOneOf(input.status, "status", ["checked", "query"] as const);
  const note = optionalString(input.note, "note", { maxLength: 500 });
  if (status === "query" && !note) throw new ValidationError("Say what needs looking into.");
  const known = await tx.query(
    `select 1 from ledger_journals j where j.id = any($1::bigint[]) and (j.origin in ('manual', 'correction') or exists (
       select 1 from audit_events e where e.entity_type = 'ledger_journal' and e.entity_id = j.id::text
          and e.event_type = 'ledger.journal_posted' and e.details->>'via' ~ '^AI (key|app) "'))`,
    [ids],
  );
  if (known.rowCount !== ids.length) throw new ValidationError("Only an AI's entries and manual journals are checked here. Reload the page and try again.");
  for (const id of ids) {
    await tx.query(
      `insert into journal_checks (journal_id, status, note, checked_by_user_id, checked_by_email) values ($1, $2, $3, $4, $5)
       on conflict (journal_id) do update set status = excluded.status, note = excluded.note,
         checked_by_user_id = excluded.checked_by_user_id, checked_by_email = excluded.checked_by_email, checked_at = now()`,
      [id, status, note, person.userId, person.email],
    );
    await writeAuditEvent(tx, { eventType: status === "checked" ? "books_check.entry_checked" : "books_check.entry_queried", entityType: "ledger_journal", entityId: id, details: { note } });
  }
  return { changed: ids.length };
}

/** Puts entries back on the list to check. */
export async function uncheckEntries(tx: OrgTx, input: { ids: unknown }): Promise<{ changed: number }> {
  requirePerson(tx);
  const removed = await tx.query<{ journal_id: string }>("delete from journal_checks where journal_id = any($1::bigint[]) returning journal_id::text", [parseIds(input.ids)]);
  for (const row of removed.rows) {
    await writeAuditEvent(tx, { eventType: "books_check.entry_unchecked", entityType: "ledger_journal", entityId: row.journal_id });
  }
  return { changed: removed.rows.length };
}
