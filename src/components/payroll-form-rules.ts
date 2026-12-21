import { addDays, monthEndOf } from "@/lib/financial-year";
import type { PayFrequency } from "@/lib/payroll/groups";

/**
 * Small rules the payroll screens follow when someone changes an answer, plus
 * browser-safe reference lists and format checks. Pure: no React, no network.
 * They don't change what a pay run works out.
 */

export const NZ_TAX_CODES = [
  "M",
  "ME",
  "M SL",
  "ME SL",
  "SB",
  "S",
  "SH",
  "ST",
  "SA",
  "SB SL",
  "S SL",
  "SH SL",
  "ST SL",
  "SA SL",
  "ND",
  "NSW",
  "CAE",
  "EDW",
] as const;

export const ESCT_RATES = ["10.5", "17.5", "30", "33", "39"] as const;

const IRD_PRIMARY_WEIGHTS = [3, 2, 7, 6, 5, 4, 3, 2] as const;
const IRD_SECONDARY_WEIGHTS = [7, 4, 3, 2, 5, 2, 7, 6] as const;

/** Checks IRD's Mod-11 check digit for a hint in the browser. */
export function isValidIrdCheckDigit(value: string): boolean {
  const digits = value.replace(/[\s-]/g, "");
  if (!/^\d{8,9}$/.test(digits)) return false;
  const numeric = Number(digits);
  if (numeric < 10_000_000 || numeric > 150_000_000) return false;
  const padded = digits.padStart(9, "0");
  const base = [...padded.slice(0, 8)].map(Number);
  const checkDigit = Number(padded[8]);
  const check = (weights: readonly number[]): number => {
    const sum = base.reduce((total, digit, index) => total + digit * weights[index], 0);
    const remainder = sum % 11;
    return remainder === 0 ? 0 : 11 - remainder;
  };
  const primary = check(IRD_PRIMARY_WEIGHTS);
  if (primary < 10) return primary === checkDigit;
  const secondary = check(IRD_SECONDARY_WEIGHTS);
  return secondary < 10 && secondary === checkDigit;
}

const PERIOD_DAYS: Partial<Record<PayFrequency, number>> = {
  weekly: 7,
  fortnightly: 14,
  four_weekly: 28,
};

/** The last day of a pay period starting on `start`, or null if `start` isn't a valid start for `frequency`. */
export function payPeriodEndFor(start: string, frequency: PayFrequency): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return null;
  const days = PERIOD_DAYS[frequency];
  if (days) return addDays(start, days - 1);
  if (!start.endsWith("-01")) return null;
  return monthEndOf(start);
}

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

export type PayRunTabKey = "people" | "filing" | "pay" | "payslips" | "totals";

/**
 * The tabs on a pay run, so each step has its own page instead of one long one.
 * A draft has nothing to file or pay yet. A voided pay run keeps its wage
 * payments only where the books record them (Accounting on).
 */
export function payRunTabs(status: "draft" | "approved" | "voided", accountingOn: boolean): Array<{ key: PayRunTabKey; label: string }> {
  const tabs: Array<{ key: PayRunTabKey; label: string }> = [{ key: "people", label: "People" }];
  if (status === "approved") tabs.push({ key: "filing", label: "Payday filing" });
  if (status === "approved" || (status === "voided" && accountingOn)) tabs.push({ key: "pay", label: "Pay wages" });
  if (status === "approved") tabs.push({ key: "payslips", label: "Payslips" });
  tabs.push({ key: "totals", label: status === "draft" ? "Totals" : "Totals and costs" });
  return tabs;
}

/**
 * IRD periods split into those with anything still owing (oldest first: the
 * next one due is on top) and the finished ones, kept in the order given.
 */
export function splitIrdPeriods<T extends { start: string; totalOwing: string }>(periods: readonly T[]): { toPay: T[]; finished: T[] } {
  const toPay = periods.filter((period) => period.totalOwing !== "0.00").sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  const finished = periods.filter((period) => period.totalOwing === "0.00");
  return { toPay, finished };
}
