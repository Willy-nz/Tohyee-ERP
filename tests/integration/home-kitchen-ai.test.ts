import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as tokensRoute from "@/app/api/ai/tokens/route";
import * as mcpRoute from "@/app/api/mcp/route";
import * as linkRoute from "@/app/api/work-photos/link/route";
import type { SessionUser } from "@/lib/auth/sessions";
import { coreQuery } from "@/lib/db/transactions";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "kitchen-ai";
type Json = Record<string, unknown>;
/** Set both to run this against a real BooBooHome with an empty fridge instead of the stand-in. */
const REAL = process.env.BOOBOOHOME_ADDRESS && process.env.BOOBOOHOME_KEY ? { address: process.env.BOOBOOHOME_ADDRESS, key: process.env.BOOBOOHOME_KEY } : null;
const PHOTO = "ab".repeat(12);
const KEY = REAL?.key ?? `booboo_work_${"f".repeat(43)}`;

/** The fridge at home through Tohyee's AI connection (HKT1-HKT3; not yet reviewed). */
describeWithDatabase("the home fridge and the AI", () => {
  let server: TestServer;
  let home: Server | null = null;
  let owner: SessionUser;
  let on = true;
  let old = false;
  let stock: Array<{ id: number; name: string }> = [];
  const asked: Json[] = [];
  const tokens: Record<string, string> = {};
  let rpcId = 0;

  async function tool(token: string, name: string, args: Json = {}): Promise<Json> {
    rpcId += 1;
    const response = await mcpRoute.POST(
      new Request("http://tohyee.test/api/mcp", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tokens[token]}` }, body: JSON.stringify({ jsonrpc: "2.0", id: rpcId, method: "tools/call", params: { name, arguments: args } }) }),
      undefined as unknown,
    );
    const answer = (await response.json()) as { error?: { message: string }; result: { isError?: boolean; content: Array<{ text: string }> } };
    if (answer.error) throw new Error(answer.error.message);
    if (answer.result.isError) throw new Error(answer.result.content[0].text);
    return JSON.parse(answer.result.content[0].text) as Json;
  }
  const names = (answer: Json) => (answer.stock as Array<{ name: string }>).map((item) => item.name).sort();

  beforeAll(async () => {
    process.env.TOHYEE_SECRET_KEY ??= "home-kitchen-test-secret-key-at-least-32-characters";
    server = await startTestServer();
    owner = await createTestUser("kitchen-owner@example.com", { serverAdmin: true });
    await createTestOrganisation(owner, ORG);
    for (const [role, level] of [["owner", "draft"], ["bookkeeper", "draft"], ["admin", "read"]] as const) {
      const user = role === "owner" ? owner : await createTestUser(`kitchen-${role}@example.com`);
      if (user !== owner) await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, $3)", [ORG, user.id, role]);
      const made = await tokensRoute.POST(apiRequest("/api/ai/tokens", { method: "POST", cookie: await sessionCookieFor(user), body: { organisationId: ORG, name: role, accessLevel: level } }), undefined as unknown);
      tokens[role] = ((await made.json()) as { token: string }).token;
    }
    if (REAL) return;
    home = createServer((request, response) => {
      const chunks: Buffer[] = [];
      request.on("data", (chunk: Buffer) => chunks.push(chunk));
      request.on("end", () => {
        const send = (status: number, body: Json) => response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
        if (request.headers.authorization !== `Bearer ${KEY}`) return void send(401, {});
        if (request.url === "/api/work/v1/list") return void send(200, { items: [], more: null, problem: null });
        if (!request.url?.startsWith("/api/kitchen/v1") || old) return void send(404, { error: "BooBooHome doesn't have that." });
        if (request.url === `/api/kitchen/v1/photo/${PHOTO}` && on) return void response.writeHead(200, { "content-type": "image/jpeg" }).end(Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
        if (!on) return void send(403, { error: "The fridge isn't shared. In BooBooHome, open More, then Your AI and the fridge.", code: "kitchen_off" });
        if (request.method === "GET") return void send(200, { today: "2026-12-31", stock, groceries: [], dinners: [], meals: [] });
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as { add: Array<{ name: string }>; gone: Array<{ id: number }>; requestKey: string };
        asked.push(body);
        if (body.gone.some((item) => !stock.some((there) => there.id === item.id))) return void send(404, { error: "That has already gone." });
        const again = asked.filter((earlier) => earlier.requestKey === body.requestKey).length > 1;
        if (!again) stock = [...stock.filter((item) => !body.gone.some((gone) => gone.id === item.id)), ...body.add.map((item, index) => ({ id: stock.length + index + 1, name: item.name }))];
        send(200, { stock, ...(again ? { again } : {}) });
      });
    });
    await new Promise<void>((done) => home!.listen(0, "127.0.0.1", done));
  });
  afterAll(async () => {
    home?.closeAllConnections();
    home?.close();
    await server?.teardown();
  });

  it("says so when BooBooHome isn't linked, and to people it isn't for", async () => {
    expect(await tool("owner", "get_home_kitchen")).toMatchObject({ linked: false, note: expect.stringMatching(/isn't linked/) });
    await expect(tool("owner", "update_home_kitchen", { groceries: ["milk"] })).rejects.toThrow(/isn't linked/);
    const address = REAL?.address ?? `http://localhost:${(home!.address() as AddressInfo).port}`;
    const linked = await linkRoute.POST(apiRequest("/api/work-photos/link", { method: "POST", cookie: await sessionCookieFor(owner), body: { organisationId: ORG, address, key: KEY } }), undefined as unknown);
    expect(linked.status).toBe(201);
    expect(await tool("bookkeeper", "get_home_kitchen")).toMatchObject({ linked: false, note: expect.stringMatching(/owners and admins/) });
    await expect(tool("bookkeeper", "update_home_kitchen", { groceries: ["milk"] })).rejects.toThrow(/owners and admins/);
    await expect(tool("admin", "update_home_kitchen", { groceries: ["milk"] })).rejects.toThrow();
  });

  it("HKT1, HKT2 sees the fridge and changes it, all or nothing, once", async () => {
    expect(await tool("admin", "get_home_kitchen")).toMatchObject({ linked: true, stock: [], fromOutside: expect.anything() });
    const args = { add: [{ name: "Chicken thighs", amount: "1 kg" }, { name: "Milk", packDate: null }], idempotencyKey: "kitchen-test-0001" };
    const done = await tool("owner", "update_home_kitchen", args);
    expect(names(done)).toEqual(["Chicken thighs", "Milk"]);
    expect(await tool("owner", "update_home_kitchen", args)).toMatchObject({ again: true });
    await expect(tool("owner", "update_home_kitchen", { add: [{ name: "Beans" }], gone: [{ id: 999999, how: "used" }] })).rejects.toThrow(/already gone/);
    expect(names(await tool("owner", "get_home_kitchen"))).toEqual(["Chicken thighs", "Milk"]);
    const milk = (done.stock as Array<{ id: number; name: string }>).find((item) => item.name === "Milk")!;
    expect(names(await tool("owner", "update_home_kitchen", { gone: [{ id: milk.id, how: "used" }] }))).toEqual(["Chicken thighs"]);
    await expect(tool("owner", "update_home_kitchen", {})).rejects.toThrow(/Nothing was changed/);
    const audit = await inOrganisation(ORG, { userId: owner.id, email: owner.email, role: "owner" }, async (tx) => (await tx.query("select * from audit_events where event_type = 'home_kitchen.updated'")).rows);
    expect(audit).toHaveLength(3);
    expect(JSON.stringify(audit)).not.toMatch(/Chicken|Milk/);
  });

  it.skipIf(REAL !== null)("HKT4-HKT6 looks at a photo taken for it, and sends how fresh and how old", async () => {
    rpcId += 1;
    const looked = await mcpRoute.POST(
      new Request("http://tohyee.test/api/mcp", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tokens.owner}` }, body: JSON.stringify({ jsonrpc: "2.0", id: rpcId, method: "tools/call", params: { name: "get_home_kitchen_photo", arguments: { photoId: PHOTO } } }) }),
      undefined as unknown,
    );
    const { result } = (await looked.json()) as { result: { isError?: boolean; content: Array<{ type: string; mimeType?: string }> } };
    expect(result.isError ?? false).toBe(false);
    expect(result.content).toContainEqual(expect.objectContaining({ type: "image", mimeType: "image/jpeg" }));
    await expect(tool("bookkeeper", "get_home_kitchen_photo", { photoId: PHOTO })).rejects.toThrow(/owners and admins/);
    await expect(tool("owner", "get_home_kitchen_photo", { photoId: "../../work/v1/list" })).rejects.toThrow(/isn't there/);
    const add = [{ name: "Lettuce", since: "2026-12-28", sinceGuess: true, looks: "ageing", looksNote: "Brown at the edges" }];
    await tool("owner", "update_home_kitchen", { add, photosDone: [PHOTO], say: "Couldn't read the ham." });
    expect(asked.at(-1)).toMatchObject({ add, photosDone: [PHOTO], say: "Couldn't read the ham." });
  });

  it.skipIf(REAL !== null)("HKT3 turned off, or a BooBooHome too old for it, says what to do", async () => {
    on = false;
    await expect(tool("owner", "get_home_kitchen")).rejects.toThrow(/Your AI and the fridge/);
    on = true;
    old = true;
    await expect(tool("owner", "get_home_kitchen")).rejects.toThrow(/Update it/);
  });
});
