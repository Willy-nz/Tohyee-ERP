import { aiEmergencyStatus, aiOrganisationsEnabled } from "@/lib/ai/emergency-stop";
import { roleMayUseAi } from "@/lib/ai/farm-staff";
import { writeAdminAuditEvent } from "@/lib/audit";
import type { AiAccessLevel } from "@/lib/ai/access-levels";
import { AI_ACCESS_LEVEL_LABELS } from "@/lib/ai/access-levels";
import { ensureAgentMembership } from "@/lib/ai/agents";
import { builtInOfficeClient, markClientUsed } from "@/lib/ai/oauth/clients";
import { type OAuthAddresses, oauthAddresses } from "@/lib/ai/oauth/config";
import {
  ACCESS_TOKEN_PREFIX,
  ACCESS_TOKEN_SECONDS,
  canonicalResource,
  looksLikeAccessToken,
  pkceMatches,
  randomToken,
  redirectHost,
  REFRESH_TOKEN_PREFIX,
  REFRESH_TOKEN_SECONDS,
  resourceIsOurs,
  sha256Hex,
} from "@/lib/ai/oauth/format";
import { type AiTokenIdentity, groupIdentities } from "@/lib/ai/tokens";
import type { Role } from "@/lib/auth/roles";
import { coreQuery, type DbClient, withCoreTransaction } from "@/lib/db/transactions";
import { sendSecurityAlert } from "@/lib/email/mailer";
import { getMembership } from "@/lib/organisations/registry";

/*
 * The token endpoint and access tokens.
 * Codes, access tokens and refresh tokens are 32 random bytes; only their
 * SHA-256 is kept. A code works once, within 5 minutes, with the right app,
 * redirect address and PKCE verifier; a second try with a used code ends
 * the connection it made. Each refresh token works once and comes back
 * replaced; a used one presented again ends the connection (someone has a
 * copy). Access tokens last an hour and only work at the MCP address they
 * were issued for.
 */

export class OAuthError extends Error {
  constructor(
    readonly error: "invalid_request" | "invalid_grant" | "invalid_client" | "unsupported_grant_type" | "invalid_target",
    readonly description: string,
    readonly status = 400,
  ) {
    super(description);
  }
}

export type TokenAnswer = {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  refresh_token: string;
};

type Form = { get(name: string): string | null };

function required(form: Form, name: string): string {
  const value = form.get(name);
  if (!value) throw new OAuthError("invalid_request", `${name} is missing.`);
  if (value.length > 2000) throw new OAuthError("invalid_request", `${name} is too long.`);
  return value;
}

async function needAddresses(): Promise<OAuthAddresses> {
  const addresses = await oauthAddresses();
  if (!addresses) throw new OAuthError("invalid_grant", "Remote access is off on this Tohyee server, so AI apps can't sign in.");
  return addresses;
}

/**
 * The audience check on the token endpoint (RFC 8707): an AI app's tokens
 * are for MCP, those of an app that only reads reports (the PowerPoint
 * add-in's too) for the Analytics API for Office, and a `resource` asked
 * for must be the one the person allowed.
 */
function checkResource(form: Form, bound: string, addresses: OAuthAddresses, kind: "connection" | "office" = "connection"): void {
  const expected = kind === "office" ? addresses.officeResource : addresses.resource;
  const asked = form.get("resource");
  const fits = asked === null || (kind === "office" ? canonicalResource(asked) === canonicalResource(expected) : resourceIsOurs(asked, expected));
  if (!fits) throw new OAuthError("invalid_target", `Tokens for this app are only for ${expected}.`);
  if (bound !== expected) throw new OAuthError("invalid_grant", "Tohyee's address has changed since this app signed in. Connect it again.");
}

async function issueTokens(client: DbClient, connectionId: string): Promise<TokenAnswer> {
  const access = randomToken(ACCESS_TOKEN_PREFIX);
  const refresh = randomToken(REFRESH_TOKEN_PREFIX);
  await client.query("delete from oauth_tokens where connection_id = $1 and expires_at < now() - interval '1 day'", [connectionId]);
  await client.query(
    `insert into oauth_tokens (token_hash, connection_id, kind, expires_at) values
       ($1, $3, 'access', now() + make_interval(secs => $4)),
       ($2, $3, 'refresh', now() + make_interval(secs => $5))`,
    [sha256Hex(access), sha256Hex(refresh), connectionId, ACCESS_TOKEN_SECONDS, REFRESH_TOKEN_SECONDS],
  );
  return { access_token: access, token_type: "Bearer", expires_in: ACCESS_TOKEN_SECONDS, refresh_token: refresh };
}

