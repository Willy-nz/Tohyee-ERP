import { add, cmp, dec, type Decimal, isPositive, mulDiv, sub, toFixedString, truncate, ZERO_DECIMAL } from "@/lib/money/decimal";

/*
 * Splitting a cost across jobs (WKC2-WKC4). Pure: no database.
 */

export const SPLIT_METHODS = ["weight", "even", "job"] as const;
export type SplitMethod = (typeof SPLIT_METHODS)[number];
export const SPLIT_WORDS: Record<SplitMethod, string> = { weight: "By weight, one metal", even: "Evenly per piece", job: "All to one job" };

export type Share = { jobId: string; amount: string };

/**
 * Splits an amount across jobs in proportion to each one's measure (its
 * weight in grams, or how many pieces it is). Each share is cut to whole
 * cents; the cents left over go to the job with the biggest measure (the
 * first of them, when there's a tie), so the shares always add up to the
 * amount.
 */
export function splitAmount(amount: string, parts: ReadonlyArray<{ jobId: string; measure: string }>): Share[] {
  if (parts.length === 0) throw new Error("Nothing to split across.");
  const total = dec(amount);
  const measures = parts.map((part) => dec(part.measure));
  if (measures.some((measure) => !isPositive(measure))) throw new Error("Every measure must be above zero.");
  const whole = measures.reduce<Decimal>((sum, measure) => add(sum, measure), ZERO_DECIMAL);
  const shares = measures.map((measure) => truncate(mulDiv(total, measure, whole, 6), 2));
  const left = sub(total, shares.reduce<Decimal>((sum, share) => add(sum, share), ZERO_DECIMAL));
  let biggest = 0;
  measures.forEach((measure, index) => {
    if (cmp(measure, measures[biggest]) > 0) biggest = index;
  });
  shares[biggest] = add(shares[biggest], left);
  return parts.map((part, index) => ({ jobId: part.jobId, amount: toFixedString(shares[index], 2) }));
}
