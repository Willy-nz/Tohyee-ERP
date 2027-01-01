import { writeAuditEvent } from "@/lib/audit";
import { todayIsoDate } from "@/lib/dates";
import { type Actor, type OrgTx, withOrganisationTransaction } from "@/lib/db/org-transaction";
import { ConflictError, HttpError, ValidationError } from "@/lib/errors";
import { cleanIdea } from "@/lib/marketing/idea-rules";
import { getIdea, holdStill, type Idea, insertIdeas } from "@/lib/marketing/ideas";
import { readReviews, type ShopReview } from "@/lib/marketing/review-read";
import { findSameReview, type KnownReview, type ReviewScore, scoreReview, wordsKey } from "@/lib/marketing/review-rules";
import { marketingEnabled, requireMarketing } from "@/lib/organisations/marketing-switch";
import { listOrganisationsForJobs } from "@/lib/organisations/admin";
import type { OrganisationRecord } from "@/lib/organisations/registry";
import { PlatformError } from "@/lib/sales-platforms/connector";
import { readStoreReviews, REVIEW_STORES_SQL } from "@/lib/sales-platforms/store-reviews";
import { secretsAvailable } from "@/lib/secrets";

/**
 * New reviews from the connected Shopify store, added to customers' own words
 * (MKT42). The store is read with no transaction open. A review is never
 * permission to use it: each comes in as not asked yet.
 */

/** Tohyee itself, in the history. */
export const REVIEWS_ACTOR: Actor = { userId: null, email: "marketing-reviews@tohyee" };
export const REVIEW_SOURCE = "Website review";
const ENTITY = { entityType: "marketing_reviews", entityId: "shop" } as const;

export type ScoredIdea = Idea & { strength: ReviewScore };
export type ReviewsAnswer = {
  /** The new ones, the strongest first. */
  added: ScoredIdea[];
  /** Here already, brought in by hand: their day, stars and product were filled in. */
  filled: number;
  /** Longer than a customer's words can be here, so left out rather than cut. */
  tooLong: Array<{ saidBy: string; product: string }>;
  checkedAt: string;
};
export type ReviewsStatus = { connected: boolean; lastLookedAt: string | null; /** Why the last look didn't work. */ lastProblem: string | null };

export const shopNameOf = async (tx: OrgTx) => (await tx.query<{ name: string }>("select display_name as name from organisation_settings where id = true")).rows[0]?.name ?? "";

export async function reviewsStatus(tx: OrgTx): Promise<ReviewsStatus> {
  await requireMarketing(tx);
  const last = (await tx.query<{ type: string; at: Date; message: string | null }>("select event_type as type, created_at as at, details->>'message' as message from audit_events where entity_type = $1 and entity_id = $2 order by id desc limit 1", [ENTITY.entityType, ENTITY.entityId])).rows[0];
  return { connected: (await tx.query(REVIEW_STORES_SQL)).rows.length > 0, lastLookedAt: last ? new Date(last.at).toISOString() : null, lastProblem: last?.type === "marketing.reviews_check_failed" ? last.message : null };
}

/** At most this many characters, never half an emoji. */
const fit = (words: string, most: number) => words.slice(0, most).replace(/[\uD800-\uDBFF]$/, "").trim();

/** Adds the ones that aren't here, and fills in the ones brought in by hand. Never changes a customer's words. */
export async function addReviews(tx: OrgTx, reviews: ShopReview[]): Promise<Omit<ReviewsAnswer, "checkedAt">> {
  await requireMarketing(tx);
  await holdStill(tx);
  const here = await tx.query<{ id: string; body: string; who: string; reviewId: string | null; no: boolean }>(`select id::text, body, said_by as who, review_id as "reviewId", permission = 'no' as no from marketing_ideas where kind = 'words' order by marketing_ideas.id`);
  // One someone took out stays out: by its number, or by its words when it had none yet.
  const gone = await tx.query<{ id: string | null; body: string; who: string }>("select details->>'reviewId' as id, coalesce(details->>'body', '') as body, coalesce(details->>'saidBy', '') as who from audit_events where entity_type = 'marketing_idea' and event_type = 'marketing.idea_removed' and details->>'kind' = 'words'");
  const ids = new Set([...here.rows.flatMap(({ reviewId }) => reviewId ?? []), ...gone.rows.flatMap(({ id }) => id ?? [])]);
  const known: Array<KnownReview & { id: string | null }> = here.rows.map(({ id, body, who, reviewId, no }) => ({ id, key: wordsKey(body), who, reviewId, no }));
  const removed: KnownReview[] = gone.rows.filter(({ id }) => !id).map(({ body, who }) => ({ key: wordsKey(body), who, reviewId: null }));
  const fresh: Parameters<typeof insertIdeas>[2] = [];
  const tooLong: ReviewsAnswer["tooLong"] = [];
  let filled = 0;
  for (const review of reviews) {
    const reviewId = fit(review.reviewId, 100);
    if (ids.has(reviewId)) continue;
    ids.add(reviewId);
    const body = review.body || review.title;
    const title = review.body ? review.title : "";
    const product = fit(review.product, 200);
    const who = review.saidBy;
    const keys = [wordsKey(body), ...(title ? [wordsKey(`${title} ${body}`)] : [])];
    const at = findSameReview(known, keys, who);
    if (at >= 0) {
      const match = known[at];
      if (match.reviewId || !match.id) continue;
      match.reviewId = reviewId;
      filled += 1;
      await tx.query("update marketing_ideas set review_id = $2, said_on = coalesce(said_on, $3::date), stars = coalesce(stars, $4), product = case when product = '' then $5 else product end, version = version + 1, updated_at = now() where id = $1", [match.id, reviewId, review.saidOn, review.stars, product]);
      await writeAuditEvent(tx, { eventType: "marketing.review_filled_in", entityType: "marketing_idea", entityId: match.id, details: { reviewId, saidOn: review.saidOn, stars: review.stars, product } });
      continue;
    }
    if (findSameReview(removed, keys, who) >= 0) continue;
    try {
      const idea = cleanIdea("words", { body, saidBy: fit(review.saidBy, 200), source: REVIEW_SOURCE, tags: product ? [fit(product, 100)] : [], note: title ? `Their title: ${fit(title, 1000)}` : "" });
      fresh.push({ ...idea, reviewId, saidOn: review.saidOn, stars: review.stars, product });
      known.push({ id: null, key: wordsKey(body), who, reviewId });
    } catch (error) {
      if (!(error instanceof ValidationError)) throw error;
      tooLong.push({ saidBy: fit(review.saidBy, 200), product });
    }
  }
  // The newest on top of the list.
  fresh.sort((a, b) => (b.saidOn ?? "").localeCompare(a.saidOn ?? ""));
  const made = fresh.length ? await insertIdeas(tx, "words", fresh) : [];
  const [today, shop] = [todayIsoDate(), await shopNameOf(tx)];
  const added: ScoredIdea[] = [];
  for (const id of made) {
    const idea = await getIdea(tx, id);
    added.push({ ...idea, strength: scoreReview(idea, today, shop) });
  }
  added.sort((a, b) => Number(b.strength.strong) - Number(a.strength.strong) || b.strength.score - a.strength.score || (b.saidOn ?? "").localeCompare(a.saidOn ?? ""));
  await writeAuditEvent(tx, { ...ENTITY, eventType: "marketing.reviews_checked", details: { found: reviews.length, added: made, filled, tooLong: tooLong.length } });
  return { added, filled, tooLong };
}

