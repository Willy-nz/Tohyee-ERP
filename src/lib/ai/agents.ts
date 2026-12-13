import { AGENT_NAME_MAX, agentAddress, agentDisplayName, agentNameFrom } from "@/lib/ai/agent-names";
import { writeAdminAuditEvent } from "@/lib/audit";
import type { AuthContext } from "@/lib/auth/guard";
import type { Role } from "@/lib/auth/roles";
import { coreQuery, type DbClient, withCoreTransaction } from "@/lib/db/transactions";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";

/*
 * Agent accounts (AGT1-AGT14, issue #222): an AI someone connects works as
 * an account of its own, not as the person. An agent account is a row in
 * `users` that belongs to one person (`agent_of_user_id`). It has its own
 * id, name and address-shaped label, is a member of organisations with its
 * own role, and can never sign in (core migration 0033 has the database
 * refuse a session for one). It's reached only through an AI key or AI app
 * sign-in its person made (`ai_access_tokens.agent_user_id`).
 */

/** At most this many agent accounts per person (turned off ones count: they can be turned on again). */
export const MAX_AGENT_ACCOUNTS = 20;

/** Stored where a password hash would be. It isn't one, so no password matches it. */
const NO_PASSWORD = "agent-account:no-password";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One of a person's agent accounts, as the AI page lists it. */
export type AgentAccount = {
  id: string;
  /** The name its person gave it, e.g. "Claude". */
  name: string;
  /** How it shows wherever a person's name would: "Claude (AI agent of Wiremu Kelly)". */
  displayName: string;
  /** Its address-shaped label in history, e.g. "wiremu+claude@example.co.nz". Nothing is ever sent to it. */
  address: string;
  /** Turned off, none of its keys or sign-ins work. */
  isActive: boolean;
  createdAt: string;
  /** The organisations it's a member of, with its own role there. */
  organisations: Array<{ id: string; displayName: string; role: Role }>;
};

/** Who an agent account is, for the code that acts as it. */
export type AgentIdentity = { id: string; email: string; displayName: string; name: string };

/** The person an agent account is made for. */
export type AgentPerson = { id: string; email: string; displayName: string };

/** Which agent account: one the person has (`id`), or one by name, made if they have none called that. */
export type AgentChoice = { id?: unknown; name?: unknown };

export function parseAgentName(input: unknown): string {
  const name = typeof input === "string" ? agentNameFrom(input) : null;
  if (!name) throw new ValidationError("Give the agent account a name.");
  if (typeof input === "string" && input.trim().length > AGENT_NAME_MAX) throw new ValidationError(`An agent account's name can be at most ${AGENT_NAME_MAX} characters.`);
  return name;
}

/** An agent choice from a request body: null when none was sent. */
export function parseAgentChoice(input: unknown): AgentChoice | null {
  if (input === undefined || input === null) return null;
  if (typeof input !== "object" || Array.isArray(input)) throw new ValidationError("Choose an agent account.");
  const choice = input as AgentChoice;
  if (choice.id === undefined && choice.name === undefined) throw new ValidationError("Choose an agent account.");
  return { id: choice.id, name: choice.name };
}

type AgentRow = { id: string; email: string; display_name: string; agent_name: string; is_active: boolean; created_at: string };

/** Serialises changes to one person's agent accounts, so names stay one each and the limit holds. */
async function lockPersonAgents(client: DbClient, personId: string): Promise<void> {
  await client.query("select pg_advisory_xact_lock(hashtext($1))", [`agent-accounts:${personId}`]);
}

async function insertAgent(client: DbClient, person: AgentPerson, name: string): Promise<AgentRow> {
  const count = await client.query<{ count: string }>("select count(*)::text as count from users where agent_of_user_id = $1", [person.id]);
  if (Number(count.rows[0].count) >= MAX_AGENT_ACCOUNTS) {
    throw new ConflictError(`You already have ${MAX_AGENT_ACCOUNTS} agent accounts. Use one of them, or rename one you no longer need.`);
  }
  // The address-shaped label: the person's address with "+name"; "-2", "-3" when that's taken.
  for (let attempt = 1; attempt <= 50; attempt += 1) {
    const address = agentAddress(person.email, name, attempt);
    if (!address) throw new ValidationError("That name is too long to make an agent account for your email address. Choose a shorter one.");
    const inserted = await client.query<AgentRow>(
      `insert into users (email, display_name, password_hash, is_server_admin, agent_of_user_id, agent_name)
       values ($1, $2, $3, false, $4, $5)
       on conflict (email) do nothing
       returning id::text, email, display_name, agent_name, is_active, created_at`,
      [address, agentDisplayName(name, person.displayName), NO_PASSWORD, person.id, name],
    );
    if (inserted.rows[0]) {
      await writeAdminAuditEvent(client, { userId: person.id, email: person.email }, {
        eventType: "agent_account.created",
        entityType: "user",
        entityId: inserted.rows[0].id,
        details: { name, address, agentOfUserId: person.id },
      });
      return inserted.rows[0];
    }
  }
  throw new ConflictError("Couldn't make an address for that agent account. Choose another name.");
}

