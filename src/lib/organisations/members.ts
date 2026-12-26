import { randomBytes } from "node:crypto";
import { writeAdminAuditEvent } from "@/lib/audit";
import type { AuthContext } from "@/lib/auth/guard";
import { hashPassword } from "@/lib/auth/password";
import { isRole, type Role, roleAtLeast } from "@/lib/auth/roles";
import { normaliseEmail, parseDisplayName } from "@/lib/auth/service";
import { createSetupLink, emailConfirmationInvite, emailInvitation, emailSetupLink, markSetupLinkEmailed } from "@/lib/auth/setup-links";
import { coreQuery, type DbClient, withCoreTransaction } from "@/lib/db/transactions";
import { withOrganisationTransaction } from "@/lib/db/org-transaction";
import { ForbiddenError, NotFoundError, TooManyRequestsError, ValidationError } from "@/lib/errors";
import { businessTimeZone } from "@/lib/dates";
import {
  type AccessInput,
  type AccessState,
  accessState,
  extendedEnd,
  formatMoment,
  type LocalMoment,
  parseAccessWindow,
  startParts,
  untilParts,
} from "@/lib/organisations/access-window";
import { getOrganisation, memberAccessCurrentSql } from "@/lib/organisations/registry";
import { removePayrollAccess, removePayrollAccessOnJoin } from "@/lib/payroll/access";
import { createConfirmEmailUrl } from "@/lib/auth/account-recovery";
import { holdInvitation, markWaitingEmailed, WAITING_DAYS } from "@/lib/organisations/waiting-members";

export type Member = {
  userId: string;
  email: string;
  displayName: string;
  role: Role;
  isActive: boolean;
  addedAt: string;
  /**
   * Invited: this organisation's invitation made their login, and it
   * hasn't been signed in to yet. People and roles offers Resend and Cancel.
   */
  invited: boolean;
  /** When the invitation was last sent (null unless invited). */
  invitationSentAt: string | null;
  /** When the invitation's link stops (null: it was used, or has expired, so only Resend helps), and whether it was emailed. */
  invitationLink: { expiresAt: string; emailed: boolean } | null;
  /**
   * Their login was never finished (no two-step sign-in set up) and isn't an
   * invitation of this organisation's: People and roles offers Send setup
   * link, which only ever goes to their own email address (MSL1).
   */
  setupUnfinished: boolean;
  /** Time-limited access: instants, null for no limit. */
  accessStartsAt: string | null;
  accessEndsAt: string | null;
  /** The same, as people entered them (business time zone). */
  accessFrom: LocalMoment | null;
  accessUntil: LocalMoment | null;
  accessState: AccessState;
  /**
   * Set for an AI agent account (AGT4): the person it belongs to. It's a
   * member in its own right, with its own role, and can't sign in.
   */
  agentOf: { userId: string; displayName: string } | null;
};

type MemberRow = {
  user_id: string;
  email: string;
  display_name: string;
  role: Role;
  is_active: boolean;
  created_at: string;
  invited: boolean;
  invitation_sent_at: string | null;
  link_expires_at: string | null;
  link_emailed: boolean | null;
  setup_unfinished: boolean;
  access_starts_at: string | null;
  access_ends_at: string | null;
  agent_of_user_id: string | null;
  agent_of_name: string | null;
};

function accessFields(starts: Date | string | null, ends: Date | string | null) {
  const timeZone = businessTimeZone();
  const accessStartsAt = starts ? new Date(starts).toISOString() : null;
  const accessEndsAt = ends ? new Date(ends).toISOString() : null;
  return {
    accessStartsAt,
    accessEndsAt,
    accessFrom: accessStartsAt ? startParts(accessStartsAt, timeZone) : null,
    accessUntil: accessEndsAt ? untilParts(accessEndsAt, timeZone) : null,
    accessState: accessState({ startsAt: accessStartsAt, endsAt: accessEndsAt }),
  };
}

function toMember(row: MemberRow): Member {
  return {
    userId: row.user_id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    isActive: row.is_active,
    addedAt: row.created_at,
    invited: row.invited,
    invitationSentAt: row.invited && row.invitation_sent_at ? new Date(row.invitation_sent_at).toISOString() : null,
    invitationLink: row.invited && row.link_expires_at ? { expiresAt: new Date(row.link_expires_at).toISOString(), emailed: row.link_emailed === true } : null,
    setupUnfinished: row.setup_unfinished && !row.invited,
    ...accessFields(row.access_starts_at, row.access_ends_at),
    agentOf: row.agent_of_user_id ? { userId: row.agent_of_user_id, displayName: row.agent_of_name ?? "" } : null,
  };
}

