import { writeAdminAuditEvent } from "@/lib/audit";
import type { AuthContext } from "@/lib/auth/guard";
import { type Role, roleAtLeast } from "@/lib/auth/roles";
import { coreQuery, type DbClient, withCoreTransaction } from "@/lib/db/transactions";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { getMembership, type Membership } from "@/lib/organisations/registry";
import { readServerSetting } from "@/lib/server-settings";
import { requireId, requireString } from "@/lib/validation";
import { AI_KEY_END_CHOICES, type AiAccessLevel, defaultKeyEndDays, effectiveAccessLevel, isAiAccessLevel } from "@/lib/ai/access-levels";
import { aiTokenDisplayPrefix, AI_TOKEN_PREFIX, hashAiToken, newAiToken } from "@/lib/ai/token-format";
import { ValidationError } from "@/lib/errors";
import { isFarmStaff, roleMayUseAi } from "@/lib/ai/farm-staff";
import { redirectHost } from "@/lib/ai/oauth/format";
import { type AiToolScope, isAiToolScope } from "@/lib/ai/tool-scopes";
import { type AgentChoice, ensureAgentAccount, ensureAgentMembership } from "@/lib/ai/agents";
import { lowerRole } from "@/lib/auth/roles";
import type { Actor } from "@/lib/db/org-transaction";

/** At most this many keys that aren't revoked, per person per organisation. */
import { aiOrganisationsEnabled, requireAiEnabled } from "@/lib/ai/emergency-stop";

export const MAX_ACTIVE_AI_TOKENS = 10;
/** A key that hasn't been used for this long stops working, as a connection does after 60. */
export const AI_KEY_UNUSED_DAYS = 90;
/** People are told this many days before a key stops. */
export const AI_KEY_WARNING_DAYS = 7;
/** A key (on `ai_access_tokens t`) that still works by its dates: not past its end date, and used (or made) in the last 90 days. */
const KEY_LIVE = `(t.expires_at is null or t.expires_at > now()) and coalesce(t.last_used_at, t.created_at) > now() - interval '${AI_KEY_UNUSED_DAYS} days'`;

/** last_used_at is written at most this often per key. */
const LAST_USED_EVERY_MS = 60_000;

/**
 * A key, or an AI app connected by signing in (a "connection"), as the AI page lists it. Never includes a key, token or
 * hash.
 */
export type AiAccessToken = {
  id: string;
  /** "key" for a key made on the AI page; "connection" for an app that signed in. */
  kind: "key" | "connection";
  /** The key's name, or the app's name as it gave it (cleaned). */
  name: string;
  /** e.g. "tohyee_ai_abcd1234" (the start of the key); null for a connection. */
  startsWith: string | null;
  /** For a connection: where it sends people back to after signing in (e.g. "claude.ai"). */
  appHost: string | null;
  /** It has stopped by itself: a connection not used for 60 days (it has to sign in again), or a key past its end date or not used for 90 days. */
  expired: boolean;
  /** For a key: when it ends, if it has an end date. */
  endsAt: string | null;
  /** For a key that will stop, or has: the moment, whichever of its end date and 90 days without use comes first. */
  stopsAt: string | null;
  /** Why a key stopped, or will: its end date, or not being used. */
  stopReason: "end_date" | "unused" | null;
  /** What it may do, before the owner's role caps it. */
  accessLevel: AiAccessLevel;
  /** Which tools it's for: null is everything its level allows. */
  toolScope: AiToolScope | null;
  createdAt: string;
  lastUsedAt: string | null;
  /** The address its latest call came from, if it's been used since that was kept. */
  lastUsedFrom: string | null;
  revokedAt: string | null;
  lockoutReason?: string | null;
  /**
   * The agent account it works as (AGT3), or null for a key or
   * sign-in made before agent accounts, which still works as the person.
   */
  agent: { id: string; name: string; isActive: boolean } | null;
};

type TokenRow = {
  id: string;
  kind: "key" | "connection";
  name: string;
  token_prefix: string | null;
  redirect_uri: string | null;
  expired: boolean;
  expires_at: string | null;
  unused_at: string | null;
  access_level: AiAccessLevel;
  tool_scope: AiToolScope | null;
  created_at: string;
  last_used_at: string | null;
  last_used_from: string | null;
  revoked_at: string | null;
  lockout_reason: string | null;
  agent_user_id: string | null;
  agent_name: string | null;
  agent_active: boolean | null;
};

