import { describe, expect, it } from "vitest";
import {
  ALL_SETTINGS_HREF,
  appForPath,
  CHAT_MENUS,
  CRM_MENUS,
  FARM_MENUS,
  farmAppGroups,
  destinations,
  farmWorkAllowsPath,
  inArea,
  menuSections,
  MENUS,
  NEW_ACTIONS,
  SETTINGS,
  searchDestinations,
  visibleMenus,
  visibleNewActions,
  visibleSettings,
} from "@/components/navigation";
import type { Modules } from "@/components/modules";
import { type Role, roleAtLeast } from "@/lib/auth/roles";

const access = (role: Role, modules: Modules = { crm: false, reporting: false, notForProfit: false, analytics: false, gst: true }) => ({
  can: (wanted: Role) => roleAtLeast(role, wanted),
  modules,
});

/** The top bar's menus after the 2026 redesign: a few labelled groups each, creating things under "+ New". */
describe("top bar menus", () => {
  it("shows no Accounting menus or + New while Accounting is off (MOD2)", () => {
    const off = access("owner", { crm: true, reporting: false, notForProfit: false, analytics: false, gst: false, accounting: false });
    expect(visibleMenus("accounting", off)).toEqual([]);
    expect(visibleNewActions(off)).toEqual([]);
    expect(visibleMenus("crm", off).length).toBeGreaterThan(0);
  });

  it("uses the simplified accounting menus", () => {
    expect(MENUS.map((menu) => menu.label)).toEqual(["Home", "Sales", "Purchases", "Banking", "Workshop", "Payroll", "Reports", "Accounting", "Tax", "Settings"]);
    // Workshop has its own menu only while its module is on.
    const labels = (modules: Parameters<typeof visibleMenus>[1]["modules"]) => visibleMenus("accounting", { can: () => true, modules }).map((menu) => menu.label);
    expect(labels({ accounting: true, workshop: true } as never)).toContain("Workshop");
    expect(labels({ accounting: true, workshop: false } as never)).not.toContain("Workshop");
  });


  it("keeps every menu to at most four labelled groups, none empty", () => {
    for (const menu of MENUS) {
      expect(menu.groups.length).toBeLessThanOrEqual(4);
      for (const group of menu.groups) {
        expect(group.heading).not.toBe("");
        expect(group.links.length).toBeGreaterThan(0);
      }
    }
  });

  it("has no create links left in the menus: they're all under + New", () => {
    const menuLinks = MENUS.flatMap((menu) => menu.groups.flatMap((group) => group.links.map((link) => link.href)));
    for (const action of NEW_ACTIONS.flatMap((group) => group.links)) {
      expect(menuLinks).not.toContain(action.href);
    }
    expect(NEW_ACTIONS.flatMap((group) => group.links.map((link) => link.label))).toEqual([
      "New invoice",
      "New quote",
      "New sales order",
      "New credit note",
      "Receive a payment",
      "New project",
      "New bill",
      "New purchase order",
      "New supplier credit note",
      "Pay bills",
      "New expense claim",
      "Farm walk",
      "Record a grazing",
      "Add a cover reading",
      "Move a mob",
      "Record births",
      "Record deaths",
      "Record a treatment",
      "Record rain",
      "Add a photo or note",
    ]);
  });

  it("shows + New to bookkeepers and up, never to viewers", () => {
    expect(visibleNewActions(access("viewer"))).toEqual([]);
    expect(visibleNewActions(access("bookkeeper")).flatMap((group) => group.links)).toHaveLength(11);
  });

  it("adds the farm's quick records to + New while Farming is on, and gives farm staff only those", () => {
    const farming = { crm: false, reporting: false, notForProfit: false, analytics: false, gst: true, farming: true };
    expect(visibleNewActions(access("bookkeeper", farming)).map((group) => group.heading)).toEqual(["Sales", "Purchases", "Farm"]);
    expect(visibleNewActions(access("viewer", farming))).toEqual([]);
    const staff = visibleNewActions({ can: () => false, modules: farming, farmWorker: true });
    expect(staff.map((group) => group.heading)).toEqual(["Farm"]);
    expect(staff[0].links[3]).toMatchObject({ label: "Move a mob", href: "/operations/farm/log?record=move" });
    expect(visibleNewActions({ can: () => false, modules: { ...farming, farming: false }, farmWorker: true })).toEqual([]);
  });

  it("still filters links by role and module", () => {
    const viewerLinks = visibleMenus("accounting", access("viewer")).flatMap((menu) => menu.groups.flatMap((group) => group.links));
    expect(viewerLinks.some((link) => link.label === "People and roles")).toBe(false);
    expect(viewerLinks.some((link) => link.label === "Sales by salesperson")).toBe(false);
    const adminWithModules = visibleMenus("accounting", access("admin", { crm: true, reporting: true, notForProfit: true, analytics: false, gst: true }));
    const labels = adminWithModules.flatMap((menu) => menu.groups.flatMap((group) => group.links.map((link) => link.label)));
    expect(labels).toEqual(expect.arrayContaining(["People and roles", "Sales by salesperson", "Fund activity"]));
    const settingLabels = visibleSettings(access("admin", { crm: true, reporting: true, notForProfit: true, analytics: false, gst: true })).flatMap((group) =>
      group.links.map((link) => link.label),
    );
    expect(settingLabels).toEqual(expect.arrayContaining(["People and roles", "CRM record types", "Tracking categories"]));
    expect(visibleSettings(access("viewer")).flatMap((group) => group.links.map((link) => link.label))).not.toContain("People and roles");
  });

  it("searches settings within the current permissions and enabled modules", () => {
    const search = "  ROLES people ";
    expect(visibleSettings(access("admin"), search).flatMap(group => group.links.map(link => link.label))).toEqual(["People and roles"]);
    expect(visibleSettings(access("viewer"), search)).toEqual([]);
    expect(visibleSettings(access("admin", { ...everything, crm: false }), "CRM record types")).toEqual([]);
  });
});

