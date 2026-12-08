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

// What a batch will probably cost (WKE1-WKE3). Pure: no database.

export const RATE_BASES = ["piece", "gram", "batch", "stone", "stamp", "engraving"] as const;
export type RateBasis = (typeof RATE_BASES)[number];
export const RATE_BASIS_WORDS: Record<RateBasis, string> = { piece: "A piece", gram: "A gram", batch: "A batch", stone: "A stone set", stamp: "A stamp", engraving: "An engraving" };
/** The extras a piece can have that a rate can be charged on (WKE4). */
export const EXTRA_BASES = ["stone", "stamp", "engraving"] as const;
export type PieceExtras = { stones: number; stamps: number; engravings: number };
const EXTRA_OF: Record<(typeof EXTRA_BASES)[number], keyof PieceExtras> = { stone: "stones", stamp: "stamps", engraving: "engravings" };
export const BATCH_FINISHES = ["hand_finish", "cast_only"] as const;
export type BatchFinish = (typeof BATCH_FINISHES)[number];
export const BATCH_FINISH_WORDS: Record<BatchFinish, string> = { hand_finish: "Hand finish", cast_only: "Cast only" };

export type Rate = { id: string; label: string; batchKind: "casting" | "plating"; finish: BatchFinish | null; metal: string | null; basis: RateBasis; amount: string };
export type EstimateLine = { label: string; basis: RateBasis; measure: string; amount: string };
export type BatchEstimate = {
  /** Null when no rate applies to this batch. */
  total: string | null;
  lines: EstimateLine[];
  /** What the estimate leaves out and why, e.g. pieces a per-gram rate needs a weight for. */
  missing: string[];
};

/**
 * An estimate of a batch from the usual rates (WKE2), before GST: each
 * rate for this kind of batch, its finish and a piece's metal, times the
 * pieces, their grams, or once for the batch. A per-gram rate counts only
 * the pieces whose weight is known, and says how many it left out.
 */
export function estimateBatch(batch: { kind: "casting" | "plating"; finish: BatchFinish | null }, pieces: ReadonlyArray<{ metal: string | null; quantity: string; weightGrams: string | null; extras?: PieceExtras }>, rates: readonly Rate[]): BatchEstimate {
  const lines: EstimateLine[] = [];
  const missing: string[] = [];
  let total = ZERO_DECIMAL;
  for (const rate of rates) {
    if (rate.batchKind !== batch.kind) continue;
    if (rate.finish !== null && rate.finish !== batch.finish) continue;
    const mine = pieces.filter((piece) => rate.metal === null || (piece.metal ?? "").trim().toLowerCase() === rate.metal.trim().toLowerCase());
    let measure = ZERO_DECIMAL;
    if (rate.basis === "batch") measure = dec("1");
    else if (rate.basis === "piece") measure = mine.reduce<Decimal>((sum, piece) => add(sum, dec(piece.quantity)), ZERO_DECIMAL);
    else if (rate.basis !== "gram") {
      // WKE4: charged on what's done to the piece, however many of it there are.
      const extra = EXTRA_OF[rate.basis];
      measure = mine.reduce<Decimal>((sum, piece) => add(sum, dec(String(piece.extras?.[extra] ?? 0))), ZERO_DECIMAL);
    } else {
      const weighed = mine.filter((piece) => piece.weightGrams !== null);
      measure = weighed.reduce<Decimal>((sum, piece) => add(sum, dec(piece.weightGrams!)), ZERO_DECIMAL);
      if (weighed.length < mine.length) missing.push(`${rate.label}: ${mine.length - weighed.length} ${mine.length - weighed.length === 1 ? "piece has" : "pieces have"} no weight yet.`);
    }
    if (!isPositive(measure)) continue;
    const amount = truncate(add(mulDiv(dec(rate.amount), measure, dec("1"), 6), dec("0.005")), 2);
    total = add(total, amount);
    lines.push({ label: rate.label, basis: rate.basis, measure: toFixedString(measure, rate.basis === "gram" ? 3 : 0).replace(/\.?0+$/, "") || "0", amount: toFixedString(amount, 2) });
  }
  return { total: lines.length ? toFixedString(total, 2) : null, lines, missing };
}