/**
 * SQL (on the row `alias`) that's true while a connection's app still holds
 * a token that works: an access token, or an unused refresh token that
 * hasn't run out. The tokens belong to the first row of the connection's
 * group, so they count for every organisation in it.
 */
export function connectionGroupLive(alias: string): string {
  return `exists (
     select 1 from ai_access_tokens lead join oauth_tokens o on o.connection_id = lead.id
      where lead.connection_group = ${alias}.connection_group and o.expires_at > now() and (o.kind = 'access' or o.used_at is null))`;
}
export const CONNECTION_GROUP_LIVE = connectionGroupLive("t");

/** A connection has expired when it has no access token left and no unused refresh token that hasn't run out. */
const TOKEN_COLUMNS = `ai_access_tokens.id::text, kind, name, token_prefix, redirect_uri, access_level, tool_scope, created_at, last_used_at, last_used_from, revoked_at, lockout_reason, expires_at,
  agent_user_id::text,
  (select agent.agent_name from users agent where agent.id = ai_access_tokens.agent_user_id) as agent_name,
  (select agent.is_active from users agent where agent.id = ai_access_tokens.agent_user_id) as agent_active,
  case when kind = 'key' then coalesce(last_used_at, created_at) + interval '${AI_KEY_UNUSED_DAYS} days' end as unused_at,
  ((kind = 'connection' and not ${connectionGroupLive("ai_access_tokens")}) or (kind = 'key' and (coalesce(expires_at <= now(), false) or coalesce(last_used_at, created_at) <= now() - interval '${AI_KEY_UNUSED_DAYS} days'))) as expired`;

const iso = (value: string | Date | null): string | null => (value === null ? null : new Date(value).toISOString());

/** A scope as chosen on a form: left out, blank or "all" is everything (null). */
export function parseToolScope(input: unknown): AiToolScope | null {
  if (input === undefined || input === null || input === "" || input === "all") return null;
  if (!isAiToolScope(input)) throw new ValidationError("toolScope must be reports, or left out for everything.");
  return input;
}

/** When a key stops and why: the earlier of its end date and 90 days after it was last used. */
function stopOf(row: TokenRow): Pick<AiAccessToken, "stopsAt" | "stopReason"> {
  if (row.kind !== "key" || !row.unused_at) return { stopsAt: null, stopReason: null };
  const unused = new Date(row.unused_at).getTime();
  const end = row.expires_at ? new Date(row.expires_at).getTime() : null;
  return end !== null && end <= unused ? { stopsAt: new Date(end).toISOString(), stopReason: "end_date" } : { stopsAt: new Date(unused).toISOString(), stopReason: "unused" };
}

function toToken(row: TokenRow): AiAccessToken {
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    startsWith: row.token_prefix ? `${AI_TOKEN_PREFIX}${row.token_prefix}` : null,
    appHost: row.redirect_uri ? redirectHost(row.redirect_uri) : null,
    expired: row.expired,
    endsAt: iso(row.expires_at),
    ...stopOf(row),
    accessLevel: row.access_level,
    toolScope: row.tool_scope,
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at,
    lastUsedFrom: row.last_used_from,
    revokedAt: row.revoked_at,
    lockoutReason: row.lockout_reason,
    agent: row.agent_user_id ? { id: row.agent_user_id, name: row.agent_name ?? "", isActive: row.agent_active === true } : null,
  };
}

/** The signed-in person's own keys and connections for one organisation, newest first. */
export async function listAiTokens(auth: AuthContext, organisationId: string): Promise<AiAccessToken[]> {
  const result = await coreQuery<TokenRow>(
    `select ${TOKEN_COLUMNS} from ai_access_tokens
      where organisation_id = $1 and user_id = $2
      order by revoked_at is not null, ai_access_tokens.id desc`,
    [organisationId, auth.user.id],
  );
  return result.rows.map(toToken);
}

/**
 * Makes a key for the signed-in person in one organisation. The key is
 * returned here once and never again; only its SHA-256 is stored.
 */
