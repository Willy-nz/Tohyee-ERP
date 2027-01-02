import type { Menu } from "@/components/navigation";

/** Marketing's tabs (its own app, under /marketing); shown only while Marketing is on (MKT1). */
export const MARKETING_MENUS: Menu[] = [
  { label: "Home", href: "/marketing", area: ["/marketing", "/marketing/kits"], art: "home" as const },
  { label: "Goals", href: "/marketing/goals", area: ["/marketing/goals"] },
  { label: "Campaigns", href: "/marketing/campaigns", area: ["/marketing/campaigns"] },
  { label: "Ads", href: "/marketing/ads", area: ["/marketing/ads"] },
  { label: "Calendar", href: "/marketing/calendar", area: ["/marketing/calendar", "/marketing/posts"] },
  { label: "Ideas", href: "/marketing/ideas", area: ["/marketing/ideas"] },
  { label: "Library", href: "/marketing/library", area: ["/marketing/library"] },
  { label: "What's working", href: "/marketing/working", area: ["/marketing/working"] },
  { label: "Views", href: "/marketing/views", area: ["/marketing/views"] },
  { label: "Money", href: "/marketing/money", area: ["/marketing/money"] },
  { label: "Your brand", href: "/marketing/brand", area: ["/marketing/brand"] },
].map((menu) => ({ ...menu, groups: [], module: "marketing" as const }));
