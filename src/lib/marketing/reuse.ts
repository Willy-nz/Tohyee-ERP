import { listTables } from "@/lib/analytics/engine";
import { todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";
import { captionLimit, type PostType } from "@/lib/marketing/content-rules";
import { analyticsOn } from "@/lib/marketing/figures";
import { lockMadeFrom, madeFrom, type MadeLink, sameIdea } from "@/lib/marketing/made-from";
import { readMatchedCards } from "@/lib/marketing/post-results";
import { getPost, type Post, savePost } from "@/lib/marketing/posts";
import { AGAIN_CHANNELS, AGAIN_MONTHS, type AgainMonths, compareTrials, LATER_NOTE, laterDay, MOST_TRIALS, sameHook, tooLongFor } from "@/lib/marketing/reuse-rules";
import { requireString } from "@/lib/validation";

/** Using a post again: put elsewhere, another go later, and other hooks for a reel (MKT40, MKT41). */

export type Trial = MadeLink & { views: number | null; compared: string | null };
export type Again = {
  from: MadeLink | null;
  made: MadeLink[];
  /** Each other place, and the post that's there already. */
  channels: Array<{ type: PostType; post: MadeLink | null }>;
  later: Array<{ months: AgainMonths; day: string; post: MadeLink | null }>;
  /** The reel and its other hooks, once there are any. */
  trials: Trial[];
  /** How many more hooks it can have; 0 for anything but a reel. */
  trialsLeft: number;
};

/** A later go is known by this, so moving its day doesn't lose track of it. */
const laterKey = (id: string, months: number) => `again:later:${id}:${months}`;
const toLink = (post: Post): MadeLink => ({ id: post.id, title: post.title, type: post.type, status: post.status, hook: post.hook, madeAs: post.madeAs, day: post.postedOn ?? post.plannedOn });

/** The reel a trial belongs to, or the post itself. */
const reelOf = (tx: OrgTx, post: Post) => (post.madeAs === "trial" && post.madeFromId ? getPost(tx, post.madeFromId) : Promise.resolve(post));

async function laterGoes(tx: OrgTx, post: Post): Promise<Again["later"]> {
  const there = await madeFrom(tx, post.id, "later");
  const keyed = await tx.query<{ id: string; key: string }>("select id::text, operation_key as key from marketing_posts where made_from_id = $1 and operation_key = any($2)", [post.id, AGAIN_MONTHS.map((months) => laterKey(post.id, months))]);
  const today = todayIsoDate();
  return AGAIN_MONTHS.map((months) => {
    const day = laterDay(post, months, today);
    const known = keyed.rows.find((row) => row.key === laterKey(post.id, months))?.id;
    return { months, day, post: there.find((one) => one.id === known) ?? there.find((one) => one.day === day) ?? null };
  });
}

type Context = { organisationId: string; on: boolean; again: Omit<Again, "trials">; trials: Post[] };

/** What it shows that's in the books' side, inside the transaction. */
export async function againContext(tx: OrgTx, idInput: unknown): Promise<Context> {
  const post = await getPost(tx, idInput);
  const reel = await reelOf(tx, post);
  const trialLinks = reel.type === "reel" ? await madeFrom(tx, reel.id, "trial") : [];
  const trials: Post[] = [];
  for (const link of trialLinks) trials.push(await getPost(tx, link.id));
  const same = await sameIdea(tx, post.id);
  return {
    organisationId: tx.organisationId,
    on: await analyticsOn(tx),
    trials: trials.length ? [reel, ...trials] : [],
    again: {
      from: post.madeFromId ? toLink(await getPost(tx, post.madeFromId)) : null,
      made: await madeFrom(tx, post.id),
      channels: AGAIN_CHANNELS.filter((type) => type !== post.type).map((type) => ({ type, post: same.find((one) => one.type === type) ?? null })),
      later: await laterGoes(tx, post),
      trialsLeft: reel.type === "reel" ? Math.max(0, MOST_TRIALS - trials.length) : 0,
    },
  };
}

/** Adds each trial's views from Analytics. Outside any transaction. */
export async function readAgain({ organisationId, on, again, trials }: Context): Promise<Again> {
  const matched = on && trials.some((post) => post.instagramId) && (await listTables(organisationId)).has("meta_instagram_posts") ? await readMatchedCards(organisationId, trials, "0001-01-01") : [];
  const rows = trials.map((post) => ({ ...toLink(post), views: matched.find((card) => card.cardId === post.id)?.views ?? null, postedOn: post.postedOn }));
  const compared = compareTrials(rows, todayIsoDate());
  return { ...again, trials: rows.map(({ postedOn, ...row }) => (void postedOn, { ...row, compared: compared[row.id] ?? null })) };
}

/** The clip and picture come too, and so does needing a person's check: a copy of an AI's unchecked words is unchecked. */
async function bringAlong(tx: OrgTx, from: Post, made: Post): Promise<Post> {
  const clip = made.type === "reel" || made.type === "story" || made.type === "tiktok";
  await tx.query(
    `update marketing_posts set video_id = case when $3 then f.video_id end, video_name = case when $3 then f.video_name end, cover_id = f.cover_id, cover_name = f.cover_name, made_by_ai = $4
       from (select video_id, video_name, cover_id, cover_name from marketing_posts where id = $2) f where marketing_posts.id = $1`,
    [made.id, from.id, clip, from.toCheck],
  );
  return getPost(tx, made.id);
}

const listOf = <T>(input: unknown, name: string, allowed: readonly T[]): T[] => {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input) || input.some((entry) => !allowed.includes(entry as T))) throw new ValidationError(`${name} must be a list of: ${allowed.join(", ")}.`);
  return [...new Set(input as T[])];
};