const everything = { crm: true, reporting: true, notForProfit: true, analytics: true, gst: true, livestock: true, farming: true };

/** : long columns get grey sub-headings, so each run of links is short. */
describe("menu sub-headings", () => {
  it("splits every column of more than seven links into sections of at most six", () => {
    for (const menu of visibleMenus("accounting", access("owner", everything))) {
      for (const group of menu.groups) {
        const sections = menuSections(group);
        if (group.links.length > 7) expect(sections.every((section) => section.heading !== null), `${menu.label} › ${group.heading}`).toBe(true);
        for (const section of sections) {
          expect(section.links.length, `${menu.label} › ${group.heading} › ${section.heading}`).toBeLessThanOrEqual(section.heading ? 6 : 7);
        }
      }
    }
  });

  it("keeps each section's links together, so a sub-heading appears once per column", () => {
    for (const menu of MENUS) {
      for (const group of menu.groups) {
        const headings = menuSections(group).map((section) => section.heading);
        expect(new Set(headings).size, `${menu.label} › ${group.heading}`).toBe(headings.length);
      }
    }
  });

  it("splits the old Accountant menu into Accounting, Tax and Settings dropdowns", () => {
    const menus = visibleMenus("accounting", access("owner", everything));
    const shape = (label: string) => {
      const menu = menus.find((entry) => entry.label === label)!;
      expect(menu.href, label).toBeUndefined(); // a dropdown, not a link to a landing page
      return menu.groups.map((group) => [group.heading, menuSections(group).map((section) => [section.heading, section.links.map((link) => link.label)])]);
    };
    expect(shape("Accounting")).toEqual([
      [
        "Ledger",
        [
          ["Ledger", ["Journals", "Chart of accounts", "Books check"]],
          ["Month end", ["Spreading"]],
          ["Year end", ["Period close", "Year-end pack", "Financial statements", "Signing and performance reports"]],
          ["Inventory", ["Products and services", "Stock"]],
        ],
      ],
      [
        "Assets",
        [
          ["Fixed assets", ["Fixed assets", "Depreciation"]],
          ["Livestock", ["Livestock", "Account sales", "Livestock valuation", "Livestock management values"]],
        ],
      ],
    ]);
    // One short column.
    expect(shape("Tax")).toEqual([
      [
        "Tax",
        [
          ["GST", ["GST return", "GST audit report", "Tax codes"]],
          ["Income tax", ["Income tax"]],
          ["R&D", ["R&D activities", "Tagged R&D costs", "R&D claim report"]],
        ],
      ],
    ]);
    //'s five most used settings and All settings, unchanged.
    expect(shape("Settings")).toEqual([["Settings", [[null, ["Organisation settings", "People and roles", "Email", "Sales platforms", "Import and export", "All settings"]]]]]);
  });

  it("keeps the Accountant menu's links, roles and modules", () => {
    const links = MENUS.filter((menu) => ["Accounting", "Tax", "Settings"].includes(menu.label)).flatMap((menu) => menu.groups.flatMap((group) => group.links));
    expect(links.find((link) => link.href === "/operations/income-tax")?.minRole).toBe("admin");
    expect(links.find((link) => link.href === "/operations/gst-return")?.module).toBe("gst");
    expect(links.find((link) => link.href === "/operations/livestock")?.module).toBe("livestock");
    expect(links.find((link) => link.href === "/operations/settings/sales-platforms")?.minRole).toBeUndefined();
    expect(links).toHaveLength(29);
  });

  it("shows each new menu as current on its own pages", () => {
    const menu = (label: string) => MENUS.find((entry) => entry.label === label)!;
    expect(inArea("/operations/income-tax/payments", menu("Tax"))).toBe(true);
    expect(inArea("/operations/income-tax/payments", menu("Accounting"))).toBe(false);
    expect(inArea("/operations/fixed-assets/depreciation", menu("Accounting"))).toBe(true);
    expect(inArea(ALL_SETTINGS_HREF, menu("Settings"))).toBe(true);
    expect(inArea("/operations/members", menu("Settings"))).toBe(true);
  });

  it("hides Income tax from someone below admin, leaving the rest of Tax", () => {
    const tax = visibleMenus("accounting", access("bookkeeper", everything)).find((menu) => menu.label === "Tax")!;
    const labels = tax.groups.flatMap((group) => group.links.map((link) => link.label));
    expect(labels).not.toContain("Income tax");
    expect(labels).toContain("GST return");
  });

  it("drops a section whose module is off, heading and all", () => {
    const accountant = { groups: visibleMenus("accounting", access("owner", { ...everything, livestock: false, gst: false })).flatMap((menu) => menu.groups) };
    const headings = accountant.groups.flatMap((group) => menuSections(group).map((section) => section.heading));
    expect(headings).not.toContain("Livestock");
    expect(headings).toContain("GST"); // Tax codes stay without GST registration.
    const gst = accountant.groups.flatMap((group) => menuSections(group)).find((section) => section.heading === "GST")!;
    expect(gst.links.map((link) => link.label)).toEqual(["Tax codes"]);
  });

  it("names the sub-heading in the command palette's group", () => {
    const items = destinations(visibleMenus("accounting", access("owner", everything)), []);
    expect(items.find((item) => item.label === "GST return")?.group).toBe("Tax › GST");
    expect(items.find((item) => item.label === "Journals")?.group).toBe("Accounting › Ledger");
  });
});

