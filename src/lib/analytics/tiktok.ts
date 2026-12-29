import { randomBytes } from "node:crypto";
import { writeAuditEvent } from "@/lib/audit";
import { dropTablesWithPrefix, mergeTableWindows, tablesWithPrefix } from "@/lib/analytics/engine";
import { rebuildShapedTablesForTables, shapesUsing } from "@/lib/analytics/shaped-tables";
import { type LoadRun, requireAnalytics, RUN_COLUMNS, type RunRow, toRun } from "@/lib/analytics/sources";
import {
  canReadTikTokReports,
  extraTikTokPermissions,
  TIKTOK_API,
  TIKTOK_CALLBACK_PATH,
  TIKTOK_LOAD_TABLE_NAME,
  TIKTOK_SOURCE_NAME,
  TIKTOK_TABLE_PREFIX,
  TIKTOK_TABLES,
  tiktokAdsRow,
  tiktokAuthorisationUrl,
  tiktokChangingFrom,
  tiktokChunks,
  type TikTokFailure,
  type TikTokList,
  tiktokPermissions,
  tiktokProblemKind,
  tiktokProblemText,
  tiktokReadAllPages,
  tiktokReportParams,
  type TikTokReportRow,
  tiktokTimeZone,
  tiktokWindow,
} from "@/lib/analytics/tiktok-reports";
import { isoDateAt } from "@/lib/dates";
import { type Actor, type OrgTx, withOrganisationTransaction } from "@/lib/db/org-transaction";
import { providerFetch } from "@/lib/email/oauth-providers";
import { ConflictError, ForbiddenError, NotFoundError, UnavailableError, ValidationError } from "@/lib/errors";
import type { OrganisationRecord } from "@/lib/organisations/registry";
import { decryptSecret, encryptSecret, secretsAvailable } from "@/lib/secrets";

/*
 * TikTok ads as an Analytics data source (examples TTK1-TTK9), built like
 * Meta. An admin saves the organisation's own TikTok developer app, signs in
 * at TikTok, chooses the ad account, and Tohyee loads `tiktok_*` tables
 * nightly and by Refresh now. The secret and token are stored encrypted.
 * Network calls happen outside database transactions, and only ever read:
 * the one thing Tohyee asks TikTok to change is to end its own access when
 * someone disconnects.
 */

const STATE_MINUTES = 15;
const TIMEOUT_MS = 60_000;
/** Reads of one report that moved while it was being read, before giving up. */
const REPORT_TRIES = 3;

export type TikTokAppSettings = { appId: string | null; secretSaved: boolean };
export type TikTokConnection = {
  advertiserId: string | null;
  advertiserName: string | null;
  currency: string | null;
  timeZone: string | null;
  reloadDaily: boolean;
  needsReconnect: boolean;
  reconnectReason: string | null;
  loadedThrough: string | null;
  connectedByEmail: string;
  connectedAt: string;
};
export type TikTokStatus = { appReady: boolean; connection: TikTokConnection | null; lastLoad: LoadRun | null; tables: string[] };
export type TikTokAdAccount = { id: string; name: string; currency: string; timeZone: string | null; active: boolean };

type ConnectionRow = {
  access_token_ciphertext: string;
  granted_permissions: string;
  advertiser_id: string | null;
  advertiser_name: string | null;
  currency: string | null;
  time_zone: string | null;
  reload_daily: boolean;
  needs_reconnect: boolean;
  reconnect_reason: string | null;
  ads_loaded_through: string | null;
  connected_by_email: string;
  connected_at: Date;
};
type TikTokApp = { appId: string; secret: string };

async function connectionRow(tx: OrgTx, lock = false): Promise<ConnectionRow | null> {
  const result = await tx.query<ConnectionRow>(
    `select access_token_ciphertext, granted_permissions, advertiser_id, advertiser_name, currency, time_zone, reload_daily, needs_reconnect, reconnect_reason,
            ads_loaded_through::text, connected_by_email, connected_at
       from analytics_tiktok_connections where id = true${lock ? " for update" : ""}`,
  );
  return result.rows[0] ?? null;
}

