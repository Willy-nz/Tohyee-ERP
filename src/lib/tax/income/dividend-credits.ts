import { add, type Decimal, isPositive, ZERO_DECIMAL } from "@/lib/money/decimal";

/*
 * Whether this year's typed credits are already in income (ITX72-ITX74).
 * A dividend is taxable with its imputation credits, and interest and
 * dividends with the RWT taken off them. Tohyee can't tell from the books
 * which way they were entered, so a person says; until then it warns. Credits
 * brought forward from an earlier year are never income. Pure and
 * browser-safe.
 */

/** "gross": the income already includes the credits. "net": only what was received is in, so the credits are added. */
export const IMPUTATION_BASES = ["gross", "net"] as const;
export type ImputationBasis = (typeof IMPUTATION_BASES)[number];
export const IMPUTATION_BASIS_LABELS: Record<ImputationBasis, string> = {
  gross: "Yes, dividends are in with their credits",
  net: "No, only the cash received is in: add the credits",
};

export type CreditsInIncome = {
  /** This year's imputation credits added to income. */
  imputationAdded: Decimal;
  /** RWT added to income. */
  rwtAdded: Decimal;
  /** Credits are typed and nobody has said whether income includes them: the figures can't be relied on. */
  imputationUnanswered: boolean;
};

/** `basis` undefined: the caller's income is already taxable income (ITX58-ITX61). Null: not answered. */
export function creditsInIncome(input: { imputationCredits: Decimal; basis: ImputationBasis | null | undefined; rwtNotInIncome: Decimal | null | undefined }): CreditsInIncome {
  const some = isPositive(input.imputationCredits);
  return {
    imputationAdded: some && input.basis === "net" ? input.imputationCredits : ZERO_DECIMAL,
    rwtAdded: input.rwtNotInIncome ?? ZERO_DECIMAL,
    imputationUnanswered: some && input.basis === null,
  };
}

export function totalAdded(credits: CreditsInIncome): Decimal {
  return add(credits.imputationAdded, credits.rwtAdded);
}

export const IMPUTATION_UNANSWERED_WARNING =
  "Imputation credits are typed, but not whether income already includes them. If it doesn't, the tax is too low, and any loss or credits carried forward are wrong. Answer it under IRD's figures.";
export const ALLOWABLE_CREDITS_NOTE = "Imputation credits come off the tax as typed. Type only allowable credits: Tohyee doesn't check the limit for each dividend.";
export const RWT_UNANSWERED_NOTE =
  "Tax credits are typed. If any are RWT on interest or dividends recorded after tax, that RWT is income too: type it as RWT not yet in income (0.00 if there's none).";