/**
 * SQL (on `ai_access_tokens t`, $1 the row the tokens belong to): that row,
 * and every organisation the same sign-in reaches.
 */
const SAME_CONNECTION = `(t.id = $1 or (t.connection_group is not null and t.connection_group = (select g.connection_group from ai_access_tokens g where g.id = $1)))`;

/** Ends a connection because a code or refresh token was used twice. */
async function endForReuse(connectionId: string, what: "code" | "refresh_token"): Promise<void> {
  await withCoreTransaction(async (client) => {
    // Every organisation the sign-in reaches: the copy works for all of them.
    const ended = await client.query<{ user_id: string; email: string; organisation_id: string | null; name: string; kind: string }>(
      `update ai_access_tokens t set revoked_at = now() from users u
        where ${SAME_CONNECTION} and t.revoked_at is null and u.id = t.user_id
        returning t.user_id, u.email, t.organisation_id, t.name, t.kind`,
      [connectionId],
    );
    for (const row of ended.rows) {
      await writeAdminAuditEvent(client, { userId: row.user_id, email: row.email }, {
        eventType: row.kind === "office" ? "office_connection.ended_reused" : "ai_connection.ended_reused",
        entityType: row.organisation_id ? "organisation" : "user",
        entityId: row.organisation_id ?? row.user_id,
        details: { connectionId, app: row.name, reused: what },
      });
    }
  });
}

type CodeRow = {
  user_id: string;
  organisation_id: string | null;
  kind: "connection" | "office";
  client_id: string;
  client_name: string;
  redirect_uri: string;
  code_challenge: string;
  resource: string;
  access_level: AiAccessLevel;
  tool_scope: string | null;
  choices: Array<{ organisationId: string; accessLevel: AiAccessLevel }> | null;
  /** The agent account chosen on the consent screen; null for a sign-in that works as the person. */
  agent_user_id: string | null;
  fresh: boolean;
};

/** The organisations a code is for: every one chosen, or the one an older code has. */
function organisationsChosen(found: { organisation_id: string | null; choices: CodeRow["choices"] }): string[] {
  if (Array.isArray(found.choices)) return found.choices.map((choice) => choice.organisationId).filter((id): id is string => typeof id === "string");
  return found.organisation_id ? [found.organisation_id] : [];
}

let exchangePauseForTests: (() => Promise<void>) | null = null;
/** Lets a test hold a code exchange part-way through its transaction, to check what happens beside it. */
export function setCodeExchangePauseForTests(pause: (() => Promise<void>) | null): void {
  exchangePauseForTests = pause;
}

type Exchanged =
  | { kind: "refused"; error: OAuthError; reusedConnectionId?: string | null }
  | { kind: "connection"; answer: TokenAnswer; row: CodeRow; email: string; connected: Array<{ name: string; accessLevel: AiAccessLevel }>; agentName: string | null }
  | { kind: "office"; answer: TokenAnswer; row: CodeRow; email: string };

/**
 * grant_type=authorization_code: makes the connection and its first tokens.
 *
 * Claiming the code, checking the person and their membership, and making
 * the connection are one transaction that first takes a share lock on the
 * person's row. Everything that revokes their apps (a
 * password or two-step reset, a server admin removing Google sign-in) locks
 * that row for update first, and removing a membership locks the
 * membership row, so either the exchange finishes first and the revoke ends
 * the new connection, or the revoke finishes first and the code is refused.
 * A refused code still counts as used.
 */
