import { writeAuditEvent } from "@/lib/audit";
import { parseIsoDate, parseOptionalIsoDate, todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { requireFarmAccess } from "@/lib/farming/access";
import { requireBooks, requireFarmId } from "@/lib/farming/animals";
import { type OpenFinding, openDairyFindings } from "@/lib/farming/dairy-assessments";
import { requireFarming } from "@/lib/farming/paddocks";
import { optionalString, requireId, requireString } from "@/lib/validation";

/*
 * Booked farm dairy visits (examples DV1-DV8, following common practice,
 * not yet reviewed). The assessor's booking notice gives a day and time,
 * who's coming, what the visit covers, a date to send records in by and a
 * date after which rescheduling costs a fee. Tohyee keeps those, and a
 * list of things to have ready that carries over from one booking to the
 * next, so the list is built once and reused each year.
 *
 * Whether a booked visit has happened isn't typed in: its report is in
 * once an assessment is saved for the same farm dairy on or after the
 * booked day.
 */

const MAX_ITEMS = 100;

export type VisitState = "coming" | "awaiting_report" | "report_in";

export type ReadyItem = { id: string; item: string; note: string | null; ready: boolean; readyOn: string | null; readyByEmail: string | null };

export type DairyVisit = {
  id: string;
  farmId: string;
  supplyNumber: string | null;
  bookedOn: string;
  bookedTime: string | null;
  assessor: string | null;
  covers: string | null;
  uploadBy: string | null;
  rescheduleBy: string | null;
  note: string | null;
  source: "typed" | "ai";
  status: "active" | "removed";
  removedReason: string | null;
  createdByEmail: string;
  createdAt: string;
  /** Coming (today or later), awaiting its report (the day has passed), or the report is in. */
  state: VisitState;
  /** The assessment saved for this visit, once its report is in. */
  assessmentId: string | null;
  items: number;
  itemsReady: number;
};

type VisitRow = {
  id: string;
  farm_id: string;
  supply_number: string | null;
  booked_on: string;
  booked_time: string | null;
  assessor: string | null;
  covers: string | null;
  upload_by: string | null;
  reschedule_by: string | null;
  note: string | null;
  source: "typed" | "ai";
  status: "active" | "removed";
  removed_reason: string | null;
  created_by_email: string;
  created_at: string;
  assessment_id: string | null;
  items: number;
  items_ready: number;
};

const VISIT_SQL = `
  select b.id::text, b.farm_id::text, b.supply_number, b.booked_on::text, b.booked_time, b.assessor, b.covers, b.upload_by::text, b.reschedule_by::text,
         b.note, b.source, b.status, b.removed_reason, b.created_by_email, b.created_at::text,
         (select a.id::text from dairy_assessments a
           where a.farm_id = b.farm_id and a.status = 'active' and a.supply_number is not distinct from b.supply_number and a.assessed_on >= b.booked_on
           order by a.assessed_on, a.id limit 1) as assessment_id,
         (select count(*)::int from dairy_visit_ready_items i where i.booking_id = b.id and i.removed_at is null) as items,
         (select count(*)::int from dairy_visit_ready_items i where i.booking_id = b.id and i.removed_at is null and i.ready_on is not null) as items_ready
    from dairy_visit_bookings b`;

function toVisit(row: VisitRow, today: string): DairyVisit {
  return {
    id: row.id,
    farmId: row.farm_id,
    supplyNumber: row.supply_number,
    bookedOn: row.booked_on,
    bookedTime: row.booked_time,
    assessor: row.assessor,
    covers: row.covers,
    uploadBy: row.upload_by,
    rescheduleBy: row.reschedule_by,
    note: row.note,
    source: row.source,
    status: row.status,
    removedReason: row.removed_reason,
    createdByEmail: row.created_by_email,
    createdAt: row.created_at,
    state: row.assessment_id ? "report_in" : row.booked_on >= today ? "coming" : "awaiting_report",
    assessmentId: row.assessment_id,
    items: row.items,
    itemsReady: row.items_ready,
  };
}

async function visit(tx: OrgTx, id: string, today = todayIsoDate()): Promise<DairyVisit> {
  const row = await tx.query<VisitRow>(`${VISIT_SQL} where b.id = $1`, [id]);
  if (!row.rows[0]) throw new NotFoundError("Booked visit not found.");
  return toVisit(row.rows[0], today);
}

/** A farm's booked visits, the latest day first (DV5). Removed ones only when asked. */
export async function listDairyVisits(tx: OrgTx, input: { farmId: unknown; includeRemoved?: unknown; today?: string }): Promise<DairyVisit[]> {
  const farmId = await requireFarmId(tx, input.farmId);
  const today = input.today ?? todayIsoDate();
  const rows = await tx.query<VisitRow>(`${VISIT_SQL} where b.farm_id = $1 and ($2 or b.status = 'active') order by b.booked_on desc, b.id desc limit 200`, [farmId, input.includeRemoved === true || input.includeRemoved === "true"]);
  return rows.rows.map((row) => toVisit(row, today));
}

async function readyItems(tx: OrgTx, bookingId: string): Promise<ReadyItem[]> {
  const rows = await tx.query<{ id: string; item: string; note: string | null; ready_on: string | null; ready_by_email: string | null }>(
    "select i.id::text, i.item, i.note, i.ready_on::text, i.ready_by_email from dairy_visit_ready_items i where i.booking_id = $1 and i.removed_at is null order by i.position, i.id",
    [bookingId],
  );
  return rows.rows.map((row) => ({ id: row.id, item: row.item, note: row.note, ready: row.ready_on !== null, readyOn: row.ready_on, readyByEmail: row.ready_by_email }));
}

/**
 * One booked visit with its list of things to have ready, and what's
 * still to put right from earlier visits to the same farm dairy (DV6):
 * the assessor asks about those.
 */
export async function getDairyVisit(tx: OrgTx, idInput: unknown, input: { today?: string } = {}): Promise<DairyVisit & { readyItems: ReadyItem[]; stillToPutRight: OpenFinding[] }> {
  await requireFarming(tx);
  const id = requireId(idInput, "visitId");
  const booked = await visit(tx, id, input.today);
  await requireFarmAccess(tx, booked.farmId, "Booked visit not found.");
  const open = (await openDairyFindings(tx, { farmId: booked.farmId, today: input.today })).filter((finding) => booked.supplyNumber === null || finding.supplyNumber === null || finding.supplyNumber === booked.supplyNumber);
  return { ...booked, readyItems: await readyItems(tx, id), stillToPutRight: open };
}

type ItemValues = { item: string; note: string | null };

function itemValues(raw: unknown, label: string): ItemValues {
  if (typeof raw === "string") return { item: requireString(raw, label, { maxLength: 200 }).trim(), note: null };
  const entry = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return { item: requireString(entry.item, label, { maxLength: 200 }).trim(), note: optionalString(entry.note, `${label}: note`, { maxLength: 500 }) };
}

function itemList(input: unknown): ItemValues[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input)) throw new ValidationError("Things to have ready are a list.");
  if (input.length > MAX_ITEMS) throw new ValidationError(`A visit can have at most ${MAX_ITEMS} things to have ready.`);
  return input.map((raw, index) => itemValues(raw, `Item ${index + 1}`));
}

