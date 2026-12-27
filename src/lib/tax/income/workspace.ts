import { coverageNote } from "@/lib/tax/income/coverage";
import { IMPUTATION_UNANSWERED_WARNING } from "@/lib/tax/income/dividend-credits";
import { formatDate, formatMoney } from "@/lib/format";
import { dec, isPositive, isZero } from "@/lib/money/decimal";
import type { DueDate, IncomeTaxReport } from "@/lib/tax/income/service";

/**
 * The income tax workspace's Overview: what's due
 * next, whether the forecast has anything to work from, and what needs
 * doing. Presentation only: every amount comes from buildIncomeTax as it
 * is; nothing here works tax out.
 */

type Supported = Extract<IncomeTaxReport, { supported: true }>;

/**
 * True when this year's forecast has nothing to work from: no income or
 * expense from the books or the overall budget, no adjustments, no asset
 * with tax depreciation for the year and none of IRD's figures typed for
 * the year. (The register lists every asset in every year; an asset counts
 * only once it has figures for this year.) Its $0.00 is
 * then an empty input, not a worked-out zero. A year with any of those has
 * real inputs, so a zero it comes to is shown as a zero.
 */
export function forecastIncomplete(report: Pick<Supported, "accounts" | "adjustments" | "taxAssets" | "typed">): boolean {
  return report.accounts.length === 0 && report.adjustments.length === 0 && !report.taxAssets.some((asset) => asset.year !== null) && report.typed.version === 0;
}

/** The due date row whose amount comes from this year's forecast (end-of-year tax for this income year). */
export function dependsOnForecast(entry: Pick<DueDate, "key">, incomeYear: number): boolean {
  return entry.key === `end-${incomeYear}`;
}

/** The first payment still to come: on or after today, counting the next-business-day rule. */
export function nextDue(dueDates: DueDate[], today: string): DueDate | null {
  return dueDates.find((entry) => entry.onTimeBy.date >= today) ?? null;
}

export type OverdueInstalment = { number: number; dueDate: string; remaining: string };

/**
 * Instalments whose on-time date has passed with something still needed by
 * then (ITX9b). "Needed" is the report's own figure: the total due by that
 * date less what's allocated to it and earlier instalments.
 */
export function overdueInstalments(report: Pick<Supported, "provisional">, today: string): OverdueInstalment[] {
  if (report.provisional.kind !== "schedule") return [];
  return report.provisional.instalments
    .filter((instalment) => instalment.onTimeBy.date < today && isPositive(dec(instalment.remaining)))
    .map((instalment) => ({ number: instalment.number, dueDate: instalment.dueDate, remaining: instalment.remaining }));
}

/** What the overview says about an overdue instalment (ITX9b). */
export function overdueText(entry: OverdueInstalment): string {
  return `Provisional tax instalment ${entry.number} was due on ${formatDate(entry.dueDate)}, and ${formatMoney(entry.remaining)} of what was needed by then isn't recorded as paid.`;
}

/**
 * Set when the year's figures are actuals alone: the year hasn't ended and
 * nothing is budgeted for the rest of it (ITX9c). They're then part-year
 * figures, not a forecast of the year.
 */
export function actualsOnly(report: Pick<Supported, "actualsTo" | "budgetFrom" | "budgetEmpty" | "end">): { actualsTo: string | null; from: string; to: string } | null {
  if (!report.budgetFrom || !report.budgetEmpty) return null;
  return { actualsTo: report.actualsTo, from: report.budgetFrom, to: report.end };
}

export type TaxTask = { key: string; text: string; view: "forecast" | "calculation" | "payments" | "returns" | "settings" };

/** What needs doing, from the report's own figures; empty when nothing does. */
export function taxTasks(report: Supported): TaxTask[] {
  const tasks: TaxTask[] = [];
  const incomplete = forecastIncomplete(report);
  if (incomplete) {
    tasks.push({ key: "forecast", text: "No income or expenses were found for this year, in the books or the overall budget. Add them, or a budget, before relying on the forecast.", view: "forecast" });
  }
  if (report.workpaper.imputationUnanswered) {
    tasks.push({ key: "imputation", text: IMPUTATION_UNANSWERED_WARNING, view: "payments" });
  }
  for (const entry of overdueInstalments(report, report.interest.soFar.asAt)) {
    tasks.push({ key: `overdue-${entry.number}`, text: overdueText(entry), view: "payments" });
  }
  const partYear = incomplete ? null : actualsOnly(report);
  if (partYear) {
    tasks.push({ key: "part-year", text: `Nothing is budgeted from ${formatDate(partYear.from)} to ${formatDate(partYear.to)}, so this year's figures are part-year. Add a budget to forecast the whole year.`, view: "forecast" });
  }
  const awaiting = report.payments.filter((payment) => !payment.reversed && !isZero(dec(payment.awaiting)));
  if (awaiting.length > 0) {
    tasks.push({ key: "allocate", text: `${awaiting.length === 1 ? "1 payment to IRD isn't" : `${awaiting.length} payments to IRD aren't`} allocated to an instalment or end-of-year tax yet.`, view: "payments" });
  }
  if (report.lastYear.coverage) {
    // ITX77: IRD can't have assessed a year that isn't finished; a budget is what's missing, if anything.
    if (!report.lastYear.coverage.budgeted) tasks.push({ key: "last-year", text: coverageNote(report.lastYear.incomeYear, report.lastYear.coverage), view: "payments" });
  } else if (!report.lastYear.typed && report.lastYear.rit !== null) {
    tasks.push({ key: "last-year", text: `Last year's residual income tax is Tohyee's estimate. Type IRD's assessed figure once you have it, because it sets this year's provisional tax.`, view: "payments" });
  }
  if (!incomplete && (report.ir10 || report.ir4 || report.ir3)) {
    tasks.push({ key: "returns", text: `The ${report.incomeYear} income year has ended: its return figures are ready to check.`, view: "returns" });
  }
  return tasks;
}
