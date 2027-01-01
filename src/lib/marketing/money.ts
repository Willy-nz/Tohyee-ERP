import { writeAuditEvent } from "@/lib/audit";
import { todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";
import { addDays, monthEndOf, monthStartOf } from "@/lib/financial-year";
import { onPaceFor, sameDayLastMonth } from "@/lib/marketing/hub-rules";
import { add, cmp, dec, isPositive, parseDecimalInput, sub, sum, toFixedString } from "@/lib/money/decimal";
import { accountingEnabled } from "@/lib/organisations/accounting-switch";
import { requireMarketing } from "@/lib/organisations/marketing-switch";
import { profitAndLoss } from "@/lib/reports/financial";

/**
 * A month's money, from the profit and loss (MKT33): the same figures, for the
 * same people, as the report. Sales are its trading income, before other income,
 * with no GST in them.
 */
export type MonthMoney = { in: string; out: string; kept: string; costs: Array<{ accountId: string; name: string; amount: string }>; otherCosts: string };
export type MarketingMoney = {
  /** False when Accounting is off: there are no books to read. */
  on: boolean;
  today: string;
  currencyCode: string;
  goal: string | null;
  /** The last 6 months, oldest first; the last is this month so far. */
  months: Array<{ month: string; sales: string }>;
  onPaceFor: string | null;
  lastMonthByNow: string;
  month: MonthMoney | null;
};

const MOST_COSTS = 4;

export async function salesBetween(tx: OrgTx, from: string, to: string): Promise<string> {
  return (await profitAndLoss(tx, { from, to, filter: null })).revenue.total;
}
/** This month's sales so far, or null with Accounting off. */
export async function salesSoFar(tx: OrgTx, today: string): Promise<string | null> {
  return (await accountingEnabled(tx)) ? salesBetween(tx, monthStartOf(today), today) : null;
}

const readGoal = async (tx: OrgTx) => (await tx.query<{ goal: string | null }>("select sales_a_month::text as goal from marketing_settings where id = true")).rows[0]?.goal ?? null;

export async function readMoney(tx: OrgTx, today = todayIsoDate()): Promise<MarketingMoney> {
  await requireMarketing(tx);
  const goal = await readGoal(tx);
  if (!(await accountingEnabled(tx))) return { on: false, today, currencyCode: tx.baseCurrency, goal, months: [], onPaceFor: null, lastMonthByNow: "0", month: null };
  const report = await profitAndLoss(tx, { from: monthStartOf(today), to: today, filter: null });
  const soFar = report.revenue.total;
  const months = [{ month: monthStartOf(today), sales: soFar }];
  while (months.length < 6) {
    const month = monthStartOf(addDays(months[0].month, -1));
    months.unshift({ month, sales: await salesBetween(tx, month, monthEndOf(month)) });
  }
  const by = sameDayLastMonth(today);
  const places = soFar.split(".")[1]?.length ?? 0;
  const costs = [...report.costOfSales.sections, ...report.expenses.sections].flatMap((section) => section.lines).sort((a, b) => cmp(dec(b.amount), dec(a.amount)));
  const biggest = costs.filter((cost) => isPositive(dec(cost.amount))).slice(0, MOST_COSTS);
  const out = add(dec(report.costOfSales.total), dec(report.expenses.total));
  return {
    on: true,
    today,
    currencyCode: tx.baseCurrency,
    goal,
    months,
    onPaceFor: onPaceFor(soFar, today),
    lastMonthByNow: await salesBetween(tx, monthStartOf(by), by),
    month: {
      in: toFixedString(add(dec(soFar), dec(report.otherIncome.total)), places),
      out: toFixedString(out, places),
      kept: report.netProfit,
      costs: biggest.map(({ accountId, name, amount }) => ({ accountId, name, amount })),
      otherCosts: toFixedString(sub(out, sum(biggest.map((cost) => dec(cost.amount)))), places),
    },
  };
}

/** What a month's sales should come to; empty for none. */
export async function saveSalesGoal(tx: OrgTx, input: unknown): Promise<void> {
  await requireMarketing(tx);
  const goal = input === null || input === "" ? null : parseDecimalInput(input, "The goal", { maxScale: 2 });
  if (goal !== null && cmp(dec(goal), dec("100000000000")) >= 0) throw new ValidationError("The goal is too big.");
  await tx.query("update marketing_settings set sales_a_month = $1, updated_by_email = $2, updated_at = now() where id = true", [goal, tx.actor.email]);
  await writeAuditEvent(tx, { eventType: "marketing.sales_goal_changed", entityType: "organisation", entityId: tx.organisationId, details: { goal } });
}