export async function exchangeCode(form: Form): Promise<TokenAnswer> {
  const addresses = await needAddresses();
  const code = required(form, "code");
  const clientId = required(form, "client_id");
  const redirectUri = required(form, "redirect_uri");
  const verifier = required(form, "code_verifier");
  const codeHash = sha256Hex(code);
  const outcome = await withCoreTransaction<Exchanged>(async (client) => {
    // Locks in this order, before the code: the person, then their membership (an AI app's code), then the code.
    const owner = await client.query<{ user_id: string; organisation_id: string | null; choices: CodeRow["choices"]; kind: CodeRow["kind"] }>(
      "select user_id::text, organisation_id, choices, kind from oauth_authorization_codes where code_hash = $1",
      [codeHash],
    );
    const found = owner.rows[0];
    if (found?.kind === "connection" && (await aiEmergencyStatus(client, true)).stopped) {
      return { kind: "refused", error: new OAuthError("invalid_grant", "AI is stopped on this server."), reusedConnectionId: null };
    }
    const person = found
      ? (await client.query<{ email: string; is_active: boolean; display_name: string }>("select email, is_active, display_name from users where id = $1 for share", [found.user_id])).rows[0]
      : undefined;
    // The memberships are held until this commits, so removing them waits and then ends the connection there.
    const chosenOrganisations = found ? organisationsChosen(found) : [];
    if (found?.kind === "connection" && !(await aiOrganisationsEnabled(client, chosenOrganisations))) {
      return { kind: "refused", error: new OAuthError("invalid_grant", "AI is stopped for one of the organisations in this connection."), reusedConnectionId: null };
    }
    const memberOf = new Set<string>();
    for (const organisationId of [...chosenOrganisations].sort()) {
      const held = await client.query("select 1 from organisation_members where organisation_id = $1 and user_id = $2 for share", [organisationId, found!.user_id]);
      if (held.rowCount) memberOf.add(organisationId);
    }
    const claimed = await client.query<CodeRow>(
      `update oauth_authorization_codes set used_at = now() where code_hash = $1 and used_at is null
       returning user_id::text, organisation_id, kind, client_id, client_name, redirect_uri, code_challenge, resource, access_level, tool_scope, choices, agent_user_id::text, expires_at > now() as fresh`,
      [codeHash],
    );
    const row = claimed.rows[0];
    if (!row) {
      // A used code again: whatever it made is ended (OAuth 2.1 section 4.1.3), after this transaction.
      const used = await client.query<{ connection_id: string | null }>("select connection_id::text from oauth_authorization_codes where code_hash = $1", [codeHash]);
      return { kind: "refused", error: new OAuthError("invalid_grant", "That code isn't valid. Start connecting again."), reusedConnectionId: used.rows[0]?.connection_id ?? null };
    }
    if (exchangePauseForTests) await exchangePauseForTests();
    try {
      if (!row.fresh) throw new OAuthError("invalid_grant", "That code has expired. Start connecting again.");
      if (row.client_id !== clientId) throw new OAuthError("invalid_grant", "That code was given to a different app.");
      if (row.redirect_uri !== redirectUri) throw new OAuthError("invalid_grant", "redirect_uri isn't the one the code was given for.");
      if (!pkceMatches(verifier, row.code_challenge)) throw new OAuthError("invalid_grant", "The PKCE code_verifier doesn't match.");
      checkResource(form, row.resource, addresses, row.kind);
      if (!person?.is_active) throw new OAuthError("invalid_grant", "That code isn't valid. Start connecting again.");
      if (row.kind === "office") return { kind: "office", answer: await connectOffice(client, row, person.email, codeHash), row, email: person.email };
      // The person must still be able to use every organisation chosen, as for a key.
      const choices = row.choices ?? (row.organisation_id ? [{ organisationId: row.organisation_id, accessLevel: row.access_level }] : []);
      const connected: Array<{ name: string; accessLevel: AiAccessLevel }> = [];
      const group = (await client.query<{ id: string }>("select gen_random_uuid()::text as id")).rows[0].id;
      // The agent account it works as: still the person's, and on.
      const agent = row.agent_user_id
        ? (await client.query<{ id: string; email: string; agent_name: string }>("select id::text, email, agent_name from users where id = $1 and agent_of_user_id = $2 and is_active for share", [row.agent_user_id, row.user_id])).rows[0]
        : null;
      if (row.agent_user_id && !agent) throw new OAuthError("invalid_grant", "That code isn't valid. Start connecting again.");
      let connectionId: string | null = null;
      for (const choice of choices) {
        const membership = memberOf.has(choice.organisationId) ? await getMembership(choice.organisationId, row.user_id) : null;
        if (!membership || !membership.organisation.isActive || !roleMayUseAi(membership.role as Role)) {
          throw new OAuthError("invalid_grant", "That code isn't valid. Start connecting again.");
        }
        // The agent account joins the organisation with the person's role now (their membership is held above).
        if (agent) await ensureAgentMembership(client, agent, { id: row.user_id, email: person.email, displayName: person.display_name }, choice.organisationId);
        const inserted = await client.query<{ id: string }>(
          `insert into ai_access_tokens (user_id, organisation_id, name, created_by_email, access_level, kind, oauth_client_id, redirect_uri, resource, tool_scope, connection_group, agent_user_id)
           values ($1, $2, $3, $4, $5, 'connection', $6, $7, $8, $9, $10, $11) returning id::text`,
          [row.user_id, choice.organisationId, row.client_name, person.email, choice.accessLevel, row.client_id, row.redirect_uri, row.resource, row.tool_scope, group, agent?.id ?? null],
        );
        connectionId ??= inserted.rows[0].id;
        connected.push({ name: membership.organisation.displayName, accessLevel: choice.accessLevel });
        await writeAdminAuditEvent(client, { userId: row.user_id, email: person.email }, {
          eventType: "ai_connection.connected",
          entityType: "organisation",
          entityId: choice.organisationId,
          details: { connectionId: inserted.rows[0].id, app: row.client_name, redirectHost: redirectHost(row.redirect_uri), accessLevel: choice.accessLevel, ...(agent ? { agentUserId: agent.id } : {}) },
        });
      }
      if (!connectionId) throw new OAuthError("invalid_grant", "That code isn't valid. Start connecting again.");
      // The app's tokens belong to the first organisation's row; they reach the whole group.
      await client.query("update oauth_authorization_codes set connection_id = $1 where code_hash = $2", [connectionId, codeHash]);
      return { kind: "connection", answer: await issueTokens(client, connectionId), row, email: person.email, connected, agentName: agent?.agent_name ?? null };
    } catch (caught) {
      // Refused, but the code stays used: the claim above commits.
      if (caught instanceof OAuthError) return { kind: "refused", error: caught };
      throw caught;
    }
  });
  if (outcome.kind === "refused") {
    if (outcome.reusedConnectionId) await endForReuse(outcome.reusedConnectionId, "code");
    throw outcome.error;
  }
  const { row, email } = outcome;
  if (outcome.kind === "office") {
    const addIn = row.client_id === (await builtInOfficeClient())?.clientId;
    if (!addIn) await markClientUsed(row.client_id);
    await sendSecurityAlert(email, addIn ? "you signed in to the PowerPoint add-in" : "an app was allowed to show your reports", [
      `"${row.client_name}"${addIn ? "" : ` (sending you back to ${redirectHost(row.redirect_uri)})`} was signed in to Tohyee as you. It can read the Analytics reports you can see, in every organisation you belong to, and can't change anything.`,
      "You can see and sign it out under Your account › Connected apps in Tohyee.",
    ]);
    return outcome.answer;
  }
  await markClientUsed(row.client_id);
  const reaches = outcome.connected.map((entry) => `${entry.name} ("${AI_ACCESS_LEVEL_LABELS[entry.accessLevel]}")`).join(", ");
  // Who it works as: its own agent account, or (a sign-in without one) the person.
  const worksAs = outcome.agentName ? `as your agent account "${outcome.agentName}"` : "as you";
  await sendSecurityAlert(email, "an AI app was connected", [
    outcome.connected.length === 1
      ? `"${row.client_name}" (sending you back to ${redirectHost(row.redirect_uri)}) was connected to ${outcome.connected[0].name} in Tohyee, ${worksAs}, at the level "${AI_ACCESS_LEVEL_LABELS[outcome.connected[0].accessLevel]}".`
      : `"${row.client_name}" (sending you back to ${redirectHost(row.redirect_uri)}) was connected in Tohyee, ${worksAs}, to ${reaches}.`,
    "You can see and disconnect it on the AI page in Tohyee.",
  ]);
  return outcome.answer;
}

