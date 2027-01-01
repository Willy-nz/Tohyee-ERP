import { writeAuditEvent } from "@/lib/audit";
import { isoDateAt, todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { postFromIdea } from "@/lib/marketing/idea-rules";
import { getIdea, type Idea, unusedWords } from "@/lib/marketing/ideas";
import { isFinishedPhoto, pieceFor } from "@/lib/marketing/piece-match";
import { type Post, savePost } from "@/lib/marketing/posts";
import { bestQuote, scoreReview } from "@/lib/marketing/review-rules";
import { type ScoredIdea, shopNameOf } from "@/lib/marketing/reviews";
import { requireMarketing } from "@/lib/organisations/marketing-switch";
import { optionalId } from "@/lib/validation";
import { getJobSettings, listJobs } from "@/lib/workshop/jobs";

/**
 * Reviews and finished pieces nobody has posted yet (MKT44). Workshop doesn't
 * record whether a customer's photos can be shared, so a piece always says to
 * ask first.
 */

export type FinishedPiece = { jobId: string; description: string; orderName: string | null; customer: string | null; sentOn: string; /** Its finished photos, newest first. */ photoIds: string[] };
export type ReadyReview = ScoredIdea & { piece: FinishedPiece | null };
export type ReadyToShare = {
  /** Said in the last 7 days, the best first. */
  thisWeek: ReadyReview[];
  /** Older strong ones no post has been made from. */
  strong: ReadyReview[];
  /** Sent pieces with photos that haven't been in a post, newest first. */
  pieces: FinishedPiece[];
};

const SHOWN = { thisWeek: 20, strong: 12, pieces: 12 };
const shift = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

type Finished = FinishedPiece & { contactId: string | null };

/** Every piece that's been sent to its customer on a day that's known, with its finished photos. */
async function finishedPieces(tx: OrgTx): Promise<Finished[]> {
  if (!(await getJobSettings(tx)).enabled) return [];
  const jobs = (await listJobs(tx, { state: "done" })).flatMap((job) => {
    const on = (stage: string) => job.stages.find((entry) => entry.stage === stage && !entry.dateUnknown)?.on ?? null;
    const sentOn = on("sent_to_client");
    return job.kind === "piece" && job.photos && sentOn ? [{ job, sentOn, finishedOn: [on("polished"), on("plating_received")].reduce((last, day) => (day && (!last || day > last) ? day : last), null) ?? sentOn }] : [];
  });
  const photos = await tx.query<{ id: string; job: string; fileName: string; at: Date }>(
    `select id::text, record_id::text as job, file_name as "fileName", created_at as at from record_attachments
      where record_type = 'workshop_job' and record_id = any($1::bigint[]) and removed_at is null and content_type in ('image/jpeg', 'image/png') order by record_attachments.id desc`,
    [jobs.map(({ job }) => job.id)],
  );
  const byJob = new Map<string, Array<{ id: string; fileName: string; addedOn: string }>>();
  for (const { id, job, fileName, at } of photos.rows) byJob.set(job, [...(byJob.get(job) ?? []), { id, fileName, addedOn: isoDateAt(new Date(at)) }]);
  return jobs
    .map(({ job, sentOn, finishedOn }) => ({
      jobId: job.id, description: job.description, orderName: job.orderName, customer: job.contactName, contactId: job.contactId, sentOn,
      photoIds: (byJob.get(job.id) ?? []).filter((photo) => isFinishedPhoto(photo, finishedOn)).map((photo) => photo.id),
    }))
    .sort((a, b) => b.sentOn.localeCompare(a.sentOn) || Number(b.jobId) - Number(a.jobId));
}

/** Pieces a post was made from here, or whose photo or clip in the library is on a post. */
async function usedPieces(tx: OrgTx): Promise<Set<string>> {
  const used = await tx.query<{ id: string }>(
    `select e.entity_id as id from audit_events e join marketing_posts p on p.id::text = e.details->>'postId' where e.entity_type = 'workshop_job' and e.event_type = 'marketing.piece_used'
     union select l.workshop_job_id::text from marketing_library l join marketing_posts p on l.work_photo_id in (p.cover_id, p.video_id) where l.workshop_job_id is not null`,
  );
  return new Set(used.rows.map((row) => row.id));
}

const shown = ({ jobId, description, orderName, customer, sentOn, photoIds }: Finished): FinishedPiece => ({ jobId, description, orderName, customer, sentOn, photoIds: photoIds.slice(0, 6) });

export async function getReadyToShare(tx: OrgTx, today = todayIsoDate()): Promise<ReadyToShare> {
  await requireMarketing(tx);
  const shop = await shopNameOf(tx);
  const pieces = (await finishedPieces(tx)).filter((piece) => piece.photoIds.length);
  const withPiece = (idea: Idea): ReadyReview => {
    const match = pieceFor(idea, pieces.map(({ jobId, contactId, customer, description, sentOn }) => ({ jobId, contactId, contactName: customer, description, sentOn })));
    const piece = match ? pieces.find(({ jobId }) => jobId === match.jobId) : undefined;
    return { ...idea, strength: scoreReview(idea, today, shop), piece: piece ? shown(piece) : null };
  };
  const reviews = (await unusedWords(tx)).map((idea) => ({ ...idea, strength: scoreReview(idea, today, shop) }));
  reviews.sort((a, b) => b.strength.score - a.strength.score || (b.saidOn ?? "").localeCompare(a.saidOn ?? ""));
  const isNew = (idea: Idea) => idea.saidOn !== null && idea.saidOn > shift(today, -7);
  const used = await usedPieces(tx);
  return {
    thisWeek: reviews.filter(isNew).slice(0, SHOWN.thisWeek).map(withPiece),
    strong: reviews.filter((idea) => idea.strength.strong && !isNew(idea)).slice(0, SHOWN.strong).map(withPiece),
    pieces: pieces.filter((piece) => !used.has(piece.jobId)).slice(0, SHOWN.pieces).map(shown),
  };
}

const short = (text: string, most: number) => (text.length <= most ? text : `${text.slice(0, most - 1).replace(/[\uD800-\uDBFF]$/, "").trimEnd()}…`);

/** "Use this": a post from a review, a finished piece, or both. It shows a customer's words or piece, and asks people to buy. */
export async function makeSharePost(tx: OrgTx, input: { ideaId?: unknown; jobId?: unknown }): Promise<Post> {
  await requireMarketing(tx);
  const [ideaId, jobId] = [optionalId(input.ideaId, "ideaId"), optionalId(input.jobId, "jobId")];
  if (!ideaId && !jobId) throw new ValidationError("Choose a review or a piece.");
  const idea = ideaId ? await getIdea(tx, ideaId) : null;
  if (idea && idea.kind !== "words") throw new ValidationError("That isn't a customer's words.");
  const piece = jobId ? (await finishedPieces(tx)).find((each) => each.jobId === jobId && each.photoIds.length) : null;
  if (jobId && !piece) throw new NotFoundError("That piece wasn't found, or has no finished photos.");
  const start = idea ? postFromIdea("words", idea) : { title: short(piece!.description, 100), note: "" };
  // Exactly their words, as the opening line.
  const quote = idea ? bestQuote(idea.body, await shopNameOf(tx)) : "";
  const about = piece ? `Photos: Workshop, ${piece.orderName ? `order ${piece.orderName}` : piece.description}. Ask before sharing them.` : "";
  const note = [start.note, about].filter(Boolean).join("\n\n");
  const post = await savePost(tx, null, { ...start, ...(quote ? { hook: `“${quote}”` } : {}), type: "photo", note: note.length <= 2000 ? note : ["Their words are in Ideas, as they're too long for a note.", start.note?.split("\n\n").at(-1), about].join("\n\n"), ideaId, socialProof: true, job: "conversion" });
  if (piece) await writeAuditEvent(tx, { eventType: "marketing.piece_used", entityType: "workshop_job", entityId: piece.jobId, details: { postId: post.id } });
  return post;
}
