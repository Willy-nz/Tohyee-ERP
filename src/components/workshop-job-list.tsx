"use client";

import { CalendarDays, ChevronRight, Gem, Package } from "lucide-react";
import { formatDate } from "@/lib/format";
import type { Job } from "@/lib/workshop/jobs";
import { STAGE_WORDS, WAITING_WORDS, type BatchKind } from "@/lib/workshop/rules";
import styles from "./workshop-job-list.module.css";

function JobImage({ job, organisationId }: { job: Job; organisationId: string }) {
  return (
    <span className={styles.picture} aria-hidden="true">
      {job.kind === "kit" ? <Package size={26} /> : <Gem size={26} />}
      {job.photoId ? (
        // Use the signed-in session for private Workshop thumbnails.
        // eslint-disable-next-line @next/next/no-img-element
        <img key={job.photoId} alt="" loading="lazy" decoding="async" src={`/api/records/workshop-job/${job.id}/attachments/${job.photoId}?organisationId=${encodeURIComponent(organisationId)}`} onError={(event) => { event.currentTarget.hidden = true; }} />
      ) : null}
    </span>
  );
}

type Props = {
  organisationId: string;
  jobs: Job[];
  onOpen: (id: string) => void;
  onToggle: (job: Job) => void;
  picked: string[];
  pickedKind: BatchKind | null;
  canBatch: boolean;
  sendableTo: (job: Job) => BatchKind | null;
};

export function WorkshopJobList({ organisationId, jobs, onOpen, onToggle, picked, pickedKind, canBatch, sendableTo }: Props) {
  return (
    <ul className={styles.jobs} aria-label="Workshop jobs">
      {jobs.map((job) => {
        const open = job.state === "open";
        const stage = open && job.waitingOn ? WAITING_WORDS[job.waitingOn] : job.reached ? STAGE_WORDS[job.reached] : null;
        const days = job.daysAtStage;
        const elapsed = days === null ? "" : days === 0 ? "Today" : `${days} day${days === 1 ? "" : "s"}`;
        const { level, dueIn, why, rush } = job.urgency;
        const attention = level === "slow" ? "Delayed" : level === "overdue" && dueIn !== null
          ? `${-dueIn} day${dueIn === -1 ? "" : "s"} overdue`
          : level === "rush" ? "Rush" : job.redo ? "Redo" : level === "soon" && dueIn !== null
            ? dueIn === 0 ? "Due today" : dueIn === 1 ? "Due tomorrow" : `Due in ${dueIn} days`
            : why;
        const relativeDate = level === "soon" && !job.redo && (dueIn === 0 || dueIn === 1);
        const flags = [
          job.kind === "kit" && job.orderName && "Kit",
          open && rush && level !== "rush" && "Rush",
          open && job.redo && attention !== "Redo" && "Redo",
        ].filter(Boolean).join(" · ");
        const batch = canBatch && open ? sendableTo(job) : null;
        const selected = picked.includes(job.id);
        const name = job.orderName || (job.kind === "kit" ? "Kit" : "Job") + " #" + job.id;
        return (
          <li key={job.id} className={styles.row} data-selected={selected}>
            <button type="button" className={styles.openJob} onClick={() => onOpen(job.id)}>
              <JobImage job={job} organisationId={organisationId} />
              <span className={styles.identity}>
                <span className={styles.order}><strong>{name}</strong>
                {flags ? <span className={styles.flags}> · {flags}</span> : null}</span>
                {job.contactName ? <span className={styles.customer}>{job.contactName}</span> : null}
              </span>
              <span className={styles.description}>{job.description}</span>
              <span className={styles.stage}>
                {stage ? <span>{stage}</span> : null}
                {open && elapsed ? <span>{elapsed}</span> : null}
                {!open && job.reachedOn ? <time dateTime={job.reachedOn}>{formatDate(job.reachedOn)}</time> : null}
              </span>
              {attention && open ? (
                <span className={styles.urgency} data-level={level} title={why ?? undefined}>
                  {relativeDate && job.dueOn ? (
                    <time dateTime={job.dueOn} title={formatDate(job.dueOn)}>{attention}</time>
                  ) : attention}
                </span>
              ) : null}
              {job.dueOn && !(open && relativeDate) ? (
                <time className={styles.due} dateTime={job.dueOn}>
                  <CalendarDays size={15} aria-hidden="true" />
                  Due {formatDate(job.dueOn)}
                </time>
              ) : null}
              <ChevronRight className={styles.arrow} size={18} aria-hidden="true" />
            </button>
            {batch ? (
              <label className={styles.pick}>
                <input type="checkbox" aria-label={`Select ${name} · ${job.description} for ${batch}`} disabled={!selected && !!pickedKind && batch !== pickedKind} checked={selected} onChange={() => onToggle(job)} />
                <span>{batch === "casting" ? "Casting" : "Plating"} batch</span>
              </label>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
