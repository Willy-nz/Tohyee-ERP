import { describe, expect, it } from "vitest";
import { lookBackBrief } from "@/components/marketing/working-look-back";
import { isFinishedPhoto, pieceFor, samePerson, type SentPiece } from "@/lib/marketing/piece-match";
import { decodeEntities, readReviews } from "@/lib/marketing/review-read";
import { bestQuote, findSameReview, nameIn, scoreReview, wordsKey } from "@/lib/marketing/review-rules";
import { adsSummary, type AdWeekRow, inCommon, lookBack, rankPosts, type WorkPost } from "@/lib/marketing/working-rules";
import { type FakeReview, widgetHtml } from "../helpers/fake-judgeme";

const mug: FakeReview = { id: "r1", name: "Ada B.", at: "2027-04-19T21:05:00Z", product: "Tall mug", title: "Worth it", body: "<p>It’s lovely &amp; warm 😍</p>" };

describe("MKT42 reading reviews", () => {
  it("reads each part as text, on the New Zealand day", () => {
    expect(readReviews(widgetHtml([mug, { ...mug, id: "r2", stars: 3, title: "" }]))).toEqual([
      { reviewId: "r1", stars: 5, saidBy: "Ada B.", saidOn: "2027-04-20", product: "Tall mug", title: "Worth it", body: "It’s lovely & warm 😍" },
      { reviewId: "r2", stars: 3, saidBy: "Ada B.", saidOn: "2027-04-20", product: "Tall mug", title: "", body: "It’s lovely & warm 😍" },
    ]);
  });
  it("keeps every line and emoji, and drops tags and scripts", () => {
    const body = (html: string) => readReviews(widgetHtml([{ ...mug, body: html }]))[0]?.body;
    expect(body("<p>One\n<br />Two<br><br>Three</p><p>Four  👩‍👧 <b>big</b> &lt;b&gt;</p>")).toBe("One\nTwo\n\nThree\n\nFour  👩‍👧 big <b>");
    expect(body("<div>In <div>two</div></div><p>a < b, 5 > 4</p>")).toBe("In\ntwo\n\na < b, 5 > 4");
    expect(body("<p>Hi<script>alert('<p>x</p>')</script><!-- no --><img src=x onerror='alert(1)'> there</p>")).toBe("Hi there");
  });
  it("copes with quotes in a product's name, missing parts, and a part that never ends", () => {
    expect(readReviews(widgetHtml([{ ...mug, product: "Men's mug" }, { ...mug, id: "r2", product: "Nana&#39;s mug" }])).map((review) => review.product)).toEqual(["Men's mug", "Nana's mug"]);
    expect(readReviews("<div class='jdgm-rev' data-review-id='a'><div class='jdgm-rev__body'>All of it</div></div><div class='jdgm-rev' data-review-id='b'><b class='jdgm-rev__title'>Good</b><div class='jdgm-rev__body'>Cut off", "Bowl")).toEqual([{ reviewId: "a", stars: null, saidBy: "", saidOn: null, product: "Bowl", title: "", body: "All of it" }]);
    expect(readReviews("<div class='jdgm-rev' data-review-id='a'><p class='jdgm-rev__body'>One<div class='jdgm-rev' data-review-id='b'><p class='jdgm-rev__body'>Two</p></div>").map((review) => review.body)).toEqual(["One", "Two"]);
    expect(readReviews(widgetHtml([{ ...mug, title: "", body: "" }]))).toEqual([]);
    expect(readReviews("no reviews < here")).toEqual([]);
  });
  it("decodes once, and leaves what it doesn't know", () => {
    expect(decodeEntities("&amp;lt; &#x1F600; &#39; &nope; &#0; &constructor; &")).toBe("&lt; 😀 ' &nope; &#0; &constructor; &");
  });
  it("knows the same words by letters and digits", () => {
    const long = "It’s the best mug I have ever owned, and it keeps my tea warm for an hour.";
    const known = (words: string, who: string, reviewId: string | null = null) => ({ key: wordsKey(words), who, reviewId });
    const straight = "It's the best mug I have ever owned and it keeps my tea warm for an hour";
    expect(findSameReview([known(straight, "ada")], [wordsKey(long)], "ben")).toBe(0);
    expect(findSameReview([known("Love it!", "ada", "r1")], [wordsKey("Love it")], "ben")).toBe(-1);
    expect(findSameReview([known("Love it!", "ada", "r1")], [wordsKey("Love it")], "ada")).toBe(0);
    expect(findSameReview([known("Love it!", "")], [wordsKey("Love it")], "ben")).toBe(0);
    expect(findSameReview([known("Love it!", "", "r1")], [wordsKey("Love it")], "ben")).toBe(-1);
    // "Ada" added by hand is the shop's "Ada B."; "Ada C." isn't; and a no is matched first, and always when it could be them.
    expect(findSameReview([known("Love it!", "Ada")], [wordsKey("Love it")], "Ada B.")).toBe(0);
    expect(findSameReview([known("Love it!", "Ada C.")], [wordsKey("Love it")], "Ada B.")).toBe(-1);
    expect(findSameReview([known("Love it!", "Anonymous")], [wordsKey("Love it")], "Ben")).toBe(0);
    expect(findSameReview([known("Love it!", "Anonymous"), { ...known("Love it!", "Ada"), no: true }], [wordsKey("Love it")], "Ada B.")).toBe(1);
    expect(findSameReview([{ ...known("Love it!", "Ada", "r1"), no: true }], [wordsKey("Love it")], "Ada B.")).toBe(0);
    // Only emoji still tells two apart.
    expect(wordsKey("😍")).not.toBe(wordsKey("🎉"));
  });
});

