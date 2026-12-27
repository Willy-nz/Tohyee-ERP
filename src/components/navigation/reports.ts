import type { Menu } from "@/components/navigation";
import { section } from "@/components/navigation/links";

export const REPORTS_MENU: Menu = {
  label: "Reports",
  groups: [
    {
      heading: "Financial statements",
      links: [
        ...section("Statements", [
          { href: "/operations/reports?report=pnl", label: "Profit and loss" },
          { href: "/operations/reports?report=bs", label: "Balance sheet" },
          { href: "/operations/reports?report=tb", label: "Trial balance" },
          { href: "/operations/reports?report=equity", label: "Changes in equity" },
          { href: "/operations/reports?report=cashflow", label: "Cash flows" },
          { href: "/operations/reports?report=statements", label: "Annual financial statements" },
        ]),
        ...section("Detail", [
          { href: "/operations/reports?report=ledger", label: "General ledger" },
          { href: "/operations/reports?report=transactions", label: "Account transactions" },
          { href: "/operations/reports?report=journals", label: "Journal report" },
          { href: "/operations/reports?report=bankrec", label: "Bank reconciliation" },
          // Lists of invoices, bills or ledger lines, filtered and kept under a name.
          { href: "/operations/saved-searches", label: "Saved searches" },
        ]),
        ...section("Who owes what", [
          { href: "/operations/reports?report=aged", label: "Aged receivables" },
          { href: "/operations/reports?report=payables", label: "Aged payables" },
        ]),
      ],
    },
    {
      heading: "Business",
      links: [
        ...section("Budgets and forecasts", [
          { href: "/operations/budgets", label: "Budgets" },
          { href: "/operations/reports?report=budget", label: "Budget vs actual" },
          { href: "/operations/reports/cash-flow-forecast", label: "Cash flow forecast" },
        ]),
        ...section("Sales, stock and assets", [
          { href: "/operations/reports?report=stock", label: "Stock valuation" },
          { href: "/operations/reports?report=sales", label: "Sales by salesperson", module: "reporting" },
          { href: "/operations/fixed-assets/register", label: "Fixed asset register" },
          { href: "/operations/reports/consolidation", label: "Consolidation" },
        ]),
        ...section("Projects", [
          { href: "/operations/project-reports/profitability", label: "Project profitability" },
          { href: "/operations/project-reports/time", label: "Time report" },
        ]),
      ],
    },
    {
      heading: "Custom reports",
      links: [
        { href: "/operations/reports?view=custom", label: "New custom report", minRole: "bookkeeper" },
        { href: "/operations/reports?view=drafts", label: "Drafts" },
        { href: "/operations/reports?view=published", label: "Published" },
        { href: "/operations/reports?view=archived", label: "Archived" },
      ],
    },
    {
      heading: "Not-for-profit",
      links: [
        { href: "/operations/settings/tracking", label: "Set up fund tracking", minRole: "admin", module: "notForProfit" },
        { href: "/operations/reports?report=pnl", label: "Fund activity", module: "notForProfit" },
        { href: "/operations/budgets", label: "Budgets by fund", module: "notForProfit" },
      ],
    },
  ],
};