function toConnection(row: ConnectionRow): TikTokConnection {
  return {
    advertiserId: row.advertiser_id,
    advertiserName: row.advertiser_name,
    currency: row.currency,
    timeZone: row.time_zone,
    reloadDaily: row.reload_daily,
    needsReconnect: row.needs_reconnect,
    reconnectReason: row.reconnect_reason,
    loadedThrough: row.ads_loaded_through,
    connectedByEmail: row.connected_by_email,
    connectedAt: new Date(row.connected_at).toISOString(),
  };
}

async function isLoading(tx: OrgTx): Promise<boolean> {
  const busy = await tx.query("select 1 from analytics_load_runs where source_id is null and table_name = $1 and status = 'running' and started_at > now() - interval '1 hour'", [
    TIKTOK_LOAD_TABLE_NAME,
  ]);
  return busy.rows.length > 0;
}

/** Whether the app is saved, the connection (if any), its last load and the tables. Anyone in the organisation. */
export async function getTikTokStatus(tx: OrgTx): Promise<TikTokStatus> {
  await requireAnalytics(tx);
  const row = await connectionRow(tx);
  const last = await tx.query<RunRow>(`select ${RUN_COLUMNS} from analytics_load_runs where source_id is null and table_name = $1 order by started_at desc, id desc limit 1`, [
    TIKTOK_LOAD_TABLE_NAME,
  ]);
  return {
    appReady: Boolean(await appRow(tx)),
    connection: row ? toConnection(row) : null,
    lastLoad: last.rows[0] ? toRun(last.rows[0]) : null,
    tables: TIKTOK_TABLES.map((table) => table.table),
  };
}

// The organisation's TikTok app --------------------------------------------------------------

async function appRow(tx: OrgTx): Promise<{ app_id: string; app_secret_ciphertext: string } | null> {
  const result = await tx.query<{ app_id: string; app_secret_ciphertext: string }>("select app_id, app_secret_ciphertext from analytics_tiktok_apps where id = true");
  return result.rows[0] ?? null;
}

/** The saved app, without its secret. Admins and owners (the route checks). */
export async function getTikTokApp(tx: OrgTx): Promise<TikTokAppSettings> {
  await requireAnalytics(tx);
  const row = await appRow(tx);
  return { appId: row?.app_id ?? null, secretSaved: Boolean(row) };
}

/** Saves the App ID and secret (kept when left blank). A different app needs signing in again: a token belongs to its app. */
export async function saveTikTokApp(tx: OrgTx, input: { appId?: unknown; appSecret?: unknown }): Promise<TikTokAppSettings> {
  await requireAnalytics(tx);
  if (!secretsAvailable()) throw new UnavailableError("The server has no TOHYEE_SECRET_KEY, so it can't store the TikTok app's secret.");
  const appId = typeof input.appId === "string" ? input.appId.trim() : "";
  if (!/^[0-9]{5,30}$/.test(appId)) throw new ValidationError("The App ID is only digits, from My Apps › your app › Basic Information.");
  const secret = typeof input.appSecret === "string" ? input.appSecret.trim() : "";
  if (secret && !/^[\x21-\x7e]{8,200}$/.test(secret)) throw new ValidationError("That doesn't look like the app's Secret. Copy it again from My Apps › your app › Basic Information.");
  const current = await appRow(tx);
  const changed = Boolean(current && current.app_id !== appId);
  if (!secret && (!current || changed)) throw new ValidationError("Enter the app's Secret.");
  await tx.query(
    `insert into analytics_tiktok_apps (id, app_id, app_secret_ciphertext, updated_by_email) values (true, $1, $2, $3)
     on conflict (id) do update set app_id = excluded.app_id, app_secret_ciphertext = excluded.app_secret_ciphertext,
            updated_by_email = excluded.updated_by_email, updated_at = now()`,
    [appId, secret ? encryptSecret(secret) : current!.app_secret_ciphertext, tx.actor.email],
  );
  if (changed) await tx.query("update analytics_tiktok_connections set needs_reconnect = true, reconnect_reason = 'a different TikTok app was saved', updated_at = now() where id = true");
  await writeAuditEvent(tx, { eventType: "analytics.tiktok_app_saved", entityType: "analytics_tiktok_app", entityId: "tiktok", details: { appId, secretChanged: Boolean(secret) } });
  return getTikTokApp(tx);
}

