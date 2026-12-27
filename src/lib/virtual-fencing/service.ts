import { writeAuditEvent } from "@/lib/audit";
import type { OrgTx } from "@/lib/db/org-transaction";
import { NotFoundError, UnavailableError, ValidationError } from "@/lib/errors";
import { requireFarmAccess } from "@/lib/farming/access";
import type { PaddockGeometry } from "@/lib/farming/geometry";
import { requireFarming } from "@/lib/farming/paddocks";
import { decryptSecret, encryptSecret, secretsAvailable } from "@/lib/secrets";
import { requireId } from "@/lib/validation";
import { openpastureVersionCheck, TESTED_COLLAR_PROTOCOL, TESTED_OPENPASTURE, type VersionCheck } from "@/lib/virtual-fencing/compat";
import {
  type OpenpastureAlert,
  type OpenpastureCollar,
  openpastureClient,
  type OpenpastureClient,
  OpenpastureError,
  type OpenpastureState,
  parseOpenpastureAddress,
  parseOpenpastureToken,
  type SendableShape,
} from "@/lib/virtual-fencing/openpasture";

/*
 * Virtual fencing (examples VF1-VF8, following common practice, not yet
 * reviewed). A farm connects to its own openpasture server, which runs the
 * OpenCollar collars. Tohyee is the record book beside it:
 *
 * - it reads herds, collars and open alerts from openpasture and shows them;
 * - on a button press it sends the farm's paddock shapes, so openpasture's
 *   map matches Tohyee's;
 * - it never starts a move, sets or changes a boundary, cues a collar, or
 *   suggests where or when stock should go. Those stay with a person in
 *   openpasture.
 */

export type PaddockSendState = "not_sent" | "sent" | "changed" | "missing" | "no_shape" | "pieces";

export type FencePaddock = { id: string; name: string; state: PaddockSendState; remoteId: string | null; sentAt: string | null; sentByEmail: string | null };

export type FenceHerd = {
  id: string;
  name: string;
  species: string | null;
  count: number | null;
  paddockName: string | null;
  collars: number;
  outside: number;
  warning: number;
  lowBattery: number;
  quiet: number;
};

export type FenceCollar = OpenpastureCollar & { herdName: string | null; quiet: boolean; lowBattery: boolean };

export type VirtualFencingStatus = {
  tested: { openpasture: string; collarProtocol: string };
  secretsAvailable: boolean;
  connection: null | {
    address: string;
    serverVersion: string | null;
    remoteFarmName: string | null;
    connectedByEmail: string;
    connectedAt: string;
    checkedAt: string;
  };
  /** Read from openpasture just now, or why it couldn't be. */
  live: null | { ok: true; version: VersionCheck; readAt: string; herds: FenceHerd[]; collars: FenceCollar[]; alerts: OpenpastureAlert[] } | { ok: false; error: string };
  paddocks: FencePaddock[];
};

/** A collar not heard from for this long is "quiet" on the page (VF3). */
export const QUIET_AFTER_MINUTES = 30;
/** Below this, a collar's battery is "low" on the page (VF3). */
export const LOW_BATTERY = 0.2;

type ConnectionRow = {
  address: string;
  token_encrypted: string;
  server_version: string | null;
  remote_farm_name: string | null;
  connected_by_email: string;
  connected_at: string;
  checked_at: string;
};

let clientFor: (address: string, token: string) => OpenpastureClient = openpastureClient;

/** Tests swap in a client of their own. */
export function setOpenpastureClientForTests(next: ((address: string, token: string) => OpenpastureClient) | null): void {
  clientFor = next ?? openpastureClient;
}

async function requireFarm(tx: OrgTx, farmIdInput: unknown): Promise<{ id: string; name: string }> {
  await requireFarming(tx);
  const farmId = requireId(farmIdInput, "farmId");
  const row = await tx.query<{ id: string; name: string }>("select id::text, name from farms where id = $1", [farmId]);
  if (!row.rows[0]) throw new NotFoundError("Farm not found.");
  await requireFarmAccess(tx, farmId);
  return row.rows[0];
}

async function connectionRow(tx: OrgTx, farmId: string): Promise<ConnectionRow | null> {
  const row = await tx.query<ConnectionRow>(
    `select address, token_encrypted, server_version, remote_farm_name, connected_by_email, connected_at::text, checked_at::text
       from virtual_fence_connections where farm_id = $1`,
    [farmId],
  );
  return row.rows[0] ?? null;
}

function tokenOf(row: ConnectionRow): string {
  if (!secretsAvailable()) throw new UnavailableError("This server's secret key isn't set, so the openpasture token can't be read. A server admin sets TOHYEE_SECRET_KEY.");
  return decryptSecret(row.token_encrypted);
}

