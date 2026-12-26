import { isIP } from "node:net";
import { PayloadTooLargeError, ValidationError } from "@/lib/errors";
import type { Position } from "@/lib/farming/geometry";
import { fetchChecked } from "@/lib/net/checked-connect";
import { readLimitedBytes } from "@/lib/net/limited-body";
import { assertOrganisationMayReach } from "@/lib/network/organisation-reach";

/*
 * Talking to a person's own openpasture server over its HTTP API (VF1-VF8).
 * Tohyee only reads it, and on a button press sends paddock shapes to it.
 * Tohyee never calls the routes that start a move, set a herd's boundary or
 * reach collars: moving stock and setting fences stay with a person in
 * openpasture.
 *
 * What comes back is another program's data: every field is checked and cut
 * to length here, and anything that isn't what openpasture documents is
 * left out rather than trusted.
 */

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 4 * 1024 * 1024;

export type OpenpastureServer = { version: string | null };
export type OpenpastureHerd = { id: string; name: string; species: string | null; count: number | null; paddockId: string | null };
export type OpenpasturePaddock = { id: string; name: string; areaHa: number | null; status: string | null };
export type OpenpastureCollar = {
  id: string;
  name: string;
  herdId: string | null;
  lastSeen: string | null;
  battery: number | null;
  state: "inside" | "warning" | "outside" | "unknown";
  point: Position | null;
  firmware: string | null;
  simulated: boolean;
  parked: boolean;
};
export type OpenpastureAlert = { id: string; kind: string; severity: "info" | "warning" | "critical"; status: "open" | "acked"; herdId: string | null; title: string; openedAt: string | null };
export type OpenpastureState = { farmName: string | null; herds: OpenpastureHerd[]; paddocks: OpenpasturePaddock[] };

export class OpenpastureError extends Error {
  constructor(
    message: string,
    readonly status: number | null = null,
  ) {
    super(message);
  }
}

type Fetch = (url: string, init: RequestInit, addresses: readonly string[]) => Promise<Response>;
let fetcher: Fetch = fetchChecked;

/** Tests point Tohyee at a fake openpasture. */
export function setOpenpastureFetchForTests(next: Fetch | null): void {
  fetcher = next ?? fetchChecked;
}

/**
 * The address a person typed, as Tohyee keeps it: http or https, a host and
 * maybe a port, no user name, query or path. openpasture usually runs on the
 * farm's own network, so local addresses are allowed; link-local addresses
 * (169.254.x.x, where cloud servers keep their metadata) and multicast are not.
 * Where the address leads is checked each time it's called.
 */
export function parseOpenpastureAddress(input: unknown): string {
  const text = typeof input === "string" ? input.trim() : "";
  if (!text) throw new ValidationError("Type openpasture's address, such as http://192.168.1.20:7878.");
  if (text.length > 300) throw new ValidationError("That address is too long.");
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `http://${text}`);
  } catch {
    throw new ValidationError("That isn't a web address. Type it like http://192.168.1.20:7878.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new ValidationError("The address has to start with http:// or https://.");
  if (url.username || url.password) throw new ValidationError("Leave the user name and password out of the address; the token goes in its own box.");
  if (url.search || url.hash) throw new ValidationError("Leave anything after ? or # out of the address.");
  if (url.pathname !== "/" && url.pathname !== "") throw new ValidationError("Use openpasture's address on its own, without a path after it.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) === 4) {
    const [a, b] = host.split(".").map(Number);
    if ((a === 169 && b === 254) || a >= 224 || a === 0) throw new ValidationError("That address can't be openpasture's.");
  } else if (isIP(host) === 6) {
    const lower = host.toLowerCase();
    if (lower.startsWith("fe8") || lower.startsWith("fe9") || lower.startsWith("fea") || lower.startsWith("feb") || lower.startsWith("ff")) throw new ValidationError("That address can't be openpasture's.");
  }
  return `${url.protocol}//${url.host}`;
}

/** The token as typed: openpasture's are letters and digits, maybe with a prefix and underscores. */
export function parseOpenpastureToken(input: unknown): string {
  const text = typeof input === "string" ? input.trim() : "";
  if (!text) throw new ValidationError("Paste openpasture's app token (openpasture token prints it).");
  if (text.length > 200 || !/^[A-Za-z0-9_.-]+$/.test(text)) throw new ValidationError("That doesn't look like an openpasture token.");
  return text;
}

const text = (value: unknown, max = 100): string | null => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null);
const id = (value: unknown): string | null => (typeof value === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(value) ? value : null);
const number = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
const time = (value: unknown): string | null => {
  const shown = text(value, 40);
  return shown && !Number.isNaN(Date.parse(shown)) ? new Date(shown).toISOString() : null;
};
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value.slice(0, 5000) : []);
const record = (value: unknown): Record<string, unknown> => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