async function insertItems(tx: OrgTx, bookingId: string, items: ItemValues[]): Promise<number> {
  const existing = await tx.query<{ item: string; position: number }>("select item, position from dairy_visit_ready_items where booking_id = $1 and removed_at is null", [bookingId]);
  const seen = new Set(existing.rows.map((row) => row.item.toLowerCase()));
  let position = existing.rows.reduce((most, row) => Math.max(most, row.position), 0);
  let added = 0;
  for (const values of items) {
    if (seen.has(values.item.toLowerCase())) continue;
    seen.add(values.item.toLowerCase());
    if (seen.size > MAX_ITEMS) throw new ValidationError(`A visit can have at most ${MAX_ITEMS} things to have ready.`);
    position += 1;
    await tx.query("insert into dairy_visit_ready_items (booking_id, position, item, note, created_by_email) values ($1, $2, $3, $4, $5)", [bookingId, position, values.item, values.note, tx.actor.email]);
    added += 1;
  }
  return added;
}

type Dates = { bookedOn: string; uploadBy: string | null; rescheduleBy: string | null };

function checkDates(dates: Dates) {
  if (dates.uploadBy && dates.uploadBy > dates.bookedOn) throw new ValidationError("The date to send records in by is after the visit.");
  if (dates.rescheduleBy && dates.rescheduleBy > dates.bookedOn) throw new ValidationError("The date to reschedule by is after the visit.");
}

export type DairyVisitInput = {
  farmId: unknown;
  supplyNumber?: unknown;
  bookedOn: unknown;
  bookedTime?: unknown;
  assessor?: unknown;
  covers?: unknown;
  uploadBy?: unknown;
  rescheduleBy?: unknown;
  note?: unknown;
  readyItems?: unknown;
  source?: unknown;
  operationKey?: string | null;
};

