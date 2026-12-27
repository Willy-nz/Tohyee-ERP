import { afterAll, beforeAll, expect, it } from "vitest";
import { findAiTool } from "@/lib/ai/catalogue";
import type { SessionUser } from "@/lib/auth/sessions";
import type { OrgTx } from "@/lib/db/org-transaction";
import { listAnimals } from "@/lib/farming/animals";
import { recordHerdTest } from "@/lib/farming/herd-tests";
import { listMobs } from "@/lib/farming/mobs";
import { addPaddock, saveFarm, setFarmingEnabled } from "@/lib/farming/paddocks";
import { listSoilTests } from "@/lib/farming/soil";
import { listOpenings, updateLivestockSettings } from "@/lib/livestock/movements";
import { updateOrganisationSettings } from "@/lib/organisation-settings/update";
import { createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "ai-farm-setup";

/**
 * The AI fills a farm in from its papers: a lab's soil test, the mobs and
 * animals already there, and the opening livestock. Each tool calls the
 * service its screen calls. Made-up farm and figures.
 */
describeWithDatabase("AI tools that fill a farm in from its papers", () => {
  let server: TestServer;
  let owner: SessionUser;
  const w = {} as Record<string, string>;
  const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: owner.id, email: owner.email }, work);
  const context = { source: "ai:test", role: "owner" } as never;
  const bookkeeper = { source: "ai:test", role: "bookkeeper" } as never;

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("ai-farm-setup@example.com");
    await createTestOrganisation(owner, ORG);
    await as((tx) => setFarmingEnabled(tx, { enabled: true }));
    w.farm = (await as((tx) => saveFarm(tx, { name: "Kowhai Flat" })))[0].id;
    w.paddock = (await as((tx) => addPaddock(tx, { farmId: w.farm, name: "12" }))).id;
  });

  afterAll(async () => {
    await server?.teardown();
  });

  it("record_soil_test saves a lab's results as reported, and refuses the same test twice", async () => {
    const tool = findAiTool("record_soil_test")!;
    expect(tool.level).toBe("draft");
    const args = {
      paddockId: w.paddock,
      sampledOn: "2026-11-01",
      sampleName: "12",
      lab: "Made-up Soil Lab",
      labReference: "9000001",
      depth: "7.5 cm",
      results: [
        { measure: "ph", value: "5.7" },
        { measure: "Olsen P", value: "31", unit: "ug/mL" },
        { measure: "Sulphate Sulphur", value: "<1", unit: "ug/g" },
      ],
    };
    const saved = (await as((tx) => tool.run(tx, args, context))) as { test: { id: string; source: string; results: Array<{ measure: string; value: string | null; valueText: string; unit: string | null }> } };
    expect(saved.test.source).toBe("Entered by an AI app from the lab's report");
    expect(saved.test.results.map((row) => [row.measure, row.valueText, row.unit])).toContainEqual(["pH", "5.7", null]);
    expect(saved.test.results.map((row) => [row.measure, row.valueText, row.unit])).toContainEqual(["Olsen P", "31", "ug/mL"]);
    expect(saved.test.results.find((row) => row.valueText === "<1")).toMatchObject({ unit: "ug/g" });
    await expect(as((tx) => tool.run(tx, args, context))).rejects.toThrow("That test is already saved for 12 (sampled 2026-11-01, lab reference 9000001). Nothing was saved.");
    await expect(as((tx) => tool.run(tx, { ...args, labReference: "9000002", results: [] }, context))).rejects.toThrow();
    expect(await as((tx) => listSoilTests(tx, { farmId: w.farm }))).toHaveLength(1);
  });

  it("add_mob adds stock already on the farm, once, and lists the classes when the class is wrong", async () => {
    const tool = findAiTool("add_mob")!;
    expect(tool.level).toBe("draft");
    await expect(as((tx) => tool.run(tx, { kind: "dairy_cattle", classCode: "cows", head: 250 }, context))).rejects.toThrow(/Dairy cattle has these classes: .*ma_cows/);
    const args = { name: "Milkers", kind: "dairy_cattle", classCode: "ma_cows", head: 250, paddockId: w.paddock, onDate: "2026-11-01", idempotencyKey: "add-mob-milkers" };
    const first = (await as((tx) => tool.run(tx, args, context))) as { mob: { id: string; head: number }; livestock: string };
    const again = (await as((tx) => tool.run(tx, args, context))) as { mob: { id: string }; message: string };
    expect(first).toMatchObject({ mob: { head: 250 }, livestock: "none" });
    expect(again).toMatchObject({ mob: { id: first.mob.id }, message: "Already recorded." });
    expect(await as((tx) => listMobs(tx, { farmId: w.farm }))).toHaveLength(1);
    w.mob = first.mob.id;
  });

  it("add_animals adds all or none, once, and a herd test then matches them", async () => {
    const tool = findAiTool("add_animals")!;
    expect(tool.level).toBe("draft");
    const animals = [
      { kind: "dairy_cattle", tag: "101", sex: "female", mobId: w.mob },
      { kind: "dairy_cattle", tag: "102", eid: "982 000111222333", sex: "female", mobId: w.mob },
    ];
    await expect(as((tx) => tool.run(tx, { animals: [...animals, { kind: "dairy_cattle", tag: "101" }] }, context))).rejects.toThrow(/^Animal 3 \(tag 101\): .* None were added\.$/);
    expect(await as((tx) => listAnimals(tx, { farmId: w.farm }))).toHaveLength(0);
    const first = (await as((tx) => tool.run(tx, { animals, idempotencyKey: "add-animals-1" }, context))) as { added: number; animals: Array<{ id: string; tag: string }> };
    const again = (await as((tx) => tool.run(tx, { animals, idempotencyKey: "add-animals-1" }, context))) as { animals: Array<{ id: string }> };
    expect(first.added).toBe(2);
    expect(again.animals.map((animal) => animal.id)).toEqual(first.animals.map((animal) => animal.id));
    expect(await as((tx) => listAnimals(tx, { farmId: w.farm }))).toHaveLength(2);
    const test = await as((tx) => recordHerdTest(tx, { farmId: w.farm, testedOn: "2026-11-17", results: [{ tag: "101", litres: "22.4" }, { eid: "982 000111222333", litres: "18.0" }] }));
    expect(test.unmatched).toEqual([]);
  });

  it("set_livestock_openings shows what it replaces first, and is for owners and admins", async () => {
    await as((tx) => updateOrganisationSettings(tx, { financialYearEndMonth: 3 }));
    await as((tx) => updateLivestockSettings(tx, { enabled: true, firstYearStart: "2026-04-01" }));
    const tool = findAiTool("set_livestock_openings")!;
    expect(tool.level).toBe("full");
    expect(tool.minRole).toBe("admin");
    const lines = [{ kind: "dairy_cattle", classCode: "ma_cows", head: 250, value: "625000.00" }];
    await expect(as((tx) => tool.run(tx, { lines }, bookkeeper))).rejects.toThrow("owners and admins");
    await expect(as((tx) => tool.run(tx, { lines: [{ ...lines[0], classCode: "cows" }] }, context))).rejects.toThrow(/Line 1: Dairy cattle has these classes/);
    const preview = (await as((tx) => tool.run(tx, { lines }, context))) as { preview: boolean; confirmHash: string; actsOn: Record<string, unknown> };
    expect(preview).toMatchObject({ preview: true, actsOn: { status: "no opening entered yet", reference: "nothing" } });
    expect(await as((tx) => listOpenings(tx))).toEqual([]);
    const done = (await as((tx) => tool.run(tx, { lines, confirmHash: preview.confirmHash, idempotencyKey: "opening-one" }, context))) as { openings: Array<{ classCode: string; head: number; value: string }> };
    expect(done.openings).toMatchObject([{ classCode: "ma_cows", head: 250, value: "625000.00" }]);
    const second = (await as((tx) => tool.run(tx, { lines: [{ ...lines[0], head: 260, value: "650000.00" }] }, context))) as { actsOn: Record<string, unknown> };
    expect(second.actsOn.status).toBe("replaces the opening already entered");
    expect(String(second.actsOn.reference)).toContain("250 head, 625000.00");
  });
});
