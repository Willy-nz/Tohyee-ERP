import { menuSections, type Menu, type MenuGroup } from "./navigation";

/** Lay out only links that survived role and module filtering. Keep unknown
 * sections accessible when the menu grows. Search uses the original groups. */
export function businessMenus(menus: Menu[]): Menu[] {
  return menus.map(menu => {
    if (menu.label !== "Sales" || !menu.groups.some(g => g.heading === "Documents")) return menu;
    const sections = menu.groups.flatMap(group => menuSections(group).map(section => ({
      heading: section.heading === "Customers" ? group.heading : section.heading ?? group.heading,
      links: section.links,
    })));
    const columns: MenuGroup[] = [];
    for (const names of [["Invoicing", "Money in"], ["Orders", "Customers and items"], ["Projects and jobs"]]) {
      const parts = names.flatMap(name => sections.filter(s => s.heading === name));
      if (!parts.length) continue;
      columns.push({
        heading: parts[0].heading,
        links: parts.flatMap((part, index) => part.links.map(link => ({
          ...link, section: index ? part.heading : undefined,
        }))),
      });
    }
    const known = new Set(columns.flatMap(c => c.links.map(l => l.href)));
    for (const part of sections) {
      const links = part.links.filter(link => !known.has(link.href));
      if (links.length) columns.push({ heading: part.heading, links });
    }
    return { ...menu, groups: columns };
  });
}