type PaddockRow = { id: string; name: string; boundary_id: string | null; geometry: PaddockGeometry | null; remote_id: string | null; sent_boundary_id: string | null; sent_name: string | null; sent_at: string | null; sent_by_email: string | null };

async function paddockRows(tx: OrgTx, farmId: string): Promise<PaddockRow[]> {
  const rows = await tx.query<PaddockRow>(
    `select p.id::text, p.name, b.id::text as boundary_id, b.geometry,
            l.remote_id, l.boundary_id::text as sent_boundary_id, l.sent_name, l.sent_at::text, l.sent_by_email
       from paddocks p
       left join lateral (select pb.id, pb.geometry from paddock_boundaries pb where pb.paddock_id = p.id order by pb.id desc limit 1) b on true
       left join virtual_fence_paddock_links l on l.paddock_id = p.id
      where p.farm_id = $1 and p.status = 'active'`,
    [farmId],
  );
  return [...rows.rows].sort((a, b) => a.name.localeCompare(b.name, "en-NZ", { numeric: true, sensitivity: "base" }));
}

/** Where a paddock stands against openpasture (VF4-VF6). `remoteIds` is openpasture's paddocks when it could be read. */
export function sendState(row: Pick<PaddockRow, "boundary_id" | "geometry" | "remote_id" | "sent_boundary_id" | "sent_name" | "name">, remoteIds: ReadonlySet<string> | null): PaddockSendState {
  if (!row.boundary_id || !row.geometry) return "no_shape";
  if (row.geometry.type !== "Polygon") return "pieces";
  if (!row.remote_id) return "not_sent";
  if (remoteIds && !remoteIds.has(row.remote_id)) return "missing";
  return row.sent_boundary_id === row.boundary_id && row.sent_name === row.name ? "sent" : "changed";
}

function herdsWithCollars(state: OpenpastureState, collars: OpenpastureCollar[], now: number): { herds: FenceHerd[]; collars: FenceCollar[] } {
  const paddockNames = new Map(state.paddocks.map((paddock) => [paddock.id, paddock.name]));
  const herdNames = new Map(state.herds.map((herd) => [herd.id, herd.name]));
  const shown = collars
    .map((collar): FenceCollar => {
      const seen = collar.lastSeen ? Date.parse(collar.lastSeen) : null;
      return {
        ...collar,
        herdName: collar.herdId ? (herdNames.get(collar.herdId) ?? null) : null,
        quiet: !collar.parked && (seen === null || now - seen > QUIET_AFTER_MINUTES * 60_000),
        lowBattery: !collar.parked && collar.battery !== null && collar.battery < LOW_BATTERY,
      };
    })
    .sort((a, b) => (a.herdName ?? "~").localeCompare(b.herdName ?? "~", "en-NZ") || a.name.localeCompare(b.name, "en-NZ", { numeric: true }));
  const herds = state.herds.map((herd): FenceHerd => {
    const own = shown.filter((collar) => collar.herdId === herd.id && !collar.parked);
    return {
      id: herd.id,
      name: herd.name,
      species: herd.species,
      count: herd.count,
      paddockName: herd.paddockId ? (paddockNames.get(herd.paddockId) ?? null) : null,
      collars: own.length,
      outside: own.filter((collar) => collar.state === "outside").length,
      warning: own.filter((collar) => collar.state === "warning").length,
      lowBattery: own.filter((collar) => collar.lowBattery).length,
      quiet: own.filter((collar) => collar.quiet).length,
    };
  });
  return { herds, collars: shown.slice(0, 1000) };
}

