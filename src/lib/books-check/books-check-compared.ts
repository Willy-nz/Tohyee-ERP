import type { OrgTx } from "@/lib/db/org-transaction";
import { formatMoney } from "@/lib/format";
import { fixedAssetRegister } from "@/lib/fixed-assets/register";
import type { PeriodCheck } from "@/lib/period-close/period-close";
import { add, dec, type Decimal, isZero, neg, sub, toFixedString, ZERO_DECIMAL } from "@/lib/money/decimal";
import { hasPayrollAccess, payrollEnabled } from "@/lib/organisations/payroll-access";

/**
 * Balance sheet accounts Tohyee can compare with something itself (BC6,
 * BC12, BC13): the period close checks, the fixed asset register,
 * payroll, and what other modules pass in (the Spreading worksheet). By
 * account id.
 */

export type Compared = { agrees: boolean; detail: string; href: string };

/** The accounts a period close check covers, by system key. */
const CLOSE_CHECKS: Record<string, PeriodCheck["key"]> = {
  accounts_receivable: "receivables",
  accounts_payable: "payables",
  inventory: "stock",
  conversion_clearing: "opening_balance",
};

/** Another module's comparison, passed in by the caller, as the books don't build on it (docs/MODULE-BOUNDARIES.md). */
export type CompareAccounts = (tx: OrgTx, periodEnd: string) => Promise<Map<string, Compared>>;

export async function comparedAccounts(tx: OrgTx, periodEnd: string, checks: PeriodCheck[], others: readonly CompareAccounts[]): Promise<Map<string, Compared>> {
  const found = new Map<string, Compared>();
  const accounts = (await tx.query<{ id: string; code: string; system_key: string | null }>("select id::text, code, system_key from accounts")).rows;
  const link = (id: string) => `/operations/reports?report=transactions&account=${id}&to=${periodEnd}`;
  for (const account of accounts) {
    const check = account.system_key ? checks.find((entry) => entry.key === CLOSE_CHECKS[account.system_key!]) : undefined;
    if (check && check.status !== "not_applicable") found.set(account.id, { agrees: check.status === "pass", detail: check.summary, href: check.fix?.href ?? link(account.id) });
  }

  const byCode = new Map(accounts.map((account) => [account.code, account.id]));
  for (const entry of (await fixedAssetRegister(tx, { asOf: periodEnd })).ledger) {
    const agrees = isZero(dec(entry.difference));
    found.set(byCode.get(entry.accountCode)!, {
      agrees,
      detail: `Fixed asset register ${formatMoney(entry.register)}${agrees ? "." : `: difference ${formatMoney(entry.difference)}.`}`,
      href: "/operations/fixed-assets/register",
    });
  }
  for (const compare of others) for (const [id, compared] of await compare(tx, periodEnd)) found.set(id, compared);
  await addPayroll(tx, periodEnd, accounts, found);
  return found;
}

/** PAYE, student loan, KiwiSaver, ESCT and wages payable: what pay runs credited, less what has been paid (BC13). */
async function addPayroll(tx: OrgTx, periodEnd: string, accounts: Array<{ id: string; system_key: string | null }>, found: Map<string, Compared>): Promise<void> {
  if (!(await payrollEnabled(tx)) || !(await hasPayrollAccess(tx))) return;
  const credited = (await tx.query<Record<string, string>>(
    `select coalesce(sum(pe.paye), 0)::text as paye_payable, coalesce(sum(pe.student_loan_deduction), 0)::text as student_loan_payable,
            coalesce(sum(pe.kiwisaver_employee + pe.kiwisaver_employer_net), 0)::text as kiwisaver_payable,
            coalesce(sum(pe.esct), 0)::text as esct_payable, coalesce(sum(pe.net_pay), 0)::text as wages_payable, count(*)::text as people
       from payroll_pay_run_employees pe join payroll_pay_runs r on r.id = pe.pay_run_id
      where r.status = 'approved' and r.in_books and r.pay_date <= $1`,
    [periodEnd],
  )).rows[0];
  if (credited.people === "0") return;
  const paid = new Map<string, Decimal>();
  for (const row of (await tx.query<{ account_id: string; amount: string }>(
    `select l.account_id::text, sum(l.amount)::text as amount from payroll_ird_payment_lines l join payroll_ird_payments p on p.id = l.ird_payment_id
      where p.status = 'active' and p.payment_date <= $1 group by l.account_id`, [periodEnd])).rows) paid.set(row.account_id, dec(row.amount));
  const wages = (await tx.query<{ amount: string }>("select coalesce(sum(amount), 0)::text as amount from payroll_wage_payments where status = 'active' and payment_date <= $1", [periodEnd])).rows[0].amount;
  for (const account of accounts) {
    const key = account.system_key ?? "";
    if (!["paye_payable", "student_loan_payable", "kiwisaver_payable", "esct_payable", "wages_payable"].includes(key)) continue;
    const owing = sub(dec(credited[key]), add(paid.get(account.id) ?? ZERO_DECIMAL, key === "wages_payable" ? dec(wages) : ZERO_DECIMAL));
    const ledger = neg(dec((await tx.query<{ net: string }>(
      "select coalesce(sum(l.debit_amount - l.credit_amount), 0)::text as net from ledger_journal_lines l join ledger_journals j on j.id = l.journal_id where l.account_id = $1 and j.posting_date <= $2",
      [account.id, periodEnd])).rows[0].net));
    const difference = sub(ledger, owing);
    const agrees = isZero(difference);
    found.set(account.id, {
      agrees,
      detail: `Pay runs less payments ${formatMoney(toFixedString(owing, 2))}${agrees ? "." : `: difference ${formatMoney(toFixedString(difference, 2))}.`}`,
      href: key === "wages_payable" ? "/operations/payroll/pay-runs" : "/operations/payroll/ird-payments",
    });
  }
}
