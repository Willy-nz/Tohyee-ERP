import { writeAuditEvent } from "@/lib/audit";
import { parseIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { requireFarmAccess } from "@/lib/farming/access";
import { requireBooks, requireFarmId } from "@/lib/farming/animals";
import { requireFarming } from "@/lib/farming/paddocks";
import { add, cmp, dec, parseDecimalInput, toFixedString } from "@/lib/money/decimal";
import { optionalString, requireId, requireString } from "@/lib/validation";

/*
 * Herd tests (examples HT1-HT8, following common practice, not yet
 * reviewed). A test day on a farm and each cow's result, as the herd
 * testing company reports it: litres, fat and protein (percent and kg),
 * and somatic cell count in thousands per mL. Nothing is worked out from
 * other figures: what the report says is what's kept. Milk solids is fat
 * kg plus protein kg, shown only when both were reported.
 *
 * Cows are found by their Tohyee id, tag or EID on that farm; a row that
 * matches no cow is reported back and not saved. Removing a test keeps it,
 * marked removed with a reason, so a batch (an AI's included) can be undone
 * as a whole.
 */

export const HERD_TEST_SOURCES = ["typed", "import", "ai"] as const;
export type HerdTestSource = (typeof HERD_TEST_SOURCES)[number];
const MAX_RESULTS = 3000;

export type HerdTestSummary = {
  id: string;
  farmId: string;
  testedOn: string;
  tester: string | null;
  note: string | null;
  source: HerdTestSource;
  status: "active" | "removed";
  removedReason: string | null;
  createdByEmail: string;
  createdAt: string;
  cows: number;
  /** Averages over the cows with that figure, as decimal strings; null when none had it. */
  average: { litres: string | null; fatPercent: string | null; proteinPercent: string | null; milkSolidsKg: string | null; sccThousands: string | null };
};

export type HerdTestResult = {
  animalId: string;
  tag: string;
  litres: string | null;
  fatPercent: string | null;
  proteinPercent: string | null;
  fatKg: string | null;
  proteinKg: string | null;
  milkSolidsKg: string | null;
  sccThousands: number | null;
};

export type Unmatched = { row: number; cow: string; reason: string };

type FigureSpec = { label: string; scale: number; max: string };
const FIGURES = {
  litres: { label: "Litres", scale: 1, max: "200" },
  fatPercent: { label: "Fat %", scale: 2, max: "20" },
  proteinPercent: { label: "Protein %", scale: 2, max: "20" },
  fatKg: { label: "Fat kg", scale: 2, max: "20" },
  proteinKg: { label: "Protein kg", scale: 2, max: "20" },
} satisfies Record<string, FigureSpec>;
type FigureName = keyof typeof FIGURES;

function figure(input: unknown, spec: FigureSpec, row: number): string | null {
  if (input === undefined || input === null || input === "") return null;
  const value = parseDecimalInput(input, `Row ${row}: ${spec.label}`, { maxScale: spec.scale, allowZero: true });
  if (cmp(dec(value), dec(spec.max)) > 0) throw new ValidationError(`Row ${row}: ${spec.label} can be at most ${spec.max}.`);
  return value;
}

function scc(input: unknown, row: number): number | null {
  if (input === undefined || input === null || input === "") return null;
  const value = typeof input === "number" ? input : Number(String(input).trim());
  if (!Number.isInteger(value) || value < 0 || value > 100_000) throw new ValidationError(`Row ${row}: SCC is a whole number of thousands of cells per mL, from 0 to 100,000.`);
  return value;
}

function source(input: unknown): HerdTestSource {
  return (HERD_TEST_SOURCES as readonly string[]).includes(String(input)) ? (input as HerdTestSource) : "typed";
}

const SUMMARY_SQL = `
  select t.id::text, t.farm_id::text, t.tested_on::text, t.tester, t.note, t.source, t.status, t.removed_reason, t.created_by_email, t.created_at::text,
         count(r.id)::int as cows,
         round(avg(r.litres), 1)::text as litres, round(avg(r.fat_percent), 2)::text as fat_percent,
         round(avg(r.protein_percent), 2)::text as protein_percent,
         round(avg(r.fat_kg + r.protein_kg), 2)::text as milk_solids, round(avg(r.scc_thousands))::text as scc
    from herd_tests t left join herd_test_results r on r.herd_test_id = t.id`;

type SummaryRow = {
  id: string;
  farm_id: string;
  tested_on: string;
  tester: string | null;
  note: string | null;
  source: HerdTestSource;
  status: "active" | "removed";
  removed_reason: string | null;
  created_by_email: string;
  created_at: string;
  cows: number;
  litres: string | null;
  fat_percent: string | null;
  protein_percent: string | null;
  milk_solids: string | null;
  scc: string | null;
};

function toSummary(row: SummaryRow): HerdTestSummary {
  return {
    id: row.id,
    farmId: row.farm_id,
    testedOn: row.tested_on,
    tester: row.tester,
    note: row.note,
    source: row.source,
    status: row.status,
    removedReason: row.removed_reason,
    createdByEmail: row.created_by_email,
    createdAt: row.created_at,
    cows: row.cows,
    average: { litres: row.litres, fatPercent: row.fat_percent, proteinPercent: row.protein_percent, milkSolidsKg: row.milk_solids, sccThousands: row.scc },
  };
}

async function summary(tx: OrgTx, id: string): Promise<HerdTestSummary> {
  const row = await tx.query<SummaryRow>(`${SUMMARY_SQL} where t.id = $1 group by t.id`, [id]);
  if (!row.rows[0]) throw new NotFoundError("Herd test not found.");
  return toSummary(row.rows[0]);
}

/** A farm's herd tests, newest first, with averages (HT3). Removed ones only when asked. */
export async function listHerdTests(tx: OrgTx, input: { farmId: unknown; includeRemoved?: unknown }): Promise<HerdTestSummary[]> {
  const farmId = await requireFarmId(tx, input.farmId);
  const rows = await tx.query<SummaryRow>(
    `${SUMMARY_SQL} where t.farm_id = $1 and ($2 or t.status = 'active') group by t.id order by t.tested_on desc, t.id desc limit 500`,
    [farmId, input.includeRemoved === true || input.includeRemoved === "true"],
  );
  return rows.rows.map(toSummary);
}

/** One test with every cow's result, by tag (HT3). */
export async function getHerdTest(tx: OrgTx, idInput: unknown): Promise<HerdTestSummary & { results: HerdTestResult[] }> {
  await requireFarming(tx);
  const id = requireId(idInput, "herdTestId");
  const test = await summary(tx, id);
  await requireFarmAccess(tx, test.farmId, "Herd test not found.");
  const results = await tx.query<{
    animal_id: string;
    tag: string;
    litres: string | null;
    fat_percent: string | null;
    protein_percent: string | null;
    fat_kg: string | null;
    protein_kg: string | null;
    scc_thousands: number | null;
  }>(
    `select r.animal_id::text, a.tag, r.litres::text, r.fat_percent::text, r.protein_percent::text, r.fat_kg::text, r.protein_kg::text, r.scc_thousands
       from herd_test_results r join animals a on a.id = r.animal_id where r.herd_test_id = $1`,
    [id],
  );
  const sorted = [...results.rows].sort((a, b) => a.tag.localeCompare(b.tag, "en-NZ", { numeric: true }));
  return {
    ...test,
    results: sorted.map((row) => ({
      animalId: row.animal_id,
      tag: row.tag,
      litres: row.litres,
      fatPercent: row.fat_percent,
      proteinPercent: row.protein_percent,
      fatKg: row.fat_kg,
      proteinKg: row.protein_kg,
      milkSolidsKg: row.fat_kg !== null && row.protein_kg !== null ? toFixedString(add(dec(row.fat_kg), dec(row.protein_kg)), 2) : null,
      sccThousands: row.scc_thousands,
    })),
  };
}

/** One cow's herd test history, newest first (HT4). */
export async function animalHerdTests(tx: OrgTx, animalIdInput: unknown): Promise<Array<{ herdTestId: string; testedOn: string } & Omit<HerdTestResult, "animalId" | "tag">>> {
  await requireFarming(tx);
  const animalId = requireId(animalIdInput, "animalId");
  const animal = await tx.query<{ farm_id: string }>("select farm_id::text from animals where id = $1", [animalId]);
  if (!animal.rows[0]) throw new NotFoundError("Animal not found.");
  await requireFarmAccess(tx, animal.rows[0].farm_id, "Animal not found.");
  const rows = await tx.query<{
    herd_test_id: string;
    tested_on: string;
    litres: string | null;
    fat_percent: string | null;
    protein_percent: string | null;
    fat_kg: string | null;
    protein_kg: string | null;
    scc_thousands: number | null;
  }>(
    `select t.id::text as herd_test_id, t.tested_on::text, r.litres::text, r.fat_percent::text, r.protein_percent::text, r.fat_kg::text, r.protein_kg::text, r.scc_thousands
       from herd_test_results r join herd_tests t on t.id = r.herd_test_id
      where r.animal_id = $1 and t.status = 'active' order by t.tested_on desc, t.id desc`,
    [animalId],
  );
  return rows.rows.map((row) => ({
    herdTestId: row.herd_test_id,
    testedOn: row.tested_on,
    litres: row.litres,
    fatPercent: row.fat_percent,
    proteinPercent: row.protein_percent,
    fatKg: row.fat_kg,
    proteinKg: row.protein_kg,
    milkSolidsKg: row.fat_kg !== null && row.protein_kg !== null ? toFixedString(add(dec(row.fat_kg), dec(row.protein_kg)), 2) : null,
    sccThousands: row.scc_thousands,
  }));
}

export type HerdTestInput = {
  farmId: unknown;
  testedOn: unknown;
  tester?: unknown;
  note?: unknown;
  results: unknown;
  source?: unknown;
  /** Sending the same key again returns the test already saved (an AI retrying, a lost answer). */
  operationKey?: string | null;
};

/**
 * Saves a herd test (HT1, HT2): bookkeepers and up. Each result names its
 * cow by animalId, tag or eid; rows matching no cow on that farm, or a cow
 * already given, come back in `unmatched` and aren't saved. A test with no
 * matched cow isn't saved at all.
 */
export async function recordHerdTest(tx: OrgTx, input: HerdTestInput): Promise<{ created: boolean; test: HerdTestSummary; unmatched: Unmatched[] }> {
  requireBooks(tx, "Recording a herd test");
  const farmId = await requireFarmId(tx, input.farmId);
  const testedOn = parseIsoDate(input.testedOn, "The test date");
  const tester = optionalString(input.tester, "Tester", { maxLength: 100 });
  const note = optionalString(input.note, "Note", { maxLength: 500 });
  if (input.operationKey) {
    const earlier = await tx.query<{ id: string; farm_id: string; tested_on: string }>("select id::text, farm_id::text, tested_on::text from herd_tests where operation_key = $1", [input.operationKey]);
    if (earlier.rows[0]) {
      if (earlier.rows[0].farm_id !== farmId || earlier.rows[0].tested_on !== testedOn) throw new ConflictError("That idempotencyKey was used for a different herd test.");
      return { created: false, test: await summary(tx, earlier.rows[0].id), unmatched: [] };
    }
  }
  if (!Array.isArray(input.results) || input.results.length === 0) throw new ValidationError("Give at least one cow's result.");
  if (input.results.length > MAX_RESULTS) throw new ValidationError(`A herd test can have at most ${MAX_RESULTS.toLocaleString("en-NZ")} cows.`);

  const animals = await tx.query<{ id: string; tag: string; eid: string | null; status: string }>(
    "select id::text, tag, eid, status from animals where farm_id = $1 and kind = 'dairy_cattle'",
    [farmId],
  );
  const byId = new Map(animals.rows.map((animal) => [animal.id, animal]));
  const byKey = new Map<string, Array<(typeof animals.rows)[number]>>();
  for (const animal of animals.rows) {
    for (const key of [animal.tag, animal.eid]) {
      if (!key) continue;
      const normal = key.trim().toLowerCase();
      byKey.set(normal, [...(byKey.get(normal) ?? []), animal]);
    }
  }

  const unmatched: Unmatched[] = [];
  const rows: Array<{ animalId: string; values: Record<FigureName, string | null>; scc: number | null }> = [];
  const seen = new Set<string>();
  input.results.forEach((raw, index) => {
    const row = index + 1;
    const result = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const named = [result.animalId, result.tag, result.eid].find((value) => typeof value === "string" && value.trim() !== "") as string | undefined;
    const cow = named?.trim() ?? "(no cow given)";
    let animal = typeof result.animalId === "string" ? byId.get(result.animalId.trim()) : undefined;
    if (!animal && named) {
      const found = byKey.get(cow.toLowerCase()) ?? [];
      // A tag reused over the years: the cow on the farm now.
      const here = found.filter((candidate) => candidate.status === "on_farm");
      const choice = here.length === 1 ? here : found;
      if (choice.length > 1) {
        unmatched.push({ row, cow, reason: "More than one cow on this farm has that tag. Give the animalId." });
        return;
      }
      animal = choice[0];
    }
    if (!animal) {
      unmatched.push({ row, cow, reason: "No dairy cow on this farm has that tag, EID or id." });
      return;
    }
    if (seen.has(animal.id)) {
      unmatched.push({ row, cow, reason: "That cow is in this test twice; only the first is kept." });
      return;
    }
    const values = Object.fromEntries((Object.keys(FIGURES) as FigureName[]).map((name) => [name, figure(result[name], FIGURES[name], row)])) as Record<FigureName, string | null>;
    const cells = scc(result.sccThousands, row);
    if (Object.values(values).every((value) => value === null) && cells === null) {
      unmatched.push({ row, cow, reason: "No figures given for this cow." });
      return;
    }
    seen.add(animal.id);
    rows.push({ animalId: animal.id, values, scc: cells });
  });
  if (rows.length === 0) throw new ValidationError(`No cow in this herd test matched a cow on this farm, so nothing was saved. ${unmatched.slice(0, 3).map((entry) => `Row ${entry.row} (${entry.cow}): ${entry.reason}`).join(" ")}`);

  const inserted = await tx.query<{ id: string }>(
    "insert into herd_tests (farm_id, tested_on, tester, note, source, operation_key, created_by_email) values ($1, $2, $3, $4, $5, $6, $7) returning id::text",
    [farmId, testedOn, tester, note, source(input.source), input.operationKey ?? null, tx.actor.email],
  );
  const id = inserted.rows[0].id;
  for (const row of rows) {
    await tx.query(
      `insert into herd_test_results (herd_test_id, animal_id, litres, fat_percent, protein_percent, fat_kg, protein_kg, scc_thousands)
       values ($1, $2, $3::numeric, $4::numeric, $5::numeric, $6::numeric, $7::numeric, $8)`,
      [id, row.animalId, row.values.litres, row.values.fatPercent, row.values.proteinPercent, row.values.fatKg, row.values.proteinKg, row.scc],
    );
  }
  await writeAuditEvent(tx, { eventType: "farming.herd_test_recorded", entityType: "herd_test", entityId: id, details: { farmId, testedOn, cows: rows.length, unmatched: unmatched.length, source: source(input.source) } });
  return { created: true, test: await summary(tx, id), unmatched };
}

/** Removes a herd test and all its results: kept, marked removed with the reason (HT6). Bookkeepers and up. */
export async function removeHerdTest(tx: OrgTx, idInput: unknown, input: { reason: unknown }): Promise<HerdTestSummary> {
  await requireFarming(tx);
  requireBooks(tx, "Removing a herd test");
  const id = requireId(idInput, "herdTestId");
  const reason = requireString(input.reason, "Reason", { maxLength: 500 });
  const row = await tx.query<{ farm_id: string; status: string }>("select farm_id::text, status from herd_tests where id = $1 for update", [id]);
  if (!row.rows[0]) throw new NotFoundError("Herd test not found.");
  await requireFarmAccess(tx, row.rows[0].farm_id, "Herd test not found.");
  if (row.rows[0].status !== "active") throw new ValidationError("That herd test is removed already.");
  await tx.query("update herd_tests set status = 'removed', removed_reason = $2 where id = $1", [id, reason]);
  await writeAuditEvent(tx, { eventType: "farming.herd_test_removed", entityType: "herd_test", entityId: id, details: { reason } });
  return summary(tx, id);
}
