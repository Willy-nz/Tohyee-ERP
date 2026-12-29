import { metaAddDays, metaChunks, metaMonthsBefore, metaWindow, type MetaWindow } from "@/lib/analytics/meta-reports";
import { ValidationError } from "@/lib/errors";
import { cmp, dec, toFixedString } from "@/lib/money/decimal";

/**
 * TikTok ads in Analytics (examples TTK1-TTK9): what is asked of TikTok's
 * API for Business, over which days, and how each answer becomes rows of a
 * `tiktok_*` table. Pure, so it can be tested without TikTok.
 *
 * From TikTok's official SDK (github.com/tiktok/tiktok-business-api-sdk) and
 * copies of its v1.3 pages, read 30 December 2026:
 * - Sign-in: portal/auth with app_id, state and redirect_uri; the browser
 *   comes back with auth_code (one use, one hour), exchanged at
 *   oauth2/access_token for a token with no end date. The permissions are
 *   the ones ticked on the app, so they can't be named in the address.
 * - report/integrated/get: with stat_time_day at most 30 days a question,
 *   both ends included, in the ad account's time zone; page_size up to 1,000;
 *   deleted ads are left out unless ad_status is STATUS_ALL; at most 20,000
 *   ads an answer. Figures come as text, "-" where there's none.
 * - Conversions count for up to 32 days, so those days are read again.
 * - An error is HTTP 200 with a `code` other than 0.
 *
 * Browser-safe.
 */

/** Where TikTok sends the browser back after signing in: paste it into the TikTok app. */
export const TIKTOK_CALLBACK_PATH = "/api/analytics/tiktok/callback";
export const TIKTOK_API = "https://business-api.tiktok.com/open_api/v1.3";
export const TIKTOK_DIALOG = "https://business-api.tiktok.com/portal/auth";

/** Every TikTok table starts with this; other sources can't use it. */
export const TIKTOK_TABLE_PREFIX = "tiktok_";
/** How a TikTok load is recorded in the load history. */
export const TIKTOK_LOAD_TABLE_NAME = "tiktok_*";
export const TIKTOK_SOURCE_NAME = "TikTok ads";

/** The first load goes back 13 months, as Meta's and Google's ads do. */
export const TIKTOK_HISTORY_MONTHS = 13;
/** Today and the 32 days before may still change: TikTok counts a conversion up to 32 days later. */
export const TIKTOK_SETTLE_DAYS = 32;
/** The most days a daily report can cover. */
export const TIKTOK_CHUNK_DAYS = 30;
export const TIKTOK_PAGE_SIZE = 1000;
export const TIKTOK_MAX_PAGES = 200;
/** TikTok leaves out ads past this many without saying so in the answer. */
export const TIKTOK_MAX_ADS = 20_000;

/** The dimensions and figures asked for. */
export const TIKTOK_DIMENSIONS = ["ad_id", "stat_time_day"];
export const TIKTOK_METRICS = ["campaign_id", "campaign_name", "adgroup_id", "adgroup_name", "ad_name", "currency", "spend", "impressions", "clicks", "conversion", "video_play_actions"];

export type TikTokColumn = { name: string; type: "DATE" | "VARCHAR" | "BIGINT" | "DECIMAL(18,2)" | "BOOLEAN" };
export type TikTokTable = { table: string; label: string; noun: string; description: string; columns: TikTokColumn[] };

const c = (name: string, type: TikTokColumn["type"] = "BIGINT"): TikTokColumn => ({ name, type });

/** The tables loaded. */
export const TIKTOK_TABLES: TikTokTable[] = [
  {
    table: "tiktok_ads_daily",
    label: "TikTok ads by ad and day",
    noun: "ad days",
    description:
      "Each ad each day, in the ad account's currency and time zone: spend, impressions, clicks to the ad's destination, conversions (the result the ad group was set to get) and video views (times the video started, not counting replays). Deleted ads are included; an ad's days with nothing at all are left out. For newer Smart+ campaigns an ad here is one creative. The last 32 days may still change.",
    columns: [
      c("date", "DATE"),
      c("campaign_id", "VARCHAR"),
      c("campaign", "VARCHAR"),
      c("ad_group_id", "VARCHAR"),
      c("ad_group", "VARCHAR"),
      c("ad_id", "VARCHAR"),
      c("ad", "VARCHAR"),
      c("currency", "VARCHAR"),
      c("spend", "DECIMAL(18,2)"),
      c("impressions"),
      c("clicks"),
      c("conversions"),
      c("video_views"),
      c("may_still_change", "BOOLEAN"),
    ],
  },
];

/** Whether a table is one of TikTok's own. */
export function isTikTokTable(name: string): boolean {
  return name.startsWith(TIKTOK_TABLE_PREFIX);
}

/** The TikTok tables with a "may still change" column (for a report's freshness line). */
export function tiktokTableChanges(name: string): boolean {
  return TIKTOK_TABLES.some((table) => table.table === name && table.columns.some((column) => column.name === "may_still_change"));
}