/** No store, or none of its reviews can be found: looking again tomorrow won't help much. */
const NOTHING_TO_READ = "No Judge.me reviews were found in your Shopify store.";

function plainly(error: unknown): HttpError {
  if (error instanceof PlatformError) return new PlatformError(error.platformStatus, error.platformStatus ? `Shopify wouldn't give Tohyee the reviews. ${error.message}` : `Shopify couldn't be reached. Try again soon. ${error.message}`);
  return error instanceof HttpError ? error : new HttpError(500, "reviews_failed", "The reviews couldn't be read. Try again.");
}

/** Looks in the store and adds what's new: the button, the daily look and a person's AI all do this. */
export async function checkReviews(organisation: OrganisationRecord, actor: Actor): Promise<ReviewsAnswer> {
  await withOrganisationTransaction(organisation, actor, requireMarketing);
  try {
    const widgets = await readStoreReviews(organisation, actor);
    if (!widgets) throw new ConflictError("Connect your Shopify store first, in Sales platforms.");
    const reviews = widgets.flatMap(({ html, product }) => readReviews(html, product));
    if (!reviews.length) throw new ConflictError(NOTHING_TO_READ);
    const answer = await withOrganisationTransaction(organisation, actor, (tx) => addReviews(tx, reviews));
    return { ...answer, checkedAt: new Date().toISOString() };
  } catch (error) {
    if (!(error instanceof HttpError)) console.warn(`[tohyee] Reading reviews for ${organisation.id}:`, error instanceof Error ? error.message : error);
    const said = plainly(error);
    await withOrganisationTransaction(organisation, actor, (tx) => writeAuditEvent(tx, { ...ENTITY, eventType: "marketing.reviews_check_failed", details: { message: said.message.slice(0, 500) } })).catch(() => undefined);
    throw said;
  }
}

/** Due a day after the last look, or a week after finding no reviews at all. */
async function dueNow(tx: OrgTx): Promise<boolean> {
  if (!(await marketingEnabled(tx)) || !(await tx.query(REVIEW_STORES_SQL)).rows.length) return false;
  const last = await tx.query<{ due: boolean }>(
    `select created_at < now() - case when details->>'message' = $3 then interval '7 days' else interval '1 day' end as due from audit_events where entity_type = $1 and entity_id = $2 order by id desc limit 1`,
    [ENTITY.entityType, ENTITY.entityId, NOTHING_TO_READ],
  );
  return last.rows[0]?.due !== false;
}

let running = false;

/** Looks in every store that's due, one at a time. */
export async function checkDueReviews(): Promise<{ checked: number; failed: number }> {
  const done = { checked: 0, failed: 0 };
  if (running || !secretsAvailable()) return done;
  running = true;
  try {
    for (const organisation of await listOrganisationsForJobs()) {
      if (!organisation.isActive || organisation.provisioningStatus !== "ready" || organisation.migrationStatus !== "current") continue;
      try {
        if (!(await withOrganisationTransaction(organisation, REVIEWS_ACTOR, dueNow))) continue;
        await checkReviews(organisation, REVIEWS_ACTOR);
        done.checked += 1;
      } catch (error) {
        done.failed += 1;
        console.warn(`[tohyee] Looking for reviews failed for ${organisation.id}: ${error instanceof Error ? error.message : error}`);
      }
    }
    return done;
  } finally {
    running = false;
  }
}

let timer: NodeJS.Timeout | null = null;

export function startReviewsScheduler(): void {
  if (timer) return;
  const tick = () => {
    checkDueReviews().catch((error) => console.warn("[tohyee] Looking for reviews:", error));
  };
  timer = setInterval(tick, 60 * 60 * 1000);
  timer.unref?.();
  setTimeout(tick, 5 * 60 * 1000).unref?.();
}
