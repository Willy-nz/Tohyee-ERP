/** The library's words and rules, for the server and the screens (browser-safe; MKT46-MKT49). */

/** What the folders start as. Someone can file under any other name. */
/** Folders of what customers sent or said: they're asked before one is shared. */
export const ASK_FIRST_FOLDERS: readonly string[] = ["Customers' own", "Social proof"];
export const LIBRARY_FOLDERS = ["B roll", "Customers' own", "Making it", "Finished pieces", "Social proof", "Screenshots"] as const;
export const FOLDER_LIMIT = 60;
export const ABOUT_LIMIT = 500;
export const WHY_LIMIT = 300;
/** How many a short go at sorting has. */
export const SORT_BATCH = 20;
/** How many an AI looks at in one go. */
export const AI_BATCH = 40;
export const MOST_CHANGES = 200;

export const LIBRARY_SHOWS = ["all", "unsorted", "suggested", "to_suggest", "kept", "left_out", "missing"] as const;
export type LibraryShow = (typeof LIBRARY_SHOWS)[number];
export type LibraryChoice = "keep" | "no";

export type LibraryUse = { postId: string; title: string; status: string };
/** A photo or clip in BooBooHome's Work folder, with what was said about it here. */
export type LibraryItem = {
  id: string;
  kind: "photo" | "video";
  name: string;
  takenAt: string;
  bytes: number;
  hasPicture: boolean;
  /** It isn't in BooBooHome's Work folder any more. */
  missing: boolean;
  folder: string | null;
  tags: string[];
  about: string;
  choice: LibraryChoice | null;
  suggestedFolder: string | null;
  suggestedChoice: LibraryChoice | null;
  suggestedWhy: string;
  sameAs: string | null;
  usedIn: LibraryUse[];
  /** 0 until something is said about it. */
  version: number;
};
export type LibraryCounts = { unsorted: number; suggested: number; toSuggest: number; leftOut: number; missing: number; doubles: number };
export type LibraryPage =
  | { linked: false }
  | {
      linked: true;
      /** What BooBooHome says is wrong, such as its photos drive being away. */
      problem: string | null;
      items: LibraryItem[];
      total: number;
      nextCursor: string | null;
      /** Counted without the folder chosen. The name is "" for no folder. */
      folders: Array<{ name: string; count: number }>;
      tags: string[];
      counts: LibraryCounts;
    };
/** What a person changes about one. Only what's there changes. */
export type LibraryChange = { id: string; version?: number; folder?: string | null; choice?: LibraryChoice | null; tags?: string[]; addTags?: string[]; about?: string };

export type LibraryFilter = { show: LibraryShow; folder: string | null; tag: string | null; kind: LibraryItem["kind"] | null; unused: boolean; words: readonly string[] };

/** Gone ones matter only where someone kept or used them. */
export const worthShowing = (item: LibraryItem) => !item.missing || (item.choice !== "no" && (item.choice === "keep" || item.usedIn.length > 0));
export const isSuggested = (item: LibraryItem) => item.choice === null && (item.suggestedChoice !== null || item.suggestedFolder !== null);

const SHOWN: Record<LibraryShow, (item: LibraryItem) => boolean> = {
  all: (item) => item.choice !== "no",
  unsorted: (item) => item.choice === null && !item.missing,
  suggested: (item) => isSuggested(item) && !item.missing,
  to_suggest: (item) => item.choice === null && !isSuggested(item) && !item.missing,
  kept: (item) => item.choice === "keep",
  left_out: (item) => item.choice === "no",
  missing: (item) => item.missing,
};
const same = (one: string, other: string) => one.toLowerCase() === other.toLowerCase();

