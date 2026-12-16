import { writeAuditEvent } from "@/lib/audit";
import { parseOptionalIsoDate, todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { addDays } from "@/lib/financial-year";
import { formatDate } from "@/lib/format";
import { parseJournalBody, postJournalBody } from "@/lib/ledger/journals";
import { getPeriodControls } from "@/lib/ledger/period-controls";
import { add, dec, type Decimal, isZero, sub, toFixedString, ZERO_DECIMAL } from "@/lib/money/decimal";
import { optionalString, requireId, requireOneOf, requireString } from "@/lib/validation";
import { type Share, SPLIT_METHODS, type SplitMethod, splitAmount } from "@/lib/workshop/cost-rules";
import { getJobSettings, type Job, jobsById, requireJobRole, requireJobs } from "@/lib/workshop/jobs";
import { markSentPiecesBack } from "@/lib/workshop/sent-back";

/*
 * Workshop costing (examples WKC1-WKC12, following common practice, not
 * yet reviewed). A bill line coded to the work in progress account is put
 * on a batch or a job; each job's share stays in work in progress until
 * the job is sent, then moves to cost of sales. The bill itself puts the
 * cost into work in progress; this file only moves it between the two
 * accounts, and moves it back if a job turns out not to be sent after all.
 */

const SOURCE = "workshop";
const total = (values: readonly string[]): Decimal => values.reduce<Decimal>((sum, value) => add(sum, dec(value)), ZERO_DECIMAL);
const money = (value: Decimal) => toFixedString(value, 2);
const jobWords = (job: Pick<Job, "orderName" | "description">) => (job.orderName ? `${job.orderName} ${job.description}` : job.description);

export type CostAccount = { id: string; code: string; name: string };
export type CostingAccounts = { wip: CostAccount; cost: CostAccount };

/** The two accounts costing uses, or null while either isn't chosen (WKC1). */
export async function costingAccounts(tx: OrgTx): Promise<CostingAccounts | null> {
  const row = await tx.query<{ wip_id: string | null; wip_code: string | null; wip_name: string | null; cost_id: string | null; cost_code: string | null; cost_name: string | null }>(
    `select w.id::text as wip_id, w.code as wip_code, w.name as wip_name, c.id::text as cost_id, c.code as cost_code, c.name as cost_name
       from workshop_settings s left join accounts w on w.id = s.wip_account_id left join accounts c on c.id = s.cost_account_id where s.id = true`,
  );
  const found = row.rows[0];
  if (!found?.wip_id || !found.cost_id) return null;
  return { wip: { id: found.wip_id, code: found.wip_code!, name: found.wip_name! }, cost: { id: found.cost_id, code: found.cost_code!, name: found.cost_name! } };
}

async function requireCosting(tx: OrgTx): Promise<CostingAccounts> {
  await requireJobs(tx);
  const accounts = await costingAccounts(tx);
  if (!accounts) throw new ValidationError("Costing isn't set up. An admin chooses the work in progress and cost of sales accounts under Workshop, Set-up.");
  return accounts;
}

async function accountByCode(tx: OrgTx, input: unknown, label: string, accountClass: "asset" | "expense"): Promise<string | null> {
  const code = optionalString(input, label, { maxLength: 20 });
  if (code === null) return null;
  const row = await tx.query<{ id: string; account_class: string; system_key: string | null; is_active: boolean; currency_code: string | null; is_bank: boolean }>(
    `select a.id::text, a.account_class, a.system_key, a.is_active, a.currency_code, a.account_type in ('bank', 'credit_card') as is_bank from accounts a where lower(a.code) = lower($1)`,
    [code],
  );
  const account = row.rows[0];
  if (!account) throw new ValidationError(`${label}: there's no account ${code}.`);
  if (!account.is_active) throw new ValidationError(`${label}: account ${code} is archived.`);
  if (account.account_class !== accountClass) throw new ValidationError(`${label}: account ${code} must be ${accountClass === "asset" ? "an asset" : "an expense"} account.`);
  // The chart's own cost of goods sold account is a natural choice for cost of sales.
  const kept = account.system_key !== null && !(accountClass === "expense" && account.system_key === "cost_of_goods_sold");
  if (kept || account.is_bank || account.currency_code !== null) throw new ValidationError(`${label}: account ${code} is kept for something else. Choose an ordinary account, or add one.`);
  return account.id;
}

/**
 * Chooses the work in progress account (an asset) and the cost of sales
 * account (an expense) (WKC1). Both empty turns costing off. They can't
 * change while costs are on jobs. Admins.
 */
export async function setCostingAccounts(tx: OrgTx, input: { wipAccountCode?: unknown; costAccountCode?: unknown }): Promise<CostingAccounts | null> {
  requireJobRole(tx, "Changing the Workshop costing accounts", "admin");
  const before = await tx.query<{ wip_account_id: string | null; cost_account_id: string | null }>("select wip_account_id::text, cost_account_id::text from workshop_settings where id = true for update");
  const wip = input.wipAccountCode === undefined ? before.rows[0].wip_account_id : await accountByCode(tx, input.wipAccountCode, "Work in progress account", "asset");
  const cost = input.costAccountCode === undefined ? before.rows[0].cost_account_id : await accountByCode(tx, input.costAccountCode, "Cost of sales account", "expense");
  if (wip === before.rows[0].wip_account_id && cost === before.rows[0].cost_account_id) return costingAccounts(tx);
  if ((await tx.query("select 1 from workshop_cost_splits where status = 'active' limit 1")).rowCount) throw new ValidationError("Costs are on jobs already, so the costing accounts can't change. Remove those costs first.");
  await tx.query("update workshop_settings set wip_account_id = $1, cost_account_id = $2, updated_by_email = $3, updated_at = now() where id = true", [wip, cost, tx.actor.email]);
  await writeAuditEvent(tx, { eventType: "workshop.costing_accounts_set", entityType: "organisation", entityId: tx.organisationId, details: { wipAccountId: wip, costAccountId: cost } });
  return costingAccounts(tx);
}

// Bill lines ----------------------------------------------------------------------------------

export type CostLine = { billLineId: string; billId: string; contactName: string; supplierInvoiceNumber: string; billDate: string; description: string; amount: string };

const LINE_SQL = `
  select l.id::text as bill_line_id, b.id::text as bill_id, c.name as contact_name, b.supplier_invoice_number, b.bill_date::text, l.description,
         round(coalesce(l.base_net_amount, l.net_amount), 2)::text as amount, b.status, l.account_id::text
    from bill_lines l join bills b on b.id = l.bill_id join contacts c on c.id = b.contact_id`;
type LineRow = { bill_line_id: string; bill_id: string; contact_name: string; supplier_invoice_number: string; bill_date: string; description: string; amount: string; status: string; account_id: string };
const toLine = (row: LineRow): CostLine => ({ billLineId: row.bill_line_id, billId: row.bill_id, contactName: row.contact_name, supplierInvoiceNumber: row.supplier_invoice_number, billDate: row.bill_date, description: row.description, amount: row.amount });

/** Approved bill lines coded to work in progress that aren't on a job yet, the oldest first (WKC5). */
export async function listCostLines(tx: OrgTx): Promise<CostLine[]> {
  const accounts = await requireCosting(tx);
  const rows = await tx.query<LineRow>(
    `${LINE_SQL} where b.status = 'approved' and l.account_id = $1
        and not exists (select 1 from workshop_cost_splits s where s.bill_line_id = l.id and s.status = 'active')
      order by b.bill_date, b.id, l.line_order`,
    [accounts.wip.id],
  );
  return rows.rows.map(toLine);
}

// Splits --------------------------------------------------------------------------------------

export type CostSplit = CostLine & {
  id: string;
  method: SplitMethod;
  batchId: string | null;
  jobId: string | null;
  metal: string | null;
  source: "typed" | "ai";
  status: "active" | "removed";
  removedReason: string | null;
  createdByEmail: string;
  shares: Array<{ jobId: string; orderName: string | null; description: string; amount: string; movedOn: string | null }>;
};

async function splitsWhere(tx: OrgTx, where: string, params: unknown[]): Promise<CostSplit[]> {
  const rows = await tx.query<LineRow & { id: string; method: SplitMethod; batch_id: string | null; job_id: string | null; metal: string | null; split_amount: string; source: "typed" | "ai"; split_status: "active" | "removed"; removed_reason: string | null; created_by_email: string }>(
    `select x.*, s.id::text as id, s.method, s.batch_id::text, s.job_id::text, s.metal, s.amount::text as split_amount, s.source, s.status as split_status, s.removed_reason, s.created_by_email
       from workshop_cost_splits s join (${LINE_SQL}) x on x.bill_line_id = s.bill_line_id::text ${where} order by s.id desc`,
    params,
  );
  if (rows.rows.length === 0) return [];
  const shares = await tx.query<{ split_id: string; job_id: string; order_name: string | null; description: string; amount: string; moved_on: string | null }>(
    `select c.split_id::text, c.job_id::text, j.order_name, j.description, c.amount::text, c.moved_on::text
       from workshop_job_costs c join workshop_jobs j on j.id = c.job_id where c.split_id = any($1::bigint[]) order by c.id`,
    [rows.rows.map((row) => row.id)],
  );
  return rows.rows.map((row) => ({
    ...toLine(row),
    amount: row.split_amount,
    id: row.id,
    method: row.method,
    batchId: row.batch_id,
    jobId: row.job_id,
    metal: row.metal,
    source: row.source,
    status: row.split_status,
    removedReason: row.removed_reason,
    createdByEmail: row.created_by_email,
    shares: shares.rows.filter((share) => share.split_id === row.id).map((share) => ({ jobId: share.job_id, orderName: share.order_name, description: share.description, amount: share.amount, movedOn: share.moved_on })),
  }));
}

/** Bill lines put on jobs, the latest first (WKC5). */
export async function listCostSplits(tx: OrgTx, input: { includeRemoved?: unknown } = {}): Promise<CostSplit[]> {
  await requireJobs(tx);
  return splitsWhere(tx, input.includeRemoved === true || input.includeRemoved === "true" ? "" : "where s.status = 'active'", []);
}

export async function getCostSplit(tx: OrgTx, idInput: unknown): Promise<CostSplit> {
  await requireJobs(tx);
  const found = await splitsWhere(tx, "where s.id = $1", [requireId(idInput, "splitId")]);
  if (!found[0]) throw new NotFoundError("That cost isn't there.");
  return found[0];
}

/** The jobs a batch split falls on, each with its measure (WKC2, WKC3). */
async function batchParts(tx: OrgTx, batchId: string, method: "weight" | "even", metal: string | null): Promise<Array<{ jobId: string; measure: string }>> {
  const batch = await tx.query<{ status: string }>("select status from workshop_batches where id = $1", [batchId]);
  if (!batch.rows[0] || batch.rows[0].status !== "active") throw new ValidationError("That batch isn't there.");
  const items = await tx.query<{ job_id: string; order_name: string | null; description: string; quantity: string; metal: string | null; weight_grams: string | null }>(
    `select i.job_id::text, j.order_name, j.description, trim_scale(j.quantity)::text as quantity, j.metal, i.weight_grams::text
       from workshop_batch_items i join workshop_jobs j on j.id = i.job_id where i.batch_id = $1 order by i.id`,
    [batchId],
  );
  if (method === "even") return items.rows.map((item) => ({ jobId: item.job_id, measure: item.quantity }));
  const metals = [...new Set(items.rows.map((item) => item.metal).filter((name): name is string => name !== null))];
  const of = items.rows.filter((item) => item.metal !== null && item.metal.toLowerCase() === metal!.toLowerCase());
  if (of.length === 0) throw new ValidationError(`No piece in that batch is ${metal}.${metals.length ? ` Its metals: ${metals.join(", ")}.` : " None of its pieces has a metal."}`);
  const unweighed = of.filter((item) => item.weight_grams === null);
  if (unweighed.length) throw new ValidationError(`Every ${metal} piece in the batch needs a weight first. Missing: ${unweighed.map((item) => jobWords({ orderName: item.order_name, description: item.description })).join("; ")}.`);
  return of.map((item) => ({ jobId: item.job_id, measure: item.weight_grams! }));
}

/**
 * Puts a bill line's cost on jobs (WKC2-WKC5): by weight across the pieces
 * of one metal in a batch, evenly per piece across a batch, or all on one
 * job. The line must be on an approved bill and coded to the work in
 * progress account. A share for a job already sent goes straight to cost
 * of sales (WKC7). Bookkeepers and up.
 */
export async function splitBillLine(
  tx: OrgTx,
  input: { billLineId: unknown; method: unknown; batchId?: unknown; jobId?: unknown; metal?: unknown; source?: unknown; operationKey?: string | null },
): Promise<{ created: boolean; split: CostSplit }> {
  requireJobRole(tx, "Putting a cost on jobs");
  const accounts = await requireCosting(tx);
  if (input.operationKey) {
    const earlier = await tx.query<{ id: string }>("select id::text from workshop_cost_splits where operation_key = $1", [input.operationKey]);
    if (earlier.rows[0]) return { created: false, split: await getCostSplit(tx, earlier.rows[0].id) };
  }
  const billLineId = requireId(input.billLineId, "billLineId");
  const method = requireOneOf(input.method, "Method", SPLIT_METHODS);
  const line = (await tx.query<LineRow>(`${LINE_SQL} where l.id = $1 for update of l`, [billLineId])).rows[0];
  if (!line) throw new NotFoundError("That bill line isn't there.");
  if (line.status !== "approved") throw new ValidationError(line.status === "draft" ? "That bill is still a draft. Approve it first." : "That bill is voided.");
  if (line.account_id !== accounts.wip.id) throw new ValidationError(`That bill line isn't coded to ${accounts.wip.code} ${accounts.wip.name}, so its cost isn't in work in progress.`);
  if ((await tx.query("select 1 from workshop_cost_splits where bill_line_id = $1 and status = 'active'", [billLineId])).rowCount) throw new ConflictError("That bill line is on jobs already. Remove that first to put it somewhere else.");
  if (isZero(dec(line.amount))) throw new ValidationError("That bill line has nothing to put on a job.");

  let batchId: string | null = null;
  let jobId: string | null = null;
  let metal: string | null = null;
  let shares: Share[];
  if (method === "job") {
    jobId = requireId(input.jobId, "jobId");
    const job = await tx.query<{ status: string }>("select status from workshop_jobs where id = $1", [jobId]);
    if (!job.rows[0] || job.rows[0].status !== "active") throw new ValidationError("That job isn't there.");
    shares = [{ jobId, amount: line.amount }];
  } else {
    batchId = requireId(input.batchId, "batchId");
    if (method === "weight") metal = requireString(input.metal, "Metal", { maxLength: 60 }).trim();
    shares = splitAmount(line.amount, await batchParts(tx, batchId, method, metal));
  }
  const inserted = await tx.query<{ id: string }>(
    `insert into workshop_cost_splits (bill_line_id, method, batch_id, job_id, metal, amount, cost_date, source, operation_key, created_by_email)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning id::text`,
    [billLineId, method, batchId, jobId, metal, line.amount, line.bill_date, input.source === "ai" ? "ai" : "typed", input.operationKey ?? null, tx.actor.email],
  );
  const id = inserted.rows[0].id;
  for (const share of shares) await tx.query("insert into workshop_job_costs (split_id, job_id, amount) values ($1, $2, $3)", [id, share.jobId, share.amount]);
  await writeAuditEvent(tx, { eventType: "workshop.cost_split", entityType: "workshop_cost_split", entityId: id, details: { billLineId, method, batchId, jobId, metal, amount: line.amount, jobs: shares.length } });
  await settleJobCosts(tx);
  return { created: true, split: await getCostSplit(tx, id) };
}

/**
 * Takes a bill line's cost off its jobs (WKC9): kept, marked removed with
 * the reason. Shares already in cost of sales are moved back to work in
 * progress first, so the line can be put somewhere else. Bookkeepers and up.
 */
export async function removeCostSplit(tx: OrgTx, idInput: unknown, input: { reason: unknown }): Promise<CostSplit> {
  requireJobRole(tx, "Removing a cost from jobs");
  const accounts = await requireCosting(tx);
  const reason = requireString(input.reason, "Reason", { maxLength: 500 });
  const id = requireId(idInput, "splitId");
  const split = await tx.query<{ status: string }>("select status from workshop_cost_splits where id = $1 for update", [id]);
  if (!split.rows[0]) throw new NotFoundError("That cost isn't there.");
  if (split.rows[0].status !== "active") throw new ValidationError("That cost is removed already.");
  const moved = await tx.query<CostRow>(`${COST_SQL} where c.split_id = $1 and c.moved_on is not null order by c.id for update of c`, [id]);
  await moveBack(tx, accounts, moved.rows, await jobsById(tx, [...new Set(moved.rows.map((row) => row.job_id))]), "its cost was taken off the job");
  await tx.query("update workshop_cost_splits set status = 'removed', removed_reason = $2 where id = $1", [id, reason]);
  await writeAuditEvent(tx, { eventType: "workshop.cost_split_removed", entityType: "workshop_cost_split", entityId: id, details: { reason, movedBack: moved.rows.length } });
  return getCostSplit(tx, id);
}

// Moving between work in progress and cost of sales --------------------------------------------

type CostRow = { id: string; job_id: string; amount: string; moved_on: string | null; cost_date: string };
const COST_SQL = `select c.id::text, c.job_id::text, c.amount::text, c.moved_on::text, s.cost_date::text from workshop_job_costs c join workshop_cost_splits s on s.id = c.split_id`;

/** Never dated in a locked period: the day after the lock date instead. */
async function openDate(tx: OrgTx, wanted: string): Promise<string> {
  const lock = (await getPeriodControls(tx)).lockDate;
  return lock !== null && wanted <= lock ? addDays(lock, 1) : wanted;
}

async function postMove(tx: OrgTx, date: string, debit: CostAccount, credit: CostAccount, amount: Decimal, reference: string, description: string): Promise<string> {
  const key = (await tx.query<{ n: string }>("select nextval('workshop_cost_move_seq')::text as n")).rows[0].n;
  const lines = [
    { accountCode: debit.code, debitAmount: money(amount), creditAmount: "0", description },
    { accountCode: credit.code, debitAmount: "0", creditAmount: money(amount), description },
  ];
  const posted = await postJournalBody(tx, SOURCE, `workshop:move:${key}`, parseJournalBody(tx, { postingDate: date, reference: reference.slice(0, 100), description: description.slice(0, 500), lines }, { internal: true }), { origin: "workshop" });
  return posted.journal.id;
}

function byJobAndDate(rows: readonly CostRow[], dateOf: (row: CostRow) => string): Map<string, CostRow[]> {
  const groups = new Map<string, CostRow[]>();
  for (const row of rows) {
    const key = `${row.job_id}|${dateOf(row)}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return groups;
}

async function moveBack(tx: OrgTx, accounts: CostingAccounts, rows: readonly CostRow[], jobs: ReadonlyMap<string, Job>, why: string): Promise<number> {
  for (const [key, group] of byJobAndDate(rows, (row) => row.moved_on!)) {
    const [jobId, movedOn] = key.split("|");
    const job = jobs.get(jobId);
    const amount = total(group.map((row) => row.amount));
    if (!isZero(amount)) {
      const date = await openDate(tx, movedOn);
      const journalId = await postMove(tx, date, accounts.wip, accounts.cost, amount, `Job ${jobId} cost back`, `${job ? jobWords(job) : `Job ${jobId}`}: cost back to work in progress, because ${why}.`);
      await writeAuditEvent(tx, { eventType: "workshop.cost_moved_back", entityType: "workshop_job", entityId: jobId, details: { amount: money(amount), date, journalId } });
    }
    await tx.query("update workshop_job_costs set moved_on = null, moved_journal_id = null where id = any($1::bigint[])", [group.map((row) => row.id)]);
  }
  return rows.length;
}

/**
 * Puts every job's costs where they belong (WKC6-WKC8, WKC10): a job that's
 * been sent to the client (or cancelled) has its costs in cost of sales,
 * dated the day it was sent, or the bill's date when the bill came later;
 * any other job has them in work in progress. Run after anything that can
 * change where a job is at. Does nothing while costing isn't set up.
 * First, a piece sent to the client has its casting or plating marked back
 * (WKF1-WKF3), whether costing is set up or not.
 */
export async function settleJobCosts(tx: OrgTx): Promise<{ moved: number; movedBack: number }> {
  if (!(await getJobSettings(tx)).enabled) return { moved: 0, movedBack: 0 };
  await markSentPiecesBack(tx);
  const accounts = await costingAccounts(tx);
  if (!accounts) return { moved: 0, movedBack: 0 };
  const rows = await tx.query<CostRow>(`${COST_SQL} where s.status = 'active' order by c.id for update of c`);
  if (rows.rows.length === 0) return { moved: 0, movedBack: 0 };
  const today = todayIsoDate();
  const jobs = await jobsById(tx, [...new Set(rows.rows.map((row) => row.job_id))], today);
  const finished = (row: CostRow) => {
    const job = jobs.get(row.job_id);
    return job !== undefined && job.status === "active" && job.state !== "open";
  };
  const out = rows.rows.filter((row) => row.moved_on === null && finished(row));
  const back = rows.rows.filter((row) => row.moved_on !== null && !finished(row));
  const later = (a: string, b: string) => (a > b ? a : b);
  const wanted = (row: CostRow) => {
    const job = jobs.get(row.job_id)!;
    return later(job.state === "done" && job.reachedOn ? job.reachedOn : today, row.cost_date);
  };
  for (const [key, group] of byJobAndDate(out, wanted)) {
    const [jobId, day] = key.split("|");
    const job = jobs.get(jobId)!;
    const amount = total(group.map((row) => row.amount));
    const date = await openDate(tx, day);
    if (isZero(amount)) {
      // Nothing to post for a nil share: it's marked settled by leaving it alone.
      continue;
    }
    const locked = date !== day ? ` Dated ${formatDate(date)}, not ${formatDate(day)}, because the books are locked.` : "";
    const journalId = await postMove(tx, date, accounts.cost, accounts.wip, amount, `Job ${jobId} ${job.state === "done" ? "sent" : "cancelled"}`, `${jobWords(job)}: cost to cost of sales, ${job.state === "done" ? "sent to the client" : "cancelled"}.${locked}`);
    await tx.query("update workshop_job_costs set moved_on = $2, moved_journal_id = $3 where id = any($1::bigint[]) and amount > 0", [group.map((row) => row.id), date, journalId]);
    await writeAuditEvent(tx, { eventType: "workshop.cost_moved", entityType: "workshop_job", entityId: jobId, details: { amount: money(amount), date, journalId } });
  }
  const movedBack = await moveBack(tx, accounts, back, jobs, "the job isn't sent after all");
  return { moved: out.filter((row) => !isZero(dec(row.amount))).length, movedBack };
}

// Reading -------------------------------------------------------------------------------------

export type JobCost = { splitId: string; billId: string; contactName: string; supplierInvoiceNumber: string; billDate: string; description: string; method: SplitMethod; amount: string; movedOn: string | null };

/** What's been put on a job, the oldest first, and its total (WKC5). */
export async function jobCosts(tx: OrgTx, jobIdInput: unknown): Promise<{ costs: JobCost[]; costTotal: string; inWorkInProgress: string }> {
  const rows = await tx.query<{ split_id: string; bill_id: string; contact_name: string; supplier_invoice_number: string; bill_date: string; description: string; method: SplitMethod; amount: string; moved_on: string | null }>(
    `select s.id::text as split_id, b.id::text as bill_id, ct.name as contact_name, b.supplier_invoice_number, b.bill_date::text, l.description, s.method, c.amount::text, c.moved_on::text
       from workshop_job_costs c join workshop_cost_splits s on s.id = c.split_id join bill_lines l on l.id = s.bill_line_id join bills b on b.id = l.bill_id join contacts ct on ct.id = b.contact_id
      where c.job_id = $1 and s.status = 'active' order by b.bill_date, c.id`,
    [requireId(jobIdInput, "jobId")],
  );
  const costs = rows.rows.map((row) => ({ splitId: row.split_id, billId: row.bill_id, contactName: row.contact_name, supplierInvoiceNumber: row.supplier_invoice_number, billDate: row.bill_date, description: row.description, method: row.method, amount: row.amount, movedOn: row.moved_on }));
  return { costs, costTotal: money(total(costs.map((cost) => cost.amount))), inWorkInProgress: money(total(costs.filter((cost) => cost.movedOn === null).map((cost) => cost.amount))) };
}

export type WorkInProgress = {
  asAt: string;
  account: CostAccount;
  costAccount: CostAccount;
  jobs: Array<{ jobId: string; orderName: string | null; contactName: string | null; description: string; waitingOn: string | null; amount: string }>;
  /** On jobs, not yet sent. */
  onJobs: string;
  /** Coded to the account on approved bills, not put on a job yet. */
  notOnJobs: string;
  /** The account's balance in the ledger. */
  ledgerBalance: string;
  /** The ledger balance less both of the above: anything else posted to the account. Nil when it all ties up. */
  difference: string;
};

/**
 * Work in progress as at a day (WKC11): each unsent job with what's on it,
 * what's coded to the account but not on a job yet, and the account's
 * balance in the ledger, so the three can be tied up. For a past day it's
 * worked out from what's on jobs now, so a cost put on, taken off or moved
 * since then shows as it stands today.
 */
export async function workInProgress(tx: OrgTx, input: { asAt?: unknown } = {}): Promise<WorkInProgress> {
  const accounts = await requireCosting(tx);
  const today = todayIsoDate();
  const asAt = parseOptionalIsoDate(input.asAt, "As at") ?? today;
  const rows = await tx.query<{ job_id: string; amount: string }>(
    `select c.job_id::text, sum(c.amount)::text as amount from workshop_job_costs c join workshop_cost_splits s on s.id = c.split_id
      where s.status = 'active' and s.cost_date <= $1 and (c.moved_on is null or c.moved_on > $1) group by c.job_id having sum(c.amount) > 0`,
    [asAt],
  );
  const jobs = await jobsById(tx, rows.rows.map((row) => row.job_id), today);
  const list = rows.rows
    .map((row) => {
      const job = jobs.get(row.job_id);
      return { jobId: row.job_id, orderName: job?.orderName ?? null, contactName: job?.contactName ?? null, description: job?.description ?? "", waitingOn: job?.waitingOn ?? null, amount: row.amount };
    })
    .sort((a, b) => Number(a.jobId) - Number(b.jobId));
  const loose = await tx.query<{ amount: string }>(
    `select coalesce(sum(round(coalesce(l.base_net_amount, l.net_amount), 2)), 0)::text as amount from bill_lines l join bills b on b.id = l.bill_id
      where b.status = 'approved' and l.account_id = $1 and b.bill_date <= $2 and not exists (select 1 from workshop_cost_splits s where s.bill_line_id = l.id and s.status = 'active')`,
    [accounts.wip.id, asAt],
  );
  const ledger = await tx.query<{ amount: string }>(
    `select coalesce(sum(l.debit_amount - l.credit_amount), 0)::text as amount from ledger_journal_lines l join ledger_journals j on j.id = l.journal_id where l.account_id = $1 and j.posting_date <= $2`,
    [accounts.wip.id, asAt],
  );
  const onJobs = total(list.map((job) => job.amount));
  const notOnJobs = dec(loose.rows[0].amount);
  const ledgerBalance = dec(ledger.rows[0].amount);
  return { asAt, account: accounts.wip, costAccount: accounts.cost, jobs: list, onJobs: money(onJobs), notOnJobs: money(notOnJobs), ledgerBalance: money(ledgerBalance), difference: money(sub(sub(ledgerBalance, onJobs), notOnJobs)) };
}
