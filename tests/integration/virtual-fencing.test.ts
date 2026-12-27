import { setOrganisationReachForTests } from "@/lib/network/organisation-reach";
import { setOpenpastureFetchForTests } from "@/lib/virtual-fencing/openpasture";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as fencingRoute from "@/app/api/farming/farms/[farmId]/virtual-fencing/route";
import * as sendRoute from "@/app/api/farming/farms/[farmId]/virtual-fencing/send-paddocks/route";
import { findAiTool } from "@/lib/ai/catalogue";
import type { SessionUser } from "@/lib/auth/sessions";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { setMemberFarmAccess } from "@/lib/farming/access";
import { addPaddock, saveFarm, setBoundary, setFarmingEnabled } from "@/lib/farming/paddocks";
import { getVirtualFencing, sendPaddocksToOpenpasture } from "@/lib/virtual-fencing/service";
import { type FakeOpenpasture, startFakeOpenpasture } from "../helpers/fake-openpasture";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, params, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

type Handler = (request: Request, context: never) => Promise<Response>;
const ORG = "fencing-co";
const square = (lon: number, lat: number, size = 0.002) => ({
  type: "Polygon",
  coordinates: [[[lon, lat], [lon + size, lat], [lon + size, lat - size], [lon, lat - size], [lon, lat]]],
});

