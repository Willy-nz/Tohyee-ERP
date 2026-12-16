import { writeAuditEvent } from "@/lib/audit";
import { todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { formatDate } from "@/lib/format";
import { getJobSettings, type Job, jobsById } from "@/lib/workshop/jobs";
import type { BatchKind } from "@/lib/workshop/rules";

/*
 * WKL9 (following common practice, not yet reviewed): a piece sent to the
 * client can't still be at the caster or plater. Once a job is worked out
 * as sent (the shop, its status, or a person), any casting or plating
 * batch it's still open in is marked back, right, on the latest day it can
 * have been. What's marked this way says so, and is the only thing undoing
 * "sent to the client" puts back.
 */

/** Who an item marked back this way was "received by", in place of a person's email. */
export const SENT_BACK_BY = "sent to the client";

/** The day it came back: the first later stage with a day, never before the batch went. */
function dayBack(job: Job, kind: BatchKind, sentOn: string): string {
  const at = job.stages.findIndex((entry) => entry.stage === (kind === "casting" ? "casting_received" : "plating_received"));
  const later = job.stages
    .slice(at + 1)
    .map((entry) => entry.on)
    .filter((on): on is string => on !== null && on >= sentOn)
    .sort();
  return later[0] ?? sentOn;
}

/**
 * Marks back each open batch item whose job is sent to the client (WKL9).
 * `jobIds` narrows it to those jobs. Returns how many were marked.
 */
export async function markSentPiecesBack(tx: OrgTx, jobIds?: readonly string[]): Promise<number> {
  if (!(await getJobSettings(tx)).enabled) return 0;
  const open = await tx.query<{ batch_id: string; job_id: string; kind: BatchKind; sent_on: string }>(
    `select i.batch_id::text, i.job_id::text, b.kind, b.sent_on::text
       from workshop_batch_items i join workshop_batches b on b.id = i.batch_id
      where b.status = 'active' and i.received_on is null and ($1::bigint[] is null or i.job_id = any($1::bigint[]))
      order by i.id for update of i`,
    [jobIds ? [...jobIds] : null],
  );
  if (open.rows.length === 0) return 0;
  const jobs = await jobsById(tx, [...new Set(open.rows.map((row) => row.job_id))], todayIsoDate());
  let marked = 0;
  for (const row of open.rows) {
    const job = jobs.get(row.job_id);
    if (!job || job.status !== "active" || job.state !== "done") continue;
    const sent = job.stages.find((entry) => entry.stage === "sent_to_client")?.on;
    if (!sent) continue;
    const day = dayBack(job, row.kind, row.sent_on);
    const note = `Not recorded coming back; taken as back when it was sent to the client on ${formatDate(sent)}.`;
    await tx.query("update workshop_batch_items set received_on = $3, outcome = 'back', outcome_note = $4, received_by_email = $5 where batch_id = $1 and job_id = $2 and received_on is null", [
      row.batch_id,
      row.job_id,
      day,
      note,
      SENT_BACK_BY,
    ]);
    await writeAuditEvent(tx, { eventType: "workshop.batch_back_when_sent", entityType: "workshop_batch", entityId: row.batch_id, details: { jobId: row.job_id, receivedOn: day, sentOn: sent } });
    marked += 1;
  }
  return marked;
}

/**
 * When "sent to the client" is undone (WKL9): the job's batch items that
 * were marked back only because it was sent are away again. Then, if the
 * job is still sent (the shop says so), they're marked back again.
 */
export async function reopenSentPieces(tx: OrgTx, jobId: string): Promise<void> {
  const reopened = await tx.query<{ batch_id: string }>(
    `update workshop_batch_items set received_on = null, outcome = null, outcome_note = null, received_by_email = null
      where job_id = $1 and outcome = 'back' and received_by_email = $2 returning batch_id::text`,
    [jobId, SENT_BACK_BY],
  );
  for (const row of reopened.rows) await writeAuditEvent(tx, { eventType: "workshop.batch_away_again", entityType: "workshop_batch", entityId: row.batch_id, details: { jobId } });
  if (reopened.rowCount) await markSentPiecesBack(tx, [jobId]);
}
