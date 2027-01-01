import { listTables, queryAnalytics } from "@/lib/analytics/engine";
import { isoDateAt, todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { AD_TABLES, analyticsOn } from "@/lib/marketing/figures";
import { readInstagramPosts, safeLink, type Tables } from "@/lib/marketing/instagram-posts";
import { type AdsSummary, adsSummary, type AdWeekRow, rankPosts, type RankedPost, USUAL_DAYS, type WorkPost } from "@/lib/marketing/working-rules";
import { requireMarketing } from "@/lib/organisations/marketing-switch";

/** The organisation's posts ranked and its ads' week (MKT45), from what Analytics has loaded. */

export type Working = { analyticsOn: boolean; /** The last 90 days, best first. */ posts: RankedPost[]; ads: AdsSummary[] };
type Context = { organisationId: string; on: boolean; /** Instagram post to its card. */ cards: Map<string, string> };

/** What's needed from the books' side, inside the transaction. */
export async function workingContext(tx: OrgTx): Promise<Context> {
  await requireMarketing(tx);
  const cards = await tx.query<{ id: string; post: string }>("select id::text, instagram_id as post from marketing_posts where instagram_id is not null");
  return { organisationId: tx.organisationId, on: await analyticsOn(tx), cards: new Map(cards.rows.map(({ id, post }) => [post, id])) };
}

const shift = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const number = (value: unknown) => (value === null || value === undefined ? null : Number(value));

async function instagram({ organisationId, cards }: Context, tables: Tables, from: string): Promise<Omit<WorkPost, "daysAgo">[]> {
  const columns = new Set((tables.get("meta_instagram_posts") ?? []).map((column) => column.name));
  // Meta's own day can be the one before ours.
  const posts = await readInstagramPosts(organisationId, tables, shift(from, -1));
  const more = new Map<string, { follows: number | null; visits: number | null }>();
  if (posts.length && columns.has("follows") && columns.has("profile_visits"))
    for (const row of await queryAnalytics(organisationId, `select post_id, follows::varchar as follows, profile_visits::varchar as visits from meta_instagram_posts where post_id is not null and "date" >= date '${shift(from, -1)}'`))
      more.set(String(row.post_id), { follows: number(row.follows), visits: number(row.visits) });
  return posts.flatMap((post) =>
    post.views === null ? [] : [{
      id: `instagram:${post.id}`, kind: post.type === "reel" || post.type === "carousel" || post.type === "photo" ? post.type : ("instagram" as const), date: post.postedOn, words: post.caption.slice(0, 300), length: [...post.caption].length, link: post.link,
      views: post.views, likes: post.likes, comments: post.comments, saves: post.saves, shares: post.shares, follows: more.get(post.id)?.follows ?? null, profileVisits: more.get(post.id)?.visits ?? null, boosted: post.boosted, cardId: cards.get(post.id) ?? null,
    }],
  );
}

const OTHERS = {
  facebook: { table: "meta_facebook_posts", id: "post_id", words: "message", at: "posted_at", likes: "reactions", shares: "shares", only: "" },
  youtube: { table: "youtube_videos", id: "video_id", words: "title", at: "published_at", likes: "likes", shares: "null", only: "and visibility = 'Public'" },
} as const;

async function elsewhere(organisationId: string, tables: Tables, from: string): Promise<Omit<WorkPost, "daysAgo">[]> {
  const posts: Omit<WorkPost, "daysAgo">[] = [];
  for (const [kind, spec] of Object.entries(OTHERS) as Array<[keyof typeof OTHERS, (typeof OTHERS)[keyof typeof OTHERS]]>) {
    if (!tables.has(spec.table)) continue;
    const rows = await queryAnalytics(
      organisationId,
      `select ${spec.id} as id, "date"::varchar as date, ${spec.at}::varchar as at, ${spec.words} as words, link, views::varchar as views, ${spec.likes}::varchar as likes, comments::varchar as comments, ${spec.shares}::varchar as shares
         from ${spec.table} where "date" >= date '${shift(from, -1)}' and views is not null ${spec.only} order by "date" desc limit 1000`,
    );
    for (const row of rows) {
      const words = String(row.words ?? "");
      posts.push({
        id: `${kind}:${String(row.id)}`, kind, date: row.at ? isoDateAt(new Date(`${String(row.at).slice(0, 19).replace(" ", "T")}Z`)) : String(row.date), words: words.slice(0, 300), length: kind === "facebook" ? [...words].length : null, link: safeLink(row.link),
        views: Number(row.views), likes: number(row.likes), comments: number(row.comments), saves: null, shares: number(row.shares), follows: null, profileVisits: null, cardId: null,
      });
    }
  }
  return posts;
}

/** The 7 days ending yesterday, and the 7 before. */
async function adsWeek(organisationId: string, tables: Tables, today: string): Promise<AdsSummary[]> {
  const [start, earlier, end] = [shift(today, -7), shift(today, -14), shift(today, -1)];
  const rows: AdWeekRow[] = [];
  let beforeLoaded = true;
  for (const spec of Object.values(AD_TABLES)) {
    if (!tables.has(spec.table)) continue;
    const found = await queryAnalytics(
      organisationId,
      `select "date" >= date '${start}' as now, coalesce(currency, '') as currency, sum(${spec.spend})::decimal(38, 2)::varchar as spend, sum(${spec.clicks})::varchar as clicks, sum(${spec.results})::decimal(38, 2)::varchar as results, ${spec.resultType} as result_type
         from ${spec.table} where "date" between date '${earlier}' and date '${end}' group by all`,
    );
    if (!found.length) continue;
    const first = (await queryAnalytics(organisationId, `select min("date")::varchar as first from ${spec.table}`))[0]?.first;
    // Only compared when the whole week before is there.
    if (String(first) > earlier) beforeLoaded = false;
    rows.push(...found.map((row) => ({ week: row.now ? ("this" as const) : ("before" as const), currency: String(row.currency), spend: String(row.spend ?? "0"), clicks: Number(row.clicks ?? 0), results: row.results === null ? null : String(row.results), resultType: row.result_type === null ? null : String(row.result_type) })));
  }
  return adsSummary(rows, beforeLoaded);
}

/** Outside any transaction. */
export async function readWorking(context: Context, today = todayIsoDate()): Promise<Working> {
  if (!context.on) return { analyticsOn: false, posts: [], ads: [] };
  const tables = await listTables(context.organisationId);
  const from = shift(today, -USUAL_DAYS);
  const posts = [...(await instagram(context, tables, from)), ...(await elsewhere(context.organisationId, tables, from))]
    .map((post) => ({ ...post, daysAgo: Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${post.date}T00:00:00Z`)) / 86_400_000) }))
    .filter((post) => post.daysAgo >= 0 && post.daysAgo <= USUAL_DAYS);
  return { analyticsOn: true, posts: rankPosts(posts), ads: await adsWeek(context.organisationId, tables, today) };
}