/** Whether one shows with these filters (MKT46). Every word typed is somewhere in its name, tags or what it shows. */
export function matchesLibrary(item: LibraryItem, filter: LibraryFilter): boolean {
  if (!worthShowing(item) || !SHOWN[filter.show](item)) return false;
  if (filter.folder !== null && !same(item.folder ?? "", filter.folder)) return false;
  if (filter.tag !== null && !item.tags.some((tag) => same(tag, filter.tag!))) return false;
  if (filter.kind !== null && item.kind !== filter.kind) return false;
  if (filter.unused && item.usedIn.length) return false;
  const text = [item.name, item.about, ...item.tags].join(" ").toLowerCase();
  return filter.words.every((word) => text.includes(word.toLowerCase()));
}

/** A name without its ending and what copying or editing adds: "IMG_E0412 (1).JPG" is img_0412. */
export function plainName(name: string): string {
  let plain = name.toLowerCase().replace(/\.[a-z0-9]{1,5}$/, "").trim();
  for (let before = ""; before !== plain; ) {
    before = plain;
    plain = plain.replace(/(?:\s*\(\d{1,3}\)|[\s_-]+(?:copy|edited)(?:[\s_-]*\d{1,3})?)$/, "").trim();
  }
  return plain.replace(/^img_e(?=\d)/, "img_");
}

type Comparable = Pick<LibraryItem, "id" | "kind" | "name" | "takenAt" | "bytes" | "choice" | "missing" | "sameAs">;
const minute = (item: Comparable) => Math.floor(new Date(item.takenAt).getTime() / 60_000);
/** Within 1 part in 100 of the bigger one. */
const nearSize = (one: number, other: number) => one > 0 && other > 0 && Math.abs(one - other) * 100 <= Math.max(one, other);

/**
 * Likely doubles (MKT48): the same kind, taken in the same minute, with the
 * same plain name or nearly the same size; or an AI said one is the same as
 * another. Left out and gone ones aren't looked at, and a group everyone in
 * which has been kept has been decided.
 */
export function findDoubles<T extends Comparable>(items: readonly T[]): T[][] {
  const here = items.filter((item) => !item.missing && item.choice !== "no");
  const parent = new Map(here.map((item) => [item.id, item.id]));
  const top = (id: string): string => {
    let at = id;
    while (parent.get(at) !== at) at = parent.get(at)!;
    parent.set(id, at);
    return at;
  };
  const join = (one: string, other: string) => parent.set(top(one), top(other));
  const minutes = new Map<string, T[]>();
  for (const item of here) {
    const key = `${item.kind} ${minute(item)}`;
    const others = minutes.get(key) ?? [];
    for (const other of others) if (plainName(other.name) === plainName(item.name) || nearSize(other.bytes, item.bytes)) join(item.id, other.id);
    others.push(item);
    minutes.set(key, others);
  }
  for (const item of here) if (item.sameAs && parent.has(item.sameAs)) join(item.id, item.sameAs);
  const groups = new Map<string, T[]>();
  for (const item of here) groups.set(top(item.id), [...(groups.get(top(item.id)) ?? []), item]);
  return [...groups.values()].filter((group) => group.length > 1 && group.some((item) => item.choice === null));
}

/** What agreeing with the AI does to one (MKT47); null when it suggested nothing. */
export function agreeWith(item: LibraryItem): { choice: LibraryChoice; folder: string | null } | null {
  if (!isSuggested(item)) return null;
  return item.suggestedChoice === "no" ? { choice: "no", folder: item.folder } : { choice: "keep", folder: item.suggestedFolder ?? item.folder };
}

/** What letting go of a card does (MKT47): far enough, or a quick flick, and more across than up or down. Right keeps, left leaves out. */
export function swipeChoice({ across, down, width, milliseconds }: { across: number; down: number; width: number; milliseconds: number }): LibraryChoice | null {
  const far = Math.abs(across);
  if (far <= Math.abs(down)) return null;
  const flicked = far >= 40 && milliseconds > 0 && far / milliseconds >= 0.5;
  if (far < Math.min(120, width / 4) && !flicked) return null;
  return across > 0 ? "keep" : "no";
}
