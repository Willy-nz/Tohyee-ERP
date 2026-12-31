import { describe, expect, it } from "vitest";
import type { IdeaKind } from "@/lib/marketing/content-rules";
import { ideasFromTable, matchColumns, readIdeaTable, readPermission } from "@/lib/marketing/idea-import";
import { cleanIdea, cleanLink, cleanTags, postFromIdea } from "@/lib/marketing/idea-rules";

/** Read, matched and checked, as the screen does it. */
function bring(kind: IdeaKind, text: string) {
  const table = readIdeaTable(text);
  return ideasFromTable(kind, table, matchColumns(kind, table.headings));
}
const bodies = (kind: IdeaKind, text: string) => bring(kind, text).ideas.map(({ idea }) => idea.body);

describe("bringing in a list of ideas (MKT26)", () => {
  it("reads CSV: quotes, commas, line breaks inside cells, blank rows and a tick for posted", () => {
    const { ideas, problems } = bring("hook", '\uFEFFHook,Category,Format,Slides,Caption,Notes,Posted?\r\n"Three things, never rushed",Process,Carousel,"One\r\nTwo","She said ""yes"", twice",,✓\r\n,,,,,,\r\nPlain one,Process,,,,Keep,No\r\n');
    expect(problems).toEqual([]);
    expect(ideas.map(({ row }) => row)).toEqual([2, 4]);
    expect(ideas[0].idea).toMatchObject({ body: "Three things, never rushed", category: "Process", suits: "Carousel", slides: "One\nTwo", caption: 'She said "yes", twice', usedBefore: true });
    expect(ideas[1].idea).toMatchObject({ body: "Plain one", note: "Keep", usedBefore: false });
  });

  it("reads tabs from a spreadsheet, however many commas are in the words", () => {
    const text = 'Quote\tWho\tWhere\n“Oh, it’s perfect, truly, thank you” 😍👩‍👧\tAda, of Gore\tShop review\n"Love it" she said\tBo\tEmail\nIt was 5" wide\tCy\t"Two\nlines"\n';
    const { ideas } = bring("words", text);
    expect(ideas.map(({ idea }) => [idea.body, idea.saidBy, idea.source])).toEqual([
      ["“Oh, it’s perfect, truly, thank you” 😍👩‍👧", "Ada, of Gore", "Shop review"],
      ['"Love it" she said', "Bo", "Email"],
      ['It was 5" wide', "Cy", "Two\nlines"],
    ]);
  });

  it("keeps a customer's words exactly, but for the ends", () => {
    const said = "Worth  every cent!!\n\n  im so happy ,, “best” gift’s… 😍 **wow** <b>";
    expect(bodies("words", JSON.stringify([{ quote: `  ${said}\n ` }]))).toEqual([said]);
    expect(bodies("words", `Quote,Who\n"${said}",Ada`)).toEqual([said]);
  });

  it("takes a plain list, with no headings, from its first line", () => {
    expect(bodies("hook", "Three things we never rush\nThe one I nearly kept\nWhat a year")).toEqual(["Three things we never rush", "The one I nearly kept", "What a year"]);
    expect(bodies("hook", "Slow hands, warm kiln, and a very long afternoon\nTwo, please")).toEqual(["Slow hands, warm kiln, and a very long afternoon", "Two, please"]);
  });

  it("only counts a clear yes, a tick or a day as posted", () => {
    const used = (said: string) => bring("hook", `Hook\tPosted\nOne\t${said}`).ideas[0].idea.usedBefore;
    for (const said of ["Yes", "✓", "x", "Posted", "posted 3 Nov", "3/11/2026", "2026-11-03", "3 Nov", "TRUE"]) expect([said, used(said)]).toEqual([said, true]);
    for (const said of ["", "No", "N/A", "Not used", "Unused", "Draft", "Planned", "Idea", "No, not yet", "☐"]) expect([said, used(said)]).toEqual([said, false]);
  });

  it("keeps two customers who said the same thing", () => {
    expect(bring("words", "Quote,Who,Permission\nLove it!,Ann,no\nLove it!,Bea,yes\nlove it!,bea,yes")).toMatchObject({ repeated: 1, ideas: [{ idea: { saidBy: "Ann", permission: "no" } }, { idea: { saidBy: "Bea", permission: "unnamed" } }] });
  });

  it("reads one column, and semicolons", () => {
    expect(bodies("hook", "Hook\nOne, two, three\nFour\n")).toEqual(["One, two, three", "Four"]);
    expect(bring("hook", "Hook;Category\nA, b;Winter").ideas[0].idea).toMatchObject({ body: "A, b", category: "Winter" });
  });

  it("reads an AI's tables, with words around them", () => {
    const text = `Here are your saves:

| Link | Account | Words on screen | Collection |
|:---|---|---|---|
| [Post](https://www.instagram.com/reel/AbC_1/?igsh=xyz) | @maker | This \\| that<br>and more | Hooks |

And the next:

| Account | Link | Caption |
|---|---|---|
| @other | <https://example.com/p?id=2&utm_source=x> | First line<br>Second |

That's all!`;
    const { ideas, problems } = bring("save", text);
    expect(problems).toEqual([]);
    expect(ideas.map(({ idea }) => idea)).toMatchObject([
      { link: "https://www.instagram.com/reel/AbC_1/", saidBy: "@maker", body: "This | that\nand more", category: "Hooks" },
      // No words on it, so it's known by how its caption starts.
      { link: "https://example.com/p?id=2", saidBy: "@other", body: "First line", caption: "First line\nSecond" },
    ]);
  });

  it("reads JSON by itself, in a code block or inside an object", () => {
    const list = [{ wordsOnScreen: "Slow work", type: "Reel", tags: ["bench", "#Bench", "gold"], posted: false }];
    for (const text of [JSON.stringify(list), `Sure!\n\`\`\`json\n${JSON.stringify(list, null, 2)}\n\`\`\`\nDone.`, JSON.stringify({ count: 1, ideas: list })]) {
      expect(bring("save", text).ideas.map(({ idea }) => idea)).toMatchObject([{ body: "Slow work", suits: "Reel", tags: ["bench", "gold"], usedBefore: false }]);
    }
    expect(() => readIdeaTable('[{"hook": "cut o')).toThrow(/cut off/);
    expect(() => readIdeaTable("[1, 2]")).not.toThrow(TypeError);
  });

  it("says what's wrong instead of cutting or guessing", () => {
    const { ideas, problems, repeated } = bring("hook", `Hook,Caption\n${"x".repeat(1001)},\nFine,${"y".repeat(2201)}\n,No hook\nA,b,c\nGood,ok\ngood,again`);
    expect(ideas.map(({ idea }) => idea.body)).toEqual(["Good"]);
    expect(repeated).toBe(1);
    expect(problems).toEqual([
      { row: 2, message: "The hook is 1001 characters. It can be at most 1000." },
      { row: 3, message: "The caption is 2201 characters. It can be at most 2200." },
      { row: 4, message: "The hook is empty." },
      { row: 5, message: "It has more columns than the headings, so it can't be read safely." },
    ]);
    expect(bring("words", `Quote\n${"z".repeat(2000)}`).ideas[0].idea.body).toHaveLength(2000);
    expect(() => readIdeaTable(" \n ")).toThrow(/Paste a list/);
    expect(() => readIdeaTable("Hook,Caption\n")).toThrow(/nothing under/);
  });

  it("matches common headings, and lets a person put them right", () => {
    expect(matchColumns("words", ["Exact quote", "Reviewer", "Product/metal", "Worry or wish", "Mystery"])).toEqual({ body: 0, saidBy: 1, category: 3, product: 2 });
    const table = readIdeaTable("Thing,Metal,Product\nLovely,Silver,Ring");
    expect(matchColumns("words", table.headings).body).toBeUndefined();
    expect(ideasFromTable("words", table, { body: 0, metal: 1, product: 2 }).ideas[0].idea).toMatchObject({ body: "Lovely", tags: ["Ring", "Silver"] });
  });

  it("only takes a clear yes as permission", () => {
    const answers = { "": "unknown", "Not asked yet": "unknown", No: "no", "No, not even anonymously": "no", "Don't share": "no", "Yes, with their name": "named", Named: "named", Yes: "unnamed", "Can share without their name": "unnamed", Anonymous: "unnamed", "No name": "unnamed", "Yes?": "unknown", "Not named": "unknown", "Maybe later": "unknown" };
    expect(Object.fromEntries(Object.keys(answers).map((said) => [said, readPermission(said)]))).toEqual(answers);
    expect(bring("words", "Quote,Permission\nLovely,Maybe later").ideas[0].idea).toMatchObject({ permission: "unknown", note: "Permission: Maybe later" });
  });

  it("writes a link one way, and takes only web addresses", () => {
    expect(["https://instagram.com/reels/Q1?igsh=a", "http://www.instagram.com/some.one/reel/Q1/", "instagram.com/reel/Q1#x"].map(cleanLink)).toEqual(Array(3).fill("https://www.instagram.com/reel/Q1/"));
    expect(cleanLink("n/a")).toBeNull();
    expect(() => cleanLink("javascript:alert(1)")).toThrow(/web address/);
    expect(() => cleanLink("ask Ada")).toThrow(/web address/);
    expect(cleanTags("ring, Ring; #gold\n")).toEqual(["ring", "gold"]);
  });
});

