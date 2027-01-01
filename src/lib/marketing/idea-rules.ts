import { wordsKey } from "@/lib/marketing/review-rules";
import { ValidationError } from "@/lib/errors";
import { type IdeaKind, type Permission, PERMISSION_WORDS, PERMISSIONS, type PostType } from "@/lib/marketing/content-rules";

/** What a hook, a customer's words and a saved post may hold, and the post each starts (MKT25), for the server and the screens (browser-safe). */

export type IdeaFields = {
  body: string;
  category: string;
  tags: string[];
  suits: string;
  caption: string;
  slides: string;
  saidBy: string;
  source: string;
  link: string | null;
  permission: Permission;
  why: string;
  borrow: string;
  ours: string;
  note: string;
  usedBefore: boolean;
};

export const IDEA_LIMITS = { body: 2000, category: 60, suits: 300, caption: 2200, slides: 5000, saidBy: 200, source: 200, link: 500, why: 1000, borrow: 1000, ours: 2000, note: 2000 } as const;
/** A post's own hook is shorter than a review can be. */
export const HOOK_LIMIT = 1000;
export const bodyLimit = (kind: IdeaKind) => (kind === "hook" ? HOOK_LIMIT : IDEA_LIMITS.body);
export const MAX_TAGS = 20;
const TAG_LIMIT = 100;

export const BODY_WORDS: Record<IdeaKind, string> = { hook: "The hook", words: "What they said", save: "The words on it" };
const LABELS: Record<Exclude<keyof typeof IDEA_LIMITS, "body" | "link">, string> = {
  category: "The category",
  suits: "What it suits",
  caption: "The caption",
  slides: "The slides",
  saidBy: "Who",
  source: "Where",
  why: "Why it works",
  borrow: "What to borrow",
  ours: "Our version",
  note: "The note",
};

/** Text as it was given: only the ends are trimmed, and Windows line ends become plain ones, as a browser's own boxes do. */
function text(input: unknown, label: string, most: number): string {
  if (input == null) return "";
  if (typeof input !== "string") throw new ValidationError(`${label} must be text.`);
  const value = input.replace(/\r\n?/g, "\n").trim();
  // Neither can be stored: an empty byte, or half an emoji cut by another app.
  if (value.includes("\u0000") || /\p{Surrogate}/u.test(value)) throw new ValidationError(`${label} has a character that can't be saved.`);
  if (value.length > most) throw new ValidationError(`${label} is ${value.length} characters. It can be at most ${most}.`);
  return value;
}