describe("All settings page", () => {
  /** What the Accountant menu's Settings column listed before . */
  const OLD_SETTINGS = [
    "/operations/settings",
    "/operations/members",
    "/operations/settings/customers",
    "/operations/settings/email",
    "/operations/settings/import",
    "/operations/settings/tracking",
    "/operations/settings/custom-fields",
    "/operations/settings/salespeople",
    "/operations/settings/sales-platforms",
    "/operations/fixed-assets/types",
    "/operations/livestock/settings",
    "/operations/settings/bank-files",
    "/operations/settings/kilometre-rates",
    "/operations/settings/online-payments",
    "/operations/settings/approval-rules",
    "/operations/settings/payroll-access",
    "/crm/record-types",
    "/crm/stages",
  ];

  it("keeps every old setting reachable from the page", () => {
    const hrefs = SETTINGS.flatMap((group) => group.links.map((link) => link.href));
    for (const href of OLD_SETTINGS) expect(hrefs).toContain(href);
  });

  it("has cards of two to six links, with the same role and module rules as the menu", () => {
    for (const group of SETTINGS) {
      expect(group.links.length, group.heading).toBeGreaterThanOrEqual(2);
      expect(group.links.length, group.heading).toBeLessThanOrEqual(6);
    }
    const old = MENUS.find((menu) => menu.label === "Settings")!.groups.find((group) => group.heading === "Settings")!;
    for (const link of old.links) {
      const card = SETTINGS.flatMap((group) => group.links).find((setting) => setting.href === link.href);
      if (card) expect([card.minRole, card.module]).toEqual([link.minRole, link.module]);
    }
  });

  it("leaves the menu the most used settings and All settings", () => {
    const viewer = visibleMenus("accounting", access("viewer")).find((menu) => menu.label === "Settings")!;
    expect(viewer.groups.find((group) => group.heading === "Settings")!.links.map((link) => link.href)).toEqual(["/operations/settings/sales-platforms", ALL_SETTINGS_HREF]);
  });

  it("hides cards whose module is off, and the whole page while Accounting is off", () => {
    expect(visibleSettings(access("owner")).map((group) => group.heading)).not.toContain("CRM");
    expect(visibleSettings(access("owner", everything)).map((group) => group.heading)).toContain("CRM");
    expect(visibleSettings(access("owner", { ...everything, accounting: false }))).toEqual([]);
  });
});

