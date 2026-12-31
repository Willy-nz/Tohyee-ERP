import { describe, expect, it } from "vitest";
import { metaAdPostRow } from "@/lib/analytics/meta-ad-posts";
import { shortcode } from "@/lib/marketing/instagram-posts";
import { captionWords, likeness, type MatchCard, type MatchPost, matchPosts } from "@/lib/marketing/post-match";
import { type PostFigures, postsToBoost, usualViews } from "@/lib/marketing/verdicts";

const WORDS = "Three ways to keep your winter boots dry this season";
const card = (id: string, more: Partial<MatchCard> = {}): MatchCard => ({ id, type: "reel", status: "scheduled", caption: WORDS, plannedOn: "2027-04-20", madeOn: "2027-04-01", not: [], ...more });
const post = (id: string, more: Partial<MatchPost> = {}): MatchPost => ({ id, type: "reel", postedOn: "2027-04-20", caption: WORDS, cut: false, ...more });
const say = (cards: MatchCard[], posts: MatchPost[]) => matchPosts(cards, posts).map((match) => `${match.cardId}-${match.postId}${match.sure ? "" : "?"}`).sort();

describe("Which Instagram post a card became (MKT24)", () => {
  it("compares words, not hashtags, emoji, capitals or line breaks", () => {
    expect(captionWords("Don’t  STOP 🎉\n\nnow! #boots #winter_wear")).toEqual(["dont", "stop", "now"]);
    expect(captionWords("#boots #dry")).toEqual(["boots", "dry"]);
    expect(likeness(captionWords(WORDS), captionWords(`${WORDS.toUpperCase()} 🥾\n\n#boots`))).toBe(1);
    expect(likeness([], ["a"])).toBe(0);
    // A word used once isn't shared twice.
    expect(likeness(["a"], ["a", "a", "a"])).toBe(0.5);
  });

  it("is sure when the words and the day fit", () => {
    expect(say([card("1")], [post("a")])).toEqual(["1-a"]);
    expect(say([card("1")], [post("a", { postedOn: "2027-04-27" })])).toEqual(["1-a"]);
    expect(say([card("1", { plannedOn: null })], [post("a")])).toEqual(["1-a"]);
    // Over a week from its day, it asks.
    expect(say([card("1")], [post("a", { postedOn: "2027-04-28" })])).toEqual(["1-a?"]);
  });

  it("asks when it can't be sure", () => {
    // Too few words, rewritten on the phone, and words posted before the card was made.
    expect(say([card("1", { caption: "New today" })], [post("a", { caption: "New today" })])).toEqual(["1-a?"]);
    expect(say([card("1")], [post("a", { caption: "Something else entirely about wool socks" })])).toEqual(["1-a?"]);
    expect(say([card("1", { plannedOn: null })], [post("a", { postedOn: "2027-03-31" })])).toEqual(["1-a?"]);
    // Two products in the same words around them.
    const shop = (what: string) => `New in the shop today: ${what}. Link in bio to order yours`;
    expect(say([card("1", { caption: shop("fern bowl in green") })], [post("a", { caption: shop("koru mug in blue") })])).toEqual(["1-a?"]);
    // Nothing alike, and another day.
    expect(say([card("1")], [post("a", { caption: "Wool socks", postedOn: "2027-04-23" })])).toEqual([]);
  });

  it("only matches the same kind, and never one a person said no to", () => {
    expect(say([card("1")], [post("a", { type: "photo" })])).toEqual([]);
    expect(say([card("1", { type: "story" })], [post("a", { type: "story" })])).toEqual([]);
    expect(say([card("1", { not: ["a"] })], [post("a")])).toEqual([]);
    expect(say([card("1", { not: ["a"] })], [post("a"), post("b")])).toEqual(["1-b"]);
  });

  it("gives one card one post, and asks when two come close", () => {
    // The same words posted twice in the same days.
    const twice = say([card("1")], [post("a"), post("b", { postedOn: "2027-04-21" })]);
    expect(twice).toEqual(["1-a?"]);
    // Two cards with the same words, on days apart: each to its own.
    const two = [card("1"), card("2", { plannedOn: "2027-04-26" })];
    expect(say(two, [post("a"), post("b", { postedOn: "2027-04-26" })])).toEqual(["1-a", "2-b"]);
    // Two cards, one post: one of them at most.
    expect(say([card("1"), card("2")], [post("a")])).toHaveLength(1);
    expect(say([card("1"), card("2")], [post("a")])[0]).toMatch(/\?$/);
  });

  it("compares only the start when only the start was kept", () => {
    const long = Array.from({ length: 200 }, (_, at) => `word${at}`).join(" ");
    const start = long.slice(0, 300);
    expect(say([card("1", { caption: long })], [post("a", { caption: start, cut: true })])).toEqual(["1-a"]);
    expect(say([card("1", { caption: long, plannedOn: null })], [post("a", { caption: start })])).toEqual([]);
  });
});

describe("Boosted against not (MKT27)", () => {
  it("leaves boosted posts out of what's usual and what to boost", () => {
    const boosted = { ads: 1, spend: [], shown: 10, reach: 9 };
    const one = (words: string, views: number, more: Partial<PostFigures> = {}): PostFigures => ({ source: "instagram", date: "2027-04-01", words, link: null, views, reactions: views / 10, boosted: null, ...more });
    const usual = ["a", "b", "c", "d"].map((words) => one(words, 100));
    expect(postsToBoost([...usual, one("star", 300), one("paid", 9000, { boosted })]).map((entry) => [entry.words, entry.timesUsual])).toEqual([["star", "3.0"]]);
    // Boosted ones don't make up the five.
    expect(postsToBoost([...usual.slice(1), one("star", 300), one("paid", 9000, { boosted })])).toEqual([]);
    expect([usualViews([1, 2, 3, 4]), usualViews([100, 100, 100, 100, 300]), usualViews([1, 2, 3, 4, 5, 6])]).toEqual([null, 100, 3.5]);
  });

  it("reads which post an ad was made from", () => {
    expect(metaAdPostRow({ id: "9001", creative: { source_instagram_media_id: "17", effective_instagram_media_id: "18", instagram_permalink_url: "https://www.instagram.com/p/x/" } }, "2027-04-29", "50")).toEqual(["2027-04-29", "9001", "17", "18", "https://www.instagram.com/p/x/", "50"]);
    expect(metaAdPostRow({ id: "9002", creative: {} }, "2027-04-29", null)).toBeNull();
    expect(metaAdPostRow({ id: "9003" }, "2027-04-29", null)).toBeNull();
    expect(["https://www.instagram.com/p/Ab_-1/", "https://www.instagram.com/reel/Ab_-1/?x=1", "https://instagram.com/shop/reel/Ab_-1", "https://example.com/p/Ab_-1", null].map(shortcode)).toEqual(["Ab_-1", "Ab_-1", "Ab_-1", null, null]);
  });
});