async function tiktokApp(tx: OrgTx): Promise<TikTokApp> {
  const row = await appRow(tx);
  if (!row) throw new ConflictError("TikTok isn't set up yet. An admin needs to save the TikTok app's App ID and Secret first (Set up TikTok).");
  return { appId: row.app_id, secret: decryptSecret(row.app_secret_ciphertext) };
}

// Connecting (TTK1) --------------------------------------------------------------------------

/** TikTok's sign-in address, with a one-time state tied to this admin. The route checks the role. */
export async function startTikTokConnect(tx: OrgTx, origin: string): Promise<{ url: string }> {
  await requireAnalytics(tx);
  if (!tx.actor.userId) throw new ForbiddenError("Sign in to connect TikTok.");
  if (!secretsAvailable()) throw new UnavailableError("The server has no TOHYEE_SECRET_KEY, so it can't store TikTok's sign-in.");
  const app = await tiktokApp(tx);
  // A table someone loaded under these names before TikTok was a source would be replaced, and dropped on disconnecting.
  const taken = await tx.query<{ table_name: string }>(
    "select table_name from analytics_sources where starts_with(table_name, $1) union all select table_name from analytics_shaped_tables where starts_with(table_name, $1)",
    [TIKTOK_TABLE_PREFIX],
  );
  if (taken.rows.length) throw new ConflictError(`Another source already uses the table ${taken.rows[0].table_name}. Remove that source, or set it up again under another table name, then connect TikTok.`);
  const state = `${tx.organisationId}.${randomBytes(24).toString("base64url")}`;
  await tx.query("delete from analytics_tiktok_states where created_at < now() - interval '1 day'");
  await tx.query("insert into analytics_tiktok_states (state, user_id) values ($1, $2)", [state, tx.actor.userId]);
  return { url: tiktokAuthorisationUrl({ appId: app.appId, redirectUri: `${origin.replace(/\/+$/, "")}${TIKTOK_CALLBACK_PATH}`, state }) };
}

/** Checks a sign-in's state (unused, under 15 minutes old, the same admin) and marks it used, before the code is exchanged. */
export async function claimTikTokState(tx: OrgTx, state: string): Promise<TikTokApp> {
  await requireAnalytics(tx);
  const found = await tx.query<{ user_id: string; fresh: boolean; used_at: string | null }>(
    "select user_id, created_at > now() - make_interval(mins => $2) as fresh, used_at from analytics_tiktok_states where state = $1 for update",
    [state, STATE_MINUTES],
  );
  const row = found.rows[0];
  if (!row || row.used_at || !row.fresh || row.user_id !== tx.actor.userId) {
    throw new ValidationError("That sign-in link has expired or was already used. Start connecting again.");
  }
  await tx.query("update analytics_tiktok_states set used_at = now() where state = $1", [state]);
  return tiktokApp(tx);
}

export type TikTokSignIn = { token: string; permissions: string[]; accounts: TikTokAdAccount[] };

/**
 * Exchanges the code and lists the ad accounts it reaches (network, no
 * transaction). Refused, with nothing stored, when the app can't read
 * reports or ad accounts, or no ad account was shared.
 */
export async function fetchTikTokSignIn(app: TikTokApp, code: string): Promise<TikTokSignIn> {
  const answer = await call<{ access_token?: string; scope?: unknown }>("oauth2/access_token/", "the sign-in", { body: { app_id: app.appId, secret: app.secret, auth_code: code } });
  if (typeof answer.access_token !== "string" || !answer.access_token) throw new ValidationError("TikTok didn't return a sign-in. Try connecting again.");
  const permissions = tiktokPermissions(answer.scope);
  if (!canReadTikTokReports(permissions)) {
    throw new ValidationError("The sign-in doesn't let Tohyee read reports. At TikTok, tick Reporting on the app, wait for TikTok to approve the change, then connect again.");
  }
  const accounts = await readAccounts(app, answer.access_token);
  if (!accounts.length) throw new ValidationError("TikTok shared no ad accounts with Tohyee. Connect again with the TikTok login that manages your ads, and tick the ad account.");
  return { token: answer.access_token, permissions, accounts };
}

