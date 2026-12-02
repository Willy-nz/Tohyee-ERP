import { afterAll, beforeAll, expect, it } from "vitest";
import { findAiTool } from "@/lib/ai/catalogue";
import type { SessionUser } from "@/lib/auth/sessions";
import type { OrgTx } from "@/lib/db/org-transaction";
import { listMapAssets } from "@/lib/farming/map-assets";
import { getPaddock, listFarms, listPaddocks, saveFarm, setFarmingEnabled } from "@/lib/farming/paddocks";
import { createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "ai-farm-map";
const SHAPE = { type: "Polygon", coordinates: [[[169.8, -46.18], [169.801, -46.18], [169.801, -46.181], [169.8, -46.181], [169.8, -46.18]]] };

/** The AI setting up a farm's map (AIM1-AIM7 and FRN1 in docs/ACCOUNTING-EXAMPLES.md, following common practice, not yet reviewed). */
describeWithDatabase("AI farm map tools", () => {
  let server: TestServer;
  let owner: SessionUser;
  const w = {} as Record<string, string>;
  const context = { source: "ai:test", role: "owner" } as never;
  const run = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: owner.id, email: owner.email }, work);
  const call = <T>(name: string, args: Record<string, unknown>) => run((tx) => findAiTool(name)!.run(tx, args, context)) as Promise<T>;
  const farm = async () => (await run((tx) => listFarms(tx))).find((row) => row.id === w.farm)!;

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("ai-map-owner@example.com");
    await createTestOrganisation(owner, ORG);
    await run((tx) => setFarmingEnabled(tx, { enabled: true }));
    w.farm = (await run((tx) => saveFarm(tx, { name: "Home farm" })))[0].id;
  });

  afterAll(async () => {
    await server?.teardown();
  });

  it("AIM1 adds several paddocks at once, at Make and post", async () => {
    expect(findAiTool("add_paddocks")!.level).toBe("post");
    const added = await call<{ paddocks: Array<{ id: string; name: string; effectiveHa: string | null }> }>("add_paddocks", {
      paddocks: [{ name: "8", effectiveHa: "6.20" }, { name: "13", effectiveHa: "7.85" }, { name: "19" }],
    });
    expect(added.paddocks.map((paddock) => [paddock.name, paddock.effectiveHa])).toEqual([["8", "6.20"], ["13", "7.85"], ["19", null]]);
    for (const paddock of added.paddocks) w[paddock.name] = paddock.id;
    expect(await farm()).toMatchObject({ activePaddocks: 3, effectiveHa: "14.05" });
  });

  it("AIM2 a name the farm already has refuses the lot", async () => {
    await expect(call("add_paddocks", { farmId: w.farm, paddocks: [{ name: "20" }, { name: "13" }] })).rejects.toThrow("already has a paddock called 13");
    expect((await run((tx) => listPaddocks(tx, { farmId: w.farm }))).map((paddock) => paddock.name)).toEqual(["8", "13", "19"]);
    await expect(call("add_paddocks", { paddocks: [] })).rejects.toThrow("at least one paddock");
  });

  it("AIM3 a paddock with its shape is measured, and says where the shape came from", async () => {
    const added = await call<{ paddocks: Array<{ id: string; mappedHa: string; boundarySource: string }> }>("add_paddocks", { paddocks: [{ name: "Lee", geometry: SHAPE }], source: "From the farm map file" });
    expect(added.paddocks[0]).toMatchObject({ mappedHa: "0.86", boundarySource: "From the farm map file" });
    const plain = await call<{ paddocks: Array<{ boundarySource: string }> }>("add_paddocks", { paddocks: [{ name: "Lee 2", geometry: SHAPE }] });
    expect(plain.paddocks[0].boundarySource).toBe("Given by the AI");
    const open = { type: "Polygon", coordinates: [SHAPE.coordinates[0].slice(0, 4)] };
    await expect(call("add_paddocks", { paddocks: [{ name: "Open", geometry: open }] })).rejects.toThrow("isn't closed");
  });

  it("AIM4 renames a paddock and changes its area", async () => {
    const changed = await call<{ paddock: { name: string; effectiveHa: string } }>("update_paddock", { paddockId: w["19"], name: "19 Top", effectiveHa: "5.40" });
    expect(changed.paddock).toMatchObject({ name: "19 Top", effectiveHa: "5.40" });
    expect((await farm()).effectiveHa).toBe("19.45");
    await expect(call("update_paddock", { paddockId: w["19"] })).rejects.toThrow("Give a name or an effective area");
  });

  it("AIM5 a boundary given later keeps the earlier one", async () => {
    const first = await call<{ paddock: { mappedHa: string; effectiveHa: string }; boundaryVersions: number }>("set_paddock_boundary", { paddockId: w["8"], geometry: SHAPE });
    expect(first).toMatchObject({ paddock: { mappedHa: "0.86", effectiveHa: "6.20" }, boundaryVersions: 1 });
    const second = await call<{ boundaryVersions: number }>("set_paddock_boundary", { paddockId: w["8"], geometry: SHAPE, source: "Walked with GPS" });
    expect(second.boundaryVersions).toBe(2);
    expect((await run((tx) => getPaddock(tx, w["8"]))).boundaries.map((version) => version.source)).toEqual(["Walked with GPS", "Given by the AI"]);
  });

  it("AIM7, FRN1 renames the farm, keeping its notes, paddocks and whether it's in use", async () => {
    await run((tx) => saveFarm(tx, { id: w.farm, name: "Home farm", notes: "Milking platform" }));
    const other = (await run((tx) => saveFarm(tx, { name: "Runoff" }))).find((row) => row.name === "Runoff")!.id;
    const renamed = await call<{ farm: { name: string; notes: string; activePaddocks: number } }>("update_farm", { farmId: w.farm, name: "Home block" });
    expect(renamed.farm).toMatchObject({ name: "Home block", notes: "Milking platform", activePaddocks: 5 });
    await expect(call("update_farm", { farmId: w.farm, name: "runoff" })).rejects.toThrow("already a farm called runoff");
    await expect(call("update_farm", { farmId: w.farm })).rejects.toThrow("Give a name or notes");
    // FRN1: an archived farm renamed stays archived.
    await run((tx) => saveFarm(tx, { id: other, name: "Runoff", isActive: false }));
    const farms = await run((tx) => saveFarm(tx, { id: other, name: "Runoff block" }));
    expect(farms.find((row) => row.id === other)).toMatchObject({ name: "Runoff block", isActive: false });
  });

  it("AIM6 adds a trough to the map, at Make drafts", async () => {
    expect(findAiTool("add_farm_map_asset")!.level).toBe("draft");
    const added = await call<{ asset: { kind: string; name: string; point: number[] } }>("add_farm_map_asset", { kind: "trough", name: "Trough in 8", point: [169.8005, -46.1805] });
    expect(added.asset).toMatchObject({ kind: "trough", name: "Trough in 8", point: [169.8005, -46.1805] });
    await expect(call("add_farm_map_asset", { kind: "trough", name: "No place" })).rejects.toThrow("Tap the map where it is");
    expect(await run((tx) => listMapAssets(tx, w.farm))).toHaveLength(1);
  });
});