function point(value: unknown): Position | null {
  if (!Array.isArray(value) || value.length < 2) return null;
  const [lon, lat] = value;
  if (typeof lon !== "number" || typeof lat !== "number" || Math.abs(lon) > 180 || Math.abs(lat) > 90) return null;
  return [lon, lat];
}

export function parseServer(body: unknown): OpenpastureServer {
  return { version: text(record(body).version, 40) };
}

export function parseHerd(value: unknown): OpenpastureHerd | null {
  const row = record(value);
  const herdId = id(row.id);
  if (!herdId) return null;
  const count = number(row.count);
  return { id: herdId, name: text(row.name) ?? herdId, species: text(row.species, 20), count: count !== null && count >= 0 ? Math.round(count) : null, paddockId: id(row.paddock_id) };
}

export function parsePaddock(value: unknown): OpenpasturePaddock | null {
  const row = record(value);
  const paddockId = id(row.id);
  if (!paddockId) return null;
  return { id: paddockId, name: text(row.name, 60) ?? paddockId, areaHa: number(row.area_ha), status: text(row.status, 20) };
}

export function parseState(body: unknown): OpenpastureState {
  const row = record(body);
  return {
    farmName: text(record(row.farm).name),
    herds: list(row.herds).map(parseHerd).filter((herd): herd is OpenpastureHerd => herd !== null),
    paddocks: list(row.paddocks).map(parsePaddock).filter((paddock): paddock is OpenpasturePaddock => paddock !== null),
  };
}

const COLLAR_STATES = new Set(["inside", "warning", "outside", "unknown"]);

export function parseCollar(value: unknown): OpenpastureCollar | null {
  const row = record(value);
  const collarId = id(row.id);
  if (!collarId) return null;
  const battery = number(row.battery);
  const state = typeof row.state === "string" && COLLAR_STATES.has(row.state) ? (row.state as OpenpastureCollar["state"]) : "unknown";
  return {
    id: collarId,
    name: text(row.name, 60) ?? collarId,
    herdId: id(row.herd_id),
    lastSeen: time(row.last_seen),
    battery: battery !== null && battery >= 0 && battery <= 1 ? battery : null,
    state,
    point: point(record(row.last_fix).point),
    firmware: text(row.fw, 40),
    simulated: row.simulated === true,
    parked: Boolean(text(row.parked_at, 40)),
  };
}

const SEVERITIES = new Set(["info", "warning", "critical"]);

export function parseAlert(value: unknown): OpenpastureAlert | null {
  const row = record(value);
  const alertId = id(row.id);
  if (!alertId || (row.status !== "open" && row.status !== "acked")) return null;
  return {
    id: alertId,
    kind: text(row.kind, 40) ?? "alert",
    severity: typeof row.severity === "string" && SEVERITIES.has(row.severity) ? (row.severity as OpenpastureAlert["severity"]) : "info",
    status: row.status,
    herdId: id(row.herd_id),
    title: text(row.title, 200) ?? "An alert",
    openedAt: time(row.opened_at),
  };
}

/** A shape openpasture takes: one outline (a Polygon). Tohyee's paddocks in more than one piece aren't sent (VF5). */
export type SendableShape = { type: "Polygon"; coordinates: Position[][] };

