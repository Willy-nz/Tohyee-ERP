import { add, cmp, dec, type Decimal, divide, isPositive, isZero, mul, roundHalfUp, ZERO_DECIMAL } from "@/lib/money/decimal";
import type { ImputationBasis } from "@/lib/tax/income/dividend-credits";
import { money, type TaxpayerType, type Treatment } from "@/lib/tax/income/rules";

/*
 * Dividends received in a year (ITX83-ITX85): what they add to income, the
 * credits that can be claimed, and when the books alone prove how a typed
 * total of credits was entered. Pure and browser-safe.
 */

/** What income already holds for a dividend. */
export const DIVIDEND_BOOKED = ["cash", "full", "not_booked"] as const;
export type DividendBooked = (typeof DIVIDEND_BOOKED)[number];
export const DIVIDEND_BOOKED_LABELS: Record<DividendBooked, string> = { cash: "The cash received", full: "The full dividend, with credits", not_booked: "Nothing yet" };

export type DividendInput = { netReceived: string; imputationCredit: string; rwt: string; booked: DividendBooked };
export type DividendCheck = { full: string; claimable: string; overLimit: boolean };

/** Net, credits and RWT together; the most that can be claimed is 28% of that (IR4 guide 2026, question 14). */
export function dividendCheck(dividend: DividendInput): DividendCheck {
  const full = add(add(dec(dividend.netReceived), dec(dividend.imputationCredit)), dec(dividend.rwt));
  const limit = roundHalfUp(mul(full, dec("0.28")), 2);
  const overLimit = cmp(dec(dividend.imputationCredit), limit) > 0;
  return { full: money(full), claimable: overLimit ? money(limit) : money(dec(dividend.imputationCredit)), overLimit };
}

export type DividendTotals = { imputationCredits: Decimal; imputationToAdd: Decimal; rwt: Decimal; rwtToAdd: Decimal; notBooked: Decimal; full: Decimal };

/** The limit is IRD's for a company's return; anyone else's credits count as typed, with a warning (ITX84). */
export function dividendTotals(dividends: readonly DividendInput[], type: TaxpayerType): DividendTotals {
  const totals: DividendTotals = { imputationCredits: ZERO_DECIMAL, imputationToAdd: ZERO_DECIMAL, rwt: ZERO_DECIMAL, rwtToAdd: ZERO_DECIMAL, notBooked: ZERO_DECIMAL, full: ZERO_DECIMAL };
  for (const dividend of dividends) {
    const check = dividendCheck(dividend);
    const credit = dec(dividend.imputationCredit);
    totals.imputationCredits = add(totals.imputationCredits, type === "company" ? dec(check.claimable) : credit);
    totals.rwt = add(totals.rwt, dec(dividend.rwt));
    totals.full = add(totals.full, dec(check.full));
    if (dividend.booked === "full") continue;
    totals.imputationToAdd = add(totals.imputationToAdd, credit);
    totals.rwtToAdd = add(totals.rwtToAdd, dec(dividend.rwt));
    if (dividend.booked === "not_booked") totals.notBooked = add(totals.notBooked, dec(dividend.netReceived));
  }
  return totals;
}

/** Whether credits are exactly 28/72 of an amount (it's the cash) or 28/100 (it's the full dividend). */
export function basisFromRatio(amount: Decimal, credits: Decimal): ImputationBasis | null {
  if (!isPositive(amount) || !isPositive(credits)) return null;
  const of = (parts: string) => roundHalfUp(divide(mul(amount, dec("28")), dec(parts), 6), 2);
  if (cmp(of("72"), credits) === 0) return "net";
  if (cmp(of("100"), credits) === 0) return "gross";
  return null;
}

const DIVIDEND_NAME = /\bdividends?\b/i;
const CREDIT_WORDS = /imputation|dividend|gross(ed)?[ -]?up/i;
export type ProvenBasis = { basis: ImputationBasis; accounts: string; amount: string };

/**
 * How a typed total of credits was entered, only when the books prove it
 * (ITX85): the income accounts named as dividends hold exactly the cash, or
 * exactly the full dividend, for fully imputed credits. Anything else that
 * could already hold the credits means asking.
 */
export function provenBasis(input: {
  credits: Decimal;
  accounts: ReadonlyArray<{ code: string; name: string; side: "income" | "expense"; amount: Decimal; treatment: Treatment }>;
  adjustments: ReadonlyArray<{ description: string; amount: Decimal }>;
  /** Income typed outside the books: it's one figure, and can hold dividends or their credits. */
  otherIncome: Decimal;
}): ProvenBasis | null {
  if (!isZero(input.otherIncome)) return null;
  const named = input.accounts.filter((account) => account.side === "income" && DIVIDEND_NAME.test(account.name) && !isZero(account.amount));
  if (named.length === 0 || named.some((account) => account.treatment !== "full")) return null;
  if (input.accounts.some((account) => /imputation/i.test(account.name) && !isZero(account.amount))) return null;
  if (input.adjustments.some((entry) => CREDIT_WORDS.test(entry.description) || cmp(entry.amount, input.credits) === 0)) return null;
  const amount = named.reduce((sum, account) => add(sum, account.amount), ZERO_DECIMAL);
  const basis = basisFromRatio(amount, input.credits);
  return basis ? { basis, accounts: named.map((account) => `${account.code} ${account.name}`).join(", "), amount: money(amount) } : null;
}

export function provenText(proven: ProvenBasis, credits: string): string {
  return proven.basis === "net"
    ? `${proven.accounts} holds ${proven.amount}, exactly the cash for ${credits} of credits at 28:72, so the credits are added to income.`
    : `${proven.accounts} holds ${proven.amount}, exactly the full dividend for ${credits} of credits, so nothing is added.`;
}

export const DIVIDEND_LIMIT_NOTE = "A dividend carries more credits than 28% of the full dividend, so only 28% is claimed (IR4 guide, question 14).";
export const DIVIDEND_LIMIT_CHECK = "A dividend carries more credits than 28% of the full dividend, the most a company can attach. Check its statement: the credits count as typed.";
export const DIVIDEND_RWT_NOTE = "RWT on the dividends listed is added to the tax credits typed for the year. If you'd already typed it there, take it off.";
