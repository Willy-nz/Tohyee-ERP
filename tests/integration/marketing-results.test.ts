import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as matchRoute from "@/app/api/marketing/posts/[postId]/match/route";
import * as suggestedRoute from "@/app/api/marketing/posts/suggested/route";
import * as resultsRoute from "@/app/api/marketing/posts/[postId]/results/route";
import { findAiTool } from "@/lib/ai/catalogue";
import { closeAnalytics, replaceTableSet } from "@/lib/analytics/engine";
import { metaTable, metaTableColumns } from "@/lib/analytics/meta-reports";
import type { SessionUser } from "@/lib/auth/sessions";
import { todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { readMarketingFigures } from "@/lib/marketing/figures";
import { matchSurePosts, type PostResult } from "@/lib/marketing/post-results";
import { getPost, type Post, savePost } from "@/lib/marketing/posts";
import { updateOrganisationSettings } from "@/lib/organisation-settings/update";
import { setMarketingEnabled } from "@/lib/organisations/marketing-switch";
import { getOrganisation, type OrganisationRecord } from "@/lib/organisations/registry";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, params, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "marketing-results";
const today = todayIsoDate();
const shift = (days: number) => new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
/** 9pm UTC two days ago: yesterday morning in New Zealand, two days ago in Meta's Pacific days. */
const NIGHT = `${shift(-2)} 21:00:00`;
const BOOTS = "Three ways to keep your winter boots dry this season";
const SOCKS = "Wool socks are back in every colour we make";

describeWithDatabase("Marketing: posted cards and boosted posts (MKT24, MKT27)", () => {
  let server: TestServer;
  let owner: SessionUser;
  let viewer: SessionUser;
  let organisation: OrganisationRecord;
  let root = "";
  const saved = process.env.TOHYEE_ANALYTICS_DIR;
  const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: owner.id, email: owner.email }, work);
  const make = (fields: Record<string, unknown>) => as((tx) => savePost(tx, null, fields));
  const now = (id: string) => as((tx) => getPost(tx, id));
  const result = async (id: string): Promise<PostResult> => (await (await resultsRoute.GET(apiRequest(`/api/marketing/posts/${id}/results?organisationId=${ORG}`, { cookie: await sessionCookieFor(viewer) }), params({ postId: id }))).json()).result;
  const answer = async (id: string, body: Record<string, unknown>, who = owner) => matchRoute.POST(apiRequest(`/api/marketing/posts/${id}/match`, { method: "POST", cookie: await sessionCookieFor(who), body: { organisationId: ORG, ...body } }), params({ postId: id }));
  const undo = async (id: string, who = owner) => matchRoute.DELETE(apiRequest(`/api/marketing/posts/${id}/match?organisationId=${ORG}`, { method: "DELETE", cookie: await sessionCookieFor(who) }), params({ postId: id }));
  const events = (id: string) => as(async (tx) => (await tx.query<{ type: string; who: string; by: string | null }>("select event_type as type, actor_email as who, details->>'by' as by from audit_events where entity_type = 'marketing_post' and entity_id = $1 order by id", [id])).rows);

  const load = (withBoosts: boolean) => {
    const table = (name: string, rows: Array<Record<string, string>>) => {
      const columns = metaTableColumns(metaTable(name));
      return { name, columns, rows: rows.map((row) => columns.map((column) => row[column.name] ?? null)) };
    };
    const post = (id: string, words: string, views: string, more: Record<string, string> = {}) => ({ date: shift(-10), posted_at: `${shift(-10)} 01:00:00`, post_id: id, type: "Reel", caption: words.slice(0, 300), whole_caption: words, link: `https://www.instagram.com/reel/${id}/`, views, likes: String(Number(views) / 10), comments: "2", saves: "3", shares: "4", reach: "80", ...more });
    const ad = (id: string, spend: string, shown: string) => ({ date: shift(-5), campaign_id: "1", campaign: "Boosts", ad_id: id, ad: `Ad ${id}`, currency: "NZD", spend, impressions: shown, link_clicks: "5", reach: "9" });
    return replaceTableSet(ORG, "meta_", [
      table("meta_instagram_posts", [
        post("boots", `${BOOTS}\n\n#boots #winter`, "300", { date: shift(-2), posted_at: NIGHT }),
        post("socks", "All our new wool socks have landed", "150", { type: "Photo" }),
        ...["u1", "u2", "u3", "u4"].map((id) => post(id, `Plain ${id}`, "100")),
        post("big", "Paid for this one", "9000"),
        post("bylink", "Known by its link", "5000"),
      ]),
      table("meta_ads_by_ad_daily", [ad("1", "10.10", "1000"), { ...ad("1", "9.90", "500"), date: shift(-4) }, ad("2", "5.00", "200"), ad("3", "7.00", "70")]),
      ...(withBoosts
        ? [table("meta_ads_posts", [
            { date: today, ad_id: "1", post_id: "big", ad_post_id: "other", reach: "900" },
            { date: today, ad_id: "2", post_id: "big", reach: "150" },
            { date: today, ad_id: "3", ad_post_id: "unknown", link: "https://www.instagram.com/p/bylink/", reach: "60" },
            // Never shown.
            { date: today, ad_id: "4", post_id: "u1" },
          ])]
        : []),
    ], "failed");
  };

  beforeAll(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "tohyee-marketing-results-"));
    process.env.TOHYEE_ANALYTICS_DIR = root;
    server = await startTestServer();
    owner = await createTestUser("results-owner@example.com", { serverAdmin: true });
    viewer = await createTestUser("results-viewer@example.com");
    await createTestOrganisation(owner, ORG);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'viewer')", [ORG, viewer.id]);
    organisation = (await getOrganisation(ORG))!;
    await as((tx) => setMarketingEnabled(tx, true));
  });
  afterAll(async () => {
    await closeAnalytics(ORG);
    if (saved === undefined) delete process.env.TOHYEE_ANALYTICS_DIR;
    else process.env.TOHYEE_ANALYTICS_DIR = saved;
    fs.rmSync(root, { recursive: true, force: true });
    await server?.teardown();
  });

  let boots: Post;
  let socks: Post;

  it("MKT24 says when Analytics is off, nothing's connected, or a person marks it", async () => {
    boots = await make({ title: "Boots", type: "reel", caption: BOOTS, status: "scheduled", plannedOn: shift(-1) });
    socks = await make({ title: "Socks", type: "photo", caption: SOCKS, status: "ready", plannedOn: shift(-10) });
    expect(await result(boots.id)).toEqual({ state: "analytics-off" });
    await as((tx) => updateOrganisationSettings(tx, { analyticsEnabled: true }));
    expect(await result(boots.id)).toEqual({ state: "not-connected" });
    expect(await matchSurePosts(organisation)).toBe(0);
    const story = await make({ title: "Story", type: "story", caption: BOOTS });
    expect(await result(story.id)).toEqual({ state: "by-hand" });
  });

  it("MKT24 links the one it's sure of as Tohyee, on the New Zealand day, and asks about the other", async () => {
    // Cards made before their posts went up.
    await as((tx) => tx.query("update marketing_posts set created_at = now() - interval '30 days'"));
    await load(true);
    expect(await result(boots.id)).toMatchObject({ state: "suggested", sure: true, found: { id: "boots" } });
    expect((await now(boots.id)).instagramId).toBeNull();
    expect((await answer(boots.id, {}, viewer)).status).toBe(403);
    expect((await (await answer(boots.id, {})).json()).post).toMatchObject({ instagramId: "boots", status: "posted", postedOn: shift(-1), version: boots.version + 1 });
    expect((await events(boots.id)).at(-1)).toEqual({ type: "marketing.post_matched", who: "marketing-matcher@tohyee", by: "tohyee" });
    expect(await matchSurePosts(organisation)).toBe(0);
    expect(await now(socks.id)).toMatchObject({ instagramId: null, status: "ready" });
    expect(await result(socks.id)).toMatchObject({ state: "suggested", sure: false, found: { id: "socks" } });
  });

  it("MKT24 no is remembered, yes links it, and one post is never two cards'", async () => {
    expect((await answer(socks.id, { instagramId: "socks", yes: false }, viewer)).status).toBe(403);
    expect((await answer(socks.id, { instagramId: "nope", yes: true })).status).toBe(404);
    expect((await answer(socks.id, { instagramId: "boots", yes: true })).status).toBe(400);
    expect((await answer(socks.id, { instagramId: "socks", yes: false })).status).toBe(200);
    expect(await result(socks.id)).toEqual({ state: "waiting" });
    // Changing their mind.
    expect((await (await answer(socks.id, { instagramId: "socks", yes: true })).json()).post).toMatchObject({ instagramId: "socks", status: "posted", postedOn: shift(-10) });
    expect((await events(socks.id)).at(-1)).toEqual({ type: "marketing.post_matched", who: owner.email, by: "person" });
    const again = await make({ title: "Boots again", type: "reel", caption: BOOTS, plannedOn: shift(-1) });
    const refused = await answer(again.id, { instagramId: "boots", yes: true });
    expect([refused.status, (await refused.json()).error]).toEqual([409, "That post is already matched to Boots. Undo that first."]);
    await as((tx) => tx.query("delete from marketing_posts where id = $1", [again.id]));
  });

  it("MKT24 a changed card isn't answered for, one to ask about is listed, and a pasted link settles it", async () => {
    const card = await make({ title: "Plain", type: "carousel", caption: "Something else", status: "ready", plannedOn: shift(-40) });
    const suggested = async () => (await (await suggestedRoute.GET(apiRequest(`/api/marketing/posts/suggested?organisationId=${ORG}`, { cookie: await sessionCookieFor(viewer) }), params({}))).json()).postIds;
    expect(await suggested()).toEqual([]);
    const photo = await as((tx) => savePost(tx, card.id, { type: "reel", caption: "Plain u1" }));
    expect(await suggested()).toEqual([card.id]);
    expect((await answer(card.id, { instagramId: "u1", yes: true, version: card.version })).status).toBe(409);
    const link = "https://www.instagram.com/p/u2/?igsh=abc";
    expect((await answer(card.id, { link, version: card.version })).status).toBe(409);
    expect((await answer(card.id, { link: "https://example.com/p/u2/" })).status).toBe(400);
    expect((await answer(card.id, { link: "https://www.instagram.com/p/gone/" })).status).toBe(404);
    expect((await answer(card.id, { link }, viewer)).status).toBe(403);
    // Planned as a photo, put up as a reel.
    await as((tx) => savePost(tx, card.id, { type: "photo", version: photo.version }));
    expect((await (await answer(card.id, { link })).json()).post).toMatchObject({ type: "reel", instagramId: "u2", status: "posted", postedOn: shift(-10) });
    await as((tx) => tx.query("delete from marketing_posts where id = $1", [card.id]));
  });

  it("MKT24 undoing puts the card back, and Tohyee doesn't match it again", async () => {
    expect((await undo(boots.id, viewer)).status).toBe(403);
    expect((await (await undo(boots.id)).json()).post).toMatchObject({ instagramId: null, status: "scheduled", postedOn: null });
    expect((await undo(boots.id)).status).toBe(409);
    expect(await matchSurePosts(organisation)).toBe(0);
    expect((await now(boots.id)).instagramId).toBeNull();
    expect((await (await answer(boots.id, { instagramId: "boots", yes: true })).json()).post.instagramId).toBe("boots");
  });

  it("MKT27 shows how it did against the usual, without boosted posts", async () => {
    // Reels not boosted: 100, 100, 100, 100 and 300. The boosted 9000 and 5000 are left out.
    expect(await result(boots.id)).toMatchObject({ state: "matched", usual: 100, found: { reach: 80, views: 300, likes: 30, comments: 2, saves: 3, shares: 4, postedOn: shift(-1), link: "https://www.instagram.com/reel/boots/", boosted: null } });
    // One photo isn't enough to say.
    expect(await result(socks.id)).toMatchObject({ state: "matched", usual: null });
  });

  it("MKT27 splits boosted posts from the rest, and never picks one to boost", async () => {
    const figures = await readMarketingFigures(ORG, true, 28);
    // Two ads: 20.00 + 5.00, shown 1,700 times. Their reach can't be added.
    expect(figures.boostedPosts.map((post) => [post.words, post.boosted])).toEqual([
      ["Paid for this one", { ads: 2, spend: [{ currency: "NZD", amount: "25.00" }], shown: 1700, reach: null }],
      ["Known by its link", { ads: 1, spend: [{ currency: "NZD", amount: "7.00" }], shown: 70, reach: 60 }],
    ]);
    // u1's ad was never shown, so Tohyee doesn't say either way.
    expect(figures.notBoostedPosts.map((post) => post.words.split("\n")[0].slice(0, 8)).sort()).toEqual(["All our ", "Plain u2", "Plain u3", "Plain u4", "Three wa"]);
    expect(figures.boost.map((post) => [post.views, post.timesUsual])).toEqual([[300, "3.0"], [150, "1.5"]]);
    // Before a load has said which were boosted, it doesn't guess.
    await load(false);
    const unknown = await readMarketingFigures(ORG, true, 28);
    expect([unknown.boostedPosts, unknown.notBoostedPosts, unknown.posts.length]).toEqual([[], [], 8]);
    expect(unknown.posts.every((post) => post.boosted === undefined)).toBe(true);
    await load(true);
  });

  it("MKT27 an AI gets the split and the matched cards", async () => {
    const context = { role: "viewer", source: "ai-1" } as never;
    const answered = (await as((tx) => findAiTool("get_marketing_results")!.run(tx, { days: 28 }, context))) as { boostedPosts: unknown[]; matchedCards: Array<Record<string, unknown>> };
    expect(answered.boostedPosts).toHaveLength(2);
    expect(answered.matchedCards).toMatchObject([{ cardId: boots.id, title: "Boots", views: 300, usualViews: 100, boosted: null }, { cardId: socks.id, title: "Socks", usualViews: null }]);
  });

  it("MKT24 matches nothing while Marketing is off", async () => {
    await as((tx) => tx.query("update marketing_posts set instagram_id = null, status = 'ready', posted_on = null, not_instagram_ids = '{}'"));
    await as((tx) => setMarketingEnabled(tx, false));
    expect(await matchSurePosts(organisation)).toBe(0);
    await as((tx) => setMarketingEnabled(tx, true));
    expect(await matchSurePosts(organisation)).toBe(1);
  });
});
