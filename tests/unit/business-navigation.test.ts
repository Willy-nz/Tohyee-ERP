import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { BusinessIcon, businessMark, businessMarks, type BusinessMark } from "@/components/business-icon";
import { businessMenus } from "@/components/business-menu";
import { ANALYTICS_MENUS, CRM_MENUS, NEW_ACTIONS, MENUS, menuSections, type Menu } from "@/components/navigation";
import { iconForDestination } from "@/components/navigation-art";

const sales = MENUS.find(m => m.label === "Sales")!;
const links = (menu: Menu) => menu.groups.flatMap(g => g.links);
const destinations = (menu: Menu) => links(menu).map(link => [link.href, link.label]).sort();

test("Sales has three balanced columns, unique pictures and no repeated Customers heading", () => {
  const [layout] = businessMenus([sales]);
  expect(layout.groups.map(g => g.links.length)).toEqual([7, 8, 5]);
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

test("icons adapt to the theme and leave the accessible name to the link", () => {
  for (const name of Object.keys(businessMarks) as BusinessMark[]) {
    const svg = renderToStaticMarkup(createElement(BusinessIcon, { name }));
    expect(svg).toContain('aria-hidden="true"');
    expect(svg).toContain("var(--accent)");
    expect(svg).toContain("var(--text)");
  }
  expect(businessMark("/operations/farm", "farm")).toBeUndefined();
});

test("business menu artwork always follows the active organisation palette", () => {
  const groups = [...MENUS, ...CRM_MENUS, ...ANALYTICS_MENUS].flatMap(menu => menu.groups);
  for (const link of [...groups, ...NEW_ACTIONS].flatMap(group => group.links)) {
    if (link.module === "farming" || link.module === "livestock") continue;
    const mark = businessMark(link.href, iconForDestination(link.href));
    expect(mark, link.href).toBeDefined();
  }
});