/** Its note, which may say to ask a customer first. Left alone if there's no room to add to it. */
const laterNote = (note: string) => (!note || note.startsWith(LATER_NOTE) ? note || LATER_NOTE : note.length + LATER_NOTE.length + 2 <= 2000 ? `${LATER_NOTE}\n\n${note}` : note);

/** Makes what's asked for, all or none. What's there already is in `already` and left as it is. */
export async function makeAgain(tx: OrgTx, idInput: unknown, input: Record<string, unknown>): Promise<{ made: MadeLink[]; already: MadeLink[] }> {
  const channels = listOf<PostType>(input.channels, "channels", AGAIN_CHANNELS);
  const months = listOf<AgainMonths>(input.months, "months", AGAIN_MONTHS);
  const hook = input.hook == null ? null : requireString(input.hook, "The hook", { maxLength: 1000 });
  if (!channels.length && !months.length && hook === null) throw new ValidationError("Choose at least one.");
  await lockMadeFrom(tx);
  const post = await getPost(tx, idInput);
  const made: MadeLink[] = [];
  const already: MadeLink[] = [];
  const words = { title: post.title, hook: post.hook, caption: post.caption, slides: post.slides, job: post.job, socialProof: post.socialProof, ideaId: post.ideaId };
  const status = post.hook || post.caption || post.slides ? "drafted" : "idea";

  if (channels.length) {
    const same = await sameIdea(tx, post.id);
    for (const type of channels) {
      const there = same.find((one) => one.type === type);
      if (there) {
        already.push(there);
        continue;
      }
      if (post.caption.length > captionLimit(type)) throw new ValidationError(tooLongFor(type, captionLimit(type)));
      made.push(toLink(await bringAlong(tx, post, await savePost(tx, null, { ...words, type, status, note: post.note, campaignId: post.campaignId, madeFromId: post.id, madeAs: "channel" }))));
    }
  }
  if (months.length) {
    for (const wanted of months) {
      const go = (await laterGoes(tx, post)).find((one) => one.months === wanted)!;
      if (go.post) already.push(go.post);
      else
        made.push(
          toLink(
            await bringAlong(
              tx,
              post,
              await savePost(tx, null, { ...words, type: post.type, status: "idea", plannedOn: go.day, note: laterNote(post.note), madeFromId: post.id, madeAs: "later" }, null, laterKey(post.id, wanted)),
            ),
          ),
        );
    }
  }
  if (hook !== null) {
    const reel = await reelOf(tx, post);
    const there = [toLink(reel), ...(await madeFrom(tx, reel.id, "trial"))].find((one) => sameHook(one.hook, hook));
    if (there) already.push(there);
    else
      made.push(
        toLink(
          await bringAlong(
            tx,
            reel,
            await savePost(tx, null, { ...words, title: reel.title, caption: reel.caption, slides: reel.slides, job: reel.job, socialProof: reel.socialProof, ideaId: reel.ideaId, type: reel.type, hook, note: reel.note, status: "drafted", campaignId: reel.campaignId, trial: true, madeFromId: reel.id, madeAs: "trial" }),
          ),
        ),
      );
  }
  return { made, already };
}