const toIdentity = (row: AgentRow): AgentIdentity => ({ id: row.id, email: row.email, displayName: row.display_name, name: row.agent_name });

/**
 * The agent account a new key or AI app sign-in works as (AGT3): one of the
 * person's own by id, or by name, made when they have none called that.
 * Inside the caller's core transaction. A turned-off one is refused: its
 * person turns it on first.
 */
export async function ensureAgentAccount(client: DbClient, person: AgentPerson, choice: AgentChoice): Promise<AgentIdentity> {
  await lockPersonAgents(client, person.id);
  if (choice.id !== undefined && choice.id !== null && choice.id !== "") {
    const id = typeof choice.id === "string" && UUID.test(choice.id) ? choice.id.toLowerCase() : null;
    const found = id
      ? await client.query<AgentRow>("select id::text, email, display_name, agent_name, is_active, created_at from users where id = $1 and agent_of_user_id = $2", [id, person.id])
      : null;
    const row = found?.rows[0];
    if (!row) throw new NotFoundError("Choose one of your own agent accounts.");
    if (!row.is_active) throw new ConflictError(`The agent account "${row.agent_name}" is turned off. Turn it on first, or choose another.`);
    return toIdentity(row);
  }
  const name = parseAgentName(choice.name);
  const existing = await client.query<AgentRow>(
    "select id::text, email, display_name, agent_name, is_active, created_at from users where agent_of_user_id = $1 and lower(agent_name) = lower($2)",
    [person.id, name],
  );
  const row = existing.rows[0];
  if (row) {
    if (!row.is_active) throw new ConflictError(`Your agent account "${row.agent_name}" is turned off. Turn it on first, or use another name.`);
    return toIdentity(row);
  }
  return toIdentity(await insertAgent(client, person, name));
}

/**
 * Makes the agent account a member of an organisation its person is in,
 * with the person's role now (AGT4), unless it already is one: then its
 * role is left as an owner or admin set it. True when it was added. Inside
 * the caller's core transaction; takes no lock of its own (the code that
 * calls it already holds the person's membership).
 */
export async function ensureAgentMembership(client: DbClient, agent: Pick<AgentIdentity, "id" | "email">, person: AgentPerson, organisationId: string): Promise<boolean> {
  const added = await client.query<{ role: Role }>(
    `insert into organisation_members (organisation_id, user_id, role)
     select m.organisation_id, $2, m.role from organisation_members m where m.organisation_id = $1 and m.user_id = $3
     on conflict (organisation_id, user_id) do nothing
     returning role`,
    [organisationId, agent.id, person.id],
  );
  if (!added.rows[0]) return false;
  await writeAdminAuditEvent(client, { userId: person.id, email: person.email }, {
    eventType: "organisation.agent_account_added",
    entityType: "organisation",
    entityId: organisationId,
    details: { email: agent.email, userId: agent.id, role: added.rows[0].role, agentOfUserId: person.id },
  });
  return true;
}

/** The signed-in person's agent accounts, by name. */
export async function listAgentAccounts(auth: AuthContext): Promise<AgentAccount[]> {
  const agents = await coreQuery<AgentRow>(
    "select id::text, email, display_name, agent_name, is_active, created_at from users where agent_of_user_id = $1 order by lower(agent_name)",
    [auth.user.id],
  );
  if (agents.rows.length === 0) return [];
  const memberships = await coreQuery<{ user_id: string; id: string; display_name: string; role: Role }>(
    `select m.user_id::text, o.id, o.display_name, m.role
       from organisation_members m join organisations o on o.id = m.organisation_id
      where m.user_id = any($1::uuid[]) and o.is_active
      order by o.display_name, o.id`,
    [agents.rows.map((row) => row.id)],
  );
  return agents.rows.map((row) => ({
    id: row.id,
    name: row.agent_name,
    displayName: row.display_name,
    address: row.email,
    isActive: row.is_active,
    createdAt: new Date(row.created_at).toISOString(),
    organisations: memberships.rows.filter((entry) => entry.user_id === row.id).map((entry) => ({ id: entry.id, displayName: entry.display_name, role: entry.role })),
  }));
}

