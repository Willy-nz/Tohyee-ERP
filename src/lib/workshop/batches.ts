import { writeAuditEvent } from "@/lib/audit";
import { parseOptionalIsoDate, todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { settleJobCosts } from "@/lib/workshop/costs";
import { getJobSettings, type Job, jobsById, requireJobRole, requireJobs } from "@/lib/workshop/jobs";
import { BATCH_KINDS, BATCH_WORDS, type BatchKind, WEIGHT_SOURCES, type WeightSource } from "@/lib/workshop/rules";
import { optionalId, optionalString, requireArray, requireId, requireOneOf, requireString } from "@/lib/validation";

/*
 * Casting and plating batches (examples WK14-WK16, following common
 * practice, not yet reviewed). A batch is the pieces sent away together on
 * one day, with the note that went with them. Each piece comes back on its
 * own day, right or needing to go again, and can carry its weight for
 * sharing the bill later. A job's casting and plating stages come from its
 * latest batch.
 */

const MAX_WKS = 200;

export type BatchItem = {
  jobId: string;
  orderName: string | null;
  contactName: string | null;
  description: string;
  quantity: string;
  metal: string | null;
  receivedOn: string | null;
  outcome: "back" | "redo" | null;
  outcomeNote: string | null;
  weightGrams: string | null;
  weightSource: WeightSource | null;
};

export type Batch = {
  id: string;
  kind: BatchKind;
  contactId: string | null;
  contactName: string | null;
  sentOn: string;
  note: string | null;
  source: "typed" | "ai";
  status: "active" | "removed";
  removedReason: string | null;
  createdByEmail: string;
  createdAt: string;
  pieces: number;
  back: number;
  /** Every piece has come back. */
  allBack: boolean;
};

type BatchRow = {
  id: string;
  kind: BatchKind;
  contact_id: string | null;
  contact_name: string | null;
  sent_on: string;
  note: string | null;
  source: "typed" | "ai";
  status: "active" | "removed";
  removed_reason: string | null;
  created_by_email: string;
  created_at: string;
  pieces: number;
  back: number;
};

const BATCH_SQL = `
  select b.id::text, b.kind, b.contact_id::text, c.name as contact_name, b.sent_on::text, b.note, b.source, b.status, b.removed_reason, b.created_by_email, b.created_at::text,
         (select count(*)::int from workshop_batch_items i where i.batch_id = b.id) as pieces,
         (select count(*)::int from workshop_batch_items i where i.batch_id = b.id and i.received_on is not null) as back
    from workshop_batches b left join contacts c on c.id = b.contact_id`;

function toBatch(row: BatchRow): Batch {
  return {
    id: row.id,
    kind: row.kind,
    contactId: row.contact_id,
    contactName: row.contact_name,
    sentOn: row.sent_on,
    note: row.note,
    source: row.source,
    status: row.status,
    removedReason: row.removed_reason,
    createdByEmail: row.created_by_email,
    createdAt: row.created_at,
    pieces: row.pieces,
    back: row.back,
    allBack: row.pieces > 0 && row.back === row.pieces,
  };
}

/** Batches, the latest sent first (WK14). kind narrows to casting or plating; away keeps only ones with pieces still to come back. */
export async function listBatches(tx: OrgTx, input: { kind?: unknown; away?: unknown; includeRemoved?: unknown } = {}): Promise<Batch[]> {
  await requireJobs(tx);
  const kind = input.kind === undefined || input.kind === null || input.kind === "" ? null : requireOneOf(input.kind, "Kind", BATCH_KINDS);
  const rows = await tx.query<BatchRow>(`${BATCH_SQL} where ($1::text is null or b.kind = $1) and ($2 or b.status = 'active') order by b.sent_on desc, b.id desc limit 300`, [kind, input.includeRemoved === true || input.includeRemoved === "true"]);
  const batches = rows.rows.map(toBatch);
  return input.away === true || input.away === "true" ? batches.filter((batch) => batch.status === "active" && !batch.allBack) : batches;
}

/** One batch with its pieces (WK14). */
export async function getBatch(tx: OrgTx, idInput: unknown): Promise<Batch & { items: BatchItem[] }> {
  await requireJobs(tx);
  const id = requireId(idInput, "batchId");
  const row = await tx.query<BatchRow>(`${BATCH_SQL} where b.id = $1`, [id]);
  if (!row.rows[0]) throw new NotFoundError("Batch not found.");
  const items = await tx.query<{ job_id: string; order_name: string | null; contact_name: string | null; description: string; quantity: string; metal: string | null; received_on: string | null; outcome: "back" | "redo" | null; outcome_note: string | null; weight_grams: string | null; weight_source: WeightSource | null }>(
    `select i.job_id::text, j.order_name, c.name as contact_name, j.description, trim_scale(j.quantity)::text as quantity, j.metal, i.received_on::text, i.outcome, i.outcome_note, i.weight_grams::text, i.weight_source
       from workshop_batch_items i join workshop_jobs j on j.id = i.job_id left join contacts c on c.id = j.contact_id where i.batch_id = $1 order by i.id`,
    [id],
  );
  return {
    ...toBatch(row.rows[0]),
    items: items.rows.map((item) => ({
      jobId: item.job_id,
      orderName: item.order_name,
      contactName: item.contact_name,
      description: item.description,
      quantity: item.quantity,
      metal: item.metal,
      receivedOn: item.received_on,
      outcome: item.outcome,
      outcomeNote: item.outcome_note,
      weightGrams: item.weight_grams,
      weightSource: item.weight_source,
    })),
  };
}

function jobIds(input: unknown): string[] {
  const list = requireArray(input, "jobIds", MAX_WKS);
  if (list.length === 0) throw new ValidationError("Choose at least one job.");
  const ids = list.map((entry) => requireId(entry, "jobId"));
  if (new Set(ids).size !== ids.length) throw new ValidationError("A job is listed twice.");
  return ids;
}

/**
 * Why a job can't go in a batch of this kind today, or null when it can
 * (WK14). `remake`: it's going to be made again (WKR1), so it can go from
 * wherever it is: still away, back, finished, even sent to the client.
 */
function cantGo(kind: BatchKind, job: Job | undefined, id: string, remake = false): string | null {
  if (!job || job.status !== "active") return `Job ${id} isn't there.`;
  const what = job.orderName ? `${job.orderName} (${job.description})` : job.description;
  if (job.kind !== "piece") return `${what} is a kit, not a piece.`;
  if (remake) {
    if (job.state === "cancelled") return `${what} is cancelled.`;
    if (kind === "plating" && !job.plated) return `${what} isn't a plated piece.`;
    const first = job.stages.find((stage) => stage.stage === (kind === "casting" ? "sent_to_casting" : "sent_to_plating"));
    if (!first?.on && job.redo !== kind) return `${what} hasn't been to ${kind} yet, so it isn't a remake: send it without one.`;
    return null;
  }
  const again = ` To make it again, send it as a remake, with why.`;
  if (job.state !== "open") return `${what} is ${job.state === "done" ? "already sent to the client" : "cancelled"}.${job.state === "done" ? again : ""}`;
  if (kind === "casting") {
    if (job.waitingOn === "casting_received") return `${what} is at casting already.${again}`;
    if (!job.stages.find((stage) => stage.stage === "impression_received")?.on) return `${what} has no impression received yet.`;
    return null;
  }
  if (!job.plated) return `${what} isn't a plated piece.`;
  if (job.waitingOn === "plating_received") return `${what} is at plating already.`;
  // Back from casting, or known to be polished (a piece the shop's status moved on has no casting days).
  if (!job.stages.find((stage) => stage.stage === "casting_received")?.on && !job.stages.find((stage) => stage.stage === "polished")?.on) return `${what} hasn't come back from casting yet.`;
  return null;
}

/**
 * Puts one piece in the batch of that kind that went today and has nothing
 * back yet, or starts one (WKB3): how the board sends a piece away, so
 * pieces dragged over on the same day travel together and can share a bill.
 */
export async function sendPieceToday(tx: OrgTx, input: { kind: BatchKind; jobId: string; source?: unknown }): Promise<Batch & { items: BatchItem[] }> {
  await requireJobs(tx);
  requireJobRole(tx, "Sending a batch");
  const today = todayIsoDate();
  await tx.query("select 1 from workshop_jobs where id = $1 for update", [input.jobId]);
  const open = await tx.query<{ id: string }>(
    `select b.id::text from workshop_batches b
      where b.kind = $1 and b.status = 'active' and b.sent_on = $2
        and not exists (select 1 from workshop_batch_items i where i.batch_id = b.id and i.received_on is not null)
        and not exists (select 1 from workshop_cost_splits s where s.batch_id = b.id and s.status = 'active')
      order by b.id desc limit 1 for update`,
    [input.kind, today],
  );
  if (!open.rows[0]) return (await sendBatch(tx, { kind: input.kind, jobIds: [input.jobId], sentOn: today, source: input.source })).batch;
  const job = (await jobsById(tx, [input.jobId])).get(input.jobId);
  const problem = cantGo(input.kind, job, input.jobId);
  if (problem) throw new ValidationError(problem);
  const batchId = open.rows[0].id;
  await tx.query("insert into workshop_batch_items (batch_id, job_id) values ($1, $2)", [batchId, input.jobId]);
  // The note lists every piece in it, so it's drafted again with this one added.
  const ids = (await tx.query<{ job_id: string }>("select job_id::text from workshop_batch_items where batch_id = $1 order by id", [batchId])).rows.map((row) => row.job_id);
  await tx.query("update workshop_batches set note = $2 where id = $1", [batchId, (await draftBatchNote(tx, { kind: input.kind, jobIds: ids })).note.slice(0, 4000)]);
  await writeAuditEvent(tx, { eventType: "workshop.batch_piece_added", entityType: "workshop_batch", entityId: batchId, details: { jobId: input.jobId } });
  return getBatch(tx, batchId);
}

/**
 * The note to go with a batch (WK15): the organisation's own standing note
 * for casting or plating, then each piece on a line, numbered, with its
 * order, what it is, its metal and how many.
 */
export async function draftBatchNote(tx: OrgTx, input: { kind: unknown; jobIds: unknown }): Promise<{ note: string; cantGo: string[] }> {
  await requireJobs(tx);
  const kind = requireOneOf(input.kind, "Kind", BATCH_KINDS);
  const ids = jobIds(input.jobIds);
  const jobs = await jobsById(tx, ids);
  const settings = await getJobSettings(tx);
  const standing = kind === "casting" ? settings.castingNote : settings.platingNote;
  const lines = ids.map((id, index) => {
    const job = jobs.get(id);
    if (!job) return `${index + 1}. Job ${id}`;
    const count = Number(job.quantity) === 1 ? "" : ` × ${Number(job.quantity)}`;
    return `${index + 1}. ${[job.orderName, job.description, job.metal].filter(Boolean).join(" · ")}${count}`;
  });
  const problems = ids.map((id) => cantGo(kind, jobs.get(id), id)).filter((reason): reason is string => reason !== null);
  return { note: [standing, `${BATCH_WORDS[kind]}: ${ids.length} ${ids.length === 1 ? "piece" : "pieces"}`, ...lines].filter(Boolean).join("\n"), cantGo: problems };
}

/**
 * Sends pieces away together (WK14): a casting batch for pieces whose
 * impression is back, a plating batch for plated pieces back from casting.
 * A piece already away can't go again until it's back. The note is the
 * drafted one unless another is given. Bookkeepers and up.
 */
export async function sendBatch(
  tx: OrgTx,
  input: { kind: unknown; jobIds: unknown; sentOn?: unknown; contactId?: unknown; note?: unknown; source?: unknown; operationKey?: string | null; remakes?: unknown },
): Promise<{ created: boolean; batch: Batch & { items: BatchItem[] } }> {
  await requireJobs(tx);
  requireJobRole(tx, "Sending a batch");
  if (input.operationKey) {
    const earlier = await tx.query<{ id: string }>("select id::text from workshop_batches where operation_key = $1", [input.operationKey]);
    if (earlier.rows[0]) return { created: false, batch: await getBatch(tx, earlier.rows[0].id) };
  }
  const kind = requireOneOf(input.kind, "Kind", BATCH_KINDS);
  const ids = jobIds(input.jobIds);
  const today = todayIsoDate();
  const sentOn = parseOptionalIsoDate(input.sentOn, "The day sent") ?? today;
  if (sentOn > today) throw new ValidationError("The day sent is in the future.");
  const contactId = optionalId(input.contactId, "contactId");
  if (contactId && !(await tx.query("select 1 from contacts where id = $1", [contactId])).rowCount) throw new ValidationError("That contact isn't there.");
  await tx.query("select 1 from workshop_jobs where id = any($1::bigint[]) for update", [ids]);
  const remakes = remakeReasons(input.remakes, ids);
  let jobs = await jobsById(tx, ids);
  const problems = ids.map((id) => cantGo(kind, jobs.get(id), id, remakes.has(id))).filter((reason): reason is string => reason !== null);
  if (problems.length) throw new ValidationError(problems.join(" "));
  for (const [jobId, reason] of remakes) await startRemake(tx, kind, jobs.get(jobId)!, sentOn, reason);
  if (remakes.size > 0) jobs = await jobsById(tx, ids);
  const note = input.note === undefined || input.note === null || input.note === "" ? (await draftBatchNote(tx, { kind, jobIds: ids })).note : requireString(input.note, "Note", { maxLength: 4000 });
  const source = input.source === "ai" ? "ai" : "typed";
  const inserted = await tx.query<{ id: string }>("insert into workshop_batches (kind, contact_id, sent_on, note, source, operation_key, created_by_email) values ($1, $2, $3, $4, $5, $6, $7) returning id::text", [
    kind,
    contactId,
    sentOn,
    note.slice(0, 4000),
    source,
    input.operationKey ?? null,
    tx.actor.email,
  ]);
  const id = inserted.rows[0].id;
  for (const jobId of ids) await tx.query("insert into workshop_batch_items (batch_id, job_id) values ($1, $2)", [id, jobId]);
  await writeAuditEvent(tx, { eventType: "workshop.batch_sent", entityType: "workshop_batch", entityId: id, details: { kind, sentOn, jobs: ids.length, source, remakes: remakes.size } });
  // A piece sent to the client and now being made again is work in progress again (WKR4).
  if (remakes.size > 0) await settleJobCosts(tx);
  return { created: true, batch: await getBatch(tx, id) };
}

/** The pieces in a batch that are going to be made again, each with why (WKR1). */
function remakeReasons(input: unknown, ids: readonly string[]): Map<string, string> {
  const reasons = new Map<string, string>();
  if (input === undefined || input === null) return reasons;
  for (const [index, raw] of requireArray(input, "remakes", MAX_WKS).entries()) {
    const entry = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const jobId = requireId(entry.jobId, "jobId");
    if (!ids.includes(jobId)) throw new ValidationError(`Remake ${index + 1}: job ${jobId} isn't one of the jobs in this batch.`);
    if (reasons.has(jobId)) throw new ValidationError(`Remake ${index + 1}: job ${jobId} is listed twice.`);
    reasons.set(jobId, requireString(entry.reason, `Remake ${index + 1}: why`, { maxLength: 500 }));
  }
  return reasons;
}

/**
 * Sets a piece up to be made again (WKR1-WKR3). Its last go at this kind
 * of batch is marked "redo" with the reason: one still away counts as back
 * the day the new one goes; one that came back right is changed to redo,
 * on the day it came back. From the day it goes again, what was recorded
 * after that go (polished, plating, sent to the client) is history.
 */
async function startRemake(tx: OrgTx, kind: BatchKind, job: Job, sentOn: string, reason: string): Promise<void> {
  const last = await tx.query<{ batch_id: string; sent_on: string; received_on: string | null; outcome: string | null; outcome_note: string | null }>(
    `select i.batch_id::text, b.sent_on::text, i.received_on::text, i.outcome, i.outcome_note
       from workshop_batch_items i join workshop_batches b on b.id = i.batch_id
      where i.job_id = $1 and b.kind = $2 and b.status = 'active' order by b.sent_on desc, b.id desc limit 1 for update of i`,
    [job.id, kind],
  );
  const item = last.rows[0];
  if (item && sentOn < item.sent_on) throw new ValidationError(`${job.orderName ?? job.description}: a remake can't go before the batch it's remaking went (${item.sent_on}).`);
  if (item && item.outcome !== "redo") {
    const note = (item.outcome === "back" ? `Came back and was taken as right; made again: ${reason}` : reason).slice(0, 500);
    await tx.query("update workshop_batch_items set received_on = coalesce(received_on, $3), outcome = 'redo', outcome_note = $4, received_by_email = coalesce(received_by_email, $5) where batch_id = $1 and job_id = $2", [item.batch_id, job.id, sentOn, note, tx.actor.email]);
  }
  // What was recorded after that go is undone (kept, as any undone stage is), so it can be recorded again for the new one.
  await tx.query("update workshop_job_events set undone_at = now(), undone_by_email = $3 where job_id = $1 and stage = any($2::text[]) and undone_at is null", [job.id, kind === "casting" ? ["polished", "sent_to_client"] : ["sent_to_client"], tx.actor.email]);
  await tx.query("update workshop_jobs set remade_on = $2, remade_kind = $3 where id = $1", [job.id, sentOn, kind]);
  await writeAuditEvent(tx, { eventType: "workshop.remake_started", entityType: "workshop_job", entityId: job.id, details: { kind, sentOn, reason, was: job.reached } });
}

async function lockBatch(tx: OrgTx, idInput: unknown): Promise<{ id: string; kind: BatchKind; sentOn: string }> {
  await requireJobs(tx);
  const id = requireId(idInput, "batchId");
  const row = await tx.query<{ kind: BatchKind; status: string; sent_on: string }>("select kind, status, sent_on::text from workshop_batches where id = $1 for update", [id]);
  if (!row.rows[0]) throw new NotFoundError("Batch not found.");
  if (row.rows[0].status !== "active") throw new ValidationError("That batch is removed.");
  return { id, kind: row.rows[0].kind, sentOn: row.rows[0].sent_on };
}

function weightOf(entry: Record<string, unknown>, label: string): { grams: string; source: WeightSource } | null {
  if (entry.weightGrams === undefined || entry.weightGrams === null || entry.weightGrams === "") {
    if (entry.weightSource !== undefined && entry.weightSource !== null && entry.weightSource !== "") throw new ValidationError(`${label}: a weight source goes with a weight.`);
    return null;
  }
  const text = String(entry.weightGrams).trim();
  if (!/^\d{1,6}(\.\d{1,3})?$/.test(text) || Number(text) <= 0) throw new ValidationError(`${label}: the weight is in grams, above zero, with up to 3 decimals.`);
  return { grams: text, source: entry.weightSource === undefined || entry.weightSource === null || entry.weightSource === "" ? "typed" : requireOneOf(entry.weightSource, `${label}: weight source`, WEIGHT_SOURCES) };
}

/**
 * Records pieces coming back from a batch (WK16): each on a day, back
 * right or needing to go again ("redo": a recast or a replate, with why),
 * and its weight if known. Pieces not named stay away. A piece's weight
 * can be given or corrected later with the same call and no outcome.
 * Bookkeepers and up.
 */
export async function receiveBatch(tx: OrgTx, idInput: unknown, input: { receivedOn?: unknown; items: unknown }): Promise<Batch & { items: BatchItem[] }> {
  requireJobRole(tx, "Recording a batch coming back");
  const batch = await lockBatch(tx, idInput);
  const today = todayIsoDate();
  const day = parseOptionalIsoDate(input.receivedOn, "The day received") ?? today;
  const list = requireArray(input.items, "items", MAX_WKS);
  if (list.length === 0) throw new ValidationError("Say which pieces came back.");
  const existing = await tx.query<{ job_id: string; received_on: string | null }>("select job_id::text, received_on::text from workshop_batch_items where batch_id = $1 for update", [batch.id]);
  const inBatch = new Map(existing.rows.map((row) => [row.job_id, row.received_on]));
  const seen = new Set<string>();
  let received = 0;
  for (const [index, raw] of list.entries()) {
    const entry = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const label = `Piece ${index + 1}`;
    const jobId = requireId(entry.jobId, "jobId");
    if (!inBatch.has(jobId)) throw new ValidationError(`${label}: job ${jobId} isn't in this batch.`);
    if (seen.has(jobId)) throw new ValidationError(`${label}: job ${jobId} is listed twice.`);
    seen.add(jobId);
    const weight = weightOf(entry, label);
    const already = inBatch.get(jobId) ?? null;
    const hasOutcome = entry.outcome !== undefined && entry.outcome !== null && entry.outcome !== "";
    if (already && hasOutcome) throw new ConflictError(`${label}: job ${jobId} is recorded as back already (${already}).`);
    if (!already && !hasOutcome && !weight) throw new ValidationError(`${label}: say whether it came back right ("back") or has to go again ("redo").`);
    if (hasOutcome) {
      const outcome = requireOneOf(entry.outcome, `${label}: outcome`, ["back", "redo"] as const);
      const on = parseOptionalIsoDate(entry.receivedOn, `${label}: the day received`) ?? day;
      if (on > today) throw new ValidationError(`${label}: the day received is in the future.`);
      if (on < batch.sentOn) throw new ValidationError(`${label}: the day received is before the batch was sent.`);
      const outcomeNote = optionalString(entry.note, `${label}: note`, { maxLength: 500 });
      if (outcome === "redo" && !outcomeNote) throw new ValidationError(`${label}: say why it has to go again.`);
      await tx.query("update workshop_batch_items set received_on = $3, outcome = $4, outcome_note = $5, received_by_email = $6 where batch_id = $1 and job_id = $2", [batch.id, jobId, on, outcome, outcomeNote, tx.actor.email]);
      received += 1;
    }
    if (weight) {
      // A bill already split by weight used the weights as they were: it's taken off before a weight changes (WKC9).
      const split = await tx.query(
        `select 1 from workshop_cost_splits s join workshop_jobs j on j.id = $2 join workshop_batch_items i on i.batch_id = s.batch_id and i.job_id = j.id
          where s.batch_id = $1 and s.status = 'active' and s.method = 'weight' and lower(s.metal) = lower(j.metal) and i.weight_grams is distinct from $3::numeric limit 1`,
        [batch.id, jobId, weight.grams],
      );
      if (split.rowCount) throw new ValidationError(`${label}: a bill has been split by weight across this batch. Take that cost off first, then change the weight (Workshop, Costs).`);
      await tx.query("update workshop_batch_items set weight_grams = $3, weight_source = $4 where batch_id = $1 and job_id = $2", [batch.id, jobId, weight.grams, weight.source]);
    }
  }
  await writeAuditEvent(tx, { eventType: "workshop.batch_received", entityType: "workshop_batch", entityId: batch.id, details: { received, pieces: list.length } });
  return getBatch(tx, batch.id);
}

/** Removes a batch saved wrongly (WK14): kept, marked removed with the reason, and its pieces go back to where they were. Not once a piece has come back. Bookkeepers and up. */
export async function removeBatch(tx: OrgTx, idInput: unknown, input: { reason: unknown }): Promise<Batch> {
  requireJobRole(tx, "Removing a batch");
  const reason = requireString(input.reason, "Reason", { maxLength: 500 });
  const batch = await lockBatch(tx, idInput);
  const back = await tx.query("select 1 from workshop_batch_items where batch_id = $1 and received_on is not null limit 1", [batch.id]);
  if (back.rowCount) throw new ValidationError("Pieces have come back from that batch, so it can't be removed.");
  if ((await tx.query("select 1 from workshop_cost_splits where batch_id = $1 and status = 'active' limit 1", [batch.id])).rowCount) throw new ValidationError("A bill has been split across that batch. Take that cost off first (Workshop, Costs).");
  await tx.query("update workshop_batches set status = 'removed', removed_reason = $2 where id = $1", [batch.id, reason]);
  await writeAuditEvent(tx, { eventType: "workshop.batch_removed", entityType: "workshop_batch", entityId: batch.id, details: { reason } });
  return getBatch(tx, batch.id);
}