/** Stores the sign-in (token encrypted). Connecting again keeps the ad account and what's loaded, if this sign-in reaches it. */
export async function saveTikTokSignIn(tx: OrgTx, signIn: TikTokSignIn): Promise<TikTokConnection> {
  await requireAnalytics(tx);
  await tx.query(
    `insert into analytics_tiktok_connections (id, access_token_ciphertext, granted_permissions, connected_by_email) values (true, $1, $2, $3)
     on conflict (id) do update set access_token_ciphertext = excluded.access_token_ciphertext, granted_permissions = excluded.granted_permissions,
            connected_by_email = excluded.connected_by_email, connected_at = now(), needs_reconnect = false, reconnect_reason = null, updated_at = now()`,
    [encryptSecret(signIn.token), signIn.permissions.join(","), tx.actor.email],
  );
  const row = (await connectionRow(tx, true))!;
  if (row.advertiser_id && !signIn.accounts.some((account) => account.id === row.advertiser_id)) {
    // Loaded days stay until another account is chosen, which starts again.
    await tx.query("update analytics_tiktok_connections set advertiser_id = null, advertiser_name = null, currency = null, time_zone = null where id = true");
  }
  await writeAuditEvent(tx, { eventType: "analytics.tiktok_connected", entityType: "analytics_tiktok_connection", entityId: "tiktok", details: { permissions: signIn.permissions } });
  return toConnection((await connectionRow(tx))!);
}

// Talking to TikTok --------------------------------------------------------------------------

const RETRY_DELAYS_MS = [10_000, 30_000, 90_000];
let retryDelaysMs = RETRY_DELAYS_MS;
/** Tests don't wait between retries. */
export function setTikTokRetryDelaysForTests(delays: number[] | null): void {
  retryDelaysMs = delays ?? RETRY_DELAYS_MS;
}

class TikTokApiError extends Error {
  constructor(
    readonly failure: TikTokFailure,
    what: string,
  ) {
    super(tiktokProblemText(failure, what));
  }
  get kind() {
    return tiktokProblemKind(this.failure);
  }
}

type Envelope = { code?: unknown; message?: unknown; data?: unknown };

/** TikTok's envelope, or null for anything else (a gateway's error page, say). */
function parseAnswer(text: string): Envelope | null {
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
}

const pause = (attempt: number) => new Promise((resolve) => setTimeout(resolve, retryDelaysMs[attempt]));

/**
 * One question to TikTok: a GET with the token, or a POST of `body` (only
 * the sign-in and ending it). Answers its `data`. TikTok's refusals come as
 * HTTP 200 with a `code` other than 0. Limits are tried again after 10, 30
 * and 90 seconds; other passing troubles only once, as TikTok blocks an app
 * that keeps repeating questions that time out. The sign-in's code works
 * only once, so a POST is never repeated.
 */
