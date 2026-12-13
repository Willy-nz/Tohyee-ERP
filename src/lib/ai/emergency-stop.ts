import { writeAdminAuditEvent } from "@/lib/audit";
import { getAiFencePool } from "@/lib/db/pools";
import { coreQuery, type DbClient, withCoreTransaction, withTransaction } from "@/lib/db/transactions";
import { ForbiddenError, UnavailableError } from "@/lib/errors";

const LOCK = 2086863112;
const CHANNEL = 1;
const ORGANISATION_CHANNEL = 2;

export async function organisationAiStatus(organisationId: string, client?: DbClient): Promise<AiEmergencyStatus> {
  const sql = "select stopped, stopped_at from ai_organisation_stops where organisation_id = $1";
  const args = [organisationId];
  const r = client ? await client.query<{ stopped: boolean; stopped_at: Date | string }>(sql, args)
    : await coreQuery<{ stopped: boolean; stopped_at: Date | string }>(sql, args);
  return { stopped: r.rows[0]?.stopped ?? false, stoppedAt: r.rows[0] ? new Date(r.rows[0].stopped_at).toISOString() : null };
}

/** Lock all affected organisation scopes in a stable order before issuing credentials. */
export async function aiOrganisationsEnabled(client: DbClient, ids: readonly string[]): Promise<boolean> {
  for (const id of [...new Set(ids)].sort()) {
    const r = await client.query<{ locked: boolean }>(
      "select pg_try_advisory_xact_lock_shared($1, hashtext($2)) as locked", [ORGANISATION_CHANNEL, id],
    );
    if (!r.rows[0]?.locked || (await organisationAiStatus(id, client)).stopped) return false;
  }
  return true;
}

export type AiEmergencyStatus = { stopped: boolean; stoppedAt: string | null };

export async function aiEmergencyStatus(client?: DbClient, hold = false): Promise<AiEmergencyStatus> {
  const result = await (client ? client.query<{ stopped: boolean; stopped_at: Date | string | null }>(
    `select stopped, stopped_at from ai_emergency_state where singleton${hold ? " for share" : ""}`,
  ) : coreQuery<{ stopped: boolean; stopped_at: Date | string | null }>("select stopped, stopped_at from ai_emergency_state where singleton"));
  const row = result.rows[0];
  if (!row) throw new UnavailableError("The AI emergency state is unavailable.");
  return { stopped: row.stopped, stoppedAt: row.stopped_at ? new Date(row.stopped_at).toISOString() : null };
}

export async function requireAiEnabled(client?: DbClient): Promise<void> {
  if ((await aiEmergencyStatus(client, Boolean(client))).stopped) throw new ForbiddenError("AI is stopped on this Tohyee server.");
}

/**
 * Cover the whole dispatched tool, including separate tenant commits and
 * connectors. The stop waits for holders to drain before it confirms. This
 * does not undo a commit or an external action that has already happened.
 * Use a separate pool so tool database queries cannot starve behind fences.
 */
export async function withAiDispatch<T>(run: () => Promise<T>, organisationId?: string): Promise<T> {
  await requireAiEnabled();
  return withTransaction(getAiFencePool(), async (client) => {
    const locked = await client.query<{ locked: boolean }>("select pg_try_advisory_xact_lock_shared($1, $2) as locked", [LOCK, CHANNEL]);
    if (!locked.rows[0]?.locked) throw new ForbiddenError("AI emergency stop is being changed. No new AI work can start.");
    // A new stop could have completed while this request waited for a pool slot.
    if ((await aiEmergencyStatus(client)).stopped) throw new ForbiddenError("AI is stopped on this Tohyee server.");
    if (organisationId && !(await aiOrganisationsEnabled(client, [organisationId]))) throw new ForbiddenError("AI is stopped for this organisation.");
    return run();
  });
}

