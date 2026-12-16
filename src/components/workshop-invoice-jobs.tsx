"use client";

import Link from "next/link";
import { useApiData } from "@/components/hooks";
import { ui } from "@/components/ui";
import { formatDate } from "@/lib/format";
import type { InvoiceJob, InvoiceJobs } from "@/lib/workshop/invoice-jobs";
import { STAGE_WORDS, WAITING_WORDS } from "@/lib/workshop/rules";

/** Where a job opens in Workshop. */
export function workshopJobHref(jobId: string): string {
  return `/operations/workshop/jobs?job=${encodeURIComponent(jobId)}`;
}

/** The stage a job has reached, and what it's waiting on while it's open (WKI1). */
export function invoiceJobWords(job: InvoiceJob): string {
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

function JobLink({ job, withDescription = false }: { job: InvoiceJob; withDescription?: boolean }) {
  return (
    <>
      <Link href={workshopJobHref(job.id)}>{withDescription ? job.description : `Workshop job${job.kind === "kit" ? " (kit)" : ""}`}</Link>
      {withDescription && job.kind === "kit" ? " (kit)" : null}: {invoiceJobWords(job)}
    </>
  );
}

/** Under a line's description: its workshop job and the stage it has reached, linked to the job. */
export function InvoiceLineJob({ jobs, lineOrder }: { jobs: InvoiceJobs | null; lineOrder: number }) {
  const job = jobs?.lines.find((entry) => entry.lineOrder === lineOrder)?.job;
  if (!job) return null;
  return (
    <div className={ui.muted}>
      <JobLink job={job} />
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
            <JobLink job={job} withDescription />
          </li>
        ))}
      </ul>
    </div>
  );
}
