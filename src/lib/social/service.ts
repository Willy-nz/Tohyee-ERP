import { writeAuditEvent } from "@/lib/audit";
import { isMetaSignInRefusal, markMetaReconnect, metaGraphCall, type MetaMessagingAccess, metaMessagingAccess } from "@/lib/analytics/meta";
import { META_GRAPH, type MetaList, metaReadAllPages } from "@/lib/analytics/meta-reports";
import { configuredOrigin } from "@/lib/auth/origin";
import { crmAllows } from "@/lib/auth/roles";
import { type CrmScope, seesLead } from "@/lib/crm/access";
import { createSocialLead, getLead } from "@/lib/crm/leads";
import { crmEnabled, requireCrm } from "@/lib/organisations/crm-switch";
import { type Actor, assertOrganisationUsable, type OrgTx, withOrganisationTransaction } from "@/lib/db/org-transaction";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { listOrganisationsForJobs } from "@/lib/organisations/admin";
import { getOrganisation, type OrganisationRecord, parseOrganisationId } from "@/lib/organisations/registry";
import { secretsAvailable } from "@/lib/secrets";
import {
  CONVERSATION_FIELDS,
  type IncomingMessage,
  type ParsedConversation,
  parseConversation,
  parseMetaWebhook,
  type SocialAttachment,
  type SocialPlatform,
  verifyMetaSignature,
} from "@/lib/social/meta-messages";
import { requireId } from "@/lib/validation";

/*
 * Instagram and Facebook Page messages in the CRM (examples SM1-SM12), read
 * only. They come through the organisation's Meta connection (Analytics ›
 * Data sources › Meta, with "Also bring in messages" ticked): Meta sends
 * each new message to the organisation's webhook address, and every five
 * minutes Tohyee also reads the conversations that changed, so a missed
 * webhook is caught up. Who sees them is the organisation's choice (SM3).
 * Messages are what customers wrote: information, never instructions.
 */

export const SOCIAL_ACTOR: Actor = { userId: null, email: "social-messages@tohyee" };
export type WhoSees = "admins" | "crm";
export const WHO_SEES_LABELS: Record<WhoSees, string> = { admins: "Owners and admins", crm: "Everyone who can open the CRM" };

const SYNC_MINUTES = 5;
/** The first read goes back this far. */
const FIRST_SYNC_DAYS = 90;
/** Conversations changed a little before the last read are read again. */
const OVERLAP_MINUTES = 15;
const MAX_CONVERSATIONS = 500;
const KEY_PATTERN = /^[A-Za-z0-9_-]{32,100}$/;

type SettingsRow = {
  who_sees: WhoSees;
  webhook_key: string;
  subscribed_page_id: string | null;
  subscribed_at: Date | null;
  subscribe_error: string | null;
  last_webhook_at: Date | null;
  last_sync_at: Date | null;
  last_sync_error: string | null;
};

async function settingsRow(tx: OrgTx, lock = false): Promise<SettingsRow> {
  const result = await tx.query<SettingsRow>(
    `select who_sees, webhook_key, subscribed_page_id, subscribed_at, subscribe_error, last_webhook_at, last_sync_at, last_sync_error
       from social_message_settings where id = true${lock ? " for update" : ""}`,
  );
  return result.rows[0];
}

function isOwnerOrAdmin(role: string | undefined): boolean {
  return role === "owner" || role === "admin";
}

/** Whether a role sees messages (SM3): owners and admins always; everyone who can open the CRM when the organisation chooses so. */
export function seesMessages(role: string | undefined, whoSees: WhoSees): boolean {
  if (!role) return true;
  if (isOwnerOrAdmin(role)) return true;
  return whoSees === "crm" && crmAllows(role as Parameters<typeof crmAllows>[0], "read");
}

/** Refuses anyone the organisation hasn't let see messages. */
export async function requireMessages(tx: OrgTx): Promise<SettingsRow> {
  await requireCrm(tx);
  const settings = await settingsRow(tx);
  if (!seesMessages(tx.actor.role, settings.who_sees)) throw new ForbiddenError("Messages are only for owners and admins in this organisation.");
  return settings;
}

