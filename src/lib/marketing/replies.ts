import type { OrgTx } from "@/lib/db/org-transaction";
import { crmEnabled } from "@/lib/organisations/crm-switch";
import { requireMarketing } from "@/lib/organisations/marketing-switch";
import { seesMessages, type WhoSees } from "@/lib/social/service";

/**
 * Who to reply to (MKT35): Instagram and Facebook conversations where a
 * customer wrote last, the longest wait first. Only for the people the CRM
 * shows its messages to (SM3); anyone else gets none. What customers wrote is
 * text to show, nothing more.
 */
export type WaitingReply = { conversationId: string; platform: "instagram" | "facebook"; name: string; words: string; since: string; /** When they last wrote. */ last: string };
export type WaitingReplies = { replies: WaitingReply[]; more: number };

/** More than are shown, for when some need no reply. */
const MOST = 30;
/** After this long it's history rather than something to answer. */
export const REPLY_DAYS = 14;

export async function listWaitingReplies(tx: OrgTx, now = new Date()): Promise<WaitingReplies> {
  await requireMarketing(tx);
  const nothing = { replies: [], more: 0 };
  if (!(await crmEnabled(tx))) return nothing;
  const settings = (await tx.query<{ who: WhoSees }>("select who_sees as who from social_message_settings where id = true")).rows[0];
  if (!seesMessages(tx.actor.role, settings?.who ?? "admins")) return nothing;
  // A message taken back is as if it wasn't sent. The wait is from the first one not answered, not counting any too old to be.
  const { rows } = await tx.query<{ id: string; platform: WaitingReply["platform"]; name: string; words: string; since: Date; last: Date; total: number }>(
    `with said as (select conversation_id, from_business, sent_at, id, body, jsonb_array_length(attachments) as files from social_messages where unsent_at is null),
          answered as (select conversation_id, max(sent_at) as at from said where from_business group by conversation_id)
     select c.id, c.platform, coalesce(c.participant_name, '@' || c.participant_username, 'Someone') as name, coalesce(left(l.body, 140), case when l.files > 0 then 'Sent a photo or file' else '' end) as words,
            f.since, l.sent_at as last, count(*) over ()::int as total
       from social_conversations c
       join lateral (select * from said s where s.conversation_id = c.id order by s.sent_at desc, s.id desc limit 1) l on not l.from_business and l.sent_at > $1
       left join answered a on a.conversation_id = c.id
       join lateral (select min(s.sent_at) as since from said s where s.conversation_id = c.id and not s.from_business and s.sent_at > $1 and (a.at is null or s.sent_at >= a.at)) f on true
      order by f.since, c.id limit ${MOST}`,
    [new Date(now.getTime() - REPLY_DAYS * 86_400_000)],
  );
  return { replies: rows.map(({ id, platform, name, words, since, last }) => ({ conversationId: id, platform, name, words, since: new Date(since).toISOString(), last: new Date(last).toISOString() })), more: (rows[0]?.total ?? 0) - rows.length };
}