const MEMBER_SELECT = `
  select m.user_id, u.email, u.display_name, m.role, u.is_active, m.created_at, m.access_starts_at, m.access_ends_at,
         (i.user_id is not null and u.last_login_at is null) as invited, i.last_sent_at as invitation_sent_at,
         l.expires_at as link_expires_at, l.proves_email as link_emailed,
         -- An agent account has no login to set up.
         (u.totp_enabled_at is null and u.is_active and not u.is_server_admin and not u.google_only and u.agent_of_user_id is null) as setup_unfinished,
         u.agent_of_user_id::text, (select p.display_name from users p where p.id = u.agent_of_user_id) as agent_of_name
    from organisation_members m
    join users u on u.id = m.user_id
    left join organisation_invitations i on i.organisation_id = m.organisation_id and i.user_id = m.user_id
    left join lateral (
      select s.expires_at, s.proves_email from user_setup_links s
       where s.user_id = m.user_id and s.used_at is null and s.expires_at > now()
       order by s.expires_at desc limit 1) l on true`;

export async function listMembers(organisationId: string): Promise<Member[]> {
  const result = await coreQuery<MemberRow>(
    `${MEMBER_SELECT}
      where m.organisation_id = $1
      order by case m.role when 'owner' then 0 when 'admin' then 1 when 'bookkeeper' then 2 when 'viewer' then 3 when 'sales_manager' then 4 when 'sales_rep' then 5 when 'farm_worker' then 6 else 7 end,
               u.display_name`,
    [organisationId],
  );
  return result.rows.map(toMember);
}

function parseRole(input: unknown): Role {
  if (!isRole(input)) {
    throw new ValidationError("role must be owner, admin, bookkeeper, viewer, report_viewer, sales_manager, sales_rep or farm_worker.");
  }
  return input;
}

/** Only owners may hand out, take away or change the owner role. */
function assertCanManage(actorRole: Role, targetCurrentRole: Role | null, newRole: Role | null) {
  const touchesOwner = targetCurrentRole === "owner" || newRole === "owner";
  if (touchesOwner && actorRole !== "owner") {
    throw new ForbiddenError("Only an owner can add, change or remove owners.");
  }
}

async function assertAnOwnerRemains(client: DbClient, organisationId: string) {
  const owners = await client.query<{ count: string; lasting: string }>(
    `select count(*)::text as count,
            -- Time-limited access: one owner always has access now with no end.
            count(*) filter (where m.access_ends_at is null and ${memberAccessCurrentSql("m")})::text as lasting
       from organisation_members m
       join users u on u.id = m.user_id
      -- A person: an AI agent account with the owner role doesn't count (AGT4).
      where m.organisation_id = $1 and m.role = 'owner' and u.agent_of_user_id is null`,
    [organisationId],
  );
  if (owners.rows[0]?.count === "0") {
    throw new ValidationError("An organisation must always have at least one owner.");
  }
  if (owners.rows[0]?.lasting === "0") {
    throw new ValidationError("At least one owner must keep access with no end date. Make someone else an owner first.");
  }
}

async function readMember(client: DbClient, organisationId: string, userId: string): Promise<Member> {
  const row = await client.query<MemberRow>(`${MEMBER_SELECT} where m.organisation_id = $1 and m.user_id = $2`, [organisationId, userId]);
  return toMember(row.rows[0]);
}

/*
 * Inviting people: an owner or admin
 * invites someone by email with a role from People and roles. Someone who
 * already has a login is added, as addMember always did. Someone new gets a
 * login (never a server admin, in no other organisation) and an emailed setup
 * link to choose a password or continue with Google. They
 * show as Invited, with Resend and Cancel, until they first sign in.
 */

/** Adds, invitations and resends an organisation may make in an hour. */
export const INVITES_PER_HOUR = 30;

/** What an invitation gives back: the setup link only when it couldn't be emailed. */
export type InvitationLink = { emailed: boolean; expiresAt: string; url: string | null; localOnly: boolean };
/**
 * The person has a login whose email address isn't confirmed yet, so they
 * weren't added: the invitation waits until they confirm it. The setup link
 * is never shown here, only emailed.
 */
export type WaitingOutcome = { emailed: boolean };
export type InviteResult = { member: Member | null; invited: boolean; invitation: InvitationLink | null; waiting: WaitingOutcome | null };

async function assertInviteRate(client: DbClient, organisationId: string) {
  const recent = await client.query<{ count: string }>(
    `select count(*)::text as count from admin_audit_events
      where entity_type = 'organisation' and entity_id = $1
        and event_type in ('organisation.member_added', 'organisation.member_invited', 'organisation.invitation_resent', 'organisation.member_waiting', 'organisation.setup_link_sent')
        and created_at > now() - interval '1 hour'`,
    [organisationId],
  );
  if (Number(recent.rows[0]?.count ?? 0) >= INVITES_PER_HOUR) {
    throw new TooManyRequestsError(`This organisation has added or invited ${INVITES_PER_HOUR} people in the last hour. Wait a while, then try again.`);
  }
}

