import { writeAuditEvent } from "@/lib/audit";
import { businessTimeZone, isoDateAt } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { averageWeek, dayStart, minutesByDay, ranTooLong } from "@/lib/marketing/hub-rules";
import { shiftDays, weekOf } from "@/lib/marketing/plan";
import { parseDecimalInput } from "@/lib/money/decimal";
import { requireMarketing } from "@/lib/organisations/marketing-switch";
import { optionalId, optionalString, requireId } from "@/lib/validation";

/** One person's hours at work (MKT32): only ever the signed-in person's own. Not payroll. */

export type HoursEntry = { id: string; startedAt: string; endedAt: string | null; note: string; stepId: string | null };
export type MyHours = {
  running: HoursEntry | null;
  /** It has run over 12 hours, so it has to be asked when it stopped. */
  forgotten: boolean;
  days: Array<{ day: string; minutes: number }>;
  weekMinutes: number;
  /** Over the 4 weeks before this one. */
  averageMinutes: number | null;
  /** Hours a week to stay under; the organisation's. */
  limit: string | null;
  today: string;
  /** This week's, latest first, and one still running from before. */
  entries: HoursEntry[];
};

const LONGEST_ENTRY = 24 * 3_600_000;
type Row = { id: string; started_at: Date; ended_at: Date | null; note: string; step_id: string | null };
const SELECT = "select id::text, started_at, ended_at, note, step_id::text from marketing_hours";
const toEntry = (row: Row): HoursEntry => ({ id: row.id, startedAt: new Date(row.started_at).toISOString(), endedAt: row.ended_at ? new Date(row.ended_at).toISOString() : null, note: row.note, stepId: row.step_id });

/** The signed-in person; an AI's own account keeps no hours. */
function me(tx: OrgTx): string {
  if (!tx.actor.userId || tx.actor.agentOf) throw new ForbiddenError("Hours are a person's own.");
  return tx.actor.userId;
}

export async function readHours(tx: OrgTx, now = new Date()): Promise<MyHours> {
  await requireMarketing(tx);
  const zone = businessTimeZone();
  const today = isoDateAt(now, zone);
  const week = weekOf(today);
  const weeks = [4, 3, 2, 1].map((back) => week.map((day) => shiftDays(day, -7 * back)));
  const rows = (await tx.query<Row>(`${SELECT} where user_id = $1 and (ended_at is null or ended_at > $2) order by started_at desc, marketing_hours.id desc`, [me(tx), new Date(dayStart(weeks[0][0], zone))])).rows;
  const entries = rows.map(toEntry);
  const minutes = (days: string[]) => minutesByDay(entries, days, now.getTime(), zone);
  const total = (days: string[]) => minutes(days).reduce((sum, each) => sum + each, 0);
  const running = entries.find((entry) => entry.endedAt === null) ?? null;
  const limit = (await tx.query<{ hours: string | null }>("select hours_a_week::text as hours from marketing_settings where id = true")).rows[0]?.hours ?? null;
  const inWeek = minutes(week);
  const from = dayStart(week[0], zone);
  return {
    running,
    forgotten: running !== null && ranTooLong(running, now.getTime()),
    days: week.map((day, at) => ({ day, minutes: inWeek[at] })),
    weekMinutes: inWeek.reduce((sum, each) => sum + each, 0),
    averageMinutes: averageWeek(weeks.map(total)),
    limit,
    today,
    entries: entries.filter((entry) => entry.endedAt === null || Date.parse(entry.endedAt) > from),
  };
}

function moment(input: unknown, label: string): Date {
  const at = typeof input === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(input) ? new Date(input) : null;
  if (!at || Number.isNaN(at.getTime())) throw new ValidationError(`${label} must be a day and time.`);
  return at;
}

/** Holds the person's own hours still, so two taps or two screens can't overlap. */
const holdStill = (tx: OrgTx) => tx.query("select pg_advisory_xact_lock(hashtext('marketing_hours'), hashtext($1))", [me(tx)]);

async function mine(tx: OrgTx, idInput: unknown): Promise<HoursEntry> {
  const row = (await tx.query<Row>(`${SELECT} where id = $1 and user_id = $2`, [requireId(idInput, "entryId"), me(tx)])).rows[0];
  if (!row) throw new NotFoundError("That time wasn't found.");
  return toEntry(row);
}

