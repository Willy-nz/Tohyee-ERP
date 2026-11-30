import { describe, expect, it } from "vitest";
import { openpastureVersionCheck, TESTED_OPENPASTURE } from "@/lib/virtual-fencing/compat";
import { openpastureClient } from "@/lib/virtual-fencing/openpasture";

/*
 * Tohyee against a real openpasture server (VF8). Skipped unless
 * OPENPASTURE_URL and OPENPASTURE_TOKEN are set: the weekly "Virtual
 * fencing: keep up" workflow starts the newest openpasture release with a
 * farm, a herd and its collar simulator, and runs this. It checks that
 * every route and field Tohyee uses is still there and means the same.
 */
const address = process.env.OPENPASTURE_URL?.trim();
const token = process.env.OPENPASTURE_TOKEN?.trim();
const live = address && token ? describe : describe.skip;

live("openpasture contract", () => {
  const client = openpastureClient(address!, token!);
  const raw = async (path: string) => {
    const response = await fetch(`${address}${path}`, { headers: { authorization: `Bearer ${token}` } });
    expect(response.status, path).toBe(200);
    return response.json() as Promise<unknown>;
  };

  it("says its version", async () => {
    const server = await client.server();
    expect(server.version).toMatch(/^\d+\.\d+\.\d+/);
    console.log(`openpasture ${server.version}; Tohyee was checked with ${TESTED_OPENPASTURE}: ${openpastureVersionCheck(server.version).state}`);
  });

  it("refuses a wrong token, or at least doesn't break on one", async () => {
    // openpasture 0.2.2 trusted every request from its own machine; later versions refuse a wrong token everywhere.
    const response = await fetch(`${address}/api/collars`, { headers: { authorization: "Bearer wrong-token" } });
    expect([200, 401, 403]).toContain(response.status);
  });

  it("gives its farm, herds and paddocks in the shape Tohyee reads", async () => {
    const body = (await raw("/api/state")) as { farm: Record<string, unknown> | null; herds: Array<Record<string, unknown>>; paddocks: unknown[] };
    expect(body.farm).toMatchObject({ id: expect.any(String), name: expect.any(String) });
    expect(body.herds.length).toBeGreaterThan(0);
    for (const herd of body.herds) expect(herd).toMatchObject({ id: expect.any(String), name: expect.any(String), count: expect.any(Number) });
    expect(Array.isArray(body.paddocks)).toBe(true);
    const state = await client.state();
    expect(state.herds.length).toBe(body.herds.length);
  });

  it("gives collars from the simulator in the shape Tohyee reads", async () => {
    const body = (await raw("/api/collars")) as Array<Record<string, unknown>>;
    expect(body.length).toBeGreaterThan(0);
    for (const collar of body) {
      expect(collar).toMatchObject({ id: expect.any(String), name: expect.any(String), herd_id: expect.any(String), state: expect.stringMatching(/^(inside|warning|outside|unknown)$/) });
      if (collar.battery !== undefined) expect(collar.battery).toBeGreaterThanOrEqual(0);
      if (collar.last_seen !== undefined) expect(Number.isNaN(Date.parse(String(collar.last_seen)))).toBe(false);
    }
    const collars = await client.collars();
    expect(collars.length).toBe(body.length);
    expect(collars.some((collar) => collar.lastSeen !== null)).toBe(true);
  });

  it("lists open alerts", async () => {
    const body = await raw("/api/alerts?status=open&limit=200");
    expect(Array.isArray(body)).toBe(true);
    await client.alerts();
  });

  it("takes a paddock, updates it, and says when one is gone", async () => {
    const name = `Tohyee check ${Date.now()}`;
    const shape = { type: "Polygon" as const, coordinates: [[[169.9, -46.21], [169.902, -46.21], [169.902, -46.212], [169.9, -46.212], [169.9, -46.21]]] as [number, number][][] };
    const made = await client.createPaddock({ name, geometry: shape });
    expect(made.name).toBe(name);
    expect(made.areaHa).toBeGreaterThan(0);
    const bigger = { type: "Polygon" as const, coordinates: [[[169.9, -46.21], [169.903, -46.21], [169.903, -46.212], [169.9, -46.212], [169.9, -46.21]]] as [number, number][][] };
    const updated = await client.updatePaddock(made.id, { name: `${name} B`, geometry: bigger });
    expect(updated).toMatchObject({ id: made.id, name: `${name} B` });
    expect(updated!.areaHa!).toBeGreaterThan(made.areaHa!);
    expect(await client.updatePaddock("pad_01AAAAAAAAAAAAAAAAAAAAAAAA", { name, geometry: shape })).toBeNull();
    const state = await client.state();
    expect(state.paddocks.some((paddock) => paddock.id === made.id)).toBe(true);
  });
});