describe("MKT43 the strongest, and what to quote", () => {
  const strongest = "I was worried it wouldn't arrive in time. Biscuit's mug made my mum cry happy tears! Thank you.";
  it("scores a name, a feeling, a worry, a detail, length, how new and stars", () => {
    expect(scoreReview({ body: strongest, stars: 5, saidOn: "2027-04-18", product: "Tall mug" }, "2027-04-20")).toMatchObject({ score: 10, strong: true, why: ["Names Biscuit", "Says how it felt", "Answers a worry"] });
    expect(scoreReview({ body: "Love it!", stars: 5, saidOn: "2027-04-18", product: "Tall mug" }, "2027-04-20")).toMatchObject({ score: 4, strong: false, quote: "Love it!" });
    expect(scoreReview({ body: strongest, stars: 3, saidOn: "2027-04-18", product: "" }, "2027-04-20").strong).toBe(false);
    expect(scoreReview({ body: "I am not happy with it", stars: null, saidOn: null, product: "" }, "2027-04-20").score).toBe(0);
  });
  it("quotes the best sentence or two, always exactly", () => {
    const quote = bestQuote(strongest);
    expect(quote).toBe("I was worried it wouldn't arrive in time. Biscuit's mug made my mum cry happy tears!");
    expect(strongest).toContain(quote);
    const lines = "Came on Tuesday in a plain box with some tape on it and a card\nBest gift I ever gave, my sister cried 😭\nThanks";
    expect(bestQuote(lines)).toBe("Best gift I ever gave, my sister cried 😭");
  });
  it("doesn't take the shop, the product or Title Case for a name", () => {
    expect(nameIn("So glad Kiln Co made the Tall Mug", "Tall mug Kiln Co")).toBeNull();
    expect(nameIn("Best Gift Ever Given", "")).toBeNull();
    expect(nameIn("It arrived Monday. Lovely.", "")).toBeNull();
    expect(nameIn("A mug for our old boy Rufus", "")).toBe("Rufus");
  });
});

describe("MKT44 which piece a review is about", () => {
  const piece = (jobId: string, contactName: string, sentOn: string, description = "Tall mug - Blue"): SentPiece => ({ jobId, contactId: contactName, contactName, description, sentOn });
  const review = { saidBy: "Ada B.", product: "Tall mug", saidOn: "2027-04-20" };
  it("needs the customer, the product and the day to fit", () => {
    expect(samePerson("Ada", "Ada Brown") && samePerson("ada brown", "Ada Brown") && !samePerson("Ada C.", "Ada Brown") && !samePerson("", "Ada")).toBe(true);
    expect(pieceFor(review, [piece("1", "Ada Brown", "2027-03-01"), piece("2", "Ada Brown", "2027-04-10"), piece("3", "Ada Brown", "2027-04-21"), piece("4", "Ben Hall", "2027-04-10")])?.jobId).toBe("2");
    expect(pieceFor(review, [piece("1", "Ada Brown", "2027-04-10", "Bowl")])).toBeNull();
    expect(pieceFor(review, [piece("1", "Ada Brown", "2026-04-10")])).toBeNull();
    expect(pieceFor({ ...review, saidBy: "Ada" }, [piece("1", "Ada Brown", "2027-04-10"), piece("2", "Ada Cole", "2027-04-10")])).toBeNull();
  });
  it("shows finished photos, never the wax or the order card", () => {
    const shows = (fileName: string, addedOn: string) => isFinishedPhoto({ fileName, addedOn }, "2027-04-10");
    expect([shows("IMG_1.jpg", "2027-04-10"), shows("IMG_0.jpg", "2027-04-01"), shows("final.jpg", "2027-04-01"), shows("wax.jpg", "2027-04-12"), shows("order card.jpg", "2027-04-12")]).toEqual([true, false, true, false, false]);
  });
});

