import { randomBytes } from "node:crypto";
import { writeAuditEvent } from "@/lib/audit";
import { requireCrm } from "@/lib/crm/switch";
import type { OrgTx } from "@/lib/db/org-transaction";
import { type Actor, withOrganisationTransaction } from "@/lib/db/org-transaction";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { isCurrentMember } from "@/lib/organisations/current-member";
import { listMembers } from "@/lib/organisations/members";
import type { OrganisationRecord } from "@/lib/organisations/registry";
import { decryptSecret, encryptSecret, secretsAvailable } from "@/lib/secrets";
import { UnavailableError } from "@/lib/errors";
import {
  authorisationUrl,
  exchangeCode,
  GMAIL_SEND_SCOPE,
  GOOGLE_SCOPES,
  MICROSOFT_SCOPES,
  MAIL_PROVIDERS,
  type MailProvider,
  mailboxAddress,
  type ProviderApp,
  refreshAccess,
} from "@/lib/crm/mail/providers";
import { requireOneOf } from "@/lib/validation";

/**
 * CRM email and calendar sync (examples MAIL1-MAIL9), after Twenty's
 * connected accounts: each member connects their own Gmail or Microsoft 365
 * mailbox, and only emails and meetings with a person or company the CRM
 * knows, or a lead that isn't converted, are kept (subject, a short preview and who/when; never full bodies
 * or attachments). Network calls happen outside database transactions.
 */
export const CALLBACK_PATH = "/api/crm/mail/callback";
const STATE_MINUTES = 15;
export const SYNC_ACTOR: Actor = { userId: null, email: "mail-sync@tohyee" };

export type MailSettings = {
  google: { clientId: string | null; secretSaved: boolean };
  microsoft: { clientId: string | null; secretSaved: boolean; tenant: string };
  secretsAvailable: boolean;
  redirectPath: string;
};

export type ConnectedAccount = {
  id: string;
  userId: string;
  ownerName: string | null;
  provider: MailProvider;
  email: string;
  visibility: "subject" | "metadata";
  status: "active" | "paused" | "disconnected";
  lastSyncAt: string | null;
  lastError: string | null;
  failures: number;
  messages: number;
  meetings: number;
  isMine: boolean;
  /** Its owner allowed sending sales emails from it. */
  canSend: boolean;
};

type SettingsRow = {
  google_client_id: string | null;
  google_client_secret_ciphertext: string | null;
  microsoft_client_id: string | null;
  microsoft_client_secret_ciphertext: string | null;
  microsoft_tenant: string;
};

async function settingsRow(tx: OrgTx): Promise<SettingsRow> {
  const result = await tx.query<SettingsRow>(
    `select google_client_id, google_client_secret_ciphertext, microsoft_client_id, microsoft_client_secret_ciphertext, microsoft_tenant
       from crm_mail_settings where id = true`,
  );
  return result.rows[0];
}

export async function getMailSettings(tx: OrgTx): Promise<MailSettings> {
  const row = await settingsRow(tx);
  return {
    google: { clientId: row.google_client_id, secretSaved: Boolean(row.google_client_secret_ciphertext) },
    microsoft: { clientId: row.microsoft_client_id, secretSaved: Boolean(row.microsoft_client_secret_ciphertext), tenant: row.microsoft_tenant },
    secretsAvailable: secretsAvailable(),
    redirectPath: CALLBACK_PATH,
  };
}

function optionalText(input: unknown, what: string, max: number): string | null | undefined {
  if (input === undefined) return undefined;
  if (input === null || (typeof input === "string" && !input.trim())) return null;
  if (typeof input !== "string" || input.trim().length > max) throw new ValidationError(`${what} must be text of at most ${max} characters.`);
  return input.trim();
}

/**
 * Saves the organisation's Google and Microsoft app (MAIL1). A secret sent
 * blank keeps the saved one; the secret is stored encrypted and never
 * returned.
 */