async function sendInvitation(
  auth: AuthContext,
  organisationId: string,
  person: { email: string; displayName: string },
  link: { token: string; url: string; expiresAt: string; localOnly: boolean },
  showLinkIfNotEmailed: boolean,
): Promise<InvitationLink> {
  const organisation = await getOrganisation(organisationId);
  const emailed = await emailInvitation(person, link, auth.user, organisation?.displayName ?? organisationId);
  // Emailed and shown to nobody: using it confirms the address is theirs.
  if (emailed) await markSetupLinkEmailed(link.token);
  return {
    emailed,
    expiresAt: link.expiresAt,
    // Shown only when it couldn't be emailed: then the inviter passes it on.
    url: !emailed && showLinkIfNotEmailed ? link.url : null,
    localOnly: link.localOnly,
  };
}

type WaitingLinks = { setup: Awaited<ReturnType<typeof createSetupLink>>; confirmUrl: string | null } | null;

/**
 * What a waiting invitation's email carries: for a login that's in use, a
 * link that only confirms the address; and always a setup link, for the
 * person whose address it is when someone else holds the login. Null when the login is off.
 */
async function waitingLinks(client: DbClient, userId: string, login: { is_active: boolean; in_use: boolean }, auth: AuthContext): Promise<WaitingLinks> {
  if (!login.is_active) return null;
  return { setup: await createSetupLink(client, userId, auth.user), confirmUrl: login.in_use ? await createConfirmEmailUrl(client, userId) : null };
}

async function emailWaiting(auth: AuthContext, organisationId: string, userId: string, person: { email: string; displayName: string }, links: WaitingLinks): Promise<boolean> {
  let emailed = false;
  if (links) {
    const organisation = await getOrganisation(organisationId);
    emailed = await emailConfirmationInvite(person, links.setup, auth.user, organisation?.displayName ?? organisationId, links.confirmUrl);
    if (emailed) await markSetupLinkEmailed(links.setup.token);
  }
  await markWaitingEmailed(organisationId, userId, emailed);
  return emailed;
}

/** Locks a waiting invitation (they haven't joined yet), or null when there isn't one. */
async function lockWaiting(client: DbClient, organisationId: string, userId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return null;
  const found = await client.query<{ email: string; display_name: string; role: Role; is_active: boolean; in_use: boolean }>(
    `select u.email, u.display_name, w.role, u.is_active, (u.totp_enabled_at is not null or u.google_only) as in_use
       from organisation_waiting_members w join users u on u.id = w.user_id
      where w.organisation_id = $1 and w.user_id = $2 and w.invited_at > now() - ($3::int * interval '1 day')
      for update of u, w`,
    [organisationId, userId, WAITING_DAYS],
  );
  return found.rows[0] ?? null;
}

/** Resend, for an invitation waiting on a confirmed address: new links to their mailbox. Null when there's none waiting. */
export async function resendWaiting(auth: AuthContext, actorRole: Role, organisationId: string, userId: string): Promise<WaitingOutcome | null> {
  const done = await withCoreTransaction(async (client) => {
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [`members:${organisationId}`]);
    const waiting = await lockWaiting(client, organisationId, userId);
    if (!waiting) return null;
    assertCanManage(actorRole, waiting.role, null);
    if (!waiting.is_active) throw new ValidationError(`${waiting.email}'s login has been turned off by a server admin.`);
    await assertInviteRate(client, organisationId);
    await client.query("update organisation_waiting_members set invited_at = now() where organisation_id = $1 and user_id = $2", [organisationId, userId]);
    await writeAdminAuditEvent(client, { userId: auth.user.id, email: auth.user.email }, {
      eventType: "organisation.invitation_resent",
      entityType: "organisation",
      entityId: organisationId,
      details: { email: waiting.email, userId, waiting: true },
    });
    return { waiting, links: await waitingLinks(client, userId, waiting, auth) };
  });
  if (!done) return null;
  return { emailed: await emailWaiting(auth, organisationId, userId, { email: done.waiting.email, displayName: done.waiting.display_name }, done.links) };
}

/** Cancel, for an invitation that's waiting: they won't join. Their login isn't touched. False when there's none waiting. */
export async function cancelWaiting(auth: AuthContext, actorRole: Role, organisationId: string, userId: string): Promise<boolean> {
  return withCoreTransaction(async (client) => {
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [`members:${organisationId}`]);
    const waiting = await lockWaiting(client, organisationId, userId);
    if (!waiting) return false;
    assertCanManage(actorRole, waiting.role, null);
    await client.query("delete from organisation_waiting_members where organisation_id = $1 and user_id = $2", [organisationId, userId]);
    await writeAdminAuditEvent(client, { userId: auth.user.id, email: auth.user.email }, {
      eventType: "organisation.invitation_cancelled",
      entityType: "organisation",
      entityId: organisationId,
      details: { email: waiting.email, userId, loginRemoved: false, waiting: true },
    });
    return true;
  });
}

