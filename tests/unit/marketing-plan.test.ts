import { describe, expect, it } from "vitest";
import { claudeLink } from "@/components/marketing/ai-brief";
import { postBrief } from "@/components/marketing/post-make-it";
import type { Ad } from "@/lib/marketing/ads";
import { targetWords, weekBalance } from "@/lib/marketing/balance";
import { boardColumns, mainFirst, planItems, readPlace, scheduledWords } from "@/lib/marketing/plan";
import type { Post } from "@/lib/marketing/posts";
import { compareTrials, laterDay, sameHook } from "@/lib/marketing/reuse-rules";

const TODAY = "2027-04-21";
let count = 0;
const post = (more: Partial<Post> = {}) => ({ id: String(++count), type: "reel", status: "drafted", title: "Post", hook: "", caption: "", job: null, socialProof: false, trial: false, madeAs: null, plannedOn: "2027-04-22", postedOn: null, toCheck: false, version: 1, ...more }) as Post;

describe("MKT37 a week's balance", () => {
  const aware = () => post({ job: "awareness" });
  const week = [aware(), aware(), aware(), post({ job: "conversion" })];

  it("names the missing job, and social proof missing for 2 weeks", () => {
    expect(weekBalance(week, TODAY, TODAY)).toMatchObject({ from: "2027-04-19", to: "2027-04-25", posts: 4, jobs: { awareness: 3, community: 0, conversion: 1 }, unsaid: 0, socialProof: 0, lines: ["No community posts this week, and 3 awareness", "No social proof in 2 weeks"] });
    // Looked at from another week, it's that week.
    expect(weekBalance(week, TODAY, "2027-04-01").lines[0]).toBe("No community posts that week, and 3 awareness");
    expect(weekBalance([...week, post({ socialProof: true, status: "posted", plannedOn: "2027-04-12" })], TODAY, TODAY).lines).toHaveLength(1);
    expect(weekBalance([...week, post({ socialProof: true, status: "posted", plannedOn: "2027-04-11" })], TODAY, TODAY).lines).toHaveLength(2);
  });

  it("says nothing with fewer than 3 posts, or when nothing has 3", () => {
    expect(weekBalance([aware(), aware()], TODAY, TODAY)).toMatchObject({ posts: 2, lines: [] });
    expect(weekBalance([aware(), aware(), post({ job: "conversion", socialProof: true })], TODAY, TODAY).lines).toEqual([]);
    expect(weekBalance([post({ socialProof: true }), post(), post()], TODAY, TODAY)).toMatchObject({ unsaid: 3, lines: [] });
  });

  it("leaves out a day that went by, a trial's other hooks, and other weeks", () => {
    const missed = post({ plannedOn: "2027-04-20" });
    const up = post({ plannedOn: "2027-04-28", postedOn: "2027-04-20", status: "posted" });
    expect(weekBalance([missed, up, post({ madeAs: "trial", trial: true }), post({ plannedOn: null }), post({ plannedOn: "2027-04-26" })], TODAY, TODAY).posts).toBe(1);
  });

  it("says how many of the target", () => {
    expect([targetWords(2, 3), targetWords(3, 3), targetWords(4, 3), targetWords(1, null), targetWords(0, 1)]).toEqual(["2 of 3 posts this week", "3 of 3 posts this week", "4 posts this week", "1 post this week", "0 of 1 post this week"]);
  });
});