export async function createAiToken(
  auth: AuthContext,
  organisationId: string,
  input: {
    name: unknown;
    accessLevel?: unknown;
    role: Role;
    confirmFullAccess?: unknown;
    endsInDays?: unknown;
    toolScope?: unknown;
    /**
     * The agent account the key works as (AGT3): one of the person's, or a
     * new one by name. The AI page always sends one. Left out, the key works
     * as the person, as keys did before agent accounts.
     */
    agent?: AgentChoice | null;
  },
): Promise<{ token: string; key: AiAccessToken }> {
  const name = requireString(input.name, "Name", { maxLength: 100 });
  const accessLevel = input.accessLevel == null || input.accessLevel === "" ? "read" : input.accessLevel;
  if (!isAiAccessLevel(accessLevel)) {
    throw new ValidationError("accessLevel must be read, draft, post or full.");
  }
  // Full access: Owners only, after reading the warning.
  if (accessLevel === "full") {
    if (!roleAtLeast(input.role, "owner")) throw new ForbiddenError("Only an Owner can make a Full access AI key.");
    if (input.confirmFullAccess !== true) {
      throw new ValidationError("Read the warning about Full access keys and tick the box to confirm before making one.");
    }
  }
  // An end date: 30, 90 or 365 days, or null for none; left out, 90 days for a key that can post.
  const endsInDays = input.endsInDays === undefined || input.endsInDays === "" ? defaultKeyEndDays(accessLevel) : input.endsInDays;
  if (!(AI_KEY_END_CHOICES as readonly unknown[]).includes(endsInDays)) throw new ValidationError("endsInDays must be 30, 90, 365 or null for no end date.");
  // Farm staff: look, or record field work. Nothing posts.
  if (isFarmStaff(input.role) && accessLevel !== "read" && accessLevel !== "draft") throw new ForbiddenError("Farm staff can make a key that looks, or one that records field work.");
  const toolScope = isFarmStaff(input.role) ? null : parseToolScope(input.toolScope);
  const token = newAiToken();
  const key = await withCoreTransaction(async (client) => {
    await requireAiEnabled(client);
    if (!(await aiOrganisationsEnabled(client, [organisationId]))) throw new ForbiddenError("AI is stopped for this organisation.");
    // Serialise per person and organisation so the limit holds.
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [`ai-tokens:${organisationId}:${auth.user.id}`]);
    const active = await client.query<{ count: string }>(
      `select count(*)::text as count from ai_access_tokens
        where organisation_id = $1 and user_id = $2 and revoked_at is null and kind = 'key'
          and (expires_at is null or expires_at > now()) and coalesce(last_used_at, created_at) > now() - interval '${AI_KEY_UNUSED_DAYS} days'`,
      [organisationId, auth.user.id],
    );
    if (Number(active.rows[0].count) >= MAX_ACTIVE_AI_TOKENS) {
      throw new ConflictError(
        `You already have ${MAX_ACTIVE_AI_TOKENS} AI keys for this organisation. Revoke one you no longer use first.`,
      );
    }
    // The account it works as: the person's membership is held until this commits, so the agent account joins with the role they have now.
    let agentUserId: string | null = null;
    if (input.agent) {
      const member = await client.query("select 1 from organisation_members where organisation_id = $1 and user_id = $2 for share", [organisationId, auth.user.id]);
      if (!member.rowCount) throw new ForbiddenError("You're not a member of this organisation.");
      const agent = await ensureAgentAccount(client, auth.user, input.agent);
      await ensureAgentMembership(client, agent, auth.user, organisationId);
      agentUserId = agent.id;
    }
    const inserted = await client.query<TokenRow>(
      `insert into ai_access_tokens (user_id, organisation_id, name, token_hash, token_prefix, created_by_email, access_level, expires_at, tool_scope, agent_user_id)
       values ($1, $2, $3, $4, $5, $6, $7, now() + make_interval(days => $8::int), $9, $10)
       returning ${TOKEN_COLUMNS}`,
      [auth.user.id, organisationId, name, hashAiToken(token), aiTokenDisplayPrefix(token), auth.user.email, accessLevel, endsInDays, toolScope, agentUserId],
    );
    const row = inserted.rows[0];
    await writeAdminAuditEvent(client, { userId: auth.user.id, email: auth.user.email }, {
      eventType: "ai_access_token.created",
      entityType: "organisation",
      entityId: organisationId,
      details: { tokenId: row.id, name, accessLevel, toolScope, endsInDays, startsWith: `${AI_TOKEN_PREFIX}${row.token_prefix}`, ...(agentUserId ? { agentUserId } : {}) },
    });
    return toToken(row);
  });
  return { token, key };
}

