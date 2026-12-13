import { expect, test } from "vitest";
import { comparePayout, groupBankMatches } from "@/lib/sales-platforms/compare-payout";

const input = {
  net: "49.38", direction: "DEPOSIT", currency: "NZD", base: "NZD",
  posted: "49.38", costs: "-2.52", expectedCosts: "-2.52", matched: true,
  missing: 0, addsUp: true, paid: true
};

test("settlement compares the actual transfer and costs independently", () => {
  expect(comparePayout(input)).toEqual({ difference: "0.00", issues: [], expected: "49.38" });
  expect(comparePayout({...input, posted:"49.37", costs:"-2.51"}).issues).toHaveLength(2);
  expect(comparePayout({...input, direction:"WITHDRAWAL", posted:"-49.38"}).difference).toBe("0.00");
});

test("missing evidence is never treated as a clean comparison", () => {
  expect(comparePayout({...input, posted:null}).difference).toBeNull();
  expect(comparePayout({...input, currency:"USD"}).difference).toBeNull();
  expect(comparePayout({...input, matched:false, missing:2, addsUp:null}).issues).toHaveLength(3);
  expect(comparePayout({...input, paid:false}).issues.length).toBeGreaterThan(0);
});

test("one payout split across bank deposits still counts as one transfer", () => {
  const row = {external_id:"p1", reconciled_line_date:"2026-10-08", reconciled_line_id:"3"};
  const split = groupBankMatches([row, {...row,reconciled_line_date:"2026-10-09",reconciled_line_id:"4"}]);
  expect(split).toHaveLength(1);
  expect(split[0].dates).toEqual(["2026-10-08","2026-10-09"]);
});
