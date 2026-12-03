import { createHash } from "node:crypto";
import { tool } from "@/lib/ai/document-action-tools";
import { type AiTool, DATE, type JsonSchema, schema, type ToolContext } from "@/lib/ai/tools";
import { IDEMPOTENCY, idempotencyKey } from "@/lib/ai/write-tools";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, ValidationError } from "@/lib/errors";
import { ANIMAL_SEXES } from "@/lib/farming/animal-rules";
import { createAnimal } from "@/lib/farming/animals";
import { createMob } from "@/lib/farming/mobs";
import { listFarms } from "@/lib/farming/paddocks";
import { addSoilTest, listSoilTests } from "@/lib/farming/soil";
import { classesOf, findClass, KIND_NAMES, LIVESTOCK_KINDS, type LivestockKind } from "@/lib/livestock/classes";
import { listOpenings, setOpenings } from "@/lib/livestock/movements";

/*
 * AI tools that fill a farm in from its papers: a lab's soil test results,
 * the mobs and animals already on the farm, and the first year's opening
 * livestock. Each calls the service its screen calls, so the same rules,
 * farm access and history apply.
 *
 * Soil tests, mobs already on the farm and animals change no money, so they
 * are "Make drafts" tools. The opening is what the first year's valuation
 * starts from and replaces what was there, so it is for owners and admins at
 * "Full access", after a preview.
 */

const FARM_ID: JsonSchema = { type: "string", description: "The farm, from list_farms_and_paddocks. Leave out when there's only one." };
const KIND: JsonSchema = { type: "string", enum: [...LIVESTOCK_KINDS], description: "The kind of stock." };
const FROM_PAPERS = " Use what the person's papers or the person say; leave out what they don't give rather than guessing.";

async function farmFor(tx: OrgTx, farmId: unknown): Promise<string> {
  if (farmId !== undefined && farmId !== null && farmId !== "") return String(farmId);
  const farms = (await listFarms(tx)).filter((farm) => farm.isActive);
  if (farms.length === 1) return farms[0].id;
  if (farms.length === 0) throw new ValidationError("There are no farms yet.");
  throw new ValidationError(`There are ${farms.length} farms: give farmId (list_farms_and_paddocks lists them).`);
}