// Signing in ---------------------------------------------------------------------------------

export function tiktokAuthorisationUrl(input: { appId: string; redirectUri: string; state: string }): string {
  return `${TIKTOK_DIALOG}?${new URLSearchParams({ app_id: input.appId, state: input.state, redirect_uri: input.redirectUri })}`;
}

/** TikTok's numbers for Reporting: all of it, its levels, and the consolidated report Tohyee reads. */
const REPORTING = ["4", "40", "41", "42", "43", "44"];
/** Reporting's other parts and Ad Account Management (Tohyee needs its Read Ad Account Information). */
const EXPECTED = new Set([...REPORTING, "7043626160646815746", "7231011733974859777", "1", "10", "100"]);

/** The permission numbers in a sign-in's `scope`, as text. */
export function tiktokPermissions(scope: unknown): string[] {
  if (!Array.isArray(scope)) return [];
  return [...new Set(scope.map(String).filter((id) => /^[0-9]{1,30}$/.test(id)))].sort();
}

/** Whether reports can be read. True when TikTok didn't list the permissions: loading says so if it can't. */
export function canReadTikTokReports(permissions: readonly string[]): boolean {
  return permissions.length === 0 || permissions.some((id) => REPORTING.includes(id));
}

/** Permissions the app has that Tohyee doesn't need (it never uses them). */
export function extraTikTokPermissions(permissions: readonly string[]): string[] {
  // A number too long for JavaScript loses its last digits when read, so the long ones are compared the same way.
  const expected = new Set([...EXPECTED].flatMap((id) => [id, String(Number(id))]));
  return permissions.filter((id) => !expected.has(id));
}

/** The account's time zone as a name JavaScript knows, or null. */
export function tiktokTimeZone(...names: unknown[]): string | null {
  for (const name of names) {
    if (typeof name !== "string" || !name || name.length > 60) continue;
    try {
      new Intl.DateTimeFormat("en-NZ", { timeZone: name });
      return name;
    } catch {
      // Not a time zone name: try the next.
    }
  }
  return null;
}

// Asking for a report ------------------------------------------------------------------------

/** The days to ask for: 13 months the first time, then from the first day that may have changed since. */
export function tiktokWindow(today: string, loadedThrough: string | null, tablesPresent: boolean): MetaWindow {
  return metaWindow(today, metaMonthsBefore(today, TIKTOK_HISTORY_MONTHS), loadedThrough, tablesPresent, TIKTOK_SETTLE_DAYS);
}

export function tiktokChunks(from: string, to: string) {
  return metaChunks(from, to, TIKTOK_CHUNK_DAYS);
}

export function tiktokChangingFrom(today: string): string {
  return metaAddDays(today, -TIKTOK_SETTLE_DAYS);
}

export function tiktokReportParams(advertiserId: string, from: string, to: string, page: number): Record<string, string> {
  return {
    advertiser_id: advertiserId,
    service_type: "AUCTION",
    report_type: "BASIC",
    data_level: "AUCTION_AD",
    dimensions: JSON.stringify(TIKTOK_DIMENSIONS),
    metrics: JSON.stringify(TIKTOK_METRICS),
    start_date: from,
    end_date: to,
    // Without this TikTok leaves out deleted ads, and what they cost would vanish from past days.
    filtering: JSON.stringify([{ field_name: "ad_status", filter_type: "IN", filter_value: JSON.stringify(["STATUS_ALL"]) }]),
    page: String(page),
    page_size: String(TIKTOK_PAGE_SIZE),
  };
}

export type TikTokReportRow = { dimensions?: Record<string, unknown>; metrics?: Record<string, unknown> };
export type TikTokList<T> = { list?: T[]; page_info?: { page?: number; page_size?: number; total_number?: number; total_page?: number } };

/**
 * Every page of a report. TikTok numbers its pages and keeps no order
 * between them, so if the figures move while they're being read a row can be
 * missed or sent twice: then the answer is null and it's read again.
 */
export async function tiktokReadAllPages(fetchPage: (page: number) => Promise<TikTokList<TikTokReportRow>>): Promise<TikTokReportRow[] | null> {
  const rows: TikTokReportRow[] = [];
  let total: number | undefined;
  for (let page = 1; ; page += 1) {
    if (page > TIKTOK_MAX_PAGES) throw new ValidationError("TikTok kept sending more pages than it should. The data already loaded is kept.");
    const answer = await fetchPage(page);
    if (!Array.isArray(answer.list)) throw new ValidationError("TikTok sent a report Tohyee can't read.");
    rows.push(...answer.list);
    total = answer.page_info?.total_number ?? total;
    if (page >= (answer.page_info?.total_page ?? 1)) break;
  }
  const keys = new Set(rows.map((row) => `${String(row.dimensions?.ad_id)} ${String(row.dimensions?.stat_time_day)}`));
  if (keys.size !== rows.length || (total !== undefined && total !== rows.length)) return null;
  if (new Set(rows.map((row) => row.dimensions?.ad_id)).size >= TIKTOK_MAX_ADS) {
    throw new ValidationError("This ad account has more ads than TikTok reports at once (20,000), so some would be missing. Nothing was changed.");
  }
  return rows;
}

