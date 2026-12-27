import type { Menu } from "@/components/navigation";
import { section } from "@/components/navigation/links";

export const SALES_MENU: Menu = {
  label: "Sales",
  groups: [
    {
      heading: "Documents",
      links: [
        ...section("Invoicing", [
          { href: "/operations/invoices", label: "Invoices" },
          { href: "/operations/invoices?show=awaiting", label: "Awaiting payment" },
          { href: "/operations/credit-notes", label: "Credit notes" },
          { href: "/operations/repeating-invoices", label: "Repeating invoices" },
          { href: "/operations/late-fees", label: "Late fees" },
        ]),
        ...section("Orders", [
          { href: "/operations/quotes", label: "Quotes" },
          { href: "/operations/sales-orders", label: "Sales orders" },
          { href: "/operations/to-send", label: "To send" },
          { href: "/operations/signing", label: "Signing" },
        ]),
      ],
    },
    {
      heading: "Money in",
      links: [
        { href: "/operations/customer-payments", label: "Payments for several invoices" },
        { href: "/operations/overpayments", label: "Overpayments" },
      ],
    },
    {
      heading: "Customers and items",
      links: [
        ...section("Customers", [
          { href: "/operations/contacts?type=customers", label: "Customers" },
          { href: "/operations/contacts", label: "All contacts" },
          { href: "/operations/customer-statements", label: "Customer statements" },
          { href: "/operations/items", label: "Products and services" },
        ]),
        ...section("Projects and jobs", [
          { href: "/operations/projects", label: "Projects" },
          { href: "/operations/jobs", label: "Jobs" },
          { href: "/operations/jobs/calendar", label: "Job calendar" },
          { href: "/operations/calendar", label: "Shared calendar" },
          { href: "/operations/jobs/my-visits", label: "My visits" },
          { href: "/operations/projects/staff-rates", label: "Staff cost rates" },
        ]),
      ],
    },
  ],
};
