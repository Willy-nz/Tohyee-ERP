/**
 * Small rules the payroll screens follow when someone changes an answer.
 * Pure: no React, no network. They don't change what a pay run works out.
 */

export type KiwiSaverRateAnswers = { employee: string; employer: string };

/**
 * The KiwiSaver rates to show after the status changes. Rates are kept for
 * every status (a pay run only uses them while the employee is enrolled), so
 * they're still there when a savings suspension ends. Someone at 0% and 0%
 * who becomes enrolled is asked for their rates.
 */
export function kiwiSaverRatesOnStatusChange(rates: KiwiSaverRateAnswers, status: string): KiwiSaverRateAnswers {
  if (status === "enrolled" && rates.employee === "0" && rates.employer === "0") {
    return { employee: "", employer: "" };
  }
  return rates;
}

export type PayRunDateAnswers = { periodStart: string; payDate: string };

/**
 * The dates on "Start a pay run" after the pay group changes. A group with an
 * earlier pay run gets its next period. A group with none gets blank dates if
 * the ones showing were suggested for the last group, and keeps dates the
 * person typed.
 */
export function datesAfterPayGroupChange(
  current: PayRunDateAnswers,
  lastSuggested: PayRunDateAnswers | null,
  suggestion: PayRunDateAnswers | null,
): PayRunDateAnswers {
  if (suggestion) return suggestion;
  if (lastSuggested && current.periodStart === lastSuggested.periodStart && current.payDate === lastSuggested.payDate) {
    return { periodStart: "", payDate: "" };
  }
  return current;
}

/** Whether two sets of form answers are the same. Blank, null and missing count as the same answer. */
export function sameAnswers(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const plain = (value: unknown) => (value === null || value === undefined ? "" : value);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) => plain(a[key]) === plain(b[key]));
}