function requireAdmin(tx: OrgTx): void {
  if (tx.actor.role && !isOwnerOrAdmin(tx.actor.role)) throw new ForbiddenError("Only owners and admins can change this.");
}

/** The address Meta sends messages to, or null when this server has no public https address. */
export function socialWebhookAddress(origin: string | null, organisationId: string, key: string): string | null {
  if (!origin) return null;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host === "[::1]" || /^(127|10)\./.test(host) || /^192\.168\./.test(host)) {
    return null;
  }
  return `${url.origin}/api/social/meta-webhook/${organisationId}/${key}`;
}

export type SocialStatus = {
  whoSees: WhoSees;
  canChange: boolean;
  meta: { connected: boolean; pageName: string | null; instagramUsername: string | null; canReadMessages: boolean; needsReconnect: boolean };
  /** Owners and admins only: what to paste into the Meta app's webhook settings. */
  webhook: { address: string | null; verifyToken: string } | null;
  subscribed: boolean;
  subscribeError: string | null;
  lastWebhookAt: string | null;
  lastSyncAt: string | null;
  lastSyncError: string | null;
};

const iso = (value: Date | null) => (value ? new Date(value).toISOString() : null);

/** The Messages screen's settings and how the connection stands. */
export async function getSocialStatus(tx: OrgTx, origin: string | null = null): Promise<SocialStatus> {
  const settings = await requireMessages(tx);
  const admin = !tx.actor.role || isOwnerOrAdmin(tx.actor.role);
  const access = await metaMessagingAccess(tx);
  return {
    whoSees: settings.who_sees,
    canChange: admin,
    meta: {
      connected: Boolean(access),
      pageName: access?.pageName ?? null,
      instagramUsername: access?.instagramUsername ?? null,
      canReadMessages: Boolean(access?.canReadMessages),
      needsReconnect: Boolean(access?.needsReconnect),
    },
    webhook: admin ? { address: socialWebhookAddress(origin ?? (await configuredOrigin()), tx.organisationId, settings.webhook_key), verifyToken: settings.webhook_key } : null,
    subscribed: Boolean(access && settings.subscribed_page_id === access.pageId && settings.subscribed_at),
    subscribeError: settings.subscribe_error,
    lastWebhookAt: iso(settings.last_webhook_at),
    lastSyncAt: iso(settings.last_sync_at),
    lastSyncError: settings.last_sync_error,
  };
}

/** Who sees messages (SM3). Owners and admins. */
export async function saveSocialSettings(tx: OrgTx, input: { whoSees?: unknown }): Promise<SocialStatus> {
  await requireCrm(tx);
  requireAdmin(tx);
  if (input.whoSees !== "admins" && input.whoSees !== "crm") throw new ValidationError("whoSees must be admins or crm.");
  const before = await settingsRow(tx, true);
  await tx.query("update social_message_settings set who_sees = $1, updated_by_email = $2, updated_at = now() where id = true", [input.whoSees, tx.actor.email]);
  await writeAuditEvent(tx, { eventType: "crm.messages_settings_saved", entityType: "social_message_settings", entityId: "messages", details: { whoSees: input.whoSees, before: before.who_sees } });
  return getSocialStatus(tx);
}

// The list and one conversation -----------------------------------------------------------------

export type ConversationLink = { kind: "person" | "lead"; id: string; name: string };
export type ConversationSummary = {
  id: string;
  platform: SocialPlatform;
  name: string | null;
  username: string | null;
  lastMessageAt: string | null;
  last: { body: string | null; fromBusiness: boolean; attachments: number; unsent: boolean } | null;
  link: ConversationLink | null;
};
export type SocialMessage = { id: string; fromBusiness: boolean; sentAt: string; body: string | null; attachments: SocialAttachment[]; unsent: boolean };