export async function inviteMember(
  auth: AuthContext,
  actorRole: Role,
  organisationId: string,
  input: { email: unknown; displayName: unknown; role: unknown; access?: AccessInput },
): Promise<InviteResult> {
  const email = normaliseEmail(input.email);
  // Time-limited access: optional "from" and "until".
  const window = parseAccessWindow(input.access ?? {}, businessTimeZone());
  const windowValues = [window.startsAt?.toISOString() ?? null, window.endsAt?.toISOString() ?? null];
  const windowDetails = accessAuditDetails(window.startsAt, window.endsAt);
  // People and roles always asks; it's only used for a new login.
  const displayName = input.displayName == null || (typeof input.displayName === "string" && !input.displayName.trim()) ? null : parseDisplayName(input.displayName);
  const role = parseRole(input.role);
  assertCanManage(actorRole, null, role);
  await clearPayrollAccessBeforeJoining(auth, organisationId, email);
  // Nobody knows this password: the person chooses their own through the link.
  const passwordHash = await hashPassword(randomBytes(32).toString("base64url"));
  const actor = { userId: auth.user.id, email: auth.user.email };

  const done = await withCoreTransaction(async (client) => {
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [`members:${organisationId}`]);
    await assertInviteRate(client, organisationId);
    const created = await client.query<{ id: string }>(
      `insert into users (email, display_name, password_hash, is_server_admin)
       values ($1, $2, $3, false)
       on conflict (email) do nothing
       returning id`,
      [email, displayName ?? email, passwordHash],
    );
    const newUserId = created.rows[0]?.id;
    if (newUserId && !displayName) throw new ValidationError("Enter their name.");
    if (!newUserId) {
      const existing = await client.query<{ id: string; confirmed: boolean; is_active: boolean; display_name: string; is_agent: boolean; in_use: boolean }>(
        "select id, email_confirmed_at is not null as confirmed, is_active, display_name, (totp_enabled_at is not null or google_only) as in_use, agent_of_user_id is not null as is_agent from users where email = $1 for update",
        [email],
      );
      // An agent account joins when its person makes a key or connects an AI app for this organisation, never by invitation.
      if (existing.rows[0].is_agent) throw new ValidationError(`${email} is an AI agent account. It joins when its person connects their AI to this organisation on the AI page.`);
      const userId = existing.rows[0].id;
      if (!existing.rows[0].confirmed) {
        // Nobody has shown this address is theirs (its setup link was passed on by hand), so the
        // login may not be theirs: the invitation waits for them to confirm it by email.
        const already = await client.query("select 1 from organisation_members where organisation_id = $1 and user_id = $2", [organisationId, userId]);
        if (already.rows[0]) throw new ValidationError(`${email} is already a member. Change their role instead.`);
        await holdInvitation(client, {
          organisationId,
          userId,
          role,
          accessStartsAt: windowValues[0],
          accessEndsAt: windowValues[1],
          invitedBy: { userId: auth.user.id, email: auth.user.email },
        });
        await writeAdminAuditEvent(client, actor, {
          eventType: "organisation.member_waiting",
          entityType: "organisation",
          entityId: organisationId,
          details: { email, role, userId, reason: "email not confirmed", ...windowDetails },
        });
        const links = await waitingLinks(client, userId, existing.rows[0], auth);
        return { member: null, link: null, confirm: { links, userId, person: { email, displayName: existing.rows[0].display_name } } };
      }
      // They have a login already: added as before, and nothing is sent to it.
      await client.query("delete from organisation_waiting_members where organisation_id = $1 and user_id = $2", [organisationId, userId]);
      const inserted = await client.query(
        "insert into organisation_members (organisation_id, user_id, role, access_starts_at, access_ends_at) values ($1, $2, $3, $4, $5) on conflict do nothing",
        [organisationId, userId, role, ...windowValues],
      );
      if (inserted.rowCount === 0) throw new ValidationError(`${email} is already a member. Change their role instead.`);
      await writeAdminAuditEvent(client, actor, {
        eventType: "organisation.member_added",
        entityType: "organisation",
        entityId: organisationId,
        details: { email, role, ...windowDetails },
      });
      return { member: await readMember(client, organisationId, userId), link: null, confirm: null };
    }
    await writeAdminAuditEvent(client, actor, {
      eventType: "user.created",
      entityType: "user",
      entityId: newUserId,
      details: { email, isServerAdmin: false, invitedTo: organisationId },
    });
    await client.query(
      "insert into organisation_members (organisation_id, user_id, role, access_starts_at, access_ends_at) values ($1, $2, $3, $4, $5)",
      [organisationId, newUserId, role, ...windowValues],
    );
    await client.query(
      "insert into organisation_invitations (organisation_id, user_id, invited_by_user_id, invited_by_email) values ($1, $2, $3, $4)",
      [organisationId, newUserId, auth.user.id, auth.user.email],
    );
    await writeAdminAuditEvent(client, actor, {
      eventType: "organisation.member_invited",
      entityType: "organisation",
      entityId: organisationId,
      details: { email, role, userId: newUserId, ...windowDetails },
    });
    const link = await createSetupLink(client, newUserId, auth.user);
    return { member: await readMember(client, organisationId, newUserId), link, confirm: null };
  });
  if (done.confirm) {
    const emailed = await emailWaiting(auth, organisationId, done.confirm.userId, done.confirm.person, done.confirm.links);
    return { member: null, invited: false, invitation: null, waiting: { emailed } };
  }
  if (!done.member) throw new Error("inviteMember: no member");
  if (!done.link) return { member: done.member, invited: false, invitation: null, waiting: null };
  const invitation = await sendInvitation(auth, organisationId, done.member, done.link, true);
  return { member: done.member, invited: true, invitation, waiting: null };
}