async function call<T>(path: string, what: string, options: { token?: string; params?: Record<string, string>; body?: Record<string, string> }): Promise<T> {
  const url = `${TIKTOK_API}/${path}${options.params ? `?${new URLSearchParams(options.params)}` : ""}`;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.token) headers["Access-Token"] = options.token;
  if (options.body) headers["Content-Type"] = "application/json";
  for (let attempt = 0; ; attempt += 1) {
    let response: Response;
    let text: string;
    try {
      response = await providerFetch(url, {
        method: options.body ? "POST" : "GET",
        headers,
        ...(options.body ? { body: JSON.stringify(options.body) } : {}),
        redirect: "error",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      text = await response.text();
    } catch (error) {
      if (!options.body && attempt === 0) {
        await pause(attempt);
        continue;
      }
      throw new UnavailableError(`Couldn't reach TikTok: ${error instanceof Error ? error.message : String(error)}`);
    }
    const parsed = parseAnswer(text);
    if (response.ok && parsed?.code === 0) {
      if (!parsed.data || typeof parsed.data !== "object") throw new ValidationError("TikTok sent an answer Tohyee can't read.");
      return parsed.data as T;
    }
    const failure: TikTokFailure = {
      status: response.status,
      code: typeof parsed?.code === "number" ? parsed.code : null,
      message: typeof parsed?.message === "string" ? parsed.message : "",
    };
    const kind = tiktokProblemKind(failure);
    if (!options.body && ((kind === "limit" && attempt < retryDelaysMs.length) || (kind === "busy" && attempt === 0))) {
      await pause(attempt);
      continue;
    }
    throw new TikTokApiError(failure, what);
  }
}

const reconnectText = (reason: string | null) => `TikTok no longer accepts this sign-in${reason ? ` (${reason})` : ""}. An admin needs to connect again: Data sources › TikTok ads › Connect again.`;

/** Runs work with the sign-in; if TikTok refuses it, marks the connection so nothing loads until an admin connects again. */
async function withSignIn<T>(organisation: OrganisationRecord, actor: Actor, work: (row: ConnectionRow, app: TikTokApp, token: string) => Promise<T>): Promise<T> {
  const { row, app } = await withOrganisationTransaction(organisation, actor, async (tx) => {
    await requireAnalytics(tx);
    const row = await connectionRow(tx);
    if (!row) throw new NotFoundError("TikTok isn't connected.");
    return { row, app: await tiktokApp(tx) };
  });
  if (row.needs_reconnect) throw new ConflictError(reconnectText(row.reconnect_reason));
  try {
    return await work(row, app, decryptSecret(row.access_token_ciphertext));
  } catch (error) {
    if (!(error instanceof TikTokApiError && error.kind === "signin")) throw error;
    const reason = "it ended or was withdrawn";
    // Only if it's still the sign-in that was refused, not one made since.
    await withOrganisationTransaction(organisation, actor, (tx) =>
      tx.query("update analytics_tiktok_connections set needs_reconnect = true, reconnect_reason = $1, updated_at = now() where id = true and access_token_ciphertext = $2", [reason, row.access_token_ciphertext]),
    );
    throw new ConflictError(reconnectText(reason));
  }
}

// Choosing the ad account (TTK2) -------------------------------------------------------------

type AdvertiserInfo = { advertiser_id?: unknown; name?: unknown; currency?: unknown; timezone?: unknown; display_timezone?: unknown; status?: unknown };
const INFO_FIELDS = ["advertiser_id", "name", "currency", "timezone", "display_timezone", "status"];
const INFO_BATCH = 50;

async function readAccounts(app: TikTokApp, token: string): Promise<TikTokAdAccount[]> {
  const listed = await call<{ list?: Array<{ advertiser_id?: unknown; advertiser_name?: unknown }> }>("oauth2/advertiser/get/", "your ad accounts", {
    token,
    params: { app_id: app.appId, secret: app.secret },
  });
  const names = new Map<string, string>();
  for (const entry of listed.list ?? []) {
    if (typeof entry.advertiser_id === "string" && /^[0-9]{1,30}$/.test(entry.advertiser_id)) names.set(entry.advertiser_id, typeof entry.advertiser_name === "string" ? entry.advertiser_name : "");
  }
  const ids = [...names.keys()];
  const accounts: TikTokAdAccount[] = [];
  for (let start = 0; start < ids.length; start += INFO_BATCH) {
    const answer = await call<{ list?: AdvertiserInfo[] }>("advertiser/info/", "your ad accounts", {
      token,
      params: { advertiser_ids: JSON.stringify(ids.slice(start, start + INFO_BATCH)), fields: JSON.stringify(INFO_FIELDS) },
    });
    for (const entry of answer.list ?? []) {
      const id = String(entry.advertiser_id);
      if (!names.has(id)) continue;
      accounts.push({
        id,
        name: ((typeof entry.name === "string" && entry.name) || names.get(id) || `Ad account ${id}`).slice(0, 200),
        currency: typeof entry.currency === "string" ? entry.currency.slice(0, 10) : "",
        timeZone: tiktokTimeZone(entry.display_timezone, entry.timezone),
        active: entry.status === "STATUS_ENABLE",
      });
    }
  }
  return accounts.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

/** The ad accounts this sign-in reaches. Admins and owners. */
export async function listTikTokAccounts(organisation: OrganisationRecord, actor: Actor): Promise<TikTokAdAccount[]> {
  return withSignIn(organisation, actor, (_row, app, token) => readAccounts(app, token));
}

/**
 * Chooses the ad account and nightly loading. `available` is what TikTok
 * listed just now. `startAgain` when the account changed: the caller drops
 * the tables once this commits.
 */
export async function saveTikTokChoice(
  tx: OrgTx,
  input: { advertiserId?: unknown; reloadDaily?: unknown },
  available: TikTokAdAccount[] | null,
): Promise<{ connection: TikTokConnection; startAgain: boolean }> {
  await requireAnalytics(tx);
  const row = await connectionRow(tx, true);
  if (!row) throw new NotFoundError("TikTok isn't connected.");
  if (input.reloadDaily !== undefined && typeof input.reloadDaily !== "boolean") throw new ValidationError("reloadDaily must be true or false.");
  let startAgain = false;
  if (input.advertiserId !== undefined && input.advertiserId !== row.advertiser_id) {
    const account = available?.find((entry) => entry.id === input.advertiserId);
    if (!account) throw new ValidationError("That ad account isn't one this TikTok sign-in can see. Open the list again.");
    // A load under way would write the old account's days into the new one's table.
    if (await isLoading(tx)) throw new ConflictError("TikTok is loading. Try again when it's finished.");
    startAgain = true;
    await tx.query("update analytics_tiktok_connections set advertiser_id = $1, advertiser_name = $2, currency = $3, time_zone = $4, ads_loaded_through = null where id = true", [
      account.id,
      account.name,
      account.currency || null,
      account.timeZone,
    ]);
  } else if (!row.advertiser_id) throw new ValidationError("Choose the ad account to load.");
  await tx.query("update analytics_tiktok_connections set reload_daily = $1, updated_at = now() where id = true", [input.reloadDaily ?? row.reload_daily]);
  const saved = (await connectionRow(tx))!;
  await writeAuditEvent(tx, {
    eventType: "analytics.tiktok_settings_saved",
    entityType: "analytics_tiktok_connection",
    entityId: "tiktok",
    details: { advertiserId: saved.advertiser_id, reloadDaily: saved.reload_daily },
  });
  return { connection: toConnection(saved), startAgain };
}

export function dropTikTokTables(organisationId: string): Promise<string[]> {
  return dropTablesWithPrefix(organisationId, TIKTOK_TABLE_PREFIX);
}

// Loading (TTK3-TTK6) ------------------------------------------------------------------------

/** The ads report over the window, 30 days a question. */
async function readAds(row: ConnectionRow, token: string, today: string, window: { from: string; to: string }): Promise<Array<Array<string | null>>> {
  const rows: Array<Array<string | null>> = [];
  const changingFrom = tiktokChangingFrom(today);
  for (const chunk of tiktokChunks(window.from, window.to)) {
    let report: TikTokReportRow[] | null = null;
    for (let attempt = 0; report === null; attempt += 1) {
      if (attempt >= REPORT_TRIES) throw new ConflictError("TikTok's figures kept changing while Tohyee was reading them. The data already loaded is kept; try again later.");
      report = await tiktokReadAllPages((page) =>
        call<TikTokList<TikTokReportRow>>("report/integrated/get/", "the ads report", { token, params: tiktokReportParams(row.advertiser_id!, chunk.from, chunk.to, page) }),
      );
    }
    for (const entry of report) {
      const made = tiktokAdsRow(entry, chunk, row.currency, changingFrom);
      if (made) rows.push(made);
    }
  }
  return rows;
}

/**
 * Loads now (nightly, or Refresh now). The record of the load is written
 * before and after; TikTok is read with no transaction open. The first load
 * goes back 13 months, then only the new days and the ones that may still
 * change. The days are swapped in together: a load that fails changes nothing.
 */
export async function refreshTikTok(organisation: OrganisationRecord, actor: Actor, trigger: "schedule" | "manual", now = new Date()): Promise<LoadRun> {
  const runId = await withOrganisationTransaction(organisation, actor, async (tx) => {
    await requireAnalytics(tx);
    // Locked, so two loads can't both find that nothing is loading.
    const row = await connectionRow(tx, true);
    if (!row) throw new NotFoundError("TikTok isn't connected.");
    if (!row.advertiser_id) throw new ConflictError("Choose the TikTok ad account to load first.");
    if (await isLoading(tx)) throw new ConflictError("TikTok is loading already.");
    const run = await tx.query<{ id: string }>(
      `insert into analytics_load_runs (source_id, source_name, table_name, file_name, trigger, requested_by_email)
       values (null, $1, $2, $3, $4, $5) returning id::text`,
      [TIKTOK_SOURCE_NAME, TIKTOK_LOAD_TABLE_NAME, (row.advertiser_name ?? row.advertiser_id).slice(0, 500), trigger, trigger === "manual" ? actor.email : null],
    );
    return run.rows[0].id;
  });

  const began = performance.now();
  let rows: number | null = null;
  let error: string | null = null;
  let done: { advertiserId: string; through: string } | null = null;
  try {
    done = await withSignIn(organisation, actor, async (row, _app, token) => {
      const present = new Set(await tablesWithPrefix(organisation.id, TIKTOK_TABLE_PREFIX));
      const today = isoDateAt(now, row.time_zone || "UTC");
      const window = tiktokWindow(today, row.ads_loaded_through, TIKTOK_TABLES.every((table) => present.has(table.table)));
      const table = TIKTOK_TABLES[0];
      const ads = await readAds(row, token, today, window);
      rows = await mergeTableWindows(
        organisation.id,
        TIKTOK_TABLE_PREFIX,
        [{ name: table.table, columns: table.columns, rows: ads, days: { dateColumn: "date", from: window.from, through: window.to } }],
        "The TikTok data couldn't be loaded",
      );
      return { advertiserId: row.advertiser_id!, through: window.to };
    });
  } catch (caught) {
    error = caught instanceof Error ? caught.message : String(caught);
  }

  const run = await withOrganisationTransaction(organisation, actor, async (tx) => {
    if (done) await tx.query("update analytics_tiktok_connections set ads_loaded_through = $1, updated_at = now() where id = true and advertiser_id = $2", [done.through, done.advertiserId]);
    const result = await tx.query<RunRow>(
      `update analytics_load_runs set status = $2, finished_at = now(), rows_loaded = $3, milliseconds = $4, error = $5 where id = $1 returning ${RUN_COLUMNS}`,
      [runId, error ? "failed" : "ok", rows === null ? null : String(rows), Math.round(performance.now() - began), error],
    );
    return toRun(result.rows[0]);
  });
  if (done) {
    try {
      await rebuildShapedTablesForTables(organisation, actor, TIKTOK_TABLES.map((table) => table.table), trigger);
    } catch (caught) {
      console.warn("[tohyee] Shaped tables after loading TikTok:", caught instanceof Error ? caught.message : caught);
    }
  }
  return run;
}

/** Whether the nightly load should consider TikTok: an ad account chosen, nightly on, and the sign-in still good. */
export async function tiktokLoadsNightly(tx: OrgTx): Promise<boolean> {
  const row = await connectionRow(tx);
  return Boolean(row && row.advertiser_id && row.reload_daily && !row.needs_reconnect);
}

// Check setup (TTK8) -------------------------------------------------------------------------

export type TikTokCheck = { id: string; label: string; state: "ok" | "problem" | "warning" | "skipped"; text: string };

/** Goes through the setup and says plainly what to fix. Asks TikTok, changes nothing there. Admins and owners. */
export async function checkTikTokSetup(organisation: OrganisationRecord, actor: Actor): Promise<TikTokCheck[]> {
  const { app, row } = await withOrganisationTransaction(organisation, actor, async (tx) => {
    await requireAnalytics(tx);
    return { app: await appRow(tx), row: await connectionRow(tx) };
  });
  const checks: TikTokCheck[] = [
    secretsAvailable()
      ? { id: "server", label: "Server key", state: "ok", text: "The server can store TikTok's sign-in safely." }
      : { id: "server", label: "Server key", state: "problem", text: "The server has no TOHYEE_SECRET_KEY, so it can't store TikTok's sign-in. Whoever runs the server needs to set it." },
  ];
  if (!app) return [...checks, { id: "app", label: "TikTok app", state: "problem", text: "No TikTok app is saved yet. Follow the steps above, then save the App ID and Secret." }];
  if (!row) {
    return [...checks, { id: "signin", label: "Sign-in", state: "skipped", text: "The app is saved, but TikTok can only check it when you connect. Once TikTok has approved the app, choose Connect TikTok on the Data sources screen." }];
  }
  let accounts: TikTokAdAccount[];
  try {
    accounts = await listTikTokAccounts(organisation, actor);
  } catch (error) {
    return [...checks, { id: "signin", label: "Sign-in", state: "problem", text: error instanceof Error ? error.message : String(error) }];
  }
  checks.push({ id: "signin", label: "Sign-in", state: "ok", text: "TikTok accepts the app and the sign-in. It has no end date; it stops if you withdraw access at TikTok." });
  const extra = extraTikTokPermissions(tiktokPermissions(row.granted_permissions.split(",")));
  checks.push(
    extra.length
      ? {
          id: "permissions",
          label: "Permissions",
          state: "warning",
          text: `The app has more permissions than Tohyee needs (TikTok's numbers ${extra.join(", ")}). Tohyee never uses them. To be safe, untick everything but Reporting and Read Ad Account Information on the app at TikTok, then connect again.`,
        }
      : { id: "permissions", label: "Permissions", state: "ok", text: "The app has only the kinds of permission Tohyee needs. Tohyee only reads." },
  );
  const account = accounts.find((entry) => entry.id === row.advertiser_id);
  checks.push(
    !row.advertiser_id
      ? { id: "account", label: "Ad account", state: "warning", text: "No ad account chosen yet. Choose it on the Data sources screen." }
      : !account
        ? { id: "account", label: "Ad account", state: "problem", text: `This sign-in can no longer see ${row.advertiser_name ?? "the chosen ad account"}. Connect again and tick it when TikTok asks.` }
        : account.active
          ? { id: "account", label: "Ad account", state: "ok", text: `${account.name} (${account.currency}) can be read.` }
          : { id: "account", label: "Ad account", state: "warning", text: `${account.name} isn't active at TikTok (closed, or waiting for TikTok's review).` },
  );
  return checks;
}

// Disconnecting (TTK9) -----------------------------------------------------------------------

/**
 * Disconnects: deletes the token and the connection, then (after it commits)
 * asks TikTok to end the token and drops every `tiktok_*` table. The saved
 * app and the load history stay. Refused while a shaped table is built from
 * the data, or a load is running.
 */
export async function disconnectTikTok(organisation: OrganisationRecord, actor: Actor): Promise<void> {
  const { app, token } = await withOrganisationTransaction(organisation, actor, async (tx) => {
    await requireAnalytics(tx);
    const row = await connectionRow(tx, true);
    if (!row) throw new NotFoundError("TikTok isn't connected.");
    if (await isLoading(tx)) throw new ConflictError("TikTok is loading. Try again when it's finished.");
    const users = new Set<string>();
    for (const table of TIKTOK_TABLES) for (const name of await shapesUsing(tx, table.table)) users.add(name);
    if (users.size > 0) {
      const one = users.size === 1;
      throw new ConflictError(`The shaped table${one ? "" : "s"} ${[...users].join(", ")} ${one ? "uses" : "use"} TikTok data. Change or remove ${one ? "it" : "them"} first.`);
    }
    await tx.query("delete from analytics_tiktok_connections where id = true");
    await tx.query("delete from analytics_tiktok_states");
    await writeAuditEvent(tx, { eventType: "analytics.tiktok_disconnected", entityType: "analytics_tiktok_connection", entityId: "tiktok", details: { advertiserId: row.advertiser_id } });
    return { app: await appRow(tx), token: row.access_token_ciphertext };
  });
  // A courtesy: the token is already deleted here, so a failure doesn't matter.
  try {
    if (app) await call("oauth2/revoke_token/", "ending the sign-in", { body: { app_id: app.app_id, secret: decryptSecret(app.app_secret_ciphertext), access_token: decryptSecret(token) } });
  } catch {
    // Nothing more to do.
  }
  await dropTikTokTables(organisation.id);
}