describe("command palette search", () => {
  const items = destinations(visibleMenus("accounting", access("owner")), visibleNewActions(access("owner")));

  it("lists every menu destination and + New action", () => {
    expect(items.some((item) => item.label === "Chart of accounts" && item.group === "Accounting › Ledger")).toBe(true);
    expect(items.some((item) => item.label === "New invoice" && item.group === "New › Sales")).toBe(true);
    expect(items.some((item) => item.label === "Home" && item.href === "/operations")).toBe(true);
  });

  it("matches every word against the label or group, labels first", () => {
    const results = searchDestinations(items, "inv");
    expect(results[0].label.toLowerCase().startsWith("inv")).toBe(true);
    expect(searchDestinations(items, "ledger journals").map((item) => item.label)).toContain("Journals");
    expect(searchDestinations(items, "zzz")).toEqual([]);
    expect(searchDestinations(items, "")).toHaveLength(items.length);
  });
});

/** : the CRM's 17 tabs grouped into a short top bar. */
describe("CRM top bar", () => {
  const crmOn = (role: Role, accounting = true) => access(role, { crm: true, reporting: false, notForProfit: false, analytics: false, gst: false, accounting });
  const links = (menus: ReturnType<typeof visibleMenus>) =>
    menus.flatMap((menu) => [...(menu.href ? [{ href: menu.href, label: menu.label }] : []), ...menu.groups.flatMap((group) => group.links)]);

  /** Every tab the CRM had before, with the role it needed. */
  const BEFORE: Array<[string, Role | undefined]> = [
    ["/crm", undefined],
    ["/crm/leads", undefined],
    ["/crm/campaigns", undefined],
    ["/crm/companies", undefined],
    ["/crm/people", undefined],
    ["/crm/pipeline", undefined],
    ["/crm/forecasts", undefined],
    ["/crm/dashboard", undefined],
    ["/crm/tasks", undefined],
    ["/crm/mail", undefined],
    ["/crm/teams", undefined],
    ["/crm/duplicates", undefined],
    ["/crm/follow-ups", "admin"],
    ["/crm/email-templates", "admin"],
    ["/crm/sequences", "admin"],
    ["/crm/record-types", "admin"],
    ["/crm/stages", "admin"],
  ];

  it("has seven places across the top, not seventeen", () => {
    expect(visibleMenus("crm", crmOn("owner")).map((menu) => menu.label)).toEqual(["Home", "Contacts", "Sales", "Tasks", "Dashboard", "More", "Settings"]);
  });

  it("keeps every page reachable, each needing the same role as before", () => {
    const all = CRM_MENUS.flatMap((menu) => [...(menu.href ? [{ href: menu.href, minRole: menu.minRole }] : []), ...menu.groups.flatMap((group) => group.links)]);
    for (const [href, role] of BEFORE) {
      const link = all.find((item) => item.href === href);
      expect(link, href).toBeDefined();
      expect(link?.minRole, href).toBe(role);
    }
    const ownerHrefs = links(visibleMenus("crm", crmOn("owner"))).map((link) => link.href);
    for (const [href] of BEFORE) expect(ownerHrefs).toContain(href);
    const viewerHrefs = links(visibleMenus("crm", crmOn("viewer"))).map((link) => link.href);
    for (const [href, role] of BEFORE) expect(viewerHrefs.includes(href), href).toBe(role === undefined);
  });

  it("links Integrations to the existing Sales platforms settings while Accounting is on", () => {
    const integration = (accounting: boolean, role: Role = "owner") =>
      links(visibleMenus("crm", crmOn(role, accounting))).find((link) => link.href === "/operations/settings/sales-platforms");
    expect(integration(true)?.label).toBe("Sales platforms (Shopify)");
    expect(integration(false)).toBeUndefined();
    // Sales reps have the CRM only: their modules say Accounting is off.
    expect(integration(false, "sales_rep")).toBeUndefined();
    const settings = visibleMenus("crm", crmOn("owner")).find((menu) => menu.label === "Settings")!;
    expect(settings.groups.map((group) => group.heading)).toEqual(["Team and data", "Customise", "Integrations"]);
  });

  it("shows a dropdown as current on any of its pages", () => {
    const menu = (label: string) => CRM_MENUS.find((item) => item.label === label)!;
    expect(inArea("/crm/opportunities/abc", menu("Sales"))).toBe(true);
    expect(inArea("/crm/companies/abc", menu("Contacts"))).toBe(true);
    expect(inArea("/crm/sequences", menu("More"))).toBe(true);
    expect(inArea("/crm/stages", menu("Settings"))).toBe(true);
    expect(inArea("/crm/leads", menu("Home"))).toBe(false);
  });

  it("drops a dropdown that has nothing left in it", () => {
    const menus = visibleMenus("crm", { can: () => false, modules: { crm: true, reporting: false, notForProfit: false, analytics: false, gst: false, accounting: false } });
    for (const menu of menus) expect(Boolean(menu.href) || menu.groups.length > 0).toBe(true);
  });
});

