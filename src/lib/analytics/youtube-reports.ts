import { isoDateAt } from "@/lib/dates";
import { ValidationError } from "@/lib/errors";
import { dec, divide, toFixedString } from "@/lib/money/decimal";

/*
 * YouTube's tables in Analytics (examples YT1-YT8): the channel's views,
 * watch time and subscribers each day, and its videos with their totals. No
 * database or network here, so the rules can be tested alone.
 */

export const YT_TABLE_PREFIX = "youtube_";
export const YT_LOAD_TABLE_NAME = "youtube_*";
export const YT_SOURCE_NAME = "YouTube";
/** YouTube's days run midnight to midnight Pacific time. */
export const YT_TIME_ZONE = "America/Los_Angeles";
/** About 13 months, as Google Ads. */
export const YT_HISTORY_DAYS = 400;
/** The newest videos kept in youtube_videos. */
export const YT_MAX_VIDEOS = 1000;
/** Pages of 50 read from the channel's uploads to find the newest. */
export const YT_MAX_UPLOAD_PAGES = 100;
/** The most YouTube gives in one page, and the most video ids in one request. */
export const YT_PAGE_SIZE = 50;

export type YtColumnType = "DATE" | "TIMESTAMP" | "VARCHAR" | "BIGINT";
export type YtTable = { table: string; label: string; noun: string; description: string; columns: Array<{ name: string; type: YtColumnType }> };

/** YouTube Analytics' daily figures and the columns they become. */
export const YT_METRICS: Array<{ metric: string; column: string }> = [
  { metric: "views", column: "views" },
  { metric: "estimatedMinutesWatched", column: "watch_time_minutes" },
  { metric: "averageViewDuration", column: "average_view_seconds" },
  { metric: "likes", column: "likes" },
  { metric: "comments", column: "comments" },
  { metric: "shares", column: "shares" },
  { metric: "subscribersGained", column: "subscribers_gained" },
  { metric: "subscribersLost", column: "subscribers_lost" },
];

export const YT_TABLES: YtTable[] = [
  {
    table: "youtube_daily",
    label: "YouTube by day",
    noun: "days",
    description:
      "The YouTube channel each day, for about the last 13 months: views, minutes watched, the average seconds watched each view (don't add it up), likes, comments, shares, and subscribers gained and lost. Days are Pacific time (most of a day in New Zealand falls on the Pacific day before). YouTube takes 2 to 3 days to work figures out, so the newest days aren't there yet; a missing day isn't a zero. YouTube changed how it counts views and watch time during 2026 (August and November), so take care comparing across those months.",
    columns: [{ name: "date", type: "DATE" }, { name: "channel", type: "VARCHAR" }, ...YT_METRICS.map((entry) => ({ name: entry.column, type: "BIGINT" as const }))],
  },
  {
    table: "youtube_videos",
    label: "YouTube videos",
    noun: "videos",
    description: `The channel's newest videos (up to ${YT_MAX_VIDEOS.toLocaleString("en-NZ")}), each with its views, likes and comments in total up to the last load, not for a period. date is the day it was published in Pacific time and published_at the moment in UTC; for a video that was never made public they're when it was uploaded. visibility is Public, Unlisted or Private. Likes or comments are blank when YouTube doesn't give them. YouTube doesn't say which videos are Shorts. Replaced at each load, so a deleted video goes.`,
    columns: [
      { name: "date", type: "DATE" },
      { name: "video_id", type: "VARCHAR" },
      { name: "channel", type: "VARCHAR" },
      { name: "title", type: "VARCHAR" },
      { name: "published_at", type: "TIMESTAMP" },
      { name: "visibility", type: "VARCHAR" },
      { name: "length_seconds", type: "BIGINT" },
      { name: "link", type: "VARCHAR" },
      { name: "views", type: "BIGINT" },
      { name: "likes", type: "BIGINT" },
      { name: "comments", type: "BIGINT" },
    ],
  },
];

export function isYtTable(name: string): boolean {
  return name.startsWith(YT_TABLE_PREFIX);
}

/** The days asked for, in Pacific time: YouTube answers up to the last one it has finished. */
export function ytWindow(now: Date): { from: string; to: string } {
  const to = isoDateAt(now, YT_TIME_ZONE);
  const [year, month, day] = to.split("-").map(Number);
  return { from: new Date(Date.UTC(year, month - 1, day - YT_HISTORY_DAYS)).toISOString().slice(0, 10), to };
}

