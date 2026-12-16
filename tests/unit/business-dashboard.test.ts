import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { BankHealth } from "@/components/home/home";
import { PageDashboardFrame } from "@/components/page-dashboard";

vi.mock("next/link", () => ({ default: "a" }));
vi.mock("@/components/destination-art", () => ({ PageHeadingArt: () => null }));
vi.mock("@/components/hooks", () => ({
  useApiData: (path: string) => path.endsWith("/usage") ? { data: { accounts: [
    ...["current", "fx", "new", "done"].map(accountId => ({ accountId, usage: "business" })),
    { accountId: "mixed", usage: "mixed", usageLabel: "Mixed use", toReview: 3 },
  ] } } : ({
    data: {
      bankAccounts: [
        { id: "current", name: "Current", unreconciledCount: 2, ledgerBalance: "125.37", statementBalance: "150.38" },
        { id: "fx", name: "Foreign", isForeign: true, statementCurrency: "USD", foreignBalance: "99.10", ledgerBalance: "800.00", statementBalance: "100.00", unreconciledCount: 0, lastLineDate: "2026-12-01" },
        { id: "mixed", name: "Shared card", statementBalance: "6342.12", unreconciledCount: 3 },
        { id: "new", name: "New", unreconciledCount: 0 },
        { id: "done", name: "Done", unreconciledCount: 0, lastLineDate: "2026-12-01" },
      ].map((account) => ({
        isActive: true, feed: { active: false }, ledgerBalance: "0.00", statementBalance: null, ...account,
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

  it("compares the statement and books in the account currency and flags a mismatch", () => {
    const html = renderToStaticMarkup(createElement(BankHealth, { organisationId: "org", currency: "NZD" }));
    expect(html).toContain("<dt>Statement balance</dt><dd>150.38</dd>");
    expect(html).toContain("<dt>Balance in Tohyee</dt><dd>125.37</dd>");
    expect(html).toContain("<dt>Balance difference</dt><dd>25.01</dd>");
    expect(html).toContain("25.01");
    expect(html).toContain("0.90");
    expect(html).not.toContain("800.00");
    expect(html).toContain("Review difference");
    expect(html).toContain("current?tab=lines");
    expect(html).not.toContain("new?tab=lines");
  });

  it("routes mixed-use accounts to review without showing private balances", () => {
    const html = renderToStaticMarkup(createElement(BankHealth, { organisationId: "org", currency: "NZD" }));
    expect(html).toContain("Review 3 items");
    expect(html).not.toContain("6,342.12");
    expect(html).not.toContain("mixed?tab=lines");
  });

  it("opens the selected account and only suggests import before its first statement", () => {
    const html = renderToStaticMarkup(createElement(BankHealth, { organisationId: "org", currency: "NZD" }));
    expect(html).toContain('href="/operations/bank-accounts/current">Reconcile 2 items');
    expect(html).toContain('href="/operations/bank-accounts/new?tab=import">No statement yet');
    expect(html).toContain('href="/operations/bank-accounts/done">All reconciled');
    expect(html).toContain('href="/operations/bank-accounts">View all');
  });
});
