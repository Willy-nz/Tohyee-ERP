import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as adRoute from "@/app/api/marketing/ads/[adId]/route";
import * as adsRoute from "@/app/api/marketing/ads/route";
import * as videoRoute from "@/app/api/marketing/ads/[adId]/video/route";
import * as pictureRoute from "@/app/api/marketing/ads/[adId]/picture/route";
import * as copyRoute from "@/app/api/marketing/ads/[adId]/copy/route";
import * as brandRoute from "@/app/api/marketing/brand/route";
import * as campaignRoute from "@/app/api/marketing/campaigns/[campaignId]/route";
import * as campaignsRoute from "@/app/api/marketing/campaigns/route";
import * as settingsRoute from "@/app/api/marketing/settings/route";
import * as viewsRoute from "@/app/api/marketing/views/route";
import { closeAnalytics, replaceTableSet } from "@/lib/analytics/engine";
import { GADS_TABLES, gadsTableColumns } from "@/lib/analytics/google-ads-reports";
import { GA_REPORTS, gaTableColumns } from "@/lib/analytics/google-analytics-reports";
import { metaTable, metaTableColumns } from "@/lib/analytics/meta-reports";
import { TIKTOK_TABLES } from "@/lib/analytics/tiktok-reports";
import { YT_TABLES } from "@/lib/analytics/youtube-reports";
import type { SessionUser } from "@/lib/auth/sessions";
import { campaignReport, listCampaigns, updateCampaign } from "@/lib/crm/campaigns";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import type { ToolFileAnswer } from "@/lib/ai/tools";
import { saveBrand } from "@/lib/organisations/brand";
import { findAiTool } from "@/lib/ai/catalogue";
import { type Ad, listAds, saveAd } from "@/lib/marketing/ads";
import { readCampaignSpend, readMarketingFigures } from "@/lib/marketing/figures";
import { updateOrganisationSettings } from "@/lib/organisation-settings/update";
import { getOrganisationSettings } from "@/lib/organisations/settings";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, params, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "marketing";
const none = undefined as unknown;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

/** A table's rows from what each says by column name; the rest are empty. */
const table = (name: string, columns: Array<{ name: string; type: string }>, rows: Array<Record<string, string>>) => ({ name, columns, rows: rows.map((row) => columns.map((column) => row[column.name] ?? null)) });

