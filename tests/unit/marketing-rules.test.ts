import { describe, expect, it } from "vitest";
import { inkOn, wrapWords } from "@/components/marketing/draw-ad";
import { MARKETING_MENUS, visibleMenus } from "@/components/navigation";
import { availableApps } from "@/components/app-switcher";
import { iconForDestination } from "@/components/navigation-art";
import { adNeeds, monthWeeks, shiftMonth } from "@/lib/marketing/rules";

describe("Marketing's rules", () => {
  it("MKT5 says what an ad still needs before it's ready", () => {
    const ad = { format: "square" as const, layout: "photo" as const, headline: "", body: "", hasPicture: false };
    expect(adNeeds(ad)).toEqual(["a headline", "a picture"]);
    expect(adNeeds({ ...ad, layout: "plain", headline: "Paws" })).toEqual([]);
    const search = { ...ad, format: "words" as const, headline: "x".repeat(31), body: "y".repeat(91) };
    expect(adNeeds(search)).toEqual(["a headline of 30 letters or fewer", "a description of 90 letters or fewer"]);
    expect(adNeeds({ ...search, headline: "x".repeat(30), body: "y".repeat(90) })).toEqual([]);
  });

  it("MKT4 lays a month out in weeks from Monday", () => {
    const weeks = monthWeeks("2027-02");
    expect([weeks.length, weeks[0][0], weeks.at(-1)!.at(-1)]).toEqual([4, "2027-02-01", "2027-02-28"]);
    expect(monthWeeks("2026-12")[0][0]).toBe("2026-11-30");
    expect(monthWeeks("2026-12").at(-1)!.at(-1)).toBe("2027-01-03");
    expect([shiftMonth("2026-12", 1), shiftMonth("2027-01", -1)]).toEqual(["2027-01", "2026-12"]);
  });

  it("MKT6 wraps words to fit, and picks ink that reads on the colour", () => {
    const measure = (text: string) => text.length;
    expect(wrapWords("Their paw print, always with you", 12, measure)).toEqual(["Their paw", "print,", "always with", "you"]);
    expect(wrapWords("abcdefghij\nk", 4, measure)).toEqual(["abcd", "efgh", "ij", "k"]);
    expect([inkOn("#FFFFFF"), inkOn("#1F5FAE"), inkOn("#F3B8A0")]).toEqual(["#000000", "#FFFFFF", "#000000"]);
  });

  it("MKT1 is its own app, only while it's on", () => {
    const modules = { crm: false, reporting: false, notForProfit: false, analytics: false, gst: false };
    const can = () => true;
    expect(availableApps({ ...modules, marketing: true })).toContain("marketing");
    expect(availableApps(modules)).not.toContain("marketing");
    expect(visibleMenus("marketing", { can, modules: { ...modules, marketing: true } }).map((menu) => menu.label)).toEqual(["Home", "Campaigns", "Ads", "Calendar", "Views"]);
    expect(visibleMenus("marketing", { can, modules })).toEqual([]);
    for (const menu of MARKETING_MENUS) expect(iconForDestination(menu.href!), menu.href).toBeDefined();
  });
});
