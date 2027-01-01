import { add, cmp, dec, divide, mul, sub, toFixedString, ZERO_DECIMAL } from "@/lib/money/decimal";
import { type Boosted, usualViews } from "@/lib/marketing/verdicts";

/**
 * The organisation's own posts from best to worst, what the best had in
 * common, and this week's ads against last week's (MKT45). Plain counting
 * against its own other posts, never an outside figure. Browser-safe.
 */

export const WORK_KINDS = ["reel", "carousel", "photo", "instagram", "facebook", "youtube"] as const;
export type WorkKind = (typeof WORK_KINDS)[number];
export const WORK_KIND_WORDS: Record<WorkKind, string> = { reel: "Reel", carousel: "Carousel", photo: "Photo", instagram: "Instagram post", facebook: "Facebook post", youtube: "YouTube video" };

export type WorkPost = {
  id: string;
  kind: WorkKind;
  /** The day it went up. */
  date: string;
  /** Whole days since. */
  daysAgo: number;
  words: string;
  /** How long its caption is; null when it has none to speak of, such as a video's title. */
  length: number | null;
  link: string | null;
  views: number;
  likes: number | null;
  comments: number | null;
  saves: number | null;
  shares: number | null;
  /** Instagram only, and not for every kind. */
  follows: number | null;
  profileVisits: number | null;
  /** null when it wasn't, left out when Tohyee can't tell. */
  boosted?: Boosted | null;
  /** Its card here, when there is one. */
  cardId: string | null;
};
/** well: at least 1.5 times the usual; low: two thirds of it or less; early: too new to say. */
export type WorkVerdict = "well" | "usual" | "low" | "early" | "unknown";
export type RankedPost = WorkPost & { /** How many times the usual for its kind; null when boosted, or too few to say. */ times: string | null; verdict: WorkVerdict };
export const WORK_VERDICT_WORDS: Record<WorkVerdict, string> = { well: "Did well", usual: "About usual", low: "Didn't land", early: "Too early to say", unknown: "Not enough to compare" };

export const USUAL_DAYS = 90;
const EARLY_DAYS = 3;

/** Best first. What's usual for a kind is the middle of its posts over 90 days that weren't boosted; boosted ones come last, unjudged. */
export function rankPosts(posts: readonly WorkPost[]): RankedPost[] {
  const usual = usualByKind(posts);
  const ranked = posts.map((post) => {
    const middle = usual.get(post.kind);
    const exact = post.boosted || !middle ? null : post.views / middle;
    const verdict: WorkVerdict = exact === null ? "unknown" : exact >= 1.5 ? "well" : post.daysAgo < EARLY_DAYS ? "early" : exact <= 2 / 3 ? "low" : "usual";
    return { post: { ...post, times: exact === null ? null : exact.toFixed(1), verdict }, exact };
  });
  return ranked.sort((a, b) => (b.exact ?? -1) - (a.exact ?? -1) || b.post.views - a.post.views || b.post.date.localeCompare(a.post.date)).map(({ post }) => post);
}

export function usualByKind(posts: readonly WorkPost[]): Map<WorkKind, number> {
  const found = new Map<WorkKind, number>();
  for (const kind of WORK_KINDS) {
    const usual = usualViews(posts.filter((post) => post.kind === kind && !post.boosted && post.views > 0 && post.daysAgo <= USUAL_DAYS).map((post) => post.views));
    if (usual) found.set(kind, usual);
  }
  return found;
}

/** Fewer than this and what they share is chance. */
export const ENOUGH_TO_COMPARE = 12;
export type Common = { what: "kind" | "day" | "length"; words: string; best: number; ofBest: number; all: number; ofAll: number };
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const lengthWords = (length: number | null) => (length === null ? null : length < 100 ? "Short caption (under 100 letters)" : length < 300 ? "Medium caption (100 to 299 letters)" : "Long caption (300 letters or more)");

/** What the best third have more of than the rest, as counts. Empty under 12 posts, or when nothing stands out. */
export function inCommon(posts: readonly RankedPost[]): Common[] {
  const judged = posts.filter((post) => post.times !== null && post.verdict !== "early");
  if (judged.length < ENOUGH_TO_COMPARE) return [];
  const best = judged.slice(0, Math.ceil(judged.length / 3));
  const facets: Array<[Common["what"], (post: RankedPost) => string | null]> = [
    ["kind", (post) => WORK_KIND_WORDS[post.kind]],
    ["day", (post) => DAYS[new Date(`${post.date}T00:00:00Z`).getUTCDay()]],
    ["length", (post) => lengthWords(post.length)],
  ];
  return facets.flatMap(([what, read]) => {
    const tally = (list: readonly RankedPost[]) => list.reduce((counts, post) => { const word = read(post); return word ? counts.set(word, (counts.get(word) ?? 0) + 1) : counts; }, new Map<string, number>());
    const [inBest, inAll] = [tally(best), tally(judged)];
    const stands = [...inBest].filter(([words, count]) => count >= 2 && count * judged.length > inAll.get(words)! * best.length).sort((a, b) => b[1] - a[1] || inAll.get(a[0])! - inAll.get(b[0])!)[0];
    return stands ? [{ what, words: stands[0], best: stands[1], ofBest: best.length, all: inAll.get(stands[0])!, ofAll: judged.length }] : [];
  });
}