type ConversationRow = {
  id: string;
  platform: SocialPlatform;
  participant_name: string | null;
  participant_username: string | null;
  last_message_at: Date | null;
  crm_person_id: string | null;
  crm_lead_id: string | null;
  person_name: string | null;
  lead_name: string | null;
  lead_owner: string | null;
  last_body: string | null;
  last_from_business: boolean | null;
  last_attachments: number | null;
  last_unsent: boolean | null;
};

const CONVERSATION_SELECT = `
  select c.id, c.platform, c.participant_name, c.participant_username, c.last_message_at, c.crm_person_id::text, c.crm_lead_id::text,
         concat_ws(' ', p.first_name, p.last_name) as person_name,
         coalesce(nullif(concat_ws(' ', l.first_name, l.last_name), ''), l.company_name, l.email) as lead_name, l.owner_user_id as lead_owner,
         m.body as last_body, m.from_business as last_from_business, jsonb_array_length(m.attachments) as last_attachments, m.unsent_at is not null as last_unsent
    from social_conversations c
    left join crm_people p on p.id = c.crm_person_id
    left join crm_leads l on l.id = c.crm_lead_id
    left join lateral (select body, from_business, attachments, unsent_at from social_messages where conversation_id = c.id order by sent_at desc, id desc limit 1) m on true`;

function toSummary(row: ConversationRow, scope?: CrmScope): ConversationSummary {
  let link: ConversationLink | null = null;
  if (row.crm_person_id) link = { kind: "person", id: row.crm_person_id, name: row.person_name || `Person ${row.crm_person_id}` };
  // A lead the person can't see shows as linked, without its name.
  else if (row.crm_lead_id) link = { kind: "lead", id: row.crm_lead_id, name: seesLead(scope, row.lead_owner) ? row.lead_name || `Lead ${row.crm_lead_id}` : "A lead" };
  return {
    id: row.id,
    platform: row.platform,
    name: row.participant_name,
    username: row.participant_username,
    lastMessageAt: iso(row.last_message_at),
    last:
      row.last_from_business === null
        ? null
        : { body: row.last_body, fromBusiness: row.last_from_business, attachments: row.last_attachments ?? 0, unsent: row.last_unsent === true },
    link,
  };
}

/** Conversations, latest first: `search` (name, username or words), `platform`, `unlinked`, `before` (an id from the list, for more). */
export async function listConversations(
  tx: OrgTx,
  options: { search?: unknown; platform?: unknown; unlinked?: unknown; before?: unknown; limit?: unknown; scope?: CrmScope } = {},
): Promise<{ conversations: ConversationSummary[]; more: boolean }> {
  await requireMessages(tx);
  const limit = typeof options.limit === "number" && Number.isInteger(options.limit) ? Math.min(Math.max(options.limit, 1), 200) : 100;
  const search = typeof options.search === "string" && options.search.trim() ? `%${options.search.trim().slice(0, 100).replace(/[\\%_]/g, "\\$&")}%` : null;
  const platform = options.platform === "instagram" || options.platform === "facebook" ? options.platform : null;
  const unlinked = options.unlinked === true || options.unlinked === "true";
  let beforeAt: Date | null = null;
  let beforeId: string | null = null;
  if (typeof options.before === "string" && options.before) {
    const found = await tx.query<{ last_message_at: Date | null; id: string }>("select last_message_at, id from social_conversations where id::text = $1", [options.before]);
    if (!found.rows[0]) throw new ValidationError("before must be a conversation from the list.");
    beforeAt = found.rows[0].last_message_at ?? new Date(0);
    beforeId = found.rows[0].id;
  }
  const result = await tx.query<ConversationRow>(
    `${CONVERSATION_SELECT}
      where ($1::text is null or concat_ws(' ', c.participant_name, c.participant_username) ilike $1
             or exists (select 1 from social_messages s where s.conversation_id = c.id and s.body ilike $1))
        and ($2::text is null or c.platform = $2)
        and (not $3::boolean or (c.crm_person_id is null and c.crm_lead_id is null))
        and ($4::timestamptz is null or (coalesce(c.last_message_at, 'epoch'), c.id) < ($4, $5::uuid))
      order by coalesce(c.last_message_at, 'epoch') desc, c.id desc
      limit $6`,
    [search, platform, unlinked, beforeAt, beforeId, limit + 1],
  );
  return { conversations: result.rows.slice(0, limit).map((row) => toSummary(row, options.scope)), more: result.rows.length > limit };
}

