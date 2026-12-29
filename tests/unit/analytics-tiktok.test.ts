import { expect, it } from "vitest";
import { freshnessText } from "@/components/analytics/report-freshness";
import { loadKeyOf, mayChangeSql } from "@/lib/analytics/freshness";
import { tableLabel } from "@/lib/analytics/labels";
import {
  canReadTikTokReports,
  extraTikTokPermissions,
  TIKTOK_TABLES,
  tiktokAdsRow,
  tiktokAuthorisationUrl,
  tiktokChunks,
  tiktokCount,
  tiktokMoney,
  tiktokPermissions,
  tiktokProblemKind,
  tiktokProblemText,
  tiktokReadAllPages,
  tiktokReportParams,
  type TikTokReportRow,
  tiktokTimeZone,
  tiktokWindow,
} from "@/lib/analytics/tiktok-reports";

const asked = { from: "2026-10-01", to: "2026-10-30" };
const row = (metrics: Record<string, unknown>, day = "2026-10-20 00:00:00", adId: unknown = "1800000000000000003"): TikTokReportRow => ({ dimensions: { ad_id: adId, stat_time_day: day }, metrics });
const full = {
  campaign_id: "1800000000000000001",
  campaign_name: "Spring  fern prints",
  adgroup_id: "1800000000000000002",
  adgroup_name: "Dunedin",
  ad_name: "Ring video",
  currency: "NZD",
  spend: "12.34",
  impressions: "2150",
  clicks: "41",
  conversion: "3",
  video_play_actions: "1900",
};

it("TTK1 the sign-in address carries the app, state and return address, and permissions are read from TikTok's numbers", () => {
  const url = new URL(tiktokAuthorisationUrl({ appId: "7000000000000000001", redirectUri: "https://tohyee.test/api/analytics/tiktok/callback", state: "o.s" }));
  expect(`${url.origin}${url.pathname}`).toBe("https://business-api.tiktok.com/portal/auth");
  expect(Object.fromEntries(url.searchParams)).toEqual({ app_id: "7000000000000000001", state: "o.s", redirect_uri: "https://tohyee.test/api/analytics/tiktok/callback" });
  expect(tiktokPermissions([4, 100, 4, "x"])).toEqual(["100", "4"]);
  expect(tiktokPermissions(undefined)).toEqual([]);
  expect([canReadTikTokReports(["4"]), canReadTikTokReports(["100", "44"]), canReadTikTokReports(["100"]), canReadTikTokReports([])]).toEqual([true, true, false, true]);
  expect(extraTikTokPermissions(["100", "2", "4"])).toEqual(["2"]);
  // Reporting's long numbers, rounded as JavaScript reads them, aren't extra.
  expect(extraTikTokPermissions(tiktokPermissions(JSON.parse("[4,44,7043626160646815746]")))).toEqual([]);
});

it("TTK3 asks 13 months the first time, then from 32 days before the last day loaded, at most 30 days a question", () => {
  const first = tiktokWindow("2026-11-01", null, false);
  expect(first).toEqual({ from: "2025-10-01", to: "2026-11-01", first: true });
  const chunks = tiktokChunks(first.from, first.to);
  expect(chunks).toHaveLength(14);
  expect([chunks[0], chunks.at(-1)]).toEqual([
    { from: "2025-10-01", to: "2025-10-30" },
    { from: "2026-10-26", to: "2026-11-01" },
  ]);
  expect(tiktokWindow("2026-11-02", "2026-11-01", true)).toEqual({ from: "2026-09-30", to: "2026-11-02", first: false });
  // The table went missing: from the start again.
  expect(tiktokWindow("2026-11-02", "2026-11-01", false).first).toBe(true);
  expect(tiktokReportParams("99", "2026-10-01", "2026-10-30", 2)).toMatchObject({
    advertiser_id: "99",
    report_type: "BASIC",
    data_level: "AUCTION_AD",
    dimensions: '["ad_id","stat_time_day"]',
    filtering: '[{"field_name":"ad_status","filter_type":"IN","filter_value":"[\\"STATUS_ALL\\"]"}]',
    page: "2",
    page_size: "1000",
  });
});

