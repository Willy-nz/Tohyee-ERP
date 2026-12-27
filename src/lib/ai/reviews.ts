import { writeAuditEvent } from "@/lib/audit";
import { businessTimeZone, isoDateAt } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ForbiddenError } from "@/lib/errors";
import { addDays, monthStartOf } from "@/lib/financial-year";
import { accountingEnabled, requireAccounting } from "@/lib/organisations/accounting-switch";
import { requireOneOf } from "@/lib/validation";
import { frequencies, nextReview, reviewDate, reviewKinds, reviews, type Frequency, type ReviewKind } from "./review-schedule";

type Result = { at: string; count: number; summary: string; scheduled: boolean };
type Row = {
  kind: ReviewKind;
  cadence: Frequency;
  next_date: string | null;
  requested_at: string | null;
  retry_at: string | null;
  history: Result[];
};

function owner(tx: OrgTx) {
  if (!tx.actor.userId) throw new ForbiddenError("Sign in to use your review queue.");
  return tx.actor.userId;
}

export async function myReviews(tx: OrgTx) {
  // Read through an AI agent account, the checks are its person's (AGT7): it has none of its own. Only a person changes or runs them.
  const user = tx.actor.agentOf?.userId ?? owner(tx);
  if (!(await accountingEnabled(tx))) return { enabled: false, items: [], zone: businessTimeZone() };
  const rows = await tx.query<Row>(
    "select kind,cadence,next_date::text,requested_at,retry_at,history from accounting_reviews where user_id=$1", [user]);
  const items = reviewKinds.map(kind => {
    const row = rows.rows.find(item => item.kind === kind);
    return { kind, title: reviews[kind].title, cadence: row?.cadence ?? "off" as Frequency,
      nextDate: row?.next_date ?? null, requestedAt: row?.requested_at ?? null,
      retryAt: row?.retry_at ?? null, history: row?.history ?? [] };
  });
  return { enabled: true, zone: businessTimeZone(), items };
}

export type ReviewQueue = Awaited<ReturnType<typeof myReviews>>;

export async function changeReview(tx: OrgTx, body: Record<string, unknown>, now = new Date()) {
  const user = owner(tx);
  await requireAccounting(tx);
  const kind = requireOneOf(body.kind, "kind", reviewKinds);
  const action = requireOneOf(body.action, "action", ["run", "schedule"] as const);
  if (action === "run") {
    await tx.query(
      `insert into accounting_reviews (user_id,kind,requested_at) values ($1,$2,now())
       on conflict (user_id,kind) do update set requested_at=coalesce(accounting_reviews.requested_at, now()), retry_at=null`,
      [user, kind]);
  } else {
    const cadence = requireOneOf(body.cadence, "cadence", frequencies);
    const next = nextReview(isoDateAt(now), cadence);
    await tx.query(
      `insert into accounting_reviews (user_id,kind,cadence,next_date) values ($1,$2,$3,$4)
       on conflict (user_id,kind) do update set cadence=$3,next_date=$4,retry_at=null,
       requested_at=case when $3='off' then null else accounting_reviews.requested_at end`,
      [user, kind, cadence, next]);
    await writeAuditEvent(tx, { eventType: "accounting_review.schedule_changed", entityType: "accounting_review",
      entityId: kind, details: { cadence, next } });
  }
  return { kind, action };
}

async function check(tx: OrgTx, kind: ReviewKind, today: string) {
  if (kind === "bank") {
    const { rows: [row] } = await tx.query<{n:number; accounts:number; oldest:string|null}>(
      `select count(*)::int as n, count(distinct account_id)::int as accounts, min(line_date)::text as oldest
       from bank_statement_lines where status='unreconciled'`);
    return { count: row.n, summary: row.n ? `${row.n} lines across ${row.accounts} accounts. Oldest ${row.oldest}.` : "All imported lines reconciled or excluded." };
  }
  if (kind === "drafts") {
    const { rows: [row] } = await tx.query<{invoices:number; bills:number}>(
      `select (select count(*)::int from sales_invoices where status='draft') as invoices,
              (select count(*)::int from bills where status='draft') as bills`);
    return { count: row.invoices + row.bills, summary: `${row.invoices} draft invoices and ${row.bills} draft bills.` };
  }
  const { periodChecklist } = await import("@/lib/period-close/period-close");
  const result = await periodChecklist(tx, { periodEnd: addDays(monthStartOf(today), -1) });
  const warnings = result.checks.filter(item => item.status === "warning").map(item => item.title);
  return { count: result.warnings, summary: result.label + " · " + (warnings.join(", ") || "No checklist warnings.") };
}

export const duePredicate = "(requested_at is not null or next_date <= $1::date) and (retry_at is null or retry_at <= now())";

/** The lock, calculation and saved result are atomic. A crash leaves the request due. */
export async function runReview(tx: OrgTx, kind: ReviewKind, now = new Date()) {
  const user = owner(tx);
  if (!(await accountingEnabled(tx))) return;
  const { rows: [row] } = await tx.query<Row>(
    `select kind,cadence,next_date::text,requested_at,retry_at,history from accounting_reviews
     where user_id=$2 and kind=$3 and ${duePredicate} for update skip locked`,
    [reviewDate(now), user, kind]);
  if (!row) return;
  const today = isoDateAt(now);
  await tx.query("savepoint review_attempt");
  try {
    const result = await check(tx, kind, today);
    const history = [{ ...result, at: now.toISOString(), scheduled: !row.requested_at }, ...row.history.slice(0, 9)];
    const next = row.next_date && row.next_date <= reviewDate(now) ? nextReview(today, row.cadence) : row.next_date;
    await tx.query(
      `update accounting_reviews set next_date=$3, requested_at=null, retry_at=null, history=$4::jsonb
       where user_id=$1 and kind=$2`, [user, kind, next, JSON.stringify(history)]);
    await tx.query("release savepoint review_attempt");
  } catch (error) {
    await tx.query("rollback to savepoint review_attempt");
    await tx.query("update accounting_reviews set retry_at=now()+interval '1 hour' where user_id=$1 and kind=$2", [user,kind]);
    console.warn("[tohyee] Accounting review failed", kind, error instanceof Error ? error.name : "unknown");
  }
}
