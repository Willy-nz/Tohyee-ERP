import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as accountsRoute from "@/app/api/analytics/tiktok/accounts/route";
import * as appRoute from "@/app/api/analytics/tiktok/app/route";
import * as callbackRoute from "@/app/api/analytics/tiktok/callback/route";
import * as checkRoute from "@/app/api/analytics/tiktok/check/route";
import * as loadRoute from "@/app/api/analytics/tiktok/load/route";
import * as tiktokRoute from "@/app/api/analytics/tiktok/route";
import * as sourcesRoute from "@/app/api/analytics/sources/route";
import { closeAnalytics, queryAnalytics } from "@/lib/analytics/engine";
import { runDueLoads } from "@/lib/analytics/scheduler";
import { recentLoads } from "@/lib/analytics/sources";
import { checkTikTokSetup, disconnectTikTok, refreshTikTok, setTikTokRetryDelaysForTests, tiktokLoadsNightly } from "@/lib/analytics/tiktok";
import type { SessionUser } from "@/lib/auth/sessions";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { setMailFetchForTests } from "@/lib/email/oauth-providers";
import { updateOrganisationSettings } from "@/lib/organisation-settings/update";
import { getOrganisation, type OrganisationRecord } from "@/lib/organisations/registry";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "tiktok-ads";
const noContext = undefined as unknown;
const APP_ID = "7000000000000000001";
const SECRET = "0123456789abcdef0123456789abcdef01234567";
const ACCOUNT = "6900000000000000001";
const OTHER = "6900000000000000002";
/** 9am 1 November 2026 in New Zealand, still 31 October in UTC. */
const NOW = new Date("2026-10-31T20:00:00Z");
const NEXT_DAY = new Date("2026-11-01T20:00:00Z");
const nextDay = (value: string) => new Date(Date.parse(`${value}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** Examples TTK1-TTK9 in docs/examples/analytics-sources.md (following common practice, not yet reviewed). TikTok is a fake throughout. */
describeWithDatabase("analytics: TikTok ads", () => {
  let server: TestServer;
  let owner: SessionUser;
  let viewer: SessionUser;
  let ownerCookie: string;
  let viewerCookie: string;
  let root: string;
  let organisation: OrganisationRecord;
  let calls: Array<{ url: URL; method: string; body: Record<string, unknown> | null; token: string | null }> = [];
  let scope = [4, 100];
  let shared = [ACCOUNT, OTHER];
  let token = "tiktok-token-1";
  let late = false;
  /** Answers to give before the usual ones, matched by path. */
  let failures: Array<{ path: RegExp; reply: () => Response }> = [];
  const previousSecret = process.env.TOHYEE_SECRET_KEY;
  const as = <T>(user: SessionUser, work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: user.id, email: user.email }, work);
  const actor = () => ({ userId: owner.id, email: owner.email });
  // As TikTok does: HTTP 200, whatever the code.
  const ok = (data: unknown) => new Response(JSON.stringify({ code: 0, message: "OK", request_id: "r1", data }), { status: 200 });
  const refuse = (code: number, message: string) => new Response(JSON.stringify({ code, message, request_id: "r1", data: {} }), { status: 200 });
  const asked = (pattern: RegExp) => calls.filter((call) => pattern.test(call.url.pathname));

  const fake = async (input: string, init?: RequestInit): Promise<Response> => {
    const url = new URL(input);
    const headers = new Headers(init?.headers);
    const body = typeof init?.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : null;
    calls.push({ url, method: init?.method ?? "GET", body, token: headers.get("access-token") });
    if (url.host !== "business-api.tiktok.com") return new Response("not found", { status: 404 });
    const failure = failures.find((entry) => entry.path.test(url.pathname));
    if (failure) {
      failures = failures.filter((entry) => entry !== failure);
      return failure.reply();
    }
    const p = url.pathname.replace("/open_api/v1.3", "");
    const q = url.searchParams;
    if (p === "/oauth2/access_token/") {
      if (body?.secret !== SECRET || body?.app_id !== APP_ID) return refuse(40002, "Invalid app_id or secret");
      return ok({ access_token: token, advertiser_ids: shared, scope });
    }
    if (p === "/oauth2/revoke_token/") return ok({ app_id: APP_ID, advertiser_ids: shared });
    if (headers.get("access-token") !== token) return refuse(40105, "Access token is incorrect or has been revoked.");
    if (p === "/oauth2/advertiser/get/") return ok({ list: shared.map((id) => ({ advertiser_id: id, advertiser_name: `Account ${id}` })) });
    if (p === "/advertiser/info/") {
      return ok({
        list: (JSON.parse(q.get("advertiser_ids")!) as string[]).map((id) =>
          id === ACCOUNT
            ? { advertiser_id: id, name: "Silver Leaf ads", currency: "NZD", timezone: "Etc/GMT-12", display_timezone: "Pacific/Auckland", status: "STATUS_ENABLE" }
            : { advertiser_id: id, name: "Old account", currency: "AUD", timezone: "Australia/Sydney", status: "STATUS_DISABLE" },
        ),
      });
    }
    if (p === "/report/integrated/get/") {
      const from = q.get("start_date")!;
      const to = q.get("end_date")!;
      if ((Date.parse(to) - Date.parse(from)) / 86_400_000 >= 30) return refuse(40002, "The time range cannot exceed 30 days");
      const list: unknown[] = [];
      for (let d = from; d <= to; d = nextDay(d)) {
        if (d < "2026-10-28") continue;
        const names = { campaign_id: "1800000000000000001", campaign_name: "Spring fern prints", adgroup_id: "1800000000000000002", adgroup_name: "Dunedin", currency: "NZD" };
        const conversion = late && d === "2026-10-30" ? "4" : "3";
        list.push({ dimensions: { ad_id: "1800000000000000003", stat_time_day: `${d} 00:00:00` }, metrics: { ...names, ad_name: "Ring video", spend: "12.34", impressions: "2150", clicks: "41", conversion, video_play_actions: "1900" } });
        list.push({ dimensions: { ad_id: "1800000000000000004", stat_time_day: `${d} 00:00:00` }, metrics: { ...names, ad_name: "Gift guide", spend: "5.5", impressions: "800", clicks: "9", conversion: "0", video_play_actions: "-" } });
        // An ad that isn't running still comes back, all zeros.
        list.push({ dimensions: { ad_id: "1800000000000000005", stat_time_day: `${d} 00:00:00` }, metrics: { ...names, ad_name: "Paused", spend: "0.00", impressions: "0", clicks: "0", conversion: "0", video_play_actions: "0" } });
      }
      // Two pages when there's anything.
      const half = Math.ceil(list.length / 2);
      const page = Number(q.get("page"));
      return ok({ list: page === 1 ? list.slice(0, half) : list.slice(half), page_info: { page, page_size: 1000, total_number: list.length, total_page: list.length ? 2 : 1 } });
    }
    return refuse(40002, `Unknown path ${p}`);
  };

  beforeAll(async () => {
    process.env.TOHYEE_SECRET_KEY = "tiktok-test-secret-key-0123456789abcdef-01";
    root = fs.mkdtempSync(path.join(os.tmpdir(), "tohyee-tiktok-"));
    process.env.TOHYEE_ANALYTICS_DIR = path.join(root, "data");
    server = await startTestServer();
    owner = await createTestUser("tiktok-owner@example.com", { serverAdmin: true });
    viewer = await createTestUser("tiktok-viewer@example.com");
    await createTestOrganisation(owner, ORG);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'viewer')", [ORG, viewer.id]);
    ownerCookie = await sessionCookieFor(owner);
    viewerCookie = await sessionCookieFor(viewer);
    await as(owner, (tx) => updateOrganisationSettings(tx, { analyticsEnabled: true }));
    organisation = (await getOrganisation(ORG))!;
    setMailFetchForTests(fake);
    setTikTokRetryDelaysForTests([0, 0, 0]);
  });

  afterAll(async () => {
    setMailFetchForTests(null);
    setTikTokRetryDelaysForTests(null);
    await closeAnalytics(ORG);
    await server?.teardown();
    fs.rmSync(root, { recursive: true, force: true });
    if (previousSecret === undefined) delete process.env.TOHYEE_SECRET_KEY;
    else process.env.TOHYEE_SECRET_KEY = previousSecret;
  });

  const scalar = async (sql: string) => Object.values((await queryAnalytics(ORG, sql))[0])[0];
  const send = (method: "POST" | "PATCH", cookie: string, body: Record<string, unknown> = {}) =>
    tiktokRoute[method](apiRequest("/api/analytics/tiktok", { method, cookie, body: { organisationId: ORG, ...body } }), noContext);
  const putApp = (cookie: string, body: Record<string, unknown>) => appRoute.PUT(apiRequest("/api/analytics/tiktok/app", { method: "PUT", cookie, body: { organisationId: ORG, ...body } }), noContext);
  const problem = async (response: Response) => ((await response.json()) as { error: string }).error;
  const status = async (cookie = ownerCookie) => (await (await tiktokRoute.GET(apiRequest(`/api/analytics/tiktok?organisationId=${ORG}`, { cookie }), noContext)).json()) as { appReady: boolean; connection: Record<string, unknown> | null };
  /** Signs in the whole way; answers where the browser is sent back to. */
  const connect = async (state?: string) => {
    const use = state ?? new URL(((await (await send("POST", ownerCookie)).json()) as { url: string }).url).searchParams.get("state")!;
    const back = await callbackRoute.GET(apiRequest(`/api/analytics/tiktok/callback?state=${encodeURIComponent(use)}&auth_code=code-1&code=code-1`, { cookie: ownerCookie }));
    return { state: use, to: new URL(back.headers.get("location")!).searchParams };
  };

  it("TTK1 an admin saves the TikTok app and signs in; the secret and token are stored encrypted, and a sign-in that can't read reports is refused", async () => {
    expect(await problem(await send("POST", ownerCookie))).toContain("TikTok isn't set up yet");
    expect((await putApp(viewerCookie, { appId: APP_ID, appSecret: SECRET })).status).toBe(403);
    expect(await problem(await putApp(ownerCookie, { appId: "abc", appSecret: SECRET }))).toContain("only digits");
    expect(await problem(await putApp(ownerCookie, { appId: APP_ID }))).toContain("Enter the app's Secret");
    expect(await (await putApp(ownerCookie, { appId: APP_ID, appSecret: SECRET })).json()).toEqual({ appId: APP_ID, secretSaved: true });
    expect((await appRoute.GET(apiRequest(`/api/analytics/tiktok/app?organisationId=${ORG}`, { cookie: viewerCookie }), noContext)).status).toBe(403);
    expect((await send("POST", viewerCookie)).status).toBe(403);

    // A table from before TikTok was a source is never replaced or dropped.
    await as(owner, (tx) => tx.query("insert into analytics_shaped_tables (name, table_name, base_table, steps, created_by_email, updated_by_email) values ('Old export', 'tiktok_export', 'tohyee_invoices', '[]', 'x@example.com', 'x@example.com')"));
    expect(await problem(await send("POST", ownerCookie))).toContain("already uses the table tiktok_export");
    await as(owner, (tx) => tx.query("delete from analytics_shaped_tables"));

    const { url } = (await (await send("POST", ownerCookie)).json()) as { url: string };
    expect(new URL(url).searchParams.get("redirect_uri")).toBe("http://tohyee.test/api/analytics/tiktok/callback");

    // The app has only Read Ad Account Information.
    scope = [100];
    const refused = await connect();
    expect([refused.to.get("tiktok"), refused.to.get("message")]).toEqual(["error", expect.stringContaining("tick Reporting on the app")]);
    scope = [4];
    failures = [{ path: /advertiser\/get/, reply: () => refuse(40001, "No permission to operate") }];
    expect((await connect()).to.get("message")).toContain("Read Ad Account Information");
    shared = [];
    expect((await connect()).to.get("message")).toContain("shared no ad accounts");
    expect((await status()).connection).toBeNull();

    scope = [4, 100];
    shared = [ACCOUNT, OTHER];
    calls = [];
    const connected = await connect();
    expect(connected.to.get("tiktok")).toBe("connected");
    expect(asked(/access_token/)).toEqual([expect.objectContaining({ method: "POST", body: { app_id: APP_ID, secret: SECRET, auth_code: "code-1" } })]);
    // Each sign-in works once.
    expect((await connect(connected.state)).to.get("message")).toContain("expired or was already used");
    const stored = await as(owner, (tx) =>
      tx.query<{ app_secret_ciphertext: string; access_token_ciphertext: string }>("select app_secret_ciphertext, access_token_ciphertext from analytics_tiktok_apps, analytics_tiktok_connections"),
    );
    expect(stored.rows[0].app_secret_ciphertext).not.toContain(SECRET);
    expect(stored.rows[0].access_token_ciphertext).not.toContain(token);
  });

  it("TTK2 lists the ad accounts with their currency and time zone; only those can be chosen", async () => {
    const list = (cookie: string) => accountsRoute.GET(apiRequest(`/api/analytics/tiktok/accounts?organisationId=${ORG}`, { cookie }), noContext);
    expect((await list(viewerCookie)).status).toBe(403);
    expect(await (await list(ownerCookie)).json()).toEqual({
      accounts: [
        { id: OTHER, name: "Old account", currency: "AUD", timeZone: "Australia/Sydney", active: false },
        { id: ACCOUNT, name: "Silver Leaf ads", currency: "NZD", timeZone: "Pacific/Auckland", active: true },
      ],
    });
    await expect(refreshTikTok(organisation, actor(), "manual", NOW)).rejects.toThrow("Choose the TikTok ad account");
    expect(await problem(await send("PATCH", ownerCookie, { advertiserId: "123" }))).toContain("isn't one this TikTok sign-in can see");
    expect((await send("PATCH", viewerCookie, { advertiserId: ACCOUNT })).status).toBe(403);
    expect((await (await send("PATCH", ownerCookie, { advertiserId: ACCOUNT })).json()) as unknown).toMatchObject({ connection: { advertiserId: ACCOUNT, advertiserName: "Silver Leaf ads", currency: "NZD", timeZone: "Pacific/Auckland", reloadDaily: true } });
  });

  it("TTK3 and TTK4 the first load reads 13 months, 30 days a question, in the ad account's own days", async () => {
    calls = [];
    const run = await refreshTikTok(organisation, actor(), "manual", NOW);
    expect(run).toMatchObject({ status: "ok", error: null, sourceName: "TikTok ads", fileName: "Silver Leaf ads", rowsLoaded: "10" });
    const first = asked(/report/).filter((call) => call.url.searchParams.get("page") === "1");
    expect(first).toHaveLength(14);
    expect(first[0].url.searchParams.get("start_date")).toBe("2025-10-01");
    // 1 November in Auckland, though still October in UTC.
    expect(first.at(-1)!.url.searchParams.get("end_date")).toBe("2026-11-01");
    expect(calls.every((call) => call.method === "GET" && call.token === token)).toBe(true);
    // The ad with nothing at all isn't loaded; a missing figure is blank.
    expect(await queryAnalytics(ORG, "select ad, campaign, ad_group, currency, spend::varchar as spend, impressions::int as impressions, clicks::int as clicks, conversions::int as conversions, video_views::int as views, may_still_change from tiktok_ads_daily where date = '2026-10-30' order by ad_id")).toEqual([
      { ad: "Ring video", campaign: "Spring fern prints", ad_group: "Dunedin", currency: "NZD", spend: "12.34", impressions: 2150, clicks: 41, conversions: 3, views: 1900, may_still_change: true },
      { ad: "Gift guide", campaign: "Spring fern prints", ad_group: "Dunedin", currency: "NZD", spend: "5.50", impressions: 800, clicks: 9, conversions: 0, views: null, may_still_change: true },
    ]);
    // 28 October to 1 November: 5 x (12.34 + 5.50).
    expect(await scalar("select sum(spend)::varchar from tiktok_ads_daily")).toBe("89.20");
    expect((await status()).connection).toMatchObject({ loadedThrough: "2026-11-01" });
    const csv = await sourcesRoute.POST(
      apiRequest("/api/analytics/sources", { method: "POST", cookie: ownerCookie, body: { organisationId: ORG, name: "x", tableName: "tiktok_extra", fileName: "x.csv", columns: [{ source: "a", name: "a", kind: "text" }] } }),
      noContext,
    );
    expect(await problem(csv)).toContain("kept for TikTok");
  });

  it("TTK5 the next day reads the last 32 days again: a late conversion is counted, and nothing is doubled", async () => {
    calls = [];
    late = true;
    expect((await refreshTikTok(organisation, actor(), "manual", NEXT_DAY)).status).toBe("ok");
    const first = asked(/report/).filter((call) => call.url.searchParams.get("page") === "1");
    expect(first.map((call) => [call.url.searchParams.get("start_date"), call.url.searchParams.get("end_date")])).toEqual([
      ["2026-09-30", "2026-10-29"],
      ["2026-10-30", "2026-11-02"],
    ]);
    expect(await scalar("select count(*)::int from tiktok_ads_daily")).toBe(12);
    expect(await scalar("select count(*)::int from (select 1 from tiktok_ads_daily group by date, ad_id having count(*) > 1)")).toBe(0);
    expect(await scalar("select sum(conversions)::int from tiktok_ads_daily where date = '2026-10-30'")).toBe(4);
  });

  it("TTK6 a limit is waited out; a refusal keeps the old data and says why", async () => {
    failures = [{ path: /report/, reply: () => refuse(40100, "Too many requests") }];
    expect((await refreshTikTok(organisation, actor(), "manual", NEXT_DAY)).status).toBe("ok");
    calls = [];
    failures = Array.from({ length: 4 }, () => ({ path: /report/, reply: () => refuse(40100, "Too many requests") }));
    expect(await refreshTikTok(organisation, actor(), "manual", NEXT_DAY)).toMatchObject({ status: "failed", error: expect.stringContaining("limit for the ads report is used up") });
    expect(asked(/report/)).toHaveLength(4);
    // Any other code, with HTTP 200, is a failure too, and isn't repeated.
    calls = [];
    failures = [{ path: /report/, reply: () => refuse(40002, "metrics: invalid") }];
    const response = await loadRoute.POST(apiRequest("/api/analytics/tiktok/load", { method: "POST", cookie: ownerCookie, body: { organisationId: ORG } }), noContext);
    expect(((await response.json()) as { run: unknown }).run).toMatchObject({ status: "failed", error: expect.stringContaining("TikTok said: metrics: invalid") });
    expect(asked(/report/)).toHaveLength(1);
    expect((await loadRoute.POST(apiRequest("/api/analytics/tiktok/load", { method: "POST", cookie: viewerCookie, body: { organisationId: ORG } }), noContext)).status).toBe(403);
    expect(await scalar("select count(*)::int from tiktok_ads_daily")).toBe(12);
    expect((await status()).connection).toMatchObject({ loadedThrough: "2026-11-02", needsReconnect: false });
  });

  it("TTK7 access withdrawn at TikTok: loading stops until an admin connects again, and everything is kept", async () => {
    token = "tiktok-token-2";
    expect(await refreshTikTok(organisation, actor(), "manual", NEXT_DAY)).toMatchObject({ status: "failed", error: expect.stringContaining("no longer accepts this sign-in") });
    expect((await status(viewerCookie)).connection).toMatchObject({ needsReconnect: true, advertiserId: ACCOUNT });
    expect(await as(owner, (tx) => tiktokLoadsNightly(tx))).toBe(false);
    expect(await scalar("select count(*)::int from tiktok_ads_daily")).toBe(12);

    expect((await connect()).to.get("tiktok")).toBe("connected");
    expect((await status()).connection).toMatchObject({ needsReconnect: false, advertiserId: ACCOUNT, loadedThrough: "2026-11-02" });
    // The nightly load: after 4am in New Zealand, a day later than the loads above were recorded.
    await as(owner, (tx) => tx.query("update analytics_load_runs set started_at = started_at - interval '3 days'"));
    const nightly = new Date();
    nightly.setUTCHours(20, 0, 0, 0);
    const made = await runDueLoads(nightly);
    expect(made.filter((run) => run.sourceName === "TikTok ads")).toEqual([expect.objectContaining({ status: "ok", trigger: "schedule" })]);
  });

  it("TTK8 Check setup says what to fix, including an app that can do more than read", async () => {
    const states = async () => (await checkTikTokSetup(organisation, actor())).map((check) => [check.id, check.state]);
    expect(await states()).toEqual([
      ["server", "ok"],
      ["signin", "ok"],
      ["permissions", "ok"],
      ["account", "ok"],
    ]);
    scope = [2, 4, 100];
    await connect();
    expect((await checkTikTokSetup(organisation, actor())).find((check) => check.id === "permissions")).toMatchObject({ state: "warning", text: expect.stringContaining("numbers 2)") });
    scope = [4, 100];
    await connect();
    expect((await checkRoute.GET(apiRequest(`/api/analytics/tiktok/check?organisationId=${ORG}`, { cookie: viewerCookie }), noContext)).status).toBe(403);
    // Another app's token doesn't work with this one.
    await putApp(ownerCookie, { appId: "7000000000000000009", appSecret: SECRET });
    expect((await checkTikTokSetup(organisation, actor())).at(-1)).toMatchObject({ id: "signin", state: "problem", text: expect.stringContaining("a different TikTok app was saved") });
    await putApp(ownerCookie, { appId: APP_ID, appSecret: SECRET });
    await connect();
  });

  it("TTK2 choosing another ad account starts again", async () => {
    expect((await send("PATCH", ownerCookie, { advertiserId: OTHER })).status).toBe(200);
    expect(await scalar("select count(*)::int from information_schema.tables where starts_with(table_name, 'tiktok_')")).toBe(0);
    expect((await status()).connection).toMatchObject({ advertiserId: OTHER, loadedThrough: null });
    await send("PATCH", ownerCookie, { advertiserId: ACCOUNT, reloadDaily: false });
    expect(await as(owner, (tx) => tiktokLoadsNightly(tx))).toBe(false);
    expect((await refreshTikTok(organisation, actor(), "manual", NEXT_DAY)).status).toBe("ok");
  });

  it("TTK9 disconnecting deletes the sign-in and the tables, ends the token at TikTok, and keeps the app and the load history", async () => {
    const remove = (cookie: string) => tiktokRoute.DELETE(apiRequest(`/api/analytics/tiktok?organisationId=${ORG}`, { method: "DELETE", cookie }), noContext);
    expect((await remove(viewerCookie)).status).toBe(403);
    calls = [];
    expect((await remove(ownerCookie)).status).toBe(200);
    expect(asked(/revoke_token/).map((call) => call.body)).toEqual([{ app_id: APP_ID, secret: SECRET, access_token: token }]);
    expect(await status()).toMatchObject({ appReady: true, connection: null });
    expect(await scalar("select count(*)::int from information_schema.tables where starts_with(table_name, 'tiktok_')")).toBe(0);
    expect((await as(owner, (tx) => recentLoads(tx))).filter((run) => run.sourceName === "TikTok ads").length).toBeGreaterThan(3);
    await expect(refreshTikTok(organisation, actor(), "manual", NOW)).rejects.toThrow("isn't connected");
    await expect(disconnectTikTok(organisation, actor())).rejects.toThrow("isn't connected");
  });
});
