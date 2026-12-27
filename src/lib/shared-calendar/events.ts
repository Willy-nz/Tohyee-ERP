import { writeAuditEvent } from "@/lib/audit";
import { roleAtLeast } from "@/lib/auth/roles";
import { parseIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { assertSameRequest, requestHash } from "@/lib/idempotency";
import { addDays, daysBetween, type DueJob, EVENT_LABELS, EVENT_REPEATS, type EventLabel, type EventRepeat, type SharedEvent, startsInRange } from "@/lib/shared-calendar/rules";
import { optionalString, requireId, requireIdempotencyKey, requireOneOf, requireString } from "@/lib/validation";
import { getJobSettings, listJobs } from "@/lib/workshop/jobs";

/*
 * The organisation's shared calendar (SC1-SC6). There is one copy of it,
 * here: Tohyee's own page and any calendar screen both read and change this
 * one, so nothing has to be copied between them.
 */

type Row = {
  id: string; title: string; label: EventLabel; start_date: string; end_date: string; start_time: string | null; end_time: string | null;
  notes: string | null; repeat: EventRepeat | null; repeat_until: string | null; repeat_skips: string[]; version: number; request_hash: string;
};
const COLUMNS = `id::text, title, label, start_date::text, end_date::text, start_time, end_time, notes, repeat, repeat_until::text, repeat_skips::text[], version, request_hash`;

const toEvent = (row: Row, date = row.start_date): SharedEvent => ({
  id: row.id,
  key: `${row.id}:${date}`,
  title: row.title,
  label: row.label,
  date,
  endDate: addDays(date, daysBetween(row.start_date, row.end_date)),
  seriesStart: row.start_date,
  startTime: row.start_time,
  endTime: row.end_time,
  notes: row.notes,
  repeat: row.repeat,
  repeatUntil: row.repeat_until,
  version: row.version,
});

function requireChanger(tx: OrgTx) {
  if (!tx.actor.role || !roleAtLeast(tx.actor.role, "bookkeeper")) throw new ForbiddenError("Changing the calendar needs the bookkeeper role or higher.");
}

function parseRange(input: { from: unknown; to: unknown }) {
  const from = parseIsoDate(input.from, "From");
  const to = parseIsoDate(input.to, "To");
  if (to < from) throw new ValidationError("To can't be before from.");
  if (daysBetween(from, to) > 400) throw new ValidationError("Show at most a year at a time.");
  return { from, to };
}

/** Events touching the range, and open Workshop jobs due in it while Workshop is on (SC1, SC5). */
export async function sharedCalendar(tx: OrgTx, input: { from: unknown; to: unknown }): Promise<{ events: SharedEvent[]; due: DueJob[] }> {
  const { from, to } = parseRange(input);
  const rows = await tx.query<Row>(
    `select ${COLUMNS} from shared_calendar_events
      where removed_at is null and start_date <= $2
        and (case when repeat is null then end_date >= $1 else repeat_until is null or repeat_until + (end_date - start_date) >= $1 end)`,
    [from, to],
  );
  const events = rows.rows.flatMap((row) =>
    startsInRange({ start: row.start_date, end: row.end_date, repeat: row.repeat, until: row.repeat_until, skips: row.repeat_skips }, from, to).map((date) => toEvent(row, date)),
  );
  events.sort((a, b) => a.date.localeCompare(b.date) || (a.startTime ?? "").localeCompare(b.startTime ?? "") || Number(a.id) - Number(b.id));
  const jobs = (await getJobSettings(tx)).enabled ? await listJobs(tx, { state: "open" }) : [];
  const due = jobs
    .filter((job) => job.dueOn !== null && job.dueOn >= from && job.dueOn <= to)
    .map((job) => ({ jobId: job.id, date: job.dueOn!, title: job.orderName ? `${job.orderName} ${job.description}` : job.description }))
    .sort((a, b) => a.date.localeCompare(b.date) || Number(a.jobId) - Number(b.jobId));
  return { events, due };
}

export type EventInput = Partial<Record<"title" | "label" | "date" | "endDate" | "startTime" | "endTime" | "notes" | "repeat" | "repeatUntil", unknown>>;

const blank = (input: unknown) => input === null || input === "";

function time(input: unknown, label: string): string | null {
  if (blank(input) || input === undefined) return null;
  if (typeof input !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(input)) throw new ValidationError(`${label} must be a time like 09:30.`);
  return input;
}

/** The fields as given, or as they were; a new start keeps the event's length unless an end is given too (SC2). */
function values(input: EventInput, was?: Row) {
  const title = input.title === undefined && was ? was.title : requireString(input.title, "What", { maxLength: 200 });
  const label = input.label === undefined && was ? was.label : requireOneOf(input.label, "Label", EVENT_LABELS);
  const date = input.date === undefined && was ? was.start_date : parseIsoDate(input.date, "Date");
  const endDate = input.endDate === undefined ? (was ? addDays(date, daysBetween(was.start_date, was.end_date)) : date) : blank(input.endDate) ? date : parseIsoDate(input.endDate, "Last day");
  const startTime = input.startTime === undefined ? (was?.start_time ?? null) : time(input.startTime, "Start");
  const endTime = input.endTime === undefined ? (was?.end_time ?? null) : time(input.endTime, "End");
  const notes = input.notes === undefined ? (was?.notes ?? null) : (optionalString(input.notes, "Notes", { maxLength: 2000 }) ?? null);
  const repeat = input.repeat === undefined ? (was?.repeat ?? null) : blank(input.repeat) ? null : requireOneOf(input.repeat, "Repeat", EVENT_REPEATS);
  const until = input.repeatUntil === undefined ? (was?.repeat_until ?? null) : blank(input.repeatUntil) ? null : parseIsoDate(input.repeatUntil, "Until");
  const repeatUntil = repeat ? until : null;
  if (endDate < date) throw new ValidationError("The last day can't be before the first.");
  if (daysBetween(date, endDate) > 60) throw new ValidationError("An event can run for at most 60 days.");
  if (endTime && !startTime) throw new ValidationError("Give a start time with the end time.");
  if (startTime && endTime && endDate === date && endTime <= startTime) throw new ValidationError("The end has to be after the start.");
  if (repeatUntil && repeatUntil < date) throw new ValidationError("The repeat can't end before it starts.");
  return { title, label, date, endDate, startTime, endTime, notes, repeat, repeatUntil };
}

export async function addEvent(tx: OrgTx, input: EventInput & { idempotencyKey?: unknown }): Promise<SharedEvent> {
  requireChanger(tx);
  const key = requireIdempotencyKey(input.idempotencyKey);
  const v = values(input);
  const hash = requestHash("shared_calendar_event", v);
  const inserted = await tx.query<Row>(
    `insert into shared_calendar_events (title, label, start_date, end_date, start_time, end_time, notes, repeat, repeat_until, idempotency_key, request_hash, created_by_user_id, created_by_email, updated_by_email)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13) on conflict (idempotency_key) do nothing returning ${COLUMNS}`,
    [v.title, v.label, v.date, v.endDate, v.startTime, v.endTime, v.notes, v.repeat, v.repeatUntil, key, hash, tx.actor.userId, tx.actor.email],
  );
  if (!inserted.rows[0]) {
    const existing = await tx.query<Row>(`select ${COLUMNS} from shared_calendar_events where idempotency_key = $1`, [key]);
    assertSameRequest(existing.rows[0].request_hash, hash, "event");
    return toEvent(existing.rows[0]);
  }
  await writeAuditEvent(tx, { eventType: "shared_calendar.event_added", entityType: "shared_calendar_event", entityId: inserted.rows[0].id, details: v });
  return toEvent(inserted.rows[0]);
}

/** The event, locked, if it's still as the person saw it (SC6). */
async function lockEvent(tx: OrgTx, idInput: unknown, versionInput: unknown): Promise<Row> {
  requireChanger(tx);
  const id = requireId(idInput, "eventId");
  const version = Number(versionInput);
  if (!Number.isInteger(version) || version < 1) throw new ValidationError("version must be the event's version.");
  const found = await tx.query<Row>(`select ${COLUMNS} from shared_calendar_events where id = $1 and removed_at is null for update`, [id]);
  const row = found.rows[0];
  if (!row) throw new NotFoundError("That event has been removed.");
  if (row.version !== version) throw new ConflictError("Someone changed this event since you opened it. Open it again to see the change.");
  return row;
}

/** Changes an event; for a repeat, every date of it (SC3, SC6). */
export async function changeEvent(tx: OrgTx, id: unknown, input: EventInput & { version?: unknown }): Promise<SharedEvent> {
  const was = await lockEvent(tx, id, input.version);
  const v = values(input, was);
  // Skipped dates belong to the old pattern, so a new pattern starts without them.
  const keepsPattern = v.date === was.start_date && v.repeat === was.repeat;
  const updated = await tx.query<Row>(
    `update shared_calendar_events set title=$2, label=$3, start_date=$4, end_date=$5, start_time=$6, end_time=$7, notes=$8, repeat=$9, repeat_until=$10,
        repeat_skips = case when $11::boolean then repeat_skips else '{}' end, version = version + 1, updated_by_email=$12, updated_at=now()
      where id=$1 returning ${COLUMNS}`,
    [was.id, v.title, v.label, v.date, v.endDate, v.startTime, v.endTime, v.notes, v.repeat, v.repeatUntil, keepsPattern, tx.actor.email],
  );
  await writeAuditEvent(tx, { eventType: "shared_calendar.event_changed", entityType: "shared_calendar_event", entityId: was.id, details: { from: toEvent(was), to: v } });
  return toEvent(updated.rows[0]);
}

/** Removes an event, or with `onDate` just that date of a repeat (SC4). */
export async function removeEvent(tx: OrgTx, id: unknown, input: { version: unknown; onDate?: unknown }): Promise<void> {
  const was = await lockEvent(tx, id, input.version);
  if (blank(input.onDate) || input.onDate === undefined) {
    await tx.query("update shared_calendar_events set removed_at = now(), version = version + 1, updated_by_email = $2, updated_at = now() where id = $1", [was.id, tx.actor.email]);
    await writeAuditEvent(tx, { eventType: "shared_calendar.event_removed", entityType: "shared_calendar_event", entityId: was.id, details: { title: was.title, date: was.start_date } });
    return;
  }
  const date = parseIsoDate(input.onDate, "Date");
  const isOne = was.repeat && startsInRange({ start: was.start_date, end: was.start_date, repeat: was.repeat, until: was.repeat_until, skips: was.repeat_skips }, date, date).length === 1;
  if (!isOne) throw new ValidationError("That isn't one of this event's dates.");
  await tx.query("update shared_calendar_events set repeat_skips = repeat_skips || $2::date, version = version + 1, updated_by_email = $3, updated_at = now() where id = $1", [was.id, date, tx.actor.email]);
  await writeAuditEvent(tx, { eventType: "shared_calendar.date_removed", entityType: "shared_calendar_event", entityId: was.id, details: { title: was.title, date } });
}
