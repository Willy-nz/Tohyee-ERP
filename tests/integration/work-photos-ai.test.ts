import fs from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as tokensRoute from "@/app/api/ai/tokens/route";
import * as overviewRoute from "@/app/api/analytics/route";
import * as reportsRoute from "@/app/api/analytics/dashboards/route";
import * as imageRoute from "@/app/api/analytics/dashboards/[dashboardId]/images/[imageId]/route";
import * as pickRoute from "@/app/api/analytics/dashboards/[dashboardId]/images/work-photo/route";
import * as refreshRoute from "@/app/api/analytics/work-photos/route";
import * as mcpRoute from "@/app/api/mcp/route";
import * as settingsRoute from "@/app/api/organisations/[organisationId]/settings/route";
import * as linkRoute from "@/app/api/work-photos/link/route";
import { closeAnalytics } from "@/lib/analytics/engine";
import type { SessionUser } from "@/lib/auth/sessions";
import { coreQuery } from "@/lib/db/transactions";
import { addJob, updateJobSettings } from "@/lib/workshop/jobs";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, params, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "photos-ai";
const KEY = `booboo_work_${"k".repeat(43)}`;
type Json = Record<string, unknown>;
type Item = { id: string; kind: "photo" | "video"; name: string; taken: number; bytes: number; picture: boolean };
const id = (n: number) => `${String(n).padStart(8, "0")}-1111-4111-8111-111111111111`;
const picture = Buffer.concat([Buffer.from([255, 216, 255, 224]), Buffer.from("a made-up ring")]);

