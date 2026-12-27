import { writeAuditEvent } from "@/lib/audit";
import { parseIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { addDays, isMonthEndDate, monthEndOf, monthLabel, monthStartOf } from "@/lib/financial-year";
import { type CompareAccounts, comparedAccounts } from "@/lib/books-check/books-check-compared";
import { entryCounts, type EntryCounts, requirePerson } from "@/lib/books-check/books-check-entries";
import { matchCounts } from "@/lib/books-check/books-check-matches";
import { type PeriodCheck, periodChecklist } from "@/lib/period-close/period-close";
import { currencyMinorUnits } from "@/lib/money/currency";
import { abs, cmp, dec, type Decimal, divide, neg, sub, toFixedString } from "@/lib/money/decimal";
import { requireId, requireString } from "@/lib/validation";

/**
 * Books check (BC1-BC13): one place for a person to go over a month the way an
 * accountant would. What the AI posted and journals (books-check-entries.ts),
 * what it matched at the bank (books-check-matches.ts), what backs up each balance sheet account, what doesn't look like a usual month, and the
 * period close checks. Posts nothing.
 */

/** A month has to differ from usual by at least this much, and by half of usual, to be listed (BC8). */
export const UNUSUAL_AMOUNT = "500";

export type BalanceState = "agrees" | "differs" | "checked" | "changed" | "to_check";

export type BalanceToCheck = {
  accountId: string;
  code: string;
  name: string;
  /** Debits less credits at the month end; below zero is a credit balance. */
  balance: string;
  state: BalanceState;
  /** What Tohyee compared it with, or what a person did. */
  detail: string;
  /** Tohyee compared it and it agrees, or it's a bank account: nothing for a person to tick. */
  automatic: boolean;
  href: string;
  check: { balance: string; periodEnd: string; note: string; byEmail: string; at: string } | null;
};

export type UnusualAccount = { accountId: string; code: string; name: string; month: string; usual: string; lastYear: string | null; difference: string; href: string };

export type BooksCheck = {
  periodEnd: string;
  label: string;
  transactions: EntryCounts;
  journals: EntryCounts;
  matches: EntryCounts;
  balances: BalanceToCheck[];
  /** Null when the books don't go back three months before this one. */
  unusual: UnusualAccount[] | null;
  checks: PeriodCheck[];
};

function parseMonthEnd(input: unknown): string {
  const periodEnd = parseIsoDate(input, "periodEnd");
  if (!isMonthEndDate(periodEnd)) throw new ValidationError("Give the month's last day, e.g. 2026-06-30.");
  return periodEnd;
}

export async function booksCheck(tx: OrgTx, input: { periodEnd: unknown }, compare: readonly CompareAccounts[] = []): Promise<BooksCheck> {
  const periodEnd = parseMonthEnd(input.periodEnd);
  const { checks } = await periodChecklist(tx, { periodEnd });
  return {
    periodEnd,
    label: monthLabel(periodEnd),
    transactions: await entryCounts(tx, periodEnd, "transactions"),
    journals: await entryCounts(tx, periodEnd, "journals"),
    matches: await matchCounts(tx, periodEnd),
    balances: await balancesToCheck(tx, periodEnd, checks, compare),
    unusual: await unusualAccounts(tx, periodEnd),
    checks,
  };
}

type BalanceRow = {
  id: string;
  code: string;
  name: string;
  account_type: string;
  system_key: string | null;
  balance: string;
  /** Something was posted to it, or a statement line imported, by the month end. */
  used: boolean;
  checked_balance: string | null;
  note: string | null;
  checked_by_email: string | null;
  checked_at: string | null;
  /** The month end the check is for: this one, or an earlier one if nothing has been posted since. */
  checked_for: string | null;
};

async function balanceRows(tx: OrgTx, periodEnd: string, accountId: string | null = null): Promise<BalanceRow[]> {
  const { rows } = await tx.query<BalanceRow>(
    `select a.id::text, a.code, a.name, a.account_type, a.system_key, coalesce(b.balance, 0)::text as balance,
            (b.account_id is not null or exists (select 1 from bank_statement_lines x where x.account_id = a.id and x.status <> 'deleted' and x.line_date <= $1)) as used,
            c.balance::text as checked_balance, c.note, c.checked_by_email, c.checked_at, c.period_end::text as checked_for
       from accounts a
       left join (select l.account_id, sum(l.debit_amount - l.credit_amount) as balance
                    from ledger_journal_lines l join ledger_journals j on j.id = l.journal_id
                   where j.posting_date <= $1 group by l.account_id) b on b.account_id = a.id
       left join lateral (
         select k.* from balance_checks k
          where k.account_id = a.id and k.period_end <= $1
            and (k.period_end = $1 or not exists (
              select 1 from ledger_journal_lines l join ledger_journals j on j.id = l.journal_id
               where l.account_id = a.id and j.posting_date > k.period_end and j.posting_date <= $1))
          order by k.period_end desc limit 1
       ) c on true
      where a.account_class in ('asset', 'liability', 'equity') and ($2::bigint is null or a.id = $2)
        and ($2::bigint is not null or coalesce(b.balance, 0) <> 0 or c.balance is not null or a.account_type in ('bank', 'credit_card'))
      order by a.code`,
    [periodEnd, accountId],
  );
  return rows;
}

/** Every balance sheet account with a balance, and what backs it up (BC6, BC7). */
async function balancesToCheck(tx: OrgTx, periodEnd: string, checks: PeriodCheck[], compare: readonly CompareAccounts[]): Promise<BalanceToCheck[]> {
  const scale = currencyMinorUnits(tx.baseCurrency);
  const money = (value: string) => toFixedString(dec(value), scale);
  const bank = checks.find((check) => check.key === "bank");
  const compared = await comparedAccounts(tx, periodEnd, checks, compare);
  const list: BalanceToCheck[] = [];
  for (const row of await balanceRows(tx, periodEnd)) {
    const base = {
      accountId: row.id,
      code: row.code,
      name: row.name,
      balance: money(row.balance),
      href: `/operations/reports?report=transactions&account=${row.id}&to=${periodEnd}`,
    };
    if (row.account_type === "bank" || row.account_type === "credit_card") {
      const problem = bank?.items.find((item) => item.label === `${row.code} ${row.name}`);
      if (!row.used) continue; // Never used, so the bank check didn't look at it either.
      list.push({
        ...base,
        href: problem?.href ?? `/operations/reports?report=bankrec&account=${row.id}&asAt=${periodEnd}`,
        automatic: true,
        state: problem ? "differs" : "agrees",
        detail: problem?.detail ?? "Agrees to the bank statement.",
        check: null,
      });
      continue;
    }
    const own = compared.get(row.id);
    if (own?.agrees) {
      list.push({ ...base, href: own.href, automatic: true, state: "agrees", detail: own.detail, check: null });
      continue;
    }
    const check = row.checked_balance !== null && row.note && row.checked_by_email && row.checked_at
      ? { balance: money(row.checked_balance), periodEnd: row.checked_for ?? periodEnd, note: row.note, byEmail: row.checked_by_email, at: row.checked_at }
      : null;
    const same = check !== null && cmp(dec(check.balance), dec(base.balance)) === 0;
    const standing = check !== null && (check.periodEnd === periodEnd || same);
    const note = !check || !standing ? "" : check.periodEnd === periodEnd ? check.note : `No change since ${monthLabel(check.periodEnd)}: ${check.note}`;
    list.push({
      ...base,
      href: own?.href ?? base.href,
      automatic: false,
      // A difference stands until a person says why it's all right (BC12).
      state: standing ? (same ? "checked" : "changed") : own ? "differs" : "to_check",
      detail: [note, own?.detail].filter(Boolean).join(" · "),
      check: standing ? check : null,
    });
  }
  return list;
}

/** Records that a person agreed an account's balance at the month end to something, and what (BC7). */
export async function checkBalance(tx: OrgTx, input: { accountId: unknown; periodEnd: unknown; balance: unknown; note: unknown }): Promise<void> {
  const person = requirePerson(tx);
  const accountId = requireId(input.accountId, "accountId");
  const periodEnd = parseMonthEnd(input.periodEnd);
  const seen = requireString(input.balance, "balance", { maxLength: 40 });
  const note = requireString(input.note, "note", { maxLength: 500 });
  const row = (await balanceRows(tx, periodEnd, accountId))[0];
  if (!row) throw new NotFoundError("Balance sheet account not found.");
  if (row.account_type === "bank" || row.account_type === "credit_card") throw new ValidationError("Bank accounts are checked against their statements: reconcile it instead.");
  const now = toFixedString(dec(row.balance), currencyMinorUnits(tx.baseCurrency));
  if (seen !== now) throw new ConflictError(`${row.code} ${row.name} is now ${now}, not ${seen}. Look again before ticking it.`);
  await tx.query(
    `insert into balance_checks (account_id, period_end, balance, note, checked_by_user_id, checked_by_email) values ($1, $2, $3, $4, $5, $6)
     on conflict (account_id, period_end) do update set balance = excluded.balance, note = excluded.note,
       checked_by_user_id = excluded.checked_by_user_id, checked_by_email = excluded.checked_by_email, checked_at = now()`,
    [accountId, periodEnd, now, note, person.userId, person.email],
  );
  await writeAuditEvent(tx, { eventType: "books_check.balance_checked", entityType: "account", entityId: accountId, details: { periodEnd, balance: now, note } });
}

export async function uncheckBalance(tx: OrgTx, input: { accountId: unknown; periodEnd: unknown }): Promise<void> {
  requirePerson(tx);
  const accountId = requireId(input.accountId, "accountId");
  const periodEnd = parseMonthEnd(input.periodEnd);
  const removed = await tx.query("delete from balance_checks where account_id = $1 and period_end = $2", [accountId, periodEnd]);
  if (removed.rowCount) await writeAuditEvent(tx, { eventType: "books_check.balance_unchecked", entityType: "account", entityId: accountId, details: { periodEnd } });
}

function isUnlike(month: Decimal, other: Decimal, scale: number): boolean {
  const difference = abs(sub(month, other));
  return cmp(difference, dec(UNUSUAL_AMOUNT)) >= 0 && cmp(difference, divide(abs(other), dec("2"), scale)) >= 0;
}

/** Income and expense accounts whose month isn't like the average of the three before it (BC8). */
async function unusualAccounts(tx: OrgTx, periodEnd: string): Promise<UnusualAccount[] | null> {
  const monthStart = monthStartOf(periodEnd);
  const from = [1, 2, 3].reduce((start) => monthStartOf(addDays(start, -1)), monthStart);
  const first = (await tx.query<{ first: string | null }>("select min(posting_date)::text as first from ledger_journals")).rows[0].first;
  if (first === null || monthStartOf(first) > from) return null;
  // Seasonal income and costs look like the same month last year, once the books go back that far.
  const lastYearStart = `${Number(monthStart.slice(0, 4)) - 1}${monthStart.slice(4)}`;
  const hasLastYear = monthStartOf(first) <= lastYearStart;
  const { rows } = await tx.query<{ id: string; code: string; name: string; account_class: string; month: string; earlier: string; last_year: string }>(
    `select a.id::text, a.code, a.name, a.account_class,
            coalesce(sum(l.debit_amount - l.credit_amount) filter (where j.posting_date >= $2), 0)::text as month,
            coalesce(sum(l.debit_amount - l.credit_amount) filter (where j.posting_date >= $1 and j.posting_date < $2), 0)::text as earlier,
            coalesce(sum(l.debit_amount - l.credit_amount) filter (where j.posting_date between $4 and $5), 0)::text as last_year
       from ledger_journal_lines l join ledger_journals j on j.id = l.journal_id join accounts a on a.id = l.account_id
      where a.account_class in ('revenue', 'expense') and (j.posting_date between $1 and $3 or j.posting_date between $4 and $5)
      group by a.id order by a.code`,
    [from, monthStart, periodEnd, lastYearStart, monthEndOf(lastYearStart)],
  );
  const scale = currencyMinorUnits(tx.baseCurrency);
  return rows
    .map((row) => {
      const natural = (value: string) => (row.account_class === "revenue" ? neg(dec(value)) : dec(value));
      const month = natural(row.month);
      const usual = divide(natural(row.earlier), dec("3"), scale);
      return { row, month, usual, lastYear: natural(row.last_year), difference: sub(month, usual) };
    })
    .filter(({ month, usual, lastYear }) => isUnlike(month, usual, scale) && (!hasLastYear || isUnlike(month, lastYear, scale)))
    .sort((a, b) => cmp(abs(b.difference), abs(a.difference)))
    .map(({ row, month, usual, lastYear, difference }) => ({
      accountId: row.id,
      code: row.code,
      name: row.name,
      month: toFixedString(month, scale),
      usual: toFixedString(usual, scale),
      lastYear: hasLastYear ? toFixedString(lastYear, scale) : null,
      difference: toFixedString(difference, scale),
      href: `/operations/reports?report=transactions&account=${row.id}&from=${from}&to=${periodEnd}`,
    }));
}
