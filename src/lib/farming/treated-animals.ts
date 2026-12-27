import { isoDateAt } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { tagKey, tagsInText } from "@/lib/farming/animal-rules";
import { combineWithholding, meatSafeOn, milkSafeFrom, missingWithholding, type Withholding } from "@/lib/farming/treatment-rules";

/*
 * Which animals a treatment was given to (TRT9-TRT11, following common
 * practice, not yet reviewed). A tag is only text: 104 on one farm isn't
 * 104 on another, and a tag can be used again once its animal is gone. So a
 * typed tag is matched to the animal that had it on that farm on the day,
 * from the mobs it has been in, never from where it is now. A tag that
 * matches no animal is reported. A tag changed since still finds the animal
 * it was on (TRT13). Only queries: no checks of who's asking
 * (callers have done that).
 */

export type TreatmentFacts = {
  id: string;
  farmId: string;
  mobId: string | null;
  mobKind: string | null;
  animals: string | null;
  treatedOn: string;
  /** When it was recorded, in microseconds. */
  recordedAt: number;
  givenTime: string | null;
  product: string;
  meat: number | null;
  milk: number | null;
};

/** An animal's time in a mob. `toOn` is the day it left, null while it's there. */
export type Spell = { mobId: string; farmId: string; fromOn: string; toOn: string | null };
type RegisterAnimal = { id: string; farmId: string; kind: string; tag: string; eid: string | null; goneOn: string | null; addedOn: string; spells: Spell[]; held: Held[] };
/** A tag or EID an animal had (as a key), from when and until when: null for from the start, and for still. */
type Change = { on: string; at: number };
type Held = { key: string; since: Change | null; until: Change | null };

/** A moment as a number exact enough to order two changes by. */
const micros = (column: string) => `(extract(epoch from ${column}) * 1000000)::float8`;

/** Active treatments matching `where` (on `t`, and `m` for its mob). */
export async function treatmentFacts(tx: OrgTx, where: string, params: unknown[]): Promise<TreatmentFacts[]> {
  const rows = await tx.query<TreatmentFacts>(
    `select t.id::text, t.farm_id::text as "farmId", t.mob_id::text as "mobId", m.kind as "mobKind", t.animals, t.treated_on::text as "treatedOn", ${micros("t.created_at")} as "recordedAt",
            to_char(t.given_time, 'HH24:MI') as "givenTime", t.product, t.meat_withholding_days as meat, t.milk_withholding_hours as milk
       from animal_treatments t left join mobs m on m.id = t.mob_id
      where t.status = 'active' and ${where}
      order by t.treated_on, t.id`,
    params,
  );
  return rows.rows;
}

/** One treatment's withholding for stock of a kind. */
export function withholdingOf(treatment: TreatmentFacts, kind: string | null): Withholding {
  const missing = missingWithholding(kind, treatment.meat, treatment.milk);
  return {
    meatSafeOn: meatSafeOn(treatment.treatedOn, treatment.meat, treatment.givenTime),
    milkSafeFrom: milkSafeFrom(treatment.treatedOn, treatment.milk, treatment.givenTime),
    ...(missing ? { notEntered: [{ treatmentId: treatment.id, product: treatment.product, treatedOn: treatment.treatedOn, missing }] } : {}),
  };
}

async function registerAnimals(tx: OrgTx, where: string, params: unknown[]): Promise<RegisterAnimal[]> {
  const animals = await tx.query<Omit<RegisterAnimal, "spells" | "held" | "addedOn"> & { addedAt: number }>(
    `select a.id::text, a.farm_id::text as "farmId", a.kind, a.tag, a.eid, case when a.status in ('sold', 'dead') then a.status_on::text end as "goneOn",
            ${micros("a.created_at")} as "addedAt"
       from animals a where ${where}`,
    params,
  );
  if (!animals.rows.length) return [];
  const spells = await tx.query<Spell & { animalId: string }>(
    `select am.animal_id::text as "animalId", am.mob_id::text as "mobId", m.farm_id::text as "farmId", am.from_on::text as "fromOn", am.to_on::text as "toOn"
       from animal_mobs am join mobs m on m.id = am.mob_id where am.animal_id = any($1::bigint[]) order by am.from_on, am.id`,
    [animals.rows.map((row) => row.id)],
  );
  const past = await tx.query<{ animalId: string; what: "tag" | "eid"; value: string | null; on: string; at: number }>(
    `select animal_id::text as "animalId", what, value, changed_on::text as "on", ${micros("changed_at")} as "at"
       from animal_past_tags where animal_id = any($1::bigint[]) order by animal_past_tags.id`,
    [animals.rows.map((row) => row.id)],
  );
  const heldBy = (row: { id: string; tag: string; eid: string | null }): Held[] =>
    (["tag", "eid"] as const).flatMap((what) => {
      let since: Change | null = null;
      const held: Held[] = [];
      for (const change of past.rows) {
        if (change.animalId !== row.id || change.what !== what) continue;
        const until = { on: change.on, at: change.at };
        if (change.value !== null) held.push({ key: tagKey(change.value), since, until });
        since = until;
      }
      const now = row[what];
      return now === null ? held : [...held, { key: tagKey(now), since, until: null }];
    });
  const byAnimal = new Map<string, Spell[]>();
  for (const { animalId, ...spell } of spells.rows) byAnimal.set(animalId, [...(byAnimal.get(animalId) ?? []), spell]);
  return animals.rows.map(({ addedAt, ...row }) => ({ ...row, addedOn: isoDateAt(new Date(addedAt / 1000)), spells: byAnimal.get(row.id) ?? [], held: heldBy(row) }));
}

