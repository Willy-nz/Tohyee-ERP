import { describe, expect, it } from "vitest";
import { AI_JOBS, aiBrief, claudeLink, IDEA_LIMIT } from "@/components/marketing/ai-brief";
import { postBrief } from "@/components/marketing/post-make-it";
import { type CaptionRules, checkCaption, type FindingKind, indexRecent, neverLines } from "@/lib/marketing/caption-checks";
import { wordDiff } from "@/lib/marketing/word-diff";

const words = (caption: string, kind: FindingKind, rules: Partial<CaptionRules> = {}) => checkCaption(caption, { limit: 2200, ...rules }).filter((one) => one.kind === kind).map((one) => one.where);

describe("MKT22 what to look at in a caption", () => {
  it("is quiet when there's nothing to say", () => {
    expect(checkCaption("", { limit: 2200, never: "merch", noHyphens: true })).toEqual([]);
    expect(checkCaption("Two new bowls out of the kiln today. Which one is yours?", { limit: 2200, never: "merch", noHyphens: true, recent: indexRecent([]) })).toEqual([]);
  });

  it("finds em and en dashes with the words around them, but not a hyphen or one in an address", () => {
    expect(words("Made slowly — by hand.\nOpen 9–5 today", "dash")).toEqual(["slowly — by", "9–5"]);
    expect(words("Made slowly - by hand, at https://example.com/a–b", "dash")).toEqual([]);
  });

  it("finds hyphenated words only when that's switched on", () => {
    const caption = "Hand-made, one-of-a-kind and a 3-day wait. A non‑breaking one too.";
    expect(words(caption, "hyphen")).toEqual([]);
    expect(words(caption, "hyphen", { noHyphens: true })).toEqual(["Hand-made", "one-of-a-kind", "3-day", "non‑breaking"]);
    expect(words("Tā-moko and pōtae-style", "hyphen", { noHyphens: true })).toEqual(["Tā-moko", "pōtae-style"]);
  });

  it("leaves addresses, phone numbers, dates, emoji and tags alone", () => {
    const fine = ["https://my-shop.example.com/new-bowls", "my-shop.co.nz/new-bowls", "www.my-shop.nz", "hello@my-shop.co.nz", "021-555-0101", "0800-POT-TERY", "2027-04-20", "20-Apr-2027", "Mon-Fri", "👩‍🎨 1️⃣ :blue-bowl:", "@my-shop #new-bowls", "- one\n- two", "this - that"];
    for (const text of fine) expect(words(`See ${text} now`, "hyphen", { noHyphens: true }), text).toEqual([]);
  });

  it("finds never-say words: whole words, any case, either kind of quote", () => {
    const never = "merch\n- act now\n“don't miss out”\n\nMERCH";
    expect(neverLines(never)).toEqual(["MERCH", "act now", "don't miss out"]);
    expect(words("New Merch! ACT  now. Don’t miss out.", "never", { never })).toEqual(["Merch", "ACT  now", "Don’t miss out"]);
    expect(words("The merch's here", "never", { never })).toEqual(["merch"]);
    expect(words("A merchant's merchandise at example.com/merch", "never", { never })).toEqual([]);
    expect(words("Say pō, not pōtae", "never", { never: "pō" })).toEqual(["pō"]);
    expect(words("I don't know", "never", { never: "don" })).toEqual([]);
    expect(words("Is it 50% off? (yes)", "never", { never: "50% off\n(yes)\n.*" })).toEqual(["50% off", "(yes)"]);
  });

  it("finds the \"not just this, it's that\" family, once each", () => {
    for (const text of ["It's not just a bowl, it's a memory", "It’s not just a bowl. It’s a memory", "This isn't just a bowl — it's a memory", "Not only a bowl but a memory", "It's not a bowl. It's a memory", "These aren't just bowls\nThey're memories"]) expect(words(text, "not-just"), text).toEqual([text]);
    for (const text of ["It's not heavy. It's 300 grams.", "Not just yet.", "I'm not sure. It's a big one.", "It's just a bowl."]) expect(words(text, "not-just"), text).toEqual([]);
  });

  it("says which other post has the same five words or more", () => {
    const recent = indexRecent([
      { id: "2", title: "Kiln day", caption: "Every piece is fired twice, in Our Little Kiln. #a #b #c #d #e #f" },
      { id: "1", title: "Glaze", caption: "Every piece is fired twice." },
    ]);
    const say = (caption: string) => checkCaption(caption, { limit: 2200, recent });
    expect(say("Did you know every piece is fired twice in our little kiln? Yes")).toEqual([{ kind: "repeated", what: 'Also in "Kiln day" and 1 other', where: "every piece is fired twice in our little kiln" }]);
    // Four words, the same words across two sentences, and tags aren't a repeated phrase.
    expect(say("Every piece is fired")).toEqual([]);
    expect(say("Every piece is. Fired twice in")).toEqual([]);
    expect(say("New #a #b #c #d #e #f")).toEqual([]);
  });

  it("counts what's over the limit", () => {
    expect(checkCaption("a".repeat(2200), { limit: 2200 })).toEqual([]);
    expect(checkCaption(`${"a".repeat(2200)} bcd`, { limit: 2200 })).toEqual([{ kind: "length", what: "4 over the 2,200 limit", where: "bcd" }]);
  });

  it("finds common AI wording, unless it's in the words they use", () => {
    expect(words("Let’s dive in. A testament to patience, and a real game-changer.", "ai")).toEqual(["testament to", "game-changer", "Let’s dive in"]);
    expect(words("A real game-changer", "ai", { use: "Game-changer" })).toEqual([]);
    expect(words("The dog likes to dive into the sea. Seamless, timeless, lovely.", "ai")).toEqual([]);
  });

  it("stays quick on a long caption", () => {
    const long = "not just a bowl and some more words then - ".repeat(230);
    const started = performance.now();
    checkCaption(long, { limit: 10_000, noHyphens: true, never: "merch\nact now", recent: indexRecent([{ id: "1", title: "Same", caption: long }]) });
    expect(performance.now() - started).toBeLessThan(1500);
  });
});

