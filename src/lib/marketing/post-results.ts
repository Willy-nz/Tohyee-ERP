import { writeAuditEvent } from "@/lib/audit";
import { listTables } from "@/lib/analytics/engine";
import { isoDateAt, todayIsoDate } from "@/lib/dates";
import { type Actor, type OrgTx, withOrganisationTransaction } from "@/lib/db/org-transaction";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { POST_STATUSES, type PostStatus, type PostType } from "@/lib/marketing/content-rules";
import { analyticsOn } from "@/lib/marketing/figures";
import { type InstagramPost, postIdFor, readInstagramPosts, shortcode } from "@/lib/marketing/instagram-posts";
import { type Match, MATCHED_TYPES, type MatchCard, matchPosts } from "@/lib/marketing/post-match";
import { getPost, type Post, savePost } from "@/lib/marketing/posts";
import { usualViews } from "@/lib/marketing/verdicts";
import { marketingEnabled, requireMarketing } from "@/lib/organisations/marketing-switch";
import type { OrganisationRecord } from "@/lib/organisations/registry";
import { requireString } from "@/lib/validation";

/**
 * Knowing a card has gone up on Instagram, and how it did (MKT24, MKT27).
 * Instagram's posts are read from what Analytics loaded, before a
 * transaction opens; nothing here asks Meta.
 */

/** Tohyee itself, in the history. */
export const MATCH_ACTOR: Actor = { userId: null, email: "marketing-matcher@tohyee" };
/** How far back posts are looked at to match, and to say what's usual. */
const MATCH_DAYS = 180;
const USUAL_DAYS = 90;

export type PostFound = Omit<InstagramPost, "cut">;
export type PostResult =
  /** Stories and emails: a person marks them posted. */
  | { state: "by-hand" }
  | { state: "analytics-off" }
  | { state: "not-connected" }
  /** No post looks like it yet. */
  | { state: "waiting" }
  /** `sure`: Tohyee is about to link it by itself. */
  | { state: "suggested"; found: PostFound; sure: boolean }
  /** `found` is null when its figures are no longer loaded. `usual`: the middle views of posts of its kind that weren't boosted, over 90 days. */
  | { state: "matched"; found: PostFound | null; usual: number | null };

