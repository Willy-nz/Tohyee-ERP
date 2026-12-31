import { afterAll, beforeAll, expect, it } from "vitest";
import * as brandRoute from "@/app/api/marketing/brand/route";
import * as recentRoute from "@/app/api/marketing/posts/recent-captions/route";
import * as settingsRoute from "@/app/api/marketing/settings/route";
import { findAiTool } from "@/lib/ai/catalogue";
import type { SessionUser } from "@/lib/auth/sessions";
import { todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { addDays } from "@/lib/financial-year";
import type { MarketingBrand } from "@/lib/marketing/brand";
import { listPosts, savePost } from "@/lib/marketing/posts";
import type { VoiceEdit } from "@/lib/marketing/voice";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "marketing-voice";
const none = undefined as unknown;
type Card = { postId: string; status: string; caption: string; firstDraft: string | null; toCheck: boolean; version: number; title: string };

describeWithDatabase("The brand's voice, and posts from an AI (MKT22, MKT23)", () => {
  let server: TestServer;
  let owner: SessionUser;
  let viewer: SessionUser;
  const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: owner.id, email: owner.email }, work);
  const run = <T>(name: string, args: Record<string, unknown> = {}, role = "bookkeeper") => as((tx) => findAiTool(name)!.run(tx, args, { role, source: "ai-7" } as never)) as Promise<T>;
  const patch = async (who: SessionUser, body: Record<string, unknown>) => {
    const response = await brandRoute.PATCH(apiRequest("/api/marketing/brand", { method: "PATCH", cookie: await sessionCookieFor(who), body: { organisationId: ORG, ...body } }), none);
    return { status: response.status, body: (await response.json()) as { brand: MarketingBrand; error?: string } };
  };

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("voice-owner@example.com", { serverAdmin: true });
    viewer = await createTestUser("voice-viewer@example.com");
    await createTestOrganisation(owner, ORG);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'viewer')", [ORG, viewer.id]);
    await settingsRoute.PATCH(apiRequest("/api/marketing/settings", { method: "PATCH", cookie: await sessionCookieFor(owner), body: { organisationId: ORG, enabled: true } }), none);
  });
  afterAll(async () => {
    await server?.teardown();
  });

  it("MKT22 saves only the section sent, and refuses a page opened before a change to the same one", async () => {
    expect((await patch(viewer, { sound: "No" })).status).toBe(403);
    expect((await patch(owner, { sound: "Warm and plain.", was: { sound: "" } })).status).toBe(200);
    expect((await patch(owner, { never: "merch\nact now", was: { never: "" } })).body.brand).toMatchObject({ sound: "Warm and plain.", never: "merch\nact now", noHyphens: false });
    const late = await patch(owner, { sound: "Loud.", was: { sound: "" } });
    expect([late.status, late.body.error]).toEqual([409, expect.stringContaining("How I sound")]);
    expect((await patch(owner, { noHyphens: true })).body.brand).toMatchObject({ sound: "Warm and plain.", noHyphens: true });
    expect((await patch(owner, { noHyphens: "yes" })).status).toBe(400);
    expect((await patch(owner, { never: "x".repeat(2001) })).status).toBe(400);
    const history = await as((tx) => tx.query<{ details: Record<string, unknown> }>("select details from audit_events where event_type = 'marketing.brand_changed' order by id"));
    expect(history.rows.map((row) => Object.keys(row.details))).toEqual([["sound"], ["never"], ["noHyphens"]]);
  });

  it("MKT22 an AI reads every section and changes only the ones it gives", async () => {
    await run("update_marketing_brand", { notes: "Studio closed Mondays." });
    await run("update_marketing_brand", { now: "Free delivery until 31 January.", facts: "Bowls from $45." });
    const { brand } = await run<{ brand: Record<string, unknown> }>("get_marketing_overview");
    expect(brand).toEqual({ colour: null, story: null, sound: "Warm and plain.", use: null, never: "merch\nact now", facts: "Bowls from $45.", now: "Free delivery until 31 January.", examples: null, notes: "Studio closed Mondays.", noHyphens: true });
    await run("update_marketing_brand", { now: "" });
    expect((await run<{ brand: MarketingBrand }>("get_marketing_overview")).brand).toMatchObject({ now: null, facts: "Bowls from $45." });
    await expect(run("update_marketing_brand", {})).rejects.toThrow(/at least one section/);
    await expect(run("update_marketing_brand", { notes: "No" }, "viewer")).rejects.toThrow(/bookkeepers and up/);
  });

  it("MKT22 gives other recent captions, not this one, an old one or an empty one", async () => {
    const make = (title: string, fields: Record<string, unknown>) => as((tx) => savePost(tx, null, { title, ...fields }));
    const today = todayIsoDate();
    const mine = await make("Mine", { caption: "This one", plannedOn: today });
    await make("Soon", { caption: "Soon words", plannedOn: addDays(today, 10) });
    await make("Near", { caption: "Near words", plannedOn: addDays(today, -2) });
    await make("Old", { caption: "Old words", plannedOn: addDays(today, -120) });
    await make("Empty", { plannedOn: today });
    const response = await recentRoute.GET(apiRequest(`/api/marketing/posts/recent-captions?organisationId=${ORG}&except=${mine.id}`, { cookie: await sessionCookieFor(viewer) }), none);
    expect((await response.json()).captions.map((one: { title: string; caption: string }) => [one.title, one.caption])).toEqual([["Near", "Near words"], ["Soon", "Soon words"]]);
    expect((await recentRoute.GET(apiRequest(`/api/marketing/posts/recent-captions?organisationId=${ORG}`), none)).status).toBe(401);
  });

  it("MKT23 an AI writes a post to check, can't call it ready, and a retry makes no second one", async () => {
    const fields = { title: "Kiln day", type: "reel", caption: "AI words here", idempotencyKey: "ai-post-000001" };
    const { post } = await run<{ post: Card }>("create_marketing_post", fields);
    expect(post).toMatchObject({ status: "drafted", toCheck: true, firstDraft: "AI words here" });
    expect((await run<{ post: Card }>("create_marketing_post", fields)).post.postId).toBe(post.postId);
    await expect(run("create_marketing_post", { ...fields, status: "ready", idempotencyKey: "ai-post-000002" })).rejects.toThrow(/person marks it ready/);
    await expect(run("update_marketing_post", { postId: post.postId, status: "posted" })).rejects.toThrow(/person marks it ready/);
    await expect(run("create_marketing_post", fields, "viewer")).rejects.toThrow(/bookkeepers and up/);

    // The person changes the words and marks it ready; the AI's change then sends it back.
    const ready = await as((tx) => savePost(tx, post.postId, { caption: "My own words", status: "ready" }));
    await expect(run("update_marketing_post", { postId: post.postId, version: post.version, caption: "Over the top" })).rejects.toThrow(/changed this since/);
    expect((await run<{ post: Card }>("update_marketing_post", { postId: post.postId, version: ready.version, plannedOn: "2027-05-01" })).post.status).toBe("ready");
    expect((await run<{ post: Card }>("update_marketing_post", { postId: post.postId, hook: "New hook" })).post).toMatchObject({ status: "drafted", toCheck: true, caption: "My own words", firstDraft: "AI words here" });
  });

  it("MKT23 an AI plans several at once, all or none, and an idea it writes becomes drafted", async () => {
    const batch = { posts: [{ title: "One", type: "photo" }, { title: "Two", type: "story", plannedOn: "2027-06-01" }], idempotencyKey: "ai-posts-00001" };
    const { posts } = await run<{ posts: Card[] }>("create_marketing_posts", batch);
    expect(posts.map((post) => [post.title, post.status])).toEqual([["One", "idea"], ["Two", "idea"]]);
    expect((await run<{ posts: Card[] }>("create_marketing_posts", batch)).posts.map((post) => post.postId)).toEqual(posts.map((post) => post.postId));
    const count = async () => (await as((tx) => listPosts(tx))).length;
    const before = await count();
    await expect(run("create_marketing_posts", { posts: [{ title: "Fine", type: "reel" }, { title: "Bad", type: "radio" }] })).rejects.toThrow(/type/);
    expect(await count()).toBe(before);
    expect((await run<{ post: Card }>("update_marketing_post", { postId: posts[0].postId, caption: "Some words" })).post).toMatchObject({ status: "drafted", firstDraft: "Some words" });
    expect((await run<{ posts: Card[] }>("list_marketing_posts", { from: "2027-06-01", to: "2027-06-30" })).posts.map((post) => post.title)).toEqual(["Two"]);
    expect((await run<{ post: Card }>("get_marketing_post", { postId: posts[0].postId })).post).toMatchObject({ title: "One", caption: "Some words" });
  });

  it("MKT23 shows how the person changed the AI's words, the ones they approved first", async () => {
    const write = async (title: string) => (await run<{ post: Card }>("create_marketing_post", { title, type: "photo", caption: `${title} from AI`, plannedOn: todayIsoDate() })).post.postId;
    const [posted, drafted, same] = [await write("Posted"), await write("Still going"), await write("Same")];
    await as((tx) => savePost(tx, posted, { caption: "Posted, my way", status: "posted" }));
    await as((tx) => savePost(tx, drafted, { caption: "Half done" }));
    await as((tx) => savePost(tx, same, { status: "ready" }));
    const { edits } = await run<{ edits: VoiceEdit[] }>("get_marketing_voice_edits");
    expect(edits[0]).toEqual({ postId: posted, title: "Posted", type: "photo", status: "posted", approved: true, aiFirstDraft: "Posted from AI", finalCaption: "Posted, my way" });
    expect(edits.find((edit) => edit.postId === drafted)).toMatchObject({ approved: false });
    expect(edits.some((edit) => edit.postId === same)).toBe(false);
    expect((await run<{ edits: VoiceEdit[] }>("get_marketing_voice_edits", { limit: 1 })).edits).toHaveLength(1);
    await expect(run("update_marketing_post", { postId: drafted, caption: "Over the top" })).rejects.toThrow(/send its version/);
    await expect(run("update_marketing_post", { postId: posted, caption: "Again" })).rejects.toThrow(/already been posted/);
    expect(findAiTool("get_marketing_voice_edits")!.description).toMatch(/only after they agree: never save a rule by yourself/);
  });
});
