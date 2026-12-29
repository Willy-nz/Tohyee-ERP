import type { AppKey } from "@/components/app-switcher";
import type { Modules } from "@/components/modules";
import type { Role } from "@/lib/auth/roles";
import type { IllustratedIconName } from "@/components/illustrated-icon";
import { ACCOUNTING_MENU } from "@/components/navigation/accounting";
import { ANALYTICS_MENUS } from "@/components/navigation/analytics";
import { BANKING_MENU } from "@/components/navigation/banking";
import { CHAT_MENUS } from "@/components/navigation/chat";
import { CRM_MENUS } from "@/components/navigation/crm";
import { FARM_MENUS } from "@/components/navigation/farm";
import { ALL_SETTINGS_HREF, SALES_PLATFORMS_HREF } from "@/components/navigation/links";
import { MARKETING_MENUS } from "@/components/navigation/marketing";
import { NEW_ACTIONS } from "@/components/navigation/new-actions";
import { PAYROLL_MENU } from "@/components/navigation/payroll";
import { PURCHASES_MENU } from "@/components/navigation/purchases";
import { REPORTS_MENU } from "@/components/navigation/reports";
import { SALES_MENU } from "@/components/navigation/sales";
import { SETTINGS, SETTINGS_MENU } from "@/components/navigation/settings";
import { TAX_MENU } from "@/components/navigation/tax";
import { WORKSHOP_MENU } from "@/components/navigation/workshop";

export { ALL_SETTINGS_HREF, ANALYTICS_MENUS, CHAT_MENUS, CRM_MENUS, FARM_MENUS, MARKETING_MENUS, NEW_ACTIONS, SALES_PLATFORMS_HREF, SETTINGS };

/** An optional module a menu or link belongs to (example MOD1); shown only while it's on. Accounting counts as on unless it's been turned off (MOD2). */
export type ModuleKey = "accounting" | "payroll" | "crm" | "reporting" | "notForProfit" | "analytics" | "gst" | "livestock" | "farming" | "workshop" | "marketing";
/** `section`: the sub-heading the link sits under inside its column; links of a section are kept together. */
export type MenuLink = {
  href: string; label: string; minRole?: Role; module?: ModuleKey; section?: string;
  /** A shorter name under its picture where the menu is drawn as a grid of apps; the label is still what's read out. */
  tile?: string;
};
export type MenuGroup = { heading: string; links: MenuLink[] };
/** A run of links under one sub-heading (none for a column without sub-headings). */
export type MenuSection = { heading: string | null; links: MenuLink[] };
/** `area`: the paths that show the menu as current (default: AREAS by its label). */
export type Menu = {
  label: string; href?: string; groups: MenuGroup[]; module?: ModuleKey; area?: string[]; minRole?: Role;
  /** Decorative picture for the whole menu, when its first link's picture would mislead (CRM Settings opens on Teams). */
  art?: IllustratedIconName;
  /** On a phone, the menu's pages are drawn as a grid of pictures, like a phone's apps, instead of a list. */
  tiles?: boolean;
};

/**
 * The accounting menus: Home, Sales, Purchases, Banking, Workshop, Payroll,
 * Reports, Accounting, Tax and Settings. Farm is its
 * own app now, beside Accounting: FARM_MENUS. Each opens to a panel of a few labelled groups.
 * Making something new lives in the "+ New" menu (NEW_ACTIONS), not here.
 * Server settings aren't here: they open only on the server computer.
 * Each menu is its own file in ./navigation/.
 */
export const MENUS: Menu[] = [
  { label: "Home", art: "home", href: "/operations", groups: [] },
  SALES_MENU,
  PURCHASES_MENU,
  BANKING_MENU,
  WORKSHOP_MENU,
  PAYROLL_MENU,
  REPORTS_MENU,
  ACCOUNTING_MENU,
  TAX_MENU,
  SETTINGS_MENU,
];

/** The AI assistant's page; shown to everyone (the page itself checks what they may do). */
export const AI_LINK: MenuLink = { href: "/operations/ai", label: "AI" };