describe("MKT22 the first draft beside the caption", () => {
  it("marks the words that changed, and keeps every letter", () => {
    const [first, now] = ["Our lovely new bowls are here.\nCome and see.", "The new bowls are finally here.\nCome and see."];
    const { before, after } = wordDiff(first, now);
    expect(before.filter((part) => part.changed).map((part) => part.text.trim())).toEqual(["Our lovely"]);
    expect(after.filter((part) => part.changed).map((part) => part.text.trim())).toEqual(["The", "finally"]);
    expect([before, after].map((parts) => parts.map((part) => part.text).join(""))).toEqual([first, now]);
  });

  it("doesn't count spacing or curly quotes as a change", () => {
    expect(wordDiff("It's  here", "It’s\nhere").after.every((part) => !part.changed)).toBe(true);
    expect(wordDiff("", "New")).toEqual({ before: [], after: [{ text: "New", changed: true }] });
    expect(wordDiff("a b a", "a")).toEqual({ before: [{ text: "a ", changed: false }, { text: "b a", changed: true }], after: [{ text: "a", changed: false }] });
  });
});

describe("MKT23 what's sent to the person's own AI", () => {
  const ask = { organisation: "Fern Studio", postId: "12", job: "write" as const, idea: " Kiln day " };

  it("names the card and the tools, brand first, and says not to make things up", () => {
    const brief = postBrief(ask);
    const order = ["get_marketing_overview", "get_marketing_post", "get_marketing_voice_edits", "My idea: Kiln day", "update_marketing_post"].map((part) => brief.indexOf(part));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order[0]).toBeGreaterThan(0);
    expect(brief).toMatch(/organisation "Fern Studio"[\s\S]*post 12[\s\S]*Don't make up prices, reviews or facts/);
    expect(postBrief({ ...ask, job: "hooks", idea: "" })).toMatch(/3 different hooks/);
    expect(postBrief({ ...ask, job: "shorten", idea: "" })).not.toContain("My idea");
  });

  it("opens Claude with the whole request, well under what it cuts at", () => {
    const brief = postBrief({ ...ask, idea: "50% off & more? #kiln\nā" });
    for (const [where, start] of [["web", "https://claude.ai/new?q="], ["app", "claude://claude.ai/new?q="]] as const) {
      const link = claudeLink(brief, where);
      expect(link.startsWith(start)).toBe(true);
      expect(new URL(link).searchParams.get("q")).toBe(brief);
    }
    const idea = "x".repeat(IDEA_LIMIT);
    for (const job of Object.keys(AI_JOBS) as Array<keyof typeof AI_JOBS>) expect(aiBrief({ organisation: "x".repeat(200), job, campaign: { name: "x".repeat(100) }, channel: "instagram", count: "3", idea }).length).toBeLessThan(14_000);
    expect(postBrief({ ...ask, idea }).length).toBeLessThan(14_000);
  });
});
