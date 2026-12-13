import { dec, isZero, sub, toFixedString } from "@/lib/money/decimal";
import { signedNet } from "@/lib/sales-platforms/payout-match";

type Check = {
  net: string; direction: string; currency: string; base: string;
  posted: string | null; costs: string; expectedCosts: string | null;
  matched: boolean; missing: number; addsUp: boolean | null; paid: boolean;
};

export function comparePayout(input: Check) {
  const issues: string[] = [];
  const expected = signedNet(input.net, input.direction);
  const comparable = input.currency === input.base;
  const gap = !comparable || input.posted === null ? null : sub(expected, dec(input.posted));
  if (!input.paid) issues.push("Not paid");
  if (!comparable) issues.push("Different currencies");
  if (input.addsUp === null) issues.push("Settlement unavailable");
  else if (!input.addsUp) issues.push("Settlement does not add up");
  if (input.missing) issues.push("Orders missing from books");
  if (input.posted === null) issues.push("No posted transfer");
  else {
    if (gap && !isZero(gap)) issues.push("Transfer differs");
    if (comparable && input.expectedCosts !== null && !isZero(sub(dec(input.expectedCosts), dec(input.costs)))) {
      issues.push("Fees or adjustments differ");
    }
    if (!input.matched) issues.push("Bank match outstanding");
  }
  return { expected: toFixedString(expected, 2), difference: gap === null ? null : toFixedString(gap, 2), issues };
}

/** A split match returns the same bank-side journal line once per statement line. */
export function groupBankMatches<T extends {external_id:string; reconciled_line_id:string|null; reconciled_line_date:string|null}>(rows: T[]) {
  const payouts = new Map<string, {payout:T; dates:string[]}>();
  for (const row of rows) {
    const group = payouts.get(row.external_id) ?? { payout: row, dates: [] as string[] };
    if (row.reconciled_line_id && row.reconciled_line_date) group.dates.push(row.reconciled_line_date);
    payouts.set(row.external_id, group);
  }
  return [...payouts.values()].map(({payout, dates}) => ({payout, dates: dates.sort()}));
}
