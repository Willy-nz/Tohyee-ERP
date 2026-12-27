import type { OrgTx } from "@/lib/db/org-transaction";
import { addDays, monthEndOf, monthStartOf } from "@/lib/financial-year";
import { add, dec, type Decimal, isZero, ZERO_DECIMAL } from "@/lib/money/decimal";
import { accountTotals, financialYearEndMonth, naturalAmount } from "@/lib/reports/financial";
import { incomeYearDates } from "@/lib/tax/income/rules";
import { type WorkpaperAccount } from "@/lib/tax/income/workpaper";
import { type AccountTreatment, listAccountTreatments } from "@/lib/tax/income/treatments";

/* An income year's income and expenses for the workpaper (ITX9, ITX77). */

export type Line = { accountId: string; code: string; name: string; side: "income" | "expense"; actual: Decimal; budget: Decimal };

/** Income and expense amounts for the income year: actuals to the last whole month, the overall budget after (ITX9). */
export async function yearAmounts(tx: OrgTx, year: number, today: string): Promise<{ lines: Map<string, Line>; actualsTo: string | null; budgetFrom: string | null; budgetName: string | null; budgeted: boolean }> {
  const { start, end } = incomeYearDates(year, await financialYearEndMonth(tx));
  const lastWholeMonth = monthEndOf(addDays(monthStartOf(today), -1));
  const actualsTo = end <= lastWholeMonth ? end : lastWholeMonth >= start ? lastWholeMonth : null;
  const lines = new Map<string, Line>();
  const accounts = await listAccountTreatments(tx, year);
  const byId = new Map(accounts.map((account) => [account.accountId, account]));
  if (actualsTo) {
    for (const row of await accountTotals(tx, start, actualsTo)) {
      const account = byId.get(row.id);
      if (!account) continue;
      const amount = naturalAmount(row);
      if (isZero(amount)) continue;
      lines.set(row.id, { accountId: row.id, code: row.code, name: row.name, side: account.side, actual: amount, budget: ZERO_DECIMAL });
    }
  }
  let budgetFrom: string | null = null;
  let budgetName: string | null = null;
  if (actualsTo === null || actualsTo < end) {
    budgetFrom = actualsTo === null ? start : addDays(actualsTo, 1);
    const budget = await tx.query<{ name: string; account_id: string; amount: string }>(
      `select b.name, a.account_id::text, sum(a.amount)::text as amount
         from budgets b join budget_amounts a on a.budget_id = b.id
        where b.is_overall and a.month between $1::date and $2::date
        group by b.name, a.account_id`,
      [budgetFrom, end],
    );
    const named = await tx.query<{ name: string }>("select name from budgets where is_overall");
    budgetName = named.rows[0]?.name ?? null;
    for (const row of budget.rows) {
      const account = byId.get(row.account_id);
      if (!account || isZero(dec(row.amount))) continue;
      const line = lines.get(row.account_id) ?? { accountId: account.accountId, code: account.code, name: account.name, side: account.side, actual: ZERO_DECIMAL, budget: ZERO_DECIMAL };
      line.budget = add(line.budget, dec(row.amount));
      lines.set(row.account_id, line);
    }
  }
  const budgeted = [...lines.values()].some((line) => !isZero(line.budget));
  return { lines, actualsTo, budgetFrom, budgetName, budgeted };
}

export async function treatmentsById(tx: OrgTx, year: number): Promise<Map<string, AccountTreatment>> {
  return new Map((await listAccountTreatments(tx, year)).map((entry) => [entry.accountId, entry]));
}

export function toWorkpaperAccounts(lines: Iterable<Line>, treatments: Map<string, AccountTreatment>): WorkpaperAccount[] {
  return [...lines]
    .sort((a, b) => a.code.localeCompare(b.code) || a.accountId.localeCompare(b.accountId))
    .map((line) => {
      const treatment = treatments.get(line.accountId);
      return {
        accountId: line.accountId,
        code: line.code,
        name: line.name,
        side: line.side,
        amount: add(line.actual, line.budget),
        treatment: treatment?.treatment ?? "full",
        businessUsePercent: treatment?.businessUsePercent ? dec(treatment.businessUsePercent) : null,
      };
    });
}