describe("the Farm app", () => {
  const modules = (farming: boolean, accounting?: boolean) => ({ crm: false, reporting: false, notForProfit: false, analytics: false, gst: false, livestock: true, farming, accounting });
  const owner = (farming: boolean, accounting?: boolean) => ({ can: () => true, modules: modules(farming, accounting) });

  it("is its own app: farm pages show the Farm top bar, not Accounting's", () => {
    for (const path of ["/operations/farm", "/operations/farm/map", "/operations/farm/effluent", "/operations/farm/tractor/12", "/operations/farming", "/operations/farming/pasture"]) expect(appForPath("accounting", path)).toBe("farm");
    for (const path of ["/operations", "/operations/invoices", "/operations/livestock", "/operations/farmers-market"]) expect(appForPath("accounting", path)).toBe("accounting");
    expect(appForPath("crm", "/crm")).toBe("crm");
  });

  it("has Today, Map, Log, Chat, Safety and Effluent on the top bar, and the rest under More", () => {
    expect(FARM_MENUS.map((menu) => [menu.label, menu.href ?? null])).toEqual([
      ["Today", "/operations/farm"],
      ["Map", "/operations/farm/map"],
      ["Log", "/operations/farm/log"],
      ["Chat", "/operations/farm/chat"],
      ["Safety", "/operations/farm/safety"],
      ["Effluent", "/operations/farm/effluent"],
      ["More", null],
    ]);
    const more = visibleMenus("farm", owner(true)).find((menu) => menu.label === "More")!;
    expect(more.groups.map((group) => group.heading)).toEqual(["Paddocks and feed", "Stock", "Weather", "Jobs and records", "Year end and money", "Apps and this device"]);
  });

  it("isn't nested in Accounting any more, and needs Farming (and Accounting) on", () => {
    expect(visibleMenus("accounting", owner(true)).map((menu) => menu.label)).not.toContain("Farm");
    expect(visibleMenus("farm", owner(false))).toEqual([]);
    expect(visibleMenus("farm", owner(true, false))).toEqual([]);
    expect(visibleMenus("farm", owner(true)).length).toBe(7);
  });

  it("marks the right top-bar item on each farm page", () => {
    const menu = (label: string) => FARM_MENUS.find((item) => item.label === label)!;
    expect(inArea("/operations/farm", menu("Today"))).toBe(true);
    expect(inArea("/operations/farm/map", menu("Today"))).toBe(false);
    expect(inArea("/operations/farm/tractor", menu("Map"))).toBe(true);
    expect(inArea("/operations/farm/effluent", menu("Effluent"))).toBe(true);
    expect(inArea("/operations/farming/soil", menu("More"))).toBe(true);
    expect(inArea("/operations/farm/offline", menu("More"))).toBe(true);
  });

  it("puts the farm's pages in Ctrl K, Effluent included", () => {
    const found = searchDestinations(destinations(visibleMenus("farm", owner(true)), []), "effluent");
    expect(found[0]).toMatchObject({ href: "/operations/farm/effluent", label: "Effluent" });
  });
});

