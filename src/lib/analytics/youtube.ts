import { writeAuditEvent } from "@/lib/audit";
import { allPages, GoogleApiError, googleProblem, googleRequest, googleSource, type SourceRow } from "@/lib/analytics/google-source";
import { requireAnalytics } from "@/lib/analytics/sources";
import {
  isVideoId,
  newestVideoIds,
  YT_LOAD_TABLE_NAME,
  YT_MAX_UPLOAD_PAGES,
  YT_PAGE_SIZE,
  YT_SOURCE_NAME,
  YT_TABLE_PREFIX,
  YT_TABLES,
  ytDailyQuery,
  ytDayRows,
  type YtReport,
  type YtUpload,
  type YtVideo,
  ytVideoRows,
  ytWindow,
} from "@/lib/analytics/youtube-reports";
import type { Actor, OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, NotFoundError, UnavailableError, ValidationError } from "@/lib/errors";
import type { OrganisationRecord } from "@/lib/organisations/registry";

/*
 * YouTube as an Analytics data source (examples YT1-YT8), built like
 * Business Profile. An admin signs in with Google allowing two read-only
 * permissions, chooses a channel the account owns, and Tohyee loads its
 * figures by day (YouTube Analytics API) and its videos (YouTube Data API),
 * replacing the tables at each load.
 */

export const YT_SCOPES = ["https://www.googleapis.com/auth/youtube.readonly", "https://www.googleapis.com/auth/yt-analytics.readonly"];
const NAME = YT_SOURCE_NAME;
const DATA = "https://youtube.googleapis.com/youtube/v3";
const REPORTS = "https://youtubeanalytics.googleapis.com/v2/reports";

const usual = googleProblem(NAME, "YouTube Data API v3 or YouTube Analytics API", "Google refused. This Google account may not own that channel, or the sign-in didn't allow reading YouTube.");

/** YouTube answers a used-up quota with 403, and an account with no channel with 401; the rest is as other Google sources. */
function problem(error: GoogleApiError): Error {
  if (error.reasons.some((reason) => /^(quotaExceeded|dailyLimitExceeded|(userR|r)ateLimitExceeded)$/.test(reason))) {
    return new UnavailableError(`${NAME}'s limit is used up for now. The data already loaded is kept; try again later.`);
  }
  if (error.reasons.includes("youtubeSignupRequired")) return new ConflictError("This Google account has no YouTube channel. Connect again and choose the account or channel to load.");
  if (error.reasons.includes("accessNotConfigured")) return usual(new GoogleApiError(error.status, "SERVICE_DISABLED", error.detail));
  return usual(error);
}

const request = <T>(url: string, token: string, refused = problem) => googleRequest<T>(NAME, url, token, refused);

export type YtChoice = { channelId: string | null; channelTitle: string | null };
export type YtChannel = { channelId: string; title: string; handle: string | null };
type ChannelAnswer = { id?: string; snippet?: { title?: string; customUrl?: string }; contentDetails?: { relatedPlaylists?: { uploads?: string } }; statistics?: { videoCount?: string } };

/** The channels the signed-in account owns. */
function ownChannels(token: string, part: string): Promise<ChannelAnswer[]> {
  return allPages<{ items?: ChannelAnswer[] }, ChannelAnswer>(
    NAME,
    10,
    (pageToken) => request(`${DATA}/channels?${new URLSearchParams({ part, mine: "true", maxResults: String(YT_PAGE_SIZE), ...(pageToken ? { pageToken } : {}) })}`, token),
    (page) => page.items,
  );
}

/** The uploads playlist's videos, up to a limit of pages. */
async function uploadsOf(token: string, playlist: string, channel: ChannelAnswer): Promise<YtUpload[]> {
  const uploads: YtUpload[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < YT_MAX_UPLOAD_PAGES; page += 1) {
    const query = new URLSearchParams({ part: "contentDetails", playlistId: playlist, maxResults: String(YT_PAGE_SIZE), ...(pageToken ? { pageToken } : {}) });
    let answer: { items?: YtUpload[]; nextPageToken?: string };
    try {
      answer = await request(`${DATA}/playlistItems?${query}`, token, (error) => (error.status === 404 ? error : problem(error)));
    } catch (error) {
      if (!(error instanceof GoogleApiError)) throw error;
      // A channel with no videos may have no uploads list to read. With videos, a missing list is a real problem.
      if (channel.statistics?.videoCount === "0") return [];
      throw problem(error);
    }
    uploads.push(...(answer.items ?? []));
    pageToken = answer.nextPageToken || undefined;
    if (!pageToken) break;
  }
  return uploads;
}

