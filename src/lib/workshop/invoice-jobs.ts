import type { OrgTx } from "@/lib/db/org-transaction";
import { NotFoundError } from "@/lib/errors";
import { requireId } from "@/lib/validation";
import { getJobSettings, type Job, jobsById } from "@/lib/workshop/jobs";
import type { JobKind, Stage } from "@/lib/workshop/rules";

/** A job as an invoice shows it (WKI1): what it is, the stage it has reached and what it's waiting on. */
export type InvoiceJob = {
  id: string;
  kind: JobKind;
  description: string;
  reached: Stage | null;
  reachedOn: string | null;
  reachedDateUnknown: boolean;
  waitingOn: Stage | null;
  state: Job["state"];
};

export type InvoiceJobs = {
  /** Each invoice line with a job, by its line order. */
  lines: Array<{ lineOrder: number; job: InvoiceJob }>;
  /** Jobs for the invoice that match no line. */
  others: InvoiceJob[];
};

function shown(job: Job): InvoiceJob {
  const reached = job.reached ? job.stages.find((entry) => entry.stage === job.reached) : undefined;
  return {
    id: job.id,
    kind: job.kind,
    description: job.description,
    reached: job.reached,
    reachedOn: job.reachedOn,
    reachedDateUnknown: reached?.dateUnknown === true,
    waitingOn: job.waitingOn,
    state: job.state,
  };
}

/**
 * The workshop jobs on an invoice, against its lines (WKI1-WKI2). A job is
 * the invoice's through its shop order or because it names the invoice; it
 * goes against the line with exactly the same description, in line order
 * when two are the same. Null while Workshop is off. Anyone who can see the
 * invoice.
 */
export async function invoiceJobs(tx: OrgTx, invoiceIdInput: unknown): Promise<InvoiceJobs | null> {
  const invoiceId = requireId(invoiceIdInput, "invoiceId");
  if (!(await getJobSettings(tx)).enabled) return null;
  const invoice = await tx.query("select 1 from sales_invoices where id = $1", [invoiceId]);
  if (!invoice.rowCount) throw new NotFoundError("Invoice not found.");
  const ids = await tx.query<{ id: string }>(
    `select j.id::text
       from workshop_jobs j
       left join sales_platform_documents d on j.source = 'order' and d.connection_id = j.connection_id and d.record_kind = 'order' and d.external_id = j.order_external_id
      where j.status = 'active' and coalesce(j.invoice_id, d.invoice_id) = $1
      order by j.id`,
    [invoiceId],
  );
  const lines = await tx.query<{ line_order: number; description: string }>("select line_order, description from sales_invoice_lines where invoice_id = $1 order by line_order", [invoiceId]);
  const jobs = await jobsById(tx, ids.rows.map((row) => row.id));
  const left = ids.rows.map((row) => jobs.get(row.id)).filter((job): job is Job => job !== undefined);
  const matched: InvoiceJobs["lines"] = [];
  for (const line of lines.rows) {
    const at = left.findIndex((job) => job.description.trim() === line.description.trim());
    if (at < 0) continue;
    matched.push({ lineOrder: line.line_order, job: shown(left[at]) });
    left.splice(at, 1);
  }
  return { lines: matched, others: left.map(shown) };
}