export async function saveMailSettings(
  tx: OrgTx,
  input: { googleClientId?: unknown; googleClientSecret?: unknown; microsoftClientId?: unknown; microsoftClientSecret?: unknown; microsoftTenant?: unknown },
): Promise<MailSettings> {
  if (!secretsAvailable()) {
    throw new UnavailableError("The server has no TOHYEE_SECRET_KEY, so it can't store the app's secret. A server admin needs to set it first.");
  }
  const current = await settingsRow(tx);
  const googleClientId = optionalText(input.googleClientId, "The Google client ID", 300);
  const googleSecret = optionalText(input.googleClientSecret, "The Google client secret", 500);
  const microsoftClientId = optionalText(input.microsoftClientId, "The Microsoft client ID", 300);
  const microsoftSecret = optionalText(input.microsoftClientSecret, "The Microsoft client secret", 500);
  const tenant = optionalText(input.microsoftTenant, "The Microsoft tenant", 100);
  if (tenant && !/^[A-Za-z0-9.-]+$/.test(tenant)) throw new ValidationError("The Microsoft tenant is a domain or ID, like common or glenmore.onmicrosoft.com.");
  await tx.query(
    `update crm_mail_settings
        set google_client_id = $1, google_client_secret_ciphertext = $2, microsoft_client_id = $3,
            microsoft_client_secret_ciphertext = $4, microsoft_tenant = $5, updated_at = now()
      where id = true`,
    [
      googleClientId === undefined ? current.google_client_id : googleClientId,
      googleSecret ? encryptSecret(googleSecret) : googleClientId === null ? null : current.google_client_secret_ciphertext,
      microsoftClientId === undefined ? current.microsoft_client_id : microsoftClientId,
      microsoftSecret ? encryptSecret(microsoftSecret) : microsoftClientId === null ? null : current.microsoft_client_secret_ciphertext,
      tenant ?? current.microsoft_tenant,
    ],
  );
  await writeAuditEvent(tx, {
    eventType: "crm.mail_settings_updated",
    entityType: "crm_mail_settings",
    entityId: tx.organisationId,
    details: {
      googleClientId: googleClientId === undefined ? current.google_client_id : googleClientId,
      googleSecretChanged: Boolean(googleSecret),
      microsoftClientId: microsoftClientId === undefined ? current.microsoft_client_id : microsoftClientId,
      microsoftSecretChanged: Boolean(microsoftSecret),
    },
  });
  return getMailSettings(tx);
}

async function providerApp(tx: OrgTx, provider: MailProvider): Promise<ProviderApp> {
  const row = await settingsRow(tx);
  const clientId = provider === "google" ? row.google_client_id : row.microsoft_client_id;
  const secret = provider === "google" ? row.google_client_secret_ciphertext : row.microsoft_client_secret_ciphertext;
  if (!clientId || !secret) {
    throw new ConflictError(`${provider === "google" ? "Google" : "Microsoft"} isn't set up yet. An admin needs to enter the app's client ID and secret first.`);
  }
  return { clientId, clientSecret: decryptSecret(secret), tenant: row.microsoft_tenant };
}

/**
 * The organisation's Microsoft app, for sending documents from a Microsoft
 * 365 or Outlook mailbox (Settings > Email). The same app registration as
 * the CRM's mail sync, but it doesn't need the CRM to be on.
 */
export async function microsoftApp(tx: OrgTx): Promise<ProviderApp> {
  return providerApp(tx, "microsoft");
}

/**
 * The organisation's Google app, for sending documents from a Gmail or
 * Google Workspace mailbox (Settings > Email): the same OAuth client as the
 * CRM's mail sync, without needing the CRM on.
 */
export async function googleApp(tx: OrgTx): Promise<ProviderApp> {
  return providerApp(tx, "google");
}

// ---------------------------------------------------------------------------
// Connecting (MAIL2)

function redirectUri(origin: string): string {
  return `${origin.replace(/\/+$/, "")}${CALLBACK_PATH}`;
}

