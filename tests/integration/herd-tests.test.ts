import { afterAll, beforeAll, expect, it } from "vitest";
import * as listRoute from "@/app/api/farming/farms/[farmId]/herd-tests/route";
import * as removeRoute from "@/app/api/farming/herd-tests/[herdTestId]/remove/route";
import { findAiTool } from "@/lib/ai/catalogue";
import type { SessionUser } from "@/lib/auth/sessions";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { createAnimal } from "@/lib/farming/animals";
import { animalHerdTests, getHerdTest, listHerdTests, recordHerdTest } from "@/lib/farming/herd-tests";
import { createMob } from "@/lib/farming/mobs";
import { saveFarm, setFarmingEnabled } from "@/lib/farming/paddocks";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, params, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "herd-test-farm";
type Handler = (request: Request, context: never) => Promise<Response>;

/** Herd tests (HT1-HT8 in docs/ACCOUNTING-EXAMPLES.md, following common practice, not yet reviewed). */
describeWithDatabase("herd tests", () => {
  let server: TestServer;
  let owner: SessionUser;
  let viewer: SessionUser;
  const w = {} as Record<string, string>;
  const as = (user: SessionUser) => <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: user.id, email: user.email }, work);

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("herd-owner@example.com");
    viewer = await createTestUser("herd-viewer@example.com");
    await createTestOrganisation(owner, ORG);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'viewer')", [ORG, viewer.id]);
    const run = as(owner);
    await run((tx) => setFarmingEnabled(tx, { enabled: true }));
    w.farm = (await run((tx) => saveFarm(tx, { name: "Kelly Farm South" })))[0].id;
    const mob = (await run((tx) => createMob(tx, { farmId: w.farm, name: "Milkers", kind: "dairy_cattle", classCode: "ma_cows", head: 10, onDate: "2026-09-01" }))).mob;
    for (const tag of ["101", "102", "214"]) w[tag] = (await run((tx) => createAnimal(tx, { farmId: w.farm, kind: "dairy_cattle", tag, sex: "female", mobId: mob.id, onDate: "2026-09-01" }))).id;
    w["300"] = (await run((tx) => createAnimal(tx, { farmId: w.farm, kind: "dairy_cattle", tag: "300", eid: "982 000123456789", sex: "female", mobId: mob.id, onDate: "2026-10-01" }))).id;
  });

  afterAll(async () => {
    await server?.teardown();
  });

  it("HT1, HT2 saves each cow's figures as reported, by tag, and reports rows that match no cow", async () => {
    const saved = await as(owner)((tx) =>
      recordHerdTest(tx, {
        farmId: w.farm,
        testedOn: "2026-10-14",
        tester: "LIC",
        results: [
          { tag: "101", litres: "22.4", fatPercent: "4.85", proteinPercent: "3.92", fatKg: "1.12", proteinKg: "0.90", sccThousands: 85 },
          { tag: "102", litres: "18.0", fatPercent: "5.10", proteinPercent: "4.01", fatKg: "0.94", proteinKg: "0.74", sccThousands: 412 },
          { eid: "982 000123456789", litres: "25.0", sccThousands: 60 },
          { tag: "999", litres: "20.0" },
          { tag: "101", litres: "1.0" },
          { tag: "214" },
        ],
      }),
    );
    expect(saved.created).toBe(true);
    expect(saved.unmatched).toEqual([
      { row: 4, cow: "999", reason: "No dairy cow on this farm has that tag, EID or id." },
      { row: 5, cow: "101", reason: "That cow is in this test twice; only the first is kept." },
      { row: 6, cow: "214", reason: "No figures given for this cow." },
    ]);
    expect(saved.test).toMatchObject({ testedOn: "2026-10-14", tester: "LIC", cows: 3, source: "typed", average: { litres: "21.8", fatPercent: "4.98", proteinPercent: "3.97", milkSolidsKg: "1.85", sccThousands: "186" } });
    const detail = await as(owner)((tx) => getHerdTest(tx, saved.test.id));
    expect(detail.results.map((row) => [row.tag, row.litres, row.milkSolidsKg, row.sccThousands])).toEqual([
      ["101", "22.4", "2.02", 85],
      ["102", "18.0", "1.68", 412],
      ["300", "25.0", null, 60],
    ]);
    // Found by its EID.
    expect(detail.results.find((row) => row.tag === "300")!.animalId).toBe(w["300"]);
    // Nothing matched: nothing saved.
    await expect(as(owner)((tx) => recordHerdTest(tx, { farmId: w.farm, testedOn: "2026-10-15", results: [{ tag: "999", litres: "1" }] }))).rejects.toThrow("nothing was saved");
    await expect(as(owner)((tx) => recordHerdTest(tx, { farmId: w.farm, testedOn: "2026-10-15", results: [{ tag: "101", fatPercent: "4.123" }] }))).rejects.toThrow("at most 2 decimal places");
  });

  it("HT3, HT4 lists tests with averages and each cow's history; viewers read but can't save", async () => {
    const response = await (listRoute.GET as Handler)(apiRequest(`/api/farming/farms/${w.farm}/herd-tests?organisationId=${ORG}`, { cookie: await sessionCookieFor(viewer) }), params({ farmId: w.farm }) as never);
    expect(response.status).toBe(200);
    expect(((await response.json()) as { tests: unknown[] }).tests).toHaveLength(1);
    const post = await (listRoute.POST as Handler)(
      apiRequest(`/api/farming/farms/${w.farm}/herd-tests`, { method: "POST", cookie: await sessionCookieFor(viewer), body: { organisationId: ORG, testedOn: "2026-10-20", results: [{ tag: "101", litres: "1" }] } }),
      params({ farmId: w.farm }) as never,
    );
    expect(post.status).toBe(403);
    expect((await as(owner)((tx) => animalHerdTests(tx, w["101"]))).map((row) => [row.testedOn, row.litres])).toEqual([["2026-10-14", "22.4"]]);
  });

  it("HT5 the AI saves one from an email, once, marked as added by AI", async () => {
    const tool = findAiTool("record_herd_test")!;
    expect(tool.level).toBe("draft");
    const args = { testedOn: "2026-11-11", tester: "LIC", note: "From the email \"Herd test results\", 12 Nov 2026", results: [{ tag: "214", litres: "19.5", sccThousands: 120 }], idempotencyKey: "herd-test-nov" };
    const context = { source: "ai:test", role: "owner" } as never;
    const first = (await as(owner)((tx) => tool.run(tx, args, context))) as { created: boolean; test: { id: string; source: string } };
    const again = (await as(owner)((tx) => tool.run(tx, args, context))) as { created: boolean; test: { id: string } };
    expect(first).toMatchObject({ created: true, test: { source: "ai" } });
    expect(again).toMatchObject({ created: false, test: { id: first.test.id } });
    w.aiTest = first.test.id;
  });

  it("HT6, HT7 removing keeps the test, marked removed; the AI's removal shows what it acts on first", async () => {
    const tool = findAiTool("remove_herd_test")!;
    expect(tool.level).toBe("full");
    const context = { source: "ai:test", role: "owner" } as never;
    const preview = (await as(owner)((tx) => tool.run(tx, { herdTestId: w.aiTest, reason: "Wrong farm" }, context))) as { preview: boolean; confirmHash: string; actsOn: Record<string, unknown> };
    expect(preview).toMatchObject({ preview: true, actsOn: { status: "active", testedDate: "2026-11-11", contactName: "1 cows, LIC" } });
    const done = (await as(owner)((tx) => tool.run(tx, { herdTestId: w.aiTest, reason: "Wrong farm", confirmHash: preview.confirmHash, idempotencyKey: "remove-herd-1" }, context))) as { test: { status: string } };
    expect(done.test.status).toBe("removed");
    expect((await as(owner)((tx) => listHerdTests(tx, { farmId: w.farm }))).map((test) => test.testedOn)).toEqual(["2026-10-14"]);
    expect((await as(owner)((tx) => listHerdTests(tx, { farmId: w.farm, includeRemoved: true }))).map((test) => [test.testedOn, test.status])).toEqual([
      ["2026-11-11", "removed"],
      ["2026-10-14", "active"],
    ]);
    expect(await as(owner)((tx) => animalHerdTests(tx, w["214"]))).toEqual([]);
    // Viewers can't remove; removing twice is refused.
    const refused = await (removeRoute.POST as Handler)(
      apiRequest(`/api/farming/herd-tests/${w.aiTest}/remove`, { method: "POST", cookie: await sessionCookieFor(viewer), body: { organisationId: ORG, reason: "x" } }),
      params({ herdTestId: w.aiTest }) as never,
    );
    expect(refused.status).toBe(403);
    const twice = await (removeRoute.POST as Handler)(
      apiRequest(`/api/farming/herd-tests/${w.aiTest}/remove`, { method: "POST", cookie: await sessionCookieFor(owner), body: { organisationId: ORG, reason: "x" } }),
      params({ herdTestId: w.aiTest }) as never,
    );
    expect(twice.status).toBe(400);
  });

  it("HT8 a herd test can't be deleted from the database", async () => {
    await expect(as(owner)((tx) => tx.query("delete from herd_tests"))).rejects.toThrow();
  });
});