/** Refuses times that don't make sense, or that count the same minutes twice. */
async function check(tx: OrgTx, start: Date, end: Date | null, now: Date, except: string | null): Promise<void> {
  if (start > now || (end && end > now)) throw new ValidationError("That time hasn't come yet.");
  if (end && end <= start) throw new ValidationError("The finish has to be after the start.");
  if (end && end.getTime() - start.getTime() > LONGEST_ENTRY) throw new ValidationError("One stretch of work can be at most 24 hours.");
  const clash = await tx.query("select 1 from marketing_hours where user_id = $1 and id is distinct from $2::bigint and started_at < coalesce($4::timestamptz, 'infinity') and coalesce(ended_at, 'infinity') > $3", [me(tx), except, start, end]);
  if (clash.rowCount) throw new ConflictError("That overlaps time you already have.");
}

/** Starts the clock; when it's already going, it keeps going. */
export async function startClock(tx: OrgTx, input: { stepId?: unknown } = {}, now = new Date()): Promise<void> {
  await requireMarketing(tx);
  await holdStill(tx);
  if ((await tx.query("select 1 from marketing_hours where user_id = $1 and ended_at is null", [me(tx)])).rowCount) return;
  const stepId = optionalId(input.stepId, "stepId");
  await tx.query("insert into marketing_hours (user_id, started_at, step_id) values ($1, $2, (select id from marketing_steps where id = $3))", [me(tx), now, stepId]);
}

/** Adds time by hand. */
export async function addHours(tx: OrgTx, input: Record<string, unknown>, now = new Date()): Promise<void> {
  await requireMarketing(tx);
  await holdStill(tx);
  const start = moment(input.startedAt, "The start");
  const end = moment(input.endedAt, "The finish");
  await check(tx, start, end, now, null);
  await tx.query("insert into marketing_hours (user_id, started_at, ended_at, note) values ($1, $2, $3, $4)", [me(tx), start, end, optionalString(input.note, "The note", { maxLength: 200 }) ?? ""]);
}

/** Changes the person's own time, or with `stop` stops it now; one that ran over 12 hours needs the time it stopped. */
export async function changeHours(tx: OrgTx, idInput: unknown, input: Record<string, unknown>, now = new Date()): Promise<void> {
  await requireMarketing(tx);
  await holdStill(tx);
  const entry = await mine(tx, idInput);
  if (input.stop === true) {
    // Stopped already, such as on another screen.
    if (entry.endedAt) return;
    if (ranTooLong(entry, now.getTime())) throw new ValidationError("The clock has run over 12 hours. Say what time you stopped.");
    // At least a second, so a start and stop in one breath is still kept.
    await tx.query("update marketing_hours set ended_at = greatest($2, started_at + interval '1 second') where id = $1", [entry.id, now]);
    return;
  }
  const start = input.startedAt === undefined ? new Date(entry.startedAt) : moment(input.startedAt, "The start");
  const end = input.endedAt === undefined ? (entry.endedAt ? new Date(entry.endedAt) : null) : moment(input.endedAt, "The finish");
  await check(tx, start, end, now, entry.id);
  await tx.query("update marketing_hours set started_at = $2, ended_at = $3, note = $4 where id = $1", [entry.id, start, end, input.note === undefined ? entry.note : (optionalString(input.note, "The note", { maxLength: 200 }) ?? "")]);
}

export async function removeHours(tx: OrgTx, idInput: unknown): Promise<void> {
  await requireMarketing(tx);
  const entry = await mine(tx, idInput);
  await tx.query("delete from marketing_hours where id = $1", [entry.id]);
}

/** Hours a week to stay under; empty for none. */
export async function saveHoursLimit(tx: OrgTx, input: unknown): Promise<void> {
  await requireMarketing(tx);
  const hours = input === null || input === "" ? null : parseDecimalInput(input, "Hours a week", { maxScale: 1 });
  if (hours !== null && Number(hours) > 100) throw new ValidationError("Hours a week can be at most 100.");
  await tx.query("update marketing_settings set hours_a_week = $1, updated_by_email = $2, updated_at = now() where id = true", [hours, tx.actor.email]);
  await writeAuditEvent(tx, { eventType: "marketing.hours_limit_changed", entityType: "organisation", entityId: tx.organisationId, details: { hours } });
}