describe("farm staff", () => {
  const modules = { crm: false, reporting: false, notForProfit: false, analytics: false, gst: false, livestock: false, farming: true };
  const access = { can: () => false, modules, farmWorker: true };
  it("have the field-work pages only, only the farm's quick records to make, and no settings", () => {
    const menus = visibleMenus("farm", access);
    expect(menus.map((menu) => menu.label)).toEqual(["Today", "Map", "Log", "Chat", "Safety", "Effluent", "More"]);
    expect(menus.at(-1)!.groups.flatMap((group) => group.links.map((link) => link.href))).toEqual([
      "/operations/farming",
      "/operations/farm/water",
      "/operations/farming/pasture",
      "/operations/farming/soil",
      "/operations/farm/mobs",
      "/operations/farm/animals",
      "/operations/farm/medicines",
      "/operations/farming/herd-tests",
      "/operations/farming/dairy-assessments",
      "/operations/farming/virtual-fencing",
      "/operations/farming/rainfall",
      "/operations/farm/weather",
      "/operations/farming/calendar",
      "/operations/farming/tasks",
      "/operations/farm/timeline",
      "/operations/farm/tractor",
      "/operations/farm/security",
      "/operations/farming/apps",
      "/operations/farm/offline",
      "/get-tohyee",
    ]);
    // On their profile page (in Accounting) they see the same farm menus.
    expect(visibleMenus("accounting", access)).toEqual(menus);
    expect(visibleNewActions(access).map((group) => group.heading)).toEqual(["Farm"]); //
    expect(visibleSettings(access)).toEqual([]);
    expect(visibleMenus("crm", access)).toEqual([]);
  });
  it("are sent back to farm pages from anywhere else", () => {
    expect(farmWorkAllowsPath("/operations/farming")).toBe(true);
    expect(farmWorkAllowsPath("/operations/farming/pasture")).toBe(true);
    expect(farmWorkAllowsPath("/operations/farming/rainfall")).toBe(true);
    expect(farmWorkAllowsPath("/operations/farming/virtual-fencing")).toBe(true);
    expect(farmWorkAllowsPath("/operations/farming/herd-tests")).toBe(true);
    expect(farmWorkAllowsPath("/operations/farming/dairy-assessments")).toBe(true);
    expect(farmWorkAllowsPath("/operations/profile")).toBe(true);
    expect(farmWorkAllowsPath("/operations/farm/map")).toBe(true);
    for (const path of ["/operations", "/operations/invoices", "/operations/farming/benchmarks", "/operations/farming/fertiliser", "/operations/farming/notebook", "/operations/livestock"]) expect(farmWorkAllowsPath(path)).toBe(false);
  });
});

describe("Payroll as an add-on (PAO2)", () => {
  const can = () => true;
  const withoutAccounting = { crm: false, reporting: false, notForProfit: false, analytics: false, gst: false, accounting: false, payroll: true };
  const withAccounting = { ...withoutAccounting, accounting: true };

  it("payroll's pages are the Payroll app while Accounting is off, and Accounting's otherwise", () => {
    expect(appForPath("accounting", "/operations/payroll/pay-runs", withoutAccounting)).toBe("payroll");
    expect(appForPath("accounting", "/operations/settings/payroll-access", withoutAccounting)).toBe("payroll");
    expect(appForPath("accounting", "/operations/payroll/pay-runs", withAccounting)).toBe("accounting");
    expect(appForPath("accounting", "/operations/invoices", withoutAccounting)).toBe("accounting");
  });

  it("the Payroll app's menus are Accounting's Payroll columns; Accounting's Payroll menu goes with the module", () => {
    expect(visibleMenus("payroll", { can, modules: withoutAccounting }).map((menu) => menu.label)).toEqual(["Pay", "People and reports", "Settings"]);
    expect(visibleMenus("accounting", { can, modules: withAccounting }).some((menu) => menu.label === "Payroll")).toBe(true);
    expect(visibleMenus("accounting", { can, modules: { ...withAccounting, payroll: false } }).some((menu) => menu.label === "Payroll")).toBe(false);
  });
});

