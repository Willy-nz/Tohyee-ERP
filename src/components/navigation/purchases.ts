import type { Menu } from "@/components/navigation";
import { section } from "@/components/navigation/links";

export const PURCHASES_MENU: Menu = {
  label: "Purchases",
  groups: [
    {
      heading: "Documents",
      links: [
        ...section("Bills", [
          { href: "/operations/purchases", label: "Purchases overview" },
          { href: "/operations/bills", label: "Bills" },
          { href: "/operations/bills/inbox", label: "Bills inbox" },
          { href: "/operations/bills?show=awaiting", label: "Awaiting payment" },
          { href: "/operations/repeating-bills", label: "Repeating bills" },
          { href: "/operations/purchases/approvals", label: "Approvals" },
        ]),
        ...section("Orders and credits", [
          { href: "/operations/purchase-orders", label: "Purchase orders" },
          { href: "/operations/supplier-credit-notes", label: "Supplier credit notes" },
        ]),
      ],
    },
    {
      heading: "Suppliers and money out",
      links: [
        { href: "/operations/contacts?type=suppliers", label: "Suppliers" },
        { href: "/operations/supplier-payments", label: "Payments for several bills" },
        { href: "/operations/expense-claims", label: "Expense claims" },
      ],
    },
  ],
};
