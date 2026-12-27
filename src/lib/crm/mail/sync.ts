import { noticeReplies } from "@/lib/crm/replies";
import { crmEnabled } from "@/lib/organisations/crm-switch";
import { listEvents, messageBatches, type Participant, type ProviderEvent, type ProviderMessage } from "@/lib/crm/mail/providers";
import { type MailProvider, refreshAccess } from "@/lib/email/oauth-providers";
import { appForProvider, type ConnectedAccount, disconnectMemberMail, SYNC_ACTOR } from "@/lib/crm/mail/service";
import { OWNER_AWAY } from "@/lib/email/mailbox-token";
import { type OrgTx, withOrganisationTransaction } from "@/lib/db/org-transaction";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { listOrganisationsForJobs } from "@/lib/organisations/admin";
import { hasLeftOrganisation, isCurrentMember } from "@/lib/organisations/current-member";
import type { OrganisationRecord } from "@/lib/organisations/registry";
import { decryptSecret, encryptSecret, secretsAvailable } from "@/lib/secrets";

/**
 * Syncing connected mailboxes into the CRM (MAIL3-MAIL5, MAIL8, MAIL9,
 * MAIL11, MAIL12). Network calls happen between short transactions.
 */
const FIRST_SYNC_DAYS = 30;
const PAUSE_AFTER_FAILURES = 3;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

type Known = {
  people: Map<string, { personId: string; contactId: string | null }[]>;
  contacts: Map<string, string[]>;
  /** Leads that aren't converted: their emails are kept too, linked to the lead. */
  leads: Map<string, string[]>;
};
export type ParticipantLink = { personId: string | null; contactId: string | null; leadId: string | null };

async function knownAddresses(tx: OrgTx): Promise<Known> {
  const people = await tx.query<{ id: string; contact_id: string | null; email: string }>(
    "select id, contact_id, lower(email) as email from crm_people where email is not null",
  );
  const contacts = await tx.query<{ id: string; email: string }>("select id, lower(email) as email from contacts where email is not null");
  const leads = await tx.query<{ id: string; email: string }>(
    "select id::text, lower(email) as email from crm_leads where email is not null and status <> 'converted' order by crm_leads.id",
  );
  const known: Known = { people: new Map(), contacts: new Map(), leads: new Map() };
  for (const row of people.rows) known.people.set(row.email, [...(known.people.get(row.email) ?? []), { personId: row.id, contactId: row.contact_id }]);
  for (const row of contacts.rows) known.contacts.set(row.email, [...(known.contacts.get(row.email) ?? []), row.id]);
  for (const row of leads.rows) known.leads.set(row.email, [...(known.leads.get(row.email) ?? []), row.id]);
  return known;
}

/** The people, companies and open leads among the participants, not counting the mailbox's owner; each once. */
export function matchParticipants(known: Known, participants: Participant[], ownAddress: string): ParticipantLink[] {
  const links = new Map<string, ParticipantLink>();
  const own = ownAddress.toLowerCase();
  for (const participant of participants) {
    const email = participant.email.toLowerCase();
    if (email === own) continue;
    for (const person of known.people.get(email) ?? []) links.set(`p${person.personId}`, { personId: person.personId, contactId: person.contactId, leadId: null });
    for (const contactId of known.contacts.get(email) ?? []) {
      if (![...links.values()].some((link) => link.contactId === contactId)) links.set(`c${contactId}`, { personId: null, contactId, leadId: null });
    }
    for (const leadId of known.leads.get(email) ?? []) links.set(`l${leadId}`, { personId: null, contactId: null, leadId });
  }
  return [...links.values()];
}

type AccountRow = {
  id: string;
  user_id: string;
  provider: MailProvider;
  email: string;
  refresh_token_ciphertext: string | null;
  access_token_ciphertext: string | null;
  access_token_expires_at: string | null;
  messages_synced_until: string | null;
  newest_kept_at: string | null;
  status: ConnectedAccount["status"];
};

/** The mailbox's owner can't use the organisation, so it's left alone rather than counted as a failure. */
class OwnerAwayError extends ConflictError {}

/**
 * Where to list emails from: an hour before the last one read, or 30 days
 * back for a first sync. A marker later than now can't be right, and nothing
 * has been read since it was set: go back to the last email that was kept.
 */
export function syncFrom(marker: string | null, newestKeptAt: string | null, now: Date): Date {
  const first = now.getTime() - FIRST_SYNC_DAYS * DAY_MS;
  if (!marker) return new Date(first);
  const until = new Date(marker).getTime();
  if (until <= now.getTime()) return new Date(until - HOUR_MS);
  return new Date(Math.min(first, newestKeptAt ? new Date(newestKeptAt).getTime() - HOUR_MS : first));
}

/** Locks the account for writing; null when it was disconnected while the mailbox was being read. */
async function stillConnected(tx: OrgTx, accountId: string): Promise<boolean> {
  const found = await tx.query<{ status: string }>("select status from crm_connected_accounts where id = $1 for update", [accountId]);
  return Boolean(found.rows[0]) && found.rows[0].status !== "disconnected";
}