/** "ring, #gold" or a list, each once. */
export function cleanTags(input: unknown): string[] {
  if (input == null) return [];
  const parts = Array.isArray(input) ? input : typeof input === "string" ? input.split(/[,;\n]/) : null;
  if (!parts) throw new ValidationError("Tags must be a list.");
  const tags = new Map<string, string>();
  for (const part of parts) {
    const tag = text(part, "A tag", TAG_LIMIT).replace(/^#+\s*/, "");
    if (tag && !tags.has(tag.toLowerCase())) tags.set(tag.toLowerCase(), tag);
  }
  if (tags.size > MAX_TAGS) throw new ValidationError(`There can be at most ${MAX_TAGS} tags.`);
  return [...tags.values()];
}

const NO_LINK = /^(n\/?a|none|no link|[-\u2013\u2014]+)$/i;
/** Added by whoever shared it, so the same post would look like another one. */
const TRACKING = /^(utm_.*|fbclid|gclid|igsh|igshid)$/i;

/** A web address, written one way so the same post is the same link. An AI's "[link](https://…)" is read too. */
export function cleanLink(input: unknown): string | null {
  let given = text(input, "The link", 4000);
  given = /\]\(\s*<?(https?:\/\/[^\s>]+?)>?\s*\)/i.exec(given)?.[1] ?? given.replace(/^<(.*)>$/, "$1");
  if (!given || NO_LINK.test(given)) return null;
  if (!/^https?:\/\//i.test(given) && /^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(given)) given = `https://${given}`;
  if (!/^https?:\/\//i.test(given) || /\s/.test(given) || !URL.canParse(given)) throw new ValidationError("The link must be a web address, like https://example.com/post.");
  const url = new URL(given);
  for (const name of [...url.searchParams.keys()]) if (TRACKING.test(name)) url.searchParams.delete(name);
  if (/(^|\.)instagram\.com$/i.test(url.hostname)) {
    const post = /^\/(?:(?!share\/)[^/]+\/)?(p|reels?|tv)\/([^/]+)/.exec(url.pathname);
    if (post) {
      url.protocol = "https:";
      url.hostname = "www.instagram.com";
      url.pathname = `/${post[1] === "reels" ? "reel" : post[1]}/${post[2]}/`;
      url.search = "";
      url.hash = "";
    }
  }
  if (url.href.length > IDEA_LIMITS.link) throw new ValidationError(`The link can be at most ${IDEA_LIMITS.link} characters.`);
  return url.href;
}

const firstLine = (words: string) => words.split("\n").find((line) => line.trim())?.trim() ?? "";

/** Checks one idea and tidies all but its words. */
export function cleanIdea(kind: IdeaKind, input: Record<string, unknown>): IdeaFields {
  const read = (name: keyof typeof LABELS) => text(input[name], LABELS[name], IDEA_LIMITS[name]);
  const [link, caption] = [cleanLink(input.link), read("caption")];
  // A saved photo may have no words on it: it's known by its caption, or its link.
  const body = text(input.body, BODY_WORDS[kind], bodyLimit(kind)) || (kind === "save" ? firstLine(caption).slice(0, IDEA_LIMITS.body).replace(/[\uD800-\uDBFF]$/, "") || (link ?? "") : "");
  if (!body) throw new ValidationError(kind === "save" ? "It needs its words, caption or link." : `${BODY_WORDS[kind]} is empty.`);
  const permission = input.permission ?? "unknown";
  if (!(PERMISSIONS as readonly unknown[]).includes(permission)) throw new ValidationError(`permission must be one of: ${PERMISSIONS.join(", ")}.`);
  if (input.usedBefore != null && typeof input.usedBefore !== "boolean") throw new ValidationError("usedBefore must be true or false.");
  return {
    body,
    category: read("category"),
    tags: cleanTags(input.tags),
    suits: read("suits"),
    caption,
    slides: read("slides"),
    saidBy: read("saidBy"),
    source: read("source"),
    link,
    permission: kind === "words" ? (permission as Permission) : "unknown",
    why: read("why"),
    borrow: read("borrow"),
    ours: read("ours"),
    note: read("note"),
    usedBefore: input.usedBefore === true,
  };
}

/** Two of a kind with the same one of these are the same idea: a saved post by its link, anything else by its words. */
export const sameIdeaKey = (kind: IdeaKind, idea: Pick<IdeaFields, "body" | "link" | "saidBy">) =>
  // Two customers can say the same thing, and only one of them agree to share it.
  kind === "save" && idea.link ? `link ${idea.link}` : kind === "words" ? `words ${wordsKey(idea.body)}\n${idea.saidBy.toLowerCase()}` : `words ${idea.body.toLowerCase()}`;

/** Why it can't start a post, or null when it can (MKT25). */
export function cannotUse(kind: IdeaKind, idea: Pick<IdeaFields, "permission" | "ours">): string | null {
  if (kind === "words" && idea.permission === "no") return "They don't want this shared.";
  if (kind === "save" && !idea.ours) return "Write our version first.";
  return null;
}

function typeFor(idea: IdeaFields): PostType {
  const suits = idea.suits.toLowerCase();
  if (/\breels?\b|video/.test(suits)) return "reel";
  if (/carousel|slides/.test(suits)) return "carousel";
  if (/\bstor(y|ies)\b/.test(suits)) return "story";
  if (/\be-?mail/.test(suits)) return "email";
  if (/photo|picture|image|static/.test(suits)) return "photo";
  return idea.slides ? "carousel" : "reel";
}

/** The first line, cut to fit a title without splitting an emoji. */
function titleFrom(words: string): string {
  const line = firstLine(words);
  if (line.length <= 100) return line;
  let title = "";
  for (const letter of line) {
    if (title.length + letter.length > 99) break;
    title += letter;
  }
  return `${title.trimEnd()}…`;
}

const POST_NOTE_LIMIT = 2000;

/**
 * What a post made from it starts with (MKT25). A saved post gives only our
 * own version, never the other person's words; a customer's words go in the
 * note, with what they said about sharing them.
 */
export function postFromIdea(kind: IdeaKind, idea: IdeaFields): { type: PostType; title: string; hook?: string; caption?: string; slides?: string; note?: string } {
  const refused = cannotUse(kind, idea);
  if (refused) throw new ValidationError(refused);
  const type = typeFor(idea);
  if (kind === "hook") return { type, title: titleFrom(idea.body), hook: idea.body, caption: idea.caption, slides: idea.slides, note: idea.note };
  if (kind === "save") {
    // One line is an opening; more than that is a caption.
    const opening = !idea.ours.includes("\n") && idea.ours.length <= 200;
    return { type, title: titleFrom(idea.ours), ...(opening ? { hook: idea.ours } : { caption: idea.ours }) };
  }
  const from = [idea.permission === "unnamed" ? "" : idea.saidBy, idea.source].filter(Boolean).join(", ");
  const rest = [from, idea.permission === "unknown" ? `${PERMISSION_WORDS.unknown}: ask before sharing.` : `${PERMISSION_WORDS[idea.permission]}.`].filter(Boolean).join("\n");
  const whole = `${idea.body}\n\n${rest}`;
  // Never a cut-off quote.
  return { type, title: titleFrom(idea.body), note: whole.length <= POST_NOTE_LIMIT ? whole : `Their words are in Ideas, as they're too long for a note.\n\n${rest}` };
}
