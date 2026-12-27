import { createHash, randomBytes } from "node:crypto";
import { revokeUserAiKeys } from "@/lib/auth/user-keys";
import { writeAdminAuditEvent } from "@/lib/audit";
import { configuredOrigin } from "@/lib/auth/origin";
import { endPasskeys } from "@/lib/auth/passkey-end";
import { hashPassword, validateNewPassword } from "@/lib/auth/password";
import { normaliseEmail } from "@/lib/auth/service";
import { type SessionUser, twoStepRequired } from "@/lib/auth/sessions";
import { createSetupLink, emailSetupLinkAgain, markSetupLinkEmailed } from "@/lib/auth/setup-links";
import { coreQuery, type DbClient, withCoreTransaction } from "@/lib/db/transactions";
import { emailConfigured, sendEmail, sendSecurityAlert } from "@/lib/email/mailer";
import { ConflictError, TooManyRequestsError, UnauthorizedError } from "@/lib/errors";
import { confirmEmail, joinWaitingOrganisations } from "@/lib/organisations/waiting-members";

/*
 * Forgotten passwords and confirming an email address: two separate
 * things, and neither touches the authenticator app.
 *
 * - Forgotten password: a link to the login's own address sets a new
 *   password. Signing in still needs the authenticator or a backup code, and
 *   until that has been used once, two-step sign-in can't be reset by email
 *   too (otherwise the mailbox alone would open the login).
 * - Confirm your email address: a link that only works while signed in to
 *   the login it was made for, so it shows that one person has both. It
 *   changes nothing about how they sign in.
 *
 * Losing the authenticator app is the third (two-step.ts), and needs the password.
 */
export const PASSWORD_RESET_MINUTES = 30;
export const CONFIRM_EMAIL_DAYS = 7;
const EMAIL_EVERY_MINUTES = 5;
const EMAILS_PER_DAY = 5;

type Purpose = "password_reset" | "confirm_email";

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Emailed links need email sending and the server's public address (never the request's own Host header). */
export async function emailedLinksAvailable(): Promise<boolean> {
  return (await emailConfigured()) && (await configuredOrigin()) !== null;
}

/** A new link, retiring earlier ones for the same purpose. The caller holds the user's row. */
async function createLink(client: DbClient, userId: string, purpose: Purpose, minutes: number): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await client.query("update user_email_links set used_at = now() where user_id = $1 and purpose = $2 and used_at is null", [userId, purpose]);
  await client.query(
    "insert into user_email_links (token_hash, user_id, purpose, expires_at) values ($1, $2, $3, now() + ($4::int * interval '1 minute'))",
    [hashToken(token), userId, purpose, minutes],
  );
  return token;
}

/** Whether another email of this kind may go out now: one every few minutes, and a few a day. */
async function mayEmail(client: DbClient, userId: string, purpose: Purpose): Promise<boolean> {
  const sent = await client.query<{ recent: number; today: number }>(
    `select count(*) filter (where created_at > now() - ($3::int * interval '1 minute'))::int as recent, count(*)::int as today
       from user_email_links where user_id = $1 and purpose = $2 and created_at > now() - interval '1 day'`,
    [userId, purpose, EMAIL_EVERY_MINUTES],
  );
  return sent.rows[0].recent === 0 && sent.rows[0].today < EMAILS_PER_DAY;
}

/**
 * Forgotten password: emails the login's own address, if there is one. Says
 * nothing about whether there was; the route answers the same way, without
 * waiting, whatever happens here.
 */
