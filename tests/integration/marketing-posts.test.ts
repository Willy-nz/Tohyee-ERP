import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as postRoute from "@/app/api/marketing/posts/[postId]/route";
import * as videoRoute from "@/app/api/marketing/posts/[postId]/video/route";
import * as postsRoute from "@/app/api/marketing/posts/route";
import * as settingsRoute from "@/app/api/marketing/settings/route";
import * as linkRoute from "@/app/api/work-photos/link/route";
import type { SessionUser } from "@/lib/auth/sessions";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { saveAd } from "@/lib/marketing/ads";
import { saveMarketingCampaign } from "@/lib/marketing/campaigns";
import { anotherLike } from "@/lib/marketing/plan";
import { getPost, listPosts, type Post, savePost } from "@/lib/marketing/posts";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, params, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "marketing-posts";
const none = undefined as unknown;
const KEY = `booboo_work_${"p".repeat(43)}`;
const CLIP = "00000000-0000-4000-8000-000000000001";
const PHOTO = "00000000-0000-4000-8000-000000000002";
const FILES: Record<string, { name: string; type: string }> = { [CLIP]: { name: "kiln.mov", type: "video/quicktime" }, [PHOTO]: { name: "mug.jpg", type: "image/jpeg" } };

describeWithDatabase("Everyday content (MKT19, MKT20)", () => {
  let server: TestServer;
  let home: Server;
  let owner: SessionUser;
  let bookkeeper: SessionUser;
  let viewer: SessionUser;
  const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: owner.id, email: owner.email }, work);
  const answer = async (response: Response) => ({ status: response.status, ...((await response.json()) as { post: Post; posts: Post[]; error?: string }) });
  const send = async (who: SessionUser, method: string, body: Record<string, unknown>) => apiRequest("/api/marketing/posts", { method, cookie: await sessionCookieFor(who), body: { organisationId: ORG, ...body } });
  const make = async (who: SessionUser, body: Record<string, unknown>) => answer(await postsRoute.POST(await send(who, "POST", body), none));
  const change = async (who: SessionUser, postId: string, body: Record<string, unknown>) => answer(await postRoute.PATCH(await send(who, "PATCH", body), params({ postId })));
  const at = async (who: SessionUser, method: string, query = "") => apiRequest(`/api/marketing/posts?organisationId=${ORG}${query}`, { method, cookie: await sessionCookieFor(who) });
  const list = async (who: SessionUser, query = "") => answer(await postsRoute.GET(await at(who, "GET", query), none));

  beforeAll(async () => {
    process.env.TOHYEE_SECRET_KEY ??= "marketing-posts-test-secret-key-32-characters";
    home = createServer((request, response) => {
      if (request.headers.authorization !== `Bearer ${KEY}`) return void response.writeHead(401).end("{}");
      const where = new URL(request.url ?? "", "http://home").pathname;
      if (where === "/api/work/v1/list") return void response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ items: [], more: null, problem: null }));
      const file = FILES[/^\/api\/work\/v1\/([0-9a-f-]{36})\/original$/.exec(where)?.[1] ?? ""];
      if (!file) return void response.writeHead(404).end("{}");
      response.writeHead(206, { "content-type": file.type, "content-range": "bytes 0-0/48000000", "content-disposition": `attachment; filename*=UTF-8''${file.name}` }).end("x");
    });
    await new Promise<void>((done) => home.listen(0, "127.0.0.1", done));
    server = await startTestServer();
    owner = await createTestUser("posts-owner@example.com", { serverAdmin: true });
    bookkeeper = await createTestUser("posts-bookkeeper@example.com");
    viewer = await createTestUser("posts-viewer@example.com");
    await createTestOrganisation(owner, ORG);
    for (const [user, role] of [[bookkeeper, "bookkeeper"], [viewer, "viewer"]] as const) await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, $3)", [ORG, user.id, role]);
  });
  afterAll(async () => {
    home?.closeAllConnections();
    home?.close();
    await server?.teardown();
  });

  it("is there only while Marketing is on", async () => {
    expect((await list(owner)).status).toBe(409);
    expect((await make(owner, { title: "Oven day" })).status).toBe(409);
    await settingsRoute.PATCH(apiRequest("/api/marketing/settings", { method: "PATCH", cookie: await sessionCookieFor(owner), body: { organisationId: ORG, enabled: true } }), none);
    expect(await list(owner)).toMatchObject({ status: 200, posts: [] });
  });

  it("MKT19 a bookkeeper plans them, a viewer only looks, and a stranger can't", async () => {
    expect(await make(bookkeeper, { title: "Oven day", type: "reel", plannedOn: "2027-04-20" })).toMatchObject({ status: 201, post: { title: "Oven day", type: "reel", status: "idea", plannedOn: "2027-04-20", toCheck: false, firstDraft: null, version: 1 } });
    await make(bookkeeper, { title: "Glazes", type: "carousel" });
    await as((tx) => saveAd(tx, null, { name: "Mugs", plannedOn: "2027-04-20" }));
    const seen = await list(viewer);
    // Soonest first, then those with no day.
    expect(seen.posts.map((post) => post.title)).toEqual(["Oven day", "Glazes"]);
    expect((await list(viewer, "&from=2027-04-01&to=2027-04-30")).posts.map((post) => post.title)).toEqual(["Oven day"]);
    const { id } = seen.posts[0];
    expect((await make(viewer, { title: "No" })).status).toBe(403);
    expect((await change(viewer, id, { title: "No" })).status).toBe(403);
    expect((await postRoute.DELETE(await at(viewer, "DELETE"), params({ postId: id }))).status).toBe(403);
    expect((await postRoute.GET(await at(viewer, "GET"), params({ postId: id }))).status).toBe(200);
    expect((await postsRoute.GET(apiRequest(`/api/marketing/posts?organisationId=${ORG}`), none)).status).toBe(401);
    expect((await postRoute.GET(await at(owner, "GET"), params({ postId: "999999" }))).status).toBe(404);
  });

  it("MKT20 only what's sent changes, and an old page can't undo someone else's change", async () => {
    const { post } = await make(owner, { title: "Pouring", caption: "Slow and steady.", shots: "Lid off\nPouring", plannedOn: "2027-04-20" });
    const moved = await change(bookkeeper, post.id, { plannedOn: "2027-04-27", version: post.version });
    expect(moved.post).toMatchObject({ plannedOn: "2027-04-27", caption: "Slow and steady.", shots: "Lid off\nPouring", version: 2 });
    expect(await change(owner, post.id, { caption: "Mine", version: post.version })).toMatchObject({ status: 409, error: expect.stringContaining("Someone changed this") });
    expect((await change(owner, post.id, { plannedOn: null, version: 2 })).post).toMatchObject({ plannedOn: null, caption: "Slow and steady." });
    for (const status of ["drafted", "ready", "scheduled", "posted", "drafted"]) expect((await change(owner, post.id, { status })).post.status).toBe(status);
  });

  it("MKT20 refuses what it can't use", async () => {
    const { post } = await make(owner, { title: "Newsletter", type: "email", caption: "x".repeat(10_000) });
    expect(post.caption).toHaveLength(10_000);
    // Too long for Instagram once it's a photo.
    expect(await change(owner, post.id, { type: "photo" })).toMatchObject({ status: 400, error: expect.stringContaining("2200") });
    expect((await make(owner, { title: "Long", caption: "x".repeat(2_201) })).status).toBe(400);
    for (const bad of [{ title: " " }, { title: "A", type: "ad" }, { title: "A", status: "done" }, { title: "A", plannedOn: "2027-02-30" }]) expect((await make(owner, bad)).status, JSON.stringify(bad)).toBe(400);
    for (const gone of [{ campaignId: "999" }, { ideaId: "999" }]) expect((await make(owner, { title: "A", ...gone })).status, JSON.stringify(gone)).toBe(404);
  });

  it("MKT20 can be part of a campaign, and another like it keeps the words but not the day", async () => {
    const campaign = await as((tx) => saveMarketingCampaign(tx, null, { name: "Winter" }));
    const { post } = await make(owner, { title: "Mugs", type: "carousel", slides: "1. Clay\n2. Mug", caption: "Warm hands.", campaignId: campaign.id, plannedOn: "2027-04-20", status: "posted" });
    expect(post.campaignName).toBe("Winter");
    expect((await list(viewer, `&campaignId=${campaign.id}`)).posts.map((one) => one.id)).toEqual([post.id]);
    expect((await make(owner, anotherLike(post))).post).toMatchObject({ title: "Mugs (copy)", type: "carousel", slides: "1. Clay\n2. Mug", caption: "Warm hands.", campaignName: "Winter", plannedOn: null, status: "drafted" });
  });

  it("MKT20 an AI drafts, a person decides, and its first draft is kept", async () => {
    const ai = { key: "ai-post-1" };
    let post = await as((tx) => savePost(tx, null, { title: "Kiln", caption: "First words" }, ai));
    expect(post).toMatchObject({ status: "idea", toCheck: true, firstDraft: "First words" });
    // The same try again makes nothing twice.
    expect((await as((tx) => savePost(tx, null, { title: "Kiln", caption: "Other words" }, ai))).id).toBe(post.id);
    post = (await change(owner, post.id, { caption: "My own words", status: "ready" })).post;
    expect(post).toMatchObject({ caption: "My own words", firstDraft: "First words", toCheck: false });
    for (const status of ["scheduled", "posted"]) await expect(as((tx) => savePost(tx, post.id, { status }, { key: "" })), status).rejects.toThrow(/A person marks it/);
    await expect(as((tx) => savePost(tx, null, { title: "No", status: "ready" }, { key: "ai-post-2" }))).rejects.toThrow(/A person marks it/);
    // Moving its day leaves it ready; rewriting it doesn't.
    expect(await as((tx) => savePost(tx, post.id, { plannedOn: "2027-04-22" }, { key: "" }))).toMatchObject({ status: "ready", toCheck: false });
    expect(await as((tx) => savePost(tx, post.id, { caption: "Second go" }, { key: "" }))).toMatchObject({ status: "drafted", toCheck: true, firstDraft: "First words" });
    await change(owner, post.id, { status: "posted" });
    await expect(as((tx) => savePost(tx, post.id, { caption: "Too late" }, { key: "" }))).rejects.toThrow(/already been posted/);
    // Over a person's own caption, an AI's words aren't a first draft.
    const { post: own } = await make(owner, { title: "Mine", caption: "Typed by me" });
    expect((await as((tx) => savePost(tx, own.id, { caption: "Tidied" }, { key: "" }))).firstDraft).toBeNull();
  });

  it("MKT18 MKT20 uses a clip from BooBooHome, by name only", async () => {
    let { post } = await make(owner, { title: "Reel", status: "ready" });
    const choose = async (who: SessionUser, photoId: string, version = post.version) =>
      answer(await videoRoute.POST(await send(who, "POST", { version, photoId }), params({ postId: post.id })));
    const takeOff = async (who: SessionUser, version: number) => videoRoute.DELETE(await at(who, "DELETE", `&version=${version}`), params({ postId: post.id }));
    expect((await choose(owner, CLIP)).status).toBe(409);
    const address = `http://localhost:${(home.address() as AddressInfo).port}`;
    expect((await linkRoute.POST(apiRequest("/api/work-photos/link", { method: "POST", cookie: await sessionCookieFor(owner), body: { organisationId: ORG, address, key: KEY } }), none)).status).toBe(201);
    expect((await choose(viewer, CLIP)).status).toBe(403);
    expect((await choose(owner, PHOTO)).status).toBe(400);
    expect((await choose(owner, CLIP, post.version + 1)).status).toBe(409);
    const chosen = await choose(bookkeeper, CLIP);
    expect(chosen).toMatchObject({ status: 201, post: { videoId: CLIP, videoName: "kiln.mov", status: "ready", version: post.version + 1 } });
    post = chosen.post;
    expect((await takeOff(viewer, post.version)).status).toBe(403);
    expect((await takeOff(owner, post.version - 1)).status).toBe(409);
    expect((await answer(await takeOff(owner, post.version))).post).toMatchObject({ videoId: null, videoName: null });
  });

  it("MKT20 removing one is for good, and the history keeps its words", async () => {
    const { post } = await make(owner, { title: "Gone", caption: "Bye" });
    expect((await postRoute.DELETE(await at(bookkeeper, "DELETE"), params({ postId: post.id }))).status).toBe(200);
    await expect(as((tx) => getPost(tx, post.id))).rejects.toThrow("wasn't found");
    expect((await as((tx) => listPosts(tx))).some((one) => one.id === post.id)).toBe(false);
    const kept = await as((tx) => tx.query<{ details: Record<string, unknown> }>("select details from audit_events where event_type = 'marketing.post_removed' and entity_id = $1", [post.id]));
    expect(kept.rows[0].details).toMatchObject({ title: "Gone", caption: "Bye" });
  });
});
