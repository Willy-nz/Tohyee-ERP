import { tool } from "@/lib/ai/document-action-tools";
import { boundedLimit, CURSOR, limitInput, pageByPosition } from "@/lib/ai/limits";
import { type AiTool, DATE, schema } from "@/lib/ai/tools";
import { IDEMPOTENCY, idempotencyKey } from "@/lib/ai/write-tools";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";
import { animalHerdTests, getHerdTest, listHerdTests, recordHerdTest, removeHerdTest } from "@/lib/farming/herd-tests";
import { listFarms } from "@/lib/farming/paddocks";

/*
 * Herd tests for a person's own AI (HT5, HT7): reading them, saving one
 * from a herd testing company's report (an email or a file), and removing
 * one saved wrongly. Saving is at "Make drafts", like an animal's weight;
 * removing is at "Full access" and shows what it acts on first.
 */

const FARM_ID = { type: "string", description: "The farm, from list_farms_and_paddocks. Left out when there's only one." } as const;
const PAGE = { limit: limitInput(100, 500), cursor: CURSOR };
const DECIMAL = (what: string) => ({ type: "string", description: `${what}, a decimal as the report gives it.` }) as const;

async function farmFor(tx: OrgTx, farmId: unknown): Promise<string> {
  if (farmId !== undefined && farmId !== null && farmId !== "") return String(farmId);
  const farms = (await listFarms(tx)).filter((farm) => farm.isActive);
  if (farms.length === 1) return farms[0].id;
  throw new ValidationError("Say which farm (farmId from list_farms_and_paddocks).");
}

export const HERD_TEST_READ_TOOLS: AiTool[] = [
  {
    name: "list_herd_tests",
    title: "List herd tests",
    description: "A farm's herd tests, newest first: date, tester, how many cows, and average litres, fat %, protein %, milk solids (kg) and SCC (thousands per mL). Removed ones only with includeRemoved.",
    level: "read",
    inputSchema: schema({ farmId: FARM_ID, includeRemoved: { type: "boolean" }, ...PAGE }),
    run: async (tx, args) => {
      const page = pageByPosition(await listHerdTests(tx, { farmId: await farmFor(tx, args.farmId), includeRemoved: args.includeRemoved }), args.cursor, boundedLimit(args.limit, 100, 500));
      return { tests: page.rows, more: page.more, nextCursor: page.nextCursor };
    },
  },
  {
    name: "get_herd_test",
    title: "Get a herd test",
    description: "One herd test with each cow's result by tag: litres, fat and protein (percent and kg), milk solids and SCC.",
    level: "read",
    inputSchema: schema({ herdTestId: { type: "string" } }, ["herdTestId"]),
    run: async (tx, args) => getHerdTest(tx, args.herdTestId),
  },
  {
    name: "animal_herd_tests",
    title: "One cow's herd tests",
    description: "One cow's herd test results over time, newest first.",
    level: "read",
    inputSchema: schema({ animalId: { type: "string", description: "The animal, from list_animals." } }, ["animalId"]),
    run: async (tx, args) => ({ results: await animalHerdTests(tx, args.animalId) }),
  },
];

export const HERD_TEST_WRITE_TOOLS: AiTool[] = [
  {
    name: "record_herd_test",
    title: "Record a herd test",
    description:
      "Saves a herd test as the herd testing company reported it: the test date, the tester (e.g. LIC or CRV) and each cow's figures, by the cow's tag, EID or animalId on that farm. Give only figures the report has; nothing is worked out. SCC is in thousands of cells per mL (a report's 120 means 120,000). Rows that match no cow come back in `unmatched` and aren't saved; check them with the person. Say in note where it came from (e.g. the email's subject and date). Sending the same idempotencyKey again does nothing. Bookkeepers and up.",
    level: "draft",
    inputSchema: schema(
      {
        farmId: FARM_ID,
        testedOn: DATE,
        tester: { type: "string", maxLength: 100 },
        note: { type: "string", maxLength: 500 },
        results: {
          type: "array",
          maxItems: 3000,
          items: {
            type: "object",
            properties: {
              tag: { type: "string" },
              eid: { type: "string" },
              animalId: { type: "string" },
              litres: DECIMAL("Litres"),
              fatPercent: DECIMAL("Fat %"),
              proteinPercent: DECIMAL("Protein %"),
              fatKg: DECIMAL("Fat kg"),
              proteinKg: DECIMAL("Protein kg"),
              sccThousands: { type: "integer", description: "Somatic cell count in thousands per mL." },
            },
          },
        },
        idempotencyKey: IDEMPOTENCY,
      },
      ["testedOn", "results"],
    ),
    run: async (tx, args, context) =>
      recordHerdTest(tx, {
        farmId: await farmFor(tx, args.farmId),
        testedOn: args.testedOn,
        tester: args.tester,
        note: args.note,
        results: args.results,
        source: "ai",
        operationKey: `ai:${context.source}:${idempotencyKey(args.idempotencyKey)}`,
      }),
  },
  tool({
    name: "remove_herd_test",
    title: "Remove a herd test",
    description: "Removes a herd test saved wrongly, with all its cows' results: they're kept, marked removed with the reason, and no longer counted.",
    level: "full",
    input: { herdTestId: { type: "string" }, reason: { type: "string", maxLength: 500 } },
    required: ["herdTestId", "reason"],
    shows: async (tx, args) => {
      const test = await getHerdTest(tx, args.herdTestId);
      return { id: test.id, status: test.status, testedDate: test.testedOn, contactName: `${test.cows} cows${test.tester ? `, ${test.tester}` : ""}` };
    },
    act: async (tx, args) => ({ test: await removeHerdTest(tx, args.herdTestId, { reason: args.reason }) }),
  }),
];