/** Reading plus sending: what a mailbox signs in with when its owner allows sales emails from it. */
export const MICROSOFT_READ_SEND_SCOPES = [...MICROSOFT_SCOPES, "Mail.Send"];
export const GOOGLE_READ_SEND_SCOPES = [...GOOGLE_SCOPES, GMAIL_SEND_SCOPE];

/** Whether the granted scopes (when the provider says) include sending. */
export function grantsSending(provider: MailProvider, scope: string | null | undefined, asked: boolean): boolean {
  if (!asked) return false;
  if (!scope) return true;
  const granted = scope.split(/\s+/).map((entry) => entry.toLowerCase());
  return provider === "google" ? granted.includes(GMAIL_SEND_SCOPE.toLowerCase()) : granted.some((entry) => entry === "mail.send" || entry.endsWith("/mail.send"));
}

/**
 * The provider's sign-in address, with a one-time state tied to this user
 * and organisation. With `send`, it also asks to send email as the mailbox
 *: Gmail's gmail.send or Microsoft's Mail.Send.
 */
export async function startConnect(tx: OrgTx, providerInput: unknown, origin: string, options: { send?: unknown } = {}): Promise<{ url: string }> {
  await requireCrm(tx);
  const provider = requireOneOf(providerInput, "provider", MAIL_PROVIDERS);
  if (!tx.actor.userId) throw new ForbiddenError("Sign in to connect a mailbox.");
  if (!secretsAvailable()) throw new UnavailableError("The server has no TOHYEE_SECRET_KEY, so it can't store mailbox tokens.");
  const app = await providerApp(tx, provider);
  const state = `${tx.organisationId}.${randomBytes(24).toString("base64url")}`;
  await tx.query("delete from crm_oauth_states where created_at < now() - interval '1 day'");
  const send = options.send === true;
  await tx.query("insert into crm_oauth_states (state, user_id, provider, with_send) values ($1, $2, $3, $4)", [state, tx.actor.userId, provider, send]);
  const scopes = send ? (provider === "google" ? GOOGLE_READ_SEND_SCOPES : MICROSOFT_READ_SEND_SCOPES) : undefined;
  // Google: keep the scopes already granted, so adding sending doesn't drop reading.
  const url = authorisationUrl(provider, app, redirectUri(origin), state, scopes);
  return { url: send && provider === "google" ? `${url}&include_granted_scopes=true` : url };
}

/** The organisation a callback's state belongs to (its id comes first). */
export function organisationFromState(state: unknown): string {
  if (typeof state !== "string" || !/^[a-z0-9][a-z0-9-]{0,62}\.[A-Za-z0-9_-]{20,}$/.test(state)) {
    throw new ValidationError("That sign-in link isn't valid. Start connecting again.");
  }
  return state.slice(0, state.indexOf("."));
}

type StateRow = { user_id: string; provider: MailProvider; with_send: boolean; fresh: boolean; used_at: string | null };

/**
 * Checks the state (unused, under 15 minutes old, the same signed-in user)
 * and marks it used. Runs before the code is exchanged, so a state can only
 * ever be used once.
 */
export async function claimState(tx: OrgTx, state: string): Promise<MailProvider> {
  return (await claimConnectState(tx, state)).provider;
}

/** `claimState`, also saying whether the sign-in asked to send. */
export async function claimConnectState(tx: OrgTx, state: string): Promise<{ provider: MailProvider; withSend: boolean }> {
  const found = await tx.query<StateRow>(
    `select user_id, provider, with_send, created_at > now() - make_interval(mins => $2) as fresh, used_at
       from crm_oauth_states where state = $1 for update`,
    [state, STATE_MINUTES],
  );
  const row = found.rows[0];
  if (!row || row.used_at || !row.fresh || row.user_id !== tx.actor.userId) {
    throw new ValidationError("That sign-in link has expired or was already used. Start connecting again.");
  }
  await tx.query("update crm_oauth_states set used_at = now() where state = $1", [state]);
  return { provider: row.provider, withSend: row.with_send };
}