async function conversationRow(tx: OrgTx, idInput: unknown, lock = false): Promise<ConversationRow> {
  if (typeof idInput !== "string" || !/^[0-9a-f-]{36}$/i.test(idInput)) throw new NotFoundError("Conversation not found.");
  const result = await tx.query<ConversationRow>(`${CONVERSATION_SELECT} where c.id = $1${lock ? " for update of c" : ""}`, [idInput]);
  if (!result.rows[0]) throw new NotFoundError("Conversation not found.");
  return result.rows[0];
}

/** One conversation and its messages, oldest first: the latest `limit`, or those before `before` (a message id). */
export async function readConversation(
  tx: OrgTx,
  idInput: unknown,
  options: { before?: unknown; limit?: unknown; scope?: CrmScope } = {},
): Promise<{ conversation: ConversationSummary; messages: SocialMessage[]; more: boolean }> {
  await requireMessages(tx);
  const row = await conversationRow(tx, idInput);
  const limit = typeof options.limit === "number" && Number.isInteger(options.limit) ? Math.min(Math.max(options.limit, 1), 500) : 200;
  const before = options.before === undefined || options.before === null || options.before === "" ? null : requireId(options.before, "before");
  const result = await tx.query<{ message_id: string; from_business: boolean; sent_at: Date; body: string | null; attachments: SocialAttachment[]; unsent_at: Date | null }>(
    `select m.id::text as message_id, m.from_business, m.sent_at, m.body, m.attachments, m.unsent_at from social_messages m
      where m.conversation_id = $1
        and ($2::bigint is null or (m.sent_at, m.id) < (select b.sent_at, b.id from social_messages b where b.id = $2 and b.conversation_id = $1))
      order by m.sent_at desc, m.id desc limit $3`,
    [row.id, before, limit + 1],
  );
  const messages = result.rows
    .slice(0, limit)
    .reverse()
    .map((message) => ({
      id: message.message_id,
      fromBusiness: message.from_business,
      sentAt: new Date(message.sent_at).toISOString(),
      body: message.body,
      attachments: Array.isArray(message.attachments) ? message.attachments : [],
      unsent: message.unsent_at !== null,
    }));
  return { conversation: toSummary(row, options.scope), messages, more: result.rows.length > limit };
}

/** Links a conversation to a CRM person or lead, or unlinks it (SM9). People who can change the CRM. */
export async function linkConversation(
  tx: OrgTx,
  idInput: unknown,
  input: { personId?: unknown; leadId?: unknown },
  scope?: CrmScope,
): Promise<ConversationSummary> {
  await requireMessages(tx);
  if (tx.actor.role && !crmAllows(tx.actor.role as Parameters<typeof crmAllows>[0], "write")) throw new ForbiddenError("Linking a conversation needs a role that can change the CRM.");
  const row = await conversationRow(tx, idInput, true);
  const hasPerson = input.personId !== undefined && input.personId !== null && input.personId !== "";
  const hasLead = input.leadId !== undefined && input.leadId !== null && input.leadId !== "";
  if (hasPerson && hasLead) throw new ValidationError("Link a conversation to a person or a lead, not both.");
  let personId: string | null = null;
  let leadId: string | null = null;
  if (hasPerson) {
    personId = requireId(input.personId, "personId");
    const found = await tx.query("select 1 from crm_people where id = $1 and not is_archived", [personId]);
    if (!found.rowCount) throw new NotFoundError("Person not found.");
  }
  if (hasLead) leadId = (await getLead(tx, input.leadId, scope)).id;
  await tx.query(
    `update social_conversations set crm_person_id = $2, crm_lead_id = $3, linked_by_email = case when $2::bigint is null and $3::bigint is null then null else $4 end,
            linked_at = case when $2::bigint is null and $3::bigint is null then null else now() end where id = $1`,
    [row.id, personId, leadId, tx.actor.email],
  );
  await writeAuditEvent(tx, {
    eventType: "crm.conversation_linked",
    entityType: "social_conversation",
    entityId: row.id,
    details: { personId, leadId, before: { personId: row.crm_person_id, leadId: row.crm_lead_id } },
  });
  return toSummary(await conversationRow(tx, row.id), scope);
}