/** In the mob that day: the day it left counts too, as a treatment that day may have come first. */
const covers = (spell: Spell, date: string) => spell.fromOn <= date && (spell.toOn === null || spell.toOn >= date);

/** The farms an animal was on that day. Animals only change farm with a mob, so between mobs it's where the last one was. */
function farmsOn(animal: RegisterAnimal, date: string): string[] {
  const there = animal.spells.filter((spell) => covers(spell, date));
  if (there.length) return there.map((spell) => spell.farmId);
  const before = animal.spells.filter((spell) => spell.fromOn <= date).at(-1);
  return [(before ?? animal.spells[0])?.farmId ?? animal.farmId];
}

/** Whether an animal had the tag when it was treated, or when that was recorded, or has come by it since: never one it had already lost. */
const couldBe = (animal: RegisterAnimal, key: string, treatment: TreatmentFacts) =>
  animal.held.some((held) => held.key === key && (held.until === null || held.until.on >= treatment.treatedOn || held.until.at >= treatment.recordedAt));

/** Whether it certainly had the tag that day: on the register by then, before or after any change. */
function hadOnDay(animal: RegisterAnimal, key: string, treatment: TreatmentFacts): boolean {
  const date = treatment.treatedOn;
  return animal.held.some((held) => {
    // On the day of a change, a treatment recorded before it was with the old tag.
    if (held.until && (held.until.on < date || (held.until.on === date && held.until.at < treatment.recordedAt))) return false;
    if (held.since) return held.key === key && (held.since.on < date || (held.since.on === date && held.since.at <= treatment.recordedAt));
    return held.key === key && (animal.addedOn <= date || animal.spells.some((spell) => covers(spell, date)));
  });
}

/** Whether a change shows it didn't have the tag then: it was given it later, or had lost it earlier that day. */
const changedAway = (animal: RegisterAnimal, key: string, treatment: TreatmentFacts) =>
  !hadOnDay(animal, key, treatment) && animal.held.every((held) => held.key !== key || held.since !== null || (held.until !== null && held.until.on <= treatment.treatedOn && held.until.at < treatment.recordedAt));

export type TreatedAnimal = { id: string; kind: string; spells: Spell[] };
export type TreatedAnimals = { animals: TreatedAnimal[]; /** Tags typed that match no animal on the farm that day (or the words typed, when none is a tag). */ unmatched: string[] };

/**
 * The register's animals each treatment names. With the mob given too, only
 * its kind of stock. Two kinds with the same tag both count: which was
 * treated isn't known.
 */
export async function treatedAnimals(tx: OrgTx, treatments: readonly TreatmentFacts[]): Promise<Map<string, TreatedAnimals>> {
  const result = new Map<string, TreatedAnimals>();
  const named = treatments.filter((treatment) => treatment.animals !== null).map((treatment) => ({ treatment, keys: tagsInText(treatment.animals) }));
  const keys = [...new Set(named.flatMap((entry) => entry.keys))];
  const animals = keys.length
    ? await registerAnimals(tx, "(regexp_replace(lower(a.tag), '\\s+', '', 'g') = any($1::text[]) or regexp_replace(lower(coalesce(a.eid, '')), '\\s+', '', 'g') = any($1::text[]) or a.id in (select p.animal_id from animal_past_tags p where regexp_replace(lower(p.value), '\\s+', '', 'g') = any($1::text[])))", [keys])
    : [];
  const byKey = new Map<string, RegisterAnimal[]>();
  for (const animal of animals) for (const key of new Set(animal.held.map((held) => held.key))) byKey.set(key, [...(byKey.get(key) ?? []), animal]);
  for (const { treatment, keys: typed } of named) {
    const date = treatment.treatedOn;
    const found = new Map<string, TreatedAnimal>();
    const unmatched: string[] = typed.length ? [] : [treatment.animals!];
    for (const key of typed) {
      const possible = (byKey.get(key) ?? []).filter(
        (animal) =>
          couldBe(animal, key, treatment) && (animal.goneOn === null || animal.goneOn >= date) && (treatment.mobKind === null || animal.kind === treatment.mobKind) && farmsOn(animal, date).includes(treatment.farmId),
      );
      // One that had the tag that day, over one of its kind that didn't (TRT13).
      const had = new Set(possible.filter((animal) => hadOnDay(animal, key, treatment)).map((animal) => animal.kind));
      const holders = possible.filter((animal) => !had.has(animal.kind) || !changedAway(animal, key, treatment));
      // One in a mob that day, over one with the same tag that only came on the register later.
      const there = new Set(holders.filter((animal) => animal.spells.some((spell) => covers(spell, date))).map((animal) => animal.kind));
      const matched = holders.filter((animal) => !there.has(animal.kind) || animal.spells.some((spell) => covers(spell, date)));
      for (const animal of matched) found.set(animal.id, { id: animal.id, kind: animal.kind, spells: animal.spells });
      if (!matched.length) unmatched.push(key);
    }
    result.set(treatment.id, { animals: [...found.values()], unmatched });
  }
  return result;
}

