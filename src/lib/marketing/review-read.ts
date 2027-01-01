import { isoDateAt } from "@/lib/dates";

/**
 * Reads reviews out of the page pieces the Judge.me app keeps (MKT42). Only
 * text comes out: tags are dropped, never followed or run, and every word,
 * line and emoji is kept.
 */

export type ShopReview = { reviewId: string; stars: number | null; saidBy: string; saidOn: string | null; product: string; title: string; body: string };

type Tag = { name: string; closing: boolean; attributes: Map<string, string> };
type Token = { text: string } | { tag: Tag };

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", ndash: "\u2013", mdash: "\u2014", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", bull: "•", middot: "·", deg: "°", hearts: "♥",
  eacute: "é", egrave: "è", ecirc: "ê", agrave: "à", aacute: "á", acirc: "â", auml: "ä", ouml: "ö", uuml: "ü", oacute: "ó", iacute: "í", uacute: "ú", ntilde: "ñ", ccedil: "ç", pound: "£", euro: "€", frac12: "½", times: "×", trade: "™", reg: "®", copy: "©",
};

/** Once only: "&amp;lt;" is someone writing "&lt;". One it doesn't know is left as it is. */
export function decodeEntities(words: string): string {
  return words.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-zA-Z][a-zA-Z0-9]{1,20}));/g, (whole, decimal?: string, hex?: string, name?: string) => {
    if (name) return Object.hasOwn(NAMED, name) ? NAMED[name] : whole;
    const point = decimal ? Number(decimal) : parseInt(hex!, 16);
    return point > 0 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff) ? String.fromCodePoint(point) : whole;
  });
}

const isSpace = (letter: string | undefined) => letter === " " || letter === "\n" || letter === "\t" || letter === "\r" || letter === "\f";

/** One tag from its "<", or null when that's only a less-than sign. */
function readTag(html: string, from: number): { tag: Tag; end: number } | null {
  let at = from + 1;
  const closing = html[at] === "/";
  if (closing) at += 1;
  const start = at;
  while (at < html.length && /[a-zA-Z0-9-]/.test(html[at])) at += 1;
  if (at === start || !/[a-zA-Z]/.test(html[start])) return null;
  const name = html.slice(start, at).toLowerCase();
  const attributes = new Map<string, string>();
  while (at < html.length && html[at] !== ">") {
    if (isSpace(html[at]) || html[at] === "/") {
      at += 1;
      continue;
    }
    const nameFrom = at;
    while (at < html.length && !isSpace(html[at]) && html[at] !== "=" && html[at] !== ">") at += 1;
    const key = html.slice(nameFrom, at).toLowerCase();
    while (isSpace(html[at])) at += 1;
    let value = "";
    if (html[at] === "=") {
      at += 1;
      while (isSpace(html[at])) at += 1;
      const mark = html[at];
      const valueFrom = mark === '"' || mark === "'" ? at + 1 : at;
      at = valueFrom;
      if (mark === '"' || mark === "'") {
        // A quote in the middle of a word ("Men's") didn't end it: what follows a real end is a space or the tag's.
        while (at < html.length && !(html[at] === mark && (isSpace(html[at + 1]) || html[at + 1] === ">" || html[at + 1] === "/" || at + 1 >= html.length))) at += 1;
        value = html.slice(valueFrom, at);
        at += 1;
      } else {
        while (at < html.length && !isSpace(html[at]) && html[at] !== ">") at += 1;
        value = html.slice(valueFrom, at);
      }
    }
    if (key && !attributes.has(key)) attributes.set(key, decodeEntities(value));
  }
  return { tag: { name, closing, attributes }, end: Math.min(at + 1, html.length) };
}

