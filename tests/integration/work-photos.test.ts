import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as listRoute from "@/app/api/work-photos/route";
import * as linkRoute from "@/app/api/work-photos/link/route";
import * as fileRoute from "@/app/api/work-photos/[fileId]/route";
import type { SessionUser } from "@/lib/auth/sessions";
import { coreQuery } from "@/lib/db/transactions";
import { setMailHostResolverForTests } from "@/lib/net/mail-host";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "photos-co";
const OTHER = "photos-other";
const KEY = `booboo_work_${"k".repeat(43)}`;
const RING = "11111111-1111-4111-8111-111111111111";
const FILM = "22222222-2222-4222-8222-222222222222";
const PAGE = "33333333-3333-4333-8333-333333333333";
const film = Buffer.from("0123456789".repeat(100));
type Json = Record<string, unknown>;

/** BooBooHome's Work photos in Tohyee (WPH1-WPH6; not yet reviewed), with a stand-in that follows its rules. */
describeWithDatabase("work photos", () => {
  let server: TestServer;
  let home: Server;
  let address: string;
  let owner: SessionUser;
  let orgAdmin: SessionUser;
  let viewer: SessionUser;
  let worker: SessionUser;
  const work = new Set([RING, FILM, PAGE]);
  let key: string | null = KEY;
  let asked: string[] = [];

  async function call(handler: unknown, user: SessionUser, path: string, options: { method?: string; body?: Json; fileId?: string; range?: string } = {}) {
    const request = apiRequest(path, { method: options.method ?? "GET", cookie: await sessionCookieFor(user), body: options.body });
    if (options.range) request.headers.set("range", options.range);
    return (handler as (request: Request, context: unknown) => Promise<Response>)(request, { params: Promise.resolve({ fileId: options.fileId }) });
  }
  const link = (user: SessionUser, body: Json = {}) => call(linkRoute.POST, user, "/api/work-photos/link", { method: "POST", body: { organisationId: ORG, address, key: KEY, ...body } });
  const list = (user: SessionUser, organisationId = ORG) => call(listRoute.GET, user, `/api/work-photos?organisationId=${organisationId}`);
  const file = (user: SessionUser, fileId: string, size: string, options: { range?: string; extra?: string; organisationId?: string } = {}) =>
    call(fileRoute.GET, user, `/api/work-photos/${fileId}?organisationId=${options.organisationId ?? ORG}&size=${size}${options.extra ?? ""}`, { fileId, range: options.range });

  beforeAll(async () => {
    process.env.TOHYEE_SECRET_KEY ??= "work-photos-test-secret-key-at-least-32-characters";
    home = createServer((request, response) => {
      asked.push(request.url ?? "");
      const send = (status: number, headers: Record<string, string>, body: string | Buffer) => response.writeHead(status, headers).end(body);
      if (!key || request.headers.authorization !== `Bearer ${key}`) return void send(401, {}, "{}");
      if (request.url?.startsWith("/api/work/v1/list")) {
        const items = [
          { id: FILM, kind: "video", name: "polishing.mp4", taken: Date.UTC(2026, 11, 2), bytes: film.length, picture: false },
          { id: RING, kind: "photo", name: "ring.jpg", taken: Date.UTC(2026, 11, 1), bytes: 3, picture: true },
          { id: "../../etc", kind: "photo", name: "bad", taken: 1, bytes: 1, picture: true },
        ].filter((item) => !/^\d/.test(item.id) || work.has(item.id));
        return void send(200, { "content-type": "application/json" }, JSON.stringify({ items, more: `5_${RING}`, problem: null }));
      }
      const [, id, what] = /^\/api\/work\/v1\/([0-9a-f-]{36})\/(s\.jpg|l\.jpg|original)$/.exec(request.url ?? "") ?? [];
      if (!id || !work.has(id)) return void send(404, {}, "{}");
      if (id === PAGE) return void send(200, { "content-type": "text/html" }, "<script>1</script>");
      if (what !== "original") return void send(200, { "content-type": "image/jpeg" }, Buffer.from([255, 216, 255]));
      const range = /^bytes=(\d+)-(\d+)$/.exec(request.headers.range ?? "");
      const headers = { "content-type": "video/mp4", "accept-ranges": "bytes", "content-disposition": "inline; filename*=UTF-8''polishing%20ring.mp4" };
      if (!range) return void send(200, headers, film);
      send(206, { ...headers, "content-range": `bytes ${range[1]}-${range[2]}/${film.length}` }, film.subarray(Number(range[1]), Number(range[2]) + 1));
    });
    await new Promise<void>((done) => home.listen(0, "127.0.0.1", done));
    address = `http://localhost:${(home.address() as AddressInfo).port}`;
    server = await startTestServer();
    owner = await createTestUser("photos-owner@example.com", { serverAdmin: true });
    orgAdmin = await createTestUser("photos-admin@example.com");
    viewer = await createTestUser("photos-viewer@example.com");
    worker = await createTestUser("photos-worker@example.com");
    await createTestOrganisation(owner, ORG);
    await createTestOrganisation(owner, OTHER);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'admin'), ($1, $3, 'viewer'), ($1, $4, 'farm_worker')", [ORG, orgAdmin.id, viewer.id, worker.id]);
  });
  afterAll(async () => {
    setMailHostResolverForTests(null);
    home?.closeAllConnections();
    home?.close();
    await server?.teardown();
  });

  it("WPH1 links after trying the key; this computer needs a server admin, and anywhere else must be https on the internet", async () => {
    expect(await (await list(viewer)).json()).toEqual({ linked: false });
    expect((await link(viewer)).status).toBe(403);
    asked = [];
    const refused = await link(orgAdmin);
    expect(refused.status).toBe(403);
    expect(((await refused.json()) as Json).error).toMatch(/server admin/);
    for (const bad of ["http://192.168.1.9:8099", "http://example.com", "ftp://localhost", "https://user:pass@example.com", "nonsense"]) expect((await link(owner, { address: bad })).status, bad).toBe(400);
    setMailHostResolverForTests(async () => ["100.90.1.2"]);
    expect((await link(owner, { address: "https://home.example.ts.net:8443" })).status).toBe(400);
    expect(asked).toEqual([]);
    expect((await link(owner, { key: `booboo_work_${"x".repeat(43)}` })).status).toBe(409);
    expect((await link(owner, { key: "short" })).status).toBe(400);
    expect(await (await list(viewer)).json()).toEqual({ linked: false });
    expect((await link(owner)).status).toBe(201);
    const kept = await inOrganisation(ORG, { userId: owner.id, email: owner.email, role: "owner" }, async (tx) => ({
      link: (await tx.query("select * from work_photo_link")).rows,
      audit: (await tx.query("select * from audit_events where event_type like 'work_photos.%'")).rows,
    }));
    expect(kept.link).toHaveLength(1);
    expect(kept.audit).toHaveLength(1);
    expect(JSON.stringify(kept)).not.toContain(KEY);
  });

  it("WPH2 viewers see the list; farm staff and other organisations don't, and the key never goes out", async () => {
    const response = await list(viewer);
    const text = await response.text();
    expect(text).not.toContain(KEY);
    expect(text).not.toContain("localhost");
    expect(JSON.parse(text)).toEqual({
      linked: true,
      more: `5_${RING}`,
      problem: null,
      items: [
        { id: FILM, kind: "video", name: "polishing.mp4", takenAt: "2026-12-02T00:00:00.000Z", bytes: 1000, hasPicture: false },
        { id: RING, kind: "photo", name: "ring.jpg", takenAt: "2026-12-01T00:00:00.000Z", bytes: 3, hasPicture: true },
      ],
    });
    expect((await list(worker)).status).toBe(403);
    expect((await file(worker, RING, "small")).status).toBe(403);
    expect((await list(viewer, OTHER)).status).toBeGreaterThanOrEqual(403);
    expect(await (await list(owner, OTHER)).json()).toEqual({ linked: false });
    expect((await file(owner, RING, "small", { organisationId: OTHER })).status).toBe(409);
  });

  it("WPH3 shows pictures without keeping them, and only downloads what isn't a picture or video", async () => {
    const small = await file(viewer, RING, "small");
    expect([small.status, small.headers.get("content-type"), small.headers.get("cache-control"), small.headers.get("x-content-type-options")]).toEqual([200, "image/jpeg", "private, no-store", "nosniff"]);
    expect((await small.arrayBuffer()).byteLength).toBe(3);
    expect((await file(viewer, PAGE, "small")).status).toBe(404);
    const page = await file(viewer, PAGE, "original");
    expect([page.headers.get("content-type"), page.headers.get("content-disposition")]).toEqual(["application/octet-stream", "attachment"]);
    expect(page.headers.get("content-security-policy")).toContain("sandbox");
    await page.body?.cancel();
    expect((await file(viewer, RING, "huge")).status).toBe(400);
    expect((await file(viewer, "../list", "small")).status).toBe(404);
  });

  it("WPH4 plays a video a part at a time, and downloads it whole with its own name", async () => {
    const part = await file(viewer, FILM, "original", { range: "bytes=100-199" });
    expect([part.status, part.headers.get("content-range"), part.headers.get("content-type")]).toEqual([206, "bytes 100-199/1000", "video/mp4"]);
    expect(Buffer.from(await part.arrayBuffer())).toEqual(film.subarray(100, 200));
    const whole = await file(viewer, FILM, "original", { extra: "&download=1" });
    expect(whole.headers.get("content-disposition")).toBe("attachment; filename*=UTF-8''polishing%20ring.mp4");
    expect(Buffer.from(await whole.arrayBuffer())).toEqual(film);
  });

  it("WPH5 one moved out of Work is refused at once", async () => {
    work.delete(RING);
    expect((await file(viewer, RING, "large")).status).toBe(404);
    expect(((await (await list(viewer)).json()) as { items: Json[] }).items.map((item) => item.id)).toEqual([FILM]);
  });

  it("WPH6 says when BooBooHome stopped the key, and unlinking forgets it", async () => {
    key = null;
    const stopped = await list(viewer);
    expect(stopped.status).toBe(409);
    expect(((await stopped.json()) as Json).error).toMatch(/Make a new one/);
    const unlink = (user: SessionUser) => call(linkRoute.DELETE, user, `/api/work-photos/link?organisationId=${ORG}`, { method: "DELETE" });
    expect((await unlink(viewer)).status).toBe(403);
    expect((await unlink(orgAdmin)).status).toBe(200);
    expect(await (await list(viewer)).json()).toEqual({ linked: false });
    expect((await unlink(orgAdmin)).status).toBe(404);
  });
});
