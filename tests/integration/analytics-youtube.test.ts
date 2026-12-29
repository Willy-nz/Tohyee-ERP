import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as gaCallback from "@/app/api/analytics/google/callback/route";
import * as channelsRoute from "@/app/api/analytics/google/youtube/channels/route";
import * as loadRoute from "@/app/api/analytics/google/youtube/load/route";
import * as youtubeRoute from "@/app/api/analytics/google/youtube/route";
import { closeAnalytics, listTables, queryAnalytics } from "@/lib/analytics/engine";
import { setGoogleSourceRetryDelaysForTests } from "@/lib/analytics/google-source";
import { YT_METRICS } from "@/lib/analytics/youtube-reports";
import { youtube } from "@/lib/analytics/youtube";
import type { SessionUser } from "@/lib/auth/sessions";
import { saveMailSettings } from "@/lib/crm/mail/service";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { setMailFetchForTests } from "@/lib/email/oauth-providers";
import { updateOrganisationSettings } from "@/lib/organisation-settings/update";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "youtube-shop";
const API = "/api/analytics/google/youtube";
const noContext = undefined as unknown;
const DATA_SCOPE = "https://www.googleapis.com/auth/youtube.readonly";
const REPORTS_SCOPE = "https://www.googleapis.com/auth/yt-analytics.readonly";
const FULL = `openid https://www.googleapis.com/auth/userinfo.email ${DATA_SCOPE} ${REPORTS_SCOPE}`;
type Json = Record<string, unknown>;
type Refusal = { path: string; status: number; reason: string; message: string };