export async function requestPasswordReset(emailInput: unknown): Promise<void> {
  const email = normaliseEmail(emailInput);
  const origin = await configuredOrigin();
  if (!origin || !(await emailConfigured())) return;
  type Found = { id: string; display_name: string; is_server_admin: boolean; google_only: boolean; two_step: boolean };
  const made = await withCoreTransaction(async (client) => {
    const found = await client.query<Found>(
      `select id, display_name, is_server_admin, google_only, totp_enabled_at is not null as two_step
         from users where email = $1 and is_active and agent_of_user_id is null for update`,
      [email],
    );
    const user = found.rows[0];
    if (!user || !(await mayEmail(client, user.id, "password_reset"))) return null;
    const token = await createLink(client, user.id, "password_reset", PASSWORD_RESET_MINUTES);
    if (user.google_only) return { user, kind: "google" as const };
    if (twoStepRequired() && !user.two_step) {
      // Never finished setting up: a password alone wouldn't let them in, so they get their setup link again.
      if (user.is_server_admin) return { user, kind: "unfinished_admin" as const };
      return { user, kind: "setup" as const, link: await createSetupLink(client, user.id, { id: user.id, email }) };
    }
    return { user, kind: "reset" as const, token };
  });
  if (!made) return;
  if (made.kind === "setup") {
    if (await emailSetupLinkAgain({ email, displayName: made.user.display_name }, made.link)) await markSetupLinkEmailed(made.link.token);
    return;
  }
  const asked = "Someone asked for a new password for your Tohyee login.";
  const ignore = "If you didn't ask for this, ignore this email: nothing has changed.";
  const lines =
    made.kind === "google"
      ? [asked, "", "You sign in with Google, so there's no Tohyee password to replace. On the sign-in page, choose Sign in with Google.", "", ignore]
      : made.kind === "unfinished_admin"
        ? [asked, "", "Your login hasn't been set up yet, and server admins can't do that by email. Ask another server admin for a setup link, or use the admin command on the server computer.", "", ignore]
        : [
            asked,
            "",
            `To choose a new one, open this link within ${PASSWORD_RESET_MINUTES} minutes:`,
            `${origin.replace(/\/+$/, "")}/login/reset-password?token=${encodeURIComponent(made.token)}`,
            "",
            ...(made.user.two_step ? ["Your authenticator app and backup codes stay as they are, and you'll need one of them to sign in.", ""] : []),
            ignore,
          ];
  await sendEmail({ to: email, subject: "Tohyee: choose a new password", text: [`Hi ${made.user.display_name},`, "", ...lines].join("\n") });
}

/** Uses a forgotten-password link. It doesn't sign anyone in: they then sign in as usual, second step and all. */
export async function completePasswordReset(input: { token: unknown; password: unknown }): Promise<{ email: string; twoStep: boolean }> {
  const token = typeof input.token === "string" ? input.token : "";
  if (!token) throw new UnauthorizedError("This link is missing its code. Open the link from the email again.");
  const passwordHash = await hashPassword(validateNewPassword(input.password));
  const done = await withCoreTransaction(async (client) => {
    const claimed = await client.query<{ user_id: string }>(
      `update user_email_links l set used_at = now() from users u
        where l.token_hash = $1 and l.purpose = 'password_reset' and l.used_at is null and l.expires_at > now()
          and u.id = l.user_id and u.is_active and not u.google_only
        returning l.user_id`,
      [hashToken(token)],
    );
    const userId = claimed.rows[0]?.user_id;
    if (!userId) throw new UnauthorizedError("This link has expired or was already used. Ask for a new one from Forgotten your password? on the sign-in page.");
    const updated = await client.query<{ email: string; two_step: boolean }>(
      `update users set password_hash = $2, password_changed_at = now(), failed_login_count = 0, locked_until = null,
              password_reset_by_email_at = case when totp_enabled_at is null then null else now() end, updated_at = now()
        where id = $1 returning email, totp_enabled_at is not null as two_step`,
      [userId, passwordHash],
    );
    // An emailed two-step reset asked for before this can't be finished with the new password.
    await client.query("update two_step_reset_tokens set used_at = coalesce(used_at, now()) where user_id = $1", [userId]);
    // As for any reset password: signed out everywhere, apps disconnected, passkeys gone.
    await client.query("delete from sessions where user_id = $1", [userId]);
    const aiKeysRevoked = await revokeUserAiKeys(client, userId);
    const passkeysEnded = await endPasskeys(client, userId);
    const { email, two_step: twoStep } = updated.rows[0];
    await writeAdminAuditEvent(client, { userId, email }, {
      eventType: "user.password_reset_by_email",
      entityType: "user",
      entityId: userId,
      details: { aiKeysRevoked, passkeysEnded },
    });
    return { email, twoStep };
  });
  await sendSecurityAlert(done.email, "your password was changed", [
    "Your Tohyee password was changed with a link emailed to you. You're signed out everywhere, and passkeys and connected apps need adding again.",
  ]);
  return done;
}