/**
 * A code for reading reports (the PowerPoint add-in's, or another app's) swapped for its connection and first tokens
 *: the person's, not one organisation's, always
 * the read level; which organisations it reaches is checked on every request.
 * Inside the exchange's transaction.
 */
async function connectOffice(client: DbClient, row: CodeRow, email: string, codeHash: string): Promise<TokenAnswer> {
  const inserted = await client.query<{ id: string }>(
    `insert into ai_access_tokens (user_id, organisation_id, name, created_by_email, access_level, kind, oauth_client_id, redirect_uri, resource)
     values ($1, null, $2, $3, 'read', 'office', $4, $5, $6) returning id::text`,
    [row.user_id, row.client_name, email, row.client_id, row.redirect_uri, row.resource],
  );
  const connectionId = inserted.rows[0].id;
  await client.query("update oauth_authorization_codes set connection_id = $1 where code_hash = $2", [connectionId, codeHash]);
  await writeAdminAuditEvent(client, { userId: row.user_id, email }, {
    eventType: "office_connection.connected",
    entityType: "user",
    entityId: row.user_id,
    details: { connectionId, app: row.client_name },
  });
  return issueTokens(client, connectionId);
}

/** grant_type=refresh_token: a new access token and a new refresh token; the old refresh token stops. */
export async function refreshTokens(form: Form): Promise<TokenAnswer> {
  const addresses = await needAddresses();
  const refresh = required(form, "refresh_token");
  const clientId = required(form, "client_id");
  const claimed = await coreQuery<{ connection_id: string }>(
    `update oauth_tokens set used_at = now() where token_hash = $1 and kind = 'refresh' and used_at is null and expires_at > now() returning connection_id::text`,
    [sha256Hex(refresh)],
  );
  const connectionId = claimed.rows[0]?.connection_id;
  if (!connectionId) {
    const used = await coreQuery<{ connection_id: string }>("select connection_id::text from oauth_tokens where token_hash = $1 and kind = 'refresh' and used_at is not null", [sha256Hex(refresh)]);
    if (used.rows[0]) await endForReuse(used.rows[0].connection_id, "refresh_token");
    throw new OAuthError("invalid_grant", "That refresh token isn't valid. Connect the app again.");
  }
  const connection = await coreQuery<{ oauth_client_id: string; resource: string; kind: "connection" | "office" }>("select oauth_client_id, resource, kind from ai_access_tokens where id = $1", [connectionId]);
  if (connection.rows[0]?.oauth_client_id !== clientId) {
    // Someone else's refresh token: it's used up now, so the real app's next refresh ends the connection.
    throw new OAuthError("invalid_grant", "That refresh token was given to a different app.");
  }
  const kind = connection.rows[0].kind === "office" ? "office" : "connection";
  checkResource(form, connection.rows[0].resource, addresses, kind);
  const working = kind === "office" ? (await officeGrant("t.id = $1", [connectionId])) !== null : (await groupIdentities("t.id = $1", [connectionId])).length > 0;
  if (!working) throw new OAuthError("invalid_grant", "This connection has ended. Connect the app again.");
  return withCoreTransaction(async (client) => {
    if (kind === "connection") {
      if ((await aiEmergencyStatus(client, true)).stopped) throw new OAuthError("invalid_grant", "AI is stopped on this server.");
      // Recheck after taking the same state-row lock as code exchange. A
      // lockdown might have revoked the group while rotation was underway.
      const live = await client.query(
        `select 1 from ai_access_tokens where revoked_at is null and kind = 'connection'
           and connection_group = (select connection_group from ai_access_tokens where id = $1)
         limit 1`, [connectionId],
      );
      if (!live.rowCount) throw new OAuthError("invalid_grant", "This connection has ended. Connect the app again.");
    }
    return issueTokens(client, connectionId);
  });
}