/** Revokes one of the signed-in person's own keys, or disconnects one of their connections. Revoking twice is fine. */
export async function revokeAiToken(auth: AuthContext, organisationId: string, tokenIdInput: unknown): Promise<AiAccessToken> {
  const tokenId = requireId(tokenIdInput, "tokenId");
  return withCoreTransaction(async (client) => {
    const found = await client.query<TokenRow>(
      `select ${TOKEN_COLUMNS} from ai_access_tokens
        where ai_access_tokens.id = $1 and organisation_id = $2 and user_id = $3
        for update of ai_access_tokens`,
      [tokenId, organisationId, auth.user.id],
    );
    const row = found.rows[0];
    if (!row) throw new NotFoundError("AI key not found.");
    if (row.revoked_at) return toToken(row);
    const updated = await client.query<TokenRow>(
      `update ai_access_tokens set revoked_at = now() where id = $1 returning ${TOKEN_COLUMNS}`,
      [tokenId],
    );
    await writeAdminAuditEvent(client, { userId: auth.user.id, email: auth.user.email }, {
      eventType: row.kind === "connection" ? "ai_connection.disconnected" : "ai_access_token.revoked",
      entityType: "organisation",
      entityId: organisationId,
      details: { tokenId, name: row.name },
    });
    return toToken(updated.rows[0]);
  });
}

/** Who an AI key (or connection) acts as, when it's still good. */
export type AiTokenIdentity = {
  tokenId: string;
  /** A key, or an app connected by signing in; the history names them differently. */
  kind: "key" | "connection";
  tokenName: string;
  /** The level the key was made with. */
  accessLevel: AiAccessLevel;
  /** That level capped by the owner's role now. */
  effectiveLevel: AiAccessLevel;
  /** Which tools it's for; null is everything its level allows. */
  toolScope: AiToolScope | null;
  /** For an app that signed in: the sign-in's group of organisations (one row each). Null for a key. */
  connectionGroup?: string | null;
  /**
   * The account it works as: its agent account (AGT3), or the person for a
   * key or sign-in made before agent accounts.
   */
  user: { id: string; email: string; displayName: string };
  /**
   * The person who made it and whose login it depends on, when it works as
   * an agent account; null when it works as the person themself.
   */
  person?: { id: string; email: string; displayName: string; role: Role } | null;
  /**
   * The acting account's membership. For an agent account, its own role,
   * never above its person's role now (AGT4).
   */
  membership: Membership;
};

/**
 * Who an organisation transaction is run as for a key or sign-in: the
 * account it works as, how (`via`), its role, and for an agent account the
 * person it belongs to.
 */
export function aiActor(identity: Pick<AiTokenIdentity, "user" | "person" | "membership" | "tokenName"> & { kind?: AiTokenIdentity["kind"] }): Actor & { userId: string; via: string; role: Role } {
  return {
    userId: identity.user.id,
    email: identity.user.email,
    via: aiKeyVia(identity),
    role: identity.membership.role,
    ...(identity.person ? { agentOf: { userId: identity.person.id, email: identity.person.email, role: identity.person.role } } : {}),
  };
}

/**
 * How a key or connection shows in the history and on drafts: AI key
 * "Claude on my laptop", or AI app "Claude" for an app that signed in
 *. An app's name is its own claim, so "AI app" says what it is.
 */
export function aiKeyVia(identity: Pick<AiTokenIdentity, "tokenName"> & { kind?: AiTokenIdentity["kind"] }): string {
  return identity.kind === "connection" ? `AI app "${identity.tokenName}"` : `AI key "${identity.tokenName}"`;
}

/**
 * Looks a key up (by its hash). It works only while it isn't revoked, isn't
 * past its end date and has been used in the last 90 days, its
 * owner's login is active, and they're still a member of the organisation
 * (viewer or higher, with their current role). Anything else is null, and
 * callers answer every refusal the same way. The organisation being ready is
 * checked when its transaction opens.
 */
export async function authenticateAiToken(token: string): Promise<AiTokenIdentity | null> {
  return grantIdentity(`t.token_hash = $1 and t.kind = 'key' and ${KEY_LIVE}`, [hashAiToken(token)]);
}