/**
 * Saves a booked visit from its notice (DV1, DV2): bookkeepers and up. Its
 * list of things to have ready starts as the list from the booking before
 * it for the same farm dairy, nothing ticked, plus any given here.
 */
export async function bookDairyVisit(tx: OrgTx, input: DairyVisitInput): Promise<{ created: boolean; visit: DairyVisit; carriedOver: number }> {
  requireBooks(tx, "Booking a dairy visit");
  const farmId = await requireFarmId(tx, input.farmId);
  const bookedOn = parseIsoDate(input.bookedOn, "The visit date");
  const supplyNumber = optionalString(input.supplyNumber, "Supply number", { maxLength: 20 });
  if (input.operationKey) {
    const earlier = await tx.query<{ id: string; farm_id: string }>("select id::text, farm_id::text from dairy_visit_bookings where operation_key = $1", [input.operationKey]);
    if (earlier.rows[0]) {
      if (earlier.rows[0].farm_id !== farmId) throw new ConflictError("That idempotencyKey was used for a different booked visit.");
      return { created: false, visit: await visit(tx, earlier.rows[0].id), carriedOver: 0 };
    }
  }
  const dates = { bookedOn, uploadBy: parseOptionalIsoDate(input.uploadBy, "Send records in by"), rescheduleBy: parseOptionalIsoDate(input.rescheduleBy, "Reschedule by") };
  checkDates(dates);
  const bookedTime = optionalString(input.bookedTime, "Time", { maxLength: 20 });
  const assessor = optionalString(input.assessor, "Assessor", { maxLength: 100 });
  const covers = optionalString(input.covers, "What it covers", { maxLength: 200 });
  const note = optionalString(input.note, "Note", { maxLength: 1000 });
  const given = itemList(input.readyItems);
  const same = await tx.query<{ id: string }>("select id::text from dairy_visit_bookings where farm_id = $1 and booked_on = $2 and status = 'active' and supply_number is not distinct from $3", [farmId, bookedOn, supplyNumber]);
  if (same.rows[0]) throw new ConflictError(`There's already a visit booked for ${supplyNumber ? `supply number ${supplyNumber}` : "this farm"} on that day (booked visit ${same.rows[0].id}).`);
  const before = await tx.query<{ id: string }>(
    "select b.id::text from dairy_visit_bookings b where b.farm_id = $1 and b.status = 'active' and b.supply_number is not distinct from $2 and b.booked_on < $3 order by b.booked_on desc, b.id desc limit 1",
    [farmId, supplyNumber, bookedOn],
  );
  const source = input.source === "ai" ? "ai" : "typed";
  const inserted = await tx.query<{ id: string }>(
    `insert into dairy_visit_bookings (farm_id, supply_number, booked_on, booked_time, assessor, covers, upload_by, reschedule_by, note, source, operation_key, created_by_email)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) returning id::text`,
    [farmId, supplyNumber, bookedOn, bookedTime, assessor, covers, dates.uploadBy, dates.rescheduleBy, note, source, input.operationKey ?? null, tx.actor.email],
  );
  const id = inserted.rows[0].id;
  const carried = before.rows[0] ? (await readyItems(tx, before.rows[0].id)).map((item) => ({ item: item.item, note: item.note })) : [];
  const carriedOver = await insertItems(tx, id, carried);
  await insertItems(tx, id, given);
  await writeAuditEvent(tx, { eventType: "farming.dairy_visit_booked", entityType: "dairy_visit_booking", entityId: id, details: { farmId, supplyNumber, bookedOn, carriedOver, source } });
  return { created: true, visit: await visit(tx, id), carriedOver };
}

async function lockVisit(tx: OrgTx, idInput: unknown): Promise<{ id: string; farmId: string; supplyNumber: string | null; bookedOn: string; uploadBy: string | null; rescheduleBy: string | null }> {
  await requireFarming(tx);
  const id = requireId(idInput, "visitId");
  const row = await tx.query<{ farm_id: string; status: string; supply_number: string | null; booked_on: string; upload_by: string | null; reschedule_by: string | null }>(
    "select farm_id::text, status, supply_number, booked_on::text, upload_by::text, reschedule_by::text from dairy_visit_bookings where id = $1 for update",
    [id],
  );
  if (!row.rows[0]) throw new NotFoundError("Booked visit not found.");
  await requireFarmAccess(tx, row.rows[0].farm_id, "Booked visit not found.");
  if (row.rows[0].status !== "active") throw new ValidationError("That booked visit is removed.");
  return { id, farmId: row.rows[0].farm_id, supplyNumber: row.rows[0].supply_number, bookedOn: row.rows[0].booked_on, uploadBy: row.rows[0].upload_by, rescheduleBy: row.rows[0].reschedule_by };
}

