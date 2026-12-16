import { writeAuditEvent } from "@/lib/audit";
import { todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { type Job, jobsById } from "@/lib/workshop/jobs";
import type { BatchKind } from "@/lib/workshop/rules";

export const SENT_BACK_NOTE = "Marked back when it was sent to the client; the day it came back isn't known.";
const SENT_BACK_BY = "sent to the client";

type ItemRow = { batch_id: string; job_id: string; kind: BatchKind; sent_on: string; received_on: string | null; received_when_sent: boolean };

/**
 * The day a piece sent to the client must have been back by (WKF1): the
 * first stage after its casting or plating coming back, on or after the
 * day the batch went. Never before the batch went, never after today.
 */
function backBy(job: Job, item: ItemRow, today: string): string | null {
  const at = job.stages.findIndex((entry) => entry.stage === (item.kind === "casting" ? "casting_received" : "plating_received"));
  if (at < 0) return null;
  const later = job.stages
    .slice(at + 1)
    .map((entry) => entry.on)
    .filter((on): on is string => on !== null && on >= item.sent_on)
    .sort();
  const day = later[0] ?? null;
  if (day === null) return null;
  return day > today ? today : day;
}

/**
 * WKF1-WKF3: a piece sent to the client can't still be at the caster or
 * plater, so its casting or plating still open is marked back, right, on
 * the latest day it can have come back. If the job is open again ("sent to
 * the client" undone), one marked back only for that is away again. Run
 * after anything that can change where a job is at.
 */
export async function markSentPiecesBack(tx: OrgTx): Promise<{ markedBack: number; awayAgain: number }> {
  const rows = await tx.query<ItemRow>(
    `select i.batch_id::text, i.job_id::text, b.kind, b.sent_on::text, i.received_on::text, i.received_when_sent
       from workshop_batch_items i
       join workshop_batches b on b.id = i.batch_id
       join workshop_jobs j on j.id = i.job_id
      where b.status = 'active' and j.status = 'active' and j.kind = 'piece'
        and (i.received_on is null or (i.received_when_sent and i.outcome = 'back'))
      order by i.batch_id, i.job_id
      for update of i`,
  );
  if (rows.rows.length === 0) return { markedBack: 0, awayAgain: 0 };
  const today = todayIsoDate();
  const jobs = await jobsById(tx, [...new Set(rows.rows.map((row) => row.job_id))], today);
  let markedBack = 0;
  let awayAgain = 0;
  for (const item of rows.rows) {
    const job = jobs.get(item.job_id);
    if (!job) continue;
    if (item.received_on === null) {
      // WKF2: only a piece that's really been sent; WKL7 already keeps a shop "sent" before the batch went from counting.
      if (job.state !== "done" || job.reached !== "sent_to_client") continue;
      const day = backBy(job, item, today);
      if (day === null) continue;
      const on = day < item.sent_on ? item.sent_on : day;
      await tx.query(
        "update workshop_batch_items set received_on = $3, outcome = 'back', outcome_note = $4, received_by_email = $5, received_when_sent = true where batch_id = $1 and job_id = $2 and received_on is null",
        [item.batch_id, item.job_id, on, SENT_BACK_NOTE, SENT_BACK_BY],
      );
      await writeAuditEvent(tx, { eventType: "workshop.batch_item_back_when_sent", entityType: "workshop_batch", entityId: item.batch_id, details: { jobId: item.job_id, receivedOn: on, sentToClientOn: job.reachedOn } });
      markedBack += 1;
    } else if (job.state === "open") {
      // WKF3: sent undone; it was only marked back because it was sent. A weight added since is kept.
      await tx.query(
        "update workshop_batch_items set received_on = null, outcome = null, outcome_note = null, received_by_email = null, received_when_sent = false where batch_id = $1 and job_id = $2 and received_when_sent and outcome = 'back'",
        [item.batch_id, item.job_id],
      );
      await writeAuditEvent(tx, { eventType: "workshop.batch_item_away_again", entityType: "workshop_batch", entityId: item.batch_id, details: { jobId: item.job_id, wasBackOn: item.received_on } });
      awayAgain += 1;
    }
  }
  return { markedBack, awayAgain };
}