/** RFC 7009: a refresh token ends its connection; an access token just stops. Unknown tokens are fine. */
export async function revokeToken(form: Form): Promise<void> {
  const token = form.get("token");
  if (!token || token.length > 2000) return;
  const found = await coreQuery<{ connection_id: string; kind: "access" | "refresh"; oauth_client_id: string; connection_kind: string }>(
    `select o.connection_id::text, o.kind, t.oauth_client_id, t.kind as connection_kind from oauth_tokens o join ai_access_tokens t on t.id = o.connection_id where o.token_hash = $1`,
    [sha256Hex(token)],
  );
  const row = found.rows[0];
  if (!row) return;
  const clientId = form.get("client_id");
  if (clientId && clientId !== row.oauth_client_id) return;
  if (row.kind === "access") {
    await coreQuery("update oauth_tokens set expires_at = now() where token_hash = $1", [sha256Hex(token)]);
    return;
  }
  await withCoreTransaction(async (client) => {
    const ended = await client.query<{ user_id: string; email: string; organisation_id: string | null; name: string }>(
      `update ai_access_tokens t set revoked_at = now() from users u where ${SAME_CONNECTION} and t.revoked_at is null and u.id = t.user_id returning t.user_id, u.email, t.organisation_id, t.name`,
      [row.connection_id],
    );
    for (const done of ended.rows) {
      await writeAdminAuditEvent(client, { userId: done.user_id, email: done.email }, {
        eventType: row.connection_kind === "office" ? "office_connection.disconnected" : "ai_connection.disconnected",
        entityType: done.organisation_id ? "organisation" : "user",
        entityId: done.organisation_id ?? done.user_id,
        details: { tokenId: row.connection_id, name: done.name, by: "app" },
      });
    }
  });
}