function* tokens(html: string): Generator<Token> {
  let at = 0;
  let text = "";
  while (at < html.length) {
    const next = html.indexOf("<", at);
    if (next < 0) break;
    text += html.slice(at, next);
    if (html.startsWith("<!--", next)) {
      const end = html.indexOf("-->", next + 4);
      at = end < 0 ? html.length : end + 3;
      continue;
    }
    const read = readTag(html, next);
    if (!read) {
      text += "<";
      at = next + 1;
      continue;
    }
    if (text) yield { text };
    text = "";
    yield { tag: read.tag };
    at = read.end;
    if (!read.tag.closing && (read.tag.name === "script" || read.tag.name === "style")) {
      const close = new RegExp(`</${read.tag.name}`, "gi");
      close.lastIndex = at;
      at = close.exec(html)?.index ?? html.length;
    }
  }
  text += html.slice(at);
  if (text) yield { text };
}

const LINE = "\u0001";
const PARAGRAPH = "\u0002";
const LINE_TAGS = new Set(["br", "div", "li", "ul", "ol", "blockquote"]);

/** Breaks become lines and paragraphs; the spaces a page puts around them go. */
function tidy(raw: string): string {
  return raw
    .split(PARAGRAPH)
    .map((part) => part.split(LINE).map((line) => line.trim()).join("\n").trim())
    .filter(Boolean)
    .join("\n\n");
}

const PARTS = { "jdgm-rev__author": "saidBy", "jdgm-rev__title": "title", "jdgm-rev__body": "body" } as const;
type Part = (typeof PARTS)[keyof typeof PARTS];

/** Every review in one piece, in the order it lists them. One with no words at all is left out. */
export function readReviews(html: string, product: string | null = null): ShopReview[] {
  const found: ShopReview[] = [];
  let now: ShopReview | null = null;
  let bodyEnded = false;
  let part: { name: Part; tag: string; depth: number; raw: string } | null = null;
  for (const token of tokens(html)) {
    if ("text" in token) {
      // The marks are ours alone.
      if (part) part.raw += decodeEntities(token.text).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/\r\n?/g, "\n");
      continue;
    }
    const { name, closing, attributes } = token.tag;
    // A part that never closed stops at the next review.
    if (part && now && attributes.has("data-review-id")) {
      now[part.name] = tidy(part.raw);
      part = null;
    }
    if (part) {
      if (name === part.tag) part.depth += closing ? -1 : 1;
      if (part.depth > 0) {
        if (name === "p") part.raw += PARAGRAPH;
        else if (LINE_TAGS.has(name) && !(name === "br" && closing)) part.raw += LINE;
        continue;
      }
      if (now) now[part.name] = tidy(part.raw);
      if (part.name === "body") bodyEnded = true;
      part = null;
      continue;
    }
    if (closing) continue;
    const classes = (attributes.get("class") ?? "").split(/\s+/);
    const reviewId = attributes.get("data-review-id")?.trim();
    if (classes.includes("jdgm-rev") && reviewId) {
      now = { reviewId, stars: null, saidBy: "", saidOn: null, product: (attributes.get("data-product-title") || product || "").trim(), title: "", body: "" };
      found.push(now);
      bodyEnded = false;
    }
    if (!now) continue;
    if (classes.includes("jdgm-rev__rating")) {
      const stars = Number(attributes.get("data-score"));
      if (Number.isInteger(stars) && stars >= 1 && stars <= 5) now.stars = stars;
    }
    if (classes.includes("jdgm-rev__timestamp")) {
      // "2027-04-20 21:05:00 UTC" when there's no ISO time.
      const time = attributes.get("datetime") || (attributes.get("data-content") ?? "").replace(/^(\S+) (\S+) UTC$/, "$1T$2Z");
      const moment = new Date(time);
      if (time && !Number.isNaN(moment.getTime())) now.saidOn = isoDateAt(moment);
    }
    const which = classes.find((each): each is keyof typeof PARTS => Object.hasOwn(PARTS, each));
    if (which) part = { name: PARTS[which], tag: name, depth: 1, raw: "" };
  }
  // Cut off part way through the last one: never half of someone's words.
  if (now && !bodyEnded) found.pop();
  return found.filter((review) => review.body || review.title);
}