/** Everything needed to finish outside the database: the app for the provider. */
export async function appForProvider(tx: OrgTx, provider: MailProvider): Promise<ProviderApp> {
  await requireCrm(tx);
  return providerApp(tx, provider);
}

/** Exchanges the code and finds the mailbox address (network, no transaction). */
export async function fetchConnection(provider: MailProvider, app: ProviderApp, code: string, origin: string, withSend = false) {
  const tokens = await exchangeCode(provider, app, code, redirectUri(origin), withSend ? MICROSOFT_READ_SEND_SCOPES : MICROSOFT_SCOPES);
  if (!tokens.refreshToken) throw new ValidationError("The sign-in didn't allow offline access, so Tohyee can't keep syncing. Try connecting again.");
  const email = (await mailboxAddress(provider, tokens.accessToken)).toLowerCase();
  const canSend = grantsSending(provider, tokens.scope, withSend);
  if (withSend && !canSend) throw new ValidationError("The sign-in didn't allow sending email. Try again and tick the box that lets Tohyee send email for you.");
  return { tokens, email, canSend };
}

/** Stores the connected account (tokens encrypted); reconnecting the same mailbox replaces its tokens. */
export async function saveConnection(
  tx: OrgTx,
  provider: MailProvider,
  connection: Awaited<ReturnType<typeof fetchConnection>>,
): Promise<ConnectedAccount> {
  const { tokens, email } = connection;
  const existing = await tx.query<{ id: string; user_id: string; status: ConnectedAccount["status"] }>(
    "select id, user_id, status from crm_connected_accounts where provider = $1 and lower(email) = lower($2) for update",
    [provider, email],
  );
  // A shared mailbox left by someone who's gone can be connected by whoever looks after it now.
  if (existing.rows[0] && existing.rows[0].user_id !== tx.actor.userId && existing.rows[0].status !== "disconnected") {
    throw new ConflictError(`${email} is already connected by someone else in this organisation.`);
  }
  const values = [
    encryptSecret(tokens.refreshToken!),
    encryptSecret(tokens.accessToken),
    new Date(Date.now() + tokens.expiresInSeconds * 1000).toISOString(),
  ];
  let id: string;
  if (existing.rows[0]) {
    id = existing.rows[0].id;
    await tx.query(
      `update crm_connected_accounts
          set refresh_token_ciphertext = $2, access_token_ciphertext = $3, access_token_expires_at = $4, status = 'active',
              failures = 0, last_error = null, can_send = $5, user_id = $6,
              messages_synced_until = case when status = 'disconnected' then null else messages_synced_until end, updated_at = now()
        where id = $1`,
      [id, ...values, connection.canSend ?? false, tx.actor.userId],
    );
  } else {
    const inserted = await tx.query<{ id: string }>(
      `insert into crm_connected_accounts (user_id, provider, email, refresh_token_ciphertext, access_token_ciphertext, access_token_expires_at, can_send)
       values ($1, $2, $3, $4, $5, $6, $7) returning id`,
      [tx.actor.userId, provider, email, ...values, connection.canSend ?? false],
    );
    id = inserted.rows[0].id;
  }
  await writeAuditEvent(tx, { eventType: "crm.mail_connected", entityType: "crm_connected_account", entityId: id, details: { provider, email, canSend: connection.canSend ?? false } });
  const account = (await listAccounts(tx)).find((entry) => entry.id === id);
  if (!account) throw new NotFoundError("Connected account not found.");
  return account;
}

// ---------------------------------------------------------------------------
// Accounts

