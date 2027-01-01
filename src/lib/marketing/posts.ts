import { writeAuditEvent } from "@/lib/audit";
import { getCampaign } from "@/lib/crm/campaigns";
import { parseOptionalIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { captionLimit, MADE_AS, type MadeAs, type Permission, POST_JOBS, POST_STATUSES, POST_TYPES, type PostJob, type PostStatus, type PostType } from "@/lib/marketing/content-rules";
import { checkMadeFrom } from "@/lib/marketing/made-from";
import { requireMarketing } from "@/lib/organisations/marketing-switch";
import { optionalBoolean, optionalId, optionalString, requireId, requireOneOf, requireString } from "@/lib/validation";

/** Everyday content (MKT19, MKT20): reels, carousels, photos, stories and emails being planned. The person puts them up. */

export type Post = {
  id: string;
  type: PostType;
  status: PostStatus;
  title: string;
  hook: string;
  caption: string;
  slides: string;
  shots: string;
  note: string;
  campaignId: string | null;
  campaignName: string | null;
  ideaId: string | null;
  /** What the customer whose words it started from says about sharing now; null when it isn't from a customer's words. */
  ideaPermission: Permission | null;
  plannedOn: string | null;
  /** What it's for; null until someone says. */
  job: PostJob | null;
  /** It shows a customer's words, photo or piece. */
  socialProof: boolean;
  /** A trial reel. */
  trial: boolean;
  /** The post it was made from, and how. */
  madeFromId: string | null;
  madeAs: MadeAs | null;
  /** A picture in BooBooHome's Work folder. */
  coverId: string | null;
  coverName: string | null;
  videoId: string | null;
  videoName: string | null;
  /** What an AI first wrote as the caption. */
  firstDraft: string | null;
  /** An AI wrote it, and nobody has marked it ready yet. */
  toCheck: boolean;
  instagramId: string | null;
  postedOn: string | null;
  version: number;
};

const SELECT = `select p.id::text, p.type, p.status, p.title, p.hook, p.caption, p.slides, p.shots, p.note, p.campaign_id::text as "campaignId", c.name as "campaignName", p.idea_id::text as "ideaId", case when i.kind = 'words' then i.permission end as "ideaPermission",
    p.planned_on::text as "plannedOn", p.job, p.social_proof as "socialProof", p.trial, p.made_from_id::text as "madeFromId", p.made_as as "madeAs", p.cover_id as "coverId", p.cover_name as "coverName", p.video_id as "videoId", p.video_name as "videoName", p.first_draft as "firstDraft", p.made_by_ai and p.status in ('idea', 'drafted') as "toCheck",
    p.instagram_id as "instagramId", p.posted_on::text as "postedOn", p.version
  from marketing_posts p left join crm_campaigns c on c.id = p.campaign_id left join marketing_ideas i on i.id = p.idea_id`;

export async function listPosts(tx: OrgTx, filter: { from?: unknown; to?: unknown; status?: unknown; type?: unknown; campaignId?: unknown } = {}): Promise<Post[]> {
  await requireMarketing(tx);
  return (
    await tx.query<Post>(
      // Past the limit, the oldest are left out.
      `select * from (${SELECT} where ($1::date is null or p.planned_on >= $1) and ($2::date is null or p.planned_on <= $2) and ($3::text is null or p.status = $3) and ($4::text is null or p.type = $4) and ($5::bigint is null or p.campaign_id = $5)
       order by p.planned_on desc nulls first, p.id desc limit 5000) newest order by "plannedOn" nulls last, id::bigint desc`,
      [
        parseOptionalIsoDate(filter.from, "from"),
        parseOptionalIsoDate(filter.to, "to"),
        filter.status == null ? null : requireOneOf(filter.status, "status", POST_STATUSES),
        filter.type == null ? null : requireOneOf(filter.type, "type", POST_TYPES),
        optionalId(filter.campaignId, "campaignId"),
      ],
    )
  ).rows;
}

export async function getPost(tx: OrgTx, idInput: unknown): Promise<Post> {
  await requireMarketing(tx);
  const post = (await tx.query<Post>(`${SELECT} where p.id = $1`, [requireId(idInput, "postId")])).rows[0];
  if (!post) throw new NotFoundError("That post wasn't found.");
  return post;
}

const CHANGED = "Someone changed this since you opened it. Open it again to see their changes.";
/** What an AI may set. Ready, scheduled and posted are for a person. */
const AI_STATUSES: readonly PostStatus[] = ["idea", "drafted"];

/** Makes a post (no id) or changes one: only what's sent changes. `ai`: an AI is doing it. `key`: for a new one, what it's known by, so it's only made once. */
export async function savePost(tx: OrgTx, idInput: unknown, input: Record<string, unknown>, ai: { key: string } | null = null, key: string | null = null): Promise<Post> {
  await requireMarketing(tx);
  if (ai && idInput === null) {
    const again = await tx.query<{ id: string }>("select id::text from marketing_posts where operation_key = $1", [ai.key]);
    if (again.rows[0]) return getPost(tx, again.rows[0].id);
  }
  const now = idInput === null ? null : await getPost(tx, idInput);
  if (now && input.version !== undefined && input.version !== now.version) throw new ConflictError(CHANGED);
  if (ai && now?.status === "posted") throw new ValidationError("That one has already been posted, so it's left as it went up.");
  const pick = <T>(value: unknown, current: T, read: (raw: unknown) => T): T => (value === undefined ? current : read(value));
  const words = (label: string, maxLength: number) => (raw: unknown) => optionalString(raw, label, { maxLength }) ?? "";
  const type = now && input.type === undefined ? now.type : requireOneOf(input.type ?? "reel", "type", POST_TYPES);
  const next = {
    type,
    status: pick(input.status, now?.status ?? "idea", (raw) => requireOneOf(raw, "status", POST_STATUSES)),
    title: now && input.title === undefined ? now.title : requireString(input.title, "The title", { maxLength: 100 }),
    hook: pick(input.hook, now?.hook ?? "", words("The hook", 1000)),
    caption: pick(input.caption, now?.caption ?? "", words("The caption", captionLimit(type))),
    slides: pick(input.slides, now?.slides ?? "", words("The slides", 5000)),
    shots: pick(input.shots, now?.shots ?? "", words("The list to film", 2000)),
    note: pick(input.note, now?.note ?? "", words("The note", 2000)),
    campaignId: pick(input.campaignId, now?.campaignId ?? null, (raw) => optionalId(raw, "campaignId")),
    ideaId: pick(input.ideaId, now?.ideaId ?? null, (raw) => optionalId(raw, "ideaId")),
    job: pick(input.job, now?.job ?? null, (raw) => (raw === null || raw === "" ? null : requireOneOf(raw, "job", POST_JOBS))),
    socialProof: pick(input.socialProof, now?.socialProof ?? false, (raw) => optionalBoolean(raw, "socialProof") ?? false),
    // Only a reel can be a trial: changing what it is takes that off.
    trial: pick(input.trial, now?.trial ?? false, (raw) => optionalBoolean(raw, "trial") ?? false),
    madeFromId: pick(input.madeFromId, now?.madeFromId ?? null, (raw) => optionalId(raw, "madeFromId")),
    madeAs: pick(input.madeAs, now?.madeAs ?? null, (raw) => (raw === null || raw === "" ? null : requireOneOf(raw, "madeAs", MADE_AS))),
    plannedOn: pick(input.plannedOn, now?.plannedOn ?? null, (raw) => parseOptionalIsoDate(raw, "date")),
  };
  if (type !== "reel") {
    if (input.trial === true) throw new ValidationError("Only a reel can be a trial.");
    next.trial = false;
  }
  const linked = next.madeFromId !== (now?.madeFromId ?? null) || next.madeAs !== (now?.madeAs ?? null);
  if (linked) {
    if (now?.madeFromId) throw new ValidationError("What a post was made from can't be changed.");
    if (!next.madeFromId || !next.madeAs) throw new ValidationError("Say both which post it was made from (madeFromId) and how (madeAs).");
    const from = await getPost(tx, next.madeFromId);
    await checkMadeFrom(tx, { id: now?.id ?? null, from, type, madeAs: next.madeAs, hook: next.hook, plannedOn: next.plannedOn });
    // A customer's words stay theirs: their no follows every copy.
    if (from.ideaPermission && next.ideaId && next.ideaId !== from.ideaId) throw new ValidationError("It's made from a customer's words, so it stays with them.");
    next.ideaId ??= from.ideaId;
    if (next.madeAs === "trial") next.trial = true;
  }
  if (ai && now?.ideaPermission && next.ideaId !== now.ideaId) throw new ValidationError("It started from a customer's words. Only a person can say those are taken out.");
  if (next.caption.length > captionLimit(type)) throw new ValidationError(`Instagram takes at most ${captionLimit(type)} characters. Shorten the caption first.`);
  const reads = ["type", "hook", "caption", "slides"] as const;
  const rewritten = ai !== null && (!now || reads.some((field) => next[field] !== now[field]));
  if (ai && input.status !== undefined && next.status !== now?.status && !AI_STATUSES.includes(next.status)) throw new ValidationError("A person marks it ready, scheduled or posted. Use drafted.");
  if (rewritten && !AI_STATUSES.includes(next.status)) next.status = "drafted";
  if (now?.instagramId && next.status !== "posted") throw new ValidationError("This is matched to a post on Instagram. Undo the match first.");
  if (next.campaignId && next.campaignId !== now?.campaignId) await getCampaign(tx, next.campaignId);
  if (next.ideaId && next.ideaId !== now?.ideaId) {
    const idea = (await tx.query<{ permission: string }>("select permission from marketing_ideas where id = $1", [next.ideaId])).rows[0];
    if (!idea) throw new NotFoundError("That idea wasn't found.");
    if (idea.permission === "no") throw new ValidationError("That customer said no to sharing their words, so they can't be used in a post.");
  }
  // A no can come after the post was started, so it's looked at again each time it moves on.
  if (now?.ideaPermission === "no" && next.ideaId === now.ideaId && next.status !== now.status && !AI_STATUSES.includes(next.status))
    throw new ValidationError("The customer this started from has said no to sharing their words. Take them out, then choose Words taken out.");
  // Only the first thing an AI writes, and only over nothing: later tries and the person's own words aren't its first draft.
  const firstDraft = now?.firstDraft ?? (ai && next.caption && !now?.caption ? next.caption : null);
  const values = [next.type, next.status, next.title, next.hook, next.caption, next.slides, next.shots, next.note, next.campaignId, next.ideaId, next.plannedOn, firstDraft, next.job, next.socialProof, next.trial];
  const saved = now
    ? await tx.query<{ id: string }>(
        `update marketing_posts set type = $1, status = $2, title = $3, hook = $4, caption = $5, slides = $6, shots = $7, note = $8, campaign_id = $9, idea_id = $10, planned_on = $11, first_draft = $12, job = $13, social_proof = $14, trial = $15, made_from_id = $19, made_as = $20,
                made_by_ai = made_by_ai or $18, version = version + 1, updated_at = now() where id = $16 and version = $17 returning id::text`,
        [...values, now.id, now.version, rewritten, next.madeFromId, next.madeAs],
      )
    : await tx.query<{ id: string }>(
        `insert into marketing_posts (type, status, title, hook, caption, slides, shots, note, campaign_id, idea_id, planned_on, first_draft, job, social_proof, trial, created_by_email, made_by_ai, operation_key, made_from_id, made_as)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20) returning id::text`,
        [...values, tx.actor.email, ai !== null, ai?.key ?? key, next.madeFromId, next.madeAs],
      );
  if (!saved.rows[0]) throw new ConflictError(CHANGED);
  await writeAuditEvent(tx, { eventType: now ? "marketing.post_changed" : "marketing.post_made", entityType: "marketing_post", entityId: saved.rows[0].id, details: next });
  return getPost(tx, saved.rows[0].id);
}

/** Its picture from BooBooHome's Work folder, or none: a photo post's, a carousel's first, or a reel's cover. */
export async function setPostCover(tx: OrgTx, idInput: unknown, version: unknown, photo: { id: string; name: string } | null): Promise<Post> {
  const post = await getPost(tx, idInput);
  const saved = await tx.query("update marketing_posts set cover_id = $3, cover_name = $4, version = version + 1, updated_at = now() where id = $1 and version::text = $2", [post.id, String(version), photo?.id ?? null, photo?.name ?? null]);
  if (!saved.rowCount) throw new ConflictError(CHANGED);
  await writeAuditEvent(tx, { eventType: photo ? "marketing.post_cover_added" : "marketing.post_cover_removed", entityType: "marketing_post", entityId: post.id, details: { fileName: photo?.name ?? post.coverName } });
  return getPost(tx, post.id);
}

/** Which clip in BooBooHome's Work folder it uses, or none, as for an ad (MKT18). */
export async function setPostVideo(tx: OrgTx, idInput: unknown, version: unknown, video: { id: string; name: string } | null, byAi = false): Promise<Post> {
  const post = await getPost(tx, idInput);
  if (byAi && post.status === "posted") throw new ValidationError("That one has already been posted, so it's left as it went up.");
  const saved = await tx.query(
    // From an AI, it goes back to the person to check.
    `update marketing_posts set video_id = $3, video_name = $4, status = case when $5 and status in ('ready', 'scheduled') then 'drafted' else status end, made_by_ai = made_by_ai or $5,
            version = version + 1, updated_at = now() where id = $1 and version::text = $2`,
    [post.id, String(version), video?.id ?? null, video?.name ?? null, byAi],
  );
  if (!saved.rowCount) throw new ConflictError(CHANGED);
  await writeAuditEvent(tx, { eventType: video ? "marketing.post_video_added" : "marketing.post_video_removed", entityType: "marketing_post", entityId: post.id, details: { fileName: video?.name ?? post.videoName } });
  return getPost(tx, post.id);
}

export async function removePost(tx: OrgTx, idInput: unknown): Promise<void> {
  const post = await getPost(tx, idInput);
  await tx.query("delete from marketing_posts where id = $1", [post.id]);
  await writeAuditEvent(tx, { eventType: "marketing.post_removed", entityType: "marketing_post", entityId: post.id, details: { title: post.title, hook: post.hook, caption: post.caption } });
}