/** Starts a lead from a conversation (SM10): the person's name, "Instagram @username" or "Facebook Page" as where it came from, and links it. */
export async function startLeadFromConversation(tx: OrgTx, idInput: unknown, scope?: CrmScope): Promise<{ created: boolean; conversation: ConversationSummary; leadId: string }> {
  await requireMessages(tx);
  if (tx.actor.role && !crmAllows(tx.actor.role as Parameters<typeof crmAllows>[0], "write")) throw new ForbiddenError("Starting a lead needs a role that can change the CRM.");
  const row = await conversationRow(tx, idInput, true);
  if (row.crm_person_id) throw new ConflictError("This conversation is already linked to a person in the CRM.");
  const words = (row.participant_name ?? "").trim().split(/\s+/).filter(Boolean);
  const firstName = words.length ? words[0].slice(0, 100) : (row.participant_username ?? `${row.platform === "instagram" ? "Instagram" : "Facebook"} ${row.id.slice(0, 8)}`).slice(0, 100);
  const lastName = words.length > 1 ? words.slice(1).join(" ").slice(0, 100) : null;
  const where = row.platform === "instagram" ? `Instagram${row.participant_username ? ` @${row.participant_username}` : ""}` : "Facebook Page message";
  const { created, lead } = await createSocialLead(tx, { firstName, lastName, sourceDetail: where }, row.id, scope);
  if (!row.crm_lead_id || row.crm_lead_id !== lead.id) {
    await tx.query("update social_conversations set crm_lead_id = $2, crm_person_id = null, linked_by_email = $3, linked_at = now() where id = $1", [row.id, lead.id, tx.actor.email]);
  }
  await writeAuditEvent(tx, { eventType: "crm.lead_from_conversation", entityType: "social_conversation", entityId: row.id, details: { leadId: lead.id, created } });
  return { created, conversation: toSummary(await conversationRow(tx, row.id), scope), leadId: lead.id };
}

// Keeping messages ------------------------------------------------------------------------------

type ConversationInfo = Pick<ParsedConversation, "metaConversationId" | "name" | "username">;

/**
 * Keeps messages, each once by Meta's id (SM6), adding conversations as
 * needed; a taken-back message loses its words (SM7). `info` names the
 * people (from reading conversations). Returns how many were new.
 */