async function ownAgent(client: DbClient, auth: AuthContext, agentIdInput: unknown): Promise<AgentRow> {
  const id = typeof agentIdInput === "string" && UUID.test(agentIdInput) ? agentIdInput.toLowerCase() : null;
  const found = id
    ? await client.query<AgentRow>(
        "select id::text, email, display_name, agent_name, is_active, created_at from users where id = $1 and agent_of_user_id = $2 for update",
        [id, auth.user.id],
      )
    : null;
  if (!found?.rows[0]) throw new NotFoundError("That agent account wasn't found.");
  return found.rows[0];
}

/** Makes an agent account for the signed-in person, with nothing using it yet. */
export async function createAgentAccount(auth: AuthContext, input: { name: unknown }): Promise<AgentAccount> {
  const name = parseAgentName(input.name);
  const id = await withCoreTransaction(async (client) => {
    await lockPersonAgents(client, auth.user.id);
    const taken = await client.query("select 1 from users where agent_of_user_id = $1 and lower(agent_name) = lower($2)", [auth.user.id, name]);
    if (taken.rowCount) throw new ConflictError(`You already have an agent account called "${name}".`);
    return (await insertAgent(client, auth.user, name)).id;
  });
  return (await listAgentAccounts(auth)).find((agent) => agent.id === id)!;
}

/**
 * Renames one of the signed-in person's agent accounts, or turns it off or
 * on (AGT9). Off, every key and sign-in that works as it stops at once, in
 * every organisation; on, the ones that weren't revoked work again. Its
 * address-shaped label never changes, so its history stays its own.
 */
export async function updateAgentAccount(auth: AuthContext, agentIdInput: unknown, input: { name?: unknown; isActive?: unknown; revokeCredentials?: unknown }): Promise<AgentAccount> {
  if (input.isActive !== undefined && typeof input.isActive !== "boolean") throw new ValidationError("Say whether the agent account is on or off.");
  if (input.revokeCredentials !== undefined && typeof input.revokeCredentials !== "boolean") throw new ValidationError("Say whether to revoke the credentials.");
  if (input.revokeCredentials === true && input.isActive !== false) throw new ValidationError("Security lockdown must turn the agent off.");
  const name = input.name === undefined ? null : parseAgentName(input.name);
  const id = await withCoreTransaction(async (client) => {
    await lockPersonAgents(client, auth.user.id);
    // Lock pending codes before the agent row, matching the code exchange's lock order.
    // The person's advisory lock also serialises new consent and key creation.
    if (input.revokeCredentials === true && typeof agentIdInput === "string" && UUID.test(agentIdInput)) {
      await client.query("update oauth_authorization_codes set expires_at = now() where user_id = $1 and agent_user_id = $2 and used_at is null", [auth.user.id, agentIdInput]);
    }
    const agent = await ownAgent(client, auth, agentIdInput);
    if (name !== null && name !== agent.agent_name) {
      const taken = await client.query("select 1 from users where agent_of_user_id = $1 and lower(agent_name) = lower($2) and id <> $3", [auth.user.id, name, agent.id]);
      if (taken.rowCount) throw new ConflictError(`You already have an agent account called "${name}".`);
      await client.query("update users set agent_name = $2, display_name = $3, updated_at = now() where id = $1", [agent.id, name, agentDisplayName(name, auth.user.displayName)]);
      await writeAdminAuditEvent(client, { userId: auth.user.id, email: auth.user.email }, {
        eventType: "agent_account.renamed",
        entityType: "user",
        entityId: agent.id,
        details: { from: agent.agent_name, to: name },
      });
    }
    if (typeof input.isActive === "boolean" && input.isActive !== agent.is_active) {
      await client.query("update users set is_active = $2, updated_at = now() where id = $1", [agent.id, input.isActive]);
      await writeAdminAuditEvent(client, { userId: auth.user.id, email: auth.user.email }, {
        eventType: input.isActive ? "agent_account.turned_on" : "agent_account.turned_off",
        entityType: "user",
        entityId: agent.id,
        details: { name: name ?? agent.agent_name },
      });
    }
    if (input.revokeCredentials === true) {
      const revoked = await client.query(
        `update ai_access_tokens set revoked_at = now() where user_id = $1 and revoked_at is null
          and (agent_user_id = $2 or connection_group in (select connection_group from ai_access_tokens where user_id = $1 and agent_user_id = $2 and connection_group is not null))`,
        [auth.user.id, agent.id],
      );
      await writeAdminAuditEvent(client, { userId: auth.user.id, email: auth.user.email }, {
        eventType: "agent_account.security_lockdown", entityType: "user", entityId: agent.id,
        details: { name: name ?? agent.agent_name, credentialsRevoked: revoked.rowCount },
      });
    }
    return agent.id;
  });
  return (await listAgentAccounts(auth)).find((agent) => agent.id === id)!;
}