/** The page: the connection, what openpasture says now, and the farm's paddocks against it (VF1-VF4, VF8). */
export async function getVirtualFencing(tx: OrgTx, farmIdInput: unknown, options: { now?: Date } = {}): Promise<VirtualFencingStatus> {
  const farm = await requireFarm(tx, farmIdInput);
  const row = await connectionRow(tx, farm.id);
  const paddocks = await paddockRows(tx, farm.id);
  const base = { tested: { openpasture: TESTED_OPENPASTURE, collarProtocol: TESTED_COLLAR_PROTOCOL }, secretsAvailable: secretsAvailable() };
  const listPaddocks = (remoteIds: ReadonlySet<string> | null): FencePaddock[] =>
    paddocks.map((paddock) => ({ id: paddock.id, name: paddock.name, state: sendState(paddock, remoteIds), remoteId: paddock.remote_id, sentAt: paddock.sent_at, sentByEmail: paddock.sent_by_email }));
  if (!row) return { ...base, connection: null, live: null, paddocks: listPaddocks(null) };
  const connection = {
    address: row.address,
    serverVersion: row.server_version,
    remoteFarmName: row.remote_farm_name,
    connectedByEmail: row.connected_by_email,
    connectedAt: row.connected_at,
    checkedAt: row.checked_at,
  };
  try {
    const client = clientFor(row.address, tokenOf(row));
    const [server, state, collars, alerts] = await Promise.all([client.server(), client.state(), client.collars(), client.alerts()]);
    const now = (options.now ?? new Date()).getTime();
    const { herds, collars: shown } = herdsWithCollars(state, collars, now);
    const order = { critical: 0, warning: 1, info: 2 } as const;
    return {
      ...base,
      connection: { ...connection, serverVersion: server.version ?? connection.serverVersion },
      live: {
        ok: true,
        version: openpastureVersionCheck(server.version),
        readAt: new Date(now).toISOString(),
        herds,
        collars: shown,
        alerts: [...alerts].sort((a, b) => order[a.severity] - order[b.severity] || (b.openedAt ?? "").localeCompare(a.openedAt ?? "")).slice(0, 200),
      },
      paddocks: listPaddocks(new Set(state.paddocks.map((paddock) => paddock.id))),
    };
  } catch (error) {
    if (error instanceof OpenpastureError || error instanceof UnavailableError) return { ...base, connection, live: { ok: false, error: error.message }, paddocks: listPaddocks(null) };
    throw error;
  }
}

/** Connects the farm (or changes its address or token), after checking openpasture answers with that token (VF1). Admins. */
export async function connectVirtualFencing(tx: OrgTx, farmIdInput: unknown, input: { address: unknown; token: unknown }): Promise<VirtualFencingStatus> {
  const farm = await requireFarm(tx, farmIdInput);
  const address = parseOpenpastureAddress(input.address);
  const existing = await connectionRow(tx, farm.id);
  // Leaving the token box empty keeps the saved token, for the address it was given for.
  const typed = typeof input.token === "string" && input.token.trim() ? parseOpenpastureToken(input.token) : null;
  if (!typed && !existing) parseOpenpastureToken(input.token);
  if (!typed && existing && existing.address !== address) throw new ValidationError("Paste the app token again: the saved one is only for the address it was saved with.");
  if (!secretsAvailable()) throw new ValidationError("This server's secret key isn't set, so Tohyee can't keep the openpasture token safely. A server admin sets TOHYEE_SECRET_KEY first.");
  const token = typed ?? tokenOf(existing!);
  const client = clientFor(address, token);
  let version: string | null;
  let farmName: string | null;
  try {
    // Reading the farm's state needs the token, so a wrong one is caught here.
    const [server, state] = await Promise.all([client.server(), client.state()]);
    version = server.version;
    farmName = state.farmName;
  } catch (error) {
    if (error instanceof OpenpastureError) throw new ValidationError(`Not saved. ${error.message}`);
    throw error;
  }
  await tx.query(
    `insert into virtual_fence_connections (farm_id, address, token_encrypted, server_version, remote_farm_name, checked_at, connected_by_email)
     values ($1, $2, $3, $4, $5, now(), $6)
     on conflict (farm_id) do update set address = excluded.address, token_encrypted = excluded.token_encrypted, server_version = excluded.server_version,
       remote_farm_name = excluded.remote_farm_name, checked_at = now(), connected_by_email = excluded.connected_by_email, connected_at = now()`,
    [farm.id, address, encryptSecret(token), version, farmName ? farmName.slice(0, 100) : null, tx.actor.email],
  );
  // A different openpasture has different paddocks: what was sent to the old one no longer counts.
  if (existing && existing.address !== address) await tx.query("delete from virtual_fence_paddock_links where farm_id = $1", [farm.id]);
  await writeAuditEvent(tx, {
    eventType: existing ? "virtual_fencing.connection_changed" : "virtual_fencing.connected",
    entityType: "farm",
    entityId: farm.id,
    details: { address, serverVersion: version, tokenChanged: Boolean(typed) },
  });
  return getVirtualFencing(tx, farm.id);
}

/** Disconnects: forgets the address, the token and what was sent. openpasture itself is left as it is (VF7). Admins. */
export async function disconnectVirtualFencing(tx: OrgTx, farmIdInput: unknown): Promise<VirtualFencingStatus> {
  const farm = await requireFarm(tx, farmIdInput);
  const removed = await tx.query("delete from virtual_fence_connections where farm_id = $1 returning address", [farm.id]);
  if (!removed.rowCount) throw new NotFoundError("This farm isn't connected to openpasture.");
  await tx.query("delete from virtual_fence_paddock_links where farm_id = $1", [farm.id]);
  await writeAuditEvent(tx, { eventType: "virtual_fencing.disconnected", entityType: "farm", entityId: farm.id, details: {} });
  return getVirtualFencing(tx, farm.id);
}

