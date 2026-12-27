import type { Menu } from "@/components/navigation";
import { section } from "@/components/navigation/links";

export const ACCOUNTING_MENU: Menu = {
  // : the old Accountant menu split into Accounting, Tax and Settings.
  label: "Accounting",
  groups: [
    {
      heading: "Ledger",
      links: [
        ...section("Ledger", [
          { href: "/operations/ledger-journals", label: "Journals" },
          { href: "/operations/accounts", label: "Chart of accounts" },
          // A person going over the AI's work and the month (BC1-BC9).
          { href: "/operations/books-check", label: "Books check", minRole: "bookkeeper" },
        ]),
        // Prepayments, income in advance and accruals: a month-end job, so it sits with closing.
        ...section("Month end", [{ href: "/operations/spreading", label: "Spreading" }]),
        ...section("Year end", [
          { href: "/operations/period-close", label: "Period close" },
          { href: "/operations/reports/accountant-pack", label: "Year-end pack" },
          // The statements themselves are a report now; this page keeps signing and performance reports.
          { href: "/operations/reports?report=statements", label: "Financial statements" },
          { href: "/operations/reports/financial-statements", label: "Signing and performance reports" },
        ]),
        // Products and services are also under Sales; the owner looked for them here (2 Oct 2026).
        ...section("Inventory", [
          { href: "/operations/items", label: "Products and services" },
          { href: "/operations/inventory", label: "Stock" },
        ]),
      ],
    },
    {
      heading: "Assets",
      links: [
        ...section("Fixed assets", [
          { href: "/operations/fixed-assets", label: "Fixed assets" },
          { href: "/operations/fixed-assets/depreciation", label: "Depreciation" },
        ]),
        ...section("Livestock", [
          { href: "/operations/livestock", label: "Livestock", module: "livestock" },
          { href: "/operations/livestock/account-sales", label: "Account sales", module: "livestock" },
          { href: "/operations/livestock/valuation", label: "Livestock valuation", module: "livestock" },
          { href: "/operations/livestock/management", label: "Livestock management values", module: "livestock" },
        ]),
      ],
    },
  ],
};