type InvitationRow = { email: string; display_name: string; role: Role; is_active: boolean; other_memberships: number };

/** The invitation, if this member is still Invited; under the members lock. */
async function lockInvitation(client: DbClient, organisationId: string, userId: string): Promise<InvitationRow> {
  if (!/^[0-9a-f-]{36}$/i.test(userId)) throw new NotFoundError("There's no invitation waiting for this person.");
  const found = await client.query<InvitationRow>(
    `select u.email, u.display_name, m.role, u.is_active,
            (select count(*) from organisation_members o where o.user_id = u.id and o.organisation_id <> $1)::int as other_memberships
       from organisation_invitations i
       join organisation_members m on m.organisation_id = i.organisation_id and m.user_id = i.user_id
       join users u on u.id = i.user_id
      where i.organisation_id = $1 and i.user_id = $2 and u.last_login_at is null and not u.is_server_admin
      for update of u`,
    [organisationId, userId],
  );
  const row = found.rows[0];
  if (!row) throw new NotFoundError("There's no invitation waiting for this person.");
  return row;
}

/**
 * Resend: a new setup link for an invitation that's still waiting (the old
 * link stops). Only for a login this organisation's invitation made and that
 * nobody has signed in to, so it can't be used on anyone else's login.
 */
export async function resendInvitation(auth: AuthContext, actorRole: Role, organisationId: string, userId: string): Promise<InvitationLink> {
  const done = await withCoreTransaction(async (client) => {
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [`members:${organisationId}`]);
    const invitation = await lockInvitation(client, organisationId, userId);
    assertCanManage(actorRole, invitation.role, null);
    if (!invitation.is_active) throw new ValidationError(`${invitation.email}'s login has been turned off by a server admin.`);
    await assertInviteRate(client, organisationId);
    const link = await createSetupLink(client, userId, auth.user);
    await client.query("update organisation_invitations set last_sent_at = now() where organisation_id = $1 and user_id = $2", [organisationId, userId]);
    await writeAdminAuditEvent(client, { userId: auth.user.id, email: auth.user.email }, {
      eventType: "organisation.invitation_resent",
      entityType: "organisation",
      entityId: organisationId,
      details: { email: invitation.email, userId },
    });
    return { invitation, link };
  });
  // Once another organisation has them too, the link only goes by email.
  return sendInvitation(auth, organisationId, { email: done.invitation.email, displayName: done.invitation.display_name }, done.link, done.invitation.other_memberships === 0);
}

/** What Send setup link did: the link itself is never given back. */
export type SetupLinkSent = { emailed: boolean; expiresAt: string | null };

/**
 * Send setup link (MSL1): for a member whose login was never finished (no
 * two-step sign-in set up), a fresh setup link goes to their own email
 * address. Unlike an invitation's link it is never shown to whoever asked:
 * the login may be used in other organisations too, so only the mailbox's
 * owner gets it. If the email can't be sent the link is stopped at once.
 */
