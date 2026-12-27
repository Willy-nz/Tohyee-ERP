import type { Menu } from "@/components/navigation";

export const BANKING_MENU: Menu = {
  label: "Banking",
  groups: [
    {
      heading: "Banking",
      links: [
        { href: "/operations/bank-accounts", label: "Bank accounts" },
        { href: "/operations/bank-rules", label: "Bank rules" },
        { href: "/operations/exchange-rates", label: "Exchange rates" },
      ],
    },
    {
      heading: "FX",
      links: [
        { href: "/operations/fx-revaluation", label: "FX revaluation", minRole: "bookkeeper" },
      ],
    },
  ],
};
