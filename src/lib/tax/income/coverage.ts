import { formatDate } from "@/lib/format";

/*
 * What an unfinished income year's figures cover (ITX77): actuals to the last
 * whole month, then the overall budget where there is one. They're a forecast,
 * or part of a year, and never an assessment. Pure and browser-safe.
 */

export type YearCoverage = {
  actualsTo: string | null;
  /** The first day after the actuals, and the last day of the income year. */
  from: string;
  end: string;
  /** Something is budgeted between them. */
  budgeted: boolean;
};

export function coverageOf(amounts: { actualsTo: string | null; budgetFrom: string | null; budgeted: boolean }, end: string): YearCoverage | null {
  return amounts.budgetFrom === null ? null : { actualsTo: amounts.actualsTo, from: amounts.budgetFrom, end, budgeted: amounts.budgeted };
}

/** "Forecast RIT", "Part-year RIT" or "RIT". */
export function ritWords(coverage: YearCoverage | null | undefined): string {
  return coverage ? `${coverageLabel(coverage)} RIT` : "RIT";
}

export function coverageLabel(coverage: YearCoverage): "Forecast" | "Part-year" {
  return coverage.budgeted ? "Forecast" : "Part-year";
}

export function coverageNote(incomeYear: number, coverage: YearCoverage): string {
  const actuals = coverage.actualsTo ? `actuals to ${formatDate(coverage.actualsTo)}` : "no actuals yet";
  const rest = `${formatDate(coverage.from)} to ${formatDate(coverage.end)}`;
  return coverage.budgeted
    ? `The ${incomeYear} income year isn't finished, so its RIT is a forecast, not an assessment: ${actuals}, then the overall budget from ${rest}.`
    : `The ${incomeYear} income year isn't finished and nothing is budgeted from ${rest}, so its RIT covers only part of the year (${actuals}). The whole year's could be higher. Add a budget to forecast it.`;
}