/**
 * Who an access token acts as, in each organisation its sign-in reaches
 * (none when it doesn't work): it must be unexpired, each organisation's
 * connection working (the same checks as a key), and issued
 * for Tohyee's MCP address as it is now (RFC 8707 audience). With remote
 * access off no access token works. A PowerPoint add-in token (kind 'office') is never one of these.
 */
export async function authenticateAccessToken(token: string): Promise<AiTokenIdentity[]> {
  if (!looksLikeAccessToken(token)) return [];
  const addresses = await oauthAddresses();
  if (!addresses) return [];
  return groupIdentities(
    "t.id = (select connection_id from oauth_tokens where token_hash = $1 and kind = 'access' and expires_at > now())",
    [sha256Hex(token)],
    (row) => row.resource === addresses.resource,
  );
}


/** Who a PowerPoint add-in connection acts as: the person, while their login is on. Organisations are checked per request. */
export type OfficeIdentity = {
  connectionId: string;
  user: { id: string; email: string; displayName: string };
};

const OFFICE_LAST_USED_EVERY_MS = 60_000;

/** The working PowerPoint add-in connection `where` finds (on `ai_access_tokens t`): not ended, of kind 'office', its person's login on. */
async function officeGrant(where: string, values: unknown[], resource?: string): Promise<OfficeIdentity | null> {
  const found = await coreQuery<{ id: string; user_id: string; email: string; display_name: string; last_used_at: string | null; resource: string }>(
    `select t.id::text, t.user_id::text, u.email, u.display_name, t.last_used_at, t.resource
       from ai_access_tokens t join users u on u.id = t.user_id
      where ${where} and t.kind = 'office' and t.revoked_at is null and u.is_active`,
    values,
  );
  const row = found.rows[0];
  if (!row || (resource !== undefined && row.resource !== resource)) return null;
  if (!row.last_used_at || Date.now() - new Date(row.last_used_at).getTime() > OFFICE_LAST_USED_EVERY_MS) {
    await coreQuery("update ai_access_tokens set last_used_at = now() where id = $1", [row.id]);
  }
  return { connectionId: row.id, user: { id: row.user_id, email: row.email, displayName: row.display_name } };
}

/**
 * Who a PowerPoint add-in access token acts as, or null: an unexpired access token of an office connection, issued for the
 * Analytics API for Office at the remote access address as it is now. An AI
 * app's token (for MCP) and an AI key never work here.
 */
export async function authenticateOfficeToken(token: string): Promise<OfficeIdentity | null> {
  if (!looksLikeAccessToken(token)) return null;
  const addresses = await oauthAddresses();
  if (!addresses) return null;
  return officeGrant(
    "t.id = (select connection_id from oauth_tokens where token_hash = $1 and kind = 'access' and expires_at > now())",
    [sha256Hex(token)],
    addresses.officeResource,
  );
}
