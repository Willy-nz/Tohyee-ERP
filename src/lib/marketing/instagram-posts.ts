import { queryAnalytics } from "@/lib/analytics/engine";
import { isoDateAt } from "@/lib/dates";
import type { PostType } from "@/lib/marketing/content-rules";
import type { Boosted } from "@/lib/marketing/verdicts";
import { add, dec, toFixedString, ZERO_DECIMAL } from "@/lib/money/decimal";

/** Instagram posts as Analytics loaded them, and which were boosted (MKT24, MKT27). Outside any transaction. */

export type Tables = Map<string, Array<{ name: string; type: string }>>;
export type InstagramPost = {
  id: string;
  type: PostType | null;
  /** The organisation's own day; the table's `date` is Meta's, in Pacific time. */
  postedOn: string;
  caption: string;
  cut: boolean;
  link: string | null;
  reach: number | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  saves: number | null;
  shares: number | null;
  /** null when it wasn't, left out when Tohyee can't tell. */
  boosted?: Boosted | null;
};

const TYPES: Record<string, PostType> = { Reel: "reel", Carousel: "carousel", Photo: "photo" };
const number = (value: unknown) => (value === null || value === undefined ? null : Number(value));
export const safeLink = (value: unknown) => (/^https:\/\//.test(String(value)) ? String(value) : null);
/** The part of an Instagram address that names the post, whichever way it's written. */
export const shortcode = (link: unknown) => /instagram\.com\/(?:[^/?#]+\/)?(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/.exec(String(link ?? ""))?.[1] ?? null;

/** Says whether a post was boosted, from the ads loaded: undefined for every post when Tohyee can't tell. */
export async function readBoosts(organisationId: string, tables: Tables): Promise<(post: { id: string; link: unknown }) => Boosted | null | undefined> {
  if (!tables.has("meta_ads_posts") || !tables.has("meta_ads_by_ad_daily")) return () => undefined;
  const rows = await queryAnalytics(
    organisationId,
    `select p.ad_id, p.post_id, p.ad_post_id, p.link, p.reach::varchar as reach, coalesce(d.currency, '') as currency, sum(d.spend)::decimal(38, 2)::varchar as spend, sum(d.impressions)::varchar as shown
       from meta_ads_posts p left join meta_ads_by_ad_daily d on d.ad_id = p.ad_id group by all order by p.ad_id, currency`,
  );
  const byKey = new Map<string, typeof rows>();
  for (const row of rows) {
    const code = shortcode(row.link);
    for (const key of new Set([row.post_id, row.ad_post_id].filter(Boolean).map((id) => `id:${id}`).concat(code ? [`link:${code}`] : []))) byKey.set(key, [...(byKey.get(key) ?? []), row]);
  }
  return ({ id, link }) => {
    const code = shortcode(link);
    const linked = [...new Set([...(byKey.get(`id:${id}`) ?? []), ...(code ? (byKey.get(`link:${code}`) ?? []) : [])])];
    if (!linked.length) return null;
    // An ad with nothing shown was never put up, was turned down, or ran before the days loaded: Tohyee can't tell which.
    const mine = linked.filter((row) => Number(row.shown ?? 0) > 0 || Number(row.reach ?? 0) > 0);
    if (!mine.length) return undefined;
    const spend = new Map<string, typeof ZERO_DECIMAL>();
    for (const row of mine) if (row.spend !== null) spend.set(String(row.currency), add(spend.get(String(row.currency)) ?? ZERO_DECIMAL, dec(String(row.spend))));
    const ads = new Set(mine.map((row) => String(row.ad_id))).size;
    return { ads, spend: [...spend].map(([currency, amount]) => ({ currency, amount: toFixedString(amount, 2) })), shown: mine.reduce((sum, row) => sum + Number(row.shown ?? 0), 0), reach: ads === 1 ? number(mine[0].reach) : null };
  };
}

/** Posts since `from`, and those in `ids` however old. Newest first; stories aren't loaded. */
export async function readInstagramPosts(organisationId: string, tables: Tables, from: string, ids: string[] = []): Promise<InstagramPost[]> {
  const columns = tables.get("meta_instagram_posts");
  if (!columns) return [];
  const whole = columns.some((column) => column.name === "whole_caption");
  const wanted = ids.filter((id) => /^[0-9A-Za-z_]{1,100}$/.test(id)).map((id) => `'${id}'`);
  const rows = await queryAnalytics(
    organisationId,
    `select post_id, type, posted_at::varchar as posted_at, "date"::varchar as date, caption, ${whole ? "whole_caption" : "null"} as whole_caption, link, reach::varchar as reach, views::varchar as views, likes::varchar as likes,
            comments::varchar as comments, saves::varchar as saves, shares::varchar as shares
       from meta_instagram_posts where post_id is not null and ("date" >= date '${from}' ${wanted.length ? `or post_id in (${wanted.join(", ")})` : ""}) order by "date" desc, posted_at desc limit 5000`,
  );
  const boosted = await readBoosts(organisationId, tables);
  return rows.map((row) => {
    const short = String(row.caption ?? "");
    return {
      id: String(row.post_id),
      type: TYPES[String(row.type)] ?? null,
      // Meta's time, kept in UTC.
      postedOn: row.posted_at ? isoDateAt(new Date(`${String(row.posted_at).slice(0, 19).replace(" ", "T")}Z`)) : String(row.date),
      caption: row.whole_caption === null ? short : String(row.whole_caption),
      cut: row.whole_caption === null && short.length >= 300,
      link: safeLink(row.link),
      reach: number(row.reach),
      views: number(row.views),
      likes: number(row.likes),
      comments: number(row.comments),
      saves: number(row.saves),
      shares: number(row.shares),
      boosted: boosted({ id: String(row.post_id), link: row.link }),
    };
  });
}

/** The id of the post at an address, by the part of it that names the post. */
export async function postIdFor(organisationId: string, code: string): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(code)) return null;
  const rows = await queryAnalytics(organisationId, `select post_id, link from meta_instagram_posts where contains(link, '/${code}') limit 50`);
  return rows.filter((row) => shortcode(row.link) === code).map((row) => String(row.post_id))[0] ?? null;
}
