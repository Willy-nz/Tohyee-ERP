import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ConsolidationWorkpaper } from "@/components/consolidation-workpaper";
import { approvalBlock, approvalWarning } from "@/lib/consolidation/snapshots";
import type { ConsolidatedReport } from "@/lib/consolidation/types";
import { pairSchedule, profitBridge } from "@/lib/consolidation/workpaper";

const pairs = pairSchedule([{
  from: "us", to: "nz", basis: "accounts", groupKey: "6910", label: "6500", kind: "average",
  period: "2026-10-01", rate: "1.7", local: "1000.00", group: "1700.00",
}]);
const report: ConsolidatedReport = {
  kind: "profit_and_loss", currencyCode: "NZD", from: "2026-10-01", to: "2026-10-31",
  yearStart: "2026-04-01", notices: [], totals: [], sections: [],
  group: {
    id: "1", name: "Group", parentOrganisationId: "nz", stewardOrganisationId: "nz", currencyCode: "NZD",
    version: 1, createdAt: "2026-10-01", updatedAt: "2026-10-01", createdByEmail: "owner@example.com",
    formerMembers: [], members: [
      { organisationId: "nz", name: "Parent", currencyCode: "NZD", effectiveFrom: null, effectiveTo: null },
      { organisationId: "us", name: "Trading", currencyCode: "USD", effectiveFrom: null, effectiveTo: null },
    ],
  },
  workpaper: { pairs, profit: profitBridge({ us: "-5100.00", nz: "-1000.00" }, pairs, [], "-6100.00", "1700.00") },
};

it("CO17 shows the local code, group code, rate and missing side even with no net profit impact", () => {
  const html = renderToStaticMarkup(createElement(ConsolidationWorkpaper, { report }));
  for (const text of ["6500", "6910", "Profit reconciliation", "1.7", "One side nets to zero"]) expect(html).toContain(text);
  // A difference is the reviewer's to accept, never hidden and never a flat refusal.
  expect(approvalBlock(report)).toBeNull();
  expect(approvalWarning(report)).toMatch(/differences/);
});

it("refuses legacy, unbalanced and unexplained copies and permits a clean bridge", () => {
  expect(approvalBlock({ ...report, workpaper: undefined })).toMatch(/fresh/);
  expect(approvalBlock({ ...report, kind: "balance_sheet", workpaper: { pairs: [] } })).toMatch(/balance/);
  const clean = { ...report, workpaper: { pairs: [], profit: profitBridge({ nz: "1.00" }, [], [], "1.00", "0.00") } };
  expect(approvalBlock(clean)).toBeNull();
  expect(approvalWarning(clean)).toBeNull();
  expect(approvalBlock({ ...clean, notices: ["Stale map"] })).toBeNull();
  expect(approvalWarning({ ...clean, notices: ["Stale map"] })).toMatch(/warnings/);
  // Warnings never let through a copy that doesn't add up.
  expect(approvalBlock({ ...report, notices: ["Stale map"], workpaper: { pairs, profit: profitBridge({ nz: "1.00" }, [], [], "1.01", "0.00") } })).toMatch(/profit bridge/);
  expect(approvalBlock({ ...report, workpaper: { pairs: [], profit: profitBridge({ nz: "1.00" }, [], [], "1.01", "0.00") } })).toMatch(/profit bridge/);
});