// Rows ---------------------------------------------------------------------------------------

const blank = (value: unknown) => value === undefined || value === null || value === "" || value === "-";

function plainNumber(value: unknown): string | null {
  if (blank(value)) return null;
  const text = typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "";
  if (!/^-?\d+(\.\d+)?$/.test(text)) throw new ValidationError(`TikTok sent a number Tohyee can't read: "${String(value).slice(0, 30)}".`);
  return text;
}

/** TikTok's text to `places` decimals, exactly: more places than that is refused, never rounded away. Missing is null, never 0. */
function exact(value: unknown, places: number): string | null {
  const plain = plainNumber(value);
  if (plain === null) return null;
  const fixed = toFixedString(dec(plain), places);
  if (cmp(dec(fixed), dec(plain)) !== 0) throw new ValidationError(`TikTok sent a figure with more decimal places than Tohyee expects: "${plain.slice(0, 30)}".`);
  return fixed;
}

export const tiktokMoney = (value: unknown) => exact(value, 2);
export const tiktokCount = (value: unknown) => exact(value, 0);

const text = (value: unknown, most: number) => (typeof value === "string" && !blank(value) ? value.replace(/\s+/g, " ").trim().slice(0, most) : null);
/** IDs are too long for a JavaScript number, so only text is safe. */
const id = (value: unknown) => (typeof value === "string" && /^[0-9]{1,30}$/.test(value) ? value : null);

/** One ad's day as a row of `tiktok_ads_daily`, or null when nothing happened that day. */
export function tiktokAdsRow(row: TikTokReportRow, asked: { from: string; to: string }, accountCurrency: string | null, changingFrom: string): Array<string | null> | null {
  const metrics = row.metrics ?? {};
  const adId = id(row.dimensions?.ad_id);
  const day = typeof row.dimensions?.stat_time_day === "string" ? row.dimensions.stat_time_day.slice(0, 10) : "";
  if (!adId || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day < asked.from || day > asked.to) throw new ValidationError("TikTok sent an ads row Tohyee can't read.");
  const figures = {
    spend: tiktokMoney(metrics.spend),
    impressions: tiktokCount(metrics.impressions),
    clicks: tiktokCount(metrics.clicks),
    conversions: tiktokCount(metrics.conversion),
    video_views: tiktokCount(metrics.video_play_actions),
  };
  if (Object.values(figures).every((value) => value === null || cmp(dec(value), dec("0")) === 0)) return null;
  const values: Record<string, string | null> = {
    date: day,
    campaign_id: id(metrics.campaign_id),
    campaign: text(metrics.campaign_name, 300),
    ad_group_id: id(metrics.adgroup_id),
    ad_group: text(metrics.adgroup_name, 300),
    ad_id: adId,
    ad: text(metrics.ad_name, 300),
    currency: text(metrics.currency, 10) ?? accountCurrency,
    ...figures,
    may_still_change: String(day >= changingFrom),
  };
  return TIKTOK_TABLES[0].columns.map((column) => values[column.name] ?? null);
}

// TikTok's errors ----------------------------------------------------------------------------

export type TikTokFailure = { status: number; code: number | null; message: string };
export type TikTokProblemKind = "signin" | "permission" | "limit" | "busy" | "other";

/** What kind of trouble a return code is. TikTok's codes count over the HTTP status, which is usually 200. */
export function tiktokProblemKind(failure: TikTokFailure): TikTokProblemKind {
  const { code, status } = failure;
  if (code === 40102 || code === 40104 || code === 40105) return "signin";
  if (code === 40016 || code === 40100 || code === 40132 || code === 40133 || status === 429) return "limit";
  if (code === 40001) return "permission";
  if ((code !== null && code >= 50000 && code < 70000) || status >= 500) return "busy";
  return "other";
}

/** An error in words an admin can act on. */
export function tiktokProblemText(failure: TikTokFailure, what: string): string {
  const said = failure.message ? ` TikTok said: ${failure.message.slice(0, 300)}` : "";
  switch (tiktokProblemKind(failure)) {
    case "signin":
      return "TikTok no longer accepts this sign-in. An admin needs to connect again.";
    case "limit":
      return `TikTok's limit for ${what} is used up for now. The data already loaded is kept. Tohyee tries again at the next nightly load, or use Refresh now in a few minutes.`;
    case "permission":
      return `TikTok says this sign-in isn't allowed to read ${what}.${said} Check the app has Reporting and Read Ad Account Information ticked at TikTok, then connect again.`;
    case "busy":
      return `TikTok isn't answering just now. The data already loaded is kept; try again later.${said}`;
    default:
      return `TikTok refused the request for ${what} (${failure.code ?? failure.status}).${said}`;
  }
}
