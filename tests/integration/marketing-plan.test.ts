import fs from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as againRoute from "@/app/api/marketing/posts/[postId]/again/route";
import * as coverRoute from "@/app/api/marketing/posts/[postId]/cover/route";
import * as postRoute from "@/app/api/marketing/posts/[postId]/route";
import * as targetRoute from "@/app/api/marketing/posts/target/route";
import * as linkRoute from "@/app/api/work-photos/link/route";
import { findAiTool } from "@/lib/ai/catalogue";
import { closeAnalytics, replaceTableSet } from "@/lib/analytics/engine";
import { metaTable, metaTableColumns } from "@/lib/analytics/meta-reports";
import type { SessionUser } from "@/lib/auth/sessions";
import { todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { addDays } from "@/lib/financial-year";
import type { MadeLink } from "@/lib/marketing/made-from";
import { getPost, listPosts, type Post, savePost, setPostVideo } from "@/lib/marketing/posts";
import type { Again } from "@/lib/marketing/reuse";
import { laterDay } from "@/lib/marketing/reuse-rules";
import { updateOrganisationSettings } from "@/lib/organisation-settings/update";
import { setMarketingEnabled } from "@/lib/organisations/marketing-switch";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, params, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "marketing-plan";
const none = undefined as unknown;
const KEY = `booboo_work_${"q".repeat(43)}`;
const CLIP = "00000000-0000-4000-8000-000000000001";
const PHOTO = "00000000-0000-4000-8000-000000000002";
const FILES: Record<string, { name: string; type: string }> = { [CLIP]: { name: "kiln.mov", type: "video/quicktime" }, [PHOTO]: { name: "mug.jpg", type: "image/jpeg" } };
const today = todayIsoDate();

describeWithDatabase("Planning posts and using them again (MKT36-MKT41)", () => {
  let server: TestServer;
  let home: Server;
  let owner: SessionUser;
  let bookkeeper: SessionUser;
  let viewer: SessionUser;
  let root = "";
  const saved = process.env.TOHYEE_ANALYTICS_DIR;
  const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: owner.id, email: owner.email }, work);
  const make = (fields: Record<string, unknown>) => as((tx) => savePost(tx, null, fields));
  const now = (id: string) => as((tx) => getPost(tx, id));
  const total = async () => (await as((tx) => listPosts(tx))).length;
  const run = <T>(name: string, args: Record<string, unknown> = {}) => as((tx) => findAiTool(name)!.run(tx, args, { role: "bookkeeper", source: "ai-7" } as never)) as Promise<T>;
  const call = async <T>(handler: (request: Request, context: never) => Promise<Response>, who: SessionUser, method: string, postId: string, sent: Record<string, unknown> = {}) => {
    const inQuery = method === "GET" || method === "DELETE";
    const query = new URLSearchParams({ organisationId: ORG, ...(inQuery ? (sent as Record<string, string>) : {}) });
    const response = await handler(apiRequest(`/api/marketing/posts?${query}`, { method, cookie: await sessionCookieFor(who), ...(inQuery ? {} : { body: { organisationId: ORG, ...sent } }) }), params({ postId }) as never);
    return { status: response.status, body: (await response.json()) as T & { error?: string } };
  };
  const again = async (id: string) => (await call<{ again: Again }>(againRoute.GET as never, viewer, "GET", id)).body.again;
  const press = (id: string, sent: Record<string, unknown>, who = bookkeeper) => call<{ made: MadeLink[]; already: MadeLink[] }>(againRoute.POST as never, who, "POST", id, sent);

  beforeAll(async () => {
    process.env.TOHYEE_SECRET_KEY ??= "marketing-plan-test-secret-key-32-characters";
    root = fs.mkdtempSync(path.join(os.tmpdir(), "tohyee-marketing-plan-"));
    process.env.TOHYEE_ANALYTICS_DIR = root;
    home = createServer((request, response) => {
      if (request.headers.authorization !== `Bearer ${KEY}`) return void response.writeHead(401).end("{}");
      const where = new URL(request.url ?? "", "http://home").pathname;
      if (where === "/api/work/v1/list") return void response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ items: [], more: null, problem: null }));
      const [, id, size] = /^\/api\/work\/v1\/([0-9a-f-]{36})\/(original|s\.jpg)$/.exec(where) ?? [];
      const file = FILES[id ?? ""];
      if (!file) return void response.writeHead(404).end("{}");
      if (size === "s.jpg") return void response.writeHead(200, { "content-type": "image/jpeg" }).end("x");
      response.writeHead(206, { "content-type": file.type, "content-range": "bytes 0-0/48000000", "content-disposition": `attachment; filename*=UTF-8''${file.name}` }).end("x");
    });
    await new Promise<void>((done) => home.listen(0, "127.0.0.1", done));
    server = await startTestServer();
    owner = await createTestUser("plan-owner@example.com", { serverAdmin: true });
    bookkeeper = await createTestUser("plan-bookkeeper@example.com");
    viewer = await createTestUser("plan-viewer@example.com");
    await createTestOrganisation(owner, ORG);
    for (const [user, role] of [[bookkeeper, "bookkeeper"], [viewer, "viewer"]] as const) await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, $3)", [ORG, user.id, role]);
    await as((tx) => setMarketingEnabled(tx, true));
  });
  afterAll(async () => {
    await closeAnalytics(ORG);
    if (saved === undefined) delete process.env.TOHYEE_ANALYTICS_DIR;
    else process.env.TOHYEE_ANALYTICS_DIR = saved;
    fs.rmSync(root, { recursive: true, force: true });
    home?.closeAllConnections();
    home?.close();
    await server?.teardown();
  });

  it("MKT36 keeps what a post is for, and only a reel is a trial", async () => {
    const reel = await make({ title: "Kiln", type: "reel", job: "awareness", socialProof: true, trial: true });
    expect(reel).toMatchObject({ job: "awareness", socialProof: true, trial: true });
    const change = (body: Record<string, unknown>, who = bookkeeper) => call<{ post: Post }>(postRoute.PATCH as never, who, "PATCH", reel.id, body);
    expect((await change({ job: "sales" })).status).toBe(400);
    expect((await change({ job: "community" }, viewer)).status).toBe(403);
    expect((await change({ type: "photo" })).body.post).toMatchObject({ type: "photo", trial: false, job: "awareness", socialProof: true });
    expect((await change({ trial: true })).status).toBe(400);
    expect((await change({ job: "" })).body.post.job).toBeNull();
  });

  it("MKT37 a bookkeeper sets the weekly target, and a viewer reads it", async () => {
    const set = (postsAWeek: unknown, who = bookkeeper) => call<{ postsAWeek: number | null }>(targetRoute.PATCH as never, who, "PATCH", "0", { postsAWeek });
    expect((await set(3, viewer)).status).toBe(403);
    for (const bad of [0, 51, 2.5, "lots"]) expect((await set(bad)).status, String(bad)).toBe(400);
    expect((await set(3)).body.postsAWeek).toBe(3);
    expect((await call<{ postsAWeek: number }>(targetRoute.GET as never, viewer, "GET", "0")).body.postsAWeek).toBe(3);
    const before = (await run<{ thisWeek: { posts: number } }>("list_marketing_posts")).thisWeek.posts;
    for (const title of ["One", "Two", "Three"]) await make({ title, type: "photo", job: "awareness", plannedOn: today });
    expect((await run<{ thisWeek: Record<string, unknown> }>("list_marketing_posts")).thisWeek).toMatchObject({ target: 3, posts: before + 3, jobs: { awareness: 3, community: 0 }, lines: ["No community posts this week, and 3 awareness", "No social proof in 2 weeks"] });
    expect((await set(null)).body.postsAWeek).toBeNull();
  });

  it("MKT38 a post's picture is one of the Work photos, and only which one is kept", async () => {
    const post = await make({ title: "Mugs", type: "photo" });
    const choose = (body: Record<string, unknown>, who = bookkeeper) => call<{ post: Post }>(coverRoute.POST as never, who, "POST", post.id, body);
    expect((await choose({ version: 1, photoId: PHOTO })).status).toBe(409);
    await linkRoute.POST(apiRequest("/api/work-photos/link", { method: "POST", cookie: await sessionCookieFor(owner), body: { organisationId: ORG, address: `http://localhost:${(home.address() as AddressInfo).port}`, key: KEY } }), none);
    expect((await choose({ version: 1, photoId: PHOTO }, viewer)).status).toBe(403);
    expect((await choose({ version: 1, photoId: CLIP })).status).toBe(400);
    expect((await choose({ version: 1, photoId: "00000000-0000-4000-8000-000000000009" })).status).toBe(404);
    const done = await choose({ version: 1, photoId: PHOTO });
    expect(done).toMatchObject({ status: 201, body: { post: { coverId: PHOTO, coverName: "mug.jpg", version: 2 } } });
    expect((await choose({ version: 1, photoId: PHOTO })).status).toBe(409);
    expect((await call<{ post: Post }>(coverRoute.DELETE as never, bookkeeper, "DELETE", post.id, { version: "2" })).body.post).toMatchObject({ coverId: null, coverName: null });
  });

  it("MKT39 a customer's no stops a post moving on, and every copy of it", async () => {
    const idea = (await as((tx) => tx.query<{ id: string }>("insert into marketing_ideas (kind, body, said_by, permission, created_by_email) values ('words', 'Best bowl I own', 'A customer', 'named', 'owner@example.com') returning id::text"))).rows[0];
    const post = await make({ title: "Bowl", type: "reel", hook: "Best bowl I own", ideaId: idea.id, plannedOn: today });
    await as((tx) => tx.query("update marketing_ideas set permission = 'no' where id = $1", [idea.id]));
    expect((await call(postRoute.PATCH as never, bookkeeper, "PATCH", post.id, { status: "ready", version: post.version })).body.error).toMatch(/said no/);
    const before = await total();
    for (const sent of [{ channels: ["story"] }, { months: [3] }, { hook: "Another" }]) expect((await press(post.id, sent)).body.error, JSON.stringify(sent)).toMatch(/said no/);
    await expect(run("create_marketing_post", { title: "Sneaky", type: "story", madeFromId: post.id, madeAs: "channel", idempotencyKey: "ai-plan-00001" })).rejects.toThrow(/said no/);
    expect(await total()).toBe(before);
  });

  it("MKT40 puts a post elsewhere once, from either end", async () => {
    const reel = await make({ title: "Oven day", type: "reel", hook: "Ready?", caption: "Out of the oven.", job: "community", socialProof: true });
    await as((tx) => setPostVideo(tx, reel.id, reel.version, { id: CLIP, name: "kiln.mov" }));
    expect((await press(reel.id, { channels: ["story"] }, viewer)).status).toBe(403);
    expect((await press(reel.id, {})).status).toBe(400);
    expect((await press(reel.id, { channels: ["radio"] })).status).toBe(400);
    const first = await press(reel.id, { channels: ["story", "email"] });
    expect(first.status).toBe(201);
    expect(first.body.made.map((one) => [one.type, one.status, one.hook])).toEqual([["story", "drafted", "Ready?"], ["email", "drafted", "Ready?"]]);
    const [story, email] = first.body.made;
    expect(await now(story.id)).toMatchObject({ madeFromId: reel.id, madeAs: "channel", caption: "Out of the oven.", job: "community", socialProof: true, videoId: CLIP, plannedOn: null, toCheck: false });
    expect((await now(email.id)).videoId).toBeNull();
    const before = await total();
    expect((await press(reel.id, { channels: ["story", "email"] })).body).toMatchObject({ made: [], already: [{ id: story.id }, { id: email.id }] });
    // From the story, the reel it came from and its email are there already.
    expect((await press(story.id, { channels: ["reel", "email"] })).body).toMatchObject({ made: [], already: [{ id: reel.id }, { id: email.id }] });
    expect(await total()).toBe(before);
    expect(await again(story.id)).toMatchObject({ from: { id: reel.id, title: "Oven day" }, made: [] });
    expect((await again(reel.id)).made.map((one) => one.id).sort()).toEqual([story.id, email.id].sort());
    await expect(run("create_marketing_post", { title: "Twice", type: "story", madeFromId: reel.id, madeAs: "channel", idempotencyKey: "ai-plan-00002" })).rejects.toThrow(/there already/);
    // Two presses at the same moment still make one.
    const both = await Promise.all([press(reel.id, { channels: ["tiktok"] }), press(reel.id, { channels: ["tiktok"] })]);
    expect(both.flatMap((one) => one.body.made)).toHaveLength(1);
  });

  it("MKT40 refuses words too long for where they're going, and makes nothing", async () => {
    const email = await make({ title: "Long", type: "email", caption: "x".repeat(3000) });
    const before = await total();
    expect((await press(email.id, { channels: ["story"], months: [3] })).body.error).toMatch(/too long for a Story/);
    expect(await total()).toBe(before);
  });

  it("MKT40 plans another go later once, even after its day is moved", async () => {
    const post = await make({ title: "Winter mugs", type: "photo", hook: "Cold?", caption: "Warm hands.", status: "posted", plannedOn: addDays(today, -5) });
    const { made } = (await press(post.id, { months: [3, 12] })).body;
    expect(made.map((one) => [one.status, one.day])).toEqual([["idea", laterDay(post, 3, today)], ["idea", laterDay(post, 12, today)]]);
    const later = await now(made[0].id);
    expect(later).toMatchObject({ madeFromId: post.id, madeAs: "later", hook: "Cold?", caption: "Warm hands.", note: "Same post, small tweaks" });
    await as((tx) => savePost(tx, later.id, { plannedOn: addDays(later.plannedOn!, 9) }));
    expect((await press(post.id, { months: [3] })).body).toMatchObject({ made: [], already: [{ id: later.id }] });
    expect((await again(post.id)).later.map((one) => [one.months, one.post?.id ?? null])).toEqual([[3, later.id], [6, null], [12, made[1].id], [18, null]]);
  });

  it("MKT40 a copy of an AI's unchecked words still needs checking", async () => {
    const { post } = await run<{ post: { postId: string } }>("create_marketing_post", { title: "From AI", type: "reel", caption: "AI words", idempotencyKey: "ai-plan-00003" });
    const { made } = (await press(post.postId, { channels: ["carousel"] })).body;
    expect((await now(made[0].id)).toCheck).toBe(true);
  });

  it("MKT41 tries up to 4 other hooks, and compares their views from Instagram", async () => {
    const reel = await make({ title: "Glaze", type: "reel", hook: "Watch this", caption: "Three coats." });
    const hooks = ["One pot, three coats", "Nobody waits for this", "Blue or green?", "It looks wrong at first"];
    const made: MadeLink[] = [];
    for (const hook of hooks) made.push(...(await press(reel.id, { hook })).body.made);
    expect(made.map((one) => one.hook)).toEqual(hooks);
    expect(await now(made[0].id)).toMatchObject({ type: "reel", trial: true, madeAs: "trial", madeFromId: reel.id, caption: "Three coats." });
    expect((await press(reel.id, { hook: " blue OR green? " })).body).toMatchObject({ made: [], already: [{ id: made[2].id }] });
    // From a trial it's the same reel's.
    expect((await press(made[0].id, { hook: "A fifth" })).status).toBe(409);
    const photo = await make({ title: "Still", type: "photo" });
    expect((await press(photo.id, { hook: "No" })).status).toBe(400);
    expect((await again(photo.id)).trialsLeft).toBe(0);

    await as((tx) => updateOrganisationSettings(tx, { analyticsEnabled: true }));
    const columns = metaTableColumns(metaTable("meta_instagram_posts"));
    const loaded = (id: string, views: string, day: string): Record<string, string> => ({ date: day, posted_at: `${day} 01:00:00`, post_id: id, type: "Reel", caption: id, whole_caption: id, link: `https://www.instagram.com/reel/${id}/`, views });
    const rows = [loaded("g0", "1000", addDays(today, -10)), loaded("g1", "400", addDays(today, -10)), loaded("g2", "50", addDays(today, -1))];
    await replaceTableSet(ORG, "meta_", [{ name: "meta_instagram_posts", columns, rows: rows.map((row) => columns.map((column) => row[column.name] ?? null)) }], "failed");
    for (const [at, id] of [reel.id, made[0].id, made[1].id].entries()) await as((tx) => tx.query("update marketing_posts set status = 'posted', instagram_id = $2, posted_on = $3 where id = $1", [id, `g${at}`, rows[at].date]));
    const seen = await again(made[0].id);
    expect(seen.trials.map((one) => [one.hook, one.status, one.views, one.compared])).toEqual([
      ["Watch this", "posted", 1000, "Most views"],
      [hooks[0], "posted", 400, "40% of the most"],
      [hooks[1], "posted", 50, "Too early to say"],
      [hooks[2], "drafted", null, null],
      [hooks[3], "drafted", null, null],
    ]);
    expect(seen.trialsLeft).toBe(0);
    // MKT39: matched to Instagram, it stays posted.
    expect((await call(postRoute.PATCH as never, bookkeeper, "PATCH", made[0].id, { status: "ready" })).body.error).toMatch(/Undo the match first/);
  });

  it("MKT36 an AI sets what a post is for and what it was made from, but not that it's ready", async () => {
    const from = await make({ title: "First", type: "carousel", hook: "Look" });
    const fields = { title: "Second", type: "photo", job: "conversion", socialProof: true, madeFromId: from.id, madeAs: "channel", idempotencyKey: "ai-plan-00004" };
    const { post } = await run<{ post: Record<string, unknown> }>("create_marketing_post", fields);
    expect(post).toMatchObject({ job: "conversion", socialProof: true, trial: false, madeFromId: from.id, madeAs: "channel" });
    expect((await run<{ posts: Array<Record<string, unknown>> }>("list_marketing_posts", { type: "photo" })).posts.find((one) => one.postId === post.postId)).toMatchObject({ job: "conversion", socialProof: true, madeFromId: from.id });
    await expect(run("update_marketing_post", { postId: post.postId, job: "community", status: "ready" })).rejects.toThrow(/person marks it ready/);
    expect((await run<{ post: Record<string, unknown> }>("update_marketing_post", { postId: post.postId, job: "community" })).post.job).toBe("community");
    const loose = await make({ title: "Loose", type: "story" });
    await expect(run("update_marketing_post", { postId: loose.id, madeFromId: from.id })).rejects.toThrow(/Say both/);
    await expect(run("update_marketing_post", { postId: loose.id, madeFromId: loose.id, madeAs: "later" })).rejects.toThrow(/made from itself/);
    expect((await run<{ post: Record<string, unknown> }>("update_marketing_post", { postId: loose.id, madeFromId: from.id, madeAs: "channel" })).post.madeFromId).toBe(from.id);
    await expect(run("update_marketing_post", { postId: loose.id, madeFromId: String(post.postId), madeAs: "channel" })).rejects.toThrow(/can't be changed/);
  });
});

