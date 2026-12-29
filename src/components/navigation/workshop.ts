import type { Menu } from "@/components/navigation";

export const WORKSHOP_MENU: Menu = {
  // Its own menu while the module is on, like Payroll: the people who use it work in it all day.
  label: "Workshop",
  module: "workshop",
  art: "workshop",
  groups: [
    {
      heading: "Jobs",
      links: [
        { href: "/operations/workshop", label: "Dashboard" },
        { href: "/operations/workshop/board", label: "Board" },
        { href: "/operations/workshop/jobs", label: "Job list" },
        { href: "/operations/calendar", label: "Shared calendar" },
        { href: "/operations/work-photos", label: "Work photos" },
        { href: "/operations/workshop/photos", label: "Photos & files" },
      ],
    },
    {
      heading: "Suppliers and costs",
      links: [
        { href: "/operations/workshop/batches", label: "Casting and plating" },
        { href: "/operations/workshop/costs", label: "Costs" },
      ],
    },
    {
      heading: "Set-up",
      links: [{ href: "/operations/workshop/set-up", label: "Workshop set-up" }],
    },
  ],
};
