import type { Job } from "@/lib/workshop/jobs";

export type JobWindow = { kind: "due" | "finished"; today: string };

/** Use the dashboard's business date even if the phone is in another time zone. */
export function inJobWindow(job: Pick<Job, "dueOn" | "reachedOn">, range?: JobWindow): boolean {
  if (!range) return true;
  if (range.kind === "due") return job.dueOn === range.today;
  if (!job.reachedOn || job.reachedOn > range.today) return false;
  const first = new Date(range.today + "T00:00:00Z");
  first.setUTCDate(first.getUTCDate() - 6);
  return job.reachedOn >= first.toISOString().slice(0, 10);
}

export function matchesJob(job: Pick<Job, "orderName" | "contactName" | "description" | "metal" | "invoiceNumber">, search: string): boolean {
  const terms = search.trim().toLowerCase().split(/\s+/);
  const fields = [job.orderName, job.contactName, job.description, job.metal, job.invoiceNumber].join(" ").toLowerCase();
  return terms.every((term) => fields.includes(term));
}