/** Saves one batch of emails and how far the mailbox has been read. */
async function saveMessages(tx: OrgTx, account: AccountRow, messages: ProviderMessage[], now: Date): Promise<number> {
  const known = await knownAddresses(tx);
  let kept = 0;
  for (const message of messages) {
    const links = matchParticipants(known, [message.from, ...message.to], account.email);
    if (links.length === 0) continue;
    const direction = message.from.email.toLowerCase() === account.email.toLowerCase() ? "sent" : "received";
    const inserted = await tx.query<{ id: string }>(
      `insert into crm_messages (account_id, external_id, thread_id, direction, sent_at, from_email, from_name, to_emails, subject, preview)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       on conflict (account_id, external_id) do nothing returning id`,
      [
        account.id,
        message.externalId,
        message.threadId,
        direction,
        message.sentAt,
        message.from.email,
        message.from.name,
        message.to.map((p) => p.email),
        message.subject,
        message.preview,
      ],
    );
    const id = inserted.rows[0]?.id;
    if (!id) continue;
    kept += 1;
    for (const link of links) {
      await tx.query("insert into crm_participant_links (message_id, person_id, contact_id, lead_id) values ($1, $2, $3, $4)", [id, link.personId, link.contactId, link.leadId]);
    }
  }
  if (kept > 0) {
    // A reply to a sales email or sequence becomes a task for its owner straight away.
    await tx.query("savepoint notice_replies");
    try {
      await noticeReplies(tx);
      await tx.query("release savepoint notice_replies");
    } catch (caught) {
      await tx.query("rollback to savepoint notice_replies");
      console.warn("[tohyee] Noticing replies after mail sync:", caught instanceof Error ? caught.message : caught);
    }
  }
  // How far it's read is when emails arrived, never later than now: the time an email says it was sent can be anything.
  const newest = messages.reduce((latest, message) => Math.max(latest, Math.min(Date.parse(message.receivedAt), now.getTime())), 0);
  if (newest > 0) {
    await tx.query(
      `update crm_connected_accounts
          set messages_synced_until = case when messages_synced_until > $3::timestamptz then $2::timestamptz
                                           else greatest(messages_synced_until, $2::timestamptz) end, updated_at = now()
        where id = $1`,
      [account.id, new Date(newest).toISOString(), now.toISOString()],
    );
  }
  return kept;
}

async function saveEvents(tx: OrgTx, account: AccountRow, events: ProviderEvent[]): Promise<number> {
  const known = await knownAddresses(tx);
  let kept = 0;
  for (const event of events) {
    const links = matchParticipants(known, event.attendees, account.email);
    if (links.length === 0) continue;
    const saved = await tx.query<{ id: string; inserted: boolean }>(
      `insert into crm_calendar_events (account_id, external_id, title, starts_at, ends_at, location, attendee_emails)
       values ($1, $2, $3, $4, $5, $6, $7)
       on conflict (account_id, external_id) do update
         set title = excluded.title, starts_at = excluded.starts_at, ends_at = excluded.ends_at, location = excluded.location,
             attendee_emails = excluded.attendee_emails, updated_at = now()
       returning id, (xmax = 0) as inserted`,
      [account.id, event.externalId, event.title, event.startsAt, event.endsAt, event.location, event.attendees.map((a) => a.email)],
    );
    const { id, inserted } = saved.rows[0];
    if (inserted) kept += 1;
    await tx.query("delete from crm_participant_links where event_id = $1", [id]);
    for (const link of links) {
      await tx.query("insert into crm_participant_links (event_id, person_id, contact_id, lead_id) values ($1, $2, $3, $4)", [id, link.personId, link.contactId, link.leadId]);
    }
  }
  return kept;
}

/** Stops with the reason when the mailbox's owner isn't a current member; deletes its tokens when they've left. */
async function requireOwnerHere(organisation: OrganisationRecord, account: AccountRow): Promise<void> {
  if (await isCurrentMember(organisation.id, account.user_id)) return;
  if (await hasLeftOrganisation(organisation.id, account.user_id)) await disconnectMemberMail(organisation, account.user_id);
  else {
    await withOrganisationTransaction(organisation, SYNC_ACTOR, (tx) =>
      tx.query("update crm_connected_accounts set last_error = $2, updated_at = now() where id = $1 and last_error is distinct from $2", [account.id, OWNER_AWAY]),
    );
  }
  throw new OwnerAwayError(OWNER_AWAY);
}

