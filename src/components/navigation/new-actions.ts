import type { MenuGroup } from "@/components/navigation";

/** Everything someone can start from the "+ New" button (moved out of the Sales and Purchases menus). */
export const NEW_ACTIONS: MenuGroup[] = [
  {
    heading: "Sales",
    links: [
      { href: "/operations/invoices/new", label: "New invoice", minRole: "bookkeeper" },
      { href: "/operations/quotes/new", label: "New quote", minRole: "bookkeeper" },
      { href: "/operations/sales-orders/new", label: "New sales order", minRole: "bookkeeper" },
      { href: "/operations/credit-notes/new", label: "New credit note", minRole: "bookkeeper" },
      { href: "/operations/customer-payments/new", label: "Receive a payment", minRole: "bookkeeper" },
      { href: "/operations/projects/new", label: "New project", minRole: "bookkeeper" },
    ],
  },
  {
    heading: "Purchases",
    links: [
      { href: "/operations/bills/new", label: "New bill", minRole: "bookkeeper" },
      { href: "/operations/purchase-orders/new", label: "New purchase order", minRole: "bookkeeper" },
      { href: "/operations/supplier-credit-notes/new", label: "New supplier credit note", minRole: "bookkeeper" },
      { href: "/operations/supplier-payments/new", label: "Pay bills", minRole: "bookkeeper" },
      { href: "/operations/expense-claims/new", label: "New expense claim", minRole: "bookkeeper" },
    ],
  },
  // : the Log's quick records, when Farming is on. Farm staff see these and nothing else.
  {
    heading: "Farm",
    links: [
      { href: "/operations/farm/log?record=walk", label: "Farm walk", module: "farming", minRole: "bookkeeper" },
      { href: "/operations/farm/log?record=in", label: "Record a grazing", module: "farming", minRole: "bookkeeper" },
      { href: "/operations/farm/log?record=cover", label: "Add a cover reading", module: "farming", minRole: "bookkeeper" },
      { href: "/operations/farm/log?record=move", label: "Move a mob", module: "farming", minRole: "bookkeeper" },
      { href: "/operations/farm/log?record=births", label: "Record births", module: "farming", minRole: "bookkeeper" },
      { href: "/operations/farm/log?record=deaths", label: "Record deaths", module: "farming", minRole: "bookkeeper" },
      { href: "/operations/farm/log?record=treatment", label: "Record a treatment", module: "farming", minRole: "bookkeeper" },
      { href: "/operations/farm/log?record=rain", label: "Record rain", module: "farming", minRole: "bookkeeper" },
      { href: "/operations/farm/log?record=photo", label: "Add a photo or note", module: "farming", minRole: "bookkeeper" },
    ],
  },
];