describe("MKT38, MKT39 the calendar and the board", () => {
  it("MKT38 puts the day's main post first", () => {
    const items = planItems([post({ type: "email" }), post({ type: "story" }), post({ type: "reel" })], [{ id: "1", name: "Ad", stage: "draft", headline: "", body: "", plannedOn: TODAY } as Ad]);
    expect(mainFirst(items).map((item) => item.kind)).toEqual(["reel", "story", "email", "ad"]);
    expect(mainFirst(planItems([post({ type: "story" }), post({ type: "tiktok" }), post({ type: "photo" }), post({ type: "carousel" })], [])).map((item) => item.kind)).toEqual(["carousel", "photo", "tiktok", "story"]);
  });

  it("MKT38 counts what's scheduled or up, and leaves ads out", () => {
    const posts = [...Array.from({ length: 4 }, () => post({ status: "scheduled" })), post({ status: "posted" }), post(), post(), post({ status: "ready" }), post({ plannedOn: "2027-05-02", status: "scheduled" })];
    const items = planItems(posts, [{ id: "1", name: "Ad", stage: "ready", headline: "", body: "", plannedOn: "2027-04-22" } as Ad]);
    expect(scheduledWords(items, "2027-04-19", "2027-04-25")).toBe("5 of 8 scheduled");
    expect(scheduledWords(items, "2027-06-01", "2027-06-30")).toBeNull();
  });

  it("MKT39 sorts each column, and the calendar reopens on the board", () => {
    const named = (title: string, more: Partial<Post>) => post({ title, ...more });
    const columns = boardColumns([named("none", { plannedOn: null }), named("later", { plannedOn: "2027-05-02" }), named("soon", {}), named("old", { status: "posted", plannedOn: "2027-04-01" }), named("new", { status: "posted", postedOn: "2027-04-20" })]);
    expect(columns.drafted.map((one) => one.title)).toEqual(["soon", "later", "none"]);
    expect(columns.posted.map((one) => one.title)).toEqual(["new", "old"]);
    expect(columns.ready).toEqual([]);
    expect(readPlace('{"view":"board","on":null}')).toEqual({ view: "board", on: null });
  });
});

describe("MKT40, MKT41 using a post again", () => {
  it("MKT40 counts from the day it went up, then the day it's planned, then today", () => {
    expect(laterDay({ postedOn: "2026-11-30", plannedOn: "2026-11-28" }, 3, "2026-12-05")).toBe("2027-02-28");
    expect(laterDay({ postedOn: null, plannedOn: "2027-04-30" }, 12, TODAY)).toBe("2028-04-30");
    expect(laterDay({ postedOn: null, plannedOn: null }, 6, TODAY)).toBe("2027-10-21");
    // Once the soonest has gone, all are from today, so they stay in order.
    expect([3, 6, 12].map((months) => laterDay({ postedOn: "2026-10-02", plannedOn: null }, months, "2027-01-02"))).toEqual(["2027-04-02", "2027-07-02", "2028-01-02"]);
    expect(laterDay({ postedOn: "2024-01-10", plannedOn: null }, 6, TODAY)).toBe("2027-10-21");
  });

  it("MKT41 compares trials with the one seen most", () => {
    const row = (id: string, views: number | null, postedOn: string | null) => ({ id, hook: id, views, postedOn });
    expect(compareTrials([row("a", 1000, "2027-04-10"), row("b", 400, "2027-04-18"), row("c", 50, "2027-04-20"), row("d", null, null)], TODAY)).toEqual({ a: "Most views", b: "40% of the most", c: "Too early to say" });
    expect(compareTrials([row("a", 1000, "2027-04-10"), row("b", null, "2027-04-10")], TODAY)).toEqual({});
    expect(compareTrials([row("a", 0, "2027-04-10"), row("b", 0, "2027-04-10")], TODAY)).toEqual({});
    expect([sameHook(" Three  things ", "three things"), sameHook("Three things", "Four things")]).toEqual([true, false]);
  });

  it("MKT40 asks for small tweaks to a later go, and for new posts with the same shape of hook", () => {
    const ask = { organisation: "Fern Studio", postId: "12", idea: "" };
    const tweak = postBrief({ ...ask, job: "tweak" });
    expect(tweak).toMatch(/Change only the dates, the season, prices that have changed and a few words of the hook/);
    expect(tweak).toMatch(/don't rewrite it[\s\S]*update_marketing_post/);
    expect(tweak).not.toContain("get_marketing_voice_edits");
    const more = postBrief({ ...ask, job: "more" });
    expect(more).toMatch(/post 12[\s\S]*3 new posts with create_marketing_posts[\s\S]*same shape/);
    expect(more).not.toContain("update_marketing_post");
    expect(new URL(claudeLink(more, "web")).searchParams.get("q")).toBe(more);
  });
});
