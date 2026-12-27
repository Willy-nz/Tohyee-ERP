import type { MenuLink } from "@/components/navigation";

/** Where Shopify and other sales platforms are connected (an Accounting setting). */
export const SALES_PLATFORMS_HREF = "/operations/settings/sales-platforms";

/** The All settings page: every setting on one page of cards. */
export const ALL_SETTINGS_HREF = "/operations/settings/all";

/** Puts links under a sub-heading inside a menu column. */
export function section(heading: string, links: MenuLink[]): MenuLink[] {
  return links.map((link) => ({ ...link, section: heading }));
}
