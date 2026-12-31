import { todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import type { RecentCaption } from "@/lib/marketing/caption-checks";
import type { PostStatus, PostType } from "@/lib/marketing/content-rules";
import { requireMarketing } from "@/lib/organisations/marketing-switch";
import { optionalId } from "@/lib/validation";

/** Captions of the posts nearest today, within about three months, for noticing a phrase used twice (MKT22). */
export async function listRecentCaptions(tx: OrgTx, exceptInput: unknown = null): Promise<RecentCaption[]> {
  await requireMarketing(tx);
  return (
    await tx.query<RecentCaption>(
      `select near.id::text, near.title, near.caption from (select id, title, caption, abs(coalesce(posted_on, planned_on, created_at::date) - $2::date) as away from marketing_posts where caption <> '' and ($1::bigint is null or id <> $1)) near
       where near.away <= 92 order by near.away, near.id desc limit 60`,
      [optionalId(exceptInput, "except"), todayIsoDate()],
    )
  ).rows;
}

export type VoiceEdit = { postId: string; title: string; type: PostType; status: PostStatus; approved: boolean; aiFirstDraft: string; finalCaption: string };

/** Posts whose caption isn't what the AI first wrote (MKT23): the ones a person marked ready or put up first, then the newest. */
export async function listVoiceEdits(tx: OrgTx, limit: number): Promise<VoiceEdit[]> {
  await requireMarketing(tx);
  return (
    await tx.query<VoiceEdit>(
      `select p.id::text as "postId", title, type, status, status in ('ready', 'scheduled', 'posted') as approved, first_draft as "aiFirstDraft", caption as "finalCaption"
       from marketing_posts p where caption <> '' and btrim(first_draft, E' \\n\\r\\t') <> btrim(caption, E' \\n\\r\\t')
       order by approved desc, coalesce(posted_on, planned_on, created_at::date) desc, p.id desc limit $1`,
      [limit],
    )
  ).rows;
}