const daysAgo = (days: number) => new Date(Date.parse(`${todayIsoDate()}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

type Open = { cards: MatchCard[]; taken: string[] };

/** Cards with no Instagram post yet, and the posts other cards have. `lock`: they're about to be changed. */
async function openCards(tx: OrgTx, lock = false): Promise<Open> {
  if (lock) await tx.query("select pg_advisory_xact_lock(hashtext('marketing_post_match'))");
  const cards = await tx.query<MatchCard & { createdAt: Date }>(
    `select id::text, type, status, caption, coalesce(posted_on, planned_on)::text as "plannedOn", created_at as "createdAt", not_instagram_ids as "not"
       from marketing_posts where instagram_id is null and type = any($1) order by created_at desc limit 2000`,
    [MATCHED_TYPES],
  );
  const taken = await tx.query<{ id: string }>("select instagram_id as id from marketing_posts where instagram_id is not null");
  return { cards: cards.rows.map(({ createdAt, ...card }) => ({ ...card, madeOn: isoDay(createdAt) })), taken: taken.rows.map((row) => row.id) };
}

const isoDay = (at: Date) => isoDateAt(new Date(at));

function plan({ cards, taken }: Open, found: InstagramPost[]): Match[] {
  const used = new Set(taken);
  const from = daysAgo(MATCH_DAYS);
  return matchPosts(cards, found.flatMap((post) => (post.type && !used.has(post.id) && post.postedOn >= from ? [{ id: post.id, type: post.type, postedOn: post.postedOn, caption: post.caption, cut: post.cut }] : [])));
}

/** Links a card to its post. What it was before is kept in the history, for undoing. */
async function link(tx: OrgTx, card: { id: string; status: PostStatus; postedOn: string | null }, post: InstagramPost, by: "tohyee" | "person"): Promise<void> {
  const saved = await tx.query(
    `update marketing_posts set instagram_id = $2, status = 'posted', posted_on = $3, not_instagram_ids = array_remove(not_instagram_ids, $2), version = version + 1, updated_at = now()
      where id = $1 and instagram_id is null`,
    [card.id, post.id, post.postedOn],
  );
  if (!saved.rowCount) throw new ConflictError("This is matched to a post already. Open it again to see it.");
  await writeAuditEvent(tx, { eventType: "marketing.post_matched", entityType: "marketing_post", entityId: card.id, details: { instagramId: post.id, link: post.link, postedOn: post.postedOn, by, before: { status: card.status, postedOn: card.postedOn } } });
}

/** Links the sure ones, as Tohyee. Returns how many. */
export async function matchSurePosts(organisation: OrganisationRecord): Promise<number> {
  const posts = await readInstagramPosts(organisation.id, await listTables(organisation.id), daysAgo(MATCH_DAYS + 1));
  if (!posts.length) return 0;
  const byId = new Map(posts.map((post) => [post.id, post]));
  return withOrganisationTransaction(organisation, MATCH_ACTOR, async (tx) => {
    if (!(await marketingEnabled(tx)) || !(await analyticsOn(tx))) return 0;
    const sure = plan(await openCards(tx, true), posts).filter((match) => match.sure);
    for (const match of sure) await link(tx, await getPost(tx, match.cardId), byId.get(match.postId)!, "tohyee");
    return sure.length;
  });
}

/** After a Meta load. Never fails the load. */
export async function matchAfterLoad(organisation: OrganisationRecord): Promise<void> {
  try {
    await matchSurePosts(organisation);
  } catch (error) {
    console.warn("[tohyee] Matching Marketing's cards after loading Meta:", error instanceof Error ? error.message : error);
  }
}

export type ResultContext = { organisationId: string; on: boolean; post: Post; open: Open };

/** What a result needs from the books' side, inside the transaction. */
export async function resultContext(tx: OrgTx, postId: unknown): Promise<ResultContext> {
  return { organisationId: tx.organisationId, on: await analyticsOn(tx), post: await getPost(tx, postId), open: await openCards(tx) };
}

const usualOf = (posts: InstagramPost[], type: PostType | null) => {
  const from = daysAgo(USUAL_DAYS);
  return usualViews(posts.filter((post) => post.type === type && post.postedOn >= from && !post.boosted).flatMap((post) => post.views || []));
};
const shown = (post: InstagramPost): PostFound => {
  const { cut, ...rest } = post;
  void cut;
  return rest;
};

/** What looking for cards that have gone up needs from the books' side. */
export async function openContext(tx: OrgTx) {
  await requireMarketing(tx);
  return { organisationId: tx.organisationId, on: await analyticsOn(tx), open: await openCards(tx) };
}

/** Ready or scheduled cards that look like they've gone up, for a person to say. Outside any transaction. */
export async function readSuggested({ organisationId, on, open }: Awaited<ReturnType<typeof openContext>>): Promise<string[]> {
  const due = new Set(open.cards.filter((card) => card.status !== "idea" && card.status !== "drafted").map((card) => card.id));
  if (!on || !due.size) return [];
  return plan(open, await readInstagramPosts(organisationId, await listTables(organisationId), daysAgo(MATCH_DAYS + 1))).flatMap((match) => (due.has(match.cardId) ? [match.cardId] : []));
}

/** How a card did, or which post it might be. Outside any transaction. */
export async function readPostResult({ organisationId, on, post, open }: ResultContext): Promise<PostResult> {
  if (!MATCHED_TYPES.includes(post.type) && !post.instagramId) return { state: "by-hand" };
  if (!on) return { state: "analytics-off" };
  const tables = await listTables(organisationId);
  if (!tables.has("meta_instagram_posts")) return { state: "not-connected" };
  const posts = await readInstagramPosts(organisationId, tables, daysAgo(MATCH_DAYS + 1), post.instagramId ? [post.instagramId] : []);
  if (post.instagramId) {
    const found = posts.find((entry) => entry.id === post.instagramId) ?? null;
    return { state: "matched", found: found && shown(found), usual: found ? usualOf(posts, found.type) : null };
  }
  const match = plan(open, posts).find((entry) => entry.cardId === post.id);
  return match ? { state: "suggested", found: shown(posts.find((entry) => entry.id === match.postId)!), sure: match.sure } : { state: "waiting" };
}

/** The Instagram post a person is answering about, read before the transaction. */
export async function readOnePost(organisationId: string, idInput: unknown): Promise<InstagramPost> {
  const id = requireString(idInput, "The Instagram post", { maxLength: 100 });
  const found = (await readInstagramPosts(organisationId, await listTables(organisationId), todayIsoDate(), [id])).find((post) => post.id === id);
  if (!found) throw new NotFoundError("That Instagram post isn't loaded.");
  return found;
}

/** The Instagram post at an address a person pasted, read before the transaction. */
export async function readLinkedPost(organisationId: string, input: unknown): Promise<InstagramPost> {
  const code = shortcode(requireString(input, "The link", { maxLength: 500 }));
  if (!code) throw new ValidationError("Paste the post's link from Instagram, like https://www.instagram.com/p/…");
  const tables = await listTables(organisationId);
  if (!tables.has("meta_instagram_posts")) throw new ConflictError("Connect Instagram in Analytics first, so its figures can be found.");
  const id = await postIdFor(organisationId, code);
  if (!id) throw new NotFoundError("That post isn't loaded yet. New ones come in overnight, or with Refresh now in Analytics.");
  return readOnePost(organisationId, id);
}

/** A person says yes or no to a post. No is remembered, so it isn't asked again. */
export async function answerMatch(tx: OrgTx, postId: unknown, found: InstagramPost, yes: unknown, { version, byLink = false }: { version?: unknown; byLink?: boolean } = {}): Promise<Post> {
  if (typeof yes !== "boolean") throw new ValidationError("yes must be true or false.");
  await tx.query("select pg_advisory_xact_lock(hashtext('marketing_post_match'))");
  let card = await getPost(tx, postId);
  if (version !== undefined && version !== card.version) throw new ConflictError("Someone changed this since you opened it. Open it again to see their changes.");
  if (card.instagramId) {
    if (yes && card.instagramId === found.id) return card;
    throw new ConflictError("This is matched to a post already. Undo that first.");
  }
  if (!yes) {
    const saved = await tx.query("update marketing_posts set not_instagram_ids = array_append(not_instagram_ids, $2), version = version + 1, updated_at = now() where id = $1 and not ($2 = any(not_instagram_ids))", [card.id, found.id]);
    if (saved.rowCount) await writeAuditEvent(tx, { eventType: "marketing.post_not_matched", entityType: "marketing_post", entityId: card.id, details: { instagramId: found.id } });
    return getPost(tx, card.id);
  }
  if (found.type !== card.type && !byLink) throw new ValidationError("That's a different kind of post.");
  const other = await tx.query<{ title: string }>("select title from marketing_posts where instagram_id = $1", [found.id]);
  if (other.rows[0]) throw new ConflictError(`That post is already matched to ${other.rows[0].title}. Undo that first.`);
  // Planned as a reel and put up as a photo: the card becomes what went up.
  if (found.type && found.type !== card.type) card = await savePost(tx, card.id, { type: found.type, version: card.version });
  await link(tx, card, found, "person");
  return getPost(tx, card.id);
}

/** Takes the match off and puts the card back how it was. The post isn't matched to it again unless a person says so. */
export async function undoMatch(tx: OrgTx, postId: unknown): Promise<Post> {
  const card = await getPost(tx, postId);
  if (!card.instagramId) throw new ConflictError("This isn't matched to a post.");
  const event = await tx.query<{ details: { before?: { status?: string; postedOn?: string | null } } }>(
    "select details from audit_events where entity_type = 'marketing_post' and entity_id = $1 and event_type = 'marketing.post_matched' order by id desc limit 1",
    [card.id],
  );
  const before = event.rows[0]?.details.before;
  const status = POST_STATUSES.find((entry) => entry === before?.status) ?? "ready";
  await tx.query("update marketing_posts set instagram_id = null, status = $2, posted_on = $3, not_instagram_ids = array_append(not_instagram_ids, $4), version = version + 1, updated_at = now() where id = $1 and instagram_id = $4", [
    card.id, status, before?.postedOn ?? null, card.instagramId,
  ]);
  await writeAuditEvent(tx, { eventType: "marketing.post_match_undone", entityType: "marketing_post", entityId: card.id, details: { instagramId: card.instagramId, status } });
  return getPost(tx, card.id);
}

export type MatchedCard = { cardId: string; title: string; type: PostType; postedOn: string | null } & Partial<Omit<PostFound, "id" | "type" | "postedOn" | "caption">> & { usualViews: number | null };

/** Cards that have gone up since `from`, newest first, with how each did: for an AI (MKT27). */
export async function readMatchedCards(organisationId: string, cards: Post[], from: string): Promise<MatchedCard[]> {
  const mine = cards.filter((card) => card.instagramId && card.postedOn && card.postedOn >= from).sort((a, b) => b.postedOn!.localeCompare(a.postedOn!));
  if (!mine.length) return [];
  const posts = await readInstagramPosts(organisationId, await listTables(organisationId), daysAgo(USUAL_DAYS + 1), mine.map((card) => card.instagramId!));
  const byId = new Map(posts.map((post) => [post.id, post]));
  return mine.map((card) => {
    const found = byId.get(card.instagramId!);
    const { link: address, reach, views, likes, comments, saves, shares, boosted } = found ?? {};
    return { cardId: card.id, title: card.title, type: card.type, postedOn: card.postedOn, link: address, reach, views, likes, comments, saves, shares, boosted, usualViews: usualOf(posts, card.type) };
  });
}
