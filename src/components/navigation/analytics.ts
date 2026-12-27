import type { Menu } from "@/components/navigation";

/** Analytics' tabs (its own app, under /analytics); shown only while Analytics is on. */
// Where the data comes from and how it's shaped is for whoever keeps the books: people who only look see Reports.
export const ANALYTICS_MENUS: Menu[] = [
  { label: "Reports", href: "/analytics", area: ["/analytics", "/analytics/dashboards"] },
  { label: "Data sources", href: "/analytics/sources", area: ["/analytics/sources"], minRole: "bookkeeper" as const },
  { label: "Prepare data", href: "/analytics/shaping", area: ["/analytics/shaping"], minRole: "bookkeeper" as const },
].map((menu) => ({ ...menu, groups: [], module: "analytics" as const }));