const named = (post: RankedPost) => {
  const line = post.words.trim().split("\n")[0];
  const letters = [...line];
  return line ? `“${letters.length > 60 ? `${letters.slice(0, 59).join("").trimEnd()}…` : line}”` : "A post with no words";
};
const timesWords = (post: RankedPost) => `${post.times} times your usual ${WORK_KIND_WORDS[post.kind].replace(/^(Reel|Carousel|Photo)$/, (word) => word.toLowerCase())}`;
export const LOOK_BACK_DAYS = 30;

/** The last 30 days in three lines: what worked, what didn't, what to make more of. No AI. */
export function lookBack(posts: readonly RankedPost[]): [string, string, string] {
  const month = posts.filter((post) => post.daysAgo <= LOOK_BACK_DAYS);
  const judged = month.filter((post) => post.times !== null);
  const [best, worst] = [judged[0], judged.filter((post) => post.verdict === "low").at(-1)];
  // Only Instagram's own kinds: a view elsewhere is counted another way.
  const usual = [...usualByKind(posts)].filter(([kind]) => kind === "reel" || kind === "carousel" || kind === "photo").sort((a, b) => b[1] - a[1]);
  const count = (views: number) => Math.round(views).toLocaleString("en-NZ");
  const [top, next] = usual;
  return [
    !month.length ? "Nothing went up in the last 30 days." : !best ? "Not enough posts yet to say what worked." : best.verdict === "well" ? `Worked: ${named(best)}, ${timesWords(best)}.` : `Nothing stood out. Closest: ${named(best)}, ${timesWords(best)}.`,
    worst ? `Didn't land: ${named(worst)}, ${timesWords(worst)}.` : judged.length ? "Nothing fell well short." : "Nothing to compare yet.",
    top && next && top[1] > next[1] ? `Make more: ${WORK_KIND_WORDS[top[0]].toLowerCase()}s. They usually get ${count(top[1])} views, ${WORK_KIND_WORDS[next[0]].toLowerCase()}s ${count(next[1])}.` : "Not enough of each kind to say what to make more of.",
  ];
}

export type AdWeekRow = { week: "this" | "before"; currency: string; spend: string; clicks: number; results: string | null; resultType: string | null };
export type AdWeek = { spent: string; got: string; each: string | null };
export type AdsSummary = { currency: string; judgedOn: "result" | "click"; now: AdWeek; /** null when the week before isn't all loaded. */ before: AdWeek | null; line: string };

/**
 * Each currency's ads this week against the week before. Counted in results
 * only when they're all the same kind of result; otherwise in clicks, as a
 * purchase and a message don't add up to anything.
 */
export function adsSummary(rows: readonly AdWeekRow[], beforeLoaded: boolean): AdsSummary[] {
  return [...new Set(rows.map((row) => row.currency))].sort().flatMap((currency) => {
    const mine = rows.filter((row) => row.currency === currency);
    const counted = mine.filter((row) => cmp(dec(row.results ?? "0"), ZERO_DECIMAL) > 0);
    const judgedOn = counted.length && new Set(counted.map((row) => row.resultType)).size === 1 && counted[0].resultType !== null ? "result" : "click";
    const week = (which: AdWeekRow["week"]) => {
      const those = mine.filter((row) => row.week === which);
      const spent = those.reduce((sum, row) => add(sum, dec(row.spend)), ZERO_DECIMAL);
      const got = those.reduce((sum, row) => add(sum, dec(judgedOn === "result" ? (row.results ?? "0") : String(row.clicks))), ZERO_DECIMAL);
      return { spent, got, each: cmp(got, ZERO_DECIMAL) > 0 ? divide(spent, got, 6) : null };
    };
    const [now, earlier] = [week("this"), week("before")];
    const nothing = (each: typeof now) => cmp(each.spent, ZERO_DECIMAL) <= 0;
    if (nothing(now) && (!beforeLoaded || nothing(earlier))) return [];
    const show = ({ spent, got, each }: typeof now): AdWeek => ({ spent: toFixedString(spent, 2), got: toFixedString(got, 0), each: each && toFixedString(each, 2) });
    return [{ currency, judgedOn, now: show(now), before: beforeLoaded ? show(earlier) : null, line: adsLine() }];

    function adsLine(): string {
      if (nothing(now)) return "No ads ran this week.";
      if (!now.each) return `No ${judgedOn}s yet this week.`;
      if (!beforeLoaded) return "The week before isn't loaded, so there's nothing to compare with.";
      if (nothing(earlier)) return "No ads ran the week before.";
      if (!earlier.each || cmp(earlier.each, ZERO_DECIMAL) <= 0) return `The week before had no ${judgedOn}s.`;
      const change = Number(toFixedString(divide(mul(sub(now.each, earlier.each), dec("100")), earlier.each, 0), 0));
      return Math.abs(change) < 5 ? `Each ${judgedOn} cost about the same as the week before.` : `Each ${judgedOn} cost ${Math.abs(change)}% ${change < 0 ? "less" : "more"} than the week before.`;
    }
  });
}