it("TTK4 a day's figures become a row, exactly; a missing figure is blank, and a day with nothing is left out", () => {
  const names = TIKTOK_TABLES[0].columns.map((column) => column.name);
  const made = (entry: TikTokReportRow, changing = "2026-10-20") => {
    const values = tiktokAdsRow(entry, asked, "AUD", changing);
    return values && Object.fromEntries(names.map((name, index) => [name, values[index]]));
  };
  expect(made(row(full))).toEqual({
    date: "2026-10-20",
    campaign_id: "1800000000000000001",
    campaign: "Spring fern prints",
    ad_group_id: "1800000000000000002",
    ad_group: "Dunedin",
    ad_id: "1800000000000000003",
    ad: "Ring video",
    currency: "NZD",
    spend: "12.34",
    impressions: "2150",
    clicks: "41",
    conversions: "3",
    video_views: "1900",
    may_still_change: "true",
  });
  expect(made(row({ ...full, currency: "-", video_play_actions: "-", ad_name: "-" }), "2026-10-21")).toMatchObject({ currency: "AUD", video_views: null, ad: null, may_still_change: "false" });
  expect(made(row({ ...full, spend: "0.00", impressions: "0", clicks: "0", conversion: "0", video_play_actions: "-" }))).toBeNull();
  expect([tiktokMoney("5.5"), tiktokMoney("-"), tiktokMoney(undefined), tiktokCount("7.00"), tiktokCount(12)]).toEqual(["5.50", null, null, "7", "12"]);
  expect(() => tiktokMoney("12.345")).toThrow("more decimal places");
  expect(() => tiktokCount("1.5")).toThrow("more decimal places");
  expect(() => tiktokMoney("lots")).toThrow("can't read");
  // An ID sent as a number has already lost digits; a day outside the question would be loaded twice.
  expect(() => made(row(full, "2026-10-20", 1800000000000000003))).toThrow("can't read");
  expect(() => made(row(full, "2026-10-31 00:00:00"))).toThrow("can't read");
});

it("TTK5 reads every page, and reads again when the pages don't add up", async () => {
  const pages = (lists: TikTokReportRow[][], total: number) => async (page: number) => ({ list: lists[page - 1], page_info: { page, page_size: 1000, total_number: total, total_page: lists.length } });
  const a = row(full);
  const b = row(full, "2026-10-21 00:00:00");
  expect(await tiktokReadAllPages(pages([[a], [b]], 2))).toEqual([a, b]);
  expect(await tiktokReadAllPages(pages([[]], 0))).toEqual([]);
  expect(await tiktokReadAllPages(pages([[a], [a]], 2))).toBeNull();
  expect(await tiktokReadAllPages(pages([[a]], 2))).toBeNull();
  await expect(tiktokReadAllPages(async () => ({}))).rejects.toThrow("can't read");
  const many = Array.from({ length: 20_000 }, (_, index) => row(full, "2026-10-20", String(index + 1)));
  await expect(tiktokReadAllPages(pages([many], 20_000))).rejects.toThrow("20,000");
});

it("TTK6 return codes count over the HTTP status, each in plain words", () => {
  const failure = (code: number | null, status = 200) => ({ status, code, message: "Something" });
  expect([40105, 40102, 40100, 40001, 50000, 40002].map((code) => tiktokProblemKind(failure(code)))).toEqual(["signin", "signin", "limit", "permission", "busy", "other"]);
  expect([tiktokProblemKind(failure(null, 502)), tiktokProblemKind(failure(null, 429))]).toEqual(["busy", "limit"]);
  expect(tiktokProblemText(failure(40002), "the ads report")).toBe("TikTok refused the request for the ads report (40002). TikTok said: Something");
  expect(tiktokProblemText(failure(40001), "the ads report")).toContain("Reporting and Read Ad Account Information");
});

it("knows its tables, time zones and freshness", () => {
  expect(tiktokTimeZone(undefined, "Not/AZone", "Pacific/Auckland")).toBe("Pacific/Auckland");
  expect(tiktokTimeZone("nonsense")).toBeNull();
  expect(loadKeyOf("tiktok_ads_daily")).toEqual({ tableName: "tiktok_*", sourceless: true });
  expect(mayChangeSql("tiktok_ads_daily")).toContain("may_still_change");
  expect(tableLabel("tiktok_ads_daily")).toBe("TikTok ads by ad and day");
  const line = freshnessText({ name: "TikTok ads", tables: ["tiktok_ads_daily"], refreshedAt: "2026-11-01T00:00:00Z", failedAt: null, running: false, dataThrough: "2026-11-01", mayChangeFrom: "2026-09-30" });
  expect(line).toContain("TikTok may still change the days from 30 Sep");
});