describeWithDatabase("Marketing (MKT1-MKT9)", () => {
  let server: TestServer;
  let owner: SessionUser;
  let viewer: SessionUser;
  let root = "";
  let campaignId = "";
  let adId = "";
  const saved = process.env.TOHYEE_ANALYTICS_DIR;
  const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: owner.id, email: owner.email }, work);
  const send = async (who: SessionUser, method: string, where: string, body: Record<string, unknown>) => apiRequest(where, { method, cookie: await sessionCookieFor(who), body: { organisationId: ORG, ...body } });
  const look = async (who: SessionUser, where: string) => apiRequest(`${where}${where.includes("?") ? "&" : "?"}organisationId=${ORG}`, { cookie: await sessionCookieFor(who) });

  beforeAll(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "tohyee-marketing-"));
    process.env.TOHYEE_ANALYTICS_DIR = root;
    server = await startTestServer();
    owner = await createTestUser("owner@example.com", { serverAdmin: true });
    await createTestOrganisation(owner, ORG);
    viewer = await createTestUser("viewer@example.com");
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'viewer')", [ORG, viewer.id]);
  });
  afterAll(async () => {
    await closeAnalytics(ORG);
    if (saved === undefined) delete process.env.TOHYEE_ANALYTICS_DIR;
    else process.env.TOHYEE_ANALYTICS_DIR = saved;
    fs.rmSync(root, { recursive: true, force: true });
    await server?.teardown();
  });

  it("MKT1 is off until an admin turns it on", async () => {
    expect((await campaignsRoute.GET(await look(owner, "/api/marketing/campaigns"), none)).status).toBe(409);
    expect((await settingsRoute.PATCH(await send(viewer, "PATCH", "/api/marketing/settings", { enabled: true }), none)).status).toBe(403);
    expect((await settingsRoute.PATCH(await send(owner, "PATCH", "/api/marketing/settings", { enabled: true }), none)).status).toBe(200);
    expect((await as((tx) => getOrganisationSettings(tx))).marketingEnabled).toBe(true);
  });

  it("MKT2 plans a campaign that's also the CRM's, and only what's sent changes", async () => {
    const made = await campaignsRoute.POST(await send(owner, "POST", "/api/marketing/campaigns", { name: "Mother's Day", goal: "20 orders", audience: "Kit buyers", budget: "300", startDate: "2027-04-19", endDate: "2027-05-09" }), none);
    expect(made.status).toBe(201);
    const { campaign } = await made.json();
    campaignId = campaign.id;
    expect(campaign).toMatchObject({ name: "Mother's Day", status: "planned", goal: "20 orders", audience: "Kit buyers", message: null, budget: "300.00", ads: 0, paid: [] });
    expect((await as((tx) => listCampaigns(tx))).map((entry) => [entry.name, entry.kind])).toEqual([["Mother's Day", "advert"]]);
    const changed = await campaignRoute.PATCH(await send(owner, "PATCH", `/api/marketing/campaigns/${campaignId}`, { message: "Wear their paw print", status: "active" }), params({ campaignId }));
    expect((await changed.json()).campaign).toMatchObject({ goal: "20 orders", message: "Wear their paw print", status: "active", budget: "300.00" });
    // The CRM is off, but the campaign can still be changed; with both off it can't.
    expect((await campaignRoute.PATCH(await send(viewer, "PATCH", `/api/marketing/campaigns/${campaignId}`, { goal: "No" }), params({ campaignId }))).status).toBe(403);
    expect((await as((tx) => campaignReport(tx, campaignId))).leads.sourced).toBe(0);
  });

  it("MKT4 MKT5 makes an ad, and it's only ready when it has what it needs", async () => {
    const made = await (await adsRoute.POST(await send(owner, "POST", "/api/marketing/ads", { name: "Paw post", campaignId, plannedOn: "2027-04-20" }), none)).json();
    adId = made.ad.id;
    expect(made.ad).toMatchObject({ channel: "instagram", format: "square", stage: "idea", campaignName: "Mother's Day", pictureId: null, version: 1 });
    const patch = async (body: Record<string, unknown>, who = owner) => adRoute.PATCH(await send(who, "PATCH", `/api/marketing/ads/${adId}`, body), params({ adId }));
    const early = await patch({ stage: "ready" });
    expect([early.status, (await early.json()).error]).toEqual([400, "Before it's ready it needs a headline and a picture."]);
    const worded = await (await patch({ version: 1, headline: "Always with you", link: "shop.example/paws", colour: "#aabbcc" })).json();
    expect(worded.ad).toMatchObject({ headline: "Always with you", link: "https://shop.example/paws", colour: "#AABBCC", version: 2 });
    expect((await patch({ version: 1, headline: "Older" })).status).toBe(409);
    for (const bad of [{ link: "javascript:alert(1)" }, { colour: "red" }, { format: "huge" }, { plannedOn: "soon" }]) expect((await patch(bad)).status, JSON.stringify(bad)).toBe(400);
    expect((await patch({ headline: "No" }, viewer)).status).toBe(403);
  });

  it("MKT6 keeps one picture for an ad, JPG or PNG", async () => {
    const add = async (name: string, content: Buffer) => {
      const form = new FormData();
      form.set("organisationId", ORG);
      form.set("file", new File([new Uint8Array(content)], name));
      const request = new Request(`http://localhost/api/marketing/ads/${adId}/picture`, { method: "POST", body: form, headers: { cookie: await sessionCookieFor(owner), origin: "http://localhost" } });
      return pictureRoute.POST(request, params({ adId }));
    };
    expect((await add("notes.pdf", Buffer.from("%PDF-1.4\n%%EOF"))).status).toBe(400);
    const first = await (await add("paw.png", PNG)).json();
    const second = await (await add("paw2.png", PNG)).json();
    expect(second.ad.pictureId).not.toBe(first.ad.pictureId);
    expect((await as((tx) => tx.query("select 1 from marketing_ad_pictures"))).rowCount).toBe(1);
    const shown = await pictureRoute.GET(await look(viewer, `/api/marketing/ads/${adId}/picture`), params({ adId }));
    expect([shown.headers.get("content-type"), Buffer.from(await shown.arrayBuffer()).equals(PNG)]).toEqual(["image/png", true]);
    expect((await as((tx) => saveAd(tx, adId, { stage: "ready" }))).stage).toBe("ready");
  });

  it("MKT7 MKT8 MKT9 adds up views and ad spend from what Analytics loaded", async () => {
    const nothing = await (await viewsRoute.GET(await look(viewer, "/api/marketing/views"), none)).json();
    expect(nothing.figures).toMatchObject({ analyticsOn: false, views: [], paid: [] });
    await as((tx) => updateOrganisationSettings(tx, { analyticsEnabled: true }));
    expect((await (await viewsRoute.GET(await look(viewer, "/api/marketing/views?days=7"), none)).json()).figures).toMatchObject({ analyticsOn: true, views: [], days: [] });
    expect((await viewsRoute.GET(await look(viewer, "/api/marketing/views?days=8"), none)).status).toBe(400);

    const meta = (name: string, rows: Array<Record<string, string>>) => table(name, metaTableColumns(metaTable(name)), rows);
    const ads = (date: string, id: string, campaign: string, spend: string, shown: string, clicks: string) => ({ date, campaign_id: id, campaign, currency: "NZD", spend, impressions: shown, clicks: "99", link_clicks: clicks });
    await replaceTableSet(ORG, "meta_", [
      meta("meta_instagram_daily", [{ date: "2027-04-01", views: "5" }, { date: "2027-04-15", views: "100" }, { date: "2027-04-22", views: "30" }, { date: "2027-04-28", views: "120" }, { date: "2027-04-29", views: "999" }]),
      meta("meta_facebook_daily", [{ date: "2027-04-22", views: "40" }]),
      meta("meta_instagram_posts", [{ date: "2027-04-23", caption: "Paw", link: "https://instagram.example/p/1", views: "80", likes: "9" }, { date: "2027-04-24", caption: "Nose", link: "javascript:1", views: "90", likes: "4" }]),
      meta("meta_ads_daily", [ads("2027-04-10", "11", "Old name", "50.10", "1000", "10"), ads("2027-04-25", "11", "Mum sale", "100.20", "2000", "30"), ads("2027-04-25", "12", "Other", "9.99", "10", "0")]),
      meta("meta_ads_by_ad_daily", [{ ...ads("2027-04-25", "11", "Mum sale", "100.20", "900", "30"), ad_id: "a1", ad: "Fern", results: "3.00", result_type: "Purchase" }]),
    ], "failed");
    const google = GADS_TABLES[0];
    await replaceTableSet(ORG, "google_ads_", [table(google.table, gadsTableColumns(google), [{ date: "2027-04-26", campaign_id: "77", campaign: "Search", cost: "20.00", clicks: "5", impressions: "300", currency: "NZD", campaign_type: "Video (YouTube)" }])], "failed");

    const tiktok = TIKTOK_TABLES[0];
    await replaceTableSet(ORG, "tiktok_", [table(tiktok.table, tiktok.columns, [{ date: "2027-04-27", campaign_id: "88", campaign: "Clips", ad_group_id: "8", ad_group: "All", ad_id: "k1", ad: "Bench", currency: "NZD", spend: "6.00", impressions: "200", clicks: "4", conversions: "1", video_views: "150", may_still_change: "true" }])], "failed");
    const website = GA_REPORTS.find((report) => report.table === "google_analytics_daily")!;
    await replaceTableSet(ORG, "google_analytics_", [table(website.table, gaTableColumns(website), [{ date: "2027-04-22", page_views: "55" }])], "failed");
    const video = (name: string, visibility: string, views: string) => ({ date: "2027-04-23", video_id: name, title: name, link: `https://youtube.example/${name}`, visibility, views, likes: "1" });
    await replaceTableSet(ORG, "youtube_", YT_TABLES.map((entry) => table(entry.table, entry.columns, entry.table === "youtube_videos" ? [video("Bench tour", "Public", "70"), video("Draft cut", "Unlisted", "500")] : [{ date: "2027-04-22", views: "12" }])), "failed");

    // 7 days to 28 April (today isn't over): Instagram 30 + 120 = 150 against 100 the 7 days before.
    const figures = await readMarketingFigures(ORG, true, 7, "2027-04-29");
    expect([figures.from, figures.to, figures.days.length]).toEqual(["2027-04-22", "2027-04-28", 7]);
    expect(figures.views).toEqual([
      { source: "instagram", views: 150, before: 100, loadedTo: "2027-04-29" },
      // Loaded only from the 22nd, so there's nothing fair to compare with.
      { source: "facebook", views: 40, before: null, loadedTo: "2027-04-22" },
      { source: "youtube", views: 12, before: null, loadedTo: "2027-04-22" },
      { source: "website", views: 55, before: null, loadedTo: "2027-04-22" },
    ]);
    expect(figures.days[0]).toEqual({ date: "2027-04-22", instagram: 30, facebook: 40, youtube: 12, website: 55 });
    expect(figures.days[1]).toEqual({ date: "2027-04-23" });
    expect(figures.posts.map((post) => [post.words, post.views, post.link])).toEqual([["Nose", 90, null], ["Paw", 80, "https://instagram.example/p/1"], ["Bench tour", 70, "https://youtube.example/Bench tour"]]);
    // By ad for Meta, by campaign for Google; both shown under 1,000 times.
    expect(figures.ads.map((row) => [row.name, row.campaign, row.verdict, row.cost])).toEqual([["Fern", "Mum sale", "early", "3.34"], ["Search", "Video (YouTube)", "early", "4.00"], ["Bench", "Clips", "early", "1.50"]]);
    expect(figures.boost).toEqual([]);
    expect(figures.paid.map((row) => [row.source, row.name, row.spend, row.clicks])).toEqual([["meta", "Mum sale", "100.20", 30], ["google", "Search", "20.00", 5], ["meta", "Other", "9.99", 0], ["tiktok", "Clips", "6.00", 4]]);

    // The campaign's own: 50.10 + 100.20 + 20.00 = 170.30 of 300.00.
    const link = async (id: string, paid: unknown) => campaignRoute.PATCH(await send(owner, "PATCH", `/api/marketing/campaigns/${id}`, { paid }), params({ campaignId: id }));
    expect((await link(campaignId, [{ source: "meta", id: "11" }, { source: "google", id: "77" }])).status).toBe(200);
    const detail = await (await campaignRoute.GET(await look(viewer, `/api/marketing/campaigns/${campaignId}`), params({ campaignId }))).json();
    expect(detail.spend.totals).toEqual([{ currency: "NZD", spend: "170.30", views: 3300, clicks: 45 }]);
    expect(detail.ads).toHaveLength(1);
    // A paid campaign counts once: another campaign can't take it, and the refusal changes nothing.
    const other = (await (await campaignsRoute.POST(await send(owner, "POST", "/api/marketing/campaigns", { name: "Winter" }), none)).json()).campaign.id;
    const refused = await link(other, [{ source: "meta", id: "12" }, { source: "meta", id: "11" }]);
    expect([refused.status, (await refused.json()).error]).toEqual([409, "That paid campaign already counts towards Mother's Day. Untick it there first."]);
    expect((await as((tx) => tx.query("select 1 from marketing_paid_links"))).rowCount).toBe(2);
    expect((await link(campaignId, [{ source: "google", id: "77" }])).status).toBe(200);
    expect((await readCampaignSpend(ORG, true, [{ source: "google", id: "77" }])).totals[0].spend).toBe("20.00");
  });

  it("MKT12 an AI makes an ad to check, can't call it ready, and a retry makes no second one", async () => {
    const context = { role: "bookkeeper", source: "ai-7" } as never;
    const use = (name: string, args: Record<string, unknown>, as2 = context) => as((tx) => findAiTool(name)!.run(tx, args, as2)) as Promise<{ ad: Ad & { adId: string; stillNeeds: string[]; hasPicture: boolean } }>;
    const fields = { name: "From AI", channel: "tiktok", format: "story", layout: "picture", campaignId, idempotencyKey: "ai-ad-0000001" };
    const made = await use("create_marketing_ad", fields);
    expect(made.ad).toMatchObject({ stage: "draft", toCheck: true, stillNeeds: ["a picture"], campaignName: "Mother's Day" });
    expect((await use("create_marketing_ad", fields)).ad.adId).toBe(made.ad.adId);
    const pictured = await use("set_marketing_ad_picture", { adId: made.ad.adId, fileName: "paw.png", contentBase64: PNG.toString("base64") });
    expect(pictured.ad).toMatchObject({ hasPicture: true, stillNeeds: [] });
    await expect(as((tx) => saveAd(tx, made.ad.adId, { stage: "ready" }, { key: "x" }))).rejects.toThrow(/person marks an ad ready/);
    await expect(use("create_marketing_ad", fields, { role: "viewer", source: "ai-7" } as never)).rejects.toThrow(/bookkeepers and up/);
    // A person marks it ready; if the AI changes it after that, it's to check again.
    expect(await as((tx) => saveAd(tx, made.ad.adId, { stage: "ready" }))).toMatchObject({ stage: "ready", toCheck: false });
    expect((await use("update_marketing_ad", { adId: made.ad.adId, body: "New words" })).ad).toMatchObject({ stage: "draft", toCheck: true, body: "New words" });
    // MKT13: moved on the calendar, only its day changes.
    const now = await as((tx) => listAds(tx)).then((all) => all.find((ad) => ad.id === made.ad.adId)!);
    const moved = await adRoute.PATCH(await send(owner, "PATCH", `/api/marketing/ads/${now.id}`, { plannedOn: "2027-04-27", version: now.version }), params({ adId: now.id }));
    expect((await moved.json()).ad).toMatchObject({ plannedOn: "2027-04-27", body: "New words", stage: "draft" });
    expect((await adRoute.PATCH(await send(owner, "PATCH", `/api/marketing/ads/${now.id}`, { plannedOn: null, version: now.version }), params({ adId: now.id }))).status).toBe(409);
    // Moving a ready one isn't changing it, so it stays ready.
    await as((tx) => saveAd(tx, now.id, { stage: "ready" }));
    expect((await use("update_marketing_ad", { adId: now.id, plannedOn: "2027-05-01" })).ad).toMatchObject({ stage: "ready", plannedOn: "2027-05-01", toCheck: false });
    const results = (await as((tx) => findAiTool("get_marketing_results")!.run(tx, { days: 7 }, context))) as { analyticsOn: boolean };
    expect(results.analyticsOn).toBe(true);
  });

  it("MKT12 MKT14 MKT17 an AI sees it all, plans several, copies, and only discards its own", async () => {
    const context = { role: "bookkeeper", source: "ai-7" } as never;
    const use = <T>(name: string, args: Record<string, unknown>) => as((tx) => findAiTool(name)!.run(tx, args, context)) as Promise<T>;
    type Made = { adId: string; name: string; format: string; colour: string; stage: string; hasPicture: boolean; plannedOn: string | null; toCheck: boolean };
    await as((tx) => saveBrand(tx, "#aa3355"));
    expect((await brandRoute.PATCH(await send(viewer, "PATCH", "/api/marketing/brand", { notes: "No" }), none)).status).toBe(403);
    await use("update_marketing_brand", { notes: "Warm and plain." });
    expect((await (await brandRoute.GET(await look(viewer, "/api/marketing/brand"), none)).json()).brand).toEqual({ colour: "#aa3355", notes: "Warm and plain." });

    const batch = { ads: [{ name: "Idea one", channel: "tiktok", stage: "idea", campaignId, plannedOn: "2027-05-02" }, { name: "Search", channel: "google" }], idempotencyKey: "ai-batch-00001" };
    const { ads } = await use<{ ads: Made[] }>("create_marketing_ads", batch);
    expect(ads.map((ad) => [ad.name, ad.format, ad.colour, ad.stage, ad.toCheck])).toEqual([["Idea one", "story", "#AA3355", "idea", true], ["Search", "words", "#AA3355", "draft", true]]);
    expect((await use<{ ads: Made[] }>("create_marketing_ads", batch)).ads.map((ad) => ad.adId)).toEqual(ads.map((ad) => ad.adId));
    // One bad ad and none are made.
    const count = async () => (await as((tx) => listAds(tx))).length;
    const before = await count();
    await expect(use("create_marketing_ads", { ads: [{ name: "Fine", channel: "other" }, { name: "Bad", channel: "radio" }] })).rejects.toThrow(/channel/);
    expect(await count()).toBe(before);

    const { ad } = await use<{ ad: Made }>("create_marketing_ad", { name: "Square", channel: "instagram", headline: "Paws", campaignId, fileName: "paw.png", contentBase64: PNG.toString("base64"), idempotencyKey: "ai-square-0001" });
    expect(ad).toMatchObject({ format: "square", hasPicture: true });
    const copy = { adId: ad.adId, format: "story", idempotencyKey: "ai-copy-00001" };
    const copied = (await use<{ ad: Made }>("copy_marketing_ad", copy)).ad;
    expect(copied).toMatchObject({ name: "Square (copy)", format: "story", hasPicture: true, plannedOn: null });
    expect((await use<{ ad: Made }>("copy_marketing_ad", copy)).ad.adId).toBe(copied.adId);
    const picture = await use<ToolFileAnswer>("get_marketing_ad_picture", { adId: copied.adId });
    expect([picture.file.contentType, picture.file.content.equals(PNG)]).toEqual(["image/png", true]);
    const byHand = (await (await copyRoute.POST(await send(owner, "POST", `/api/marketing/ads/${ad.adId}/copy`, {}), params({ adId: ad.adId }))).json()).ad;
    expect(byHand).toMatchObject({ toCheck: false, stage: "draft", campaignId });
    await expect(use("discard_marketing_ad", { adId: byHand.id })).rejects.toThrow(/person has to remove it/);
    // It shows what it would discard first, and does nothing until it's called again.
    const first = await use<{ preview: boolean; actsOn: { name: string }; confirmHash: string }>("discard_marketing_ad", { adId: copied.adId });
    expect([first.preview, first.actsOn.name, await count()]).toEqual([true, "Square (copy)", before + 3]);
    await use("discard_marketing_ad", { adId: copied.adId, confirmHash: first.confirmHash });
    expect(await count()).toBe(before + 2);

    const overview = await use<{ brand: { notes: string }; campaigns: Array<{ name: string }>; toCheckByAPerson: { count: number } }>("get_marketing_overview", {});
    expect([overview.brand.notes, overview.campaigns.map((one) => one.name).sort(), overview.toCheckByAPerson.count]).toEqual(["Warm and plain.", ["Mother's Day", "Winter"], 3]);
    expect((await use<{ ads: Made[] }>("list_marketing_ads", { toCheck: true, from: "2027-05-01", to: "2027-05-31" })).ads.map((one) => one.name)).toEqual(["Idea one"]);
    // MKT9: 300.00 less Google's 20.00; then Meta's Mum sale, 150.30, as well.
    type Detail = { budgetLeft: string; paidChoices: Array<{ source: string; id: string }>; ads: Made[] };
    expect((await use<Detail>("get_marketing_campaign", { campaignId })).budgetLeft).toBe("280.00");
    await use("update_marketing_campaign", { campaignId, paid: [{ source: "google", id: "77" }, { source: "meta", id: "11" }] });
    expect((await use<Detail>("get_marketing_campaign", { campaignId })).budgetLeft).toBe("129.70");
  });

  it("MKT18 stores private video, checks versions and roles, copies it and returns to draft", async () => {
    const made = await as((tx) => saveAd(tx, null, { name: "Reel", format: "story" }));
    const bytes = new Uint8Array([0,0,0,24,102,116,121,112,105,115,111,109,0,0,0,0,105,115,111,109,109,112,52,50]);
    const upload = async (who: SessionUser, version: number) => {
      const form = new FormData();
      form.set("organisationId", ORG); form.set("version", String(version)); form.set("file", new File([bytes], "reel.mp4"));
      return videoRoute.POST(new Request(`http://localhost/api/marketing/ads/${made.id}/video`, { method: "POST", body: form, headers: { cookie: await sessionCookieFor(who), origin: "http://localhost" } }), params({ adId: made.id }));
    };
    expect((await upload(viewer, made.version)).status).toBe(403);
    const added = await (await upload(owner, made.version)).json();
    expect(added.ad).toMatchObject({ stage: "draft", version: made.version + 1 });
    expect(added.ad.videoId).toBeTruthy();
    expect((await upload(owner, made.version)).status).toBe(409);
    const request = await look(viewer, `/api/marketing/ads/${made.id}/video`);
    request.headers.set("range", "bytes=4-7");
    const shown = await videoRoute.GET(request, params({ adId: made.id }));
    expect(shown.status).toBe(206);
    expect(Array.from(new Uint8Array(await shown.arrayBuffer()))).toEqual([102,116,121,112]);
    const ready = await as((tx) => saveAd(tx, made.id, { stage: "ready", version: added.ad.version }));
    const copied = await (await copyRoute.POST(await send(owner, "POST", `/api/marketing/ads/${made.id}/copy`, {}), params({ adId: made.id }))).json();
    expect(copied.ad.videoId).toBeTruthy();
    expect(copied.ad.videoId).not.toBe(ready.videoId);
    const removed = await videoRoute.DELETE(apiRequest(`/api/marketing/ads/${made.id}/video?organisationId=${ORG}&version=${ready.version}`, { method: "DELETE", cookie: await sessionCookieFor(owner) }), params({ adId: made.id }));
    expect((await removed.json()).ad).toMatchObject({ videoId: null, stage: "draft" });
    expect((await videoRoute.GET(await look(viewer, `/api/marketing/ads/${made.id}/video`), params({ adId: made.id }))).status).toBe(404);
    // An unrelated organisation cannot read the media through its own route context.
    const outsider = await createTestUser("marketing-outsider@example.com");
    expect((await videoRoute.GET(await look(outsider, `/api/marketing/ads/${copied.ad.id}/video`), params({ adId: copied.ad.id }))).status).toBe(403);
    for (const id of [made.id, copied.ad.id]) await adRoute.DELETE(apiRequest(`/api/marketing/ads/${id}?organisationId=${ORG}`, { method: "DELETE", cookie: await sessionCookieFor(owner) }), params({ adId: id }));
    expect((await as((tx) => tx.query("select 1 from marketing_ad_videos where ad_id = $1", [copied.ad.id]))).rowCount).toBe(0);
  });

  it("removing an ad takes its picture; turning Marketing off keeps the rest", async () => {
    const removed = await adRoute.DELETE(apiRequest(`/api/marketing/ads/${adId}?organisationId=${ORG}`, { method: "DELETE", cookie: await sessionCookieFor(owner) }), params({ adId }));
    expect(removed.status).toBe(200);
    expect((await as((tx) => tx.query("select 1 from marketing_ad_pictures where ad_id = $1", [adId]))).rowCount).toBe(0);
    await settingsRoute.PATCH(await send(owner, "PATCH", "/api/marketing/settings", { enabled: false }), none);
    await expect(as((tx) => updateCampaign(tx, campaignId, { name: "No" }))).rejects.toThrow(/so is Marketing/);
    await settingsRoute.PATCH(await send(owner, "PATCH", "/api/marketing/settings", { enabled: true }), none);
    expect((await (await campaignsRoute.GET(await look(viewer, "/api/marketing/campaigns"), none)).json()).campaigns.map((entry: { name: string }) => entry.name).sort()).toEqual(["Mother's Day", "Winter"]);
  });
});