export function ytDailyQuery(channelId: string, window: { from: string; to: string }): string {
  return new URLSearchParams({
    ids: `channel==${channelId}`,
    startDate: window.from,
    endDate: window.to,
    metrics: YT_METRICS.map((entry) => entry.metric).join(","),
    dimensions: "day",
    sort: "day",
  }).toString();
}

// Google's answers ---------------------------------------------------------------------------

export type YtReport = { columnHeaders?: Array<{ name?: string }>; rows?: unknown[][] };

export type YtVideo = {
  id?: string;
  snippet?: { title?: string; publishedAt?: string };
  contentDetails?: { duration?: string };
  status?: { privacyStatus?: string };
  statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
};

/** A whole number as YouTube wrote it (a number in reports, text on videos); null when it gave none. */
export function ytCount(value: unknown): string | null {
  const written = typeof value === "number" && Number.isFinite(value) ? String(value) : typeof value === "string" ? value : "";
  return /^-?\d{1,18}(\.\d{1,12})?$/.test(written) ? toFixedString(divide(dec(written), dec("1"), 0), 0) : null;
}

/** One row a day, read by the names of the columns in the answer. No rows means nothing to show for those days. */
export function ytDayRows(report: YtReport, channel: string): Array<Array<string | null>> {
  if (!report.rows?.length) return [];
  const headers = (report.columnHeaders ?? []).map((header) => header.name);
  const positions = ["day", ...YT_METRICS.map((entry) => entry.metric)].map((name) => headers.indexOf(name));
  if (positions.includes(-1)) throw new ValidationError("YouTube's daily figures came without all the columns asked for. Nothing was loaded.");
  const [day, ...metrics] = positions;
  return report.rows.flatMap((row) => {
    const date = row[day];
    return typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? [[date, channel, ...metrics.map((position) => ytCount(row[position]))]] : [];
  });
}

/** "PT1H2M3S" is 3,723 seconds. Null for a live video, which has no length yet (none, or "P0D"). */
export function ytSeconds(duration: unknown): string | null {
  const parts = typeof duration === "string" ? /^P(?:(\d{1,5})D)?(?:T(?:(\d{1,5})H)?(?:(\d{1,5})M)?(?:(\d{1,5})S)?)?$/.exec(duration) : null;
  if (!parts) return null;
  const [days, hours, minutes, seconds] = parts.slice(1).map((part) => Number(part ?? 0));
  const total = days * 86_400 + hours * 3_600 + minutes * 60 + seconds;
  return total > 0 ? String(total) : null;
}

export function isVideoId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9A-Za-z_-]{1,64}$/.test(value);
}

export type YtUpload = { contentDetails?: { videoId?: string; videoPublishedAt?: string } };

/** The newest videos' ids, newest first: YouTube doesn't promise an order for the uploads list. */
export function newestVideoIds(uploads: YtUpload[], most = YT_MAX_VIDEOS): string[] {
  const published = new Map<string, number>();
  for (const { contentDetails: item } of uploads) if (isVideoId(item?.videoId)) published.set(item.videoId, Date.parse(item.videoPublishedAt ?? "") || 0);
  return [...published].sort((a, b) => b[1] - a[1]).slice(0, most).map(([id]) => id);
}

const VISIBILITY: Record<string, string> = { public: "Public", unlisted: "Unlisted", private: "Private" };

export function ytVideoRows(videos: YtVideo[], channel: string): Array<Array<string | null>> {
  return videos.flatMap((video) => {
    if (!isVideoId(video.id)) return [];
    const published = Date.parse(video.snippet?.publishedAt ?? "");
    const at = Number.isFinite(published) ? new Date(published) : null;
    const privacy = video.status?.privacyStatus;
    return [
      [
        at ? isoDateAt(at, YT_TIME_ZONE) : null,
        video.id,
        channel,
        video.snippet?.title?.trim().slice(0, 500) || null,
        at ? at.toISOString().slice(0, 19).replace("T", " ") : null,
        privacy ? (VISIBILITY[privacy] ?? privacy.slice(0, 30)) : null,
        ytSeconds(video.contentDetails?.duration),
        `https://www.youtube.com/watch?v=${video.id}`,
        ytCount(video.statistics?.viewCount),
        ytCount(video.statistics?.likeCount),
        ytCount(video.statistics?.commentCount),
      ],
    ];
  });
}