export async function listAccounts(tx: OrgTx): Promise<ConnectedAccount[]> {
  const result = await tx.query<{
    id: string;
    user_id: string;
    provider: MailProvider;
    email: string;
    visibility: "subject" | "metadata";
    status: "active" | "paused" | "disconnected";
    last_sync_at: string | null;
    last_error: string | null;
    failures: number;
    messages: string;
    meetings: string;
    can_send: boolean;
  }>(
    `select a.id, a.user_id, a.provider, a.email, a.visibility, a.status, a.last_sync_at, a.last_error, a.failures, a.can_send,
            (select count(*) from crm_messages m where m.account_id = a.id)::text as messages,
            (select count(*) from crm_calendar_events e where e.account_id = a.id)::text as meetings
       from crm_connected_accounts a
      where a.status <> 'disconnected' or exists (select 1 from crm_messages m where m.account_id = a.id)
         or exists (select 1 from crm_calendar_events e where e.account_id = a.id)
      order by lower(a.email), a.id`,
  );
  const members = result.rows.length > 0 ? await listMembers(tx.organisationId) : [];
  return result.rows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    ownerName: members.find((member) => member.userId === row.user_id)?.displayName ?? null,
    provider: row.provider,
    email: row.email,
    visibility: row.visibility,
    status: row.status,
    lastSyncAt: row.last_sync_at ? new Date(row.last_sync_at).toISOString() : null,
    lastError: row.last_error,
    failures: row.failures,
    messages: Number(row.messages),
    meetings: Number(row.meetings),
    isMine: row.user_id === tx.actor.userId,
    canSend: row.can_send,
  }));
}

async function ownAccount(tx: OrgTx, idInput: unknown, allowAdmin: boolean): Promise<{ id: string; user_id: string; email: string }> {
  const id = typeof idInput === "string" && /^[1-9]\d{0,17}$/.test(idInput) ? idInput : null;
  if (!id) throw new ValidationError("accountId is required.");
  const found = await tx.query<{ id: string; user_id: string; email: string }>("select id, user_id, email from crm_connected_accounts where id = $1", [id]);
  const account = found.rows[0];
  if (!account) throw new NotFoundError("Connected account not found.");
  if (account.user_id !== tx.actor.userId && !allowAdmin) throw new ForbiddenError("Only the person who connected this mailbox can change it.");
  return account;
}

/** What the rest of the team sees from this mailbox (MAIL7). */
export async function setVisibility(tx: OrgTx, idInput: unknown, visibilityInput: unknown): Promise<ConnectedAccount[]> {
  const account = await ownAccount(tx, idInput, false);
  const visibility = requireOneOf(visibilityInput, "visibility", ["subject", "metadata"] as const);
  await tx.query("update crm_connected_accounts set visibility = $2, updated_at = now() where id = $1", [account.id, visibility]);
  await writeAuditEvent(tx, { eventType: "crm.mail_visibility", entityType: "crm_connected_account", entityId: account.id, details: { visibility } });
  return listAccounts(tx);
}

/** Removes the account's tokens and everything it synced (MAIL9); the mailbox itself is untouched. */
export async function disconnect(tx: OrgTx, idInput: unknown, isAdmin: boolean): Promise<ConnectedAccount[]> {
  const account = await ownAccount(tx, idInput, isAdmin);
  const sent = await tx.query("select 1 from crm_sent_emails where account_id = $1 limit 1", [account.id]);
  if (sent.rows.length === 0) await tx.query("delete from crm_connected_accounts where id = $1", [account.id]);
  else {
    // Sales emails sent from it keep their record of which mailbox that was.
    await tx.query("delete from crm_messages where account_id = $1", [account.id]);
    await tx.query("delete from crm_calendar_events where account_id = $1", [account.id]);
    await tx.query(
      `update crm_connected_accounts
          set status = 'disconnected', refresh_token_ciphertext = null, access_token_ciphertext = null, access_token_expires_at = null,
              can_send = false, last_error = null, updated_at = now()
        where id = $1`,
      [account.id],
    );
  }
  await writeAuditEvent(tx, { eventType: "crm.mail_disconnected", entityType: "crm_connected_account", entityId: account.id, details: { email: account.email } });
  return listAccounts(tx);
}

/**
 * MAIL11: someone has left, so the mailboxes they connected stop being read:
 * their tokens are deleted. Emails and meetings already on the timeline are
 * the organisation's record and stay. Bank feeds, the bills inbox, lead
 * mailboxes and report emails that read from one say so on their next check.
 */
