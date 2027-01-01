import type { Ad } from "@/lib/marketing/ads";
import { POST_STATUS_WORDS, POST_STATUSES, POST_TYPE_WORDS, POST_TYPES, type PostStatus } from "@/lib/marketing/content-rules";
import type { Post } from "@/lib/marketing/posts";
import { AD_STAGE_WORDS } from "@/lib/marketing/rules";

/** The one plan of everyday content and ads (MKT19). Browser-safe. */

export const PLAN_KINDS = [...POST_TYPES, "ad"] as const;
export type PlanKind = (typeof PLAN_KINDS)[number];
export const PLAN_KIND_WORDS: Record<PlanKind, string> = { ...POST_TYPE_WORDS, ad: "Ad" };
export const PLAN_VIEWS = ["month", "week", "list", "board"] as const;
export type PlanView = (typeof PLAN_VIEWS)[number];

/** How far along it is; "check" is an AI's work waiting on a person. */
export type PlanMark = PostStatus | "check";

export type PlanItem = {
  /** It went up that day on Instagram, so its day isn't one to move. */
  fixed: boolean;
  /** Unlike the id, never shared by a post and an ad. */
  key: string;
  kind: PlanKind;
  title: string;
  hook: string;
  day: string | null;
  version: number;
  mark: PlanMark;
  markWord: string;
  /** Its screen. */
  href: string;
  /** Its address in the API. */
  path: string;
  /** What search looks through. */
  words: string;
  post: Post | null;
  ad: Ad | null;
};

const TO_CHECK = "To check";
const AD_MARKS = { idea: "idea", draft: "drafted", ready: "ready" } as const;

export function planItems(posts: Post[], ads: Ad[]): PlanItem[] {
  return [
    ...posts.map((post): PlanItem => ({
      key: `post:${post.id}`, kind: post.type, title: post.title, hook: post.hook, day: post.postedOn ?? post.plannedOn, fixed: post.postedOn !== null, version: post.version,
      mark: post.toCheck ? "check" : post.status, markWord: post.toCheck ? TO_CHECK : POST_STATUS_WORDS[post.status],
      href: `/marketing/posts/${post.id}`, path: `/api/marketing/posts/${post.id}`, words: `${post.title}\n${post.hook}\n${post.caption}`.toLowerCase(), post, ad: null,
    })),
    ...ads.map((ad): PlanItem => ({
      key: `ad:${ad.id}`, kind: "ad", title: ad.name, hook: ad.headline, day: ad.plannedOn, fixed: false, version: ad.version,
      mark: ad.toCheck ? "check" : AD_MARKS[ad.stage], markWord: ad.toCheck ? TO_CHECK : AD_STAGE_WORDS[ad.stage],
      href: `/marketing/ads/${ad.id}`, path: `/api/marketing/ads/${ad.id}`, words: `${ad.name}\n${ad.headline}\n${ad.body}`.toLowerCase(), post: null, ad,
    })),
  ];
}

/** What a full day shows first. */
const MAIN_FIRST: readonly PlanKind[] = ["reel", "carousel", "photo", "tiktok", "story", "email", "ad"];
/** A day on the month view: its main one, then the rest in the same order (MKT38). */
export const mainFirst = (items: PlanItem[]) => [...items].sort((a, b) => MAIN_FIRST.indexOf(a.kind) - MAIN_FIRST.indexOf(b.kind));

/** "5 of 8 scheduled": posts with a day from `from` to `to`, and how many are scheduled or already up. Ads have no such mark. Null when there are none. */
export function scheduledWords(items: PlanItem[], from: string, to: string): string | null {
  const posts = items.filter((item) => item.post && item.day !== null && item.day >= from && item.day <= to);
  return posts.length ? `${posts.filter((item) => item.post!.status === "scheduled" || item.post!.status === "posted").length} of ${posts.length} scheduled` : null;
}

/** The board (MKT39): posts by how far along, soonest first and those with no day last; what's posted, newest first. */
export function boardColumns(posts: Post[]): Record<PostStatus, Post[]> {
  const day = (post: Post) => post.postedOn ?? post.plannedOn;
  return Object.fromEntries(
    POST_STATUSES.map((status) => [
      status,
      posts.filter((post) => post.status === status).sort((a, b) => (status === "posted" ? (day(b) ?? "").localeCompare(day(a) ?? "") : (day(a) ?? "9999").localeCompare(day(b) ?? "9999"))),
    ]),
  ) as Record<PostStatus, Post[]>;
}

export const searchPlan = (items: PlanItem[], query: string) => {
  const wanted = query.trim().toLowerCase();
  return wanted ? items.filter((item) => item.words.includes(wanted)) : items;
};

/** Still wanting a day: a posted one without a day is finished with. */
export const isLoose = (item: PlanItem) => item.day === null && item.mark !== "posted";

const byDay = (a: PlanItem, b: PlanItem) => (a.day ?? "").localeCompare(b.day ?? "");

/** The list: what's behind, each day from today, what has no day, and what's finished with (newest first). Everything is in one of them. */
export function listPlan(items: PlanItem[], today: string): { late: PlanItem[]; days: Array<{ day: string; items: PlanItem[] }>; loose: PlanItem[]; earlier: PlanItem[] } {
  // Tohyee can't tell whether an ad ran, so one that was ready isn't behind.
  const over = (item: PlanItem) => item.mark === "posted" || (item.kind === "ad" && item.mark === "ready");
  const past = items.filter((item) => item.day !== null && item.day < today);
  const days = new Map<string, PlanItem[]>();
  for (const item of items.filter((one) => one.day !== null && one.day >= today).sort(byDay)) days.set(item.day!, [...(days.get(item.day!) ?? []), item]);
  return {
    late: past.filter((item) => !over(item)).sort(byDay),
    days: [...days].map(([day, on]) => ({ day, items: on })),
    loose: items.filter(isLoose),
    earlier: [...past.filter(over).sort((a, b) => byDay(b, a)), ...items.filter((item) => item.day === null && !isLoose(item))],
  };
}

export function shiftDays(date: string, by: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);
}

/** The week a day is in, from Monday. */
export function weekOf(date: string): string[] {
  const monday = shiftDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
  return [0, 1, 2, 3, 4, 5, 6].map((day) => shiftDays(monday, day));
}

/** Where someone was in the calendar, as kept by the browser (no day is today); anything unreadable is nowhere. */
export function readPlace(kept: string | null): { view: PlanView; on: string | null } | null {
  try {
    const place = JSON.parse(kept ?? "null") as { view?: unknown; on?: unknown } | null;
    const view = PLAN_VIEWS.find((name) => name === place?.view);
    const on = typeof place?.on === "string" && /^\d{4}-\d{2}-\d{2}$/.test(place.on) && !Number.isNaN(Date.parse(`${place.on}T00:00:00Z`)) ? place.on : null;
    return view && (on || place?.on === null) ? { view, on } : null;
  } catch {
    return null;
  }
}

/** The day to save with a status: one marked posted that never had a day went up today (MKT20). */
export const dayWith = (status: PostStatus, plannedOn: string, today: string) => plannedOn || (status === "posted" ? today : null);

/** What's still to film, one to a line. */
export const shotLines = (shots: string) => shots.split("\n").map((line) => line.trim()).filter(Boolean);

/** What to send to make another like it (MKT20): the words, with no day and no clip. */
export function anotherLike(post: Post) {
  const { type, title, hook, caption, slides, campaignId, ideaId } = post;
  return { type, title: `${title.slice(0, 93)} (copy)`, hook, caption, slides, campaignId, ideaId, status: hook || caption || slides ? "drafted" : "idea" };
}
