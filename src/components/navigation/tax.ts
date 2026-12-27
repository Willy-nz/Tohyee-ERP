import type { Menu } from "@/components/navigation";
import { section } from "@/components/navigation/links";

export const TAX_MENU: Menu = {
  label: "Tax",
  // The calculator is the Tax menu's own picture; its pages each have their own.
  art: "tax",
  groups: [
    {
      heading: "Tax",
      links: [
        ...section("GST", [
          { href: "/operations/gst-return", label: "GST return", module: "gst" },
          { href: "/operations/gst-audit", label: "GST audit report", module: "gst" },
          { href: "/operations/tax", label: "Tax codes" },
        ]),
        ...section("Income tax", [{ href: "/operations/income-tax", label: "Income tax", minRole: "admin" }]),
        ...section("R&D", [
          { href: "/operations/rd", label: "R&D activities" },
          { href: "/operations/rd/costs", label: "Tagged R&D costs" },
          { href: "/operations/rd/claim", label: "R&D claim report" },
        ]),
      ],
    },
  ],
};