/** The row a key or a connection's token leads to, and the person it acts as. */
export type GrantRow = {
  id: string;
  kind: "key" | "connection";
  name: string;
  organisation_id: string;
  user_id: string;
  email: string;
  display_name: string;
  last_used_at: string | null;
  access_level: AiAccessLevel;
  tool_scope: AiToolScope | null;
  resource: string | null;
  connection_group: string | null;
  agent_user_id: string | null;
  agent_email: string | null;
  agent_display_name: string | null;
};

/** On `ai_access_tokens x` with its person `u` and agent account `a` (left join): the agent account, when it has one, is on and is that person's. */
const agentWorks = (alias: string) => `(${alias}.agent_user_id is null or (a.is_active and a.agent_of_user_id = ${alias}.user_id))`;

/**
 * The identity for the key or connection `where` finds (on `ai_access_tokens
 * t`), with every check a key has: not revoked, the person's
 * login active, still a member (viewer or higher) of a ready organisation,
 * with their role now. A connection's tokens use this too, so a connection
 * ends exactly when a key would.
 */
export async function grantIdentity(where: string, values: unknown[], extra: (row: GrantRow) => boolean = () => true): Promise<AiTokenIdentity | null> {
  const found = await coreQuery<GrantRow>(
    `select t.id::text, t.kind, t.name, t.organisation_id, t.user_id, u.email, u.display_name, t.last_used_at, t.access_level, t.tool_scope, t.resource, t.connection_group::text,
            t.agent_user_id::text, a.email as agent_email, a.display_name as agent_display_name
       from ai_access_tokens t
       join users u on u.id = t.user_id
       left join users a on a.id = t.agent_user_id
      where ${where} and t.revoked_at is null and u.is_active and ${agentWorks("t")}
        and exists (select 1 from ai_emergency_state where singleton and not stopped)
        and not exists (select 1 from ai_organisation_stops s where s.organisation_id = t.organisation_id and s.stopped)`,
    values,
  );
  const row = found.rows[0];
  if (!row || !extra(row)) return null;
  return identityFromRow(row);
}

/**
 * Every working organisation in the connection group `where` finds a row of
 * (on `ai_access_tokens t`, revoked or not: the group's tokens stay on the
 * row the sign-in made first even after that organisation is taken out of
 * it), each with every check a key has. Ordered by when each joined.
 */
export async function groupIdentities(where: string, values: unknown[], extra: (row: GrantRow) => boolean = () => true): Promise<AiTokenIdentity[]> {
  const found = await coreQuery<GrantRow>(
    `select m.id::text, m.kind, m.name, m.organisation_id, m.user_id, u.email, u.display_name, m.last_used_at, m.access_level, m.tool_scope, m.resource, m.connection_group::text,
            m.agent_user_id::text, a.email as agent_email, a.display_name as agent_display_name
       from ai_access_tokens m
       join users u on u.id = m.user_id
       left join users a on a.id = m.agent_user_id
      where m.kind = 'connection' and m.revoked_at is null and u.is_active and ${agentWorks("m")}
        and exists (select 1 from ai_emergency_state where singleton and not stopped)
        and not exists (select 1 from ai_organisation_stops s where s.organisation_id = m.organisation_id and s.stopped)
        and m.connection_group = (select t.connection_group from ai_access_tokens t where ${where} and t.kind = 'connection')
      order by m.id`,
    values,
  );
  const identities: AiTokenIdentity[] = [];
  for (const row of found.rows) {
    if (!extra(row)) continue;
    const identity = await identityFromRow(row);
    if (identity) identities.push(identity);
  }
  return identities;
}

async function identityFromRow(row: GrantRow): Promise<AiTokenIdentity | null> {
  // The person: their login is on (checked by the caller's SQL), and they're a member with access now.
  const personMembership = await getMembership(row.organisation_id, row.user_id);
  if (!personMembership || !personMembership.organisation.isActive || !roleMayUseAi(personMembership.role as Role)) return null;
  let membership = personMembership;
  if (row.agent_user_id) {
    // The agent account: a member in its own right, with access now, never above its person's role (AGT4, AGT5).
    const own = await getMembership(row.organisation_id, row.agent_user_id);
    if (!own) return null;
    membership = { organisation: own.organisation, role: lowerRole(own.role, personMembership.role) };
    if (!roleMayUseAi(membership.role)) return null;
  }
  if (!row.last_used_at || Date.now() - new Date(row.last_used_at).getTime() > LAST_USED_EVERY_MS) {
    await coreQuery("update ai_access_tokens set last_used_at = now() where id = $1", [row.id]);
  }
  return {
    tokenId: row.id,
    kind: row.kind,
    tokenName: row.name,
    accessLevel: row.access_level,
    effectiveLevel: effectiveAccessLevel(row.access_level, membership.role),
    toolScope: row.tool_scope,
    connectionGroup: row.connection_group,
    user: row.agent_user_id
      ? { id: row.agent_user_id, email: row.agent_email ?? row.email, displayName: row.agent_display_name ?? row.display_name }
      : { id: row.user_id, email: row.email, displayName: row.display_name },
    person: row.agent_user_id ? { id: row.user_id, email: row.email, displayName: row.display_name, role: personMembership.role } : null,
    membership,
  };
}

