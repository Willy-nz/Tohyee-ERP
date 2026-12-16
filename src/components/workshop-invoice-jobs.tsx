"use client";

import Link from "next/link";
import { useApiData } from "@/components/hooks";
import { ui } from "@/components/ui";
import { formatDate } from "@/lib/format";
import type { InvoiceJob, InvoiceJobs } from "@/lib/workshop/invoice-jobs";
import { STAGE_WORDS, WAITING_WORDS } from "@/lib/workshop/rules";

/** The stage a job has reached, and what it's waiting on while it's open (WKI1). */
function stageWords(job: InvoiceJob): string {
  const day = job.reachedOn ? (job.reachedDateUnknown ? `date unknown (by ${formatDate(job.reachedOn)})` : formatDate(job.reachedOn)) : null;
  const reached = job.reached ? `${STAGE_WORDS[job.reached]}${day ? `, ${day}` : ""}` : "Not started";
  if (job.state === "done") return `${reached} · finished`;
  if (job.state === "cancelled") return `${reached} · cancelled`;
  return job.waitingOn ? `${reached} · next: ${WAITING_WORDS[job.waitingOn].toLowerCase()}` : reached;
}

/** The invoice's workshop jobs (WKI1-WKI2): null while there are none to show. */
export function useInvoiceJobs(organisationId: string, invoiceId: string): InvoiceJobs | null {
  const read = useApiData<{ jobs: InvoiceJobs | null }>("/api/workshop/invoice-jobs", { organisationId, invoiceId });
  const jobs = read.data?.jobs ?? null;
  return jobs && (jobs.lines.length > 0 || jobs.others.length > 0) ? jobs : null;
}

/** A link to the job in Workshop, then the stage it has reached. */
function JobStage({ job, label }: { job: InvoiceJob; label: string }) {
  return (
    <>
      <Link href={`/operations/workshop/jobs?job=${job.id}`}>{label}</Link>
      {job.kind === "kit" ? " (kit)" : ""}: {stageWords(job)}
    </>
  );
}

/** Under a line's description: its workshop job and the stage it has reached, linked to the job. */
export function InvoiceLineJob({ jobs, lineOrder }: { jobs: InvoiceJobs | null; lineOrder: number }) {
  const job = jobs?.lines.find((entry) => entry.lineOrder === lineOrder)?.job;
  if (!job) return null;
  return (
    <div className={ui.muted}>
      <JobStage job={job} label="Workshop job" />
    </div>
  );
}

/** Jobs for the invoice that match none of its lines. */
export function InvoiceOtherJobs({ jobs }: { jobs: InvoiceJobs | null }) {
  if (!jobs || jobs.others.length === 0) return null;
  return (
    <div className={ui.muted}>
      Other workshop jobs for this invoice:
      <ul>
        {jobs.others.map((job) => (
          <li key={job.id}>
            <JobStage job={job} label={job.description} />
          </li>
        ))}
      </ul>
    </div>
  );
}
