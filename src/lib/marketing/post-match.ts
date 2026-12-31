import type { PostStatus, PostType } from "@/lib/marketing/content-rules";

/**
 * Which Instagram post a card became (MKT24), from how alike the captions are
 * and the day. Pure. A match is only sure when nothing else comes close:
 * anything less is for a person to say.
 */

export type MatchCard = {
  id: string;
  type: PostType;
  status: PostStatus;
  caption: string;
  plannedOn: string | null;
  /** The day the card was made: a post from before then is never a sure match, as its words may be being used again. */
  madeOn: string;
  /** Posts a person said aren't this card. */
  not: string[];
};
export type MatchPost = { id: string; type: PostType; postedOn: string; caption: string; /** Only the start of the caption was kept. */ cut: boolean };
export type Match = { cardId: string; postId: string; sure: boolean };

/** The kinds Instagram's figures are loaded for; stories and emails are marked posted by a person. */
export const MATCHED_TYPES: readonly PostType[] = ["reel", "carousel", "photo"];
/** This alike, and a sure match if the day fits too. High, as two products' posts can share all but a few words. */
const SURE_LIKE = 0.9;
/** This alike, and worth asking about. */
const ASK_LIKE = 0.5;
/** Fewer words than this ("New today") could be any post. */
const ENOUGH_WORDS = 5;
/** How many days from its planned day a post can go up and still be a sure match. */
const NEAR_DAYS = 7;
/** Another post or card this close in likeness makes it a question. */
const LEAD = 0.15;

/** A caption's words: no hashtags (often added on the phone), punctuation, emoji or line breaks. Only-hashtag captions keep them. */
export function captionWords(caption: string): string[] {
  const words = (text: string) => text.normalize("NFKC").toLowerCase().replace(/['’]/g, "").match(/[\p{L}\p{N}]+/gu) ?? [];
  const plain = words(caption.replace(/#[\p{L}\p{N}_]+/gu, " "));
  return plain.length ? plain : words(caption);
}

/** How alike two captions are, 0 to 1: the words they share, counted as often as they're used. `cut`: only the start of `theirs` was kept. */
export function likeness(ours: string[], theirs: string[], cut = false): number {
  const mine = cut ? ours.slice(0, theirs.length) : ours;
  if (!mine.length || !theirs.length) return 0;
  const left = new Map<string, number>();
  for (const word of mine) left.set(word, (left.get(word) ?? 0) + 1);
  let shared = 0;
  for (const word of theirs) {
    const count = left.get(word) ?? 0;
    if (count) {
      shared += 1;
      left.set(word, count - 1);
    }
  }
  return (2 * shared) / (mine.length + theirs.length);
}

const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / 86_400_000;

type Pair = { card: MatchCard; post: MatchPost; like: number; gap: number; good: boolean };

/**
 * One card to one post at most, both ways. `posts` are those no card has yet,
 * `cards` those with no post. Sure ones first; what's left is suggested, best first.
 */
export function matchPosts(cards: MatchCard[], posts: MatchPost[]): Match[] {
  const theirs = new Map(posts.map((post) => [post.id, captionWords(post.caption)]));
  const pairs: Pair[] = [];
  for (const card of cards) {
    if (!MATCHED_TYPES.includes(card.type)) continue;
    const ours = captionWords(card.caption);
    for (const post of posts) {
      if (post.type !== card.type || card.not.includes(post.id)) continue;
      const gap = card.plannedOn ? Math.abs(dayNumber(post.postedOn) - dayNumber(card.plannedOn)) : Number.POSITIVE_INFINITY;
      const words = theirs.get(post.id)!;
      const like = likeness(ours, words, post.cut);
      // With no planned day, the words alone have to do.
      const dayFits = card.plannedOn ? gap <= NEAR_DAYS : true;
      const good = like >= SURE_LIKE && dayFits && Math.min(ours.length, words.length) >= ENOUGH_WORDS && post.postedOn >= card.madeOn;
      // Rewritten on the phone, it can still be the one planned for that day.
      if (good || like >= ASK_LIKE || gap <= 1) pairs.push({ card, post, like, gap, good });
    }
  }
  pairs.sort((a, b) => Number(b.good) - Number(a.good) || b.like - a.like || a.gap - b.gap || b.post.postedOn.localeCompare(a.post.postedOn) || a.card.id.localeCompare(b.card.id) || a.post.id.localeCompare(b.post.id));
  /** Another good match for the same card or post, about as alike and about as near in days. */
  const rivalled = (pair: Pair) =>
    pairs.some((other) => other !== pair && other.good && (other.card === pair.card || other.post === pair.post) && other.like > pair.like - LEAD && (pair.gap === Number.POSITIVE_INFINITY || other.gap === Number.POSITIVE_INFINITY || other.gap <= pair.gap + 1));
  const cardsDone = new Set<string>();
  const postsDone = new Set<string>();
  const found: Match[] = [];
  const take = (pair: Pair, sure: boolean) => {
    if (cardsDone.has(pair.card.id) || postsDone.has(pair.post.id)) return;
    cardsDone.add(pair.card.id);
    postsDone.add(pair.post.id);
    found.push({ cardId: pair.card.id, postId: pair.post.id, sure });
  };
  for (const pair of pairs) if (pair.good && !rivalled(pair)) take(pair, true);
  for (const pair of pairs) take(pair, false);
  return found;
}