export async function sendMemberSetupLink(auth: AuthContext, actorRole: Role, organisationId: string, userId: string): Promise<SetupLinkSent> {
  const done = await withCoreTransaction(async (client) => {
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [`members:${organisationId}`]);
    if (!/^[0-9a-f-]{36}$/i.test(userId)) throw new NotFoundError("That person isn't in this organisation.");
    const found = await client.query<{ email: string; display_name: string; role: Role; is_active: boolean; unfinished: boolean; server_admin: boolean; google_only: boolean; is_agent: boolean }>(
      `select u.email, u.display_name, m.role, u.is_active, u.totp_enabled_at is null as unfinished, u.is_server_admin as server_admin, u.google_only, u.agent_of_user_id is not null as is_agent
         from organisation_members m join users u on u.id = m.user_id
        where m.organisation_id = $1 and m.user_id = $2
        for update of u`,
      [organisationId, userId],
    );
    const row = found.rows[0];
    if (!row) throw new NotFoundError("That person isn't in this organisation.");
    assertCanManage(actorRole, row.role, null);
    if (row.is_agent) throw new ValidationError(`${row.display_name} is an AI agent account: it has no login to set up.`);
    if (!row.is_active) throw new ValidationError(`${row.email}'s login has been turned off by a server admin.`);
    if (row.server_admin) throw new ValidationError(`${row.email} is a server admin: another server admin sends their setup link from Users.`);
    if (row.google_only) throw new ValidationError(`${row.email} signs in with Google, so there's no login to set up.`);
    if (!row.unfinished) throw new ValidationError(`${row.email} has already set up their login. If they can't sign in, a server admin can reset their two-step sign-in from Users.`);
    await assertInviteRate(client, organisationId);
    const link = await createSetupLink(client, userId, auth.user);
    await writeAdminAuditEvent(client, { userId: auth.user.id, email: auth.user.email }, {
      eventType: "organisation.setup_link_sent",
      entityType: "organisation",
      entityId: organisationId,
      details: { email: row.email, userId },
    });
    return { person: { email: row.email, displayName: row.display_name }, link };
  });
  const emailed = await emailSetupLink(done.person, done.link, auth.user.email);
  if (emailed) {
    await markSetupLinkEmailed(done.link.token);
    return { emailed: true, expiresAt: done.link.expiresAt };
  }
  // Nobody got it, so nobody may use it.
  await coreQuery("update user_setup_links set used_at = now() where user_id = $1 and used_at is null", [userId]);
  return { emailed: false, expiresAt: null };
}

/**
 * Cancel: takes the invited person out of the organisation, and takes away
 * the login the invitation made when nothing else uses it: no other
 * organisation, never signed in to, not a server admin.
 */
export async function cancelInvitation(auth: AuthContext, actorRole: Role, organisationId: string, userId: string): Promise<{ loginRemoved: boolean }> {
  const invitation = await withCoreTransaction(async (client) => {
    const row = await lockInvitation(client, organisationId, userId);
    assertCanManage(actorRole, row.role, null);
    return row;
  });
  await removeMember(auth, actorRole, organisationId, userId);
  return withCoreTransaction(async (client) => {
    const removed = await client.query(
      `delete from users u
        where u.id = $1 and u.last_login_at is null and not u.is_server_admin
          and not exists (select 1 from organisation_members m where m.user_id = u.id)
          and not exists (select 1 from organisations o where o.demo_for_user_id = u.id or o.created_by = u.id)`,
      [userId],
    );
    const loginRemoved = removed.rowCount === 1;
    await writeAdminAuditEvent(client, { userId: auth.user.id, email: auth.user.email }, {
      eventType: "organisation.invitation_cancelled",
      entityType: "organisation",
      entityId: organisationId,
      details: { email: invitation.email, userId, loginRemoved },
    });
    if (loginRemoved) {
      await writeAdminAuditEvent(client, { userId: auth.user.id, email: auth.user.email }, {
        eventType: "user.deleted",
        entityType: "user",
        entityId: userId,
        details: { email: invitation.email, reason: "Invitation cancelled before it was used", organisationId },
      });
    }
    return { loginRemoved };
  });
}

/**
 * Someone added (back) to an organisation starts without payroll access, even
 * if they had it before they were removed (example PE12). Done in the
 * organisation's database before the membership is added, so a failure here
 * adds nobody.
 */
async function clearPayrollAccessBeforeJoining(auth: AuthContext, organisationId: string, email: string) {
  const user = await coreQuery<{ id: string; is_member: boolean }>(
    `select u.id, exists (
       select 1 from organisation_members m where m.organisation_id = $1 and m.user_id = u.id
     ) as is_member
       from users u where u.email = $2`,
    [organisationId, email],
  );
  const found = user.rows[0];
  if (!found || found.is_member) return;
  const organisation = await getOrganisation(organisationId);
  if (!organisation || organisation.provisioningStatus !== "ready") return;
  await withOrganisationTransaction(organisation, { userId: auth.user.id, email: auth.user.email }, (tx) =>
    removePayrollAccessOnJoin(tx, found.id, email),
  );
}

/**
 * Takes away someone's payroll access when they leave the organisation or
 * drop below bookkeeper (PE13), so it never comes back without an admin
 * granting it again. Done in the organisation's database before the
 * membership changes: if the membership change then fails they've only lost
 * access, never gained it.
 */
async function revokePayrollAccess(
  auth: AuthContext,
  actorRole: Role,
  organisationId: string,
  userId: string,
  nextRole: Role | null,
  reason: string,
) {
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return;
  // Only when the change itself would be allowed (checked again, under lock, below).
  const current = await coreQuery<{ role: Role }>(
    "select role from organisation_members where organisation_id = $1 and user_id = $2",
    [organisationId, userId],
  );
  if (!current.rows[0]) return;
  assertCanManage(actorRole, current.rows[0].role, nextRole);
  const organisation = await getOrganisation(organisationId);
  if (!organisation || organisation.provisioningStatus !== "ready") return;
  const user = await coreQuery<{ email: string }>("select email from users where id = $1", [userId]);
  await withOrganisationTransaction(organisation, { userId: auth.user.id, email: auth.user.email }, (tx) =>
    removePayrollAccess(tx, userId, user.rows[0]?.email ?? "", reason),
  );
}