/**
 * Changes a booked visit (DV3): a new day or time when it's rescheduled,
 * or its other details. Only what's given changes; the list of things to
 * have ready stays. Bookkeepers and up.
 */
export async function changeDairyVisit(
  tx: OrgTx,
  idInput: unknown,
  input: { bookedOn?: unknown; bookedTime?: unknown; assessor?: unknown; covers?: unknown; uploadBy?: unknown; rescheduleBy?: unknown; note?: unknown },
): Promise<DairyVisit> {
  requireBooks(tx, "Changing a booked visit");
  const booked = await lockVisit(tx, idInput);
  const text = (value: unknown, label: string, maxLength: number) => (value === undefined ? undefined : optionalString(value, label, { maxLength }));
  const date = (value: unknown, label: string) => (value === undefined ? undefined : parseOptionalIsoDate(value, label));
  const bookedOn = input.bookedOn === undefined ? booked.bookedOn : parseIsoDate(input.bookedOn, "The visit date");
  const uploadBy = date(input.uploadBy, "Send records in by");
  const rescheduleBy = date(input.rescheduleBy, "Reschedule by");
  checkDates({ bookedOn, uploadBy: uploadBy === undefined ? booked.uploadBy : uploadBy, rescheduleBy: rescheduleBy === undefined ? booked.rescheduleBy : rescheduleBy });
  if (bookedOn !== booked.bookedOn) {
    const same = await tx.query("select 1 from dairy_visit_bookings where farm_id = $1 and booked_on = $2 and status = 'active' and supply_number is not distinct from $3 and id <> $4", [booked.farmId, bookedOn, booked.supplyNumber, booked.id]);
    if (same.rowCount) throw new ConflictError("There's already a visit booked for that farm dairy on that day.");
  }
  const changes: Record<string, unknown> = {
    booked_on: bookedOn === booked.bookedOn ? undefined : bookedOn,
    booked_time: text(input.bookedTime, "Time", 20),
    assessor: text(input.assessor, "Assessor", 100),
    covers: text(input.covers, "What it covers", 200),
    upload_by: uploadBy,
    reschedule_by: rescheduleBy,
    note: text(input.note, "Note", 1000),
  };
  const given = Object.entries(changes).filter(([, value]) => value !== undefined);
  if (given.length === 0) throw new ValidationError("Give something to change.");
  await tx.query(`update dairy_visit_bookings set ${given.map(([column], index) => `${column} = $${index + 2}`).join(", ")} where id = $1`, [booked.id, ...given.map(([, value]) => value)]);
  await writeAuditEvent(tx, { eventType: "farming.dairy_visit_changed", entityType: "dairy_visit_booking", entityId: booked.id, details: { before: { bookedOn: booked.bookedOn }, changed: Object.fromEntries(given) } });
  return visit(tx, booked.id);
}

/** Adds things to have ready to a booked visit (DV4); ones already on the list are left as they are. Bookkeepers and up. */
export async function addReadyItems(tx: OrgTx, idInput: unknown, itemsInput: unknown): Promise<{ added: number; readyItems: ReadyItem[] }> {
  requireBooks(tx, "Adding to the list");
  const booked = await lockVisit(tx, idInput);
  const items = itemList(itemsInput);
  if (items.length === 0) throw new ValidationError("Give at least one thing to have ready.");
  const added = await insertItems(tx, booked.id, items);
  if (added) await writeAuditEvent(tx, { eventType: "farming.dairy_ready_items_added", entityType: "dairy_visit_booking", entityId: booked.id, details: { added } });
  return { added, readyItems: await readyItems(tx, booked.id) };
}

async function lockItem(tx: OrgTx, idInput: unknown): Promise<{ id: string; bookingId: string; bookedOn: string; readyOn: string | null }> {
  await requireFarming(tx);
  const id = requireId(idInput, "itemId");
  const row = await tx.query<{ booking_id: string; ready_on: string | null; removed_at: string | null }>("select booking_id::text, ready_on::text, removed_at::text from dairy_visit_ready_items where id = $1 for update", [id]);
  if (!row.rows[0] || row.rows[0].removed_at) throw new NotFoundError("That item isn't on the list.");
  const booked = await lockVisit(tx, row.rows[0].booking_id);
  return { id, bookingId: booked.id, bookedOn: booked.bookedOn, readyOn: row.rows[0].ready_on };
}

