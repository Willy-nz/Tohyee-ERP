import type { OrgTx } from "@/lib/db/org-transaction";
import { addDays } from "@/lib/farming/farm-words";
import { looseTreatments, mobsSince, treatedAnimals, treatmentFacts, type TreatmentFacts, treatmentsOfAnimals, withholdingOf } from "@/lib/farming/treated-animals";
import { combineWithholding, gapsOn, gapsText, type Withholding, withholdingDatesText } from "@/lib/farming/treatment-rules";

/*
 * Withholding worked out from what was recorded (TRT1-TRT4, TRT9-TRT12).
 * Only queries: no checks of who's asking (callers have done that for the
 * farm).
 */

/**
 * Events that bring animals into a mob from another mob: a split, a merge,
 * tags moved, a move from another farm, or a sale or death in one mob
 * reversed into another. A reversal that takes animals out isn't one.
 */
const JOINED = `(e.event_type in ('split_in', 'merged_in', 'animals_in', 'farm_in') or (e.event_type = 'reversed' and e.head_change > 0))
        and e.other_mob_id is not null and e.other_mob_id <> e.mob_id`;

type Join = { mobId: string; fromMobId: string; onDate: string };

/**
 * Each mob's withholding: its own treatments, those of mobs its animals
 * came from given before they joined (TRT3), on whichever farm (OPF10), and
 * those given by tag to animals that have been in it (TRT9). Mobs with
 * nothing recorded are left out.
 *
 * Every mob stock could have come from is found, however long the chain or
 * many the moves: there's no limit that could cut the search short and give
 * a date that's too early.
 */
export async function mobWithholdings(tx: OrgTx, mobIds: readonly string[]): Promise<Map<string, Withholding>> {
  const result = new Map<string, Withholding>();
  if (!mobIds.length) return result;
  // Each mob is found once ("union" drops repeats), so this ends when there are no new ones.
  const reached = await tx.query<{ id: string; farm_id: string; kind: string }>(
    `with recursive reached (mob_id) as (
       select unnest($1::bigint[])
       union
       select e.other_mob_id from reached r join mob_events e on e.mob_id = r.mob_id where ${JOINED}
     )
     select m.id::text, m.farm_id::text, m.kind from reached r join mobs m on m.id = r.mob_id`,
    [mobIds],
  );
  const reachedIds = reached.rows.map((row) => row.id);
  const kinds = new Map(reached.rows.map((row) => [row.id, row.kind]));
  const treatments = await treatmentFacts(tx, "(t.mob_id = any($1::bigint[]) or (t.animals is not null and t.farm_id = any($2::bigint[])))", [reachedIds, [...new Set(reached.rows.map((row) => row.farm_id))]]);
  if (!treatments.length) return result;

  // Each mob's treatments, and the day from which its animals had had each.
  const given = new Map<string, Array<{ treatment: TreatmentFacts; at: string }>>();
  const put = (mobId: string, treatment: TreatmentFacts, at: string) => given.set(mobId, [...(given.get(mobId) ?? []), { treatment, at }]);
  const named = await treatedAnimals(tx, treatments);
  for (const treatment of treatments) {
    if (treatment.mobId) put(treatment.mobId, treatment, treatment.treatedOn);
    for (const animal of named.get(treatment.id)?.animals ?? []) for (const { mobId, at } of mobsSince(animal, treatment.treatedOn)) put(mobId, treatment, at);
  }

  const joins = await tx.query<Join>(
    `select distinct e.mob_id::text as "mobId", e.other_mob_id::text as "fromMobId", e.event_date::text as "onDate" from mob_events e where e.mob_id = any($1::bigint[]) and ${JOINED}`,
    [reachedIds],
  );
  const sources = new Map<string, Map<string, string[]>>();
  for (const { mobId, fromMobId, onDate } of joins.rows) {
    const from = sources.get(mobId) ?? new Map<string, string[]>();
    from.set(fromMobId, [...(from.get(fromMobId) ?? []), onDate]);
    sources.set(mobId, from);
  }

  for (const mobId of new Set(mobIds)) {
    const found = new Map<string, TreatmentFacts>();
    for (const [from, before] of latestDates(mobId, sources)) for (const { treatment, at } of given.get(from) ?? []) if (at <= before) found.set(treatment.id, treatment);
    const kind = kinds.get(mobId) ?? null;
    const withholding = [...found.values()].reduce<Withholding | null>((all, treatment) => combineWithholding(all, withholdingOf(treatment, kind)), null);
    if (withholding) result.set(mobId, withholding);
  }
  return result;
}