/** The mobs a treated animal was in on the day and since, and from when it was in each. */
export function mobsSince(animal: TreatedAnimal, treatedOn: string): Array<{ mobId: string; at: string }> {
  return animal.spells.filter((spell) => spell.toOn === null || spell.toOn >= treatedOn).map((spell) => ({ mobId: spell.mobId, at: spell.fromOn > treatedOn ? spell.fromOn : treatedOn }));
}

export type AnimalTreatmentFacts = TreatmentFacts & { how: "tag" | "mob" };

/**
 * Every treatment each animal has had, on whichever farm: those naming its
 * tag, and those given to all of a mob while it was in it.
 */
export async function treatmentsOfAnimals(tx: OrgTx, animalIds: readonly string[]): Promise<Map<string, { treatments: AnimalTreatmentFacts[]; withholding: Withholding | null }>> {
  const result = new Map<string, { treatments: AnimalTreatmentFacts[]; withholding: Withholding | null }>();
  const animals = animalIds.length ? await registerAnimals(tx, "a.id = any($1::bigint[])", [animalIds]) : [];
  if (!animals.length) return result;
  const mobIds = [...new Set(animals.flatMap((animal) => animal.spells.map((spell) => spell.mobId)))];
  const farmIds = [...new Set(animals.flatMap((animal) => [animal.farmId, ...animal.spells.map((spell) => spell.farmId)]))];
  const treatments = await treatmentFacts(tx, "(t.mob_id = any($1::bigint[]) or (t.animals is not null and t.farm_id = any($2::bigint[])))", [mobIds, farmIds]);
  const named = await treatedAnimals(tx, treatments);
  for (const animal of animals) {
    const own: AnimalTreatmentFacts[] = [];
    for (const treatment of treatments) {
      const byTag = named.get(treatment.id)?.animals.some((entry) => entry.id === animal.id);
      // A mob treated with no tags typed counts for every animal in it that day, as some of it might be any of them.
      const byMob = !tagsInText(treatment.animals).length && animal.spells.some((spell) => spell.mobId === treatment.mobId && covers(spell, treatment.treatedOn));
      if (byTag || byMob) own.push({ ...treatment, how: byTag ? "tag" : "mob" });
    }
    result.set(animal.id, { treatments: own, withholding: own.reduce<Withholding | null>((all, treatment) => combineWithholding(all, withholdingOf(treatment, animal.kind)), null) });
  }
  return result;
}

/** A treatment by tag that shows on no mob: no animal has the tag, or the animal has been in no mob since. */
export type LooseTreatment = { treatmentId: string; product: string; treatedOn: string; animals: string; unmatchedTags: string[]; withholding: Withholding };

/** A farm's treatments by tag that couldn't be put on a mob, newest first. */
export async function looseTreatments(tx: OrgTx, farmId: string): Promise<LooseTreatment[]> {
  const treatments = await treatmentFacts(tx, "t.farm_id = $1 and t.mob_id is null and t.animals is not null", [farmId]);
  const named = await treatedAnimals(tx, treatments);
  return treatments
    .filter((treatment) => {
      const { animals, unmatched } = named.get(treatment.id)!;
      return unmatched.length > 0 || animals.some((animal) => !mobsSince(animal, treatment.treatedOn).length);
    })
    .map((treatment) => ({ treatmentId: treatment.id, product: treatment.product, treatedOn: treatment.treatedOn, animals: treatment.animals!, unmatchedTags: named.get(treatment.id)!.unmatched, withholding: withholdingOf(treatment, null) }))
    .reverse();
}