/** The paths a menu covers, so its button shows as the current area. */
export const AREAS: Record<string, string[]> = {
  Home: ["/operations"],
  Sales: [
    "/operations/sales",
    "/operations/items",
    "/operations/invoices",
    "/operations/credit-notes",
    "/operations/quotes",
    "/operations/sales-orders",
    "/operations/to-send",
    "/operations/signing",
    "/operations/repeating-invoices",
    "/operations/late-fees",
    "/operations/overpayments",
    "/operations/customer-payments",
    "/operations/projects",
    "/operations/jobs",
    "/operations/calendar",
  ],
  Purchases: ["/operations/purchases", "/operations/bills", "/operations/purchase-orders", "/operations/repeating-bills", "/operations/supplier-credit-notes", "/operations/supplier-payments", "/operations/expense-claims"],
  Payroll: ["/operations/payroll"],
  Workshop: ["/operations/workshop", "/operations/work-photos"],
  Banking: ["/operations/bank-accounts", "/operations/bank-rules", "/operations/exchange-rates", "/operations/fx-revaluation"],
  Reports: ["/operations/reports", "/operations/budgets", "/operations/project-reports"],
  Accounting: ["/operations/accounts", "/operations/ledger-journals", "/operations/inventory", "/operations/fixed-assets", "/operations/livestock", "/operations/period-close", "/operations/spreading"],
  Tax: ["/operations/gst-return", "/operations/gst-audit", "/operations/tax", "/operations/income-tax", "/operations/rd"],
  Settings: ["/operations/settings", "/operations/members", "/operations/modules"],
};

/** Home pages whose menu is current on that page only, not the pages under it. */
const EXACT_AREAS = new Set(["/operations", "/crm", "/analytics", "/marketing", "/operations/farm", "/chat"]);

export function inArea(pathname: string, menu: Menu): boolean {
  return (menu.area ?? AREAS[menu.label] ?? []).some((path) =>
    EXACT_AREAS.has(path) ? pathname === path : pathname === path || pathname.startsWith(`${path}/`),
  );
}

/** Whether a menu link is the page being shown (its path and any ?query it names). */
export function isCurrent(pathname: string, search: URLSearchParams, href: string): boolean {
  const [path, query] = href.split("?");
  if (pathname !== path) return false;
  const wanted = new URLSearchParams(query ?? "");
  if ([...wanted.keys()].length === 0) {
    return !search.get("show") && !search.get("type") && !search.get("report");
  }
  return [...wanted.entries()].every(([key, value]) => search.get(key) === value);
}

/** A column's links split by their sub-headings, in order; sections left empty by role or module filtering don't appear. */
export function menuSections(group: MenuGroup): MenuSection[] {
  const sections: MenuSection[] = [];
  for (const link of group.links) {
    const heading = link.section ?? null;
    const last = sections.at(-1);
    if (last && last.heading === heading) last.links.push(link);
    else sections.push({ heading, links: [link] });
  }
  return sections;
}

type Access = { can(role: Role): boolean; modules: Modules | null; farmWorker?: boolean };

/**
 * The Farm app's More page as a grid of apps: every farm page the person
 * may see, as a phone shows all its apps. The tabs come first under "Day to
 * day" (Today, Map, Log, Chat, Safety: they're in the bar at the bottom too),
 * then the More menu's groups, with Effluent first (it has no tab on a phone).
 */
export function farmAppGroups(menus: Menu[]): MenuGroup[] {
  const more = menus.find((menu) => menu.tiles);
  const effluent = menus.find((menu) => menu.href === "/operations/farm/effluent");
  const tabs: MenuLink[] = menus.filter((menu) => menu.href && !menu.tiles && menu !== effluent).map((menu) => ({ href: menu.href!, label: menu.label }));
  const daily: MenuGroup[] = tabs.length ? [{ heading: "Day to day", links: tabs }] : [];
  const groups = more?.groups ?? [];
  if (!effluent?.href) return [...daily, ...groups];
  const link: MenuLink = { href: effluent.href, label: effluent.label };
  if (groups.length === 0) return [...daily, { heading: "Paddocks and feed", links: [link] }];
  return [...daily, { ...groups[0], links: [link, ...groups[0].links] }, ...groups.slice(1)];
}

