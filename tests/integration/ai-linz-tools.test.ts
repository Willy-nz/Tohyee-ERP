import { afterAll, beforeAll, expect, it } from "vitest";
import * as settingsRoute from "@/app/api/farming/settings/route";
import { findAiTool } from "@/lib/ai/catalogue";
import { ToolFileAnswer } from "@/lib/ai/tools";
import type { SessionUser } from "@/lib/auth/sessions";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { OUTLINE_COLOUR, PADDOCK_COLOUR, toPixel, photoFrame } from "@/lib/farming/aerial-photo";
import { setLinzFetchForTests } from "@/lib/farming/linz-data";
import { getPaddock, saveFarm, setFarmingEnabled, setImageryKey } from "@/lib/farming/paddocks";
import { decodePng, encodePng } from "@/lib/farming/vegetation/png";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, params, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "ai-linz";
const DATA_KEY = "0123456789abcdef0123456789abcdef";
const PHOTO_KEY = "c01testkeyNOTREAL0000000000";
const SQUARE = [[169.8, -46.18], [169.801, -46.18], [169.801, -46.181], [169.8, -46.181], [169.8, -46.18]];
type Json = Record<string, unknown>;

/** LINZ for a person's AI (LZ1-LZ9 in docs/ACCOUNTING-EXAMPLES.md, not yet reviewed). LINZ is a pretend one with made-up keys and land. */
describeWithDatabase("AI LINZ tools", () => {
  let server: TestServer;
  let owner: SessionUser;
  let bookkeeper: SessionUser;
  const w = {} as Record<string, string>;
  const asked: string[] = [];
  const context = { source: "ai:test", role: "owner" } as never;
  const run = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: owner.id, email: owner.email }, work);
  const call = <T>(name: string, args: Json) => run((tx) => findAiTool(name)!.run(tx, args, context)) as Promise<T>;
  const settings = async (user: SessionUser, method: "GET" | "PATCH", body?: Json) => {
    const cookie = await sessionCookieFor(user);
    const response = method === "GET" ? await settingsRoute.GET(apiRequest(`/api/farming/settings?organisationId=${ORG}`, { cookie }), params({}) as never) : await settingsRoute.PATCH(apiRequest("/api/farming/settings", { method: "PATCH", cookie, body: { organisationId: ORG, ...body } }), params({}) as never);
    return { status: response.status, text: await response.text() };
  };

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("linz-owner@example.com");
    bookkeeper = await createTestUser("linz-books@example.com");
    await createTestOrganisation(owner, ORG);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'bookkeeper')", [ORG, bookkeeper.id]);
    await run((tx) => setFarmingEnabled(tx, { enabled: true }));
    w.farm = (await run((tx) => saveFarm(tx, { name: "Home farm" })))[0].id;
    const tile = new Uint8Array(256 * 256 * 4);
    for (let i = 0; i < 256 * 256; i += 1) tile.set([40, 120, 60, 255], i * 4);
    const png = new Uint8Array(encodePng(256, 256, tile));
    setLinzFetchForTests(async (url) => {
      asked.push(url);
      if (url.startsWith("https://basemaps.linz.govt.nz/")) return new Response(png, { status: 200 });
      const layer = new URL(url).searchParams.get("typeNames");
      if (layer === "layer-105689") return new Response(JSON.stringify({ features: [{ properties: { address_id: 1, full_address: "405 Example Burn Road, Sampleton", suburb_locality: "Sampleton" }, geometry: { type: "Point", coordinates: [169.8005, -46.1805] } }] }), { status: 200 });
      return new Response(JSON.stringify({ features: [{ properties: { id: 4455667, appellation: "Lot 2 DP 12345", parcel_intent: "Fee Simple Title", land_district: "Otago", titles: "OT19C/115" }, geometry: { type: "Polygon", coordinates: [SQUARE] } }] }), { status: 200 });
    });
  });

  afterAll(async () => {
    setLinzFetchForTests(null);
    await server?.teardown();
  });

  it("LZ1 an admin saves the Data Service key; no screen is ever sent it", async () => {
    await expect(call("linz_find_address", { address: "405 Example Burn Road" })).rejects.toThrow("There's no LINZ Data Service key saved");
    expect(asked).toEqual([]);
    expect((await settings(bookkeeper, "PATCH", { linzDataKey: DATA_KEY })).status).toBe(403);
    expect((await settings(owner, "PATCH", { linzDataKey: "not a key!" })).status).toBe(400);
    const saved = await settings(owner, "PATCH", { linzDataKey: DATA_KEY });
    expect(saved.status).toBe(200);
    expect(saved.text).not.toContain(DATA_KEY);
    expect((JSON.parse(saved.text) as { settings: Json }).settings.linzDataKey).toMatchObject({ saved: true, endsWith: "cdef", savedOn: expect.any(String) });
    const seen = await settings(bookkeeper, "GET");
    expect(seen.text).not.toContain(DATA_KEY);
    expect((JSON.parse(seen.text) as { settings: Json }).settings).toMatchObject({ enabled: true, linzDataKey: { saved: true } });
  });

  it("LZ2, LZ3 the AI finds an address and the parcels there, with LINZ's attribution", async () => {
    for (const name of ["linz_find_address", "linz_find_parcels", "get_aerial_photo"]) expect(findAiTool(name)!.level).toBe("read");
    const found = await call<{ addresses: Array<{ address: string; at: number[] }>; attribution: string }>("linz_find_address", { address: "405 Example Burn Road" });
    expect(found.addresses).toMatchObject([{ address: "405 Example Burn Road, Sampleton", at: [169.8005, -46.1805] }]);
    expect(found.attribution).toContain("CC BY 4.0");
    expect(asked.at(-1)).toContain(`;key=${DATA_KEY}/wfs`);
    const parcels = await call<{ parcels: Array<{ appellation: string; titles: string; hectares: string; geometry: unknown }>; attribution: string }>("linz_find_parcels", { at: found.addresses[0].at, withinMetres: 300 });
    expect(parcels.parcels).toMatchObject([{ appellation: "Lot 2 DP 12345", titles: "OT19C/115", hectares: "0.86" }]);
    expect(parcels.attribution).toContain("Not for defining legal boundaries");
    expect(JSON.stringify(found) + JSON.stringify(parcels)).not.toContain(DATA_KEY);
    await expect(call("linz_find_parcels", {})).rejects.toThrow("Give a place (at) or a title number");
    w.parcel = JSON.stringify(parcels.parcels[0].geometry);
  });

  it("LZ9 a LINZ parcel saved as a paddock says where its shape came from", async () => {
    const added = await call<{ paddocks: Array<{ id: string; mappedHa: string; boundarySource: string }> }>("add_paddocks", { farmId: w.farm, paddocks: [{ name: "Lot 2", geometry: JSON.parse(w.parcel) }], source: "LINZ parcel Lot 2 DP 12345" });
    expect(added.paddocks[0]).toMatchObject({ mappedHa: "0.86", boundarySource: "LINZ parcel Lot 2 DP 12345" });
    w.paddock = added.paddocks[0].id;
    expect((await run((tx) => getPaddock(tx, w.paddock))).geometry).toEqual({ type: "Polygon", coordinates: [SQUARE] });
  });

  it("LZ6, LZ7 the AI looks at a photo of the farm, with its paddocks in yellow and a traced outline in red", async () => {
    await expect(call("get_aerial_photo", { farmId: w.farm })).rejects.toThrow("Aerial photos aren't set up");
    await run((tx) => setImageryKey(tx, { imageryKey: PHOTO_KEY }));
    const before = asked.length;
    const outline = { type: "Polygon", coordinates: [[[169.8012, -46.1802], [169.8018, -46.1802], [169.8018, -46.1808], [169.8012, -46.1808], [169.8012, -46.1802]]] };
    const answer = await call<ToolFileAnswer>("get_aerial_photo", { farmId: w.farm, zoom: 17, across: 2, outline });
    expect(answer).toBeInstanceOf(ToolFileAnswer);
    expect(asked.slice(before)).toHaveLength(4);
    expect(asked.at(-1)).toContain(`.png?api=${PHOTO_KEY}`);
    const told = answer.answer as { photo: Json & { corners: Record<string, number[]> }; drawn: Json; attribution: string };
    expect(told.photo).toMatchObject({ zoom: 17, widthPx: 512, heightPx: 512 });
    expect(told.photo.corners.topLeft).toEqual([told.photo.west, told.photo.north]);
    expect(told.drawn).toEqual({ paddocksInYellow: ["Lot 2"], outlineInRed: true });
    expect(told.attribution).toContain("LINZ");
    expect(JSON.stringify(told)).not.toContain(PHOTO_KEY);
    expect(answer.file.contentType).toBe("image/png");
    const picture = decodePng(answer.file.content);
    const at = (x: number, y: number) => Array.from(picture.data.slice((y * 512 + x) * 4, (y * 512 + x) * 4 + 3));
    // The photo is centred on the outline being checked; the paddock beside it is in the picture too.
    const frame = photoFrame([169.8015, -46.1805], 17, 2);
    expect([frame.west, frame.north]).toEqual(told.photo.corners.topLeft);
    const [px, py] = toPixel(frame, [169.8, -46.181]).map(Math.round);
    expect(px).toBeGreaterThan(0);
    expect(py).toBeLessThan(511);
    expect(at(px, py)).toEqual(PADDOCK_COLOUR);
    const [ox, oy] = toPixel(frame, [169.8012, -46.1802]).map(Math.round);
    expect(at(ox, oy)).toEqual(OUTLINE_COLOUR);
    // A paddock centres its own photo.
    const own = await call<ToolFileAnswer>("get_aerial_photo", { paddockId: w.paddock, across: 2 });
    expect((own.answer as { photo: Json }).photo).toMatchObject({ zoom: 16, widthPx: 512 });
    await expect(call("get_aerial_photo", {})).rejects.toThrow("Give centre");
  });

  it("LZ1 removing the key stops the lookups", async () => {
    const removed = await settings(owner, "PATCH", { linzDataKey: null });
    expect((JSON.parse(removed.text) as { settings: Json }).settings.linzDataKey).toEqual({ saved: false, savedOn: null, endsWith: null });
    await expect(call("linz_find_parcels", { title: "OT19C/115" })).rejects.toThrow("There's no LINZ Data Service key saved");
  });
});
