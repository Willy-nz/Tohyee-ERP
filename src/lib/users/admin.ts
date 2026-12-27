import { randomBytes } from "node:crypto";
import { revokeUserAiKeys } from "@/lib/auth/user-keys";
import { type AdminActor, writeAdminAuditEvent } from "@/lib/audit";
import { endPasskeys } from "@/lib/auth/passkey-end";
import { normaliseEmail, parseDisplayName } from "@/lib/auth/service";
import { hashPassword, validateNewPassword } from "@/lib/auth/password";
import { createSetupLink, emailSetupLink, type SetupLink } from "@/lib/auth/setup-links";
import { twoStepRequired } from "@/lib/auth/sessions";
import { resetTwoStep } from "@/lib/auth/two-step";
import { sendSecurityAlert } from "@/lib/email/mailer";
import { coreQuery, withCoreTransaction } from "@/lib/db/transactions";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { optionalBoolean, optionalString } from "@/lib/validation";

export type UserSummary = {
  id: string;
  email: string;
  displayName: string;
  isServerAdmin: boolean;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  organisationCount: number;
  twoStepEnabled: boolean;
  /** When an unused setup link for this login runs out (null: none waiting). */
  setupLinkExpiresAt: string | null;
  /** The Google account linked for signing in, if any. */
  googleEmail: string | null;
  /** Set up with Google only: no password. */
  googleOnly: boolean;
  /** How many passkeys the login has. */
  passkeyCount: number;
};

type UserRow = {
  id: string;
  email: string;
  display_name: string;
  is_server_admin: boolean;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
  organisation_count: string;
  two_step_enabled: boolean;
  setup_link_expires_at: string | null;
  google_email: string | null;
  google_only: boolean;
  passkey_count: string;
};

function toSummary(row: UserRow): UserSummary {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    isServerAdmin: row.is_server_admin,
    isActive: row.is_active,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
    organisationCount: Number(row.organisation_count),
    twoStepEnabled: row.two_step_enabled,
    setupLinkExpiresAt: row.setup_link_expires_at ? new Date(row.setup_link_expires_at).toISOString() : null,
    googleEmail: row.google_email,
    googleOnly: row.google_only,
    passkeyCount: Number(row.passkey_count),
  };
}

const USER_SELECT = `
  select u.id, u.email, u.display_name, u.is_server_admin, u.is_active,
         u.last_login_at, u.created_at, u.totp_enabled_at is not null as two_step_enabled, u.google_only,
         (select g.email from user_google_identities g where g.user_id = u.id) as google_email,
         (select count(*) from user_passkeys p where p.user_id = u.id)::text as passkey_count,
         (select count(*) from organisation_members m where m.user_id = u.id)::text as organisation_count,
         (select max(l.expires_at) from user_setup_links l where l.user_id = u.id and l.used_at is null and l.expires_at > now()) as setup_link_expires_at
    from users u`;

export async function listUsers(): Promise<UserSummary[]> {
  // People only: an AI agent account is looked after by its person on the AI page, and stops when their login is turned off (AGT11).
  const result = await coreQuery<UserRow>(`${USER_SELECT} where u.agent_of_user_id is null order by u.display_name, u.email`);
  return result.rows.map(toSummary);
}

function assertUuid(id: string): string {
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    throw new NotFoundError("User not found.");
  }
  return id;
}

/**
 * Adds a login. With two-step sign-in on (the server has its secret key), no
 * password is chosen here: the person gets a setup link (emailed when the
 * server can send email; the admin can always copy it) and chooses their own
 * password through it. Without the secret key, the admin sets a
 * temporary password as before.
 */
export async function createUser(
  actor: AdminActor,
  input: { email: unknown; displayName: unknown; password?: unknown; isServerAdmin?: unknown },
): Promise<{ user: UserSummary; setupLink: SetupLink | null }> {
  const email = normaliseEmail(input.email);
  const displayName = parseDisplayName(input.displayName);
  const withLink = twoStepRequired();
  if (withLink && input.password != null && input.password !== "") {
    throw new ValidationError("People choose their own password through their setup link, so don't set one here.");
  }
  // Without a password chosen, the login has one nobody knows until the link is used.
  const passwordHash = await hashPassword(withLink ? randomBytes(32).toString("base64url") : validateNewPassword(input.password));
  const isServerAdmin = optionalBoolean(input.isServerAdmin, "isServerAdmin") ?? false;

  const created = await withCoreTransaction(async (client) => {
    const inserted = await client.query<{ id: string }>(
      `insert into users (email, display_name, password_hash, is_server_admin)
       values ($1, $2, $3, $4)
       on conflict (email) do nothing
       returning id`,
      [email, displayName, passwordHash, isServerAdmin],
    );
    const id = inserted.rows[0]?.id;
    if (!id) {
      throw new ConflictError("A user with that email already exists.");
    }
    await writeAdminAuditEvent(client, { userId: actor.id, email: actor.email }, {
      eventType: "user.created",
      entityType: "user",
      entityId: id,
      details: { email, isServerAdmin },
    });
    const link = withLink ? await createSetupLink(client, id, actor, { byServerAdmin: true }) : null;
    const row = await client.query<UserRow>(`${USER_SELECT} where u.id = $1`, [id]);
    return { user: toSummary(row.rows[0]), link };
  });
  if (!created.link) return { user: created.user, setupLink: null };
  const emailed = await emailSetupLink(created.user, created.link, actor.email);
  return {
    user: created.user,
    setupLink: { url: created.link.url, expiresAt: created.link.expiresAt, emailed, localOnly: created.link.localOnly },
  };
}