/** Work photos as a data source, on reports, and for the person's own AI (WPH7-WPH10; not yet reviewed). */
describeWithDatabase("work photos in Analytics and for the AI", () => {
  let server: TestServer;
  let home: Server;
  let root: string;
  let owner: SessionUser;
  let viewer: SessionUser;
  let problem: string | null = null;
  let asked: string[] = [];
  const tokens: Record<string, string> = {};
  // Newest first: 5 a page. The first is 9.30 am on 2 December in New Zealand, still 1 December in UTC.
  let items: Item[] = [
    { id: id(1), kind: "photo", name: "ring front.heic", taken: Date.UTC(2026, 11, 1, 20, 30), bytes: 3_456_789, picture: true },
    { id: id(2), kind: "video", name: "polishing.mp4", taken: Date.UTC(2026, 11, 1, 1), bytes: 48_000_000, picture: false },
    ...Array.from({ length: 10 }, (_, index): Item => ({ id: id(index + 3), kind: "photo", name: `IMG_${index + 3}.jpg`, taken: Date.UTC(2026, 10, 20 - index, 1), bytes: 1_000_000, picture: true })),
  ];

  const cookie = (user: SessionUser) => sessionCookieFor(user);
  async function send(handler: unknown, user: SessionUser, url: string, method: string, body: Json | undefined, routeParams: Record<string, string> = {}) {
    const response = await (handler as (request: Request, context: unknown) => Promise<Response>)(apiRequest(url, { method, cookie: await cookie(user), body }), params(routeParams));
    return { status: response.status, body: response.headers.get("content-type")?.includes("json") ? ((await response.json()) as Json) : null, response };
  }
  const overview = async () => ((await send(overviewRoute.GET, owner, `/api/analytics?organisationId=${ORG}`, "GET", undefined)).body as { workPhotos: Json }).workPhotos;
  const refresh = (user = owner) => send(refreshRoute.POST, user, "/api/analytics/work-photos", "POST", { organisationId: ORG });

  let rpcId = 0;
  async function tool(token: string, name: string, args: Json = {}) {
    rpcId += 1;
    const response = await mcpRoute.POST(
      new Request("http://tohyee.test/api/mcp", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tokens[token]}` }, body: JSON.stringify({ jsonrpc: "2.0", id: rpcId, method: "tools/call", params: { name, arguments: args } }) }),
      undefined as unknown,
    );
    const answer = (await response.json()) as { error?: { message: string }; result: { isError?: boolean; content: Array<{ type: string; text?: string; data?: string; mimeType?: string }> } };
    if (answer.error) throw new Error(answer.error.message);
    if (answer.result.isError) throw new Error(answer.result.content[0].text);
    return { content: answer.result.content, json: JSON.parse(answer.result.content.find((part) => part.type === "text")!.text!) as Json };
  }
  async function key(user: SessionUser, name: string, accessLevel: string) {
    tokens[name] = (await send(tokensRoute.POST, user, "/api/ai/tokens", "POST", { organisationId: ORG, name, accessLevel })).body!.token as string;
  }

  beforeAll(async () => {
    process.env.TOHYEE_SECRET_KEY ??= "work-photos-test-secret-key-at-least-32-characters";
    root = fs.mkdtempSync(path.join(os.tmpdir(), "tohyee-photos-"));
    process.env.TOHYEE_ANALYTICS_DIR = path.join(root, "data");
    home = createServer((request, response) => {
      asked.push(request.url ?? "");
      const answer = (status: number, headers: Record<string, string>, body: string | Buffer) => response.writeHead(status, headers).end(body);
      if (request.headers.authorization !== `Bearer ${KEY}`) return void answer(401, {}, "{}");
      const url = new URL(request.url ?? "", "http://home");
      if (url.pathname === "/api/work/v1/list") {
        const [taken, last] = (url.searchParams.get("before") ?? "").split("_");
        const rest = taken ? items.filter((item) => item.taken < Number(taken) || (item.taken === Number(taken) && item.id < last)) : items;
        const page = rest.slice(0, 5);
        return void answer(200, { "content-type": "application/json" }, JSON.stringify({ items: page, more: rest.length > 5 ? `${page[4].taken}_${page[4].id}` : null, problem }));
      }
      const [, one, what] = /^\/api\/work\/v1\/([0-9a-f-]{36})\/(s\.jpg|l\.jpg|original)$/.exec(url.pathname) ?? [];
      const item = items.find((entry) => entry.id === one);
      if (!item || (what !== "original" && !item.picture)) return void answer(404, {}, "{}");
      if (what === "original") return void answer(206, { "content-type": "image/heic", "content-range": `bytes 0-0/${item.bytes}`, "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(item.name)}` }, "x");
      answer(200, { "content-type": "image/jpeg" }, picture);
    });
    await new Promise<void>((done) => home.listen(0, "127.0.0.1", done));
    server = await startTestServer();
    owner = await createTestUser("photos-ai-owner@example.com", { serverAdmin: true });
    viewer = await createTestUser("photos-ai-viewer@example.com");
    await createTestOrganisation(owner, ORG);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'viewer')", [ORG, viewer.id]);
    await send(settingsRoute.PATCH, owner, `/api/organisations/${ORG}/settings`, "PATCH", { analyticsEnabled: true }, { organisationId: ORG });
    await inOrganisation(ORG, { userId: owner.id, email: owner.email, role: "owner" }, (tx) => updateJobSettings(tx, { enabled: true }));
    await key(owner, "drafts", "draft");
    await key(viewer, "look", "read");
  });
  afterAll(async () => {
    home?.closeAllConnections();
    home?.close();
    await closeAnalytics(ORG);
    await server?.teardown();
    fs.rmSync(root, { recursive: true, force: true });
  });

  it("nothing is offered, and the AI is told so, until a BooBooHome is linked", async () => {
    expect(await overview()).toEqual({ linked: false, lastLoad: null });
    expect((await refresh()).status).toBe(409);
    expect((await tool("look", "list_work_photos")).json).toMatchObject({ linked: false, photos: [], note: expect.stringContaining("BooBooHome isn't linked") });
    await expect(tool("look", "get_work_photo", { workPhotoId: id(1) })).rejects.toThrow(/BooBooHome isn't linked/);
    const address = `http://localhost:${(home.address() as AddressInfo).port}`;
    expect((await send(linkRoute.POST, owner, "/api/work-photos/link", "POST", { organisationId: ORG, address, key: KEY })).status).toBe(201);
    expect(await overview()).toEqual({ linked: true, lastLoad: null });
  });

  it("WPH7 loads every page as a table, with the day in New Zealand; a failed load keeps the last copy", async () => {
    expect((await refresh(viewer)).status).toBe(403);
    expect((await refresh()).body!.run).toMatchObject({ status: "ok", rowsLoaded: "12" });
    const counted = (await tool("look", "run_analytics_query", { visual: "table", query: { table: "booboohome_work_photos", groupBy: { field: "kind" }, measures: [{ label: "How many", aggregate: "count" }, { label: "MB", aggregate: "sum", field: "size_mb" }] } })).json;
    expect(JSON.stringify(counted)).toContain("13.46");
    const tables = (await tool("look", "list_analytics_tables", { table: "booboohome_work_photos" })).json;
    expect(JSON.stringify(tables)).toContain('"source":"Work photos"');
    expect(JSON.stringify(tables)).not.toContain(KEY);

    problem = "The photos drive isn't there just now.";
    expect((await refresh()).body!.run).toMatchObject({ status: "failed", error: problem });
    problem = null;
    expect(JSON.stringify((await tool("look", "list_analytics_tables", { table: "booboohome_work_photos" })).json)).toContain("booboohome_work_photos");
  });

  let reportId = "";
  let version = 0;
  it("WPH8 keeps a copy of a chosen photo on a report; a viewer can't choose one", async () => {
    const made = (await send(reportsRoute.POST, owner, "/api/analytics/dashboards", "POST", { organisationId: ORG, name: "Rings", tiles: [] })).body as { dashboard: { id: string; version: number } };
    reportId = made.dashboard.id;
    version = made.dashboard.version;
    const pick = (user: SessionUser, photoId: string) => send(pickRoute.POST, user, `/api/analytics/dashboards/${reportId}/images/work-photo`, "POST", { organisationId: ORG, photoId }, { dashboardId: reportId });
    expect((await pick(viewer, id(1))).status).toBe(403);
    expect((await pick(owner, id(99))).status).toBe(404);
    expect((await pick(owner, "../list")).status).toBe(404);
    const picked = await pick(owner, id(1));
    expect(picked.status).toBe(201);
    expect(picked.body!.image).toMatchObject({ fileName: "ring front.jpg", contentType: "image/jpeg", byteSize: picture.length });
    const shown = await send(imageRoute.GET, viewer, `/api/analytics/dashboards/${reportId}/images/x?organisationId=${ORG}`, "GET", undefined, { dashboardId: reportId, imageId: (picked.body!.image as Json).id as string });
    expect(Buffer.from(await shown.response.arrayBuffer())).toEqual(picture);
  });

  it("WPH9 the AI looks through the list and at a photo, and nothing else", async () => {
    const first = (await tool("look", "list_work_photos", { limit: 3 })).json as { photos: Json[]; more: boolean; nextCursor: string; fromOutside: Json };
    expect(first.fromOutside).toBeTruthy();
    expect(first.photos.map((photo) => photo.name)).toEqual(["ring front.heic", "polishing.mp4", "IMG_3.jpg"]);
    expect(first.photos[0]).toEqual({ workPhotoId: id(1), kind: "photo", name: "ring front.heic", takenAt: "2026-12-02 09:30:00", megabytes: 3.5, canLookAt: true });
    expect(first.more).toBe(true);
    const rest = (await tool("look", "list_work_photos", { limit: 200, cursor: first.nextCursor })).json as { photos: Json[]; more: boolean; nextCursor: string | null };
    expect([rest.photos.length, rest.more, rest.nextCursor]).toEqual([9, false, null]);
    const names = async (args: Json) => ((await tool("look", "list_work_photos", args)).json.photos as Json[]).map((photo) => photo.name);
    expect(await names({ kind: "video" })).toEqual(["polishing.mp4"]);
    expect(await names({ from: "2026-12-02" })).toEqual(["ring front.heic"]);
    expect(await names({ from: "2026-11-12", to: "2026-11-13" })).toEqual(["IMG_10.jpg", "IMG_11.jpg"]);
    expect(await names({ search: "ring FRONT" })).toEqual(["ring front.heic"]);
    await expect(tool("look", "list_work_photos", { cursor: "../../personal" })).rejects.toThrow(/nextCursor/);

    const looked = await tool("look", "get_work_photo", { workPhotoId: id(1) });
    expect(looked.content.find((part) => part.type === "image")).toMatchObject({ mimeType: "image/jpeg", data: picture.toString("base64") });
    asked = [];
    await expect(tool("look", "get_work_photo", { workPhotoId: "../list" })).rejects.toThrow(/isn't there/);
    expect(asked).toEqual([]);
    await expect(tool("look", "get_work_photo", { workPhotoId: id(2) })).rejects.toThrow();
    expect(JSON.stringify(looked.content)).not.toContain(KEY);
  });

  it("WPH10 the AI puts them on a report and on Workshop jobs; a look-only key can't", async () => {
    await expect(tool("look", "add_analytics_image", { dashboardId: reportId, expectedVersion: version, workPhotoId: id(1) })).rejects.toThrow();
    await expect(tool("drafts", "add_analytics_image", { dashboardId: reportId, expectedVersion: version, workPhotoId: id(1), url: "https://example.com/a.png" })).rejects.toThrow(/Give one of/);
    const added = (await tool("drafts", "add_analytics_image", { dashboardId: reportId, expectedVersion: version, workPhotoId: id(1), alt: "A silver ring" })).json;
    expect(added).toMatchObject({ added: "an image tile", dashboard: { version: version + 1 } });

    const actor = { userId: owner.id, email: owner.email, role: "owner" as const };
    const [one, two] = await inOrganisation(ORG, actor, async (tx) => [(await addJob(tx, { description: "Ring" })).job.id, (await addJob(tx, { description: "Pendant" })).job.id]);
    await expect(tool("look", "add_workshop_job_photo", { jobId: one, workPhotoId: id(1), idempotencyKey: "work-photo-0001" })).rejects.toThrow();
    const args = { jobId: one, workPhotoId: id(1), forNote: true, idempotencyKey: "work-photo-0002" };
    const put = (await tool("drafts", "add_workshop_job_photo", args)).json as { attached: boolean; file: Json };
    expect(put).toMatchObject({ attached: true, file: { fileName: "ring front.jpg", contentType: "image/jpeg" }, forNote: true });
    expect((await tool("drafts", "add_workshop_job_photo", args)).json).toMatchObject({ attached: false });

    // One that's gone doesn't stop the others.
    const many = (await tool("drafts", "add_workshop_job_photos", { photos: [{ jobId: one, workPhotoId: id(3) }, { jobId: two, workPhotoId: id(99) }, { jobId: two, workPhotoId: id(4) }], idempotencyKey: "work-photos-0001" })).json as { photos: Json[] };
    expect(many).toMatchObject({ attached: 2, refused: 1 });
    expect(many.photos[1].why).toMatch(/isn't in BooBooHome's Work folder any more/);
    const seen = await tool("look", "get_workshop_job_photo", { jobId: one, fileId: put.file.fileId });
    expect(seen.content.find((part) => part.type === "image")?.data).toBe(picture.toString("base64"));
  });

  it("WPH5, WPH6 one moved out of Work can't be looked at; unlinking takes the list out of Analytics and keeps the copies", async () => {
    items = items.filter((item) => item.id !== id(1));
    await expect(tool("look", "get_work_photo", { workPhotoId: id(1) })).rejects.toThrow(/isn't in BooBooHome's Work folder any more/);
    expect((await send(linkRoute.DELETE, owner, `/api/work-photos/link?organisationId=${ORG}`, "DELETE", undefined)).status).toBe(200);
    expect(JSON.stringify((await tool("look", "list_analytics_tables", { search: "booboohome" })).json.tables)).not.toContain("booboohome_work_photos");
    await expect(tool("look", "get_work_photo", { workPhotoId: id(4) })).rejects.toThrow(/BooBooHome isn't linked/);
    expect(JSON.stringify((await tool("look", "get_analytics_dashboard", { dashboardId: reportId })).json)).toContain("A silver ring");
  });
});
