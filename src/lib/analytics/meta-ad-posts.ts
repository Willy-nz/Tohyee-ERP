import { type DatedTableCopy, queryAnalytics } from "@/lib/analytics/engine";
import { META_ADS_HISTORY_MONTHS, META_GRAPH, metaCount, type MetaList, metaMonthsBefore, metaReadAllPages, metaTable, metaTableColumns } from "@/lib/analytics/meta-reports";

/**
 * Which Instagram post each ad was made from (MKT27), so a boosted post can be
 * told from one that wasn't. Read from each ad's creative, with the ads
 * themselves. No database transaction is open.
 */

/** Every status an ad account's /ads can be asked for; without this Meta leaves archived ads out. Deleted ones can't be listed. */
const LISTED = ["ACTIVE", "PAUSED", "PENDING_REVIEW", "DISAPPROVED", "PREAPPROVED", "PENDING_BILLING_INFO", "CAMPAIGN_PAUSED", "ARCHIVED", "ADSET_PAUSED", "IN_PROCESS", "WITH_ISSUES"];

export type MetaAdEntry = { id?: string; creative?: { source_instagram_media_id?: string; effective_instagram_media_id?: string; instagram_permalink_url?: string } };

const idOf = (value: unknown) => (typeof value === "string" && /^[0-9A-Za-z_]{1,100}$/.test(value) ? value : null);

/** An ad as a row of `meta_ads_posts`, or null when it isn't on Instagram. */
export function metaAdPostRow(ad: MetaAdEntry, today: string, reach: string | null): Array<string | null> | null {
  const id = idOf(ad.id);
  const source = idOf(ad.creative?.source_instagram_media_id);
  const effective = idOf(ad.creative?.effective_instagram_media_id);
  const link = typeof ad.creative?.instagram_permalink_url === "string" ? ad.creative.instagram_permalink_url.slice(0, 2000) : null;
  if (!id || (!source && !effective && !link)) return null;
  return [today, id, source, effective, link, reach];
}

type Input = {
  organisationId: string;
  adAccountId: string;
  token: string;
  /** Today in the ad account's time zone. */
  today: string;
  /** The table has been loaded before: ads Meta no longer lists are kept from it. */
  known: boolean;
  ask: <T>(url: string, what: string) => Promise<T>;
};

export async function readAdPosts({ organisationId, adAccountId, token, today, known, ask }: Input): Promise<DatedTableCopy> {
  const list = <T>(path: string, params: Record<string, string>) =>
    metaReadAllPages<T>((after) => ask<MetaList<T>>(`${META_GRAPH}/${adAccountId}/${path}?${new URLSearchParams({ ...params, limit: "200", access_token: token, ...(after ? { after } : {}) })}`, "which posts your ads use"));
  const ads = await list<MetaAdEntry>("ads", { fields: "id,creative{source_instagram_media_id,effective_instagram_media_id,instagram_permalink_url}", effective_status: JSON.stringify(LISTED) });
  // People over the whole time: a day's reach can't be added to the next day's.
  const reached = await list<{ ad_id?: string; reach?: string }>("insights", { level: "ad", fields: "ad_id,reach", time_range: JSON.stringify({ since: metaMonthsBefore(today, META_ADS_HISTORY_MONTHS), until: today }) });
  const reach = new Map(reached.map((row) => [row.ad_id, metaCount(row.reach)]));
  const rows = ads.map((ad) => metaAdPostRow(ad, today, reach.get(ad.id) ?? null)).filter((row) => row !== null);
  const listed = new Set(ads.map((ad) => ad.id));
  const before = known ? await queryAnalytics(organisationId, `select "date"::varchar as date, ad_id, post_id, ad_post_id, link, reach::varchar as reach from meta_ads_posts`) : [];
  const text = (value: unknown) => (value === null || value === undefined ? null : String(value));
  for (const row of before) if (!listed.has(String(row.ad_id))) rows.push([text(row.date), text(row.ad_id), text(row.post_id), text(row.ad_post_id), text(row.link), text(row.reach)]);
  return { name: "meta_ads_posts", columns: metaTableColumns(metaTable("meta_ads_posts")), rows, days: { dateColumn: "date", from: "2000-01-01", through: "2999-12-31" } };
}