export type OpenpastureClient = {
  server(): Promise<OpenpastureServer>;
  state(): Promise<OpenpastureState>;
  collars(): Promise<OpenpastureCollar[]>;
  alerts(): Promise<OpenpastureAlert[]>;
  createPaddock(input: { name: string; geometry: SendableShape }): Promise<OpenpasturePaddock>;
  /** null when openpasture no longer has that paddock. */
  updatePaddock(paddockId: string, input: { name: string; geometry: SendableShape }): Promise<OpenpasturePaddock | null>;
};

async function readBody(response: Response): Promise<unknown> {
  let raw: string;
  try {
    raw = (await readLimitedBytes(response, MAX_BYTES, "openpasture's answer")).toString("utf8");
  } catch (error) {
    throw new OpenpastureError(error instanceof PayloadTooLargeError ? "openpasture sent back more than Tohyee reads at once." : "openpasture stopped part way through its answer. Try again.");
  }
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/** The person-facing reason a call failed. openpasture's own error text is shown only as a quoted reason, cut short. */
function failure(status: number, body: unknown): OpenpastureError {
  if (status === 401 || status === 403) return new OpenpastureError("openpasture didn't accept the token. Copy it again from openpasture (openpasture token) and save it here.", status);
  if (status === 429) return new OpenpastureError("openpasture asked Tohyee to slow down. Try again in a minute.", status);
  const reason = text(record(body).error, 200);
  if (status >= 500) return new OpenpastureError(`openpasture had a problem${reason ? ` ("${reason}")` : ""}. Try again, or look at openpasture's log.`, status);
  return new OpenpastureError(reason ? `openpasture said: "${reason}"` : `openpasture answered ${status}.`, status);
}

export function openpastureClient(address: string, token: string): OpenpastureClient {
  const call = async (method: string, path: string, body?: unknown): Promise<{ status: number; body: unknown }> => {
    let addresses: string[];
    try {
      addresses = await assertOrganisationMayReach(new URL(address).hostname, "virtual fencing");
    } catch (error) {
      if (error instanceof ValidationError) throw new OpenpastureError(error.message);
      throw error;
    }
    let response: Response;
    try {
      response = await fetcher(`${address}${path}`, {
        method,
        headers: { authorization: `Bearer ${token}`, accept: "application/json", ...(body === undefined ? {} : { "content-type": "application/json" }) },
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      }, addresses);
    } catch (error) {
      const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
      throw new OpenpastureError(
        timedOut
          ? `openpasture at ${address} didn't answer within ${TIMEOUT_MS / 1000} seconds. Check it's running and that this server can reach it.`
          : `Tohyee couldn't reach openpasture at ${address}. Check it's running, and the address and port.`,
      );
    }
    const parsed = await readBody(response);
    if (parsed === undefined) throw new OpenpastureError(`What answered at ${address} isn't openpasture's API. Check the address and port (openpasture's is usually 7878).`, response.status);
    return { status: response.status, body: parsed };
  };
  const ok = async (method: string, path: string, body?: unknown): Promise<unknown> => {
    const result = await call(method, path, body);
    if (result.status < 200 || result.status >= 300) throw failure(result.status, result.body);
    return result.body;
  };

  return {
    server: async () => parseServer(await ok("GET", "/api/server")),
    state: async () => parseState(await ok("GET", "/api/state")),
    collars: async () => list(await ok("GET", "/api/collars")).map(parseCollar).filter((collar): collar is OpenpastureCollar => collar !== null),
    alerts: async () => list(await ok("GET", "/api/alerts?status=open&limit=200")).map(parseAlert).filter((alert): alert is OpenpastureAlert => alert !== null),
    createPaddock: async (input) => {
      const paddock = parsePaddock(await ok("POST", "/api/paddocks", input));
      if (!paddock) throw new OpenpastureError("openpasture didn't say which paddock it made.");
      return paddock;
    },
    updatePaddock: async (paddockId, input) => {
      if (!id(paddockId)) return null;
      const result = await call("PATCH", `/api/paddocks/${encodeURIComponent(paddockId)}`, input);
      if (result.status === 404) return null;
      if (result.status < 200 || result.status >= 300) throw failure(result.status, result.body);
      return parsePaddock(result.body);
    },
  };
}