describe("the Chat app's menu (TCH1, TCH6)", () => {
  const modules = { crm: false, reporting: false, notForProfit: false, analytics: false, gst: false, chat: true };
  it("is the one Chat page while Chat is on, and nothing for farm staff or while it's off", () => {
    expect(visibleMenus("chat", { can: () => true, modules }).map((menu) => [menu.label, menu.href])).toEqual([
      ["Chat", "/chat"],
      ["Review chats", "/chat/review"],
    ]);
    // Review chats is for owners and admins (TCH20).
    expect(visibleMenus("chat", { can: (role) => role !== "admin" && role !== "owner", modules }).map((menu) => menu.label)).toEqual(["Chat"]);
    expect(inArea("/chat/review", CHAT_MENUS[0])).toBe(false);
    expect(inArea("/chat/review", CHAT_MENUS[1])).toBe(true);
    expect(visibleMenus("chat", { can: () => true, modules: { ...modules, chat: false } })).toEqual([]);
    expect(visibleMenus("chat", { can: () => false, modules, farmWorker: true })).toEqual([]);
  });
});

/** The Farm app's More page and phone menu, drawn as a grid of apps. */
describe("Farm More as a grid of apps", () => {
  const modules = { crm: false, reporting: false, notForProfit: false, analytics: false, gst: true, farming: true, livestock: true } as never;
  const owner = farmAppGroups(visibleMenus("farm", { can: () => true, modules }));

  it("marks only Farm's More menu to be drawn as tiles", () => {
    expect(FARM_MENUS.filter((menu) => menu.tiles).map((menu) => menu.label)).toEqual(["More"]);
  });

  it("starts with the tabs, then keeps the Farm menu's headings, with Effluent first", () => {
    expect(owner.map((group) => group.heading)).toEqual(["Day to day", "Paddocks and feed", "Stock", "Weather", "Jobs and records", "Year end and money", "Apps and this device"]);
    expect(owner[0].links.map((link) => link.label)).toEqual(["Today", "Map", "Log", "Chat", "Safety"]);
    expect(owner[1].links[0]).toEqual({ href: "/operations/farm/effluent", label: "Effluent" });
  });

  it("has every farm page once: the tabs, Effluent and the More menu", () => {
    const more = FARM_MENUS.find((menu) => menu.label === "More")!;
    const hrefs = owner.flatMap((group) => group.links.map((link) => link.href));
    const tabs = ["/operations/farm", "/operations/farm/map", "/operations/farm/log", "/operations/farm/chat", "/operations/farm/safety"];
    expect(hrefs).toEqual([...tabs, "/operations/farm/effluent", ...more.groups.flatMap((group) => group.links.map((link) => link.href))]);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    // Nothing in the Farm menu is left out.
    for (const menu of FARM_MENUS) if (menu.href) expect(hrefs, menu.label).toContain(menu.href);
  });

  it("uses a short name under a picture only where the full one is long, and keeps it short", () => {
    const links = owner.flatMap((group) => group.links);
    for (const link of links) expect((link.tile ?? link.label).length, link.label).toBeLessThanOrEqual(20);
    expect(links.find((link) => link.href === "/get-tohyee")?.tile).toBe("Get the app");
  });

  it("shows farm staff only the pages they may open", () => {
    const staff = farmAppGroups(visibleMenus("farm", { can: () => false, modules, farmWorker: true }));
    const hrefs = staff.flatMap((group) => group.links.map((link) => link.href));
    expect(hrefs).toContain("/operations/farm/effluent");
    expect(hrefs).toContain("/operations/farm/medicines");
    expect(hrefs).not.toContain("/operations/farming/fuel-refund");
    expect(hrefs).not.toContain("/operations/farming/notebook");
  });
});
