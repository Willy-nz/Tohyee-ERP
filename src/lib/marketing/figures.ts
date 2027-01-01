import { listTables, queryAnalytics } from "@/lib/analytics/engine";
import { todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";
import { readBoosts } from "@/lib/marketing/instagram-posts";
import type { PaidLink } from "@/lib/marketing/campaigns";
import { type PaidSource, VIEW_PERIODS, type ViewPeriod } from "@/lib/marketing/rules";
import { type AdFigures, type Boost, judgeAds, type JudgedAd, type PostFigures, postsToBoost } from "@/lib/marketing/verdicts";
import { add, cmp, dec, toFixedString, ZERO_DECIMAL } from "@/lib/money/decimal";

/**
 * Views and ad spend (MKT7-MKT11), read from what Analytics has already loaded
 * from Facebook, Instagram, TikTok, YouTube, Google Ads and Google Analytics. Marketing has no
 * connections of its own. What isn't connected is left out, never shown as 0.
 * Reach isn't added up across days: the same person would count twice.
 */

export type ViewSource = "instagram" | "facebook" | "youtube" | "website";
export type SourceViews = { source: ViewSource; views: number; before: number | null; loadedTo: string };
export type PaidCampaign = PaidLink & { name: string; currency: string; spend: string; views: number; clicks: number; from: string; to: string };
export type MarketingFigures = {
  analyticsOn: boolean;
  from: string;
  to: string;
  views: SourceViews[];
  days: Array<{ date: string } & Partial<Record<ViewSource, number>>>;
  /** The ten seen most, whether boosted or not. */
  posts: PostFigures[];
  /** The same, of the Instagram posts that were boosted and those that weren't; empty when Tohyee can't tell (MKT27). */
  boostedPosts: PostFigures[];
  notBoostedPosts: PostFigures[];
  paid: PaidCampaign[];
  /** Each ad, judged; Google's are by campaign, with the campaign's kind as its `campaign`. */
  ads: JudgedAd[];
  boost: Boost[];
};

const VIEW_TABLES: Record<ViewSource, { table: string; views: string }> = {
  instagram: { table: "meta_instagram_daily", views: "views" },
  facebook: { table: "meta_facebook_daily", views: "views" },
  youtube: { table: "youtube_daily", views: "views" },
  website: { table: "google_analytics_daily", views: "page_views" },
};
const POST_TABLES: Record<PostFigures["source"], { table: string; words: string; reactions: string; only?: string }> = {
  instagram: { table: "meta_instagram_posts", words: "caption", reactions: "likes" },
  facebook: { table: "meta_facebook_posts", words: "message", reactions: "reactions" },
  youtube: { table: "youtube_videos", words: "title", reactions: "likes", only: "visibility = 'Public'" },
};
const PAID_TABLES: Record<PaidSource, { table: string; spend: string; clicks: string }> = {
  meta: { table: "meta_ads_daily", spend: "spend", clicks: "link_clicks" },
  google: { table: "google_ads_campaign_days", spend: "cost", clicks: "clicks" },
  tiktok: { table: "tiktok_ads_daily", spend: "spend", clicks: "clicks" },
};
/** The ads to judge: Google Ads is loaded by campaign, the others by ad. */
export const AD_TABLES: Record<PaidSource, { table: string; id: string; name: string; campaign: string; spend: string; clicks: string; results: string; resultType: string }> = {
  meta: { table: "meta_ads_by_ad_daily", id: "ad_id", name: "ad", campaign: "campaign", spend: "spend", clicks: "link_clicks", results: "results", resultType: "result_type" },
  google: { table: "google_ads_campaign_days", id: "campaign_id", name: "campaign", campaign: "null", spend: "cost", clicks: "clicks", results: "conversions", resultType: "'Conversion'" },
  tiktok: { table: "tiktok_ads_daily", id: "ad_id", name: "ad", campaign: "campaign", spend: "spend", clicks: "clicks", results: "conversions", resultType: "'Conversion'" },
};

const shift = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const count = (value: unknown) => Number(value ?? 0);

export function parsePeriod(input: unknown): ViewPeriod {
  const days = input === undefined || input === null || input === "" ? 28 : Number(input);
  if (!(VIEW_PERIODS as readonly number[]).includes(days)) throw new ValidationError(`days must be ${VIEW_PERIODS.join(", ")}.`);
  return days as ViewPeriod;
}

export async function analyticsOn(tx: OrgTx): Promise<boolean> {
  return (await tx.query<{ on: boolean }>("select analytics_enabled as on from organisation_settings where id = true")).rows[0]?.on === true;
}

/** Outside any transaction: the figures are in the organisation's analytics file. `days` whole days, ending yesterday. */
export async function readMarketingFigures(organisationId: string, on: boolean, days: ViewPeriod, today = todayIsoDate()): Promise<MarketingFigures> {
  const to = shift(today, -1);
  const from = shift(today, -days);
  const figures: MarketingFigures = { analyticsOn: on, from, to, views: [], days: [], posts: [], boostedPosts: [], notBoostedPosts: [], paid: [], ads: [], boost: [] };
  if (!on) return figures;
  const tables = await listTables(organisationId);
  const byDay = new Map<string, Partial<Record<ViewSource, number>>>();
  for (const [source, { table, views }] of Object.entries(VIEW_TABLES) as Array<[ViewSource, (typeof VIEW_TABLES)[ViewSource]]>) {
    if (!tables.has(table)) continue;
    const earlier = shift(from, -days);
    const rows = await queryAnalytics(organisationId, `select "date"::varchar as date, sum(${views})::varchar as views from ${table} where "date" between date '${earlier}' and date '${to}' and ${views} is not null group by 1 order by 1`);
    const edges = (await queryAnalytics(organisationId, `select min("date")::varchar as first, max("date")::varchar as last from ${table}`))[0];
    if (!edges?.last) continue;
    const inside = rows.filter((row) => String(row.date) >= from);
    figures.views.push({
      source,
      views: inside.reduce((sum, row) => sum + count(row.views), 0),
      // Only compared when all the days before were loaded too.
      before: String(edges.first) <= earlier ? rows.filter((row) => String(row.date) < from).reduce((sum, row) => sum + count(row.views), 0) : null,
      loadedTo: String(edges.last),
    });
    for (const row of inside) byDay.set(String(row.date), { ...byDay.get(String(row.date)), [source]: count(row.views) });
  }
  if (figures.views.length) for (let date = from; date <= to; date = shift(date, 1)) figures.days.push({ date, ...byDay.get(date) });
  const posts: PostFigures[] = [];
  const boosted = await readBoosts(organisationId, tables);
  // What's usual is taken from 90 days of posts, whatever period is being looked at.
  const usualFrom = shift(today, -90);
  for (const [source, spec] of Object.entries(POST_TABLES) as Array<[PostFigures["source"], (typeof POST_TABLES)["instagram"]]>) {
    if (!tables.has(spec.table)) continue;
    const rows = await queryAnalytics(
      organisationId,
      `select "date"::varchar as date, ${spec.words} as words, link, views::varchar as views, ${spec.reactions}::varchar as reactions, ${source === "instagram" ? "post_id" : "null"} as id from ${spec.table} where "date" between date '${usualFrom}' and date '${to}' and views is not null ${spec.only ? `and ${spec.only}` : ""} order by "date" desc limit 1000`,
    );
    posts.push(...rows.map((row) => ({ source, date: String(row.date), words: String(row.words ?? "").slice(0, 300), link: /^https:\/\//.test(String(row.link)) ? String(row.link) : null, views: count(row.views), reactions: count(row.reactions), ...(source === "instagram" ? { boosted: boosted({ id: String(row.id), link: row.link }) } : {}) })));
  }
  const seen = posts.filter((post) => post.date >= from).sort((a, b) => b.views - a.views);
  figures.posts = seen.slice(0, 10);
  figures.boostedPosts = seen.filter((post) => post.boosted).slice(0, 10);
  figures.notBoostedPosts = seen.filter((post) => post.boosted === null).slice(0, 10);
  figures.boost = postsToBoost(posts).filter((post) => post.date >= from);
  const ads: AdFigures[] = [];
  for (const [source, spec] of Object.entries(AD_TABLES) as Array<[PaidSource, (typeof AD_TABLES)[PaidSource]]>) {
    const columns = tables.get(spec.table);
    if (!columns) continue;
    // What kind of Google campaign it is (YouTube, Search and so on), once a load has brought that in.
    const campaign = source === "google" && columns.some((column) => column.name === "campaign_type") ? "campaign_type" : spec.campaign;
    const rows = await queryAnalytics(
      organisationId,
      `select ${spec.id} as id, arg_max(${spec.name}, "date") as name, arg_max(${campaign}::varchar, "date") as campaign, coalesce(currency, '') as currency, sum(${spec.spend})::decimal(38, 2)::varchar as spend,
              sum(impressions)::varchar as views, sum(${spec.clicks})::varchar as clicks, sum(${spec.results})::decimal(38, 2)::varchar as results,
              case when count(distinct ${spec.resultType}) = 1 then min(${spec.resultType}) end as result_type
         from ${spec.table} where "date" between date '${from}' and date '${to}' group by ${spec.id}, coalesce(currency, '')`,
    );
    ads.push(
      ...rows.map((row) => ({
        source, id: String(row.id), name: String(row.name ?? row.id), campaign: row.campaign === null ? null : String(row.campaign), currency: String(row.currency), spend: toFixedString(dec(String(row.spend ?? "0")), 2),
        views: count(row.views), clicks: count(row.clicks), results: row.results === null ? null : String(row.results), resultType: row.result_type === null ? null : String(row.result_type),
      })),
    );
  }
  figures.ads = judgeAds(ads);
  figures.paid = await paidCampaigns(organisationId, tables, { from, to });
  return figures;
}

/** Paid campaigns and what they cost: over some days, or everything loaded. One row for each campaign and currency. */
async function paidCampaigns(organisationId: string, tables: Map<string, unknown>, days: { from: string; to: string } | null): Promise<PaidCampaign[]> {
  const found: PaidCampaign[] = [];
  for (const [source, spec] of Object.entries(PAID_TABLES) as Array<[PaidSource, (typeof PAID_TABLES)[PaidSource]]>) {
    if (!tables.has(spec.table)) continue;
    const rows = await queryAnalytics(
      organisationId,
      `select campaign_id as id, arg_max(campaign, "date") as name, coalesce(currency, '') as currency, sum(${spec.spend})::decimal(38, 2)::varchar as spend, sum(impressions)::varchar as views,
              sum(${spec.clicks})::varchar as clicks, min("date")::varchar as first, max("date")::varchar as last
         from ${spec.table} ${days ? `where "date" between date '${days.from}' and date '${days.to}'` : ""} group by campaign_id, coalesce(currency, '')`,
    );
    found.push(
      ...rows.map((row) => ({ source, id: String(row.id), name: String(row.name ?? row.id), currency: String(row.currency), spend: toFixedString(dec(String(row.spend ?? "0")), 2), views: count(row.views), clicks: count(row.clicks), from: String(row.first), to: String(row.last) })),
    );
  }
  return found.sort((a, b) => cmp(dec(b.spend), dec(a.spend)) || a.name.localeCompare(b.name));
}

export type CampaignSpend = {
  /** Every paid campaign loaded, to choose from. */
  choices: PaidCampaign[];
  /** What the ticked ones have spent, for each currency. */
  totals: Array<{ currency: string; spend: string; views: number; clicks: number }>;
};

export async function readCampaignSpend(organisationId: string, on: boolean, paid: PaidLink[]): Promise<CampaignSpend> {
  if (!on) return { choices: [], totals: [] };
  const choices = await paidCampaigns(organisationId, await listTables(organisationId), null);
  const linked = new Set(paid.map((link) => `${link.source}:${link.id}`));
  const totals = new Map<string, { spend: typeof ZERO_DECIMAL; views: number; clicks: number }>();
  for (const row of choices.filter((choice) => linked.has(`${choice.source}:${choice.id}`))) {
    const sum = totals.get(row.currency) ?? { spend: ZERO_DECIMAL, views: 0, clicks: 0 };
    totals.set(row.currency, { spend: add(sum.spend, dec(row.spend)), views: sum.views + row.views, clicks: sum.clicks + row.clicks });
  }
  return { choices, totals: [...totals].map(([currency, sum]) => ({ currency, spend: toFixedString(sum.spend, 2), views: sum.views, clicks: sum.clicks })) };
}