/**
 * Moves a key or AI app sign-in made before agent accounts, which still
 * works as the person, to an agent account (AGT10). An app's sign-in moves
 * in every organisation it reaches. The agent account joins each
 * organisation with the person's role, so what the key can do stays the
 * same; from then on what it does is recorded as the agent account.
 */
export async function moveAiTokenToAgent(auth: AuthContext, organisationId: string, tokenIdInput: unknown, choice: AgentChoice): Promise<{ agent: AgentIdentity; moved: number }> {
  const tokenId = typeof tokenIdInput === "string" && /^[0-9]{1,18}$/.test(tokenIdInput) ? tokenIdInput : null;
  if (!tokenId) throw new NotFoundError("AI key not found.");
  return withCoreTransaction(async (client) => {
    const found = await client.query<{ id: string; kind: string; name: string; agent_user_id: string | null; connection_group: string | null; revoked_at: string | null }>(
      `select id::text, kind, name, agent_user_id::text, connection_group::text, revoked_at from ai_access_tokens
        where id = $1 and organisation_id = $2 and user_id = $3 and kind in ('key', 'connection') for update`,
      [tokenId, organisationId, auth.user.id],
    );
    const row = found.rows[0];
    if (!row) throw new NotFoundError("AI key not found.");
    if (row.revoked_at) throw new ConflictError(row.kind === "connection" ? "That AI app is disconnected." : "That key is revoked.");
    if (row.agent_user_id) throw new ConflictError(`"${row.name}" already has an agent account.`);
    const agent = await ensureAgentAccount(client, auth.user, choice.id === undefined && choice.name === undefined ? { name: agentNameFrom(row.name) ?? "AI" } : choice);
    // An app's sign-in: every organisation it reaches, so one app is one account.
    const rows = await client.query<{ id: string; organisation_id: string }>(
      row.connection_group
        ? "select id::text, organisation_id from ai_access_tokens where connection_group = $1 and user_id = $2 and revoked_at is null and agent_user_id is null order by ai_access_tokens.id for update"
        : "select id::text, organisation_id from ai_access_tokens where id = $1 and user_id = $2",
      [row.connection_group ?? row.id, auth.user.id],
    );
    for (const each of rows.rows) {
      const member = await client.query("select 1 from organisation_members where organisation_id = $1 and user_id = $2 for share", [each.organisation_id, auth.user.id]);
      // Somewhere the person is no longer a member: that row doesn't work anyway, and stays as it is.
      if (!member.rowCount) continue;
      await ensureAgentMembership(client, agent, auth.user, each.organisation_id);
      await client.query("update ai_access_tokens set agent_user_id = $2 where id = $1", [each.id, agent.id]);
      await writeAdminAuditEvent(client, { userId: auth.user.id, email: auth.user.email }, {
        eventType: "ai_access_token.moved_to_agent_account",
        entityType: "organisation",
        entityId: each.organisation_id,
        details: { tokenId: each.id, name: row.name, agentUserId: agent.id, agent: agent.name },
      });
    }
    return { agent, moved: rows.rows.length };
  });
}

/** The ids of a person's agent accounts, on or off: what their AI did is recorded under these (AGT6). */
export async function agentAccountIdsOf(personId: string): Promise<string[]> {
  if (!UUID.test(personId)) return [];
  const found = await coreQuery<{ id: string }>("select id::text from users where agent_of_user_id = $1", [personId]);
  return found.rows.map((row) => row.id);
}

/**
 * A person and their agent accounts count as one person wherever a rule
 * says nobody approves their own work (AGT8). The people behind any of
 * `userIds` that are agent accounts (none for ids that are people).
 */
export async function personsBehindAgents(userIds: ReadonlyArray<string | null | undefined>): Promise<string[]> {
  const ids = userIds.filter((id): id is string => typeof id === "string" && UUID.test(id));
  if (ids.length === 0) return [];
  const found = await coreQuery<{ id: string }>("select agent_of_user_id::text as id from users where id = any($1::uuid[]) and agent_of_user_id is not null", [ids]);
  return found.rows.map((row) => row.id);
}
