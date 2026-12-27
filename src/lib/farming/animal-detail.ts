import { mobClassSql } from "@/lib/farming/mob-classes";
import type { OrgTx } from "@/lib/db/org-transaction";
import { type Animal, animalRow, animalWeights, type AnimalWeight, loadAnimals } from "@/lib/farming/animals";
import { visibleFarmIds } from "@/lib/farming/access";
import { animalBcs, type BcsPhoto, type BcsRecord, type BcsSuggestion, listSuggestions, photosFor, scaleFor } from "@/lib/farming/bcs";
import { type BcsTargets, targetsFor } from "@/lib/farming/bcs-rules";
import { mobName } from "@/lib/farming/mob-rules";
import { type BreedingRecord, listBreeding } from "@/lib/farming/planning";
import { treatmentsOfAnimals } from "@/lib/farming/treated-animals";
import type { Withholding } from "@/lib/farming/treatment-rules";
import { loadTreatments, type Treatment } from "@/lib/farming/treatments";

/*
 * An animal's page: its details, the mobs it was in, its
 * weights and BCS, photos and AI suggestions, treatments (given by its tag,
 * or to all of its mob while it was in it, on any farm it has lived on), the mob's mating, AI and
 * scanning while it was in it, and the mob's moves while it was in it.
 * Worked out when asked: nothing is copied.
 */

export type AnimalMobSpell = { mobId: string; mobName: string; fromOn: string; toOn: string | null; howIn: string; howOut: string | null };
/** `farmName` is set for one given on another farm it has lived on. */
export type AnimalTreatment = Treatment & { how: "tag" | "mob"; farmName: string | null };
export type AnimalMove = { date: string; mobName: string; from: string | null; to: string | null };

export type AnimalDetail = {
  animal: Animal;
  mobs: AnimalMobSpell[];
  weights: AnimalWeight[];
  bcs: BcsRecord[];
  scale: string;
  targets: BcsTargets | null;
  photos: BcsPhoto[];
  suggestions: BcsSuggestion[];
  treatments: AnimalTreatment[];
  /** Treatments on farms the person can't open: counted, and in the safe dates, but not shown. */
  treatmentsElsewhere: number;
  /** Safe dates from every treatment it has had, on whichever farm. */
  withholding: Withholding | null;
  breeding: BreedingRecord[];
  moves: AnimalMove[];
  offspring: Array<{ id: string; tag: string; birthOn: string | null; status: string }>;
};

const within = (date: string, spell: AnimalMobSpell) => date >= spell.fromOn && (spell.toOn === null || date < spell.toOn);

export async function getAnimal(tx: OrgTx, idInput: unknown): Promise<AnimalDetail> {
  const animal = await animalRow(tx, idInput);
  const spells = await tx.query<{ mob_id: string; farm_id: string; name: string | null; kind: string; class_code: string; from_on: string; to_on: string | null; how_in: string; how_out: string | null }>(
    `select am.mob_id::text, m.farm_id::text, m.name, m.kind, ${mobClassSql("m")} as class_code, am.from_on::text, am.to_on::text, am.how_in, am.how_out
       from animal_mobs am join mobs m on m.id = am.mob_id where am.animal_id = $1 order by am.from_on desc, am.id desc`,
    [animal.id],
  );
  const mobs: AnimalMobSpell[] = spells.rows.map((row) => ({ mobId: row.mob_id, mobName: mobName({ name: row.name, kind: row.kind, classCode: row.class_code }), fromOn: row.from_on, toOn: row.to_on, howIn: row.how_in, howOut: row.how_out }));
  // Every treatment it has had, on whichever farm (TRT11): this animal's, never another's with the same tag.
  const had = (await treatmentsOfAnimals(tx, [animal.id])).get(animal.id);
  const how = new Map((had?.treatments ?? []).map((treatment) => [treatment.id, treatment.how]));
  const visible = await visibleFarmIds(tx);
  const shown = (had?.treatments ?? []).filter((treatment) => visible === null || visible.includes(treatment.farmId)).map((treatment) => treatment.id);
  const farms = new Map((await tx.query<{ id: string; name: string }>("select id::text, name from farms")).rows.map((farm) => [farm.id, farm.name]));
  const treatments: AnimalTreatment[] = shown.length
    ? (await loadTreatments(tx, "t.id = any($1::bigint[])", [shown], shown.length)).map((treatment) => ({ ...treatment, how: how.get(treatment.id)!, farmName: treatment.farmId === animal.farmId ? null : (farms.get(treatment.farmId) ?? null) }))
    : [];
  const breeding: BreedingRecord[] = [];
  const moves: AnimalMove[] = [];
  // Its mobs on farms the person can open: another farm's mob records stay with that farm.
  const open = spells.rows.filter((row) => visible === null || visible.includes(row.farm_id)).map((row) => row.mob_id);
  for (const mobId of new Set(open)) {
    const own = mobs.filter((spell) => spell.mobId === mobId);
    for (const record of await listBreeding(tx, { mobId })) if (own.some((spell) => within(record.onDate, spell))) breeding.push(record);
    const events = await tx.query<{ event_date: string; from_name: string | null; to_name: string | null }>(
      `select e.event_date::text, fp.name as from_name, tp.name as to_name from mob_events e
         left join paddocks fp on fp.id = e.from_paddock_id left join paddocks tp on tp.id = e.to_paddock_id
        where e.mob_id = $1 and e.event_type = 'moved' order by e.event_date desc, e.id desc limit 500`,
      [mobId],
    );
    for (const event of events.rows) if (own.some((spell) => within(event.event_date, spell) || event.event_date === spell.fromOn)) moves.push({ date: event.event_date, mobName: own[0].mobName, from: event.from_name, to: event.to_name });
  }
  breeding.sort((a, b) => (a.onDate < b.onDate ? 1 : -1));
  moves.sort((a, b) => (a.date < b.date ? 1 : -1));
  const offspring = await loadAnimals(tx, "(a.dam_id = $1 or a.sire_id = $1)", [animal.id], 500);
  const scale = await scaleFor(tx, animal.farmId, animal.kind);
  return {
    animal,
    mobs,
    weights: await animalWeights(tx, animal.id),
    bcs: await animalBcs(tx, animal.id),
    scale,
    targets: targetsFor(animal.kind, scale),
    photos: await photosFor(tx, { animalId: animal.id }),
    suggestions: await listSuggestions(tx, { animalId: animal.id }),
    treatments,
    treatmentsElsewhere: how.size - shown.length,
    withholding: had?.withholding ?? null,
    breeding,
    moves: moves.slice(0, 200),
    offspring: offspring.map((child) => ({ id: child.id, tag: child.tag, birthOn: child.birthOn, status: child.status })),
  };
}
