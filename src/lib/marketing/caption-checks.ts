import { brandLines } from "@/lib/marketing/brand-rules";

/*
 * What to look at in a caption before it goes up (MKT22), without an AI.
 * Browser-safe and pure. Every finding is a suggestion: nothing here stops
 * anyone saving or marking a post ready.
 */

export type FindingKind = "length" | "never" | "dash" | "hyphen" | "not-just" | "repeated" | "ai";
/** `where` is the words themselves, as they're written in the caption. */
export type Finding = { kind: FindingKind; what: string; where: string };
export type RecentCaption = { id: string; title: string; caption: string };
export type CaptionRules = { never?: string | null; use?: string | null; noHyphens?: boolean; limit: number; recent?: RecentIndex };

const GAP = "\u0000";
/** Straight quotes and plain hyphens, one letter for one, so a place in this is the same place in the caption. */
const plain = (text: string) => text.replace(/[‘’ʼ′]/g, "'").replace(/[“”″]/g, '"').replace(/[‐‑]/g, "-");
const ENDINGS = "com|net|org|nz|au|uk|co|shop|store|io|app|info|biz|me";
const NOT_WORDS = new RegExp(
  [
    String.raw`(?:https?:\/\/|www\.)\S+`,
    String.raw`[\w.+-]+@[\w-]+(?:\.[\w-]+)+`,
    String.raw`(?<![\w-])[\w-]+(?:\.[\w-]+)*\.(?:${ENDINGS})(?![\w-])(?:\/\S*)?`,
    // An emoji written out, such as :paw-prints:
    String.raw`:[a-z0-9_+-]+:`,
  ].join("|"),
  "gi",
);
/** Web and email addresses blanked out, at the same length. */
const withoutAddresses = (text: string) => text.replace(NOT_WORDS, (found) => GAP.repeat(found.length));

const DAY_OR_MONTH = /^(?:\d+(?:st|nd|rd|th)?|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?)$/i;
/** 0800-WORDS and the like. */
const PHONE = /^(?:0\d{2,3}|1[38]00)-/;

/** Wording that reads as written by an AI. Short on purpose: only phrases people seldom write themselves. */
const AI_WORDING: readonly RegExp[] = [
  /\bdelv(?:e|es|ing) into\b/i,
  /\btestament to\b/i,
  /\brich tapestry\b/i,
  /\btapestry of\b/i,
  /\bin a world (?:where|of)\b/i,
  /\bin today's (?:fast-paced|ever-changing|busy|modern) world\b/i,
  /\bgame[- ]changer\b/i,
  /\bever-(?:evolving|changing)\b/i,
  /\bunlock (?:the|your) (?:power|potential|secrets?|magic)\b/i,
  /\belevate your\b/i,
  /\blook no further\b/i,
  /\bmore than just an?\b/i,
  /\blet's dive in(?:to)?\b/i,
  /\bembark on\b/i,
  /\bmeticulously\b/i,
  /\btreasure trove\b/i,
  /\bhere's the thing\b/i,
  /\bsymphony of\b/i,
];

/** "Not just X, it's Y" and its relatives. Without "just", only when both halves name a thing: "It's not a ring. It's a memory." */
const NEXT = String.raw`\s*(?:[,.;:!?–—\n]|\s-\s)\s*`;
const IS = String.raw`(?:it'?s|it is|this is|that'?s|that is|they'?re|they are|these are|we'?re|you'?re)`;
const NOT_JUST: readonly RegExp[] = [
  new RegExp(String.raw`(?:\b(?:it|this|that|these|they|we|you)(?:'?s|'?re| is| are)? )?(?:\bnot|\b\w+n't) (?:just|only|simply|merely)\b[^.!?\n]{1,80}?${NEXT}${IS}\b[^.!?\n]{0,60}`, "i"),
  /\bnot (?:just|only|simply|merely)\b[^.!?\n]{1,80}?\bbut\b[^.!?\n]{0,60}/i,
  new RegExp(String.raw`\b(?:(?:it|this|that|these|they)(?:'?s| is| are|'?re) not|(?:it|this|that|these|they) (?:isn't|aren't)) (?:an?|the|about)\b[^.!?\n]{1,60}?${NEXT}${IS} (?:an?|the|about)\b[^.!?\n]{0,60}`, "i"),
];