/** The AI agent accounts of `personId` that are members of the organisation. */
async function agentMembersOf(organisationId: string, personId: string): Promise<Array<{ userId: string }>> {
  const found = await coreQuery<{ user_id: string }>(
    "select m.user_id::text from organisation_members m join users u on u.id = m.user_id where m.organisation_id = $1 and u.agent_of_user_id = $2",
    [organisationId, personId],
  );
  return found.rows.map((row) => ({ userId: row.user_id }));
}

async function lockMember(client: DbClient, organisationId: string, userId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(userId)) {
    throw new NotFoundError("Member not found.");
  }
  const existing = await client.query<{ role: Role }>(
    `select role from organisation_members
      where organisation_id = $1 and user_id = $2
      for update`,
    [organisationId, userId],
  );
  const role = existing.rows[0]?.role;
  if (!role) {
    throw new NotFoundError("Member not found.");
  }
  return role;
}

export async function changeMemberRole(
  auth: AuthContext,
  actorRole: Role,
  organisationId: string,
  userId: string,
  input: { role: unknown },
): Promise<void> {
  const role = parseRole(input.role);
  if (!roleAtLeast(role, "bookkeeper")) {
    await revokePayrollAccess(auth, actorRole, organisationId, userId, role, "Role changed below bookkeeper");
  }
  await withCoreTransaction(async (client) => {
    // Serialise membership changes for this organisation (last-owner check).
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [`members:${organisationId}`]);
    const current = await lockMember(client, organisationId, userId);
    assertCanManage(actorRole, current, role);
    await client.query(
      `update organisation_members set role = $3, updated_at = now()
        where organisation_id = $1 and user_id = $2`,
      [organisationId, userId, role],
    );
    await assertAnOwnerRemains(client, organisationId);
    await writeAdminAuditEvent(client, { userId: auth.user.id, email: auth.user.email }, {
      eventType: "organisation.member_role_changed",
      entityType: "organisation",
      entityId: organisationId,
      details: { userId, from: current, to: role },
    });
  });
}

export async function removeMember(
  auth: AuthContext,
  actorRole: Role,
  organisationId: string,
  userId: string,
): Promise<void> {
  await revokePayrollAccess(auth, actorRole, organisationId, userId, null, "Removed from the organisation");
  // A person's AI agent accounts leave with them (AGT9): their payroll access first, as for the person.
  const agents = /^[0-9a-f-]{36}$/i.test(userId) ? await agentMembersOf(organisationId, userId) : [];
  for (const agent of agents) await revokePayrollAccess(auth, actorRole, organisationId, agent.userId, null, "Its person was removed from the organisation");
  await withCoreTransaction(async (client) => {
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [`members:${organisationId}`]);
    const current = await lockMember(client, organisationId, userId);
    assertCanManage(actorRole, current, null);
    await client.query(
      "delete from organisation_members where organisation_id = $1 and user_id = $2",
      [organisationId, userId],
    );
    const agentsRemoved = await client.query(
      "delete from organisation_members m using users u where u.id = m.user_id and m.organisation_id = $1 and u.agent_of_user_id = $2",
      [organisationId, userId],
    );
    await assertAnOwnerRemains(client, organisationId);
    // Their AI keys for this organisation stop for good, so
    // adding them back later doesn't bring old keys back to life. Removing
    // an agent account stops the keys and sign-ins that work as it here.
    const revoked = await client.query(
      `update ai_access_tokens set revoked_at = now()
        where organisation_id = $1 and (user_id = $2 or agent_user_id = $2) and revoked_at is null`,
      [organisationId, userId],
    );
    // Connected AI apps are rows above too; a code not yet swapped for tokens stops as well.
    await client.query("update oauth_authorization_codes set used_at = now() where organisation_id = $1 and user_id = $2 and used_at is null", [organisationId, userId]);
    // Their farm app keys too (FA2).
    const appKeys = await client.query("update farm_app_keys set revoked_at = now() where organisation_id = $1 and user_id = $2 and revoked_at is null", [organisationId, userId]);
    // And the calendar screens they set up (SC9).
    await client.query("update calendar_screen_keys set revoked_at = now() where organisation_id = $1 and user_id = $2 and revoked_at is null", [organisationId, userId]);
    await writeAdminAuditEvent(client, { userId: auth.user.id, email: auth.user.email }, {
      eventType: "organisation.member_removed",
      entityType: "organisation",
      entityId: organisationId,
      details: { userId, role: current, aiKeysRevoked: revoked.rowCount, farmAppKeysRevoked: appKeys.rowCount, ...(agentsRemoved.rowCount ? { agentAccountsRemoved: agentsRemoved.rowCount } : {}) },
    });
  });
  // Their farm mailboxes, and everything read from them (FC15); and their CRM mailboxes' tokens (MAIL11).
  const organisation = await getOrganisation(organisationId);
  if (organisation && organisation.provisioningStatus === "ready" && organisation.migrationStatus === "current") {
    const { disconnectMemberFarmMail } = await import("@/lib/farming/calendar");
    await disconnectMemberFarmMail(organisation, userId);
    const { disconnectMemberMail } = await import("@/lib/crm/mail/service");
    await disconnectMemberMail(organisation, userId);
  }
}