export async function disconnectMemberMail(organisation: OrganisationRecord, userId: string): Promise<number> {
  return withOrganisationTransaction(organisation, SYNC_ACTOR, async (tx) => {
    await tx.query("delete from crm_oauth_states where user_id = $1", [userId]);
    const accounts = await tx.query<{ id: string; email: string }>(
      `update crm_connected_accounts
          set status = 'disconnected', refresh_token_ciphertext = null, access_token_ciphertext = null, access_token_expires_at = null,
              can_send = false, last_error = $2, updated_at = now()
        where user_id = $1 and status <> 'disconnected' returning id, email`,
      [userId, "The person who connected this mailbox has left the organisation."],
    );
    for (const account of accounts.rows) {
      await writeAuditEvent(tx, {
        eventType: "crm.mail_disconnected",
        entityType: "crm_connected_account",
        entityId: account.id,
        details: { email: account.email, reason: "Its owner left the organisation" },
      });
    }
    return accounts.rows.length;
  });
}

// ---------------------------------------------------------------------------
// Using a mailbox elsewhere

type AccountRow = {
  id: string;
  provider: MailProvider;
  email: string;
  refresh_token_ciphertext: string;
  access_token_ciphertext: string | null;
  access_token_expires_at: string | null;
  status: ConnectedAccount["status"];
};

/** Why a mailbox isn't read while its owner's access has ended or their login is off. */
export const OWNER_AWAY = "The person who connected this mailbox can't use this organisation now, so it isn't being read.";

/** Reuses a member's CRM connection without exposing tokens to HTTP callers. */
export async function reportMailboxToken(
  organisation: OrganisationRecord,
  actor: Actor,
  accountId: string,
): Promise<{ provider: MailProvider; token: string }> {
  if (!actor.userId || !(await isCurrentMember(organisation.id, actor.userId))) {
    throw new ConflictError(`${OWNER_AWAY} Connect another mailbox on CRM › Email and calendar and set this up again.`);
  }
  const prepared = await withOrganisationTransaction(organisation, actor, async (tx) => {
    await requireCrm(tx);
    const found = await tx.query<AccountRow & { user_id: string }>(
      `select id, user_id, provider, email, refresh_token_ciphertext, access_token_ciphertext,
              access_token_expires_at, status from crm_connected_accounts where id = $1`,
      [accountId],
    );
    const account = found.rows[0];
    if (!account) throw new NotFoundError("Connected mailbox not found.");
    if (account.user_id !== actor.userId) throw new ForbiddenError("Someone else connects this mailbox now. Set this up again with your own.");
    if (account.status !== "active") throw new ConflictError("Reconnect this mailbox on CRM › Email and calendar first.");
    return { account, app: await providerApp(tx, account.provider) };
  });
  const { account, app } = prepared;
  if (account.access_token_ciphertext && account.access_token_expires_at
      && new Date(account.access_token_expires_at).getTime() > Date.now() + 60_000) {
    return { provider: account.provider, token: decryptSecret(account.access_token_ciphertext) };
  }
  const refreshed = await refreshAccess(account.provider, app, decryptSecret(account.refresh_token_ciphertext));
  await withOrganisationTransaction(organisation, actor, async (tx) => {
    await requireCrm(tx);
    await tx.query(
      `update crm_connected_accounts set access_token_ciphertext = $3, access_token_expires_at = $4,
         refresh_token_ciphertext = coalesce($5, refresh_token_ciphertext), updated_at = now()
       where id = $1 and user_id = $2 and refresh_token_ciphertext = $6`,
      [account.id, actor.userId, encryptSecret(refreshed.accessToken),
        new Date(Date.now() + refreshed.expiresInSeconds * 1000).toISOString(),
        refreshed.refreshToken ? encryptSecret(refreshed.refreshToken) : null, account.refresh_token_ciphertext],
    );
  });
  return { provider: account.provider, token: refreshed.accessToken };
}

