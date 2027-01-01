import { POST_TYPE_WORDS, type PostType } from "@/lib/marketing/content-rules";
import type { Post } from "@/lib/marketing/posts";
import { addMonths, daysBetween } from "@/lib/payroll/leave/dates";

/** Using a post again (MKT40, MKT41). Browser-safe. */

/** Where else the same idea can go. */
export const AGAIN_CHANNELS = ["story", "email", "tiktok", "carousel", "reel"] as const satisfies readonly PostType[];
export const AGAIN_MONTHS = [3, 6, 12, 18] as const;
export type AgainMonths = (typeof AGAIN_MONTHS)[number];
/** The most hooks to try beside a reel's own. */
export const MOST_TRIALS = 4;
export const LATER_NOTE = "Same post, small tweaks";

/** The day for another go: counted from the day it went up (or is planned for), or all from today once the soonest has gone, so they stay in order. */
export function laterDay(post: Pick<Post, "postedOn" | "plannedOn">, months: number, today: string): string {
  const from = post.postedOn ?? post.plannedOn ?? today;
  return addMonths(addMonths(from, AGAIN_MONTHS[0]) > today ? from : today, months);
}

/** The same hook, however it's spaced or capitalised. */
export const sameHook = (a: string, b: string) => a.trim().replace(/\s+/g, " ").toLowerCase() === b.trim().replace(/\s+/g, " ").toLowerCase();

/** A reel's own version and its trials, each with its views when it's matched to Instagram. */
export type TrialRow = { id: string; hook: string; views: number | null; postedOn: string | null };
/** Days a trial needs before its views say much. */
export const TRIAL_DAYS = 3;

/** How each compares with the one seen most, by id. One posted less than 3 days ago isn't judged, and one alone has nothing to compare with. */
export function compareTrials(rows: TrialRow[], today: string): Record<string, string> {
  const words: Record<string, string> = {};
  const fair = rows.filter((row): row is TrialRow & { views: number; postedOn: string } => row.views !== null && row.postedOn !== null && daysBetween(row.postedOn, today) >= TRIAL_DAYS);
  for (const row of rows) if (row.views !== null && !fair.some((one) => one.id === row.id)) words[row.id] = "Too early to say";
  const most = Math.max(0, ...fair.map((row) => row.views));
  if (fair.length < 2 || most === 0) return words;
  for (const row of fair) words[row.id] = row.views === most ? "Most views" : `${Math.round((row.views / most) * 100)}% of the most`;
  return words;
}

/** Said when its words don't fit where it's going. */
export const tooLongFor = (type: PostType, limit: number) => `The caption is too long for a ${POST_TYPE_WORDS[type]}: at most ${limit.toLocaleString("en-NZ")} characters. Shorten it first.`;