// ---------------------------------------------------------------- time-limited access

/** The window for the audit trail: instants, and the dates as people see them. */
function accessAuditDetails(startsAt: Date | string | null, endsAt: Date | string | null): Record<string, string> {
  const timeZone = businessTimeZone();
  const details: Record<string, string> = {};
  if (startsAt) {
    details.accessStartsAt = new Date(startsAt).toISOString();
    details.accessFrom = formatMoment(startParts(startsAt, timeZone));
  }
  if (endsAt) {
    details.accessEndsAt = new Date(endsAt).toISOString();
    details.accessUntil = formatMoment(untilParts(endsAt, timeZone));
  }
  return details;
}

async function writeAccess(
  auth: AuthContext,
  actorRole: Role,
  organisationId: string,
  userId: string,
  next: (current: { startsAt: string | null; endsAt: string | null }, now: Date) => { startsAt: Date | string | null; endsAt: Date | string | null },
  eventType: string,
): Promise<Member> {
  return withCoreTransaction(async (client) => {
    // Serialised with every other membership change (last-owner rule).
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [`members:${organisationId}`]);
    const role = await lockMember(client, organisationId, userId);
    // Only owners change an owner's access, as with their role.
    assertCanManage(actorRole, role, null);
    const found = await client.query<{ access_starts_at: string | null; access_ends_at: string | null; now: string }>(
      "select access_starts_at, access_ends_at, now() as now from organisation_members where organisation_id = $1 and user_id = $2",
      [organisationId, userId],
    );
    const before = found.rows[0];
    const window = next({ startsAt: before.access_starts_at, endsAt: before.access_ends_at }, new Date(before.now));
    const startsAt = window.startsAt ? new Date(window.startsAt).toISOString() : null;
    const endsAt = window.endsAt ? new Date(window.endsAt).toISOString() : null;
    if (startsAt && endsAt && endsAt <= startsAt) throw new ValidationError("Access must end after it starts.");
    await client.query(
      "update organisation_members set access_starts_at = $3, access_ends_at = $4, updated_at = now() where organisation_id = $1 and user_id = $2",
      [organisationId, userId, startsAt, endsAt],
    );
    await assertAnOwnerRemains(client, organisationId);
    await writeAdminAuditEvent(client, { userId: auth.user.id, email: auth.user.email }, {
      eventType,
      entityType: "organisation",
      entityId: organisationId,
      details: {
        userId,
        before: accessAuditDetails(before.access_starts_at, before.access_ends_at),
        after: accessAuditDetails(startsAt, endsAt),
      },
    });
    return readMember(client, organisationId, userId);
  });
}

/**
 * Sets when a member's access starts and ends; empty means
 * no limit. An end in the past ends their access at once. Owners and
 * admins; only owners for an owner. One owner always keeps access with no
 * end.
 */
export async function setMemberAccess(auth: AuthContext, actorRole: Role, organisationId: string, userId: string, input: AccessInput): Promise<Member> {
  const window = parseAccessWindow(input, businessTimeZone());
  return writeAccess(auth, actorRole, organisationId, userId, () => window, "organisation.member_access_set");
}

export type AccessAction = "extend_week" | "extend_month" | "end_now";

/**
 * One-click changes: Extend by a week or a month (from the
 * current end, or from today once it has ended), or End now. Nothing else
 * about the member changes, and nothing is deleted.
 */
export async function changeMemberAccess(auth: AuthContext, actorRole: Role, organisationId: string, userId: string, action: unknown): Promise<Member> {
  if (action !== "extend_week" && action !== "extend_month" && action !== "end_now") {
    throw new ValidationError("action must be extend_week, extend_month or end_now.");
  }
  const timeZone = businessTimeZone();
  return writeAccess(
    auth,
    actorRole,
    organisationId,
    userId,
    (current, now) => {
      if (action === "end_now") {
        // Not started yet: it ends before it starts, so the start goes too.
        const startsAt = current.startsAt && new Date(current.startsAt).getTime() >= now.getTime() ? null : current.startsAt;
        return { startsAt, endsAt: now };
      }
      return { startsAt: current.startsAt, endsAt: extendedEnd(current.endsAt, action === "extend_week" ? "week" : "month", now, timeZone) };
    },
    action === "end_now" ? "organisation.member_access_ended" : "organisation.member_access_extended",
  );
}