/** "Sync now" for one of the signed-in user's accounts (or any, for an admin). */
export async function accountForSync(tx: OrgTx, idInput: unknown, isAdmin: boolean): Promise<string> {
  await requireCrm(tx);
  const account = await ownAccount(tx, idInput, isAdmin);
  const status = await tx.query<{ status: string }>("select status from crm_connected_accounts where id = $1", [account.id]);
  if (status.rows[0].status !== "active") throw new ConflictError("This mailbox has stopped syncing. Connect it again to start.");
  return account.id;
}

// ---------------------------------------------------------------------------
// On the timeline (MAIL6, MAIL7)

export type SyncedEmail = {
  id: string;
  direction: "sent" | "received";
  sentAt: string;
  fromEmail: string;
  fromName: string | null;
  toEmails: string[];
  subject: string | null;
  preview: string | null;
  mailbox: string;
  private: boolean;
};

export type SyncedMeeting = {
  id: string;
  title: string | null;
  startsAt: string;
  endsAt: string | null;
  location: string | null;
  attendeeEmails: string[];
  mailbox: string;
  private: boolean;
};

/** A company's, person's or lead's synced emails and meetings, hidden to "(private)" where the mailbox's owner chose so and it isn't the viewer's. */
export async function syncedFor(
  tx: OrgTx,
  target: { contactId?: string | null; personId?: string | null; leadId?: string | null },
): Promise<{ emails: SyncedEmail[]; meetings: SyncedMeeting[] }> {
  const params = [target.contactId ?? null, target.personId ?? null, tx.actor.userId ?? "", target.leadId ?? null];
  const where = `(($1::bigint is not null and (l.contact_id = $1 or p.contact_id = $1)) or ($2::bigint is not null and l.person_id = $2)
                  or ($4::bigint is not null and l.lead_id = $4))`;
  const emails = await tx.query<{
    id: string;
    direction: "sent" | "received";
    sent_at: string;
    from_email: string;
    from_name: string | null;
    to_emails: string[];
    subject: string | null;
    preview: string | null;
    mailbox: string;
    hidden: boolean;
  }>(
    `select distinct m.id, m.direction, m.sent_at, m.from_email, m.from_name, m.to_emails, m.subject, m.preview, a.email as mailbox,
            (a.visibility = 'metadata' and a.user_id <> $3) as hidden
       from crm_messages m
       join crm_connected_accounts a on a.id = m.account_id
       join crm_participant_links l on l.message_id = m.id
       left join crm_people p on p.id = l.person_id
      where ${where}
      order by m.sent_at desc limit 200`,
    params,
  );
  const meetings = await tx.query<{
    id: string;
    title: string | null;
    starts_at: string;
    ends_at: string | null;
    location: string | null;
    attendee_emails: string[];
    mailbox: string;
    hidden: boolean;
  }>(
    `select distinct e.id, e.title, e.starts_at, e.ends_at, e.location, e.attendee_emails, a.email as mailbox,
            (a.visibility = 'metadata' and a.user_id <> $3) as hidden
       from crm_calendar_events e
       join crm_connected_accounts a on a.id = e.account_id
       join crm_participant_links l on l.event_id = e.id
       left join crm_people p on p.id = l.person_id
      where ${where}
      order by e.starts_at desc limit 200`,
    params,
  );
  return {
    emails: emails.rows.map((row) => ({
      id: row.id,
      direction: row.direction,
      sentAt: new Date(row.sent_at).toISOString(),
      fromEmail: row.from_email,
      fromName: row.from_name,
      toEmails: row.to_emails,
      subject: row.hidden ? "(private)" : row.subject,
      preview: row.hidden ? null : row.preview,
      mailbox: row.mailbox,
      private: row.hidden,
    })),
    meetings: meetings.rows.map((row) => ({
      id: row.id,
      title: row.hidden ? "(private)" : row.title,
      startsAt: new Date(row.starts_at).toISOString(),
      endsAt: row.ends_at ? new Date(row.ends_at).toISOString() : null,
      location: row.hidden ? null : row.location,
      attendeeEmails: row.attendee_emails,
      mailbox: row.mailbox,
      private: row.hidden,
    })),
  };
}
