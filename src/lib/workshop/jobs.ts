import { roleAtLeast } from "@/lib/auth/roles";
import { writeAuditEvent } from "@/lib/audit";
import { parseOptionalIsoDate, todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import {
  type BatchFacts,
  furthestStatusStage,
  guessMetal,
  guessPlated,
  guessProductKind,
  guessStatusTagStage,
  JOB_KINDS,
  type JobFacts,
  type JobKind,
  type JobProgress,
  jobProgress,
  PRODUCT_KINDS,
  type ProductKind,
  productKey,
  RECORDED_STAGES,
  type RecordedStage,
  STAGE_WORDS,
  STATUS_TAG_STAGES,
  type StatusTagStage,
  statusTagKey,
  type BatchKind,
  JOB_PURPOSES,
  type JobPurpose,
  type JobUrgency,
  jobDue,
  jobUrgency,
  type Turnaround,
} from "@/lib/workshop/rules";
import { optionalId, optionalString, requireId, requireOneOf, requireString } from "@/lib/validation";
import { type CostingAccounts, costingAccounts, type JobCost, jobCosts, setCostingAccounts, settleJobCosts } from "@/lib/workshop/costs";
import { markSentPiecesBack, reopenSentPieces } from "@/lib/workshop/sent-back";

/*
 * Made-to-order jobs (examples WK1-WK16, following common practice, not
 * yet reviewed). A job is one piece (or kit) made for a customer's order.
 * Jobs are made from a connected shop's order lines on their own, or added
 * by hand. Where a job is at is worked out (rules.ts); this file reads
 * what's known and keeps the little a person records.
 *
 * Nothing here posts to the books itself. What a job costs is in costs.ts;
 * recording or undoing "sent to the client" here has it move the job's cost.
 */

export type JobSettings = { enabled: boolean; castingNote: string | null; platingNote: string | null; turnaround: Turnaround };
/** The settings with the two costing accounts, or null while costing isn't set up (WKC1). */
export type WorkshopSettings = JobSettings & { costing: CostingAccounts | null };

export async function getWorkshopSettings(tx: OrgTx): Promise<WorkshopSettings> {
  return { ...(await getJobSettings(tx)), costing: await costingAccounts(tx) };
}

export async function getJobSettings(tx: OrgTx): Promise<JobSettings> {
  const row = await tx.query<{ enabled: boolean; casting_note: string | null; plating_note: string | null; piece_weeks: number | null; plated_extra_weeks: number | null; kit_working_days: number | null }>(
    "select enabled, casting_note, plating_note, piece_weeks, plated_extra_weeks, kit_working_days from workshop_settings where id = true",
  );
  const found = row.rows[0];
  return {
    enabled: found?.enabled === true,
    castingNote: found?.casting_note ?? null,
    platingNote: found?.plating_note ?? null,
    turnaround: { pieceWeeks: found?.piece_weeks ?? null, platedExtraWeeks: found?.plated_extra_weeks ?? null, kitWorkingDays: found?.kit_working_days ?? null },
  };
}

export function requireJobRole(tx: OrgTx, what: string, role: "bookkeeper" | "admin" = "bookkeeper") {
  if (tx.actor.role && !roleAtLeast(tx.actor.role, role)) throw new ForbiddenError(`${what} needs the ${role} role or higher.`);
}

export async function requireJobs(tx: OrgTx): Promise<void> {
  if (!(await getJobSettings(tx)).enabled) throw new ValidationError("Workshop is off. An admin can turn it on under Settings, Modules.");
}

/**
 * Turns Workshop on or off (WK1), and keeps the notes that start each casting
 * and plating batch's note. Turning it on makes jobs from the orders
 * already in. Admins.
 */
export async function updateJobSettings(tx: OrgTx, input: { enabled?: unknown; castingNote?: unknown; platingNote?: unknown; wipAccountCode?: unknown; costAccountCode?: unknown; pieceWeeks?: unknown; platedExtraWeeks?: unknown; kitWorkingDays?: unknown }): Promise<WorkshopSettings & { jobsMade: number }> {
  requireJobRole(tx, "Changing the Workshop settings", "admin");
  const before = await getJobSettings(tx);
  if (input.enabled !== undefined && typeof input.enabled !== "boolean") throw new ValidationError("enabled must be true or false.");
  const enabled = input.enabled === undefined ? before.enabled : input.enabled;
  const castingNote = input.castingNote === undefined ? before.castingNote : optionalString(input.castingNote, "Casting note", { maxLength: 4000 });
  const platingNote = input.platingNote === undefined ? before.platingNote : optionalString(input.platingNote, "Plating note", { maxLength: 4000 });
  // The usual turnaround (WKD1): a whole number, or null for "not said".
  const count = (value: unknown, was: number | null, what: string, min: number, max: number): number | null => {
    if (value === undefined) return was;
    if (value === null || value === "") return null;
    const number = typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value.trim()) : value;
    if (typeof number !== "number" || !Number.isInteger(number) || number < min || number > max) throw new ValidationError(`${what} must be a whole number from ${min} to ${max}, or empty.`);
    return number;
  };
  const pieceWeeks = count(input.pieceWeeks, before.turnaround.pieceWeeks, "Weeks to make a piece", 1, 52);
  const platedExtraWeeks = count(input.platedExtraWeeks, before.turnaround.platedExtraWeeks, "Weeks more for a plated piece", 0, 52);
  const kitWorkingDays = count(input.kitWorkingDays, before.turnaround.kitWorkingDays, "Working days to send a kit", 1, 30);
  await tx.query(
    "update workshop_settings set enabled = $1, casting_note = $2, plating_note = $3, updated_by_email = $4, updated_at = now(), piece_weeks = $5, plated_extra_weeks = $6, kit_working_days = $7 where id = true",
    [enabled, castingNote, platingNote, tx.actor.email, pieceWeeks, platedExtraWeeks, kitWorkingDays],
  );
  if (pieceWeeks !== before.turnaround.pieceWeeks || platedExtraWeeks !== before.turnaround.platedExtraWeeks || kitWorkingDays !== before.turnaround.kitWorkingDays) {
    await writeAuditEvent(tx, { eventType: "workshop.turnaround_changed", entityType: "organisation", entityId: tx.organisationId, details: { pieceWeeks, platedExtraWeeks, kitWorkingDays } });
  }
  if (enabled !== before.enabled) await writeAuditEvent(tx, { eventType: enabled ? "workshop.turned_on" : "workshop.turned_off", entityType: "organisation", entityId: tx.organisationId, details: {} });
  if (input.wipAccountCode !== undefined || input.costAccountCode !== undefined) await setCostingAccounts(tx, { wipAccountCode: input.wipAccountCode, costAccountCode: input.costAccountCode });
  const jobsMade = enabled ? await makeJobsFromOrders(tx) : 0;
  if (enabled) await applyShopStatus(tx);
  if (enabled) await markSentPiecesBack(tx);
  if (enabled) await settleJobCosts(tx);
  return { ...(await getWorkshopSettings(tx)), jobsMade };
}

// Products ---------------------------------------------------------------------------------

export type JobProduct = { productKey: string; kind: ProductKind; chosen: boolean; lines: number };

/** Every product seen on the shop's order lines, with how its lines are treated and whether a person chose that (WK2). */
export async function listJobProducts(tx: OrgTx): Promise<JobProduct[]> {
  await requireJobs(tx);
  const lines = await tx.query<{ description: string; lines: number }>("select description, count(*)::int as lines from sales_platform_held_lines where line_kind = 'line' group by description");
  const chosen = await tx.query<{ product_key: string; kind: ProductKind }>("select product_key, kind from workshop_products");
  const kinds = new Map(chosen.rows.map((row) => [row.product_key, row.kind]));
  const counts = new Map<string, number>();
  for (const line of lines.rows) counts.set(productKey(line.description), (counts.get(productKey(line.description)) ?? 0) + line.lines);
  for (const key of kinds.keys()) if (!counts.has(key)) counts.set(key, 0);
  return [...counts.entries()]
    .map(([key, count]) => ({ productKey: key, kind: kinds.get(key) ?? guessProductKind(key), chosen: kinds.has(key), lines: count }))
    .sort((a, b) => a.productKey.localeCompare(b.productKey));
}

/**
 * Says how a product's order lines are treated from now on (WK2). Its jobs
 * still open follow: "not a job" removes them, and piece or kit changes
 * their kind. Bookkeepers and up.
 */