const matches = (text: string, pattern: RegExp) => [...text.matchAll(new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`))];
const escape = (text: string) => text.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");

/** A never-say line as a search for those whole words. "merch" finds "merch's" but not "merchant". */
function wholeWords(line: string): RegExp {
  const words = escape(line).replace(/\s+/g, "\\s+");
  const before = /^[\p{L}\p{N}]/u.test(line) ? String.raw`(?<![\p{L}\p{M}\p{N}_])(?<![\p{L}]')` : "";
  const after = /[\p{L}\p{M}\p{N}]$/u.test(line) ? String.raw`(?![\p{L}\p{M}\p{N}_])(?!'(?!s(?![\p{L}]))\p{L})` : "";
  return new RegExp(`${before}${words}${after}`, "giu");
}

/** The lines of "Never say", without bullets or quote marks around them. */
export function neverLines(never: string | null | undefined): string[] {
  const lines = brandLines(never).map((line) => plain(line.normalize("NFC")).replace(/^(?:[-•*]\s+)/, "").replace(/^"(.+)"$/, "$1").replace(/^'(.+)'$/, "$1").trim());
  return [...new Map(lines.filter(Boolean).map((line) => [line.toLowerCase(), line])).values()];
}

const RUN = 5;
type Word = { word: string; from: number; to: number };
/** The words of each sentence. Tags, names and addresses aren't phrases, so they end one. */
function sentences(text: string): Word[][] {
  const lists: Word[][] = [[]];
  const words = withoutAddresses(plain(text));
  let end = 0;
  for (const match of words.matchAll(/[#@][\p{L}\p{M}\p{N}_.]+|[\p{L}\p{N}][\p{L}\p{M}\p{N}']*/gu)) {
    const from = match.index;
    const tag = /^[#@]/.test(match[0]);
    if (tag || /[.!?\n\u0000]/.test(words.slice(end, from))) lists.push([]);
    end = from + match[0].length;
    if (!tag) lists[lists.length - 1].push({ word: match[0].toLowerCase().replace(/'+$/, ""), from, to: end });
  }
  return lists.filter((list) => list.length >= RUN);
}

/** Other posts' captions, ready to look phrases up in while someone types. */
export type RecentIndex = { posts: Array<{ title: string; text: string }>; runs: Map<string, number[]> };
export function indexRecent(captions: readonly RecentCaption[]): RecentIndex {
  const runs = new Map<string, number[]>();
  const posts = captions.map(({ title, caption }, at) => {
    const lists = sentences(caption.normalize("NFC")).map((list) => list.map(({ word }) => word));
    for (const list of lists) {
      for (let from = 0; from + RUN <= list.length; from++) {
        const run = list.slice(from, from + RUN).join(" ");
        const seen = runs.get(run);
        if (!seen) runs.set(run, [at]);
        else if (seen[seen.length - 1] !== at) seen.push(at);
      }
    }
    return { title, text: lists.map((list) => ` ${list.join(" ")} `).join("|") };
  });
  return { posts, runs };
}

function repeated(caption: string, recent: RecentIndex): Finding[] {
  const found: Finding[] = [];
  for (const list of sentences(caption)) {
    for (let from = 0; from + RUN <= list.length; from++) {
      const posts = recent.runs.get(list.slice(from, from + RUN).map(({ word }) => word).join(" "));
      if (!posts) continue;
      let best = { length: 0, title: "" };
      for (const at of posts) {
        let length = RUN;
        while (from + length < list.length && recent.posts[at].text.includes(` ${list.slice(from, from + length + 1).map(({ word }) => word).join(" ")} `)) length++;
        if (length > best.length) best = { length, title: recent.posts[at].title };
      }
      const others = posts.length - 1;
      found.push({ kind: "repeated", what: `Also in "${best.title}"${others ? ` and ${others} other${others === 1 ? "" : "s"}` : ""}`, where: caption.slice(list[from].from, list[from + best.length - 1].to) });
      from += best.length - 1;
    }
  }
  return found;
}

/** Everything worth a look, the ones that matter most first. Nothing to say is an empty list. */
export function checkCaption(captionInput: string, rules: CaptionRules): Finding[] {
  const caption = captionInput.normalize("NFC").trim();
  if (!caption) return [];
  const straight = plain(caption);
  const words = withoutAddresses(straight);
  const found: Finding[] = [];
  const add = (kind: FindingKind, what: string, where: string) => {
    const tidy = where.trim();
    if (!found.some((one) => one.kind === kind && one.where.toLowerCase() === tidy.toLowerCase())) found.push({ kind, what, where: tidy });
  };
  const exact = (match: RegExpMatchArray) => caption.slice(match.index, match.index! + match[0].length);

  // Counted as Tohyee counts it when it saves.
  const over = captionInput.trim().length - rules.limit;
  if (over > 0) add("length", `${over.toLocaleString("en-NZ")} over the ${rules.limit.toLocaleString("en-NZ")} limit`, `${caption.slice(rules.limit, rules.limit + 60)}${over > 60 ? "…" : ""}`);

  for (const line of neverLines(rules.never)) {
    // An address on the list is looked for in addresses too.
    const [first] = matches(withoutAddresses(line) === line ? words : straight, wholeWords(line));
    if (first) add("never", "On your never say list", exact(first));
  }
  for (const match of matches(words, /(?:[^\s\u0000]+[^\S\n]*)?[–—―]+(?:[^\S\n]*[^\s\u0000–—―]+)?/)) add("dash", "Long dash", exact(match));
  if (rules.noHyphens) {
    for (const match of matches(words, /(?<![\p{L}\p{M}\p{N}_#@-])[\p{L}\p{N}][\p{L}\p{M}\p{N}']*(?:-[\p{L}\p{N}][\p{L}\p{M}\p{N}']*)+/u)) {
      const pieces = match[0].split("-");
      if (pieces.every((piece) => DAY_OR_MONTH.test(piece)) || !/\p{L}/u.test(match[0]) || PHONE.test(match[0])) continue;
      add("hyphen", "Hyphenated word", exact(match));
    }
  }
  const taken: Array<[number, number]> = [];
  for (const pattern of NOT_JUST) {
    for (const match of matches(words, pattern)) {
      const [from, to] = [match.index, match.index + match[0].length];
      if (taken.some(([start, end]) => from < end && to > start)) continue;
      taken.push([from, to]);
      add("not-just", "\"Not just this, it's that\" sounds like AI", exact(match));
    }
  }
  if (rules.recent) for (const one of repeated(caption, rules.recent)) add(one.kind, one.what, one.where);
  const theirs = plain((rules.use ?? "").normalize("NFC")).toLowerCase();
  for (const pattern of AI_WORDING) {
    for (const match of matches(words, pattern)) {
      const said = exact(match);
      if (!theirs.includes(match[0].toLowerCase()) && !found.some((one) => one.kind === "never" && one.where.toLowerCase() === said.toLowerCase())) add("ai", "Common AI wording", said);
    }
  }
  return found;
}
