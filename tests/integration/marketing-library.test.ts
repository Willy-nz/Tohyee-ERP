import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as tokensRoute from "@/app/api/ai/tokens/route";
import * as postRoute from "@/app/api/marketing/library/[photoId]/post/route";
import * as doublesRoute from "@/app/api/marketing/library/doubles/route";
import * as libraryRoute from "@/app/api/marketing/library/route";
import * as settingsRoute from "@/app/api/marketing/settings/route";
import * as mcpRoute from "@/app/api/mcp/route";
import * as linkRoute from "@/app/api/work-photos/link/route";
import type { SessionUser } from "@/lib/auth/sessions";
import { coreQuery } from "@/lib/db/transactions";
import type { LibraryItem, LibraryPage } from "@/lib/marketing/library-rules";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, params, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "marketing-library";
const OTHER = "marketing-library-other";
const KEY = `booboo_work_${"l".repeat(43)}`;
type Json = Record<string, unknown>;
type Linked = Extract<LibraryPage, { linked: true }>;
const id = (n: number) => `${String(n).padStart(8, "0")}-2222-4222-8222-222222222222`;

/** The library of Work photos and clips (MKT46-MKT49; not yet reviewed). */
describeWithDatabase("Marketing's library", () => {
  let server: TestServer;
  let home: Server;
  let owner: SessionUser;
  let viewer: SessionUser;
  let reporter: SessionUser;
  let stranger: SessionUser;
  let problem: string | null = null;
  let asked: string[] = [];
  const tokens: Record<string, string> = {};
  // 11.30 pm on 1 April in UTC is 2 April in New Zealand.
  let files = [
    { id: id(1), kind: "video", name: "wheel.mov", taken: Date.UTC(2027, 3, 9, 1), bytes: 48_000_000, picture: false },
    { id: id(2), kind: "photo", name: "IMG_20.heic", taken: Date.UTC(2027, 3, 8, 1, 0, 41), bytes: 3_000_000, picture: true },
    { id: id(3), kind: "photo", name: "IMG_20 (1).jpg", taken: Date.UTC(2027, 3, 8, 1, 0, 40), bytes: 1_000_000, picture: true },
    { id: id(4), kind: "photo", name: "glaze.jpg", taken: Date.UTC(2027, 3, 1, 23, 30), bytes: 2_000_000, picture: true },
    { id: id(5), kind: "photo", name: "kiln.jpg", taken: Date.UTC(2027, 2, 1, 1), bytes: 2_000_000, picture: true },
  ];

  async function send(handler: unknown, user: SessionUser, url: string, method = "GET", body?: Json, routeParams: Record<string, string> = {}) {
    const response = await (handler as (request: Request, context: unknown) => Promise<Response>)(apiRequest(url, { method, cookie: await sessionCookieFor(user), body }), params(routeParams));
    return { status: response.status, body: (await response.json()) as Json };
  }
  const look = (query = "", user = owner, organisation = ORG) => send(libraryRoute.GET, user, `/api/marketing/library?organisationId=${organisation}${query}`);
  const page = async (query = "") => (await look(query)).body as unknown as Linked;
  const ids = (found: Linked) => found.items.map((item) => item.id);
  const one = async (which: string) => (await page("&limit=600")).items.concat((await page("&show=left_out")).items).find((item) => item.id === which)!;
  const change = (changes: Json[], user = owner, organisation = ORG) => send(libraryRoute.POST, user, "/api/marketing/library", "POST", { organisationId: organisation, changes });
  async function tool(token: string, name: string, args: Json = {}) {
    const response = await mcpRoute.POST(
      new Request("http://tohyee.test/api/mcp", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tokens[token]}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) }),
      undefined as unknown,
    );
    const answer = (await response.json()) as { error?: { message: string }; result: { isError?: boolean; content: Array<{ text?: string }> } };
    if (answer.error) throw new Error(answer.error.message);
    if (answer.result.isError) throw new Error(answer.result.content[0].text);
    return JSON.parse(answer.result.content[0].text!) as Json;
  }
  const link = (organisation: string) => send(linkRoute.POST, owner, "/api/work-photos/link", "POST", { organisationId: organisation, address: `http://localhost:${(home.address() as AddressInfo).port}`, key: KEY });

  beforeAll(async () => {
    process.env.TOHYEE_SECRET_KEY ??= "marketing-library-test-secret-key-32-characters";
    home = createServer((request, response) => {
      asked.push(request.url ?? "");
      if (request.headers.authorization !== `Bearer ${KEY}`) return void response.writeHead(401).end("{}");
      const url = new URL(request.url ?? "", "http://home");
      if (url.pathname !== "/api/work/v1/list") return void response.writeHead(404).end("{}");
      // Two to a page.
      const before = url.searchParams.get("before");
      const from = before ? files.findIndex((file) => `${file.taken}_${file.id}` === before) + 1 : 0;
      const shown = files.slice(from, from + 2);
      const last = shown.at(-1);
      response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ items: shown, more: last && from + 2 < files.length ? `${last.taken}_${last.id}` : null, problem }));
    });
    await new Promise<void>((done) => home.listen(0, "127.0.0.1", done));
    server = await startTestServer();
    owner = await createTestUser("library-owner@example.com", { serverAdmin: true });
    viewer = await createTestUser("library-viewer@example.com");
    reporter = await createTestUser("library-reports@example.com");
    stranger = await createTestUser("library-stranger@example.com");
    for (const organisation of [ORG, OTHER]) {
      await createTestOrganisation(owner, organisation);
      await send(settingsRoute.PATCH, owner, "/api/marketing/settings", "PATCH", { organisationId: organisation, enabled: true });
    }
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'viewer'), ($1, $3, 'report_viewer')", [ORG, viewer.id, reporter.id]);
    for (const [name, user, accessLevel] of [["drafts", owner, "draft"], ["look", viewer, "read"]] as const) {
      tokens[name] = (await send(tokensRoute.POST, user, "/api/ai/tokens", "POST", { organisationId: ORG, name, accessLevel })).body.token as string;
    }
  });
  afterAll(async () => {
    home?.closeAllConnections();
    home?.close();
    await server?.teardown();
  });

  it("MKT49 says when no BooBooHome is linked", async () => {
    expect((await look()).body).toEqual({ linked: false });
    expect((await change([{ id: id(1), choice: "keep" }])).status).toBe(409);
    expect(await tool("look", "list_marketing_library")).toMatchObject({ linked: false, items: [] });
    expect((await link(ORG)).status).toBe(201);
  });

  it("MKT49 only people in the organisation look, and only bookkeepers and up sort; the key and address are never sent", async () => {
    const seen = await look("", viewer);
    expect(seen.status).toBe(200);
    expect(JSON.stringify(seen.body)).not.toMatch(/booboo_work|localhost/);
    expect((await change([{ id: id(1), choice: "keep" }], viewer)).status).toBe(403);
    expect((await send(postRoute.POST, viewer, "/api/marketing/library/x/post", "POST", { organisationId: ORG }, { photoId: id(1) })).status).toBe(403);
    for (const [user, refused] of [[reporter, 403], [stranger, 404]] as const) {
      expect((await look("", user)).status).toBe(refused);
      expect((await send(doublesRoute.GET, user, `/api/marketing/library/doubles?organisationId=${ORG}`)).status).toBe(refused);
    }
    // Another organisation has no link, whatever this one has.
    expect((await look("", owner, OTHER)).body).toEqual({ linked: false });
  });

  it("MKT46 every page of Work is there, newest first; an address or an id that isn't in Work is refused without asking for it", async () => {
    const all = await page();
    expect(ids(all)).toEqual([1, 2, 3, 4, 5].map(id));
    expect(all.counts).toMatchObject({ unsorted: 5, leftOut: 0, missing: 0, doubles: 1 });
    const first = await page("&limit=2");
    expect([ids(first), first.total]).toEqual([[id(1), id(2)], 5]);
    expect(ids(await page(`&limit=600&cursor=${encodeURIComponent(first.nextCursor!)}`))).toEqual([id(3), id(4), id(5)]);
    expect((await look("&cursor=../../personal")).status).toBe(400);
    asked = [];
    for (const wrong of ["../list", "http://example.com/a.jpg", id(99)]) expect((await change([{ id: wrong, choice: "keep" }])).status).toBe(404);
    expect(asked.every((url) => url.startsWith("/api/work/v1/list"))).toBe(true);
  });

  it("MKT46 filing keeps it, in the folder as it's already written, with the name and day from BooBooHome", async () => {
    const saved = await change([{ id: id(4), version: 0, folder: " b  ROLL ", tags: ["mug"], about: "Blue glaze", name: "made up", kind: "video" }]);
    expect(saved.body).toEqual({ saved: [{ id: id(4), version: 1 }] });
    expect(await one(id(4))).toMatchObject({ folder: "B roll", choice: "keep", tags: ["mug"], about: "Blue glaze", name: "glaze.jpg", kind: "photo" });
    const kept = await inOrganisation(ORG, { userId: owner.id, email: owner.email }, (tx) => tx.query("select name, kind, taken_on::text from marketing_library where work_photo_id = $1", [id(4)]));
    expect(kept.rows).toEqual([{ name: "glaze.jpg", kind: "photo", taken_on: "2027-04-02" }]);
    expect((await change([{ id: id(4), version: 0, folder: "Kiln" }])).status).toBe(409);
    expect(ids(await page("&folder=B%20roll"))).toEqual([id(4)]);
    expect(ids(await page("&q=blue%20MUG"))).toEqual([id(4)]);
    expect(ids(await page("&show=unsorted"))).not.toContain(id(4));
  });

  it("MKT46 several at once are all saved or none, and a new folder joins the list", async () => {
    expect((await change([{ id: id(1), folder: "Kiln" }, { id: id(99), folder: "Kiln" }])).status).toBe(404);
    expect((await one(id(1))).version).toBe(0);
    expect((await change([{ id: id(1), folder: "Kiln", addTags: ["Wheel"] }, { id: id(4), addTags: ["wheel", "MUG"] }])).status).toBe(200);
    expect((await one(id(4))).tags).toEqual(["mug", "wheel"]);
    expect((await page()).folders).toContainEqual({ name: "Kiln", count: 1 });
    expect((await change([{ id: id(1) }, { id: id(1) }])).status).toBe(400);
    expect((await change([])).status).toBe(400);
  });

  it("MKT46 makes a post with a clip or a photo, and shows which posts use it", async () => {
    const use = (which: string) => send(postRoute.POST, owner, `/api/marketing/library/${which}/post`, "POST", { organisationId: ORG }, { photoId: which });
    const reel = await use(id(1));
    expect(reel).toMatchObject({ status: 201, body: { post: { type: "reel", status: "idea", title: "wheel", videoId: id(1), videoName: "wheel.mov" } } });
    expect((await use(id(4))).body.post).toMatchObject({ type: "photo", title: "Blue glaze", coverId: id(4), coverName: "glaze.jpg", videoId: null });
    expect((await use(id(99))).status).toBe(404);
    expect((await one(id(1))).usedIn).toEqual([{ postId: (reel.body.post as Json).id, title: "wheel", status: "idea" }]);
    expect(ids(await page("&unused=true"))).toEqual([id(2), id(3), id(5)]);
  });

  it("MKT47 leaving out hides it here only, and an undo puts it back as it was", async () => {
    const out = ((await change([{ id: id(5), version: 0, choice: "no", folder: null }])).body.saved as Array<{ version: number }>)[0];
    expect(ids(await page())).not.toContain(id(5));
    expect(ids(await page("&show=left_out"))).toEqual([id(5)]);
    expect((await change([{ id: id(5), version: out.version, choice: null, folder: null }])).status).toBe(200);
    expect(ids(await page("&show=unsorted"))).toEqual([id(2), id(3), id(5)]);
  });

  it("MKT47 an AI's suggestions sit beside them until a person agrees", async () => {
    const list = (await tool("look", "list_marketing_library")) as { items: Json[]; folders: string[]; fromOutside: unknown };
    expect(list.fromOutside).toBeTruthy();
    expect(list.items.map((item) => item.workPhotoId)).toEqual([id(2), id(3), id(5)]);
    expect(list.folders).toContain("Kiln");
    const items = [
      { workPhotoId: id(2), choice: "keep", folder: "finished pieces", tags: ["mug"], about: "A mug on a shelf", why: "Sharp" },
      { workPhotoId: id(3), choice: "leave_out", folder: "B roll", why: "Nearly the same", sameAs: id(2) },
      { workPhotoId: id(5), choice: "leave_out", why: "Shows a child's face" },
      { workPhotoId: id(4), choice: "leave_out" },
      { workPhotoId: id(99), choice: "keep" },
    ];
    await expect(tool("look", "suggest_marketing_library", { items })).rejects.toThrow();
    const answer = await tool("drafts", "suggest_marketing_library", { items });
    expect(answer).toMatchObject({ suggested: 3, refused: [{ workPhotoId: id(4), why: expect.stringContaining("already sorted") }, { workPhotoId: id(99), why: expect.stringContaining("isn't in the Work folder") }] });
    expect(await one(id(2))).toMatchObject({ choice: null, folder: null, suggestedChoice: "keep", suggestedFolder: "Finished pieces", about: "A mug on a shelf", tags: ["mug"] });
    expect(await one(id(3))).toMatchObject({ choice: null, suggestedChoice: "no", suggestedFolder: null, sameAs: id(2) });
    expect((await page()).counts).toMatchObject({ unsorted: 3, suggested: 3, toSuggest: 0 });
    expect((await one(id(4))).choice).toBe("keep");
    // A second guess doesn't write over what's said already.
    await tool("drafts", "suggest_marketing_library", { items: [{ workPhotoId: id(2), choice: "keep", folder: "B roll", about: "Something else" }] });
    expect(await one(id(2))).toMatchObject({ suggestedFolder: "B roll", about: "A mug on a shelf" });
    await expect(tool("drafts", "suggest_marketing_library", { items: [{ workPhotoId: id(2), choice: "delete" }] })).rejects.toThrow(/choice/);
  });

  it("MKT48 picks one of two likely doubles", async () => {
    const doubles = async () => (await send(doublesRoute.GET, viewer, `/api/marketing/library/doubles?organisationId=${ORG}`)).body as unknown as { groups: LibraryItem[][] };
    const [group] = (await doubles()).groups;
    expect(group.map((item) => item.id)).toEqual([id(2), id(3)]);
    expect((await change(group.map((item, at) => ({ id: item.id, version: item.version, choice: at ? "no" : "keep" })))).status).toBe(200);
    expect((await doubles()).groups).toEqual([]);
  });

  it("MKT49 one that's gone is missing, not an error; nothing is missing while the drive is away", async () => {
    files = files.filter((file) => file.id !== id(4));
    // Read again, as it is once the minute the list is held for is up.
    const { workFolder } = await import("@/lib/marketing/library-source");
    const target = { address: `http://localhost:${(home.address() as AddressInfo).port}`, key: KEY };
    await workFolder(target, 0);
    expect(await one(id(4))).toMatchObject({ missing: true, name: "glaze.jpg", folder: "B roll", usedIn: [{ title: "Blue glaze" }] });
    expect(ids(await page("&show=missing"))).toEqual([id(4)]);
    expect((await change([{ id: id(4), about: "Blue glaze, close up" }])).status).toBe(200);
    expect((await send(postRoute.POST, owner, "/api/marketing/library/x/post", "POST", { organisationId: ORG }, { photoId: id(4) })).status).toBe(404);
    problem = "The photos drive isn't there just now.";
    await workFolder(target, 0);
    expect(await page()).toMatchObject({ problem, counts: { missing: 0 } });
    problem = null;
  });
});
