import { expect, it } from "vitest";
import { dec, mul, toFixedString } from "@/lib/money/decimal";
import { pairSchedule, profitBridge, sourceAmounts } from "@/lib/consolidation/workpaper";

it("CO17 reconciles six translated contributions without hiding missing balances", () => {
  const contributions = Object.fromEntries([
    ["NZ", "1000", "1"], ["AU", "100", "1.10"], ["UK", "50", "2"],
    ["CN", "500", "0.20"], ["IN", "5000", "0.02"], ["BR", "250", "0.40"],
  ].map(([id, local, rate]) => [id, toFixedString(mul(dec(local), dec(rate)), 2)]));
  const item = { from: "NZ", to: "UK", label: "4000", groupKey: "4000", basis: "accounts" as const,
    local: "-100.00", group: "-100.00", rate: "1", period: "2026-10-01", kind: "average" as const };
  const pairs = pairSchedule([item, { ...item, from: "UK", to: "NZ", local: "50.00", group: "100.00", rate: "2" }]);
  expect(pairs[0]).toMatchObject({ difference: "0.00", status: "agrees" });
  const entries = [{ id: "1", date: "2026-10-31", organisationId: "AU", accountCode: "6000", effect: "-40.00" }];
  expect(profitBridge(contributions, pairs, entries, "1470.00", "0.00")).toMatchObject({ combined: "1510.00", adjustments: "-40.00", unexplained: "0.00" });
  const missing = pairSchedule([item]);
  expect(missing[0].status).toBe("one_sided");
  expect(profitBridge(contributions, missing, entries, "1471.00", "-100.00")).toMatchObject({ automatic: "-100.00", restored: "100.00", unexplained: "1.00" });
  expect(pairSchedule([item, { ...item, group: "100.00", basis: "contacts" }])).toHaveLength(2);
});

it("CO17 isolates marked sources and rounds each rate bucket once", () => {
  const rows = ["1.00", "2.00", "800.00"].map((value, i) => ({ accountId: i === 2 ? "external" : "marked", date: "2026-10-01", debit: dec(value), credit: dec("0") }));
  const run = () => sourceAmounts(rows, new Map([["marked", "NZ"]]), () => "average", () => dec("1.005"), "2026-10-01", "2026-10-31");
  expect(run()).toEqual([{ accountId: "marked", period: "2026-10-01", kind: "average", local: "3.00", rate: "1.005", group: "3.02" }]);
  expect(run()).toEqual(run());
});
it("allocates one cent across two marked accounts sharing a line", () => {
  const rows = ["2", "1"].map((accountId) => ({ accountId, date: "2026-03-17", debit: dec("0.01"), credit: dec("0") }));
  const run = () => sourceAmounts(rows, new Map([["1", "NZ"], ["2", "NZ"]]), () => "current", () => dec("0.50"), null, "2026-03-31", () => "1290");
  const result = run();
  expect(result.map((row) => row.group)).toEqual(["0.01", "0.00"]);
  rows.reverse();
  expect(run()).toEqual(result);
});

it("keeps opposite pair differences visible when the report nets to zero", () => {
  const source = { from: "NZ", to: "AU", label: "1150", groupKey: "1150", basis: "accounts" as const, period: "2026-10-31",
    group: "100.00", local: "100.00", rate: "1", kind: "current" as const };
  const pairs = pairSchedule([source, { ...source, to: "BR", group: "-100.00", local: "-100.00" }]);
  expect(pairs.map((p) => p.difference)).toEqual(["100.00", "-100.00"]);
});