/** One UUID per row of a batch, so sending the batch again finds each row's first. */
function rowOperationId(context: ToolContext, key: string, row: number): string {
  const hex = createHash("sha256").update(`${context.source}:${key}:${row}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Says which class codes a kind has when the one given isn't one of them. */
function requireClass(kind: unknown, classCode: unknown, label = ""): void {
  if (typeof kind !== "string" || !(LIVESTOCK_KINDS as readonly string[]).includes(kind)) throw new ValidationError(`${label}kind must be one of: ${LIVESTOCK_KINDS.join(", ")}.`);
  if (typeof classCode === "string" && findClass(kind as LivestockKind, classCode)) return;
  const classes = classesOf(kind as LivestockKind).map((entry) => `${entry.code} (${entry.name})`).join(", ");
  throw new ValidationError(`${label}${KIND_NAMES[kind as LivestockKind]} has these classes: ${classes}.`);
}

export const FARM_SETUP_WRITE_TOOLS: AiTool[] = [
  {
    name: "record_soil_test",
    title: "Record a soil test's results",
    description:
      `Saves one soil test as the lab reported it, as Soil › Add test does: the paddock, the day it was sampled, the lab and its reference, and each result (the measure as the report names it, e.g. pH, Olsen P, Potassium; the result as printed; the lab's unit). One call for each sample on the report. Nothing is worked out or judged. A test already saved for that paddock, day and lab reference is refused.${FROM_PAPERS}`,
    level: "draft",
    inputSchema: schema(
      {
        paddockId: { type: "string", description: "The paddock's id, from list_farms_and_paddocks." },
        sampledOn: DATE,
        sampleName: { type: "string", maxLength: 100, description: "The sample's name on the report." },
        lab: { type: "string", maxLength: 100 },
        labReference: { type: "string", maxLength: 100, description: "The lab's own number for this sample." },
        depth: { type: "string", maxLength: 40, description: 'Such as "75 mm".' },
        results: {
          type: "array",
          minItems: 1,
          maxItems: 100,
          items: {
            type: "object",
            properties: {
              measure: { type: "string", maxLength: 100 },
              value: { type: "string", description: 'The result as printed, e.g. "5.8" or "<1".' },
              unit: { type: "string", maxLength: 40 },
            },
            required: ["measure", "value"],
          },
        },
      },
      ["paddockId", "sampledOn", "results"],
    ),
    run: async (tx, args) => {
      const reference = typeof args.labReference === "string" ? args.labReference.trim() : "";
      if (reference) {
        const saved = (await tx.query<{ farm_id: string }>("select farm_id::text from paddocks where id::text = $1", [String(args.paddockId)])).rows[0];
        if (saved) {
          const same = (await listSoilTests(tx, { farmId: saved.farm_id, paddockId: args.paddockId })).find((test) => test.sampledOn === args.sampledOn && (test.labReference ?? "").toLowerCase() === reference.toLowerCase());
          if (same) throw new ConflictError(`That test is already saved for ${same.paddockName} (sampled ${same.sampledOn}, lab reference ${same.labReference}). Nothing was saved.`);
        }
      }
      return { test: await addSoilTest(tx, { paddockId: args.paddockId, sampledOn: args.sampledOn, sampleName: args.sampleName, lab: args.lab, labReference: args.labReference, depth: args.depth, results: args.results, source: "Entered by an AI app from the lab's report" }) };
    },
  },
  {
    name: "add_mob",
    title: "Add a mob already on the farm",
    description:
      `Adds a mob of stock that is already on the farm, as Mobs › Add does with "already on the farm": its kind, class, head, and optionally a name, tag colour and the paddock it's in. Nothing changes in the books' livestock count: bought stock goes in with buy_into_mob and births with record_mob_births, on a mob that exists. A wrong classCode is refused with the kind's classes listed.${FROM_PAPERS}`,
    level: "draft",
    inputSchema: schema(
      {
        farmId: FARM_ID,
        name: { type: "string", maxLength: 100 },
        kind: KIND,
        classCode: { type: "string", description: "The class within the kind. Call with a guess to be shown the kind's classes." },
        head: { type: "integer", minimum: 1 },
        tagColour: { type: "string", maxLength: 30 },
        paddockId: { type: "string", description: "The paddock they're in, from list_farms_and_paddocks." },
        onDate: DATE,
        note: { type: "string", maxLength: 500 },
        idempotencyKey: IDEMPOTENCY,
      },
      ["kind", "classCode", "head"],
    ),
    run: async (tx, args, context) => {
      requireClass(args.kind, args.classCode);
      const farmId = await farmFor(tx, args.farmId);
      return createMob(tx, { farmId, name: args.name, kind: args.kind, classCode: args.classCode, head: args.head, tagColour: args.tagColour, paddockId: args.paddockId, ...(args.onDate ? { onDate: args.onDate } : {}), note: args.note, how: "on_farm", operationId: rowOperationId(context, idempotencyKey(args.idempotencyKey), 0) });
    },
  },
  {
    name: "add_animals",
    title: "Add animals",
    description:
      `Adds one or more animals to a farm by tag, as Animals › Add does: each with its kind and tag, and optionally its EID or NAIT number, sex, breed, birth date and the mob it's in (tagging an animal into a mob changes no head count). All of them are added, or none: a tag or EID the farm already has refuses the lot and says which. Herd tests and treatments are then matched to them by tag or EID. At most 500 at a time.${FROM_PAPERS}`,
    level: "draft",
    inputSchema: schema(
      {
        farmId: FARM_ID,
        animals: {
          type: "array",
          minItems: 1,
          maxItems: 500,
          items: {
            type: "object",
            properties: {
              kind: KIND,
              tag: { type: "string", maxLength: 30 },
              eid: { type: "string", maxLength: 30, description: "EID or NAIT number." },
              sex: { type: "string", enum: [...ANIMAL_SEXES] },
              breed: { type: "string", maxLength: 60 },
              birthOn: DATE,
              mobId: { type: "string", description: "A mob of the same kind on this farm, from list_mobs." },
              note: { type: "string", maxLength: 500 },
            },
            required: ["kind", "tag"],
          },
        },
        idempotencyKey: IDEMPOTENCY,
      },
      ["animals"],
    ),
    run: async (tx, args, context) => {
      const farmId = await farmFor(tx, args.farmId);
      const rows = Array.isArray(args.animals) ? (args.animals as Array<Record<string, unknown>>) : [];
      if (rows.length === 0) throw new ValidationError("Give at least one animal.");
      if (rows.length > 500) throw new ValidationError("At most 500 animals at a time.");
      const key = idempotencyKey(args.idempotencyKey);
      const added = [];
      for (const [index, row] of rows.entries()) {
        const { kind, tag, eid, sex, breed, birthOn, mobId, note } = row ?? {};
        try {
          added.push(await createAnimal(tx, { farmId, kind, tag, eid, sex, breed, birthOn, mobId, note, operationId: rowOperationId(context, key, index + 1) }));
        } catch (error) {
          if (error instanceof ValidationError || error instanceof ConflictError) throw new (error.constructor as new (message: string) => Error)(`Animal ${index + 1}${typeof tag === "string" ? ` (tag ${tag})` : ""}: ${error.message} None were added.`);
          throw error;
        }
      }
      return { added: added.length, animals: added.map((animal) => ({ id: animal.id, kind: animal.kind, tag: animal.tag, eid: animal.eid })) };
    },
  },
  tool({
    name: "set_livestock_openings",
    title: "Set the opening livestock",
    description:
      "Livestock › Opening: the first year's opening head and value for each class, from last year's accounts or livestock workpaper, as at the end of the year before. It replaces the whole opening, so give every class that had stock; it is refused once a valuation is approved. The values must be the ones in the accounts: never estimate them. A wrong classCode is refused with the kind's classes listed.",
    role: "admin",
    level: "full",
    input: {
      lines: {
        type: "array",
        minItems: 1,
        maxItems: 100,
        items: {
          type: "object",
          properties: {
            kind: KIND,
            classCode: { type: "string" },
            head: { type: "integer", minimum: 0 },
            value: { type: "string", description: 'The class\'s opening value in dollars, a decimal, e.g. "154000.00".' },
          },
          required: ["kind", "classCode", "head", "value"],
        },
      },
    },
    required: ["lines"],
    shows: async (tx, args) => {
      for (const [index, line] of (Array.isArray(args.lines) ? (args.lines as Array<Record<string, unknown>>) : []).entries()) requireClass(line?.kind, line?.classCode, `Line ${index + 1}: `);
      const now = await listOpenings(tx);
      return { status: now.length ? "replaces the opening already entered" : "no opening entered yet", reference: now.length ? now.map((line) => `${line.className}: ${line.head} head, ${line.value}`).join("; ") : "nothing" };
    },
    act: async (tx, args) => ({ openings: await setOpenings(tx, { lines: args.lines }) }),
  }),
];