export async function setJobProductKind(tx: OrgTx, input: { productKey: unknown; kind: unknown }): Promise<{ product: JobProduct; jobsRemoved: number; jobsChanged: number; jobsMade: number }> {
  await requireJobs(tx);
  requireJobRole(tx, "Changing how a product is treated");
  const key = productKey(requireString(input.productKey, "Product", { maxLength: 300 }));
  const kind = requireOneOf(input.kind, "Kind", PRODUCT_KINDS);
  await tx.query("insert into workshop_products (product_key, kind, set_by_email) values ($1, $2, $3) on conflict (product_key) do update set kind = excluded.kind, set_by_email = excluded.set_by_email, set_at = now()", [key, kind, tx.actor.email]);
  const jobs = await tx.query<{ id: string; kind: JobKind; description: string; kit_in_line: boolean }>("select id::text, kind, description, kit_in_line from workshop_jobs where source = 'order' and status = 'active' for update");
  let jobsRemoved = 0;
  let jobsChanged = 0;
  for (const job of jobs.rows) {
    if (productKey(job.description) !== key) continue;
    if (kind === "not_a_job") {
      await tx.query("update workshop_jobs set kit_job_id = null where kit_job_id = $1", [job.id]);
      await tx.query("update workshop_jobs set status = 'removed', removed_reason = $2 where id = $1", [job.id, "Its product was marked as not a job."]);
      jobsRemoved += 1;
    } else if (job.kind !== (kind === "kit" ? "kit" : "piece")) {
      if (kind === "kit") await tx.query("update workshop_jobs set kind = 'kit', kit_job_id = null, plated = false, kit_in_line = false where id = $1", [job.id]);
      else await tx.query("update workshop_jobs set kind = 'piece', plated = $2, metal = coalesce(metal, $3), kit_in_line = $4, kit_job_id = case when $4 then null else kit_job_id end where id = $1", [job.id, guessPlated(job.description), guessMetal(job.description), kind === "piece_with_kit"]);
      if (kind !== "kit") await tx.query("update workshop_jobs set kit_job_id = null where kit_job_id = $1", [job.id]);
      jobsChanged += 1;
    } else if (job.kind === "piece" && job.kit_in_line !== (kind === "piece_with_kit")) {
      // WKL3: the same piece, with or without its kit in the line.
      await tx.query("update workshop_jobs set kit_in_line = $2, kit_job_id = case when $2 then null else kit_job_id end where id = $1", [job.id, kind === "piece_with_kit"]);
      jobsChanged += 1;
    }
  }
  await writeAuditEvent(tx, { eventType: "workshop.product_kind_set", entityType: "workshop_product", entityId: key, details: { kind, jobsRemoved, jobsChanged } });
  const jobsMade = kind === "not_a_job" ? 0 : await makeJobsFromOrders(tx);
  const product = (await listJobProducts(tx)).find((entry) => entry.productKey === key) ?? { productKey: key, kind, chosen: true, lines: 0 };
  return { product, jobsRemoved, jobsChanged, jobsMade };
}

// Jobs from orders --------------------------------------------------------------------------

/**
 * Makes a job for each shop order line that hasn't one (WK2): a piece or a
 * kit by its product, none for a product marked "not a job", a line wholly
 * refunded, or shipping. A piece in an order with one kit uses that kit;
 * with none, it uses the customer's one earlier kit job if they have just
 * one. Called after each sync, and when Workshop is turned on. Does nothing
 * while Workshop is off.
 */