async function load(token: string, row: SourceRow, now: Date) {
  const channelId = String(row.channel_id);
  const channel = (await ownChannels(token, "id,snippet,contentDetails,statistics")).find((entry) => entry.id === channelId);
  if (!channel) throw new ConflictError(`The Google account signed in doesn't own the channel ${row.channel_title ?? channelId}. Choose another channel, or connect again as the one that does.`);
  const title = channel.snippet?.title?.trim().slice(0, 300) || channelId;
  const days = await request<YtReport>(`${REPORTS}?${ytDailyQuery(channelId, ytWindow(now))}`, token);
  const playlist = channel.contentDetails?.relatedPlaylists?.uploads;
  const ids = playlist ? newestVideoIds(await uploadsOf(token, playlist, channel)) : [];
  const videos: YtVideo[] = [];
  for (let start = 0; start < ids.length; start += YT_PAGE_SIZE) {
    const query = new URLSearchParams({ part: "id,snippet,contentDetails,statistics,status", id: ids.slice(start, start + YT_PAGE_SIZE).join(",") });
    videos.push(...((await request<{ items?: YtVideo[] }>(`${DATA}/videos?${query}`, token)).items ?? []));
  }
  const byName: Record<string, Array<Array<string | null>>> = { youtube_daily: ytDayRows(days, title), youtube_videos: ytVideoRows(videos, title) };
  return YT_TABLES.map((table) => ({ name: table.table, columns: table.columns, rows: byName[table.table] }));
}

export const youtube = googleSource<YtChoice>({
  product: "youtube",
  table: "analytics_youtube_connections",
  name: NAME,
  columns: ["channel_id", "channel_title"],
  scope: YT_SCOPES,
  scopeRefused: "The sign-in didn't allow everything Tohyee needs to read YouTube. Connect again and tick both YouTube boxes.",
  prefix: YT_TABLE_PREFIX,
  loadTableName: YT_LOAD_TABLE_NAME,
  tables: YT_TABLES.map((table) => table.table),
  toConnection: (row) => ({ channelId: (row.channel_id as string | null) ?? null, channelTitle: (row.channel_title as string | null) ?? null }),
  chosen: (row) => Boolean(row.channel_id),
  chooseFirst: "Choose the YouTube channel to load first.",
  fileName: (row) => String(row.channel_title ?? row.channel_id ?? ""),
  load,
  auditKey: "youtube",
});

/**
 * Starts the sign-in, unless a table someone made earlier already has a name
 * starting with youtube_: loading replaces every table with that prefix, so
 * theirs would be lost. New ones can't be made (YT8).
 */
export async function startYoutubeConnect(tx: OrgTx, origin: string): Promise<{ url: string }> {
  await requireAnalytics(tx);
  const taken = await tx.query<{ table_name: string }>(
    "select table_name from analytics_sources where starts_with(table_name, $1) union select table_name from analytics_shaped_tables where starts_with(table_name, $1) order by 1",
    [YT_TABLE_PREFIX],
  );
  if (taken.rows.length) {
    throw new ConflictError(`Names starting with ${YT_TABLE_PREFIX} are kept for YouTube, and you already have ${taken.rows.map((row) => row.table_name).join(", ")}. Set that data up again under another table name and remove the old one, then connect.`);
  }
  return youtube.startConnect(tx, origin);
}

/** The channels the connected Google account owns, by name. */
export async function listYtChannels(organisation: OrganisationRecord, actor: Actor): Promise<YtChannel[]> {
  const { token } = await youtube.connection(organisation, actor);
  return (await ownChannels(await token(), "id,snippet"))
    .flatMap((entry) => (isVideoId(entry.id) ? [{ channelId: entry.id, title: (entry.snippet?.title?.trim() || entry.id).slice(0, 300), handle: entry.snippet?.customUrl?.slice(0, 100) || null }] : []))
    .sort((a, b) => a.title.localeCompare(b.title));
}

/** Chooses the channel and nightly loading (YT2). A new channel drops the tables to start again (the caller drops them after this commits). */
export async function saveYtSettings(tx: OrgTx, input: { channelId?: unknown; reloadDaily?: unknown }, available: YtChannel[] | null) {
  await requireAnalytics(tx);
  const row = await youtube.read(tx, true);
  if (!row) throw new NotFoundError(`${NAME} isn't connected.`);
  let chosen: YtChannel | null = null;
  if (input.channelId !== undefined && input.channelId !== row.channel_id) {
    chosen = available?.find((entry) => entry.channelId === input.channelId) ?? null;
    if (!chosen) throw new ValidationError("That isn't a YouTube channel this Google account owns. Open the list again.");
  }
  if (!chosen && !row.channel_id) throw new ValidationError("Choose the YouTube channel to load.");
  if (input.reloadDaily !== undefined && typeof input.reloadDaily !== "boolean") throw new ValidationError("reloadDaily must be true or false.");
  const reloadDaily = input.reloadDaily === undefined ? row.reload_daily : input.reloadDaily;
  await tx.query("update analytics_youtube_connections set channel_id = coalesce($1, channel_id), channel_title = coalesce($2, channel_title), reload_daily = $3, updated_at = now() where id = true", [
    chosen?.channelId ?? null,
    chosen?.title ?? null,
    reloadDaily,
  ]);
  await writeAuditEvent(tx, { eventType: "analytics.youtube_settings_saved", entityType: "analytics_youtube_connection", entityId: "youtube", details: { channelId: chosen?.channelId ?? row.channel_id, reloadDaily } });
  return { connection: youtube.connectionOf((await youtube.read(tx))!, true), startAgain: Boolean(chosen) && Boolean(row.channel_id) };
}
