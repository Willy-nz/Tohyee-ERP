import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, ValidationError } from "@/lib/errors";
import { type MadeAs, POST_TYPE_WORDS, type PostStatus, type PostType } from "@/lib/marketing/content-rules";
import { MOST_TRIALS, sameHook } from "@/lib/marketing/reuse-rules";

/** Which posts were made from which (MKT40, MKT41). Used by posts.ts, so it only reads rows. */

export type MadeLink = { id: string; title: string; type: PostType; status: PostStatus; hook: string; madeAs: MadeAs | null; day: string | null };
const LINK = `p.id::text, p.title, p.type, p.status, p.hook, p.made_as as "madeAs", coalesce(p.posted_on, p.planned_on)::text as day`;

/** One at a time, so two presses can't both find nothing there. */
export const lockMadeFrom = (tx: OrgTx) => tx.query("select pg_advisory_xact_lock(hashtext('marketing_post_again'))");

/** Everywhere the same idea already is: up through what it was put elsewhere from, then back down. Includes the post itself. */
export async function sameIdea(tx: OrgTx, id: string): Promise<MadeLink[]> {
  return (
    await tx.query<MadeLink>(
      `with recursive up as (
         select id, made_from_id, made_as from marketing_posts where id = $1
         union select p.id, p.made_from_id, p.made_as from marketing_posts p join up on up.made_as = 'channel' and p.id = up.made_from_id
       ), down as (
         select id from up union select p.id from marketing_posts p join down on p.made_from_id = down.id and p.made_as = 'channel'
       ) select ${LINK} from marketing_posts p join down on down.id = p.id order by p.id`,
      [id],
    )
  ).rows;
}

export async function madeFrom(tx: OrgTx, id: string, as: MadeAs | null = null): Promise<MadeLink[]> {
  return (await tx.query<MadeLink>(`select ${LINK} from marketing_posts p where p.made_from_id = $1 and ($2::text is null or p.made_as = $2) order by day nulls last, p.id`, [id, as])).rows;
}

/** Whoever makes it: nothing twice, and only what makes sense. `id` is null for a new one. */
export async function checkMadeFrom(tx: OrgTx, made: { id: string | null; from: { id: string; type: PostType; madeAs: MadeAs | null }; type: PostType; madeAs: MadeAs; hook: string; plannedOn: string | null }): Promise<void> {
  const { from, type, madeAs, hook, plannedOn } = made;
  await lockMadeFrom(tx);
  const above = await tx.query<{ id: string }>(
    "with recursive up as (select id, made_from_id from marketing_posts where id = $1 union select p.id, p.made_from_id from marketing_posts p join up on p.id = up.made_from_id) select id::text from up",
    [from.id],
  );
  if (made.id && above.rows.some((row) => row.id === made.id)) throw new ValidationError("A post can't be made from itself.");
  const there = (found: MadeLink | undefined) => {
    if (found && found.id !== made.id) throw new ConflictError(`That's there already: "${found.title}" (post ${found.id}). Change that one.`);
  };
  if (madeAs === "channel") return there((await sameIdea(tx, from.id)).find((post) => post.type === type));
  if (madeAs === "later") return there(plannedOn === null ? undefined : (await madeFrom(tx, from.id, "later")).find((post) => post.day === plannedOn));
  if (from.type !== "reel" || type !== "reel") throw new ValidationError(`Only a reel can have trials. This is a ${POST_TYPE_WORDS[from.type === "reel" ? type : from.type].toLowerCase()}.`);
  if (from.madeAs === "trial") throw new ValidationError("That's a trial itself. Make it from the reel it's a trial of.");
  const trials = (await madeFrom(tx, from.id, "trial")).filter((post) => post.id !== made.id);
  there(trials.find((post) => hook.trim() && sameHook(post.hook, hook)));
  if (trials.length >= MOST_TRIALS) throw new ConflictError(`${MOST_TRIALS} other hooks is the most for one reel.`);
}
