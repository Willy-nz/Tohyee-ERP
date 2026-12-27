/*
 * Amounts as people type or paste them. Tohyee prints "1,250.50", so that,
 * "$1,250.50" and "1 250.50" are understood on screen and become "1250.50"
 * before anything is added up or sent. Only properly grouped thousands count:
 * "1,25" stays as typed, and the server (src/lib/money/decimal.ts) still takes
 * plain decimal strings only. Browser-safe, no imports.
 */

const SIGN = String.raw`(-?)\s*\$?\s*(-?)`;
const PLAIN = new RegExp(String.raw`^${SIGN}(\d+(?:\.\d+)?)$`);
const GROUPED = new RegExp(String.raw`^${SIGN}(\d{1,3}(?:([,\s])\d{3})(?:\4\d{3})*(?:\.\d+)?)$`);

/** "$1,250.50" -> "1250.50". Anything that isn't clearly one amount comes back as typed, for the field to mark. */
export function normaliseTypedAmount(typed: string): string {
  const text = typed.trim();
  const match = PLAIN.exec(text) ?? GROUPED.exec(text);
  if (!match || (match[1] && match[2])) return text;
  return `${match[1] || match[2]}${match[3].replace(/[,\s]/g, "")}`;
}

const NEGATIVE = "This can't be negative.";
const NOT_A_NUMBER = "Use a number like 1250.50.";

/** What's wrong with an amount as it stands, or null. A blank one is the form's business. */
export function typedAmountProblem(typed: string, options: { negative?: boolean } = {}): string | null {
  const value = normaliseTypedAmount(typed);
  if (value === "") return null;
  if (!/^-?\d+(?:\.\d+)?$/.test(value)) return NOT_A_NUMBER;
  return value.startsWith("-") && options.negative === false ? NEGATIVE : null;
}

/** Whether more typing could still make this an amount ("1,2" on the way to "1,250"), so it isn't marked too soon. */
export function couldBecomeAmount(typed: string): boolean {
  const text = typed.trim();
  return /^-?\s*\$?\s*-?(?:\d*\.?\d*|\d{1,3}(?:,\d{3})*,\d{0,3}|\d{1,3}(?:,\d{3})+\.\d*|\d{1,3}(?:\s\d{3})*\s\d{0,3}|\d{1,3}(?:\s\d{3})+\.\d*)$/.test(text);
}
