import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as videoRoute from "@/app/api/marketing/ads/[adId]/video/route";
import * as settingsRoute from "@/app/api/marketing/settings/route";
import * as fileRoute from "@/app/api/work-photos/[fileId]/route";
import * as linkRoute from "@/app/api/work-photos/link/route";
import { findAiTool } from "@/lib/ai/catalogue";
import type { SessionUser } from "@/lib/auth/sessions";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { type Ad, copyAd, saveAd } from "@/lib/marketing/ads";
import { getPost, savePost } from "@/lib/marketing/posts";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, params, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "marketing-video";
const KEY = `booboo_work_${"v".repeat(43)}`;
const CLIP = "00000000-0000-4000-8000-000000000001";
const PHOTO = "00000000-0000-4000-8000-000000000002";
const GONE = "00000000-0000-4000-8000-000000000009";
const FILES: Record<string, { name: string; type: string }> = { [CLIP]: { name: "polishing.mov", type: "video/quicktime" }, [PHOTO]: { name: "ring.jpg", type: "image/jpeg" } };

describeWithDatabase("A video in an ad, from BooBooHome (MKT18)", () => {
  const context = { role: "bookkeeper", source: "ai-7" } as never;
  let server: TestServer;
  let home: Server;
  let owner: SessionUser;
  let viewer: SessionUser;
  let ad: Ad;
  const asked: Array<string | undefined> = [];
  const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: owner.id, email: owner.email }, work);
  const choose = async (who: SessionUser, photoId: string, version: number) => {
    const response = await videoRoute.POST(apiRequest(`/api/marketing/ads/${ad.id}/video`, { method: "POST", cookie: await sessionCookieFor(who), body: { organisationId: ORG, version, photoId } }), params({ adId: ad.id }));
    return { status: response.status, body: (await response.json()) as { ad: Ad; error?: string } };
  };

  beforeAll(async () => {
    process.env.TOHYEE_SECRET_KEY ??= "marketing-video-test-secret-key-32-characters";
    home = createServer((request, response) => {
      if (request.headers.authorization !== `Bearer ${KEY}`) return void response.writeHead(401).end("{}");
      const where = new URL(request.url ?? "", "http://home").pathname;
      if (where === "/api/work/v1/list") return void response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ items: [], more: null, problem: null }));
      const file = FILES[/^\/api\/work\/v1\/([0-9a-f-]{36})\/original$/.exec(where)?.[1] ?? ""];
      if (!file) return void response.writeHead(404).end("{}");
      asked.push(request.headers.range);
      response.writeHead(206, { "content-type": file.type, "content-range": "bytes 0-0/48000000", "content-disposition": `attachment; filename*=UTF-8''${file.name}` }).end("x");
    });
    await new Promise<void>((done) => home.listen(0, "127.0.0.1", done));
    server = await startTestServer();
    owner = await createTestUser("video-owner@example.com", { serverAdmin: true });
    viewer = await createTestUser("video-viewer@example.com");
    await createTestOrganisation(owner, ORG);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'viewer')", [ORG, viewer.id]);
    await settingsRoute.PATCH(apiRequest("/api/marketing/settings", { method: "PATCH", cookie: await sessionCookieFor(owner), body: { organisationId: ORG, enabled: true } }), undefined as unknown);
    ad = await as((tx) => saveAd(tx, null, { name: "Reel", format: "story", layout: "plain", headline: "Nose boops", stage: "ready" }));
  });
  afterAll(async () => {
    home?.closeAllConnections();
    home?.close();
    await server?.teardown();
  });

  it("needs a linked BooBooHome", async () => {
    expect((await choose(owner, CLIP, ad.version)).status).toBe(409);
    const address = `http://localhost:${(home.address() as AddressInfo).port}`;
    expect((await linkRoute.POST(apiRequest("/api/work-photos/link", { method: "POST", cookie: await sessionCookieFor(owner), body: { organisationId: ORG, address, key: KEY } }), undefined as unknown)).status).toBe(201);
  });

  it("refuses a viewer, a photo, a clip that's gone and an old page", async () => {
    expect((await choose(viewer, CLIP, ad.version)).status).toBe(403);
    expect(await choose(owner, PHOTO, ad.version)).toMatchObject({ status: 400, body: { error: expect.stringContaining("Choose a video") } });
    expect((await choose(owner, GONE, ad.version)).status).toBe(404);
    expect((await choose(owner, "../list", ad.version)).status).toBe(404);
    expect((await choose(owner, CLIP, ad.version + 1)).status).toBe(409);
  });

  it("keeps which clip it is, not the clip, and sends a ready ad back to being made", async () => {
    asked.length = 0;
    const { status, body } = await choose(owner, CLIP, ad.version);
    expect(status).toBe(201);
    expect(body.ad).toMatchObject({ videoId: CLIP, videoName: "polishing.mov", stage: "draft", version: ad.version + 1 });
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.every((range) => range === "bytes=0-0")).toBe(true);
    ad = body.ad;
    const played = await fileRoute.GET(apiRequest(`/api/work-photos/${CLIP}?organisationId=${ORG}&size=original`, { cookie: await sessionCookieFor(viewer) }), params({ fileId: CLIP }));
    expect(played.headers.get("content-type")).toBe("video/quicktime");
    await played.body?.cancel();
  });

  it("needs no picture or headline, tells the AI its name, and copies with the ad", async () => {
    ad = await as((tx) => saveAd(tx, ad.id, { version: ad.version, headline: "", layout: "photo", stage: "ready" }));
    expect(ad).toMatchObject({ stage: "ready", videoId: CLIP });
    const listed = (await as((tx) => findAiTool("list_marketing_ads")!.run(tx, {}, context))) as { ads: Array<Record<string, unknown>> };
    expect(listed.ads.find((one) => one.adId === ad.id)).toMatchObject({ video: "polishing.mov", stillNeeds: [] });
    expect(await as((tx) => copyAd(tx, ad.id, {}))).toMatchObject({ name: "Reel (copy)", videoId: CLIP, videoName: "polishing.mov", stage: "draft" });
  });

  it("MKT28 an AI puts a finished video on a post or an ad, for the person to check", async () => {
    const run = (work: (tx: OrgTx) => Promise<unknown>) => as(work);
    const put = (args: Record<string, unknown>) => findAiTool("set_marketing_video")!.runSteps!(run as never, args, context) as Promise<Record<string, unknown>>;
    const post = await as((tx) => savePost(tx, null, { type: "reel", title: "Oven day", status: "scheduled" }));
    expect(await put({ postId: post.id, workPhotoId: CLIP })).toMatchObject({ postId: post.id, video: "polishing.mov", toCheck: true });
    expect(await as((tx) => getPost(tx, post.id))).toMatchObject({ status: "drafted", videoId: CLIP });
    const other = await as((tx) => saveAd(tx, null, { name: "Mugs" }));
    expect(await put({ adId: other.id, workPhotoId: CLIP })).toMatchObject({ adId: other.id, toCheck: true });
    await expect(put({ adId: other.id, postId: post.id, workPhotoId: CLIP })).rejects.toThrow(/one of/);
    await expect(put({ postId: post.id, workPhotoId: PHOTO })).rejects.toThrow(/Choose a video/);
    await expect(put({ postId: post.id, workPhotoId: GONE })).rejects.toThrow(/Work folder/);
    await as((tx) => savePost(tx, post.id, { status: "posted" }));
    await expect(put({ postId: post.id, workPhotoId: CLIP })).rejects.toThrow(/already been posted/);
  });

  it("taking it off leaves the ad needing a picture again", async () => {
    const remove = async (who: SessionUser, version: number) => videoRoute.DELETE(apiRequest(`/api/marketing/ads/${ad.id}/video?organisationId=${ORG}&version=${version}`, { method: "DELETE", cookie: await sessionCookieFor(who) }), params({ adId: ad.id }));
    expect((await remove(viewer, ad.version)).status).toBe(403);
    expect((await remove(owner, ad.version - 1)).status).toBe(409);
    expect(((await (await remove(owner, ad.version)).json()) as { ad: Ad }).ad).toMatchObject({ videoId: null, videoName: null, stage: "draft" });
  });
});