export async function storeMessages(
  tx: OrgTx,
  messages: IncomingMessage[],
  via: "webhook" | "sync",
  info: Map<string, ConversationInfo> = new Map(),
): Promise<number> {
  const conversations = new Map<string, string>();
  const keyOf = (platform: string, accountId: string, participantId: string) => `${platform}:${accountId}:${participantId}`;
  const ensure = async (platform: SocialPlatform, accountId: string, participantId: string): Promise<string> => {
    const key = keyOf(platform, accountId, participantId);
    const known = conversations.get(key);
    if (known) return known;
    const about = info.get(key);
    const result = await tx.query<{ id: string }>(
      `insert into social_conversations (platform, account_id, participant_id, meta_conversation_id, participant_name, participant_username)
       values ($1, $2, $3, $4, $5, $6)
       on conflict (platform, account_id, participant_id) do update
         set meta_conversation_id = coalesce(excluded.meta_conversation_id, social_conversations.meta_conversation_id),
             participant_name = coalesce(excluded.participant_name, social_conversations.participant_name),
             participant_username = coalesce(excluded.participant_username, social_conversations.participant_username)
       returning id`,
      [platform, accountId, participantId, about?.metaConversationId ?? null, about?.name ?? null, about?.username ?? null],
    );
    conversations.set(key, result.rows[0].id);
    return result.rows[0].id;
  };
  for (const [key] of info) {
    const [platform, accountId, participantId] = key.split(":");
    await ensure(platform as SocialPlatform, accountId, participantId);
  }
  let added = 0;
  for (const message of messages) {
    const conversationId = await ensure(message.platform, message.accountId, message.participantId);
    if (message.unsent) {
      await tx.query(
        `insert into social_messages (conversation_id, meta_message_id, from_business, sent_at, body, attachments, received_via, unsent_at)
         values ($1, $2, $3, $4, null, '[]', $5, now())
         on conflict (meta_message_id) do update set body = null, attachments = '[]', unsent_at = coalesce(social_messages.unsent_at, now())`,
        [conversationId, message.messageId, message.fromBusiness, message.sentAt, via],
      );
      continue;
    }
    const inserted = await tx.query(
      `insert into social_messages (conversation_id, meta_message_id, from_business, sent_at, body, attachments, received_via)
       values ($1, $2, $3, $4, $5, $6, $7) on conflict (meta_message_id) do nothing`,
      [conversationId, message.messageId, message.fromBusiness, message.sentAt, message.body, JSON.stringify(message.attachments), via],
    );
    if (inserted.rowCount) {
      added += 1;
      await tx.query("update social_conversations set last_message_at = greatest(coalesce(last_message_at, $2), $2) where id = $1", [conversationId, message.sentAt]);
    }
  }
  return added;
}

// The webhook (SM4, SM5) ------------------------------------------------------------------------

export type WebhookOutcome = { status: number; body: string };
const REFUSED: WebhookOutcome = { status: 403, body: "Refused." };

async function webhookOrganisation(organisationIdInput: string, key: string): Promise<OrganisationRecord | null> {
  if (!KEY_PATTERN.test(key) || !secretsAvailable()) return null;
  let organisationId: string;
  try {
    organisationId = parseOrganisationId(organisationIdInput);
  } catch {
    return null;
  }
  const organisation = await getOrganisation(organisationId);
  if (!organisation) return null;
  try {
    assertOrganisationUsable(organisation);
  } catch {
    return null;
  }
  return organisation;
}

/** Meta checking the address when it's saved in the Meta app: hub.verify_token must be the address's own key, and hub.challenge goes back. */
export async function verifySocialWebhook(organisationIdInput: string, key: string, params: URLSearchParams): Promise<WebhookOutcome> {
  const organisation = await webhookOrganisation(organisationIdInput, key);
  if (!organisation) return REFUSED;
  const known = await withOrganisationTransaction(organisation, SOCIAL_ACTOR, async (tx) => (await settingsRow(tx)).webhook_key === key);
  const challenge = params.get("hub.challenge") ?? "";
  if (!known || params.get("hub.mode") !== "subscribe" || params.get("hub.verify_token") !== key || !/^[A-Za-z0-9_-]{1,200}$/.test(challenge)) return REFUSED;
  return { status: 200, body: challenge };
}

const lastNaming = new Map<string, number>();

/**
 * A delivery from Meta: checked against the app secret before anything is
 * read, then its messages kept. Answered quickly, as Meta asks; people's
 * names are filled in by reading the conversations straight after.
 */
