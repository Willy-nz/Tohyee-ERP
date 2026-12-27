import { todayIsoDate } from "@/lib/dates";
import { findClass, LIVESTOCK_CLASSES } from "./classes";

/*
 * What a class has become after the income years started since, as SQL, by
 * the books' own ageing (LV1, herd.ts): the classes in classes.ts, from
 * Livestock's first year. Mixed-age ewes, who age in part, stay as they are.
 * Used for mobs' classes (farming/mob-classes.ts).
 */

/** No class takes more years than this to reach the last one it ages to. */
const MOST_STEPS = 3;

/** Every class that ages, and what it is after one, two and three year starts. */
const AGED = LIVESTOCK_CLASSES.flatMap((start) => {
  let code = start.code;
  return Array.from({ length: MOST_STEPS }, (_, index) => {
    const now = findClass(start.kind, code);
    if (now?.agesTo && !now.agesInPart) code = now.agesTo;
    return { kind: start.kind, from: start.code, steps: index + 1, to: code };
  });
}).filter((row) => row.to !== row.from);
const AGED_VALUES = AGED.map((row) => `('${row.kind}','${row.from}',${row.steps},'${row.to}')`).join(",");

/** SQL for the class that `code` on the date `on` has become by `asOf`. The arguments are SQL, never anyone's input. */
export function agedClassSql(kind: string, code: string, on: string, asOf: string): string {
  // The income year a date is in, by the calendar year it starts after its balance month.
  const year = (date: string) => `extract(year from (${date})::date - make_interval(months => age_org.financial_year_end_month))::int`;
  return `coalesce((select aged.now from organisation_settings age_org cross join livestock_settings age_set join (values ${AGED_VALUES}) as aged(kind, code, steps, now)
    on aged.kind = ${kind} and aged.code = ${code}
   where age_org.id = true and age_set.id = true and age_set.first_year_start is not null
     and aged.steps = least(${MOST_STEPS}, ${year(asOf)} - greatest(${year(on)}, ${year("age_set.first_year_start")} - 1))), ${code})`;
}

/** SQL for a mob's class now, or when it closed. `mob` is the mobs table's alias. */
export function mobClassSql(mob: string): string {
  const today = `date '${todayIsoDate()}'`;
  return agedClassSql(`${mob}.kind`, `${mob}.class_code`, `${mob}.class_on`, `least(coalesce(${mob}.closed_on, ${today}), ${today})`);
}