export async function makeJobsFromOrders(tx: OrgTx, connectionId?: string): Promise<number> {
  if (!(await getJobSettings(tx)).enabled) return 0;
  // WKL1: every line the shop has on an order, held by the books or not (a line added by editing the
  // order, or an order from before sales were held until sent). A held line whose order's lines
  // haven't been read yet is still taken from the held lines, as before.
  const lines = await tx.query<{ connection_id: string; order_external_id: string; line_external_id: string; description: string; quantity: string; order_name: string | null; contact_id: string | null; held: boolean; unfulfilled: string | null; order_tags: string[] | null }>(
    `with lines as (
       select ol.connection_id, ol.order_external_id, ol.line_external_id, coalesce(h.description, ol.name) as description, coalesce(h.quantity, ol.current_quantity, ol.quantity) as quantity,
              (h.id is not null) as held, ol.unfulfilled_quantity as unfulfilled, ol.position, coalesce(h.id, 0) as held_id
         from sales_platform_order_lines ol
         left join sales_platform_held_lines h on h.connection_id = ol.connection_id and h.order_external_id = ol.order_external_id and h.line_kind = 'line' and h.line_external_id = ol.line_external_id
        where coalesce(ol.current_quantity, ol.quantity) > 0 and ol.requires_shipping and (h.id is null or h.refunded_quantity < h.quantity)
       union all
       select h.connection_id, h.order_external_id, h.line_external_id, h.description, h.quantity, true, null, 0, h.id
         from sales_platform_held_lines h
        where h.line_kind = 'line' and h.refunded_quantity < h.quantity
          and not exists (select 1 from sales_platform_order_lines ol where ol.connection_id = h.connection_id and ol.order_external_id = h.order_external_id and ol.line_external_id = h.line_external_id)
     )
     select l.connection_id::text, l.order_external_id, l.line_external_id, l.description, trim_scale(l.quantity)::text as quantity, coalesce(d.name, od.order_name) as order_name, d.contact_id::text,
            l.held, l.unfulfilled::text, od.order_tags
       from lines l
       left join sales_platform_documents d on d.connection_id = l.connection_id and d.record_kind = 'order' and d.external_id = l.order_external_id
       left join sales_platform_order_details od on od.connection_id = l.connection_id and od.order_external_id = l.order_external_id
      where ($1::bigint is null or l.connection_id = $1)
        and not exists (select 1 from workshop_jobs j where j.source = 'order' and j.connection_id = l.connection_id and j.order_external_id = l.order_external_id and j.line_external_id = l.line_external_id)
      order by l.connection_id, l.order_external_id, l.held_id, l.position`,
    [connectionId ?? null],
  );
  if (lines.rows.length === 0) return 0;
  const chosen = await tx.query<{ product_key: string; kind: ProductKind }>("select product_key, kind from workshop_products");
  const kinds = new Map(chosen.rows.map((row) => [row.product_key, row.kind]));
  const context = await jobContext(tx, todayIsoDate());
  const orders = new Set<string>();
  let made = 0;
  for (const line of lines.rows) {
    const key = productKey(line.description);
    const productKind = kinds.get(key) ?? guessProductKind(key);
    if (productKind === "not_a_job") continue;
    // WKL2: a line the books never held is a job only while it's still being made: it's still to be
    // sent, or the shop's own status says the order is in hand. Years of finished orders aren't jobs.
    if (!line.held) {
      const inHand = (line.order_tags ?? []).some((tag) => ["kit_sent", "impression_received", "polished"].includes(context.tagStage(tag)));
      if (!(Number(line.unfulfilled ?? "0") > 0) && !inHand) continue;
    }
    const kind: JobKind = productKind === "kit" ? "kit" : "piece";
    await tx.query(
      `insert into workshop_jobs (kind, source, connection_id, order_external_id, line_external_id, order_name, contact_id, description, quantity, metal, plated, created_by_email, kit_in_line)
       values ($1, 'order', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [kind, line.connection_id, line.order_external_id, line.line_external_id, line.order_name, line.contact_id, line.description.slice(0, 500), line.quantity, kind === "piece" ? guessMetal(line.description) : null, kind === "piece" && guessPlated(line.description), tx.actor.email, productKind === "piece_with_kit"],
    );
    orders.add(`${line.connection_id}\n${line.order_external_id}`);
    made += 1;
  }
  // Link each new piece to its kit: the one kit in its own order, else the customer's one kit job from another order.
  for (const order of orders) {
    const [connection, external] = order.split("\n");
    const pieces = await tx.query<{ id: string; contact_id: string | null }>("select id::text, contact_id::text from workshop_jobs where source = 'order' and connection_id = $1 and order_external_id = $2 and kind = 'piece' and not kit_in_line and status = 'active' and kit_job_id is null", [connection, external]);
    if (pieces.rows.length === 0) continue;
    const own = await tx.query<{ id: string }>("select id::text from workshop_jobs where source = 'order' and connection_id = $1 and order_external_id = $2 and kind = 'kit' and status = 'active'", [connection, external]);
    let kit: string | null = own.rows.length === 1 ? own.rows[0].id : null;
    if (!kit && own.rows.length === 0 && pieces.rows[0].contact_id) {
      const others = await tx.query<{ id: string }>("select id::text from workshop_jobs where kind = 'kit' and status = 'active' and contact_id = $1", [pieces.rows[0].contact_id]);
      if (others.rows.length === 1) kit = others.rows[0].id;
    }
    if (kit) await tx.query("update workshop_jobs set kit_job_id = $2 where id = any($1::bigint[])", [pieces.rows.map((piece) => piece.id), kit]);
  }
  if (made) await writeAuditEvent(tx, { eventType: "workshop.made_from_orders", entityType: "organisation", entityId: tx.organisationId, details: { made } });
  return made;
}

// Reading -------------------------------------------------------------------------------------

export type Job = {
  id: string;
  kind: JobKind;
  source: "order" | "typed" | "ai";
  orderName: string | null;
  invoiceId: string | null;
  invoiceNumber: string | null;
  contactId: string | null;
  contactName: string | null;
  description: string;
  quantity: string;
  metal: string | null;
  plated: boolean;
  kitJobId: string | null;
  /** For a kit: how many pieces use it. */
  piecesUsingKit: number;
  /** What a job with no order is for (WKR6). */
  purpose: JobPurpose | null;
  /** For the casting note (WKN3): one side or two, what tells it from the others, and what's to be done to it. */
  sides: "single" | "double" | null;
  features: string | null;
  finishNote: string | null;
  /** What's done to it that's charged on top (WKE4). */
  stones: number;
  stamps: number;
  engravings: number;
  /** The photo chosen for the note (WKN6); null: the one named "wax", else the newest. */
  notePhotoId: string | null;
  /** Its kit is in the same order line (WKL3): the shop's "sent" on the line is the kit going. */
  kitInLine: boolean;
  /** Something in the shop that looks like a mistake, for a person to check (WKL4). */
  check: string | null;
  /** The day it was last sent to be made again, and whether that was its casting or its plating (WKR1). */
  remadeOn: string | null;
  remadeKind: BatchKind | null;
  promisedOn: string | null;
  note: string | null;
  status: "active" | "removed";
  removedReason: string | null;
  createdAt: string;
  photos: number;
  /** Its newest picture, for a thumbnail: read from the record's own files address. */
  photoId: string | null;
  /** A person marked it a rush, or its order carries a tag that means one (WKD5). */
  rush: boolean;
  /** Marked a rush on the job itself (the tick a person can clear). */
  rushMarked: boolean;
  /** The day it's due (WKD1): the promised day, or worked out from the usual turnaround. Null when nothing says. */
  dueOn: string | null;
  dueFrom: "promised" | "turnaround" | null;
  /** Open, past the day it's due. */
  late: boolean;
  /** Days since it reached the stage it's at. */
  daysAtStage: number | null;
  /** How pressing it is and why (WKB9): the board's order and colours. */
  urgency: JobUrgency;
} & JobProgress;

type JobRow = {
  id: string;
  kind: JobKind;
  source: "order" | "typed" | "ai";
  order_name: string | null;
  invoice_id: string | null;
  invoice_number: string | null;
  contact_id: string | null;
  contact_name: string | null;
  description: string;
  quantity: string;
  metal: string | null;
  plated: boolean;
  kit_job_id: string | null;
  pieces_using_kit: number;
  photo_id: string | null;
  promised_on: string | null;
  purpose: JobPurpose | null;
  kit_in_line: boolean;
  sides: "single" | "double" | null;
  features: string | null;
  finish_note: string | null;
  stones: number;
  stamps: number;
  engravings: number;
  note_photo_id: string | null;
  remade_on: string | null;
  remade_kind: BatchKind | null;
  recorded_unknown: Partial<Record<RecordedStage, boolean>> | null;
  rush: boolean;
  order_tags: string[] | null;
  note: string | null;
  status: "active" | "removed";
  removed_reason: string | null;
  created_at: string;
  photos: number;
  invoiced_on: string | null;
  paid_on: string | null;
  line_sent_on: string | null;
  refunded: boolean;
  recorded: Partial<Record<RecordedStage, string>> | null;
  casting: BatchFacts | null;
  plating: BatchFacts | null;
};

const BATCH_SQL = (kind: string) => `
  (select jsonb_build_object('sentOn', b.sent_on::text, 'receivedOn', i.received_on::text, 'outcome', i.outcome)
     from workshop_batch_items i join workshop_batches b on b.id = i.batch_id
    where i.job_id = j.id and b.kind = '${kind}' and b.status = 'active'
    order by b.sent_on desc, b.id desc limit 1)`;

const WK_SQL = `
  select j.id::text, j.kind, j.source, j.order_name, inv.id::text as invoice_id, inv.invoice_number, j.contact_id::text, c.name as contact_name,
         j.description, trim_scale(j.quantity)::text as quantity, j.metal, j.plated, j.kit_job_id::text, j.promised_on::text, j.purpose, j.kit_in_line, j.sides, j.features, j.finish_note, j.stones, j.stamps, j.engravings, j.note_photo_id::text, j.remade_on::text, j.remade_kind, j.rush, j.note, j.status, j.removed_reason, j.created_at::text,
         (select count(*)::int from workshop_jobs p where p.kit_job_id = j.id and p.status = 'active') as pieces_using_kit,
         (select count(*)::int from record_attachments a where a.record_type = 'workshop_job' and a.record_id = j.id and a.removed_at is null) as photos,
         (select a.id::text from record_attachments a where a.record_type = 'workshop_job' and a.record_id = j.id and a.removed_at is null and a.content_type like 'image/%' order by a.id desc limit 1) as photo_id,
         (select od.order_tags from sales_platform_order_details od where j.source = 'order' and od.connection_id = j.connection_id and od.order_external_id = j.order_external_id) as order_tags,
         inv.invoice_date::text as invoiced_on,
         (select case when coalesce(sum(p.amount), 0) >= inv.total then max(p.payment_date)::text end from customer_payments p where p.invoice_id = inv.id and p.status = 'active') as paid_on,
         case when h.id is not null and h.sent_quantity > 0 and h.sent_quantity + h.refunded_quantity >= h.quantity then
           coalesce((select max(s.sent_on)::text from sales_platform_sent_lines sl join sales_platform_sent s on s.id = sl.sent_id where sl.held_line_id = h.id and s.reversed_at is null),
                    (select max(s.sent_on)::text from sales_platform_sent s where s.connection_id = h.connection_id and s.order_external_id = h.order_external_id and s.reversed_at is null))
              -- WKL1: a line the books never held is sent when the shop has none of it left to send. The day
              -- is the order's last shipment known, else the day the shop closed the order, else the day it was read.
              when h.id is null and ol.line_external_id is not null and ol.unfulfilled_quantity = 0 and coalesce(ol.current_quantity, ol.quantity) > 0 then
           coalesce((select max(s.sent_on)::text from sales_platform_sent s where s.connection_id = ol.connection_id and s.order_external_id = ol.order_external_id and s.reversed_at is null),
                    (select od.closed_at::date::text from sales_platform_order_details od where od.connection_id = ol.connection_id and od.order_external_id = ol.order_external_id),
                    ol.synced_at::date::text)
         end as line_sent_on,
         coalesce(h.refunded_quantity >= h.quantity, h.id is null and ol.current_quantity = 0, false) as refunded,
         (select jsonb_object_agg(e.stage, e.happened_on::text) from workshop_job_events e where e.job_id = j.id and e.undone_at is null) as recorded,
         (select jsonb_object_agg(e.stage, true) from workshop_job_events e where e.job_id = j.id and e.undone_at is null and e.date_unknown) as recorded_unknown,
         ${BATCH_SQL("casting")} as casting,
         ${BATCH_SQL("plating")} as plating
    from workshop_jobs j
    left join contacts c on c.id = j.contact_id
    left join sales_platform_documents d on j.source = 'order' and d.connection_id = j.connection_id and d.record_kind = 'order' and d.external_id = j.order_external_id
    left join sales_invoices inv on inv.id = coalesce(j.invoice_id, d.invoice_id) and inv.status = 'approved'
    left join sales_platform_held_lines h on j.source = 'order' and h.connection_id = j.connection_id and h.order_external_id = j.order_external_id and h.line_kind = 'line' and h.line_external_id = j.line_external_id
    left join sales_platform_order_lines ol on j.source = 'order' and ol.connection_id = j.connection_id and ol.order_external_id = j.order_external_id and ol.line_external_id = j.line_external_id`;

function factsOf(row: JobRow, kits: ReadonlyMap<string, JobRow>): JobFacts {
  const kit = row.kit_job_id ? kits.get(row.kit_job_id) : undefined;
  // WKR2: a piece made again starts over from its casting (or its plating). What was recorded for
  // the first go, up to the day it went again, is history: it no longer says where the piece is.
  const again = (day: string | null | undefined): string | null => (day && (!row.remade_on || day > row.remade_on) ? day : null);
  const recorded: Partial<Record<RecordedStage, string>> = row.recorded ?? {};
  // Its plating before a recast was of the piece that's been replaced.
  const plating = row.plating && row.remade_on && row.remade_kind === "casting" && row.plating.sentOn <= row.remade_on ? null : row.plating;
  // WKL3: a piece with its kit in the one line: the shop marking the line sent means the kit went.
  // The piece itself is sent when a person (or the shop's status) says so.
  if (row.kit_in_line) {
    return {
      kind: row.kind,
      plated: row.plated,
      invoicedOn: row.invoiced_on,
      paidOn: row.paid_on,
      lineSentOn: null,
      refunded: row.refunded,
      recorded,
      recordedUnknown: row.recorded_unknown ?? {},
      casting: row.casting,
      plating,
      kit: { lineSentOn: row.line_sent_on, recorded, recordedUnknown: row.recorded_unknown ?? {} },
    };
  }
  // WKL7: the shop says the line was sent, but the piece went to casting or plating on or after
  // that day: the workshop still has it, so the shop's "sent" was for something else (its kit, most
  // likely) and doesn't count.
  const stillBeingMade = (sent: string | null) => sent !== null && [row.casting, plating].some((batch) => batch !== null && batch.sentOn >= sent);
  return {
    kind: row.kind,
    plated: row.plated,
    invoicedOn: row.invoiced_on,
    paidOn: row.paid_on,
    lineSentOn: stillBeingMade(row.line_sent_on) ? null : again(row.line_sent_on),
    refunded: row.refunded,
    recorded,
    recordedUnknown: row.recorded_unknown ?? {},
    casting: row.casting,
    plating,
    kit: kit ? { lineSentOn: kit.line_sent_on, recorded: kit.recorded ?? {}, recordedUnknown: kit.recorded_unknown ?? {} } : null,
    kitUnused: row.kind === "kit" && row.pieces_using_kit === 0,
  };
}

/**
 * WKL4: the shop has the piece as sent but its kit, on the same order, as
 * not sent: most likely the wrong line was marked. Nothing is changed.
 */
function shopCheck(row: JobRow, kits: ReadonlyMap<string, JobRow>, progress: JobProgress): string | null {
  if (row.kind !== "piece" || row.kit_in_line || !row.kit_job_id) return null;
  const kit = kits.get(row.kit_job_id);
  if (!kit || kit.order_name !== row.order_name || kit.order_name === null) return null;
  const sent = progress.stages.find((entry) => entry.stage === "sent_to_client");
  if (sent?.how !== "worked_out" || kit.line_sent_on || kit.recorded?.kit_sent) return null;
  return "The shop has this piece as sent but its kit as not sent. If it was the kit that went, mark the kit sent in the shop instead.";
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** What every job in a read is worked out against: today, the usual turnaround, and what the shop's tags mean. */
type JobContext = { today: string; turnaround: Turnaround; tagStage: (tag: string) => StatusTagStage };

async function jobContext(tx: OrgTx, today: string): Promise<JobContext> {
  const chosen = new Map((await tx.query<{ tag_key: string; stage: StatusTagStage }>("select tag_key, stage from workshop_status_tags")).rows.map((row) => [row.tag_key, row.stage]));
  return {
    today,
    turnaround: (await getJobSettings(tx)).turnaround,
    tagStage: (tag) => {
      const key = statusTagKey(tag);
      return key === "" ? "none" : (chosen.get(key) ?? guessStatusTagStage(key));
    },
  };
}

function toJob(row: JobRow, kits: ReadonlyMap<string, JobRow>, context: JobContext): Job {
  const { today } = context;
  const progress = jobProgress(factsOf(row, kits));
  const open = progress.state === "open";
  const rush = row.rush || (row.order_tags ?? []).some((tag) => context.tagStage(tag) === "rush");
  const due = jobDue(
    { kind: row.kind, plated: row.plated, promisedOn: row.promised_on, orderedOn: row.invoiced_on ?? row.created_at.slice(0, 10), kitSent: progress.stages.some((entry) => entry.stage === "kit_sent" && entry.on !== null), impressionOn: progress.stages.find((entry) => entry.stage === "impression_received")?.on ?? null },
    context.turnaround,
  );
  const dueIn = due ? daysBetween(today, due.on) : null;
  const daysAtStage = progress.reachedOn ? Math.max(daysBetween(progress.reachedOn, today), 0) : null;
  const kitOut = progress.waitingOn === "impression_received" && (row.kind === "kit" ? progress.reached === "kit_sent" : progress.stages.some((entry) => entry.stage === "kit_sent" && entry.on !== null));
  return {
    id: row.id,
    kind: row.kind,
    source: row.source,
    orderName: row.order_name,
    invoiceId: row.invoice_id,
    invoiceNumber: row.invoice_number,
    contactId: row.contact_id,
    contactName: row.contact_name,
    description: row.description,
    quantity: row.quantity,
    metal: row.metal,
    plated: row.plated,
    kitJobId: row.kit_job_id,
    piecesUsingKit: row.pieces_using_kit,
    purpose: row.purpose,
    sides: row.sides,
    features: row.features,
    finishNote: row.finish_note,
    stones: row.stones,
    stamps: row.stamps,
    engravings: row.engravings,
    notePhotoId: row.note_photo_id,
    kitInLine: row.kit_in_line,
    check: shopCheck(row, kits, progress),
    remadeOn: row.remade_on,
    remadeKind: row.remade_kind,
    promisedOn: row.promised_on,
    note: row.note,
    status: row.status,
    removedReason: row.removed_reason,
    createdAt: row.created_at,
    photos: row.photos,
    photoId: row.photo_id,
    rush,
    rushMarked: row.rush,
    dueOn: due?.on ?? null,
    dueFrom: due?.from ?? null,
    late: open && dueIn !== null && dueIn < 0,
    daysAtStage,
    urgency: jobUrgency({ open, dueOn: due?.on ?? null, promised: due?.from !== "turnaround", dueIn, rush, redo: progress.redo, reached: progress.reached, waitingOn: progress.waitingOn, kitOut, daysAtStage }),
    ...progress,
  };
}

async function hydrate(tx: OrgTx, rows: JobRow[], today: string): Promise<Job[]> {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const missing = [...new Set(rows.map((row) => row.kit_job_id).filter((id): id is string => id !== null && !byId.has(id)))];
  if (missing.length) {
    const kits = await tx.query<JobRow>(`${WK_SQL} where j.id = any($1::bigint[])`, [missing]);
    for (const kit of kits.rows) byId.set(kit.id, kit);
  }
  const context = await jobContext(tx, today);
  return rows.map((row) => toJob(row, byId, context));
}

/**
 * Jobs, the ones waiting longest first (WK10). state: open (default),
 * done, cancelled or all; removed ones only when asked; search looks in
 * the order number, customer and description.
 */
export async function listJobs(tx: OrgTx, input: { state?: unknown; search?: unknown; includeRemoved?: unknown; today?: string } = {}): Promise<Job[]> {
  await requireJobs(tx);
  const state = input.state === undefined || input.state === null || input.state === "" ? "open" : requireOneOf(input.state, "state", ["open", "done", "cancelled", "all"] as const);
  const search = optionalString(input.search, "search", { maxLength: 100 });
  const today = input.today ?? todayIsoDate();
  const rows = await tx.query<JobRow>(
    `${WK_SQL}
      where ($1 or j.status = 'active')
        and ($2::text is null or j.order_name ilike '%' || $2 || '%' or c.name ilike '%' || $2 || '%' or j.description ilike '%' || $2 || '%')
      order by j.id`,
    [input.includeRemoved === true || input.includeRemoved === "true", search ? search.replace(/[%_\\]/g, "\\$&") : null],
  );
  const jobs = (await hydrate(tx, rows.rows, today)).filter((job) => state === "all" || job.state === state);
  return jobs.sort((a, b) => (a.reachedOn ?? a.createdAt).localeCompare(b.reachedOn ?? b.createdAt) || Number(a.id) - Number(b.id));
}

export type JobEvent = { id: string; stage: RecordedStage; happenedOn: string; note: string | null; source: "typed" | "ai" | "shop"; createdByEmail: string; createdAt: string; undone: boolean };
export type JobBatchLine = { batchId: string; kind: "casting" | "plating"; sentOn: string; receivedOn: string | null; outcome: "back" | "redo" | null; outcomeNote: string | null; weightGrams: string | null; weightSource: string | null };

/** One job with what's been recorded on it, the batches it's been in, and the pieces using its kit (WK10). */
export async function getJob(
  tx: OrgTx,
  idInput: unknown,
  input: { today?: string } = {},
): Promise<Job & { events: JobEvent[]; batches: JobBatchLine[]; kit: Pick<Job, "id" | "orderName" | "description"> | null; costs: JobCost[]; costTotal: string; inWorkInProgress: string }> {
  await requireJobs(tx);
  const id = requireId(idInput, "jobId");
  const rows = await tx.query<JobRow>(`${WK_SQL} where j.id = $1`, [id]);
  if (!rows.rows[0]) throw new NotFoundError("Job not found.");
  const [job] = await hydrate(tx, rows.rows, input.today ?? todayIsoDate());
  const events = await tx.query<{ id: string; stage: RecordedStage; happened_on: string; note: string | null; source: "typed" | "ai"; created_by_email: string; created_at: string; undone: boolean }>(
    "select e.id::text, e.stage, e.happened_on::text, e.note, e.source, e.created_by_email, e.created_at::text, e.undone_at is not null as undone from workshop_job_events e where e.job_id = $1 order by e.happened_on, e.id",
    [id],
  );
  const batches = await tx.query<{ batch_id: string; kind: "casting" | "plating"; sent_on: string; received_on: string | null; outcome: "back" | "redo" | null; outcome_note: string | null; weight_grams: string | null; weight_source: string | null }>(
    `select b.id::text as batch_id, b.kind, b.sent_on::text, i.received_on::text, i.outcome, i.outcome_note, i.weight_grams::text, i.weight_source
       from workshop_batch_items i join workshop_batches b on b.id = i.batch_id where i.job_id = $1 and b.status = 'active' order by b.sent_on, b.id`,
    [id],
  );
  const kit = job.kitJobId ? await tx.query<{ id: string; order_name: string | null; description: string }>("select k.id::text, k.order_name, k.description from workshop_jobs k where k.id = $1", [job.kitJobId]) : null;
  return {
    ...job,
    events: events.rows.map((row) => ({ id: row.id, stage: row.stage, happenedOn: row.happened_on, note: row.note, source: row.source, createdByEmail: row.created_by_email, createdAt: row.created_at, undone: row.undone })),
    batches: batches.rows.map((row) => ({ batchId: row.batch_id, kind: row.kind, sentOn: row.sent_on, receivedOn: row.received_on, outcome: row.outcome, outcomeNote: row.outcome_note, weightGrams: row.weight_grams, weightSource: row.weight_source })),
    kit: kit?.rows[0] ? { id: kit.rows[0].id, orderName: kit.rows[0].order_name, description: kit.rows[0].description } : null,
    ...(await jobCosts(tx, id)),
  };
}

/** Jobs by id, with where each is at: for the batch tools. */
export async function jobsById(tx: OrgTx, ids: string[], today = todayIsoDate()): Promise<Map<string, Job>> {
  const rows = ids.length ? await tx.query<JobRow>(`${WK_SQL} where j.id = any($1::bigint[])`, [ids]) : { rows: [] as JobRow[] };
  return new Map((await hydrate(tx, rows.rows, today)).map((job) => [job.id, job]));
}

// Changing ------------------------------------------------------------------------------------

async function lockJob(tx: OrgTx, idInput: unknown): Promise<{ id: string; kind: JobKind; status: string; kitJobId: string | null; createdOn: string; kitInLine: boolean }> {
  await requireJobs(tx);
  const id = requireId(idInput, "jobId");
  const row = await tx.query<{ kind: JobKind; status: string; kit_job_id: string | null; created_on: string; kit_in_line: boolean }>("select kind, status, kit_job_id::text, created_at::date::text as created_on, kit_in_line from workshop_jobs where id = $1 for update", [id]);
  if (!row.rows[0]) throw new NotFoundError("Job not found.");
  if (row.rows[0].status !== "active") throw new ValidationError("That job is removed.");
  return { id, kind: row.rows[0].kind, status: row.rows[0].status, kitJobId: row.rows[0].kit_job_id, createdOn: row.rows[0].created_on, kitInLine: row.rows[0].kit_in_line };
}

async function kitFor(tx: OrgTx, input: unknown, selfId: string | null): Promise<string | null> {
  const kitId = optionalId(input, "kitJobId");
  if (kitId === null) return null;
  if (kitId === selfId) throw new ValidationError("A job can't use itself as its kit.");
  const kit = await tx.query<{ kind: JobKind; status: string }>("select kind, status from workshop_jobs where id = $1", [kitId]);
  if (!kit.rows[0] || kit.rows[0].status !== "active") throw new ValidationError("That kit job isn't there.");
  if (kit.rows[0].kind !== "kit") throw new ValidationError("That job is a piece, not a kit.");
  return kitId;
}

export type JobInput = {
  kind?: unknown;
  description: unknown;
  contactId?: unknown;
  invoiceId?: unknown;
  quantity?: unknown;
  metal?: unknown;
  plated?: unknown;
  kitJobId?: unknown;
  promisedOn?: unknown;
  note?: unknown;
  /** What a job with no order is for (WKR6). */
  purpose?: unknown;
  source?: unknown;
  operationKey?: string | null;
};

function quantityOf(input: unknown): string {
  if (input === undefined || input === null || input === "") return "1";
  const text = String(input).trim();
  if (!/^\d{1,6}(\.\d{1,3})?$/.test(text) || Number(text) <= 0) throw new ValidationError("Quantity is a number above zero.");
  return text;
}

/**
 * Adds a job by hand (WK11), for an order taken outside the shop. Naming
 * its invoice lets "invoiced" and "paid" be worked out. Bookkeepers and up.
 */
export async function addJob(tx: OrgTx, input: JobInput): Promise<{ created: boolean; job: Job }> {
  await requireJobs(tx);
  requireJobRole(tx, "Adding a job");
  if (input.operationKey) {
    const earlier = await tx.query<{ id: string }>("select id::text from workshop_jobs where operation_key = $1", [input.operationKey]);
    if (earlier.rows[0]) return { created: false, job: await getJob(tx, earlier.rows[0].id) };
  }
  const kind = input.kind === undefined || input.kind === null || input.kind === "" ? "piece" : requireOneOf(input.kind, "Kind", JOB_KINDS);
  const description = requireString(input.description, "Description", { maxLength: 500 }).trim();
  const contactId = optionalId(input.contactId, "contactId");
  if (contactId && !(await tx.query("select 1 from contacts where id = $1", [contactId])).rowCount) throw new ValidationError("That contact isn't there.");
  const invoiceId = optionalId(input.invoiceId, "invoiceId");
  let invoiceContact: string | null = null;
  if (invoiceId) {
    const invoice = await tx.query<{ contact_id: string; status: string }>("select contact_id::text, status from sales_invoices where id = $1", [invoiceId]);
    if (!invoice.rows[0] || invoice.rows[0].status === "voided") throw new ValidationError("That invoice isn't there.");
    invoiceContact = invoice.rows[0].contact_id;
    if (contactId && contactId !== invoiceContact) throw new ValidationError("That invoice is for a different contact.");
  }
  const plated = kind === "piece" && (input.plated === undefined || input.plated === null ? guessPlated(description) : input.plated === true);
  if (input.plated !== undefined && input.plated !== null && typeof input.plated !== "boolean") throw new ValidationError("plated must be true or false.");
  const metal = kind === "piece" ? (optionalString(input.metal, "Metal", { maxLength: 60 }) ?? guessMetal(description)) : null;
  const kitJobId = kind === "piece" ? await kitFor(tx, input.kitJobId, null) : null;
  const source = input.source === "ai" ? "ai" : "typed";
  const purpose = input.purpose === undefined || input.purpose === null || input.purpose === "" ? null : requireOneOf(input.purpose, "What it's for", JOB_PURPOSES);
  if (purpose && invoiceId) throw new ValidationError("A job for an invoice is an order: leave out what it's for.");
  const inserted = await tx.query<{ id: string }>(
    `insert into workshop_jobs (kind, source, invoice_id, contact_id, description, quantity, metal, plated, kit_job_id, promised_on, note, operation_key, created_by_email, purpose)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) returning id::text`,
    [kind, source, invoiceId, contactId ?? invoiceContact, description, quantityOf(input.quantity), metal, plated, kitJobId, parseOptionalIsoDate(input.promisedOn, "Promised by"), optionalString(input.note, "Note", { maxLength: 1000 }), input.operationKey ?? null, tx.actor.email, purpose],
  );
  await writeAuditEvent(tx, { eventType: "workshop.job_added", entityType: "workshop_job", entityId: inserted.rows[0].id, details: { kind, description, source } });
  return { created: true, job: await getJob(tx, inserted.rows[0].id) };
}

/**
 * Changes a job's details (WK12): its metal, whether it's plated, the kit
 * it uses, the day it's promised by, its note. Only what's given changes.
 * Bookkeepers and up.
 */
export async function updateJob(
  tx: OrgTx,
  idInput: unknown,
  input: { metal?: unknown; plated?: unknown; kitJobId?: unknown; promisedOn?: unknown; note?: unknown; rush?: unknown; purpose?: unknown; sides?: unknown; features?: unknown; finishNote?: unknown; stones?: unknown; stamps?: unknown; engravings?: unknown; notePhotoId?: unknown },
): Promise<Job> {
  requireJobRole(tx, "Changing a job");
  const job = await lockJob(tx, idInput);
  const changes: Array<[string, unknown]> = [];
  if (input.metal !== undefined) changes.push(["metal", optionalString(input.metal, "Metal", { maxLength: 60 })]);
  if (input.plated !== undefined) {
    if (typeof input.plated !== "boolean") throw new ValidationError("plated must be true or false.");
    if (job.kind === "kit" && input.plated) throw new ValidationError("A kit isn't plated.");
    changes.push(["plated", input.plated]);
  }
  if (input.kitJobId !== undefined) {
    if (job.kind === "kit") throw new ValidationError("A kit job doesn't use another kit.");
    changes.push(["kit_job_id", await kitFor(tx, input.kitJobId, job.id)]);
  }
  if (input.promisedOn !== undefined) changes.push(["promised_on", parseOptionalIsoDate(input.promisedOn, "Promised by")]);
  if (input.rush !== undefined) {
    if (typeof input.rush !== "boolean") throw new ValidationError("rush must be true or false.");
    changes.push(["rush", input.rush]);
  }
  if (input.note !== undefined) changes.push(["note", optionalString(input.note, "Note", { maxLength: 1000 })]);
  if (input.sides !== undefined) changes.push(["sides", input.sides === null || input.sides === "" ? null : requireOneOf(input.sides, "Sides", ["single", "double"] as const)]);
  if (input.features !== undefined) changes.push(["features", optionalString(input.features, "Distinguishing features", { maxLength: 500 })]);
  if (input.finishNote !== undefined) changes.push(["finish_note", optionalString(input.finishNote, "To finish", { maxLength: 500 })]);
  for (const [field, column, what] of [["stones", "stones", "Stones set"], ["stamps", "stamps", "Stamps"], ["engravings", "engravings", "Engravings"]] as const) {
    const value = input[field];
    if (value === undefined) continue;
    const count = typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value.trim()) : value;
    if (typeof count !== "number" || !Number.isInteger(count) || count < 0 || count > 99) throw new ValidationError(`${what} must be a whole number from 0 to 99.`);
    changes.push([column, count]);
  }
  if (input.notePhotoId !== undefined) {
    // WKN6: one of the job's own pictures, or null to go back to the one worked out.
    const photoId = optionalId(input.notePhotoId, "notePhotoId");
    if (photoId && !(await tx.query("select 1 from record_attachments where id = $1 and record_type = 'workshop_job' and record_id = $2 and removed_at is null and content_type like 'image/%'", [photoId, job.id])).rowCount) {
      throw new ValidationError("That isn't one of this job's pictures.");
    }
    changes.push(["note_photo_id", photoId]);
  }
  if (input.purpose !== undefined) {
    const purpose = input.purpose === null || input.purpose === "" ? null : requireOneOf(input.purpose, "What it's for", JOB_PURPOSES);
    if (purpose && (await tx.query("select 1 from workshop_jobs where id = $1 and (source = 'order' or invoice_id is not null)", [job.id])).rowCount) throw new ValidationError("That job is for an order, so it has no other purpose.");
    changes.push(["purpose", purpose]);
  }
  if (changes.length === 0) throw new ValidationError("Give something to change.");
  await tx.query(`update workshop_jobs set ${changes.map(([column], index) => `${column} = $${index + 2}`).join(", ")} where id = $1`, [job.id, ...changes.map(([, value]) => value)]);
  await writeAuditEvent(tx, { eventType: "workshop.job_changed", entityType: "workshop_job", entityId: job.id, details: Object.fromEntries(changes) });
  return getJob(tx, job.id);
}

/**
 * Ties a job added by hand to the shop order line it was really for (WKL5),
 * so its invoice, payment, tags and shipment are worked out like any order's
 * job. The line is the one named, or the order's only line that has no job
 * with anything on it. A job the sync made for that line since, with
 * nothing recorded on it, is removed in its favour; one with something on
 * it stops the link. A stage read from the shop's own status isn't
 * something recorded on it (WKL8): the job tied in reads the same status.
 * Bookkeepers and up.
 */
export async function linkJobToOrder(tx: OrgTx, idInput: unknown, input: { orderName: unknown; lineExternalId?: unknown }): Promise<Job> {
  requireJobRole(tx, "Linking a job to an order");
  const job = await lockJob(tx, idInput);
  const mine = (await tx.query<{ source: string; invoice_id: string | null; kind: JobKind }>("select source, invoice_id::text, kind from workshop_jobs where id = $1", [job.id])).rows[0];
  if (mine.source === "order") throw new ValidationError("That job is on a shop order already.");
  if (mine.invoice_id) throw new ValidationError("That job names an invoice of its own, so it isn't linked to a shop order.");
  const wanted = requireString(input.orderName, "Order", { maxLength: 100 }).trim().replace(/^#/, "");
  const order = await tx.query<{ connection_id: string; order_external_id: string; order_name: string; contact_id: string | null }>(
    `select od.connection_id::text, od.order_external_id, od.order_name, d.contact_id::text
       from sales_platform_order_details od
       left join sales_platform_documents d on d.connection_id = od.connection_id and d.record_kind = 'order' and d.external_id = od.order_external_id
      where ltrim(od.order_name, '#') = $1 order by od.processed_at desc nulls last limit 2`,
    [wanted],
  );
  if (order.rows.length === 0) {
    // WKL6: say why, when it's most likely too old for the shop to give.
    const earliest = (await tx.query<{ day: string | null }>("select min(processed_at)::date::text as day from sales_platform_order_details")).rows[0]?.day;
    throw new ValidationError(
      `No shop order "#${wanted}" has been read.${earliest ? ` Tohyee has the shop's orders from ${earliest} on: a shop may only let an app read its last 60 days of orders unless the app is given more (for Shopify, the read_all_orders access scope), so an older one can't be tied to.` : " Sync the shop and try again."}`,
    );
  }
  const found = order.rows[0];
  const lines = await tx.query<{ line_external_id: string; name: string; job_id: string | null; busy: boolean }>(
    `select ol.line_external_id, ol.name, j.id::text as job_id,
            coalesce(exists (select 1 from workshop_job_events e where e.job_id = j.id and e.undone_at is null and e.source <> 'shop')
                  or exists (select 1 from workshop_batch_items i where i.job_id = j.id)
                  or exists (select 1 from workshop_job_costs c where c.job_id = j.id)
                  or exists (select 1 from workshop_jobs p where p.kit_job_id = j.id and p.status = 'active' and p.id <> $3)
                  or exists (select 1 from record_attachments a where a.record_type = 'workshop_job' and a.record_id = j.id and a.removed_at is null), false) as busy
       from sales_platform_order_lines ol
       left join workshop_jobs j on j.source = 'order' and j.status = 'active' and j.connection_id = ol.connection_id and j.order_external_id = ol.order_external_id and j.line_external_id = ol.line_external_id
      where ol.connection_id = $1 and ol.order_external_id = $2 and coalesce(ol.current_quantity, ol.quantity) > 0
      order by ol.position`,
    [found.connection_id, found.order_external_id, job.id],
  );
  if (lines.rows.length === 0) {
    // WKL6: the shop won't give this order's lines (it's older than the app may read). The job is
    // tied to the order itself, so it has the order's number, customer, invoice, payment and
    // status tags; when it was sent is recorded by a person, as the shop's shipment can't be read.
    await tx.query(
      `update workshop_jobs set source = 'order', connection_id = $2, order_external_id = $3, line_external_id = 'by-hand-' || id::text, order_name = $4, contact_id = coalesce(contact_id, $5), purpose = null where id = $1`,
      [job.id, found.connection_id, found.order_external_id, found.order_name, found.contact_id],
    );
    await writeAuditEvent(tx, { eventType: "workshop.job_linked_to_order", entityType: "workshop_job", entityId: job.id, details: { order: found.order_name, line: null } });
    await applyShopStatus(tx, found.connection_id);
    await markSentPiecesBack(tx);
    await settleJobCosts(tx);
    return getJob(tx, job.id);
  }
  const chosen = await tx.query<{ product_key: string; kind: ProductKind }>("select product_key, kind from workshop_products");
  const kinds = new Map(chosen.rows.map((row) => [row.product_key, row.kind]));
  const kindOf = (name: string) => kinds.get(productKey(name)) ?? guessProductKind(productKey(name));
  const lineId = input.lineExternalId === undefined || input.lineExternalId === null || input.lineExternalId === "" ? null : requireString(input.lineExternalId, "lineExternalId", { maxLength: 100 });
  const listed = lines.rows.map((line) => `${line.line_external_id}: ${line.name}${line.busy ? ` (job ${line.job_id} has work recorded on it)` : ""}`).join("; ");
  let line = lineId ? lines.rows.find((entry) => entry.line_external_id === lineId) : undefined;
  if (lineId && !line) throw new ValidationError(`${found.order_name} has no line ${lineId}. Its lines: ${listed}.`);
  if (!line) {
    // A piece goes on a piece's line, a kit on a kit's.
    const free = lines.rows.filter((entry) => !entry.busy && (kindOf(entry.name) === "kit") === (mine.kind === "kit") && kindOf(entry.name) !== "not_a_job");
    if (free.length !== 1) throw new ValidationError(`${found.order_name} has ${free.length === 0 ? "no line free for this job" : "more than one line this job could be"}: say which with lineExternalId. Its lines: ${listed}.`);
    line = free[0];
  }
  if (line.busy) throw new ValidationError(`Job ${line.job_id} is on that line already and has work recorded on it. Remove or finish that one; nothing was linked.`);
  if (line.job_id) {
    // The job the sync made for the line, with nothing on it: this one takes its place.
    await tx.query("update workshop_jobs set status = 'removed', removed_reason = $2, line_external_id = left(line_external_id, 70) || '~merged-' || id::text where id = $1", [line.job_id, `Merged into job ${job.id}, which was added by hand for the same line.`]);
  }
  // WKL8: a job a person removed from this line no longer holds it.
  await tx.query(
    `update workshop_jobs set line_external_id = left(line_external_id, 70) || '~removed-' || id::text
      where source = 'order' and status = 'removed' and connection_id = $1 and order_external_id = $2 and line_external_id = $3`,
    [found.connection_id, found.order_external_id, line.line_external_id],
  );
  const kitInLine = kindOf(line.name) === "piece_with_kit" && mine.kind === "piece";
  await tx.query(
    `update workshop_jobs set source = 'order', connection_id = $2, order_external_id = $3, line_external_id = $4, order_name = $5, contact_id = coalesce(contact_id, $6), purpose = null,
            kit_in_line = $7, kit_job_id = case when $7 then null else kit_job_id end
      where id = $1`,
    [job.id, found.connection_id, found.order_external_id, line.line_external_id, found.order_name, found.contact_id, kitInLine],
  );
  // Its kit, when the order has just the one and it has none yet.
  if (mine.kind === "piece" && !kitInLine) {
    const kit = await tx.query<{ id: string }>("select id::text from workshop_jobs where source = 'order' and connection_id = $1 and order_external_id = $2 and kind = 'kit' and status = 'active'", [found.connection_id, found.order_external_id]);
    if (kit.rows.length === 1) await tx.query("update workshop_jobs set kit_job_id = $2 where id = $1 and kit_job_id is null", [job.id, kit.rows[0].id]);
  }
  await writeAuditEvent(tx, { eventType: "workshop.job_linked_to_order", entityType: "workshop_job", entityId: job.id, details: { order: found.order_name, line: line.line_external_id, replaced: line.job_id } });
  await applyShopStatus(tx, found.connection_id);
  await markSentPiecesBack(tx);
  await settleJobCosts(tx);
  return getJob(tx, job.id);
}

/**
 * Records a stage a person knows about (WK6-WK8): the impression arriving,
 * the piece polished and finished, or a kit or piece sent when the shop
 * hasn't said so. An impression for a piece that uses a kit is recorded on
 * the kit, so every piece using it follows. Bookkeepers and up.
 */
export async function recordJobStage(tx: OrgTx, idInput: unknown, input: { stage: unknown; on?: unknown; dateUnknown?: unknown; note?: unknown; source?: unknown }): Promise<Job> {
  requireJobRole(tx, "Recording a stage");
  const stage = requireOneOf(input.stage, "Stage", RECORDED_STAGES);
  let job = await lockJob(tx, idInput);
  // The kit's own stages belong to the kit job.
  if (job.kind === "piece" && job.kitJobId && (stage === "kit_sent" || stage === "impression_received")) job = await lockJob(tx, job.kitJobId);
  if (job.kind === "kit" && (stage === "polished" || stage === "sent_to_client")) throw new ValidationError(`A kit job has no "${STAGE_WORDS[stage]}" stage.`);
  if (job.kind === "piece" && stage === "kit_sent" && !job.kitInLine) throw new ValidationError("This piece has no kit linked. Link its kit job first, or record the impression arriving.");
  const today = todayIsoDate();
  const on = parseOptionalIsoDate(input.on, "The date") ?? today;
  if (on > today) throw new ValidationError("The date is in the future.");
  if (input.dateUnknown !== undefined && input.dateUnknown !== null && typeof input.dateUnknown !== "boolean") throw new ValidationError("dateUnknown must be true or false.");
  // WKR5: it happened, nobody knows when. The day kept is the latest it can have been (today, or the day given).
  const dateUnknown = input.dateUnknown === true;
  const existing = await tx.query("select 1 from workshop_job_events where job_id = $1 and stage = $2 and undone_at is null", [job.id, stage]);
  if (existing.rowCount) throw new ConflictError(`"${STAGE_WORDS[stage]}" is recorded on that job already. Undo it first to change the day.`);
  if (stage === "kit_sent" || stage === "sent_to_client") {
    // The shop's own word is used when there is one: recording is for when it's missing or wrong.
    const current = await getJob(tx, job.id);
    const worked = current.stages.find((entry) => entry.stage === stage);
    if (worked?.how === "worked_out" && worked.on === on) throw new ValidationError(`The shop already says that was sent on ${on}.`);
  }
  const inserted = await tx.query<{ id: string }>("insert into workshop_job_events (job_id, stage, happened_on, note, source, created_by_email, date_unknown) values ($1, $2, $3, $4, $5, $6, $7) returning id::text", [
    job.id,
    stage,
    on,
    optionalString(input.note, "Note", { maxLength: 500 }),
    input.source === "ai" ? "ai" : "typed",
    tx.actor.email,
    dateUnknown,
  ]);
  await writeAuditEvent(tx, { eventType: "workshop.stage_recorded", entityType: "workshop_job", entityId: job.id, details: { stage, on, eventId: inserted.rows[0].id } });
  if (stage === "sent_to_client") await markSentPiecesBack(tx);
  await settleJobCosts(tx);
  return getJob(tx, requireId(idInput, "jobId"));
}

/** Undoes a recorded stage (WK8): kept, marked undone, and the job goes back to where it's worked out to be. Bookkeepers and up. */
export async function undoJobStage(tx: OrgTx, idInput: unknown, input: { stage: unknown }): Promise<Job> {
  requireJobRole(tx, "Undoing a stage");
  const stage = requireOneOf(input.stage, "Stage", RECORDED_STAGES);
  let job = await lockJob(tx, idInput);
  if (job.kind === "piece" && job.kitJobId && (stage === "kit_sent" || stage === "impression_received")) job = await lockJob(tx, job.kitJobId);
  const undone = await tx.query("update workshop_job_events set undone_at = now(), undone_by_email = $3 where job_id = $1 and stage = $2 and undone_at is null", [job.id, stage, tx.actor.email]);
  if (!undone.rowCount) throw new ValidationError(`"${STAGE_WORDS[stage]}" isn't recorded on that job.`);
  await writeAuditEvent(tx, { eventType: "workshop.stage_undone", entityType: "workshop_job", entityId: job.id, details: { stage } });
  if (stage === "sent_to_client") await reopenSentPieces(tx, job.id);
  await settleJobCosts(tx);
  return getJob(tx, requireId(idInput, "jobId"));
}

/** Removes a job (WK13): kept, marked removed with the reason; pieces using it as their kit are unlinked. A job from an order isn't made again. Bookkeepers and up. */
export async function removeJob(tx: OrgTx, idInput: unknown, input: { reason: unknown }): Promise<Job> {
  requireJobRole(tx, "Removing a job");
  const reason = requireString(input.reason, "Reason", { maxLength: 500 });
  const job = await lockJob(tx, idInput);
  const away = await tx.query("select 1 from workshop_batch_items i join workshop_batches b on b.id = i.batch_id where i.job_id = $1 and b.status = 'active' and i.received_on is null", [job.id]);
  if (away.rowCount) throw new ValidationError("That job is away in a batch. Record it coming back, or remove the batch, first.");
  const costed = await tx.query("select 1 from workshop_job_costs c join workshop_cost_splits s on s.id = c.split_id where c.job_id = $1 and s.status = 'active' limit 1", [job.id]);
  if (costed.rowCount) throw new ValidationError("That job has costs on it. Take them off first (Workshop, Costs).");
  await tx.query("update workshop_jobs set kit_job_id = null where kit_job_id = $1", [job.id]);
  await tx.query("update workshop_jobs set status = 'removed', removed_reason = $2 where id = $1", [job.id, reason]);
  await writeAuditEvent(tx, { eventType: "workshop.job_removed", entityType: "workshop_job", entityId: job.id, details: { reason } });
  return getJob(tx, job.id);
}

// The shop's own status (WKS1-WKS5) -----------------------------------------------------------

export type StatusTag = { tag: string; key: string; stage: StatusTagStage; chosen: boolean; orders: number };

/** The tags on the orders that have jobs, each with what it means and whether a person chose that (WKS2). */
export async function listStatusTags(tx: OrgTx): Promise<StatusTag[]> {
  await requireJobs(tx);
  const seen = await tx.query<{ tag: string; orders: number }>(
    `select t.tag, count(distinct (d.connection_id, d.order_external_id))::int as orders
       from sales_platform_order_details d cross join lateral unnest(coalesce(d.order_tags, '{}')) as t(tag)
      where exists (select 1 from workshop_jobs j where j.source = 'order' and j.connection_id = d.connection_id and j.order_external_id = d.order_external_id)
      group by t.tag`,
  );
  const chosen = new Map((await tx.query<{ tag_key: string; stage: StatusTagStage }>("select tag_key, stage from workshop_status_tags")).rows.map((row) => [row.tag_key, row.stage]));
  const byKey = new Map<string, StatusTag>();
  for (const row of seen.rows) {
    const key = statusTagKey(row.tag);
    if (key === "") continue;
    const before = byKey.get(key);
    if (before) before.orders += row.orders;
    else byKey.set(key, { tag: row.tag, key, stage: chosen.get(key) ?? guessStatusTagStage(key), chosen: chosen.has(key), orders: row.orders });
  }
  // One a person chose stays listed when no order carries it now.
  for (const [key, stage] of chosen) if (!byKey.has(key)) byKey.set(key, { tag: key, key, stage, chosen: true, orders: 0 });
  return [...byKey.values()].sort((a, b) => a.key.localeCompare(b.key));
}

/** Says what a shop's order tag means, from now on (WKS2); the jobs follow at once. Bookkeepers and up. */
export async function setStatusTag(tx: OrgTx, input: { tag: unknown; stage: unknown }): Promise<{ tag: StatusTag; jobsMoved: number }> {
  await requireJobs(tx);
  requireJobRole(tx, "Saying what a status tag means");
  const key = statusTagKey(requireString(input.tag, "Tag", { maxLength: 255 }));
  if (key === "") throw new ValidationError("That tag has no words in it.");
  const stage = requireOneOf(input.stage, "Stage", STATUS_TAG_STAGES);
  await tx.query(
    `insert into workshop_status_tags (tag_key, stage, updated_by_email) values ($1, $2, $3)
     on conflict (tag_key) do update set stage = excluded.stage, updated_by_email = excluded.updated_by_email, updated_at = now()`,
    [key, stage, tx.actor.email],
  );
  await writeAuditEvent(tx, { eventType: "workshop.status_tag_set", entityType: "organisation", entityId: tx.organisationId, details: { tag: key, stage } });
  const jobsMoved = await applyShopStatus(tx);
  await markSentPiecesBack(tx);
  const tag = (await listStatusTags(tx)).find((entry) => entry.key === key) ?? { tag: key, key, stage, chosen: true, orders: 0 };
  return { tag, jobsMoved };
}

/**
 * Moves each order's jobs to the stage its shop status says (WKS3-WKS5),
 * when that's further than where the job is. It only moves jobs on: a tag
 * taken off, or an earlier one put on, changes nothing. The day is the day
 * it's first seen here, as the shop doesn't say when the tag went on. The
 * stage is kept like one a person recorded, marked as from the shop, so it
 * can be undone. Run after each read of the shop.
 */
export async function applyShopStatus(tx: OrgTx, connectionId?: string): Promise<number> {
  if (!(await getJobSettings(tx)).enabled) return 0;
  const rows = await tx.query<{ id: string; order_tags: string[] }>(
    `select j.id::text, d.order_tags from workshop_jobs j
       join sales_platform_order_details d on d.connection_id = j.connection_id and d.order_external_id = j.order_external_id
      where j.source = 'order' and j.status = 'active' and coalesce(array_length(d.order_tags, 1), 0) > 0 and ($1::bigint is null or j.connection_id = $1)
      order by j.id`,
    [connectionId ?? null],
  );
  if (rows.rows.length === 0) return 0;
  const chosen = new Map((await tx.query<{ tag_key: string; stage: StatusTagStage }>("select tag_key, stage from workshop_status_tags")).rows.map((row) => [row.tag_key, row.stage]));
  const today = todayIsoDate();
  const jobs = await jobsById(tx, rows.rows.map((row) => row.id), today);
  let moved = 0;
  for (const row of rows.rows) {
    const job = jobs.get(row.id);
    if (!job || job.state !== "open") continue;
    const meanings = row.order_tags.map((tag) => ({ tag, key: statusTagKey(tag) })).filter((entry) => entry.key !== "").map((entry) => ({ tag: entry.tag, stage: chosen.get(entry.key) ?? guessStatusTagStage(entry.key) }));
    const stage = furthestStatusStage(meanings.map((entry) => entry.stage));
    if (!stage) continue;
    const at = job.stages.findIndex((entry) => entry.stage === stage);
    // A kit has no "polished" or "sent to the client"; a piece with no kit has no "kit sent".
    if (at < 0) continue;
    const reachedAt = job.reached ? job.stages.findIndex((entry) => entry.stage === job.reached) : -1;
    if (reachedAt >= at) continue;
    // The kit's own stages are kept on the kit, so every piece using it follows.
    const onJob = job.kind === "piece" && job.kitJobId && (stage === "kit_sent" || stage === "impression_received") ? job.kitJobId : job.id;
    const tag = meanings.find((entry) => entry.stage === stage)!.tag;
    const inserted = await tx.query(
      `insert into workshop_job_events (job_id, stage, happened_on, note, source, created_by_email, date_unknown)
       select $1, $2, $3, $4, 'shop', 'the shop''s status', true
        where not exists (select 1 from workshop_job_events e where e.job_id = $1 and e.stage = $2 and e.undone_at is null)`,
      [onJob, stage, today, `From the shop's status "${tag}".`.slice(0, 500)],
    );
    if (inserted.rowCount) {
      moved += 1;
      await writeAuditEvent(tx, { eventType: "workshop.stage_from_shop", entityType: "workshop_job", entityId: onJob, details: { stage, tag, on: today } });
    }
  }
  return moved;
}