/** Syncs one connected account; network calls happen between short transactions. */
export async function syncAccount(organisation: OrganisationRecord, accountId: string, now = new Date()): Promise<{ messages: number; meetings: number }> {
  const account = await withOrganisationTransaction(organisation, SYNC_ACTOR, async (tx) => {
    if (!(await crmEnabled(tx))) throw new ConflictError("The CRM is off.");
    const found = await tx.query<AccountRow>(
      `select id, user_id, provider, email, refresh_token_ciphertext, access_token_ciphertext, access_token_expires_at, messages_synced_until, status,
              (select max(m.created_at) from crm_messages m where m.account_id = a.id) as newest_kept_at
         from crm_connected_accounts a where id = $1`,
      [accountId],
    );
    if (!found.rows[0]) throw new NotFoundError("Connected account not found.");
    return found.rows[0];
  });
  if (account.status === "disconnected") throw new ConflictError("This mailbox is disconnected. Connect it again to start syncing.");
  await requireOwnerHere(organisation, account);
  const app = await withOrganisationTransaction(organisation, SYNC_ACTOR, (tx) => appForProvider(tx, account.provider));
  const write = <T>(work: (tx: OrgTx) => Promise<T>) =>
    withOrganisationTransaction(organisation, SYNC_ACTOR, async (tx) => ((await stillConnected(tx, account.id)) ? work(tx) : null));
  try {
    let accessToken = account.access_token_ciphertext ? decryptSecret(account.access_token_ciphertext) : null;
    if (!accessToken || !account.access_token_expires_at || new Date(account.access_token_expires_at).getTime() < now.getTime() + 60_000) {
      const refreshed = await refreshAccess(account.provider, app, decryptSecret(account.refresh_token_ciphertext!));
      accessToken = refreshed.accessToken;
      await write((tx) =>
        tx.query(
          `update crm_connected_accounts
              set access_token_ciphertext = $2, access_token_expires_at = $3, refresh_token_ciphertext = coalesce($4, refresh_token_ciphertext), updated_at = now()
            where id = $1`,
          [
            account.id,
            encryptSecret(refreshed.accessToken),
            new Date(now.getTime() + refreshed.expiresInSeconds * 1000).toISOString(),
            refreshed.refreshToken ? encryptSecret(refreshed.refreshToken) : null,
          ],
        ),
      );
    }
    // Oldest first, so when there's more than one sync takes, the next one carries on from where this one stopped.
    let messages = 0;
    for await (const batch of messageBatches(account.provider, accessToken, syncFrom(account.messages_synced_until, account.newest_kept_at, now))) {
      const kept = await write((tx) => saveMessages(tx, account, batch, now));
      if (kept === null) return { messages, meetings: 0 };
      messages += kept;
    }
    const events = await listEvents(
      account.provider,
      accessToken,
      new Date(now.getTime() - FIRST_SYNC_DAYS * DAY_MS),
      new Date(now.getTime() + FIRST_SYNC_DAYS * DAY_MS),
    );
    const meetings = await write(async (tx) => {
      const kept = await saveEvents(tx, account, events);
      await tx.query(
        `update crm_connected_accounts
            set messages_synced_until = case when messages_synced_until > $2::timestamptz then null else messages_synced_until end,
                calendar_synced_at = $2, last_sync_at = $2, last_error = null, failures = 0, updated_at = now()
          where id = $1`,
        [account.id, now.toISOString()],
      );
      return kept;
    });
    return { messages, meetings: meetings ?? 0 };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await withOrganisationTransaction(organisation, SYNC_ACTOR, (tx) =>
      tx.query(
        `update crm_connected_accounts
            set failures = failures + 1, last_error = $2, last_sync_at = $3,
                status = case when failures + 1 >= $4 then 'paused' else status end, updated_at = now()
          where id = $1 and status <> 'disconnected'`,
        [account.id, message.slice(0, 500), now.toISOString(), PAUSE_AFTER_FAILURES],
      ),
    );
    throw error;
  }
}

let running = false;

/** Syncs every active connected account on the server, one at a time (every 15 minutes). */
export async function syncAllMail(): Promise<{ synced: number; failed: number }> {
  if (running || !secretsAvailable()) return { synced: 0, failed: 0 };
  running = true;
  let synced = 0;
  let failed = 0;
  try {
    for (const organisation of await listOrganisationsForJobs()) {
      if (!organisation.isActive || organisation.provisioningStatus !== "ready" || organisation.migrationStatus !== "current") continue;
      let ids: string[] = [];
      try {
        ids = await withOrganisationTransaction(organisation, SYNC_ACTOR, async (tx) =>
          (await crmEnabled(tx))
            ? (await tx.query<{ id: string }>("select id from crm_connected_accounts where status = 'active' order by last_sync_at nulls first")).rows.map((r) => r.id)
            : [],
        );
      } catch {
        continue;
      }
      for (const id of ids) {
        try {
          await syncAccount(organisation, id);
          synced += 1;
        } catch (error) {
          if (error instanceof OwnerAwayError) continue;
          failed += 1;
          console.warn(`[tohyee] Mail sync failed for ${organisation.id} account ${id}: ${error instanceof Error ? error.message : error}`);
        }
      }
    }
    return { synced, failed };
  } finally {
    running = false;
  }
}

let timer: NodeJS.Timeout | null = null;

export function startMailScheduler(): void {
  if (timer) return;
  const tick = () => {
    syncAllMail().catch((error) => console.warn("[tohyee] Mail sync scheduler:", error));
  };
  timer = setInterval(tick, 15 * 60 * 1000);
  timer.unref?.();
  setTimeout(tick, 2 * 60 * 1000).unref?.();
}

