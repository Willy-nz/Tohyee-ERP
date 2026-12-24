import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { ILLUSTRATED_BUSINESS_ICONS } from "@/components/app-icon";
import { BusinessIcon, businessMark, businessMarks, type BusinessMark } from "@/components/business-icon";
import { businessMenus, quickMenu } from "@/components/business-menu";
import { ANALYTICS_MENUS, CRM_MENUS, NEW_ACTIONS, MENUS, menuSections, type Menu } from "@/components/navigation";
import { iconForDestination } from "@/components/navigation-art";

const sales = MENUS.find(m => m.label === "Sales")!;
const links = (menu: Menu) => menu.groups.flatMap(g => g.links);
const destinations = (menu: Menu) => links(menu).map(link => [link.href, link.label]).sort();

test("Sales has three balanced columns, unique pictures and no repeated Customers heading", () => {
  const [layout] = businessMenus([sales]);
  expect(layout.groups.map(g => g.links.length)).toEqual([7, 8, 6]);
  expect(destinations(layout)).toEqual(destinations(sales));
  const marks = links(layout).map(l => businessMark(l.href, iconForDestination(l.href)));
  expect(marks).not.toContain(undefined);
  expect(new Set(marks).size).toBe(marks.length);
  expect(layout.groups.flatMap(menuSections).map(s => s.heading)).not.toContain("Customers");
});

test("display grouping cannot restore filtered links or lose new sections", () => {
  const filtered = { ...sales, groups: [
    { heading: "Documents", links: sales.groups[0].links.slice(-1) },
    { heading: "Other", links: [{ label: "New page", href: "/other" }] },
  ] };
  expect(destinations(businessMenus([filtered])[0])).toEqual(destinations(filtered));
});

test("icons are decorative and leave the accessible name to the link; line icons adapt to the theme", () => {
  expect(Object.values(businessMarks).sort((a, b) => a - b)).toEqual(Array.from({ length: 80 }, (_, i) => i));
  for (const name of Object.keys(businessMarks) as BusinessMark[]) {
    const html = renderToStaticMarkup(createElement(BusinessIcon, { name }));
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain("url(");
    if (ILLUSTRATED_BUSINESS_ICONS.has(name)) {
      // Drawn artwork: the same picture in both themes, with no name of its own.
      expect(html).toContain(`src="/illustrations/icons/${name}.png"`);
      expect(html).toContain('alt=""');
    } else {
      expect(html).toContain("<svg");
      expect(html).toContain('stroke="currentColor"');
      expect(html).toContain('width="19"');
    }
  }
  expect(businessMark("/operations/farm", "farm")).toBeUndefined();
});

test("generated sheets contain square 128px cells with transparency", () => {
  for (const [file, size] of [["business-071", 1024], ["business-tools-071", 512]] as const) {
    const data = readFileSync(`public/illustrations/${file}.webp`);
    expect(data.toString("ascii", 8, 16)).toBe("WEBPVP8X");
    expect(data[20] & 16).toBe(16);
    expect(data.readUIntLE(24, 3) + 1).toBe(size);
    expect(data.readUIntLE(27, 3) + 1).toBe(size);
  }
});

test("business menu artwork always follows the active organisation palette", () => {
  const groups = [...MENUS, ...CRM_MENUS, ...ANALYTICS_MENUS].flatMap(menu => menu.groups);
  for (const link of [...groups, ...NEW_ACTIONS].flatMap(group => group.links)) {
    if (link.module === "farming" || link.module === "livestock") continue;
    const mark = businessMark(link.href, iconForDestination(link.href));
    expect(mark, link.href).toBeDefined();
  }
});

test("Purchases prioritises routine work without losing or restoring filtered destinations", () => {
  const purchases = MENUS.find(menu => menu.label === "Purchases")!;
  const [layout] = businessMenus([purchases]);
  expect(layout.groups).toHaveLength(1);
  expect(links(layout).slice(0, 5).map(link => link.label)).toEqual([
    "Purchases overview", "Bills", "Purchase orders", "Expense claims", "Suppliers",
  ]);
  expect(destinations(layout)).toEqual(destinations(purchases));
  const limited = { ...purchases, groups: purchases.groups.slice(1) };
  expect(destinations(businessMenus([limited])[0])).toEqual(destinations(limited));
});

test("short desktop menus preserve filtered destinations and surface the current page", () => {
  for (const menu of businessMenus(MENUS.filter(m => ["Sales", "Purchases"].includes(m.label)))) {
    const split = quickMenu(menu.label, menu.groups, () => false)!;
    expect(split.primary).toHaveLength(5);
    expect(destinations({ ...menu, groups: [{ heading: "", links: [...split.primary, ...split.more] }] }))
      .toEqual(destinations(menu));
    const current = split.more.at(-1)!;
    const active = quickMenu(menu.label, menu.groups, href => href === current.href)!;
    expect(active.primary.map(link => link.href)).toContain(current.href);
    expect(active.more.map(link => link.href)).not.toContain(current.href);
    expect(quickMenu(menu.label, [{ heading: "", links: split.more }], () => false)).toBeNull();
  }
  expect(quickMenu("Reports", sales.groups, () => false)).toBeNull();
});
