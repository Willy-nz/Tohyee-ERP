import { createHmac, timingSafeEqual } from "node:crypto";

/*
 * Reading Meta's messages (SM5-SM8): webhooks and conversations from the
 * Graph API, as plain messages. No network or database here.
 */

export type SocialPlatform = "instagram" | "facebook";
export type SocialAttachment = { kind: "photo" | "video" | "audio" | "file" | "share" | "other"; url: string | null };

/** One message as Tohyee keeps it, from a webhook or a conversation. */
export type IncomingMessage = {
  platform: SocialPlatform;
  /** The Page or Instagram account it's on. */
  accountId: string;
  /** Meta's id for the other person on that account. */
  participantId: string;
  messageId: string;
  fromBusiness: boolean;
  sentAt: string;
  body: string | null;
  attachments: SocialAttachment[];
  /** The sender took it back (Instagram's unsend): its words go (SM7). */
  unsent: boolean;
};

export type MessagingAccounts = { pageId: string; instagramId: string | null; instagramUsername?: string | null };

const ID = /^[0-9]{1,40}$/;
const MAX_BODY = 20_000;

/** Meta's X-Hub-Signature-256 ("sha256=" and the HMAC of the raw body with the app secret), compared in constant time. */
export function verifyMetaSignature(rawBody: Buffer, header: string | null, appSecret: string): boolean {
  if (!header || !header.startsWith("sha256=")) return false;
  const given = header.slice("sha256=".length).trim();
  if (!/^[0-9a-f]{64}$/i.test(given)) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody).digest();
  return timingSafeEqual(expected, Buffer.from(given, "hex"));
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

function id(value: unknown): string | null {
  return typeof value === "string" && ID.test(value) ? value : null;
}

function https(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString().slice(0, 2000) : null;
  } catch {
    return null;
  }
}

const KINDS: Record<string, SocialAttachment["kind"]> = {
  image: "photo",
  photo: "photo",
  video: "video",
  ig_reel: "video",
  reel: "video",
  audio: "audio",
  file: "file",
  share: "share",
  story_mention: "share",
  ig_post: "share",
  template: "share",
  fallback: "share",
};

/** A webhook's attachments ({ type, payload: { url } }). */
function webhookAttachments(value: unknown): SocialAttachment[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 20).map((entry) => {
    const item = (entry ?? {}) as { type?: unknown; payload?: { url?: unknown } };
    return { kind: KINDS[String(item.type)] ?? "other", url: https(item.payload?.url) };
  });
}

/** A conversation message's attachments ({ data: [{ image_data, video_data, file_url, mime_type }] }). */
function graphAttachments(value: unknown): SocialAttachment[] {
  const data = (value as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) return [];
  return data.slice(0, 20).map((entry) => {
    const item = (entry ?? {}) as { image_data?: { url?: unknown }; video_data?: { url?: unknown }; file_url?: unknown; mime_type?: unknown };
    if (item.image_data) return { kind: "photo" as const, url: https(item.image_data.url) };
    if (item.video_data) return { kind: "video" as const, url: https(item.video_data.url) };
    const mime = typeof item.mime_type === "string" ? item.mime_type : "";
    const kind = mime.startsWith("audio/") ? "audio" : mime.startsWith("image/") ? "photo" : mime.startsWith("video/") ? "video" : "file";
    return { kind, url: https(item.file_url) };
  });
}

