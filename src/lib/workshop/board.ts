import { todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";
import { addDays } from "@/lib/financial-year";
import { requireId, requireOneOf } from "@/lib/validation";
import { listBatches, receiveBatch, sendPieceToday } from "@/lib/workshop/batches";
import { costingAccounts, workInProgress } from "@/lib/workshop/costs";
import { getJob, type Job, listJobs, recordJobStage, requireJobRole, requireJobs, undoJobStage } from "@/lib/workshop/jobs";
import { RECORDED_STAGES, type RecordedStage, type Stage, STAGE_WORDS, STAGES } from "@/lib/workshop/rules";

/*
 * The Workshop board and dashboard (examples WKB1-WKB8, following common
 * practice, not yet reviewed). Moving a card is not a new way of keeping a
 * stage: it does what the stage already means (records it, puts the piece
 * in today's batch, or records it back), with the same checks.
 */

const isRecorded = (stage: Stage): stage is RecordedStage => (RECORDED_STAGES as readonly string[]).includes(stage);
const title = (job: Pick<Job, "orderName" | "description">) => (job.orderName ? `${job.orderName} (${job.description})` : job.description);

/**
 * Moves a job to a stage (WKB2-WKB5). Forward: a stage a person records is
 * recorded today; "sent to casting" or "sent to plating" puts the piece in
 * today's batch; "casting received" or "plating received" records it back,
 * right, today. Back: the stages recorded after it are undone; a stage that
 * comes from the invoice, the shop or a batch can't be dragged away, and
 * the answer says where to change it. A job can be moved on past stages
 * nobody recorded (a piece that was polished before Workshop was turned on
 * has no casting days); the batch stages keep their own checks. Bookkeepers
 * and up.
 */
/** A job as its own page shows it. */
export type JobDetail = Awaited<ReturnType<typeof getJob>>;

export async function moveJob(tx: OrgTx, idInput: unknown, input: { stage: unknown; source?: unknown }): Promise<JobDetail> {
  await requireJobs(tx);
  requireJobRole(tx, "Moving a job");
  const id = requireId(idInput, "jobId");
  const stage = requireOneOf(input.stage, "Stage", STAGES);
  const job = await getJob(tx, id);
  if (job.status !== "active") throw new ValidationError("That job has been removed.");
  const to = job.stages.findIndex((entry) => entry.stage === stage);
  if (to < 0) throw new ValidationError(`${title(job)} has no "${STAGE_WORDS[stage]}" stage.`);
  const at = job.reached ? job.stages.findIndex((entry) => entry.stage === job.reached) : -1;
  if (to === at) return job;

  if (to < at) {
    // Back: everything after the stage it's dropped on has to be something a person recorded.
    const after = job.stages.slice(to + 1).filter((entry) => entry.on !== null);
    const fixed = after.find((entry) => entry.how !== "recorded");
    if (fixed) {
      const where =
        fixed.stage === "invoiced" || fixed.stage === "paid"
          ? "it comes from the invoice and its payment"
          : isRecorded(fixed.stage)
            ? "the shop says so: change it in the shop"
            : "it's in a batch: change that under Casting and plating";
      throw new ValidationError(`${title(job)} can't go back past "${STAGE_WORDS[fixed.stage]}": ${where}.`);
    }
    for (const entry of after.reverse()) await undoJobStage(tx, id, { stage: entry.stage });
    return getJob(tx, id);
  }

  if (job.state !== "open") throw new ValidationError(`${title(job)} is ${job.state === "done" ? "finished" : "cancelled"}.`);
  if (stage === "invoiced" || stage === "paid") throw new ValidationError(`"${STAGE_WORDS[stage]}" comes from the job's invoice and its payment, so it can't be set here.`);
  if (isRecorded(stage)) {
    await recordJobStage(tx, id, { stage, source: input.source });
    return getJob(tx, id);
  }
  if (stage === "sent_to_casting" || stage === "sent_to_plating") {
    await sendPieceToday(tx, { kind: stage === "sent_to_casting" ? "casting" : "plating", jobId: id, source: input.source });
    return getJob(tx, id);
  }
  // Back from the caster or plater, right, today: the piece's weight and a redo are recorded under Casting and plating.
  const batch = [...job.batches].reverse().find((line) => line.kind === (stage === "casting_received" ? "casting" : "plating") && line.receivedOn === null);
  if (!batch) throw new ValidationError(`${title(job)} isn't away at ${stage === "casting_received" ? "casting" : "plating"}.`);
  await receiveBatch(tx, batch.batchId, { items: [{ jobId: id, outcome: "back" }] });
  return getJob(tx, id);
}

export type WorkshopSummary = {
  today: string;
  /** Open jobs. */
  active: number;
  /** Open, with a promised day that has passed. */
  late: number;
  /** Promised for today. */
  dueToday: number;
  /** Sent to the client (or, for a kit sold on its own, sent) in the last 7 days. */
  doneThisWeek: number;
  /** Open, with a casting or plating that came back to be redone. */
  toRedo: number;
  /** Open, waiting on the customer: a kit is out and its impression isn't back. */
  waitingOnCustomer: number;
  /** Open, away at the caster or plater. */
  away: number;
  /** Open jobs by the stage each is waiting on, in the order the stages run. */
  byStage: Array<{ stage: Stage; jobs: number }>;
  /** Jobs finished in each of the last 12 weeks (Monday to Sunday), the oldest first. */
  finishedByWeek: Array<{ weekStarting: string; jobs: number }>;
  /** What needs a look, the most pressing first: each with why. At most 12. */
  attention: Array<{ jobId: string; orderName: string | null; description: string; contactName: string | null; why: string }>;
  /** Batches with pieces still away, the longest away first. */
  batchesAway: Array<{ batchId: string; kind: "casting" | "plating"; sentOn: string; days: number; pieces: number; back: number }>;
  /** What's in work in progress on unsent jobs, when costing is set up. */
  workInProgress: string | null;
};

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
/** The Monday of a day's week. */
function monday(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

/** How long a job can sit at a stage before the dashboard points at it (WKB7): 21 days waiting on a customer or a supplier, 7 days on the workshop itself. */
export const SLOW_AFTER_DAYS = { customer: 21, away: 21, workshop: 7 } as const;

/**
 * The dashboard's figures (WKB6-WKB8), all counted from the jobs and batches
 * themselves. Nothing here is estimated: a figure the records can't give
 * (who's doing a job, hours, missing materials) isn't shown.
 */
export async function workshopSummary(tx: OrgTx, input: { today?: string } = {}): Promise<WorkshopSummary> {
  await requireJobs(tx);
  const today = input.today ?? todayIsoDate();
  const jobs = await listJobs(tx, { state: "all", today });
  const open = jobs.filter((job) => job.state === "open");
  const done = jobs.filter((job) => job.state === "done" && job.reachedOn !== null);
  const weekAgo = addDays(today, -6);
  const thisMonday = monday(today);
  const finishedByWeek = Array.from({ length: 12 }, (_, index) => {
    const weekStarting = addDays(thisMonday, -7 * (11 - index));
    const weekEnding = addDays(weekStarting, 6);
    return { weekStarting, jobs: done.filter((job) => job.reachedOn! >= weekStarting && job.reachedOn! <= weekEnding).length };
  });
  const waitingOnCustomer = (job: Job) => job.waitingOn === "impression_received" && (job.kind === "kit" ? job.reached === "kit_sent" : job.stages.some((entry) => entry.stage === "kit_sent" && entry.on !== null));
  const isAway = (job: Job) => job.waitingOn === "casting_received" || job.waitingOn === "plating_received";

  const attention: Array<WorkshopSummary["attention"][number] & { rank: number }> = [];
  for (const job of open) {
    const base = { jobId: job.id, orderName: job.orderName, description: job.description, contactName: job.contactName };
    const days = job.daysAtStage ?? 0;
    if (job.late) attention.push({ ...base, rank: 0, why: `Promised by ${job.promisedOn}, ${daysBetween(job.promisedOn!, today)} day${daysBetween(job.promisedOn!, today) === 1 ? "" : "s"} ago` });
    else if (job.redo) attention.push({ ...base, rank: 1, why: `${job.redo === "casting" ? "Casting" : "Plating"} came back to be redone` });
    else if (isAway(job) && days > SLOW_AFTER_DAYS.away) attention.push({ ...base, rank: 2, why: `Away at ${job.waitingOn === "casting_received" ? "casting" : "plating"} for ${days} days` });
    else if (waitingOnCustomer(job) && days > SLOW_AFTER_DAYS.customer) attention.push({ ...base, rank: 3, why: `Kit out for ${days} days, no impression back` });
    else if (!isAway(job) && !waitingOnCustomer(job) && job.reached !== null && days > SLOW_AFTER_DAYS.workshop) attention.push({ ...base, rank: 4, why: `Waiting on "${STAGE_WORDS[job.waitingOn!]}" for ${days} days` });
  }
  attention.sort((a, b) => a.rank - b.rank);

  const batches = await listBatches(tx, { away: true });
  const costing = await costingAccounts(tx);
  return {
    today,
    active: open.length,
    late: open.filter((job) => job.late).length,
    dueToday: open.filter((job) => job.promisedOn === today).length,
    doneThisWeek: done.filter((job) => job.reachedOn! >= weekAgo && job.reachedOn! <= today).length,
    toRedo: open.filter((job) => job.redo !== null).length,
    waitingOnCustomer: open.filter(waitingOnCustomer).length,
    away: open.filter(isAway).length,
    byStage: STAGES.map((stage) => ({ stage, jobs: open.filter((job) => job.waitingOn === stage).length })).filter((entry) => entry.jobs > 0),
    finishedByWeek,
    attention: attention.slice(0, 12).map((entry) => ({ jobId: entry.jobId, orderName: entry.orderName, description: entry.description, contactName: entry.contactName, why: entry.why })),
    batchesAway: batches
      .map((batch) => ({ batchId: batch.id, kind: batch.kind, sentOn: batch.sentOn, days: Math.max(daysBetween(batch.sentOn, today), 0), pieces: batch.pieces, back: batch.back }))
      .sort((a, b) => b.days - a.days),
    workInProgress: costing ? (await workInProgress(tx, { asAt: today })).onJobs : null,
  };
}