/** Examples YT1-YT8 in docs/examples/analytics-sources.md (following common practice, not yet reviewed). Google is a fake; the figures are made up. */
describeWithDatabase("analytics: YouTube", () => {
  let server: TestServer;
  let owner: SessionUser;
  let ownerCookie: string;
  let viewerCookie: string;
  let root: string;
  let granted = FULL;
  let calls: URL[] = [];
  let refuse: Refusal | null = null;
  let videoCount = 60;
  const previousSecret = process.env.TOHYEE_SECRET_KEY;
  const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: owner.id, email: owner.email }, work);
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const videoId = (index: number) => `video-${String(index).padStart(3, "0")}`;
  const publishedAt = (index: number) => new Date(Date.UTC(2026, 0, 1 + index, 20)).toISOString();

  const fake = async (input: string): Promise<Response> => {
    const url = new URL(input);
    calls.push(url);
    if (url.host === "oauth2.googleapis.com" && url.pathname === "/token") return reply({ access_token: "access", refresh_token: "refresh", expires_in: 3600, scope: granted });
    if (url.host === "oauth2.googleapis.com" && url.pathname === "/revoke") return new Response("", { status: 200 });
    if (url.pathname === "/oauth2/v2/userinfo") return reply({ email: "jade@shop.example", verified_email: true });
    if (refuse && url.pathname === refuse.path) return reply({ error: { code: refuse.status, message: refuse.message, errors: [{ domain: "youtube", reason: refuse.reason, message: refuse.message }] } }, refuse.status);
    if (url.host === "youtube.googleapis.com" && url.pathname === "/youtube/v3/channels") {
      const channel = (id: string, title: string, customUrl?: string) => ({ id, snippet: { title, customUrl }, contentDetails: { relatedPlaylists: { uploads: `uploads-${id}` } }, statistics: { videoCount: String(videoCount) } });
      return reply({ items: [channel("UC-one", "Silver Leaf NZ", "@silverleafnz"), channel("UC-two", "Old channel")] });
    }
    if (url.host === "youtube.googleapis.com" && url.pathname === "/youtube/v3/playlistItems") {
      // Oldest first, 50 a page: YouTube doesn't promise an order.
      const start = Number(url.searchParams.get("pageToken") ?? 0);
      const items = Array.from({ length: Math.min(50, videoCount - start) }, (_, index) => ({ contentDetails: { videoId: videoId(start + index), videoPublishedAt: publishedAt(start + index) } }));
      return reply({ items, ...(start + 50 < videoCount ? { nextPageToken: String(start + 50) } : {}) });
    }
    if (url.host === "youtube.googleapis.com" && url.pathname === "/youtube/v3/videos") {
      const ids = url.searchParams.get("id")!.split(",");
      if (ids.length > 50) return reply({ error: { code: 400, message: "Too many ids" } }, 400);
      return reply({
        items: ids.map((id) => {
          const index = Number(id.slice(-3));
          return { id, snippet: { title: `Video ${index}`, publishedAt: publishedAt(index) }, contentDetails: { duration: "PT45S" }, status: { privacyStatus: "public" }, statistics: { viewCount: String(index * 10), likeCount: "2" } };
        }),
      });
    }
    if (url.host === "youtubeanalytics.googleapis.com" && url.pathname === "/v2/reports") {
      return reply({
        kind: "youtubeAnalytics#resultTable",
        columnHeaders: [{ name: "day", columnType: "DIMENSION", dataType: "STRING" }, ...YT_METRICS.map((entry) => ({ name: entry.metric, columnType: "METRIC", dataType: "INTEGER" }))],
        rows: [
          ["2026-12-25", 80, 100, 75, 5, 1, 0, 2, 0],
          ["2026-12-26", 120, 190, 95, 12, 2, 3, 4, 1],
        ],
      });
    }
    return new Response("not found", { status: 404 });
  };

  const send = (method: string, body: Json, cookie = ownerCookie) => apiRequest(API, { method, cookie, body: { organisationId: ORG, ...body } });

  async function signIn(): Promise<{ scope: string; back: URL }> {
    const started = await youtubeRoute.POST(send("POST", {}), noContext);
    const url = new URL(((await started.json()) as { url: string }).url);
    const back = await gaCallback.GET(apiRequest(`/api/analytics/google/callback?state=${encodeURIComponent(url.searchParams.get("state")!)}&code=c`, { cookie: ownerCookie }));
    return { scope: url.searchParams.get("scope")!, back: new URL(back.headers.get("location")!) };
  }

  async function load(): Promise<Json> {
    const answer = await loadRoute.POST(apiRequest(`${API}/load`, { method: "POST", cookie: ownerCookie, body: { organisationId: ORG } }), noContext);
    return ((await answer.json()) as { run: Json }).run;
  }

  const youtubeTables = async () => [...(await listTables(ORG)).keys()].filter((name) => name.startsWith("youtube_")).sort();

  beforeAll(async () => {
    process.env.TOHYEE_SECRET_KEY = "youtube-test-secret-key-0123456789abcdefghijk";
    root = fs.mkdtempSync(path.join(os.tmpdir(), "tohyee-yt-"));
    process.env.TOHYEE_ANALYTICS_DIR = path.join(root, "data");
    server = await startTestServer();
    owner = await createTestUser("yt-owner@example.com", { serverAdmin: true });
    const viewer = await createTestUser("yt-viewer@example.com");
    await createTestOrganisation(owner, ORG);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'viewer')", [ORG, viewer.id]);
    ownerCookie = await sessionCookieFor(owner);
    viewerCookie = await sessionCookieFor(viewer);
    await as((tx) => updateOrganisationSettings(tx, { analyticsEnabled: true }));
    await as((tx) => saveMailSettings(tx, { googleClientId: "g-client.apps.googleusercontent.com", googleClientSecret: "g-secret" }));
    setMailFetchForTests(fake);
    setGoogleSourceRetryDelaysForTests([0, 0, 0]);
  });

  afterAll(async () => {
    setMailFetchForTests(null);
    setGoogleSourceRetryDelaysForTests(null);
    await closeAnalytics(ORG);
    await server?.teardown();
    fs.rmSync(root, { recursive: true, force: true });
    if (previousSecret === undefined) delete process.env.TOHYEE_SECRET_KEY;
    else process.env.TOHYEE_SECRET_KEY = previousSecret;
  });

  it("YT8: a table someone already named youtube_ stops the sign-in, so loading can't replace it", async () => {
    await as((tx) => tx.query("insert into analytics_shaped_tables (name, table_name, base_table, steps, created_by_email, updated_by_email) values ('Mine', 'youtube_mine', 'tohyee_invoices', '[]', 'a@example.com', 'a@example.com')"));
    const refused = await youtubeRoute.POST(send("POST", {}), noContext);
    expect(refused.status).toBe(409);
    expect(((await refused.json()) as { error: string }).error).toContain("youtube_mine");
    await as((tx) => tx.query("delete from analytics_shaped_tables where table_name = 'youtube_mine'"));
  });

  it("YT1: asks for the two read-only permissions, and refuses a sign-in missing either; a viewer can't start it", async () => {
    expect((await youtubeRoute.POST(send("POST", {}, viewerCookie), noContext)).status).toBe(403);
    granted = FULL.replace(` ${REPORTS_SCOPE}`, "");
    const refused = await signIn();
    expect(refused.scope).toBe(FULL);
    expect(refused.back.searchParams.get("youtube")).toBe("error");
    expect(refused.back.searchParams.get("message")).toContain("tick both YouTube boxes");
    expect(await as((tx) => youtube.read(tx))).toBeNull();
    granted = FULL;
    expect((await signIn()).back.search).toBe("?youtube=connected");
    const row = await as((tx) => youtube.read(tx));
    expect(row!.refresh_token_ciphertext).not.toContain("refresh");
  });

  it("YT2: lists the account's own channels and only one of those can be chosen", async () => {
    expect((await loadRoute.POST(apiRequest(`${API}/load`, { method: "POST", cookie: ownerCookie, body: { organisationId: ORG } }), noContext)).status).toBe(409);
    calls = [];
    const listed = await channelsRoute.GET(apiRequest(`${API}/channels?organisationId=${ORG}`, { cookie: ownerCookie }), noContext);
    expect(((await listed.json()) as Json).channels).toEqual([
      { channelId: "UC-two", title: "Old channel", handle: null },
      { channelId: "UC-one", title: "Silver Leaf NZ", handle: "@silverleafnz" },
    ]);
    expect(calls[0].searchParams.get("mine")).toBe("true");
    expect((await youtubeRoute.PATCH(send("PATCH", { channelId: "UC-someone-else" }), noContext)).status).toBe(400);
    expect((await youtubeRoute.PATCH(send("PATCH", { channelId: "UC-one" }), noContext)).status).toBe(200);
    expect(await as((tx) => youtube.loadsNightly(tx))).toBe(true);
  });

  it("YT3-YT5: loads days and every page of videos, and loading again doesn't double them", async () => {
    calls = [];
    for (let time = 0; time < 2; time += 1) {
      expect(await load()).toMatchObject({ status: "ok", sourceName: "YouTube", fileName: "Silver Leaf NZ", rowsLoaded: "62" });
      expect(await youtubeTables()).toEqual(["youtube_daily", "youtube_videos"]);
      expect(await queryAnalytics(ORG, "select date::varchar as date, channel, views::int as views, watch_time_minutes::int as minutes, average_view_seconds::int as seconds, subscribers_gained::int as gained, subscribers_lost::int as lost from youtube_daily order by date")).toEqual([
        { date: "2026-12-25", channel: "Silver Leaf NZ", views: 80, minutes: 100, seconds: 75, gained: 2, lost: 0 },
        { date: "2026-12-26", channel: "Silver Leaf NZ", views: 120, minutes: 190, seconds: 95, gained: 4, lost: 1 },
      ]);
      expect(await queryAnalytics(ORG, "select count(*)::int as n, count(distinct video_id)::int as videos, max(views)::int as most, count(comments)::int as with_comments from youtube_videos")).toEqual([{ n: 60, videos: 60, most: 590, with_comments: 0 }]);
    }
    expect(calls.find((url) => url.host === "youtubeanalytics.googleapis.com")!.searchParams.get("ids")).toBe("channel==UC-one");
    expect(calls.filter((url) => url.pathname.endsWith("/videos"))).toHaveLength(4);
  });

  it("YT6: a refusal keeps the old data and says why", async () => {
    const refusals: Array<[Refusal, string]> = [
      [{ path: "/youtube/v3/videos", status: 403, reason: "quotaExceeded", message: "The request cannot be completed." }, "limit is used up for now"],
      [{ path: "/v2/reports", status: 403, reason: "accessNotConfigured", message: "Access not set up." }, "YouTube Analytics API isn't turned on"],
      [{ path: "/v2/reports", status: 403, reason: "forbidden", message: "Forbidden" }, "may not own that channel"],
      [{ path: "/youtube/v3/channels", status: 401, reason: "youtubeSignupRequired", message: "Unauthorized" }, "has no YouTube channel"],
      [{ path: "/youtube/v3/playlistItems", status: 404, reason: "playlistNotFound", message: "Not found" }, "refused the request (404)"],
    ];
    for (const [refusal, words] of refusals) {
      refuse = refusal;
      const run = await load();
      expect(run.status).toBe("failed");
      expect(String(run.error)).toContain(words);
    }
    expect(await queryAnalytics(ORG, "select (select count(*) from youtube_daily)::int as days, (select count(*) from youtube_videos)::int as videos")).toEqual([{ days: 2, videos: 60 }]);
    // The same missing uploads list on a channel with no videos is no videos.
    videoCount = 0;
    expect(await load()).toMatchObject({ status: "ok", rowsLoaded: "2" });
    refuse = null;
    videoCount = 60;
  });

  it("YT2: choosing another channel drops what was loaded", async () => {
    expect((await youtubeRoute.PATCH(send("PATCH", { channelId: "UC-two" }), noContext)).status).toBe(200);
    expect(await youtubeTables()).toEqual([]);
    expect(await load()).toMatchObject({ status: "ok", fileName: "Old channel" });
  });

  it("YT7: disconnecting deletes the sign-in and tables, and withdraws the sign-in at Google", async () => {
    calls = [];
    expect((await youtubeRoute.DELETE(apiRequest(`${API}?organisationId=${ORG}`, { method: "DELETE", cookie: ownerCookie }), noContext)).status).toBe(200);
    expect(calls.some((url) => url.pathname === "/revoke")).toBe(true);
    expect(await youtubeTables()).toEqual([]);
    expect(await as((tx) => youtube.read(tx))).toBeNull();
  });
});