/** Meta's times: "2026-11-29T09:00:00+0000" or milliseconds. */
export function metaTime(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return new Date(value < 1e12 ? value * 1000 : value).toISOString();
  if (typeof value !== "string") return null;
  const parsed = Date.parse(value.replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

/**
 * The messages in a webhook delivery (object "page" for the Page,
 * "instagram" for its Instagram account). Only the connected Page and
 * Instagram account's; reads, reactions and other events are left out.
 */
export function parseMetaWebhook(body: unknown, accounts: MessagingAccounts): IncomingMessage[] {
  const delivery = (body ?? {}) as { object?: unknown; entry?: unknown };
  const platform: SocialPlatform | null = delivery.object === "page" ? "facebook" : delivery.object === "instagram" ? "instagram" : null;
  if (!platform || !Array.isArray(delivery.entry)) return [];
  const accountId = platform === "facebook" ? accounts.pageId : accounts.instagramId;
  if (!accountId) return [];
  const messages: IncomingMessage[] = [];
  for (const entry of delivery.entry.slice(0, 100)) {
    const item = (entry ?? {}) as { id?: unknown; messaging?: unknown };
    if (item.id !== accountId || !Array.isArray(item.messaging)) continue;
    for (const event of item.messaging.slice(0, 500)) {
      const one = (event ?? {}) as { sender?: { id?: unknown }; recipient?: { id?: unknown }; timestamp?: unknown; message?: Record<string, unknown> };
      const message = one.message;
      if (!message || typeof message !== "object") continue;
      const sender = id(one.sender?.id);
      const recipient = id(one.recipient?.id);
      const messageId = text(message.mid, 300);
      const sentAt = metaTime(one.timestamp);
      if (!sender || !recipient || !messageId || !sentAt) continue;
      const fromBusiness: boolean = message.is_echo === true || sender === accountId;
      const participantId: string = fromBusiness ? recipient : sender;
      if (participantId === accountId) continue;
      const unsent = message.is_deleted === true;
      messages.push({
        platform,
        accountId,
        participantId,
        messageId,
        fromBusiness,
        sentAt,
        body: unsent ? null : text(message.text, MAX_BODY),
        attachments: unsent ? [] : webhookAttachments(message.attachments),
        unsent,
      });
    }
  }
  return messages;
}

export type ParsedConversation = {
  metaConversationId: string;
  participantId: string;
  name: string | null;
  username: string | null;
  updatedAt: string | null;
  messages: IncomingMessage[];
};

type GraphPerson = { id?: unknown; name?: unknown; username?: unknown };

/**
 * One entry from GET /{page}/conversations (with participants and
 * messages): the other person, and its messages. Null when the other person
 * can't be told apart from the business.
 */
export function parseConversation(entry: unknown, platform: SocialPlatform, accounts: MessagingAccounts): ParsedConversation | null {
  const item = (entry ?? {}) as { id?: unknown; updated_time?: unknown; participants?: { data?: unknown }; messages?: { data?: unknown } };
  const conversationId = text(item.id, 300);
  const accountId = platform === "facebook" ? accounts.pageId : accounts.instagramId;
  if (!conversationId || !accountId) return null;
  const businessUsername = (accounts.instagramUsername ?? "").toLowerCase();
  const isBusiness = (person: GraphPerson) =>
    person.id === accountId || (platform === "instagram" && businessUsername !== "" && typeof person.username === "string" && person.username.toLowerCase() === businessUsername);
  const people = Array.isArray(item.participants?.data) ? (item.participants.data as GraphPerson[]) : [];
  const other = people.find((person) => id(person.id) && !isBusiness(person));
  if (!other) return null;
  const participantId = id(other.id)!;
  const messages: IncomingMessage[] = [];
  const data = Array.isArray(item.messages?.data) ? (item.messages.data as unknown[]) : [];
  for (const raw of data.slice(0, 200)) {
    const message = (raw ?? {}) as { id?: unknown; created_time?: unknown; from?: GraphPerson; message?: unknown; attachments?: unknown };
    const messageId = text(message.id, 300);
    const sentAt = metaTime(message.created_time);
    if (!messageId || !sentAt) continue;
    const from = message.from ?? {};
    messages.push({
      platform,
      accountId,
      participantId,
      messageId,
      // Anyone but the other person is the business (its Page, account or a person answering for it).
      fromBusiness: from.id !== participantId,
      sentAt,
      body: text(message.message, MAX_BODY),
      attachments: graphAttachments(message.attachments),
      unsent: false,
    });
  }
  return {
    metaConversationId: conversationId,
    participantId,
    name: text(other.name, 200),
    username: text(other.username, 100),
    updatedAt: metaTime(item.updated_time),
    messages,
  };
}

/** The fields asked for when reading conversations: the people, and each conversation's latest messages (Instagram only gives the latest 20). */
export const CONVERSATION_FIELDS = "id,updated_time,participants,messages.limit(20){id,created_time,from,message,attachments}";
