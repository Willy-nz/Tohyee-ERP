import { add, cmp, dec, divide, mul, toFixedString, ZERO_DECIMAL } from "@/lib/money/decimal";
import type { PaidSource } from "@/lib/marketing/rules";

/**
 * Which ads are doing well, and which posts are worth paying to boost
 * (MKT10, MKT11). Each is judged against the organisation's own others in the
 * same place and currency, never against an outside figure. Browser-safe.
 */

export type AdFigures = { source: PaidSource; id: string; name: string; campaign: string | null; currency: string; spend: string; views: number; clicks: number; results: string | null; resultType: string | null };
export type Verdict = "well" | "usual" | "costly" | "early" | "alone";
export type JudgedAd = AdFigures & { verdict: Verdict; /** What each click or result cost, and which it was judged on. */ cost: string | null; judgedOn: "click" | "result"; /** What the group's cost on average, all together. */ average: string | null };
export const VERDICT_WORDS: Record<Verdict, string> = { well: "Doing well", usual: "About usual", costly: "Costing more", early: "Too early to say", alone: "Nothing to compare with" };

/** Shown fewer times than this, an ad hasn't had a fair go. */
export const FAIR_GO_VIEWS = 1000;
/** Results are only used to judge once there are this many between them. */
export const ENOUGH_RESULTS = 10;

/**
 * An ad is doing well when a click (or a result, when they all count the same
 * kind and there are enough) costs at most three quarters of what the group's
 * cost on average, and costing more from one and a half times, or with none at all.
 */
export function judgeAds(ads: AdFigures[]): JudgedAd[] {
  const groups = new Map<string, AdFigures[]>();
  for (const ad of ads) {
    const key = `${ad.source}|${ad.currency}`;
    groups.set(key, [...(groups.get(key) ?? []), ad]);
  }
  const judged = [...groups.values()].flatMap((group) => {
    const total = group.reduce((sum, ad) => add(sum, dec(ad.spend)), ZERO_DECIMAL);
    const results = group.reduce((sum, ad) => add(sum, dec(ad.results ?? "0")), ZERO_DECIMAL);
    const kinds = new Set(group.filter((ad) => cmp(dec(ad.results ?? "0"), ZERO_DECIMAL) > 0).map((ad) => ad.resultType));
    const onResults = kinds.size === 1 && !kinds.has(null) && cmp(results, dec(String(ENOUGH_RESULTS))) >= 0;
    const got = (ad: AdFigures) => (onResults ? dec(ad.results ?? "0") : dec(String(ad.clicks)));
    const all = group.reduce((sum, ad) => add(sum, got(ad)), ZERO_DECIMAL);
    const average = cmp(all, ZERO_DECIMAL) > 0 ? divide(total, all, 6) : null;
    return group.map((ad): JudgedAd => {
      const mine = got(ad);
      const cost = cmp(mine, ZERO_DECIMAL) > 0 ? divide(dec(ad.spend), mine, 6) : null;
      const verdict: Verdict =
        ad.views < FAIR_GO_VIEWS || cmp(dec(ad.spend), ZERO_DECIMAL) <= 0
          ? "early"
          : group.length < 2 || !average
            ? "alone"
            : !cost || cmp(mul(cost, dec("2")), mul(average, dec("3"))) >= 0
              ? "costly"
              : cmp(mul(cost, dec("4")), mul(average, dec("3"))) <= 0
                ? "well"
                : "usual";
      return { ...ad, verdict, cost: cost ? toFixedString(cost, 2) : null, judgedOn: onResults ? "result" : "click", average: average && group.length > 1 ? toFixedString(average, 2) : null };
    });
  });
  const order: Verdict[] = ["well", "costly", "usual", "early", "alone"];
  return judged.sort((a, b) => order.indexOf(a.verdict) - order.indexOf(b.verdict) || cmp(dec(b.spend), dec(a.spend)));
}

/**
 * What a boosted post's ads cost and did (MKT27). Kept apart from the post's
 * own figures and never taken off them: Meta leaves ads out of a post's views
 * and likes, and doesn't say for its reach.
 */
export type Boosted = {
  ads: number;
  /** For each currency. */
  spend: Array<{ currency: string; amount: string }>;
  /** Times its ads were shown, on Instagram and anywhere else they ran. */
  shown: number;
  /** People its ad reached; null with several ads, as one person can be in each. */
  reach: number | null;
};
/** `boosted`: null when it wasn't, left out when Tohyee can't tell. */
export type PostFigures = { source: "instagram" | "facebook" | "youtube"; date: string; words: string; link: string | null; views: number; reactions: number; boosted?: Boosted | null };
export type Boost = PostFigures & { timesUsual: string };
/** Fewer posts than this in one place aren't enough to say what's usual. */
export const ENOUGH_POSTS = 5;

/** The middle of these views, or null when there are too few to say. */
export const usualViews = (views: number[]) => (views.length < ENOUGH_POSTS ? null : middle(views));

const middle = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
};

/**
 * Posts worth boosting: seen at least one and a half times as often as the
 * middle post in the same place, and liked at least as readily. The best three.
 * A post that has been boosted isn't picked, and doesn't set what's usual (MKT27).
 */
export function postsToBoost(posts: PostFigures[]): Boost[] {
  const found: Array<Boost & { times: number }> = [];
  for (const source of new Set(posts.map((post) => post.source))) {
    const here = posts.filter((post) => post.source === source && post.views > 0 && !post.boosted);
    if (here.length < ENOUGH_POSTS) continue;
    const usual = middle(here.map((post) => post.views));
    const liked = middle(here.map((post) => post.reactions / post.views));
    for (const post of here) {
      const times = post.views / usual;
      if (times >= 1.5 && post.reactions / post.views >= liked) found.push({ ...post, times, timesUsual: times.toFixed(1) });
    }
  }
  return found.sort((a, b) => b.times - a.times).slice(0, 3).map((post) => ({ source: post.source, date: post.date, words: post.words, link: post.link, views: post.views, reactions: post.reactions, timesUsual: post.timesUsual }));
}
