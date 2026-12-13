import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { BankHealth } from "@/components/home/home";
import { PageDashboardFrame } from "@/components/page-dashboard";

vi.mock("next/link", () => ({ default: "a" }));
vi.mock("@/components/destination-art", () => ({ PageHeadingArt: () => null }));
vi.mock("@/components/hooks", () => ({
  useApiData: () => ({
    data: {
      bankAccounts: [
        { id: "current", name: "Current", unreconciledCount: 2 },
        { id: "new", name: "New", unreconciledCount: 0 },
        { id: "done", name: "Done", unreconciledCount: 0, lastLineDate: "2026-12-01" },
      ].map((account) => ({
        ...account, isActive: true, feed: { active: false }, ledgerBalance: "0.00", statementBalance: null,
      })),
    },
  }),
}));

describe("Business home pages", () => {
  it("keeps the title and controls available when the cards are hidden", () => {
    for (const hidden of [true, false]) {
      const props = {
        hidden, title: "Sales overview", children: "Pipeline", customise: "Choose cards", onToggleHidden: vi.fn(),
      };
      const html = renderToStaticMarkup(createElement(PageDashboardFrame, props));
      expect(html.match(/<h1\b/g)).toHaveLength(1);
      expect(html).toContain("Sales overview");
      expect(html).toContain(hidden ? "Show dashboard" : "Dashboard options");
      expect(html.includes("Pipeline")).toBe(!hidden);
      expect(html).not.toContain("Choose cards");
    }
  });

  it("keeps the existing controls on an embedded dashboard", () => {
    const props = {
      hidden: true, children: "Cards", onToggleHidden: vi.fn(),
    };
    const html = renderToStaticMarkup(createElement(PageDashboardFrame, props));
    expect(html).toContain("Show dashboard");
    expect(html).not.toContain("<h1");
  });

  it("opens the selected account and only suggests import before its first statement", () => {
    const html = renderToStaticMarkup(createElement(BankHealth, { organisationId: "org", currency: "NZD" }));
    expect(html).toContain('href="/operations/bank-accounts/current">Reconcile 2 items');
    expect(html).toContain('href="/operations/bank-accounts/new?tab=import">No statement yet');
    expect(html).toContain('href="/operations/bank-accounts/done">All reconciled');
    expect(html).toContain('href="/operations/bank-accounts">View all');
  });
});