/**
 * Server-admin edits: rename, activate/deactivate, grant/revoke server admin,
 * or set a new password (which signs that person out everywhere).
 */
export async function updateUser(
  actor: AdminActor,
  userIdInput: string,
  input: {
    displayName?: unknown;
    isActive?: unknown;
    isServerAdmin?: unknown;
    newPassword?: unknown;
  },
): Promise<UserSummary> {
  const userId = assertUuid(userIdInput);
  const displayName =
    input.displayName === undefined ? null : optionalString(input.displayName, "name", { maxLength: 100 });
  const isActive = optionalBoolean(input.isActive, "isActive");
  const isServerAdmin = optionalBoolean(input.isServerAdmin, "isServerAdmin");
  const newPasswordHash =
    input.newPassword == null || input.newPassword === ""
      ? null
      : await hashPassword(validateNewPassword(input.newPassword, "newPassword"));

  if (userId === actor.id && (isActive === false || isServerAdmin === false)) {
    throw new ValidationError("You can't deactivate yourself or remove your own server admin access.");
  }

  return withCoreTransaction(async (client) => {
    const existing = await client.query<{ id: string; is_server_admin: boolean; google_only: boolean; email: string }>(
      "select id, is_server_admin, google_only, email from users where id = $1 and agent_of_user_id is null for update",
      [userId],
    );
    if (!existing.rows[0]) {
      throw new NotFoundError("User not found.");
    }
    // Server admins always keep a password, so Google being down can't lock anyone out of the server.
    if (isServerAdmin === true && existing.rows[0].google_only && !newPasswordHash) {
      throw new ValidationError(
        `${existing.rows[0].email} signs in with Google only. Server admins always keep a password: send them a setup link to choose one first.`,
      );
    }

    await client.query(
      `update users
          set display_name = coalesce($2, display_name),
              is_active = coalesce($3, is_active),
              is_server_admin = coalesce($4, is_server_admin),
              password_hash = coalesce($5, password_hash),
              google_only = case when $5::text is null then google_only else false end,
              password_reset_by_email_at = case when $5::text is null then password_reset_by_email_at else null end,
              password_changed_at = case when $5::text is null then password_changed_at else now() end,
              failed_login_count = case when $5::text is null then failed_login_count else 0 end,
              locked_until = case when $5::text is null then locked_until else null end,
              updated_at = now()
        where id = $1`,
      [userId, displayName, isActive, isServerAdmin, newPasswordHash],
    );

    const admins = await client.query<{ count: string }>(
      "select count(*)::text as count from users where is_server_admin and is_active",
    );
    if (admins.rows[0]?.count === "0") {
      throw new ValidationError("There must always be at least one active server admin.");
    }

    if (isActive === false || newPasswordHash) {
      await client.query("delete from sessions where user_id = $1", [userId]);
    }
    // A reset password stops their AI keys too. A reset password or a login
    // turned off ends their passkeys and disconnects their apps.
    const endsAccess = Boolean(newPasswordHash) || isActive === false;
    const aiKeysRevoked = endsAccess ? await revokeUserAiKeys(client, userId) : 0;
    const passkeysEnded = endsAccess ? await endPasskeys(client, userId) : 0;

    await writeAdminAuditEvent(client, { userId: actor.id, email: actor.email }, {
      eventType: "user.updated",
      entityType: "user",
      entityId: userId,
      details: {
        displayName,
        isActive,
        isServerAdmin,
        passwordReset: Boolean(newPasswordHash),
        aiKeysRevoked,
        passkeysEnded,
      },
    });

    const row = await client.query<UserRow>(`${USER_SELECT} where u.id = $1`, [userId]);
    return toSummary(row.rows[0]);
  });
}

/**
 * Resets someone's two-step sign-in (a server admin, for a lost phone). They
 * are signed out everywhere and get a setup link to set it up again.
 */
export async function resetUserTwoStep(actor: AdminActor, userIdInput: string): Promise<{ user: UserSummary; setupLink: SetupLink | null }> {
  const userId = assertUuid(userIdInput);
  const { summary, link } = await withCoreTransaction(async (client) => {
    const found = await client.query<UserRow>(`${USER_SELECT} where u.id = $1 and u.agent_of_user_id is null for update of u`, [userId]);
    if (!found.rows[0]) throw new NotFoundError("User not found.");
    await resetTwoStep(client, userId, { userId: actor.id, email: actor.email }, "admin");
    const setup = twoStepRequired() && found.rows[0].is_active ? await createSetupLink(client, userId, actor, { byServerAdmin: true }) : null;
    const after = await client.query<UserRow>(`${USER_SELECT} where u.id = $1`, [userId]);
    return { summary: toSummary(after.rows[0]), link: setup };
  });
  await sendSecurityAlert(summary.email, "two-step sign-in was reset", [
    `A server admin (${actor.email}) reset two-step sign-in for your Tohyee account and signed out its sessions.`,
    link ? "You'll set up your authenticator app again with a setup link from your server admin." : "You'll set up your authenticator app again the next time you sign in.",
  ]);
  if (!link) return { user: summary, setupLink: null };
  const emailed = await emailSetupLink(summary, link, actor.email);
  return { user: summary, setupLink: { url: link.url, expiresAt: link.expiresAt, emailed, localOnly: link.localOnly } };
}