describe("MKT45 what's working", () => {
  const post = (id: string, views: number, more: Partial<WorkPost> = {}): WorkPost => ({ id, kind: "reel", date: "2027-04-11", daysAgo: 9, words: `Post ${id}`, length: 50, link: null, views, likes: 1, comments: 0, saves: 0, shares: 0, follows: null, profileVisits: null, boosted: null, cardId: null, ...more });
  const boosted = { ads: 1, spend: [], shown: 10, reach: 5 };
  const reels = [post("a", 100), post("b", 100), post("c", 100), post("d", 50), post("e", 300), post("new", 20, { daysAgo: 1 }), post("paid", 9000, { boosted })];
  it("ranks by times the usual for its kind, boosted ones apart", () => {
    expect(rankPosts(reels).map(({ id, times, verdict }) => [id, times, verdict])).toEqual([["e", "3.0", "well"], ["a", "1.0", "usual"], ["b", "1.0", "usual"], ["c", "1.0", "usual"], ["d", "0.5", "low"], ["new", "0.2", "early"], ["paid", null, "unknown"]]);
    expect(rankPosts(reels.slice(0, 4)).every(({ times }) => times === null)).toBe(true);
  });
  it("counts what the best share only from 12 posts", () => {
    // Views 1200 down to 100: the best four are Sundays with long captions, two of them photos.
    const twelve = Array.from({ length: 12 }, (_, at) => post(String(at), 1200 - at * 100, at < 4 ? { length: 400 } : { date: `2027-04-${12 + (at % 5)}` }));
    expect(inCommon(rankPosts(twelve))).toEqual([
      { what: "day", words: "Sunday", best: 4, ofBest: 4, all: 4, ofAll: 12 },
      { what: "length", words: "Long caption (300 letters or more)", best: 4, ofBest: 4, all: 4, ofAll: 12 },
    ]);
    expect(inCommon(rankPosts(twelve.slice(1)))).toEqual([]);
  });
  it("looks back over 30 days in three lines", () => {
    expect(lookBack(rankPosts(reels))).toEqual(["Worked: “Post e”, 3.0 times your usual reel.", "Didn't land: “Post d”, 0.5 times your usual reel.", "Not enough of each kind to say what to make more of."]);
    const photos = ["p", "q", "r", "s", "t"].map((id) => post(id, 40, { kind: "photo" }));
    expect(lookBack(rankPosts([...reels, ...photos]))[2]).toBe("Make more: reels. They usually get 100 views, photos 40.");
    expect(lookBack([])[0]).toBe("Nothing went up in the last 30 days.");
  });
  it("says what ads cost against the week before, in results only when they're one kind", () => {
    const row = (week: AdWeekRow["week"], spend: string, results: string | null, more: Partial<AdWeekRow> = {}): AdWeekRow => ({ week, currency: "NZD", spend, clicks: 40, results, resultType: results && "Purchase", ...more });
    expect(adsSummary([row("this", "45.00", "12.00"), row("before", "50.00", "10.00")], true)).toEqual([{ currency: "NZD", judgedOn: "result", now: { spent: "45.00", got: "12", each: "3.75" }, before: { spent: "50.00", got: "10", each: "5.00" }, line: "Each result cost 25% less than the week before." }]);
    expect(adsSummary([row("this", "20.00", "2.00"), row("this", "20.00", "9.00", { resultType: "Message" })], true)[0]).toMatchObject({ judgedOn: "click", now: { spent: "40.00", got: "80", each: "0.50" }, line: "No ads ran the week before." });
    expect(adsSummary([row("this", "45.00", "12.00")], false)[0]).toMatchObject({ before: null, line: "The week before isn't loaded, so there's nothing to compare with." });
    expect(adsSummary([], true)).toEqual([]);
  });
  it("asks the person's AI for a look back and a screenshot of the profile", () => {
    expect(lookBackBrief("Kiln Co")).toMatch(/"Kiln Co"[\s\S]*last 30 days[\s\S]*screenshot[\s\S]*bio, the photo, the highlights and the pinned posts/);
  });
});