/**
 * Ticks a thing as ready, or takes the tick off (DV4). Anyone who records
 * farm work on that farm can: the person getting the shed ready is often
 * not the person in the office.
 */
export async function setReadyItem(tx: OrgTx, idInput: unknown, input: { ready: unknown; on?: unknown }): Promise<ReadyItem[]> {
  const item = await lockItem(tx, idInput);
  if (typeof input.ready !== "boolean") throw new ValidationError("Say whether it's ready (true or false).");
  if (input.ready) {
    if (item.readyOn) throw new ValidationError("That's ticked as ready already.");
    const today = todayIsoDate();
    const on = parseOptionalIsoDate(input.on, "The date") ?? today;
    if (on > today) throw new ValidationError("The date is in the future.");
    await tx.query("update dairy_visit_ready_items set ready_on = $2, ready_by_email = $3, ready_at = now() where id = $1", [item.id, on, tx.actor.email]);
  } else {
    if (!item.readyOn) throw new ValidationError("That isn't ticked.");
    await tx.query("update dairy_visit_ready_items set ready_on = null, ready_by_email = null, ready_at = null where id = $1", [item.id]);
  }
  await writeAuditEvent(tx, { eventType: input.ready ? "farming.dairy_ready_item_ticked" : "farming.dairy_ready_item_unticked", entityType: "dairy_visit_ready_item", entityId: item.id, details: { bookingId: item.bookingId } });
  return readyItems(tx, item.bookingId);
}

/** One thing on a visit's list, for showing before it's taken off. */
export async function getReadyItem(tx: OrgTx, idInput: unknown): Promise<{ id: string; item: string; visitId: string; bookedOn: string }> {
  const item = await lockItem(tx, idInput);
  const row = await tx.query<{ item: string }>("select item from dairy_visit_ready_items where id = $1", [item.id]);
  return { id: item.id, item: row.rows[0].item, visitId: item.bookingId, bookedOn: item.bookedOn };
}

/** Takes a thing off a visit's list (DV4): it's kept, marked removed, and isn't carried to the next booking. Bookkeepers and up. */
export async function removeReadyItem(tx: OrgTx, idInput: unknown): Promise<ReadyItem[]> {
  requireBooks(tx, "Taking something off the list");
  const item = await lockItem(tx, idInput);
  await tx.query("update dairy_visit_ready_items set removed_at = now(), removed_by_email = $2 where id = $1", [item.id, tx.actor.email]);
  await writeAuditEvent(tx, { eventType: "farming.dairy_ready_item_removed", entityType: "dairy_visit_ready_item", entityId: item.id, details: { bookingId: item.bookingId } });
  return readyItems(tx, item.bookingId);
}

/** Removes a booked visit, e.g. cancelled or saved wrongly (DV7): kept, marked removed with the reason. Bookkeepers and up. */
export async function removeDairyVisit(tx: OrgTx, idInput: unknown, input: { reason: unknown }): Promise<DairyVisit> {
  requireBooks(tx, "Removing a booked visit");
  const reason = requireString(input.reason, "Reason", { maxLength: 500 });
  const booked = await lockVisit(tx, idInput);
  await tx.query("update dairy_visit_bookings set status = 'removed', removed_reason = $2 where id = $1", [booked.id, reason]);
  await writeAuditEvent(tx, { eventType: "farming.dairy_visit_removed", entityType: "dairy_visit_booking", entityId: booked.id, details: { reason } });
  return visit(tx, booked.id);
}

/**
 * Booked visits to act on in a range of days (DV8): ones that fall in it,
 * and ones whose date to send records in by does. Visits whose report is
 * in are left out.
 */
export async function dairyVisitsDue(tx: OrgTx, input: { farmId: unknown; from: string; to: string; today?: string }): Promise<Array<Pick<DairyVisit, "id" | "supplyNumber" | "bookedOn" | "bookedTime" | "uploadBy" | "items" | "itemsReady">>> {
  const visits = await listDairyVisits(tx, { farmId: input.farmId, today: input.today });
  const inRange = (date: string | null) => date !== null && date >= input.from && date <= input.to;
  return visits
    .filter((booked) => booked.state !== "report_in" && (inRange(booked.bookedOn) || inRange(booked.uploadBy)))
    .map((booked) => ({ id: booked.id, supplyNumber: booked.supplyNumber, bookedOn: booked.bookedOn, bookedTime: booked.bookedTime, uploadBy: booked.uploadBy, items: booked.items, itemsReady: booked.itemsReady }))
    .reverse();
}
