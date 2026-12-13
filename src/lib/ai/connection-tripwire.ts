import { writeAdminAuditEvent } from "@/lib/audit";
import { withCoreTransaction } from "@/lib/db/transactions";
import { sendSecurityAlert } from "@/lib/email/mailer";
import type { AiTokenIdentity } from "@/lib/ai/tokens";

const HIGH_IMPACT = new Set(["void_journals", "void_payment_batch", "remove_and_redo_bank_lines", "delete_analytics_dashboard"]);
export const DENIED_ACTION_LIMIT = 6;

/** A deliberately narrow first tripwire; normal errors or stale catalogues do not count. */
export async function noteDeniedAiAction(identity: AiTokenIdentity, tool: string): Promise<boolean> {
  if (!HIGH_IMPACT.has(tool)) return false;
  const { tokenId, connectionGroup } = identity;
  const owner = identity.person ?? identity.user;
  const revoked = await withCoreTransaction(async (client) => {
    if (connectionGroup) await client.query("select pg_advisory_xact_lock(hashtext($1))", [`ai-connection-group:${connectionGroup}`]);
    const key = connectionGroup ? `group:${connectionGroup}` : `key:${tokenId}`;
    const counted = await client.query<{ attempts: number }>(
      `insert into ai_denied_actions (connection_key, window_at, attempts)
       values ($1, now(), 1)
       on conflict (connection_key) do update set
         attempts = case when ai_denied_actions.window_at <= now() - interval '5 minutes' then 1
                         else least(ai_denied_actions.attempts + 1, $2) end,
         window_at = case when ai_denied_actions.window_at <= now() - interval '5 minutes'
                          then now() else ai_denied_actions.window_at end
       returning attempts`, [key, DENIED_ACTION_LIMIT],
    );
    if (counted.rows[0].attempts < DENIED_ACTION_LIMIT) return false;
    const scope = connectionGroup ? "kind = 'connection' and connection_group::text = $1" : "kind = 'key' and id = $1";
    const ended = await client.query(
      `update ai_access_tokens set revoked_at = now(), lockout_reason = 'denied_high_impact'
       where ${scope} and revoked_at is null and user_id = $2`, [connectionGroup ?? tokenId, owner.id],
    );
    if (!ended.rowCount) return false;
    await writeAdminAuditEvent(client, { userId: null, email: "tohyee-ai-security" }, {
      eventType: "ai_connection.automatic_lockout", entityType: "user", entityId: owner.id,
      details: { tokenId, connectionGroup, reason: "denied_high_impact", lastTool: tool, revoked: ended.rowCount },
    });
    return true;
  });
  if (revoked) await sendSecurityAlert(owner.email, "an AI connection was blocked", [
    "Tohyee revoked an AI connection after repeated attempts to use high-impact actions that it was not allowed to call.",
    "Review the connection under AI in Tohyee. Only reconnect it after you have reviewed the activity.",
  ]);
  return revoked;
}
