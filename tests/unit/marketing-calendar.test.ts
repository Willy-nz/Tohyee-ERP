import { describe, expect, it } from "vitest";
import type { Ad } from "@/lib/marketing/ads";
import { nextAds, nextPlan } from "@/lib/marketing/next";
import { anotherLike, dayWith, listPlan, type PlanItem, planItems, readPlace, searchPlan, shotLines, weekOf } from "@/lib/marketing/plan";
import type { Post } from "@/lib/marketing/posts";

const TODAY = "2027-04-20";
const post = (id: string, more: Partial<Post> = {}) => ({ id, type: "reel", status: "drafted", title: id, hook: "", caption: "", slides: "", plannedOn: null, toCheck: false, version: 1, campaignId: null, ideaId: null, ...more }) as Post;
const ad = (id: string, more: Partial<Ad> = {}) => ({ id, name: id, stage: "draft", headline: "", body: "", plannedOn: null, toCheck: false, version: 1, ...more }) as Ad;
const names = (items: PlanItem[]) => items.map((item) => item.title);

describe("The content calendar", () => {
  it("MKT19 puts posts and ads in one plan, each with its kind, status and own address", () => {
    const [reel, advert] = planItems([post("1", { title: "Oven day", status: "scheduled" })], [ad("1", { name: "Mugs", toCheck: true })]);
    expect(reel).toMatchObject({ key: "post:1", kind: "reel", title: "Oven day", mark: "scheduled", markWord: "Scheduled", href: "/marketing/posts/1", path: "/api/marketing/posts/1" });
    expect(advert).toMatchObject({ key: "ad:1", kind: "ad", title: "Mugs", mark: "check", markWord: "To check", href: "/marketing/ads/1", path: "/api/marketing/ads/1" });
  });

  it("MKT19 finds one by its title, hook or caption, with or without a day", () => {
    const items = planItems([post("Oven day", { caption: "Out of the KILN" }), post("Glaze", { hook: "Kiln secrets", plannedOn: TODAY }), post("Shelf")], [ad("Kiln sale")]);
    expect(names(searchPlan(items, " kiln "))).toEqual(["Oven day", "Glaze", "Kiln sale"]);
    expect(searchPlan(items, " ")).toHaveLength(4);
  });

  it("MKT19 lists what's behind, each day from today, no day yet, then what's finished with", () => {
    const list = listPlan(
      planItems(
        [
          post("late", { plannedOn: "2027-04-18", status: "ready" }), post("went up", { plannedOn: "2027-04-10", status: "posted" }), post("went up later", { plannedOn: "2027-04-12", status: "posted" }), post("today", { plannedOn: TODAY, status: "posted" }),
          post("friday", { plannedOn: "2027-04-23" }), post("some day"), post("posted, no day", { status: "posted" }),
        ],
        [ad("advert", { plannedOn: "2027-04-23" }), ad("ran", { plannedOn: "2027-04-11", stage: "ready" }), ad("unmade", { plannedOn: "2027-04-01" })],
      ),
      TODAY,
    );
    expect(names(list.late)).toEqual(["unmade", "late"]);
    expect(list.days.map(({ day, items }) => [day, names(items)])).toEqual([[TODAY, ["today"]], ["2027-04-23", ["friday", "advert"]]]);
    expect(names(list.loose)).toEqual(["some day"]);
    expect(names(list.earlier)).toEqual(["went up later", "ran", "went up", "posted, no day"]);
  });

  it("MKT19 shows a week from Monday, across a new year too", () => {
    expect(weekOf("2027-04-25")).toEqual(["2027-04-19", "2027-04-20", "2027-04-21", "2027-04-22", "2027-04-23", "2027-04-24", "2027-04-25"]);
    expect([weekOf("2027-04-19")[0], weekOf("2027-01-01")[0]]).toEqual(["2027-04-19", "2026-12-28"]);
  });

  it("goes back to where you were, and ignores anything it can't read", () => {
    expect(readPlace('{"view":"week","on":"2027-04-20"}')).toEqual({ view: "week", on: "2027-04-20" });
    expect(readPlace('{"view":"list","on":null}')).toEqual({ view: "list", on: null });
    for (const bad of [null, "", "{", "7", '{"view":"year","on":"2027-04-20"}', '{"view":"week","on":"soon"}', '{"view":"week","on":"2027-99-99"}']) expect(readPlace(bad), String(bad)).toBeNull();
  });

  it("MKT20 one marked posted that had no day gets today's; nothing else does", () => {
    expect([dayWith("posted", "", TODAY), dayWith("posted", "2027-04-18", TODAY), dayWith("ready", "", TODAY)]).toEqual([TODAY, "2027-04-18", null]);
  });

  it("MKT20 another like it keeps the words, not the day, clip or posted mark", () => {
    const made = anotherLike(post("7", { title: "x".repeat(100), caption: "Out now", status: "posted", plannedOn: TODAY, videoId: "clip", campaignId: "3" }));
    expect(made).toEqual({ type: "reel", title: `${"x".repeat(93)} (copy)`, hook: "", caption: "Out now", slides: "", campaignId: "3", ideaId: null, status: "drafted" });
    expect(anotherLike(post("8")).status).toBe("idea");
    expect(shotLines(" Lid off \n\nPouring")).toEqual(["Lid off", "Pouring"]);
  });

  it("MKT21 says what to do next with posts and ads together, each once", () => {
    const ads = [ad("ai ad", { toCheck: true, plannedOn: TODAY }), ad("ad today", { stage: "ready", plannedOn: TODAY }), ad("ad gone", { stage: "ready", plannedOn: "2027-04-19" }), ad("ad late", { plannedOn: "2027-04-01" })];
    const posts = [
      post("ai post", { toCheck: true }), post("post today", { status: "ready", plannedOn: TODAY }), post("missed", { status: "scheduled", plannedOn: "2027-04-18" }), post("posted", { status: "posted", plannedOn: TODAY }),
      post("in a week", { plannedOn: "2027-04-27" }), post("later", { plannedOn: "2027-04-28" }), post("tomorrow", { status: "ready", plannedOn: "2027-04-21" }), post("some day", { status: "idea" }), post("ready, no day", { status: "ready" }),
    ];
    const next = nextPlan(planItems(posts, ads), TODAY);
    expect(Object.fromEntries(Object.entries(next).map(([name, list]) => [name, names(list)]))).toEqual({
      putUp: ["post today", "ad today", "missed"], check: ["ai ad", "ai post"], finish: ["ad late", "in a week"], coming: ["tomorrow", "later"], loose: ["some day"],
    });
    // The ads by themselves come out as they always have (MKT16).
    const alone = nextPlan(planItems([], ads), TODAY);
    const before = nextAds(ads, TODAY);
    for (const list of ["putUp", "check", "finish"] as const) expect(alone[list].map((item) => item.ad)).toEqual(before[list]);
  });
});
