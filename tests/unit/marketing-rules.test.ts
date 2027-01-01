import { describe, expect, it } from "vitest";
import { nextAds } from "@/lib/marketing/next";
import type { Ad } from "@/lib/marketing/ads";
import { aiBrief } from "@/components/marketing/ai-brief";
import { inkOn, wrapWords } from "@/components/marketing/draw-ad";
import { MARKETING_MENUS, visibleMenus } from "@/components/navigation";
import { availableApps } from "@/components/app-switcher";
import { iconForDestination } from "@/components/navigation-art";
import { adNeeds, monthWeeks, shiftMonth } from "@/lib/marketing/rules";
import { type AdFigures, judgeAds, type PostFigures, postsToBoost } from "@/lib/marketing/verdicts";

const ad = (name: string, spend: string, clicks: number, more: Partial<AdFigures> = {}): AdFigures => ({ source: "meta", id: name, name, campaign: null, currency: "NZD", spend, views: 5000, clicks, results: null, resultType: null, ...more });

describe("Marketing's rules", () => {
  it("MKT10 judges each ad against the others in its place and currency", () => {
    const three = [ad("Fern", "20.00", 40), ad("Paw", "30.00", 20), ad("Nose", "30.00", 20)];
    const say = (ads: AdFigures[]) => Object.fromEntries(judgeAds(ads).map((entry) => [entry.name, [entry.verdict, entry.cost, entry.judgedOn]]));
    expect(say(three)).toEqual({ Fern: ["well", "0.50", "click"], Paw: ["costly", "1.50", "click"], Nose: ["costly", "1.50", "click"] });
    // Not shown enough, no clicks at all, and one alone in its place.
    expect(say([...three, ad("New", "1.00", 0, { views: 999 }), ad("Dud", "5.00", 0), ad("Search", "9.00", 3, { source: "google" })])).toMatchObject({ New: ["early", null, "click"], Dud: ["costly", null, "click"], Search: ["alone", "3.00", "click"] });
    // Ten purchases between them: Paw's clicks cost more, but it sells for less.
    const sale = (results: string) => ({ results, resultType: "Purchase" });
    expect(say([ad("Fern", "20.00", 40, sale("2.00")), ad("Paw", "30.00", 20, sale("8.00"))])).toEqual({ Fern: ["costly", "10.00", "result"], Paw: ["well", "3.75", "result"] });
    // Different kinds of result can't be compared, so it's clicks.
    expect(judgeAds([ad("Fern", "20.00", 40, sale("20")), ad("Paw", "30.00", 20, { results: "30", resultType: "Link click" })])[0].judgedOn).toBe("click");
  });

  it("MKT11 picks posts seen far more than usual, and liked as readily", () => {
    const post = (words: string, views: number, reactions: number, source: PostFigures["source"] = "instagram"): PostFigures => ({ source, date: "2027-04-01", words, link: null, views, reactions });
    const usual = ["a", "b", "c", "d"].map((words) => post(words, 100, 10));
    expect(postsToBoost([...usual, post("star", 300, 30)]).map((entry) => [entry.words, entry.timesUsual])).toEqual([["star", "3.0"]]);
    expect(postsToBoost([...usual, post("seen, not liked", 300, 5)])).toEqual([]);
    expect(postsToBoost([...usual.slice(1), post("star", 300, 30)])).toEqual([]);
    // Another place's posts don't count towards the five.
    expect(postsToBoost([...usual, post("star", 300, 30, "youtube")])).toEqual([]);
  });

  it("MKT12 the brief for an AI names the campaign and says not to make things up", () => {
    const ask = { organisation: "Fern Studio", job: "ads" as const, campaign: { name: "Mother's Day" }, channel: "tiktok" as const, count: "3", idea: " Muddy paws " };
    for (const part of ['organisation "Fern Studio"', "get_marketing_overview", "3 different ads for TikTok", '"Mother\'s Day"', "My idea: Muddy paws", "ask me"]) expect(aiBrief(ask)).toContain(part);
    expect(aiBrief({ ...ask, campaign: null, idea: "" })).not.toMatch(/campaign "|My idea/);
    expect(aiBrief({ ...ask, job: "review" })).toMatch(/Don't change anything until I say so/);
    expect(aiBrief({ ...ask, job: "plan" })).toMatch(/a few questions at a time/);
  });

  it("MKT16 says what to do next, each ad once", () => {
    const one = (id: string, more: Partial<Ad>) => ({ id, stage: "draft", plannedOn: null, toCheck: false, ...more }) as Ad;
    const ads = [
      one("ai", { toCheck: true, plannedOn: "2027-04-20" }), one("today", { stage: "ready", plannedOn: "2027-04-20" }), one("later", { stage: "ready", plannedOn: "2027-04-21" }),
      one("late", { plannedOn: "2027-04-01" }), one("week", { plannedOn: "2027-04-27" }), one("next", { plannedOn: "2027-04-28" }), one("loose", {}),
    ];
    const ids = Object.fromEntries(Object.entries(nextAds(ads, "2027-04-20")).map(([name, list]) => [name, list.map((ad) => ad.id)]));
    expect(ids).toEqual({ check: ["ai"], putUp: ["today"], finish: ["late", "week"] });
  });

  it("MKT5 says what an ad still needs before it's ready", () => {
    const ad = { format: "square" as const, layout: "photo" as const, headline: "", body: "", hasPicture: false };
    expect(adNeeds(ad)).toEqual(["a headline", "a picture"]);
    expect(adNeeds({ ...ad, layout: "plain", headline: "Paws" })).toEqual([]);
    expect([adNeeds({ ...ad, layout: "picture" }), adNeeds({ ...ad, layout: "picture", hasPicture: true })]).toEqual([["a picture"], []]);
    // MKT15: a search ad takes several of each, one to a line.
    const search = { ...ad, format: "words" as const, headline: `One\n${"x".repeat(31)}`, body: "y".repeat(91) };
    expect(adNeeds(search)).toEqual(["at least 3 headlines", "headlines of 30 letters or fewer", "at least 2 descriptions", "descriptions of 90 letters or fewer"]);
    expect(adNeeds({ ...search, headline: `One\n\nTwo\n${"x".repeat(30)}`, body: `${"y".repeat(90)}\nMore` })).toEqual([]);
    expect(adNeeds({ ...search, headline: Array(16).fill("Paws").join("\n"), body: "a\nb" })).toEqual(["at most 15 headlines"]);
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
    expect(visibleMenus("marketing", { can, modules: { ...modules, marketing: true } }).map((menu) => menu.label)).toEqual(["Home", "Goals", "Campaigns", "Ads", "Calendar", "Ideas", "What's working", "Views", "Money", "Your brand"]);
    expect(visibleMenus("marketing", { can, modules: { ...modules, marketing: true } }).map((menu) => menu.label)).toEqual(["Home", "Campaigns", "Ads", "Calendar", "Ideas", "Library", "What's working", "Views", "Your brand"]);
    expect(visibleMenus("marketing", { can, modules })).toEqual([]);
    for (const menu of MARKETING_MENUS) expect(iconForDestination(menu.href!), menu.href).toBeDefined();
  });
});