describe("a post from an idea (MKT25)", () => {
  it("a hook fills the hook, caption and slides", () => {
    const hook = cleanIdea("hook", { body: "Three things we never rush", caption: "Good work takes time.", slides: "One\nTwo", suits: "Carousel" });
    expect(postFromIdea("hook", hook)).toEqual({ type: "carousel", title: "Three things we never rush", hook: "Three things we never rush", caption: "Good work takes time.", slides: "One\nTwo", note: "" });
    const long = postFromIdea("hook", cleanIdea("hook", { body: "😍".repeat(80) })).title;
    expect(long.length).toBeLessThanOrEqual(100);
    expect(long).toMatch(/^(😍)+…$/u);
  });

  it("a saved post gives only our version, and nothing until there is one", () => {
    const save = { body: "THEIR WORDS", caption: "THEIR CAPTION", saidBy: "@them", link: "https://example.com/1", borrow: "The list", suits: "Reel" };
    expect(() => postFromIdea("save", cleanIdea("save", save))).toThrow(/our version/);
    const post = postFromIdea("save", cleanIdea("save", { ...save, ours: "What our bench looks like at 7am" }));
    expect(post).toEqual({ type: "reel", title: "What our bench looks like at 7am", hook: "What our bench looks like at 7am" });
    expect(postFromIdea("save", cleanIdea("save", { ...save, ours: "Line one\nLine two" }))).toMatchObject({ title: "Line one", caption: "Line one\nLine two" });
  });

  it("a customer's words go in the note with what they said about sharing", () => {
    const words = (permission: string, body = "Worth every cent!! 😍") => postFromIdea("words", cleanIdea("words", { body, saidBy: "Ada", source: "Shop review", permission }));
    expect(() => words("no")).toThrow(/don't want this shared/);
    expect(words("named").note).toBe("Worth every cent!! 😍\n\nAda, Shop review\nCan share with their name.");
    expect(words("unnamed").note).toBe("Worth every cent!! 😍\n\nShop review\nCan share without their name.");
    expect(words("unknown").note).toContain("Not asked yet: ask before sharing.");
    expect(words("named").hook).toBeUndefined();
    // Never a cut-off quote.
    expect(words("named", "x".repeat(2000)).note).toBe("Their words are in Ideas, as they're too long for a note.\n\nAda, Shop review\nCan share with their name.");
  });
});