export type SendOutcome = { paddockId: string; name: string; outcome: "added" | "updated" | "added_again" | "already_there" | "skipped" | "failed"; reason: string | null };

const MAX_SEND = 300;

/**
 * Sends paddock shapes to openpasture (VF4-VF6): new ones are added, changed
 * ones updated, ones deleted in openpasture added again. Only the paddock's
 * name and outline go. Bookkeepers and up, on a button press; nothing sends
 * by itself.
 */
export async function sendPaddocksToOpenpasture(tx: OrgTx, farmIdInput: unknown, input: { paddockIds: unknown }): Promise<{ results: SendOutcome[]; status: VirtualFencingStatus }> {
  const farm = await requireFarm(tx, farmIdInput);
  const row = await connectionRow(tx, farm.id);
  if (!row) throw new ValidationError("Connect this farm to openpasture first.");
  if (!Array.isArray(input.paddockIds) || input.paddockIds.length === 0) throw new ValidationError("Choose the paddocks to send.");
  if (input.paddockIds.length > MAX_SEND) throw new ValidationError(`Send at most ${MAX_SEND} paddocks at a time.`);
  const wanted = new Set(input.paddockIds.map((value) => requireId(value, "paddockIds")));
  const rows = (await paddockRows(tx, farm.id)).filter((paddock) => wanted.has(paddock.id));
  if (rows.length !== wanted.size) throw new NotFoundError("A paddock chosen isn't one of this farm's current paddocks.");
  const client = clientFor(row.address, tokenOf(row));
  const results: SendOutcome[] = [];
  let unreachable: string | null = null;
  // What openpasture has now, so a paddock deleted there is added again rather than counted as up to date.
  let remoteIds: ReadonlySet<string> | null = null;
  try {
    remoteIds = new Set((await client.state()).paddocks.map((remote) => remote.id));
  } catch (error) {
    if (!(error instanceof OpenpastureError)) throw error;
    unreachable = error.message;
  }
  for (const paddock of rows) {
    const state = sendState(paddock, remoteIds);
    if (state === "no_shape") {
      results.push({ paddockId: paddock.id, name: paddock.name, outcome: "skipped", reason: "It has no shape on the map yet." });
      continue;
    }
    if (state === "pieces") {
      results.push({ paddockId: paddock.id, name: paddock.name, outcome: "skipped", reason: "It's in more than one piece; openpasture takes one outline a paddock. Split it in Tohyee first." });
      continue;
    }
    if (unreachable) {
      results.push({ paddockId: paddock.id, name: paddock.name, outcome: "failed", reason: unreachable });
      continue;
    }
    if (state === "sent") {
      results.push({ paddockId: paddock.id, name: paddock.name, outcome: "already_there", reason: null });
      continue;
    }
    const shape = { name: paddock.name, geometry: paddock.geometry as SendableShape };
    try {
      let outcome: SendOutcome["outcome"] = "added";
      let remote = paddock.remote_id ? await client.updatePaddock(paddock.remote_id, shape) : null;
      if (remote) outcome = "updated";
      else {
        if (paddock.remote_id) outcome = "added_again";
        remote = await client.createPaddock(shape);
      }
      await tx.query(
        `insert into virtual_fence_paddock_links (paddock_id, farm_id, remote_id, boundary_id, sent_name, sent_by_email)
         values ($1, $2, $3, $4, $5, $6)
         on conflict (paddock_id) do update set remote_id = excluded.remote_id, boundary_id = excluded.boundary_id, sent_name = excluded.sent_name,
           sent_by_email = excluded.sent_by_email, sent_at = now()`,
        [paddock.id, farm.id, remote.id, paddock.boundary_id, paddock.name, tx.actor.email],
      );
      results.push({ paddockId: paddock.id, name: paddock.name, outcome, reason: null });
    } catch (error) {
      if (!(error instanceof OpenpastureError)) throw error;
      // Not reached at all: the rest wouldn't get there either.
      if (error.status === null || error.status === 401 || error.status === 403) unreachable = error.message;
      results.push({ paddockId: paddock.id, name: paddock.name, outcome: "failed", reason: error.message });
    }
  }
  const sent = results.filter((result) => result.outcome === "added" || result.outcome === "updated" || result.outcome === "added_again");
  if (sent.length > 0) {
    await writeAuditEvent(tx, {
      eventType: "virtual_fencing.paddocks_sent",
      entityType: "farm",
      entityId: farm.id,
      details: { address: row.address, paddocks: sent.map((result) => ({ id: result.paddockId, name: result.name, outcome: result.outcome })) },
    });
  }
  return { results, status: await getVirtualFencing(tx, farm.id) };
}

export type { OpenpastureAlert, OpenpastureCollar };