/** Virtual fencing (VF1-VF7 in docs/ACCOUNTING-EXAMPLES.md, following common practice, not yet reviewed). openpasture is a fake throughout. */
describeWithDatabase("virtual fencing", () => {
  let server: TestServer;
  let openpasture: FakeOpenpasture;
  let owner: SessionUser;
  let bookkeeper: SessionUser;
  let worker: SessionUser;
  const w = {} as Record<string, string>;
  const savedKey = process.env.TOHYEE_SECRET_KEY;
  const as = (user: SessionUser) => <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: user.id, email: user.email }, work);

  beforeAll(async () => {
    process.env.TOHYEE_SECRET_KEY = "a-test-secret-key-that-is-long-enough-123";
    server = await startTestServer();
    openpasture = await startFakeOpenpasture();
    // The fake runs on this computer, which a server admin has to allow.
    setOrganisationReachForTests({ network: { localNetwork: true, thisComputer: true } });
    owner = await createTestUser("fence-owner@example.com", { displayName: "Aroha" });
    bookkeeper = await createTestUser("fence-books@example.com");
    worker = await createTestUser("fence-staff@example.com");
    await createTestOrganisation(owner, ORG);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'bookkeeper'), ($1, $3, 'farm_worker')", [ORG, bookkeeper.id, worker.id]);
    const run = as(owner);
    await run((tx) => setFarmingEnabled(tx, { enabled: true }));
    w.farm = (await run((tx) => saveFarm(tx, { name: "Home farm" })))[0].id;
    await run((tx) => setMemberFarmAccess(tx, { userId: worker.id, role: "farm_worker", access: "farms", farmIds: [w.farm] }));
    w.p7 = (await run((tx) => addPaddock(tx, { farmId: w.farm, name: "7", geometry: square(169.9, -46.2) }))).id;
    w.p8 = (await run((tx) => addPaddock(tx, { farmId: w.farm, name: "8", geometry: square(169.91, -46.2) }))).id;
    w.bare = (await run((tx) => addPaddock(tx, { farmId: w.farm, name: "Runoff lane", effectiveHa: "2" }))).id;
    w.pieces = (await run((tx) => addPaddock(tx, { farmId: w.farm, name: "Gully", geometry: { type: "MultiPolygon", coordinates: [square(169.92, -46.2).coordinates, square(169.93, -46.2).coordinates] } }))).id;
  });

  afterAll(async () => {
    process.env.TOHYEE_SECRET_KEY = savedKey;
    setOrganisationReachForTests({ network: null, resolve: null });
    await openpasture?.close();
    await server?.teardown();
  });

  const call = async (user: SessionUser, handler: Handler, url: string, method = "GET", body?: Record<string, unknown>) => {
    const response = await handler(
      apiRequest(method === "GET" || method === "DELETE" ? `${url}?organisationId=${ORG}` : url, { method, cookie: await sessionCookieFor(user), body: body ? { organisationId: ORG, ...body } : undefined }),
      params({ farmId: w.farm }) as never,
    );
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : {}) as Record<string, unknown> };
  };
  const path = () => `/api/farming/farms/${w.farm}/virtual-fencing`;

  it("VF1 connects only when openpasture answers with the token, and only admins connect", async () => {
    const before = await call(worker, fencingRoute.GET as Handler, path());
    expect(before.status).toBe(200);
    expect(before.body).toMatchObject({ connection: null, live: null, tested: { openpasture: "0.2.2" } });

    const wrong = await call(owner, fencingRoute.PUT as Handler, path(), "PUT", { address: openpasture.address, token: "not_the_token" });
    expect(wrong.status).toBe(400);
    expect(JSON.stringify(wrong.body)).toContain("Not saved. openpasture didn't accept the token");
    const nobody = await call(owner, fencingRoute.PUT as Handler, path(), "PUT", { address: "http://127.0.0.1:9", token: openpasture.token });
    expect(JSON.stringify(nobody.body)).toContain("couldn't reach openpasture");
    expect((await call(bookkeeper, fencingRoute.PUT as Handler, path(), "PUT", { address: openpasture.address, token: openpasture.token })).status).toBe(403);

    const saved = await call(owner, fencingRoute.PUT as Handler, path(), "PUT", { address: `${openpasture.address}/`, token: openpasture.token });
    expect(saved.status).toBe(200);
    expect(saved.body.connection).toMatchObject({ address: openpasture.address, serverVersion: "0.2.2", remoteFarmName: "Wangaloa test", connectedByEmail: "fence-owner@example.com" });
    // The token is kept encrypted and never sent back.
    expect(JSON.stringify(saved.body)).not.toContain(openpasture.token);
    const stored = await as(owner)((tx) => tx.query<{ token_encrypted: string }>("select token_encrypted from virtual_fence_connections"));
    expect(stored.rows[0].token_encrypted).not.toContain(openpasture.token);
    // Saving again at the same address keeps the token; another address needs it again, and isn't sent the saved one.
    const moved = await call(owner, fencingRoute.PUT as Handler, path(), "PUT", { address: "http://127.0.0.1:9", token: "" });
    expect([moved.status, JSON.stringify(moved.body)]).toEqual([400, expect.stringContaining("Paste the app token again")]);
    const again = await call(owner, fencingRoute.PUT as Handler, path(), "PUT", { address: openpasture.address, token: "" });
    expect(again.status).toBe(200);
  });

  it("VF1 only calls where the server admin lets organisations connect, checking the name each time", async () => {
    const refused = async (address: string, token = openpasture.token) => JSON.stringify((await call(owner, fencingRoute.PUT as Handler, path(), "PUT", { address, token })).body);
    const live = async () => (await call(owner, fencingRoute.GET as Handler, path())).body.live as { ok: boolean; error?: string };
    try {
      // The default: the farm's network, but not this computer.
      setOrganisationReachForTests({ network: { localNetwork: true, thisComputer: false }, resolve: async (host) => (host === "openpasture.farm" ? ["127.0.0.1"] : []) });
      expect(await refused(openpasture.address)).toContain("this Tohyee server itself");
      expect(await refused("http://openpasture.farm:7878")).toContain("this Tohyee server itself");
      expect(await live()).toMatchObject({ ok: false, error: expect.stringContaining("this Tohyee server itself") });
      setOrganisationReachForTests({ network: { localNetwork: false, thisComputer: false } });
      expect(await refused("http://192.168.77.20:7878")).toContain("local network");
      // On the farm's network it's called, at the address that was checked.
      const calls: Array<readonly string[]> = [];
      setOrganisationReachForTests({ network: { localNetwork: true, thisComputer: false }, resolve: async () => ["192.168.77.20"] });
      setOpenpastureFetchForTests(async (_url, _init, addresses) => {
        calls.push(addresses);
        return new Response("x".repeat(5 * 1024 * 1024));
      });
      expect(await refused("http://openpasture.farm:7878")).toContain("more than Tohyee reads at once");
      expect(calls[0]).toEqual(["192.168.77.20"]);
    } finally {
      setOpenpastureFetchForTests(null);
      setOrganisationReachForTests({ network: { localNetwork: true, thisComputer: true }, resolve: null });
    }
    expect(await live()).toMatchObject({ ok: true });
  });

  it("VF2 and VF3 read herds, collars and alerts from openpasture each time, keeping none of it", async () => {
    const now = new Date();
    const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();
    openpasture.herds.push({ id: "herd_1", name: "Milkers", species: "cattle", count: 120, paddock_id: null });
    openpasture.collars.push(
      { id: "col_1", name: "101", herd_id: "herd_1", last_seen: minutesAgo(1), battery: 0.8, state: "inside", last_fix: { point: [169.9, -46.2] } },
      { id: "col_2", name: "102", herd_id: "herd_1", last_seen: minutesAgo(2), battery: 0.15, state: "outside" },
      { id: "col_3", name: "103", herd_id: "herd_1", last_seen: minutesAgo(45), battery: 0.6, state: "warning" },
      { id: "col_4", name: "104", herd_id: "herd_1", last_seen: minutesAgo(600), battery: 0.05, state: "unknown", parked_at: minutesAgo(600), parked_reason: "charging" },
    );
    openpasture.alerts.push(
      { id: "alr_1", kind: "low_battery", severity: "warning", status: "open", title: "102 battery 15%", opened_at: minutesAgo(5) },
      { id: "alr_2", kind: "outside", severity: "critical", status: "open", herd_id: "herd_1", title: "102 outside", opened_at: minutesAgo(3) },
    );
    const status = await call(worker, fencingRoute.GET as Handler, path());
    expect(status.status).toBe(200);
    const live = status.body.live as { ok: true; version: { state: string }; herds: unknown[]; collars: Array<{ name: string; quiet: boolean; lowBattery: boolean; herdName: string }>; alerts: Array<{ id: string }> };
    expect(live.ok).toBe(true);
    expect(live.version.state).toBe("tested");
    expect(live.herds).toEqual([{ id: "herd_1", name: "Milkers", species: "cattle", count: 120, paddockName: null, collars: 3, outside: 1, warning: 1, lowBattery: 1, quiet: 1 }]);
    expect(live.collars.map((collar) => [collar.name, collar.herdName, collar.quiet, collar.lowBattery])).toEqual([
      ["101", "Milkers", false, false],
      ["102", "Milkers", false, true],
      ["103", "Milkers", true, false],
      ["104", "Milkers", false, false],
    ]);
    expect(live.alerts.map((alert) => alert.id)).toEqual(["alr_2", "alr_1"]);
    // Nothing read from openpasture is kept: only the connection and what was sent.
    const tables = await as(owner)((tx) => tx.query<{ table_name: string }>("select table_name from information_schema.tables where table_name like 'virtual_fence%' order by 1"));
    expect(tables.rows.map((row) => row.table_name)).toEqual(["virtual_fence_connections", "virtual_fence_paddock_links"]);

    // The AI reads the same, look only.
    const tool = findAiTool("get_virtual_fencing")!;
    expect(tool.level).toBe("read");
    const read = (await as(owner)((tx) => tool.run(tx, { farmId: w.farm }, {} as never))) as { live: { herds: unknown[] } };
    expect(read.live.herds).toHaveLength(1);

    // openpasture down: the page says why and still lists the paddocks.
    openpasture.failWith = 500;
    const down = await as(owner)((tx) => getVirtualFencing(tx, w.farm));
    openpasture.failWith = null;
    expect(down.live).toEqual({ ok: false, error: `openpasture had a problem ("Something went wrong on the server (ref abc123)."). Try again, or look at openpasture's log.` });
    expect(down.paddocks.map((paddock) => [paddock.name, paddock.state])).toEqual([
      ["7", "not_sent"],
      ["8", "not_sent"],
      ["Gully", "pieces"],
      ["Runoff lane", "no_shape"],
    ]);
  });

  it("VF4 and VF5 send paddock shapes on a button press, bookkeepers and up, skipping what openpasture can't take", async () => {
    const body = { paddockIds: [w.p7, w.p8, w.bare, w.pieces] };
    expect((await call(worker, sendRoute.POST as Handler, `${path()}/send-paddocks`, "POST", body)).status).toBe(403);
    const sent = await call(bookkeeper, sendRoute.POST as Handler, `${path()}/send-paddocks`, "POST", body);
    expect(sent.status).toBe(200);
    expect((sent.body.results as Array<{ name: string; outcome: string; reason: string | null }>).map((result) => [result.name, result.outcome, result.reason])).toEqual([
      ["7", "added", null],
      ["8", "added", null],
      ["Gully", "skipped", "It's in more than one piece; openpasture takes one outline a paddock. Split it in Tohyee first."],
      ["Runoff lane", "skipped", "It has no shape on the map yet."],
    ]);
    expect([...openpasture.paddocks.values()].map((paddock) => [paddock.name, paddock.geometry])).toEqual([
      ["7", square(169.9, -46.2)],
      ["8", square(169.91, -46.2)],
    ]);
    const status = sent.body.status as { paddocks: Array<{ name: string; state: string; sentByEmail: string | null }> };
    expect(status.paddocks.find((paddock) => paddock.name === "7")).toMatchObject({ state: "sent", sentByEmail: "fence-books@example.com" });
    // Sending again changes nothing in openpasture.
    const before = openpasture.requests.length;
    const again = await as(bookkeeper)((tx) => sendPaddocksToOpenpasture(tx, w.farm, { paddockIds: [w.p7] }));
    expect(again.results[0].outcome).toBe("already_there");
    expect(openpasture.requests.slice(before).filter((request) => request.method !== "GET")).toEqual([]);
    // Tohyee only ever read, or added and changed paddocks: never moves, boundaries or collars.
    expect(new Set(openpasture.requests.filter((request) => request.method !== "GET").map((request) => `${request.method} ${request.path.replace(/pad_\d+/, ":id")}`))).toEqual(new Set(["POST /api/paddocks"]));
  });

  it("VF6 updates changed paddocks, adds again ones gone from openpasture, and marks nothing sent that didn't go", async () => {
    const run = as(owner);
    await run((tx) => setBoundary(tx, w.p7, { geometry: square(169.9, -46.2, 0.003) }));
    const remote8 = [...openpasture.paddocks.values()].find((paddock) => paddock.name === "8")!.id;
    openpasture.paddocks.delete(remote8);
    const status = await run((tx) => getVirtualFencing(tx, w.farm));
    expect(status.paddocks.filter((paddock) => paddock.name === "7" || paddock.name === "8").map((paddock) => [paddock.name, paddock.state])).toEqual([
      ["7", "changed"],
      ["8", "missing"],
    ]);

    // openpasture stops taking the token: the first says why, the rest aren't tried.
    const token = openpasture.token;
    openpasture.token = "rotated";
    const refused = await run((tx) => sendPaddocksToOpenpasture(tx, w.farm, { paddockIds: [w.p7, w.p8] }));
    expect(refused.results.map((result) => result.outcome)).toEqual(["failed", "failed"]);
    expect(refused.results[1].reason).toContain("didn't accept the token");
    expect(refused.status.paddocks.find((paddock) => paddock.name === "7")!.state).toBe("changed");
    openpasture.token = token;

    const fixed = await run((tx) => sendPaddocksToOpenpasture(tx, w.farm, { paddockIds: [w.p7, w.p8] }));
    expect(fixed.results.map((result) => [result.name, result.outcome])).toEqual([
      ["7", "updated"],
      ["8", "added_again"],
    ]);
    expect([...openpasture.paddocks.values()].find((paddock) => paddock.name === "7")!.geometry).toEqual(square(169.9, -46.2, 0.003));
    expect(fixed.status.paddocks.filter((paddock) => paddock.state === "sent").map((paddock) => paddock.name)).toEqual(["7", "8"]);
  });

  it("VF7 disconnecting forgets the token and what was sent, and leaves openpasture as it is", async () => {
    expect((await call(bookkeeper, fencingRoute.DELETE as Handler, path(), "DELETE")).status).toBe(403);
    const gone = await call(owner, fencingRoute.DELETE as Handler, path(), "DELETE");
    expect(gone.status).toBe(200);
    expect(gone.body).toMatchObject({ connection: null, live: null });
    const left = await as(owner)((tx) => tx.query("select 1 from virtual_fence_paddock_links union all select 1 from virtual_fence_connections"));
    expect(left.rowCount).toBe(0);
    expect(openpasture.paddocks.size).toBe(2);
    const events = await as(owner)((tx) => tx.query<{ event_type: string }>("select event_type from audit_events where event_type like 'virtual_fencing.%' order by id"));
    expect(events.rows.map((row) => row.event_type)).toEqual([
      "virtual_fencing.connected",
      "virtual_fencing.connection_changed",
      "virtual_fencing.paddocks_sent",
      "virtual_fencing.paddocks_sent",
      "virtual_fencing.disconnected",
    ]);
  });
});