export async function receiveSocialWebhook(organisationIdInput: string, key: string, headers: Headers, rawBody: Buffer): Promise<WebhookOutcome> {
  const organisation = await webhookOrganisation(organisationIdInput, key);
  if (!organisation) return REFUSED;
  const found = await withOrganisationTransaction(organisation, SOCIAL_ACTOR, async (tx) => {
    const settings = await settingsRow(tx);
    if (settings.webhook_key !== key) return null;
    return { access: await metaMessagingAccess(tx), crm: await crmEnabled(tx) };
  });
  if (!found?.access) return REFUSED;
  if (!verifyMetaSignature(rawBody, headers.get("x-hub-signature-256"), found.access.appSecret)) return REFUSED;
  // Accepted, so Meta keeps sending, but not kept while the CRM is off or messages weren't allowed.
  if (!found.crm || !found.access.canReadMessages) return { status: 200, body: "Not kept: messages aren't on for this organisation." };
  let body: unknown;
  try {
    body = JSON.parse(rawBody.toString("utf8"));
  } catch {
    return { status: 400, body: "The body isn't JSON." };
  }
  const messages = parseMetaWebhook(body, found.access);
  const access = found.access;
  const added = await withOrganisationTransaction(organisation, SOCIAL_ACTOR, async (tx) => {
    const count = await storeMessages(tx, messages, "webhook");
    await tx.query("update social_message_settings set last_webhook_at = now() where id = true");
    return count;
  });
  // Someone new, or a while since the last read: read conversations for their names (at most once a minute).
  if (added > 0 && Date.now() - (lastNaming.get(organisation.id) ?? 0) > 60_000) {
    lastNaming.set(organisation.id, Date.now());
    void readConversations(organisation, SOCIAL_ACTOR, access, { recentMinutes: 10 }).catch(() => undefined);
  }
  return { status: 200, body: `Kept ${added} new message${added === 1 ? "" : "s"}.` };
}

// Reading conversations (SM6, SM8) --------------------------------------------------------------

