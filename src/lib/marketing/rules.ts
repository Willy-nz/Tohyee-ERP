/** Marketing's words and sizes, for the server and the screens (browser-safe). */

export const AD_CHANNELS = ["instagram", "facebook", "tiktok", "youtube", "google", "other"] as const;
export type AdChannel = (typeof AD_CHANNELS)[number];
export const AD_CHANNEL_WORDS: Record<AdChannel, string> = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", youtube: "YouTube", google: "Google", other: "Somewhere else" };

export const AD_FORMATS = ["square", "tall", "story", "wide", "words"] as const;
export type AdFormat = (typeof AD_FORMATS)[number];
export const AD_FORMAT_WORDS: Record<AdFormat, string> = { square: "Square post", tall: "Tall post", story: "Story or reel", wide: "Wide picture", words: "Words only (search ad)" };
/** Picture sizes in pixels; a search ad has none. */
export const AD_SIZES: Record<Exclude<AdFormat, "words">, { width: number; height: number }> = {
  square: { width: 1080, height: 1080 },
  tall: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
  wide: { width: 1200, height: 628 },
};

/** The shape most ads in a place are: a new ad starts with it. */
export const USUAL_FORMAT: Record<AdChannel, AdFormat> = { instagram: "square", facebook: "square", tiktok: "story", youtube: "wide", google: "words", other: "square" };

/** How far along making it is. Whether it has run isn't here: that comes from Meta's and Google's own figures. */
export const AD_STAGES = ["idea", "draft", "ready"] as const;
export type AdStage = (typeof AD_STAGES)[number];
export const AD_STAGE_WORDS: Record<AdStage, string> = { idea: "Idea", draft: "Being made", ready: "Ready to use" };

export const AD_LAYOUTS = ["photo", "band", "plain", "picture"] as const;
export type AdLayout = (typeof AD_LAYOUTS)[number];
export const AD_LAYOUT_WORDS: Record<AdLayout, string> = { photo: "Words over the picture", band: "Picture above, words below", plain: "Colour, no picture", picture: "Just the picture" };

/** What Google asks of a search ad: how long each headline and description can be, and how many. It chooses which to show together. */
export const SEARCH_AD_LIMITS = { headline: 30, body: 90, headlines: { least: 3, most: 15 }, descriptions: { least: 2, most: 4 } } as const;
/** A search ad's headlines or descriptions, one to a line. */
export const searchLines = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);
/** Where a person puts a paid ad up. */
export const PUT_UP_AT: Partial<Record<AdChannel, { name: string; url: string }>> = {
  instagram: { name: "Meta Ads Manager", url: "https://adsmanager.facebook.com" },
  facebook: { name: "Meta Ads Manager", url: "https://adsmanager.facebook.com" },
  tiktok: { name: "TikTok Ads Manager", url: "https://ads.tiktok.com" },
  youtube: { name: "Google Ads", url: "https://ads.google.com" },
  google: { name: "Google Ads", url: "https://ads.google.com" },
};

export const PAID_SOURCES = ["meta", "google", "tiktok"] as const;
export type PaidSource = (typeof PAID_SOURCES)[number];
export const PAID_SOURCE_WORDS: Record<PaidSource, string> = { meta: "Facebook and Instagram", google: "Google Ads", tiktok: "TikTok" };

export const VIEW_PERIODS = [7, 28, 90] as const;
export type ViewPeriod = (typeof VIEW_PERIODS)[number];

/** What a made ad still needs before it can be used, in words; empty when nothing. */
export function adNeeds(ad: { format: AdFormat; layout: AdLayout; headline: string; body: string; hasPicture: boolean; hasVideo?: boolean }): string[] {
  const needs: string[] = [];
  if (ad.format === "words") {
    const check = (lines: string[], what: string, count: { least: number; most: number }, letters: number) => {
      if (lines.length < count.least) needs.push(`at least ${count.least} ${what}`);
      if (lines.length > count.most) needs.push(`at most ${count.most} ${what}`);
      if (lines.some((line) => line.length > letters)) needs.push(`${what} of ${letters} letters or fewer`);
    };
    check(searchLines(ad.headline), "headlines", SEARCH_AD_LIMITS.headlines, SEARCH_AD_LIMITS.headline);
    check(searchLines(ad.body), "descriptions", SEARCH_AD_LIMITS.descriptions, SEARCH_AD_LIMITS.body);
    return needs;
  }
  // A clip is already finished: words and all.
  if (ad.hasVideo) return needs;
  // A finished picture already has its words on it.
  if (!ad.headline.trim() && ad.layout !== "picture") needs.push("a headline");
  if (ad.layout !== "plain" && !ad.hasPicture) needs.push("a picture");
  return needs;
}

/** The days of a calendar month in whole weeks from Monday, as dates. */
export function monthWeeks(month: string): string[][] {
  const [year, number] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, number - 1, 1));
  const start = first.getTime() - ((first.getUTCDay() + 6) % 7) * 86_400_000;
  const last = Date.UTC(year, number, 0);
  const weeks: string[][] = [];
  for (let at = start; at <= last; at += 7 * 86_400_000) weeks.push([0, 1, 2, 3, 4, 5, 6].map((day) => new Date(at + day * 86_400_000).toISOString().slice(0, 10)));
  return weeks;
}

export function shiftMonth(month: string, by: number): string {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7);
}