/**
 * Every mob this one's animals could have come from, with the latest day any
 * of them could still have been there: treatments up to that day came with
 * them. The mob with the latest day is always settled next, and going back
 * a step never gives a later one, so each mob is settled once.
 */
export function latestDates(mobId: string, sources: ReadonlyMap<string, ReadonlyMap<string, readonly string[]>>): Map<string, string> {
  const settled = new Map<string, string>();
  const waiting = new Map([[mobId, "9999-12-31"]]);
  while (waiting.size) {
    let mob = "";
    let before = "";
    for (const [id, date] of waiting) if (date > before) [mob, before] = [id, date];
    waiting.delete(mob);
    settled.set(mob, before);
    for (const [from, dates] of sources.get(mob) ?? []) {
      if (settled.has(from)) continue;
      let latest = waiting.get(from) ?? "";
      for (const date of dates) if (date <= before && date > latest) latest = date;
      if (latest) waiting.set(from, latest);
    }
  }
  return settled;
}

/**
 * The withholding on stock leaving a mob: the mob's, and that of each tagged
 * animal named as going, wherever it was treated.
 */
export async function leavingWithholding(tx: OrgTx, mob: { withholding: Withholding | null }, animalIds: readonly string[]): Promise<Withholding | null> {
  let all = mob.withholding;
  for (const { withholding } of (await treatmentsOfAnimals(tx, animalIds)).values()) all = combineWithholding(all, withholding);
  return all;
}

/**
 * Treatments by tag on this farm that show on no mob, still in force or with
 * no withholding entered: one of the animals leaving could be the one
 * treated. Null when there are none.
 */
export async function looseTreatmentWarning(tx: OrgTx, farmId: string, onDate: string): Promise<string | null> {
  const texts = (await looseTreatments(tx, farmId)).flatMap((loose) => {
    const dates = withholdingDatesText(loose.withholding, onDate);
    const gaps = gapsOn(loose.withholding, onDate);
    if (loose.treatedOn > onDate || (!dates && !gaps.length)) return [];
    return [`${loose.unmatchedTags.length ? loose.unmatchedTags.join(", ") : loose.animals} (${[gaps.length ? `${gapsText(gaps)} not entered` : `${loose.product} on ${loose.treatedOn}`, dates].filter(Boolean).join("; ")})`];
  });
  if (!texts.length) return null;
  return `Treatments by tag that aren't on any mob: ${texts.slice(0, 3).join(", ")}${texts.length > 3 ? ` and ${texts.length - 3} more` : ""}. Check none of these animals is one of them.`;
}

export type PaddockWithheld = { paddockId: string; until: string; product: string | null; jobId: string };

/**
 * Paddocks not safe to graze on `onDate` (TRT5): an active spray job's
 * withholding, from the day spraying finished, for each of the job's
 * paddocks. "Until" is the first day it's safe. Withdrawn jobs don't count.
 */
export async function paddockWithholdings(tx: OrgTx, farmId: string, onDate: string): Promise<Map<string, PaddockWithheld>> {
  const rows = await tx.query<{ paddock_id: string; from_on: string; days: number; product: string | null; job_id: string }>(
    `select p.paddock_id::text, w.from_on::text, w.days, j.product, j.id::text as job_id
       from paddock_withholdings w
       join tractor_jobs j on j.id = w.tractor_job_id and j.status = 'active'
       cross join lateral unnest(j.paddock_ids) as p(paddock_id)
      where w.farm_id = $1 and w.status = 'active' and w.from_on + w.days > $2::date and w.from_on <= $2::date`,
    [farmId, onDate],
  );
  const result = new Map<string, PaddockWithheld>();
  for (const row of rows.rows) {
    const until = addDays(row.from_on, row.days);
    const current = result.get(row.paddock_id);
    if (!current || until > current.until) result.set(row.paddock_id, { paddockId: row.paddock_id, until, product: row.product, jobId: row.job_id });
  }
  return result;
}