export type EmailConfirmationStatus = { email: string; confirmed: boolean; canEmail: boolean };

export async function emailConfirmationStatus(user: SessionUser): Promise<EmailConfirmationStatus> {
  const found = await coreQuery<{ confirmed: boolean }>("select email_confirmed_at is not null as confirmed from users where id = $1", [user.id]);
  return { email: user.email, confirmed: found.rows[0]?.confirmed ?? false, canEmail: await emailedLinksAvailable() };
}

const confirmUrl = (origin: string, token: string) => `${origin.replace(/\/+$/, "")}/login/confirm-email/${token}`;

/** The link an invitation carries for someone who already uses their login: null without a public address. */
export async function createConfirmEmailUrl(client: DbClient, userId: string): Promise<string | null> {
  const origin = await configuredOrigin();
  return origin ? confirmUrl(origin, await createLink(client, userId, "confirm_email", CONFIRM_EMAIL_DAYS * 24 * 60)) : null;
}

/** "Email me a link" on Your account. */
export async function sendConfirmEmail(user: SessionUser): Promise<void> {
  const origin = await configuredOrigin();
  if (!origin || !(await emailConfigured())) {
    throw new ConflictError("This server can't email links yet. A server admin needs to set up email and the public address in Server settings.");
  }
  const token = await withCoreTransaction(async (client) => {
    const found = await client.query<{ confirmed: boolean }>("select email_confirmed_at is not null as confirmed from users where id = $1 for update", [user.id]);
    if (found.rows[0]?.confirmed) throw new ConflictError("Your email address is already confirmed.");
    if (!(await mayEmail(client, user.id, "confirm_email"))) {
      throw new TooManyRequestsError(`A link was emailed in the last ${EMAIL_EVERY_MINUTES} minutes, or several today. Check your email (and spam), then try again later.`);
    }
    return createLink(client, user.id, "confirm_email", CONFIRM_EMAIL_DAYS * 24 * 60);
  });
  await sendEmail({
    to: user.email,
    subject: "Tohyee: confirm your email address",
    text: [
      `Hi ${user.displayName},`,
      "",
      `To confirm this is your email address, open this link within ${CONFIRM_EMAIL_DAYS} days, signed in to Tohyee as ${user.email}:`,
      confirmUrl(origin, token),
      "",
      "Your password and authenticator app stay as they are. If you didn't ask for this, ignore this email.",
    ].join("\n"),
  });
}

/** Uses a confirmation link: only while signed in to the login it was made for. Joins any organisation that was waiting. */
export async function completeConfirmEmail(user: SessionUser, tokenInput: unknown): Promise<{ joined: number }> {
  const token = typeof tokenInput === "string" ? tokenInput : "";
  await withCoreTransaction(async (client) => {
    const claimed = await client.query(
      `update user_email_links set used_at = now()
        where token_hash = $1 and purpose = 'confirm_email' and user_id = $2 and used_at is null and expires_at > now()`,
      [hashToken(token), user.id],
    );
    if (claimed.rowCount !== 1) {
      throw new ConflictError(`This link has expired, was already used, or is for a different login (you're signed in as ${user.email}). You can email yourself a new one from Your account.`);
    }
    if (await confirmEmail(client, user.id)) {
      await writeAdminAuditEvent(client, { userId: user.id, email: user.email }, { eventType: "user.email_confirmed", entityType: "user", entityId: user.id });
    }
  });
  return { joined: (await joinWaitingOrganisations(user.id)).length };
}