/**
 * The server's remote access address when remote access is on (e.g.
 * https://glenmore.tohyee.nz), or null. AI services in the cloud reach
 * Tohyee through it; the AI page builds the MCP address from it. It's the
 * address people already use from outside, not a secret.
 */
export async function remoteAccessAddress(): Promise<string | null> {
  const stored = await readServerSetting<{ enabled?: boolean; publicUrl?: string | null }, Record<string, never>>("remote_access");
  return stored.value.enabled && stored.value.publicUrl ? stored.value.publicUrl.replace(/\/+$/, "") : null;
}

/**
 * Stops every AI key and farm app key a person made, in every organisation: when their
 * password is changed or reset, their two-step sign-in is reset, or a server
 * admin removes their Google sign-in, a key made by whoever
 * had their account shouldn't keep working. AI app and PowerPoint add-in
 * connections are rows of ai_access_tokens too, so they (and their access and
 * refresh tokens) stop with the keys. Returns how many keys, connections and
 * farm app keys. Locks the person's row first.
 */
export async function revokeUserAiKeys(client: DbClient, userId: string): Promise<number> {
  // The person's row, locked first: a code being swapped for a connection holds it shared until it
  // commits, so that connection either ends here or its code is refused.
  await client.query("select 1 from users where id = $1 for update", [userId]);
  const revoked = await client.query("update ai_access_tokens set revoked_at = now() where user_id = $1 and revoked_at is null", [userId]);
  // Farm app keys (FA2) stop for the same reason; they're counted with the AI keys.
  const apps = await client.query("update farm_app_keys set revoked_at = now() where user_id = $1 and revoked_at is null", [userId]);
  // Calendar screens (SC9) stop too: whoever had the account may have set one up.
  await client.query("update calendar_screen_keys set revoked_at = now() where user_id = $1 and revoked_at is null", [userId]);
  // And the phone photo keys that send pictures to the AI's files.
  await client.query("delete from phone_photo_keys where user_id = $1", [userId]);
  // Connections are rows above, so they end too; a code handed out but not yet swapped for tokens stops as well.
  await client.query("update oauth_authorization_codes set used_at = now() where user_id = $1 and used_at is null", [userId]);
  return (revoked.rowCount ?? 0) + (apps.rowCount ?? 0);
}

/**
 * The signed-in person's keys for this organisation that stop within a week
 *: by their end date, or because they haven't been used. For the top
 * bar, so nobody's AI stops without warning.
 */
export async function aiKeysStoppingSoon(organisationId: string, userId: string): Promise<Array<{ name: string; stopsAt: string; reason: "end_date" | "unused" }>> {
  const found = await coreQuery<TokenRow>(
    `select ${TOKEN_COLUMNS} from ai_access_tokens
      where organisation_id = $1 and user_id = $2 and kind = 'key' and revoked_at is null
        and least(coalesce(expires_at, 'infinity'), coalesce(last_used_at, created_at) + interval '${AI_KEY_UNUSED_DAYS} days') > now()
        and least(coalesce(expires_at, 'infinity'), coalesce(last_used_at, created_at) + interval '${AI_KEY_UNUSED_DAYS} days') <= now() + interval '${AI_KEY_WARNING_DAYS} days'
      order by ai_access_tokens.id`,
    [organisationId, userId],
  );
  return found.rows.flatMap((row) => {
    const stop = stopOf(row);
    return stop.stopsAt && stop.stopReason ? [{ name: row.name, stopsAt: stop.stopsAt, reason: stop.stopReason }] : [];
  });
}
