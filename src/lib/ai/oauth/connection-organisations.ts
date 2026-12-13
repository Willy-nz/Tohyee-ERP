import { aiOrganisationsEnabled, requireAiEnabled } from "@/lib/ai/emergency-stop";
import type { AiAccessLevel } from "@/lib/ai/access-levels";
import { AI_ACCESS_LEVEL_LABELS } from "@/lib/ai/access-levels";
import { ensureAgentMembership } from "@/lib/ai/agents";
import { checkChoice } from "@/lib/ai/oauth/authorize";
import { redirectHost } from "@/lib/ai/oauth/format";
import { connectionGroupLive } from "@/lib/ai/tokens";
import { writeAdminAuditEvent } from "@/lib/audit";
import type { AuthContext } from "@/lib/auth/guard";
import { coreQuery, withCoreTransaction } from "@/lib/db/transactions";
import { sendSecurityAlert } from "@/lib/email/mailer";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { getMembership } from "@/lib/organisations/registry";

/*
 * Adding an organisation to an AI app that's already connected, so people
 * set an app up once. On an organisation's AI page the person sees their
 * own working AI app sign-ins that don't reach it yet, and adds it to one at
 * a level they choose (checked as at sign-in). The app then sees it in
 * list_organisations straight away, without reconnecting. Taking an
 * organisation out is Disconnect on that organisation's AI page; the other
 * organisations stay connected.
 */

const GROUP_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** An AI app sign-in of the person's that this organisation could be added to. */
export type JoinableConnection = {
  connectionGroup: string;
  appName: string;
  appHost: string;
  /** The organisations it reaches now. */
  organisations: string[];
};

type GroupRow = { connection_group: string; name: string; redirect_uri: string; organisation_id: string };

/** The person's working sign-ins (any organisation) that don't reach `organisationId` now, newest first. */
export async function joinableConnections(auth: AuthContext, organisationId: string): Promise<JoinableConnection[]> {
  const found = await coreQuery<GroupRow>(
    `select t.connection_group::text, t.name, t.redirect_uri, t.organisation_id
       from ai_access_tokens t
      where t.user_id = $1 and t.kind = 'connection' and t.revoked_at is null and ${connectionGroupLive("t")}
        and not exists (
          select 1 from ai_access_tokens here
           where here.connection_group = t.connection_group and here.organisation_id = $2 and here.revoked_at is null)
      order by t.id`,
    [auth.user.id, organisationId],
  );
  const groups = new Map<string, JoinableConnection>();
  for (const row of found.rows) {
    const membership = await getMembership(row.organisation_id, auth.user.id);
    if (!membership) continue;
    const group = groups.get(row.connection_group) ?? { connectionGroup: row.connection_group, appName: row.name, appHost: redirectHost(row.redirect_uri), organisations: [] };
    group.organisations.push(membership.organisation.displayName);
    groups.set(row.connection_group, group);
  }
  // Newest sign-in first; each lists its organisations in the order they joined.
  return [...groups.values()].reverse();
}

/**
 * Adds `organisationId` to one of the person's working sign-ins, at the
 * level chosen (checked as at sign-in: the role ceiling, Full access for
 * Owners with the warning ticked, the per-organisation limit). Emails the
 * person a security alert, as connecting does.
 */
export async function addOrganisationToConnection(
  auth: AuthContext,
  organisationId: string,
  body: { connectionGroup?: unknown; accessLevel?: unknown; confirmFullAccess?: unknown },
): Promise<{ id: string; accessLevel: AiAccessLevel }> {
  const group = typeof body.connectionGroup === "string" ? body.connectionGroup.trim().toLowerCase() : "";
  if (!GROUP_PATTERN.test(group)) throw new ValidationError("Choose which AI app to add this organisation to.");
  const choice = await checkChoice(auth, { organisationId, accessLevel: body.accessLevel, confirmFullAccess: body.confirmFullAccess });
  const added = await withCoreTransaction(async (client) => {
    await requireAiEnabled(client);
    if (!(await aiOrganisationsEnabled(client, [organisationId]))) throw new ForbiddenError("AI is stopped for this organisation.");
    // Serialise changes to one sign-in, so the same organisation isn't added twice.
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [`ai-connection-group:${group}`]);
    const template = await client.query<{ name: string; oauth_client_id: string; redirect_uri: string; resource: string; tool_scope: string | null; created_by_email: string; agent_user_id: string | null; agent_email: string | null }>(
      `select t.name, t.oauth_client_id, t.redirect_uri, t.resource, t.tool_scope, t.created_by_email, t.agent_user_id::text,
              (select a.email from users a where a.id = t.agent_user_id) as agent_email
         from ai_access_tokens t
        where t.connection_group = $1 and t.user_id = $2 and t.kind = 'connection' and t.revoked_at is null and ${connectionGroupLive("t")}
        order by t.id limit 1`,
      [group, auth.user.id],
    );
    const app = template.rows[0];
    if (!app) throw new NotFoundError("That AI app isn't connected any more. Connect it again from the app.");
    const already = await client.query("select 1 from ai_access_tokens where connection_group = $1 and organisation_id = $2 and revoked_at is null", [group, organisationId]);
    if (already.rowCount) throw new ConflictError("That AI app can already use this organisation.");
    // The sign-in's agent account joins this organisation too, with the person's role now (AGT4).
    if (app.agent_user_id && app.agent_email) {
      const member = await client.query("select 1 from organisation_members where organisation_id = $1 and user_id = $2 for share", [organisationId, auth.user.id]);
      if (!member.rowCount) throw new NotFoundError("Choose one of your organisations.");
      await ensureAgentMembership(client, { id: app.agent_user_id, email: app.agent_email }, auth.user, organisationId);
    }
    const inserted = await client.query<{ id: string }>(
      `insert into ai_access_tokens (user_id, organisation_id, name, created_by_email, access_level, kind, oauth_client_id, redirect_uri, resource, tool_scope, connection_group, agent_user_id)
       values ($1, $2, $3, $4, $5, 'connection', $6, $7, $8, $9, $10, $11) returning id::text`,
      [auth.user.id, organisationId, app.name, auth.user.email, choice.accessLevel, app.oauth_client_id, app.redirect_uri, app.resource, app.tool_scope, group, app.agent_user_id],
    );
    await writeAdminAuditEvent(client, { userId: auth.user.id, email: auth.user.email }, {
      eventType: "ai_connection.organisation_added",
      entityType: "organisation",
      entityId: organisationId,
      details: { connectionId: inserted.rows[0].id, app: app.name, redirectHost: redirectHost(app.redirect_uri), accessLevel: choice.accessLevel },
    });
    return { id: inserted.rows[0].id, appName: app.name, appHost: redirectHost(app.redirect_uri), hasAgent: app.agent_user_id !== null };
  });
  const membership = await getMembership(organisationId, auth.user.id);
  await sendSecurityAlert(auth.user.email, "an AI app was given another organisation", [
    `"${added.appName}" (sending you back to ${added.appHost}) can now use ${membership?.organisation.displayName ?? "another organisation"} in Tohyee, ${added.hasAgent ? "as its agent account" : "as you"}, at the level "${AI_ACCESS_LEVEL_LABELS[choice.accessLevel]}".`,
    "You can take it out with Disconnect on that organisation's AI page in Tohyee.",
  ]);
  return { id: added.id, accessLevel: choice.accessLevel };
}
