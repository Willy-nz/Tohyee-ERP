import { todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";
import { financialYearEnd, financialYearStart } from "@/lib/financial-year";
import { agedClassSql, mobClassSql } from "@/lib/livestock/class-ageing";
import { className, findClass } from "@/lib/livestock/classes";
import { getLivestockSettings } from "@/lib/reports/livestock-settings";

/*
 * A mob's class on a date (MOB6, following common practice, not yet
 * reviewed). The books age every class at the start of each income year
 * without a movement (LV1). A mob's class is worked out the same way, from
 * the class it was given and the day it was given it (mobs.class_on), so
 * the two agree and nobody has to change a mob's class for its age, which
 * would age it in the books a second time. A year starts where the books'
 * does, from Livestock's first year; an organisation that has never set
 * Livestock up has no yearly ageing, and changes classes by hand.
 *
 * Mixed-age ewes age in part, by the split given for the year, so a mob of
 * them stays as it is until a person says which ones moved (agedBySplit).
 */

export { agedClassSql, mobClassSql };

/** A mob's class on a date: what a movement on that date is recorded as. Before its class was given, the class it was given. */
export async function mobClassOn(tx: OrgTx, mobId: string, date: string): Promise<string> {
  const row = await tx.query<{ code: string }>(`select ${agedClassSql("m.kind", "m.class_code", "m.class_on", "$2")} as code from mobs m where m.id = $1`, [mobId, date]);
  return row.rows[0].code;
}

/** What stock of a class on a date have become by today. */
export async function classToday(tx: OrgTx, kind: string, classCode: string, on: string): Promise<string> {
  const row = await tx.query<{ code: string }>(`select ${agedClassSql("$1::text", "$2::text", "$3", "$4")} as code`, [kind, classCode, on, todayIsoDate()]);
  return row.rows[0].code;
}

/**
 * Whether a class change is the mob's part of the year's ageing split: the
 * books moved that many mixed-age ewes to rising five at the start of the
 * year already (LV1), so changing the mob mustn't move them again. A mob
 * bigger than what's left of the split is refused, to be split first.
 */
export async function agedBySplit(tx: OrgTx, input: { kind: string; classCode: string; toClassCode: string; head: number; date: string }): Promise<boolean> {
  const from = findClass(input.kind, input.classCode);
  if (!from?.agesInPart || from.agesTo !== input.toClassCode) return false;
  const settings = await getLivestockSettings(tx);
  if (!settings.enabled || !settings.firstYearStart) return false;
  const yearStart = financialYearStart(input.date, settings.financialYearEndMonth);
  const row = await tx.query<{ split: number | null; done: number }>(
    `select (select head from livestock_ageing_splits where year_start = $1 and kind = $3 and class_code = $4) as split,
            (select coalesce(sum(e.head_after), 0)::int from mob_events e join mobs m on m.id = e.mob_id
              where e.event_type = 'reclass' and e.livestock_movement_id is null and e.event_date between $1 and $2 and m.kind = $3 and e.from_class_code = $4 and e.to_class_code = $5
                and not exists (select 1 from mob_events r where r.reverses_event_id = e.id)) as done`,
    [yearStart, financialYearEnd(input.date, settings.financialYearEndMonth), input.kind, input.classCode, input.toClassCode],
  );
  const { split, done } = row.rows[0];
  const left = (split ?? 0) - done;
  if (left <= 0) return false;
  if (input.head > left) {
    const to = className(input.kind, input.toClassCode).toLowerCase();
    throw new ValidationError(`The books moved ${split} to ${to} at the start of the year, and ${left} of them ${left === 1 ? "isn't" : "aren't"} in a mob yet. Split ${left} off first and change that mob's class. The rest can then be changed too, and the books will change with them.`);
  }
  return true;
}

/**
 * The day a mob was given the class it had before a class change made by an
 * earlier version, which didn't keep it: its last change before that, or
 * when it came. The class is then aged from there, so reversing a change
 * that only repeated the books' ageing leaves the mob and the books alike.
 */
export async function classGivenBefore(tx: OrgTx, mobId: string, eventId: string): Promise<string> {
  const row = await tx.query<{ on: string }>(
    `select coalesce(
       (select e.event_date from mob_events e where e.mob_id = $1 and e.id < $2 and e.event_type = 'reclass' and not exists (select 1 from mob_events r where r.reverses_event_id = e.id) order by e.id desc limit 1),
       (select case when e.created_how in ('bought', 'born') then e.event_date else greatest(e.event_date, (m.created_at at time zone 'Pacific/Auckland')::date) end
          from mob_events e where e.mob_id = $1 and e.id < $2 and e.event_type in ('created', 'split_in', 'farm_in') order by e.id limit 1),
       (m.created_at at time zone 'Pacific/Auckland')::date)::text as "on"
       from mobs m where m.id = $1`,
    [mobId, eventId],
  );
  return row.rows[0].on;
}