export async function setAiEmergencyStop(actor: { userId: string; email: string }, stopped: boolean): Promise<AiEmergencyStatus> {
  // Use the fence pool to avoid holding a normal core connection while waiting
  // for already-dispatched work that may itself need the normal core pool.
  return withTransaction(getAiFencePool(), async (client) => {
    await client.query("select pg_advisory_xact_lock($1, $2)", [LOCK, CHANNEL]);
    const before = await aiEmergencyStatus(client);
    if (before.stopped === stopped) return before;
    await client.query("update ai_emergency_state set stopped = $1, stopped_at = case when $1 then clock_timestamp() else stopped_at end where singleton", [stopped]);
    const revoked = stopped ? await client.query("update ai_access_tokens set revoked_at = clock_timestamp() where kind in ('key', 'connection') and revoked_at is null") : null;
    const expired = stopped ? await client.query("update oauth_authorization_codes set expires_at = least(expires_at, clock_timestamp()) where kind = 'connection' and used_at is null and expires_at > clock_timestamp()") : null;
    const requests = stopped ? await client.query("update oauth_authorization_requests set used_at = clock_timestamp() where used_at is null and resource like '%/api/mcp'") : null;
    await writeAdminAuditEvent(client, actor, {
      eventType: stopped ? "ai_emergency.stopped" : "ai_emergency.reopened",
      entityType: "server", entityId: "ai",
      details: { credentialsRevoked: revoked?.rowCount ?? 0, approvalsExpired: expired?.rowCount ?? 0, pendingRequestsExpired: requests?.rowCount ?? 0 },
    });
    return aiEmergencyStatus(client);
  });
}

export async function setOrganisationAiStop(actor: { userId: string; email: string }, organisationId: string, stopped: boolean): Promise<AiEmergencyStatus> {
  return withTransaction(getAiFencePool(), async (client) => {
    await client.query("select pg_advisory_xact_lock_shared($1, $2)", [LOCK, CHANNEL]);
    await client.query("select pg_advisory_xact_lock($1, hashtext($2))", [ORGANISATION_CHANNEL, organisationId]);
    const before = await organisationAiStatus(organisationId, client);
    if (before.stopped === stopped) return before;
    await client.query(
      `insert into ai_organisation_stops (organisation_id, stopped, stopped_at) values ($1, $2, clock_timestamp())
       on conflict (organisation_id) do update set stopped = excluded.stopped,
         stopped_at = case when excluded.stopped then excluded.stopped_at else ai_organisation_stops.stopped_at end`,
      [organisationId, stopped],
    );
    const revoked = stopped ? await client.query(
      "update ai_access_tokens set revoked_at = clock_timestamp() where organisation_id = $1 and kind in ('key','connection') and revoked_at is null",
      [organisationId],
    ) : null;
    const expired = stopped ? await client.query(
      `update oauth_authorization_codes set expires_at = least(expires_at, clock_timestamp())
       where kind = 'connection' and used_at is null and expires_at > clock_timestamp()
       and (organisation_id = $1 or choices @> jsonb_build_array(jsonb_build_object('organisationId', $1::text)))`,
      [organisationId],
    ) : null;
    await writeAdminAuditEvent(client, actor, {
      eventType: stopped ? "ai_organisation.stopped" : "ai_organisation.reopened",
      entityType: "organisation", entityId: organisationId,
      details: { grantsRevoked: revoked?.rowCount ?? 0, approvalsExpired: expired?.rowCount ?? 0 },
    });
    return organisationAiStatus(organisationId, client);
  });
}

export async function requireRecentAiRecoverySignIn(sessionId: string, userId: string, organisationId?: string): Promise<void> {
  const recent = await withCoreTransaction((client) => client.query(
    `select 1 from sessions where id = $1 and user_id = $2 and not two_step_pending
       and created_at > greatest(now() - interval '5 minutes',
         case when $3::text is null then (select stopped_at from ai_emergency_state where singleton)
           else (select stopped_at from ai_organisation_stops where organisation_id = $3) end)`,
    [sessionId, userId, organisationId ?? null],
  ));
  if (!recent.rowCount) throw new ForbiddenError("Sign out and sign in again before reopening AI connections.");
}