/** Which app's top bar a page shows: farm pages are in the Farm app, though they live under /operations. */
export function appForPath(app: AppKey, pathname: string, modules: Modules | null = null): AppKey {
  if (app !== "accounting") return app;
  // Payroll's pages are the Payroll app while Accounting is off (PAO2).
  if (modules?.accounting === false && modules.payroll === true && isPayrollPath(pathname)) return "payroll";
  return ["/operations/farm", "/operations/farming"].some((path) => pathname === path || pathname.startsWith(`${path}/`)) ? "farm" : app;
}

/** Payroll's pages, with its two settings pages. */
export const PAYROLL_PATHS = ["/operations/payroll", "/operations/settings/bank-files", "/operations/settings/payroll-access"];

export function isPayrollPath(pathname: string): boolean {
  return PAYROLL_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/** Where farm staff may go; anywhere else in Accounting sends them to the first. */
export const FARM_WORK_PATHS = ["/operations/farm", "/operations/farming/pasture", "/operations/farming/rainfall", "/operations/farming/herd-tests", "/operations/farming/dairy-assessments", "/operations/farming/virtual-fencing", "/operations/farming/soil", "/operations/farming/calendar", "/operations/farming/tasks", "/operations/farming/apps", "/operations/profile"];

export function farmWorkAllowsPath(pathname: string): boolean {
  if (pathname === "/operations/farming") return true;
  return FARM_WORK_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

function moduleOn(module: ModuleKey | undefined, modules: Modules | null): boolean {
  if (!module) return true;
  if (module === "accounting") return modules !== null && modules.accounting !== false;
  // Left out means on, as it always was in Accounting (PAO1).
  if (module === "payroll") return modules !== null && modules.payroll !== false;
  return Boolean(modules?.[module]);
}

function linkVisible(link: MenuLink, { can, modules }: Access): boolean {
  return (!link.minRole || can(link.minRole)) && moduleOn(link.module, modules);
}

function filterGroups(groups: MenuGroup[], access: Access): MenuGroup[] {
  return groups
    .map((group) => ({ ...group, links: group.links.filter((link) => linkVisible(link, access)) }))
    .filter((group) => group.links.length > 0);
}

/** Farm staff see the farm pages they may open, and Get Tohyee on this device. */
function farmWorkLink(href: string): boolean {
  return href === "/get-tohyee" || farmWorkAllowsPath(href.split("?")[0]);
}

/** The menus someone may see in an app: their role and the organisation's modules decide. */
export function visibleMenus(app: AppKey, access: Access): Menu[] {
  // The Payroll app (PAO2): Accounting's Payroll menu, its columns as menus of their own.
  if (app === "payroll") {
    if (access.modules?.payroll === false || access.farmWorker) return [];
    const payroll = MENUS.find((menu) => menu.label === "Payroll");
    return (payroll?.groups ?? [])
      .map((group) => ({ label: group.heading, groups: filterGroups([group], access) }))
      .filter((menu) => menu.groups.length > 0);
  }
  // Chat (TCH1, TCH6): while it's on, for everyone but farm staff and report viewers.
  if (app === "chat") return access.modules?.chat === true && !access.farmWorker ? CHAT_MENUS.filter((menu) => !menu.minRole || access.can(menu.minRole)) : [];
  // MOD2: no Accounting menus while it's off; Farm needs Accounting.
  if ((app === "accounting" || app === "farm") && access.modules?.accounting === false) return [];
  if (access.farmWorker) {
    if (app !== "accounting" && app !== "farm") return [];
    return FARM_MENUS.filter((menu) => moduleOn(menu.module, access.modules) && (!menu.href || farmWorkLink(menu.href)))
      .map((menu) => ({ ...menu, groups: filterGroups(menu.groups, access).map((group) => ({ ...group, links: group.links.filter((link) => farmWorkLink(link.href)) })).filter((group) => group.links.length > 0) }))
      .filter((menu) => menu.href || menu.groups.length > 0);
  }
  return (app === "crm" ? CRM_MENUS : app === "analytics" ? ANALYTICS_MENUS : app === "marketing" ? MARKETING_MENUS : app === "farm" ? FARM_MENUS : MENUS)
    .filter((menu) => moduleOn(menu.module, access.modules) && (!menu.minRole || access.can(menu.minRole)))
    .map((menu) => ({ ...menu, groups: filterGroups(menu.groups, access) }))
    // A dropdown left with nothing in it isn't shown.
    .filter((menu) => menu.href || menu.groups.length > 0);
}

/** The All settings page's cards someone may see: their role and the organisation's modules decide. */
export function visibleSettings(access: Access, query = ""): MenuGroup[] {
  // The page is an Accounting page, so it's not offered while Accounting is off (MOD2).
  if (access.modules?.accounting === false || access.farmWorker) return [];
  const groups = filterGroups(SETTINGS, access);
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return groups;
  return groups.map(group => ({
    ...group,
    links: group.links.filter(link => {
      const name = `${group.heading} ${link.label}`.toLowerCase();
      return terms.every(term => name.includes(term));
    }),
  })).filter(group => group.links.length > 0);
}

/** The "+ New" actions someone may start: the books for bookkeepers and up, the farm's quick records for anyone who may log. */
export function visibleNewActions(access: Access): MenuGroup[] {
  if (access.modules?.accounting === false) return [];
  if (!access.farmWorker) return filterGroups(NEW_ACTIONS, access);
  // Farm staff record farm work but none of the books: only the farm's links, whatever their role says.
  const farmLinks = NEW_ACTIONS.flatMap((group) => group.links).filter((link) => link.module === "farming" && moduleOn(link.module, access.modules) && farmWorkLink(link.href));
  return farmLinks.length ? [{ heading: "Farm", links: farmLinks }] : [];
}

/** One row in the command palette: where it goes and what it's called. */
export type Destination = { href: string; label: string; group: string };

/** Every place the menus and "+ New" offer, for the command palette (exact duplicates dropped). */
export function destinations(menus: Menu[], newActions: MenuGroup[], extra: Destination[] = []): Destination[] {
  const all: Destination[] = [];
  for (const group of newActions) {
    for (const link of group.links) all.push({ href: link.href, label: link.label, group: `New › ${group.heading}` });
  }
  for (const menu of menus) {
    if (menu.href) all.push({ href: menu.href, label: menu.label, group: menu.label });
    for (const group of menu.groups) {
      for (const link of group.links) {
        const column = group.heading === menu.label ? menu.label : `${menu.label} › ${group.heading}`;
        all.push({ href: link.href, label: link.label, group: link.section && link.section !== group.heading ? `${column} › ${link.section}` : column });
      }
    }
  }
  all.push(...extra);
  const seen = new Set<string>();
  return all.filter((item) => {
    const key = `${item.href}|${item.label}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Loose matching for the command palette: every word typed must appear in
 * the label or its group, ignoring case. Label matches sort first, then
 * those starting with what was typed.
 */
export function searchDestinations(items: Destination[], query: string): Destination[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return items;
  const scored = items
    .map((item, index) => {
      const label = item.label.toLowerCase();
      const haystack = `${label} ${item.group.toLowerCase()}`;
      if (!words.every((word) => haystack.includes(word))) return null;
      let score = 0;
      if (label.startsWith(words[0])) score -= 20;
      else if (words.every((word) => label.includes(word))) score -= 10;
      return { item, score, index };
    })
    .filter((entry): entry is { item: Destination; score: number; index: number } => entry !== null);
  scored.sort((a, b) => a.score - b.score || a.index - b.index);
  return scored.map((entry) => entry.item);
}
