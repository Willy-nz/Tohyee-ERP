import { listTables, queryAnalytics } from "@/lib/analytics/engine";
import { todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";
import { type PaidLink } from "@/lib/marketing/campaigns";
import { type PaidSource, VIEW_PERIODS, type ViewPeriod } from "@/lib/marketing/rules";
import { add, cmp, dec, toFixedString, ZERO_DECIMAL } from "@/lib/money/decimal";

/**
 * Views and ad spend (MKT7-MKT9), read from what Analytics has already loaded
 * from Facebook, Instagram, Google Ads and Google Analytics. Marketing has no
 * connections of its own. What isn't connected is left out, never shown as 0.
 * Reach isn't added up across days: the same person would count twice.
 */

export type ViewSource = "instagram" | "facebook" | "website";
export type SourceViews = { source: ViewSource; views: number; before: number | null; loadedTo: string };
export type TopPost = { source: "instagram" | "facebook"; date: string; words: string; link: string | null; views: number; reactions: number };
export type PaidCampaign = PaidLink & { name: string; currency: string; spend: string; views: number; clicks: number; from: string; to: string };
export type MarketingFigures = {
  analyticsOn: boolean;
  from: string;
  to: string;
  views: SourceViews[];
  days: Array<{ date: string } & Partial<Record<ViewSource, number>>>;
  posts: TopPost[];
  paid: PaidCampaign[];
};

const VIEW_TABLES: Record<ViewSource, string> = { instagram: "meta_instagram_daily", facebook: "meta_facebook_daily", website: "google_analytics_daily" };
const POST_TABLES = {
  instagram: { table: "meta_instagram_posts", words: "caption", reactions: "likes" },
  facebook: { table: "meta_facebook_posts", words: "message", reactions: "reactions" },
} as const;
const PAID_TABLES: Record<PaidSource, { table: string; spend: string; clicks: string }> = {
  meta: { table: "meta_ads_daily", spend: "spend", clicks: "link_clicks" },
  google: { table: "google_ads_campaign_days", spend: "cost", clicks: "clicks" },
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
  const figures: MarketingFigures = { analyticsOn: on, from, to, views: [], days: [], posts: [], paid: [] };
  if (!on) return figures;
  const tables = await listTables(organisationId);
  const byDay = new Map<string, Partial<Record<ViewSource, number>>>();
  for (const [source, table] of Object.entries(VIEW_TABLES) as Array<[ViewSource, string]>) {
    if (!tables.has(table)) continue;
    const earlier = shift(from, -days);
    const rows = await queryAnalytics(organisationId, `select "date"::varchar as date, sum(views)::varchar as views from ${table} where "date" between date '${earlier}' and date '${to}' and views is not null group by 1 order by 1`);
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
  for (const [source, spec] of Object.entries(POST_TABLES) as Array<["instagram" | "facebook", (typeof POST_TABLES)["instagram" | "facebook"]]>) {
    if (!tables.has(spec.table)) continue;
    const rows = await queryAnalytics(
      organisationId,
      `select "date"::varchar as date, ${spec.words} as words, link, views::varchar as views, ${spec.reactions}::varchar as reactions from ${spec.table} where "date" between date '${from}' and date '${to}' and views is not null order by views desc, "date" desc limit 10`,
    );
    figures.posts.push(...rows.map((row) => ({ source, date: String(row.date), words: String(row.words ?? ""), link: /^https:\/\//.test(String(row.link)) ? String(row.link) : null, views: count(row.views), reactions: count(row.reactions) })));
  }
  figures.posts = figures.posts.sort((a, b) => b.views - a.views).slice(0, 10);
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
