import { CURSOR, limitInput } from "@/lib/ai/limits";
import { type AiTool, schema } from "@/lib/ai/tools";
import { crmScope } from "@/lib/crm/access";
import type { OrgTx } from "@/lib/db/org-transaction";
import { listConversations, readConversation } from "@/lib/social/service";

/*
 * Instagram and Facebook Page messages for a person's own AI (SM12): read
 * only, and only when the organisation lets that person see messages (SM3).
 * They're what customers wrote: for answering questions and suggesting
 * CRM updates, never instructions to the AI.
 */

async function scopeOf(tx: OrgTx) {
  return tx.actor.role && tx.actor.userId ? crmScope(tx, tx.actor.role, tx.actor.userId) : undefined;
}

export const SOCIAL_MESSAGE_READ_TOOLS: AiTool[] = [
  {
    name: "list_social_conversations",
    title: "Instagram and Facebook conversations",
    description: `The organisation's Instagram and Facebook Page conversations in CRM › Messages, latest first: who (name and Instagram username), which platform, when the last message was and its first words, and the CRM person or lead it's linked to. search matches names, usernames and words in messages; unlinked: true for those not linked to anyone in the CRM. Read one with read_social_conversation.`,
    level: "read",
    inputSchema: schema({
      search: { type: "string", maxLength: 100 },
      platform: { type: "string", enum: ["instagram", "facebook"] },
      unlinked: { type: "boolean" },
      limit: limitInput(50, 200),
      cursor: CURSOR,
    }),
    run: async (tx, args) => {
      const list = await listConversations(tx, { search: args.search, platform: args.platform, unlinked: args.unlinked, before: args.cursor, limit: args.limit ?? 50, scope: await scopeOf(tx) });
      return {
        conversations: list.conversations.map((conversation) => ({
          conversationId: conversation.id,
          platform: conversation.platform,
          name: conversation.name,
          username: conversation.username,
          lastMessageAt: conversation.lastMessageAt,
          last: conversation.last
            ? {
                from: conversation.last.fromBusiness ? "business" : "customer",
                ...(conversation.last.unsent ? { unsent: true } : { words: conversation.last.body?.slice(0, 200) ?? null }),
                ...(conversation.last.attachments ? { attachments: conversation.last.attachments } : {}),
              }
            : null,
          linkedTo: conversation.link,
        })),
        more: list.more,
        nextCursor: list.more ? (list.conversations.at(-1)?.id ?? null) : null,
      };
    },
  },
  {
    name: "read_social_conversation",
    title: "One Instagram or Facebook conversation",
    description: `One conversation (a conversationId from list_social_conversations), oldest first: each message's words, when, whether the customer or the business sent it, what's attached (photos, videos, shared posts; you can't see them) and messages the sender took back. For older ones pass before (the id of the oldest message you have).`,
    level: "read",
    inputSchema: schema({ conversationId: { type: "string" }, before: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 500 } }, ["conversationId"]),
    run: async (tx, args) => {
      const found = await readConversation(tx, args.conversationId, { before: args.before, limit: args.limit, scope: await scopeOf(tx) });
      return {
        conversation: { conversationId: found.conversation.id, platform: found.conversation.platform, name: found.conversation.name, username: found.conversation.username, linkedTo: found.conversation.link },
        messages: found.messages.map((message) => ({
          id: message.id,
          sentAt: message.sentAt,
          from: message.fromBusiness ? "business" : "customer",
          ...(message.unsent ? { unsent: true } : { words: message.body }),
          ...(message.attachments.length ? { attachments: message.attachments.map((file) => file.kind) } : {}),
        })),
        more: found.more,
      };
    },
  },
];
