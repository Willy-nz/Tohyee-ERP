import { describe, expect, it } from "vitest";
import { libraryBrief } from "@/components/marketing/library-shared";
import { agreeWith, findDoubles, type LibraryFilter, type LibraryItem, matchesLibrary, plainName, swipeChoice } from "@/lib/marketing/library-rules";

const item = (over: Partial<LibraryItem> & { id: string }): LibraryItem => ({
  kind: "photo", name: `${over.id}.jpg`, takenAt: "2027-04-20T02:10:05.000Z", bytes: 3_000_000, hasPicture: true, missing: false, folder: null, tags: [], about: "", choice: null,
  suggestedFolder: null, suggestedChoice: null, suggestedWhy: "", sameAs: null, usedIn: [], version: 0, ...over,
});
const ids = (groups: LibraryItem[][]) => groups.map((group) => group.map(({ id }) => id));

describe("Likely doubles (MKT48)", () => {
  it("the same minute and the same plain name or nearly the same size", () => {
    const first = item({ id: "a", name: "IMG_0412.HEIC" });
    const copy = item({ id: "b", name: "IMG_E0412 (1).jpg", bytes: 1_200_000, takenAt: "2027-04-20T02:10:50.000Z" });
    const sent = item({ id: "c", name: "photo-from-a-chat.jpg", bytes: 3_020_000 });
    const other = item({ id: "d", name: "IMG_0413.HEIC", bytes: 3_400_000 });
    const later = item({ id: "e", name: "IMG_0412 copy.HEIC", takenAt: "2027-04-20T02:11:00.000Z" });
    const clip = item({ id: "f", name: "IMG_0412.MOV", kind: "video" });
    expect(ids(findDoubles([first, copy, sent, other, later, clip]))).toEqual([["a", "b", "c"]]);
    expect(findDoubles([item({ id: "a", bytes: 1000 }), item({ id: "b", bytes: 990 })])).toHaveLength(1);
    expect(findDoubles([item({ id: "a", bytes: 1000 }), item({ id: "b", bytes: 989 })])).toHaveLength(0);
    expect(findDoubles([item({ id: "a", bytes: 0 }), item({ id: "b", bytes: 0 })])).toHaveLength(0);
  });
  it("what an AI said is the same counts whenever it was taken; decided, left out and gone ones don't", () => {
    const one = item({ id: "a", bytes: 10 });
    const same = item({ id: "b", bytes: 99, takenAt: "2027-01-01T00:00:00.000Z", sameAs: "a" });
    expect(ids(findDoubles([one, same]))).toEqual([["a", "b"]]);
    expect(findDoubles([{ ...one, choice: "keep" }, same])).toHaveLength(1);
    expect(findDoubles([{ ...one, choice: "keep" }, { ...same, choice: "keep" }])).toHaveLength(0);
    expect(findDoubles([one, { ...same, choice: "no" }])).toHaveLength(0);
    expect(findDoubles([{ ...one, missing: true }, same])).toHaveLength(0);
  });
  it("a name without what copying adds", () => {
    expect(["Mug.JPG", "mug copy.jpg", "mug copy 2.jpg", "mug-edited.png", "mug (2).heic"].map(plainName)).toEqual(Array(5).fill("mug"));
    expect(plainName("IMG_1.jpg")).not.toBe(plainName("IMG_2.jpg"));
  });
});

describe("Finding in the library (MKT46, MKT49)", () => {
  const filter = (over: Partial<LibraryFilter> = {}): LibraryFilter => ({ show: "all", folder: null, tag: null, kind: null, unused: false, words: [], ...over });
  const mug = item({ id: "a", name: "IMG_7.jpg", about: "A blue mug on the wheel", tags: ["Glaze"], folder: "Making it", choice: "keep", usedIn: [{ postId: "1", title: "Oven day", status: "idea" }] });
  it("by words, folder, tag, kind and whether it's in a post", () => {
    expect(matchesLibrary(mug, filter({ words: ["BLUE", "glaze", "img_7"] }))).toBe(true);
    expect(matchesLibrary(mug, filter({ words: ["blue", "red"] }))).toBe(false);
    expect(matchesLibrary(mug, filter({ folder: "making it", tag: "glaze", kind: "photo" }))).toBe(true);
    expect(matchesLibrary(mug, filter({ folder: "" }))).toBe(false);
    expect(matchesLibrary(mug, filter({ kind: "video" }))).toBe(false);
    expect(matchesLibrary(mug, filter({ unused: true }))).toBe(false);
  });
  it("left out ones show only there, and a gone one only if it was kept or used", () => {
    const out = { ...mug, choice: "no" as const };
    expect([matchesLibrary(out, filter()), matchesLibrary(out, filter({ show: "left_out" }))]).toEqual([false, true]);
    expect(matchesLibrary({ ...mug, missing: true }, filter({ show: "missing" }))).toBe(true);
    expect(matchesLibrary({ ...mug, missing: true, choice: null, usedIn: [] }, filter({ show: "missing" }))).toBe(false);
  });
});

describe("Sorting (MKT47)", () => {
  it("agreeing does what the AI suggested, and nothing without a suggestion", () => {
    expect(agreeWith(item({ id: "a" }))).toBeNull();
    expect(agreeWith(item({ id: "a", suggestedChoice: "keep", suggestedFolder: "B roll" }))).toEqual({ choice: "keep", folder: "B roll" });
    expect(agreeWith(item({ id: "a", suggestedChoice: "no" }))).toEqual({ choice: "no", folder: null });
    expect(agreeWith(item({ id: "a", suggestedChoice: "no", choice: "keep" }))).toBeNull();
  });
  it("a swipe has to be far enough or quick, and across", () => {
    const swipe = (across: number, down: number, milliseconds: number) => swipeChoice({ across, down, width: 360, milliseconds });
    expect([swipe(95, 5, 900), swipe(-95, 5, 900), swipe(60, 5, 900), swipe(60, 5, 100), swipe(20, 0, 10), swipe(95, 120, 900)]).toEqual(["keep", "no", null, "keep", null, null]);
  });
  it("the request asks only for suggestions, and never who someone is", () => {
    const brief = libraryBrief("Clay Corner");
    expect(brief).toContain("up to 40");
    expect(brief).toMatch(/child's face/);
    expect(brief).toMatch(/Never say or guess who a person is/);
    expect(brief).toMatch(/Only suggest/);
  });
});
