"use client";

import { formatDate } from "@/lib/format";
import type { Job } from "@/lib/workshop/jobs";
import { STAGE_WORDS, WAITING_WORDS, type BatchKind } from "@/lib/workshop/rules";
import styles from "./workshop-job-list.module.css";

function JobImage({ job, organisationId }: { job: Job; organisationId: string }) {
  return (
    <span className={styles.picture} aria-hidden="true">
      <svg viewBox="0 0 32 32" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
        {job.kind === "kit" ? (
          <>
            <path d="M4 10 16 4l12 6-12 6Z" fill="currentColor" fillOpacity=".1" />
            <path d="M4 10v12l12 6 12-6V10M16 16v12M10 7l12 6v5l-3 1.5v-5L7 8.5" />
          </>
        ) : (
          <>
            <path d="m4 11 6-7h12l6 7-12 16Z" fill="currentColor" fillOpacity=".08" />
            <path d="M4 11h24M10 4l-1 7 7 16 7-16-1-7M9 11l7-7 7 7" />
          </>
        )}
      </svg>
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
                <span><strong>{name}</strong>
                {flags ? <span className={styles.flags}> · {flags}</span> : null}</span>
                {job.contactName ? <span>{job.contactName}</span> : null}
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
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                    <rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4m8-4v4" />
                  </svg>
                  Due {formatDate(job.dueOn)}
                </time>
              ) : null}
              <svg className={styles.arrow} viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m7 5 5 5-5 5" /></svg>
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