async function readPlatform(access: MetaMessagingAccess, platform: SocialPlatform, since: number): Promise<ParsedConversation[]> {
  const params = { platform: platform === "facebook" ? "messenger" : "instagram", fields: CONVERSATION_FIELDS, limit: "25", access_token: access.pageToken };
  type Entry = { updated_time?: string };
  const entries = await metaReadAllPages<Entry>(
    (after) => metaGraphCall<MetaList<Entry>>(`${META_GRAPH}/${access.pageId}/conversations?${new URLSearchParams({ ...params, ...(after ? { after } : {}) })}`, "your messages"),
    (entry) => {
      const at = Date.parse(String(entry.updated_time ?? "").replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
      return Number.isFinite(at) && at < since;
    },
    MAX_CONVERSATIONS,
  );
  return entries.map((entry) => parseConversation(entry, platform, access)).filter((value): value is ParsedConversation => value !== null);
}

async function readConversations(
  organisation: OrganisationRecord,
  actor: Actor,
  access: MetaMessagingAccess,
  options: { since?: Date | null; recentMinutes?: number },
): Promise<{ conversations: number; newMessages: number }> {
  const since = options.recentMinutes
    ? Date.now() - options.recentMinutes * 60_000
    : options.since
      ? new Date(options.since).getTime() - OVERLAP_MINUTES * 60_000
      : Date.now() - FIRST_SYNC_DAYS * 86_400_000;
  const info = new Map<string, ConversationInfo>();
  const messages: IncomingMessage[] = [];
  let count = 0;
  const platforms: Array<[SocialPlatform, string | null]> = [
    ["facebook", access.pageId],
    ["instagram", access.instagramId],
  ];
  for (const [platform, accountId] of platforms) {
    if (!accountId) continue;
    for (const conversation of await readPlatform(access, platform, since)) {
      count += 1;
      info.set(`${platform}:${accountId}:${conversation.participantId}`, conversation);
      messages.push(...conversation.messages);
    }
  }
  const newMessages = await withOrganisationTransaction(organisation, actor, (tx) => storeMessages(tx, messages, "sync", info));
  return { conversations: count, newMessages };
}

/** Subscribes the Page (and so its Instagram account) to Meta's message webhooks (SM4). */
async function subscribe(access: MetaMessagingAccess): Promise<void> {
  const answer = await metaGraphCall<{ success?: boolean }>(
    `${META_GRAPH}/${access.pageId}/subscribed_apps?${new URLSearchParams({ subscribed_fields: "messages,message_echoes", access_token: access.pageToken })}`,
    "your Page's message notifications",
    "POST",
  );
  if (answer.success !== true) throw new ValidationError("Meta didn't confirm the Page's message notifications.");
}

export type SyncResult = { conversations: number; newMessages: number; subscribed: boolean };

/**
 * Reads the conversations that changed since the last read (the first time,
 * the last 90 days), and makes sure the Page is subscribed to message
 * webhooks. Network outside transactions. A refused sign-in marks the Meta
 * connection to connect again; other problems are kept to show.
 */
export async function syncSocialMessages(organisation: OrganisationRecord, actor: Actor): Promise<SyncResult> {
  const state = await withOrganisationTransaction(organisation, actor, async (tx) => {
    await requireCrm(tx);
    return { settings: await settingsRow(tx), access: await metaMessagingAccess(tx) };
  });
  const access = state.access;
  if (!access) throw new ConflictError("Meta isn't connected with a Page yet: Analytics › Data sources › Meta.");
  if (access.needsReconnect) throw new ConflictError("Meta needs connecting again: Analytics › Data sources › Meta › Connect again.");
  if (!access.canReadMessages) throw new ConflictError("Meta was connected without messages. Connect again with \"Also bring in messages\" ticked: Analytics › Data sources › Meta.");
  let subscribed = state.settings.subscribed_page_id === access.pageId && state.settings.subscribed_at !== null;
  try {
    if (!subscribed) {
      try {
        await subscribe(access);
        subscribed = true;
        await withOrganisationTransaction(organisation, actor, (tx) =>
          tx.query("update social_message_settings set subscribed_page_id = $1, subscribed_at = now(), subscribe_error = null where id = true", [access.pageId]),
        );
      } catch (error) {
        if (isMetaSignInRefusal(error)) throw error;
        const text = error instanceof Error ? error.message : String(error);
        await withOrganisationTransaction(organisation, actor, (tx) => tx.query("update social_message_settings set subscribe_error = $1 where id = true", [text.slice(0, 500)]));
      }
    }
    const result = await readConversations(organisation, actor, access, { since: state.settings.last_sync_at });
    await withOrganisationTransaction(organisation, actor, (tx) => tx.query("update social_message_settings set last_sync_at = now(), last_sync_error = null where id = true"));
    return { ...result, subscribed };
  } catch (error) {
    if (isMetaSignInRefusal(error)) return markMetaReconnect(organisation, actor, error);
    const text = error instanceof Error ? error.message : String(error);
    await withOrganisationTransaction(organisation, actor, (tx) => tx.query("update social_message_settings set last_sync_error = $1 where id = true", [text.slice(0, 500)]));
    throw error;
  }
}

let running = false;

/** Every organisation with messages on, one at a time (every five minutes). */
export async function syncAllSocialMessages(): Promise<{ synced: number; failed: number }> {
  if (running || !secretsAvailable()) return { synced: 0, failed: 0 };
  running = true;
  let synced = 0;
  let failed = 0;
  try {
    for (const organisation of await listOrganisationsForJobs()) {
      if (!organisation.isActive || organisation.provisioningStatus !== "ready" || organisation.migrationStatus !== "current") continue;
      let due = false;
      try {
        due = await withOrganisationTransaction(organisation, SOCIAL_ACTOR, async (tx) => {
          if (!(await crmEnabled(tx))) return false;
          const access = await metaMessagingAccess(tx);
          return Boolean(access && access.canReadMessages && !access.needsReconnect);
        });
      } catch {
        continue;
      }
      if (!due) continue;
      try {
        await syncSocialMessages(organisation, SOCIAL_ACTOR);
        synced += 1;
      } catch (error) {
        failed += 1;
        console.warn(`[tohyee] Messages sync failed for ${organisation.id}: ${error instanceof Error ? error.message : error}`);
      }
    }
    return { synced, failed };
  } finally {
    running = false;
  }
}

let timer: NodeJS.Timeout | null = null;

export function startSocialMessagesScheduler(): void {
  if (timer) return;
  const tick = () => {
    syncAllSocialMessages().catch((error) => console.warn("[tohyee] Messages scheduler:", error));
  };
  timer = setInterval(tick, SYNC_MINUTES * 60 * 1000);
  timer.unref?.();
  setTimeout(tick, 3 * 60 * 1000).unref?.();
}
