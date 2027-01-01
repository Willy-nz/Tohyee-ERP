/**
 * Which reviews are worth posting, and the words to quote (MKT43). A
 * suggestion: plain counting, no AI, and always the customer's exact words.
 * Browser-safe.
 */
import { samePerson } from "@/lib/marketing/piece-match";

/** Letters and digits only, so curly or straight quotes, spaces and emoji don't make the same words look new. */
export const wordsKey = (words: string) => words.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "") || words.trim();
/** From this many letters, two people don't say the same thing by chance. */
export const LONG_WORDS = 40;

/** `who`: the name as it's written. `no`: they've said no to sharing it. */
export type KnownReview = { key: string; who: string; reviewId: string | null; no?: boolean };

const letters = (name: string) => name.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const noName = (name: string) => ["", "anonymous", "anon"].includes(letters(name));
/** "Ada" and "Ada B." can be the same person, and no name can be anyone. */
const couldBe = (a: string, b: string) => noName(a) || noName(b) || samePerson(a, b) || samePerson(b, a);

/**
 * The review already here with the same words, or -1 (MKT42). Long words are
 * the same whoever is named. Short ones ("Love it!") are when the names match,
 * or could be the same person and one was brought in by hand (`byHand`: this
 * one is). Someone who said no is matched first, and always when it could be
 * them, so their no is never lost to a second copy.
 */
export function findSameReview(known: readonly KnownReview[], keys: readonly string[], who: string, byHand = false): number {
  const words = (each: KnownReview) => keys.includes(each.key);
  const named = (each: KnownReview) => letters(each.who) === letters(who);
  const maybe = (each: KnownReview) => each.key.length >= LONG_WORDS || named(each) || ((byHand || !each.reviewId || each.no === true) && couldBe(each.who, who));
  const tries: Array<(each: KnownReview) => boolean> = [(each) => !each.reviewId && named(each), (each) => !each.reviewId && each.no === true && maybe(each), (each) => !each.reviewId && maybe(each), maybe];
  for (const fits of tries) {
    const at = known.findIndex((each) => words(each) && fits(each));
    if (at >= 0) return at;
  }
  return -1;
}

const FEELING = /\b(love[ds]?|loving|adore[ds]?|cried|crying|cry|tears?|teary|sobbed|happy|happier|happiest|joy|thrilled|delighted|stunned|amazed|amazing|beautiful(?:ly)?|gorgeous|stunning|special|precious|treasure[ds]?|cherish(?:ed)?|meaningful|sentimental|emotional|touched|grateful|thankful|comfort(?:ing|ed)?|proud|perfect|obsessed|speechless|heart|blown away)\b|[❤♥💕💖💗💓💞💘💙💚💛💜🤍🖤🤎🧡😍🥰🥹😭😢🥲]/iu;
/** "Not happy" isn't a good feeling; "couldn't be happier" is. */
const NOT_FEELING = /\b(?:not|never|wasn['’]?t|isn['’]?t|aren['’]?t|weren['’]?t|didn['’]?t|don['’]?t|doesn['’]?t)\s+(?:\w+\s+)?(?:love|happy|special|perfect|beautiful|thrilled|amazing)\b/iu;
const WORRY = /\b(worr(?:y|ied|ying)|nervous|unsure|hesita(?:nt|ted|te)|sceptical|skeptical|doubt(?:s|ed|ful)?|scared|anxious|(?:wasn|weren)['’]?t sure|not sure|easy|easier|easily|simple|straightforward|fits?|fitted|(?:in|on|right on) time|quick(?:ly)?|fast|worth (?:it|every|the)|exceeded|better than|well made|good quality|great quality|high quality|sturdy|lasted|held up|communicat\w+|kept me (?:updated|informed)|answered)\b/iu;
const DETAIL = /\d|\b(?:two|three|four|five|six|seven|eight|nine|ten|first|second|mum|mom|dad|nana|nan|grandma|grandad|sister|brother|daughter|son|wife|husband|partner|friend|baby|dog|cat|puppy|pup|kitten|horse|birthday|anniversary|wedding|christmas|every day|everyday)\b/iu;
const NOT_NAMES = new Set(
  "january february march april may june july august september october november december monday tuesday wednesday thursday friday saturday sunday christmas easter mother mothers father fathers day valentines new zealand nz australia australian kiwi instagram facebook google shopify post courier mum mom dad nana nan grandma grandad it that here there what let he she who how where when why everything the this these those they we you my our your his her and but so if as at in on of to for from with thank thanks highly would will can very just such love absolutely beautiful amazing perfect customer service god lord".split(" "),
);
const words = (text: string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** The first pet or person named: a capital in the middle of a sentence, or a "Biscuit's". Not the shop's own name or the product's. */
export function nameIn(body: string, ours: string): string | null {
  const all = body.match(/\p{L}+/gu) ?? [];
  const capitals = all.filter((word) => /^\p{Lu}\p{Ll}/u.test(word)).length;
  // Written In Capitals Like This says nothing.
  if (all.length >= 4 && capitals / all.length > 0.5) return null;
  const skip = new Set([...NOT_NAMES, ...words(ours)]);
  for (const found of body.matchAll(/(?<![\p{L}\p{N}'’])(\p{Lu}\p{Ll}+)(['’]s)?(?![\p{L}\p{N}])/gu)) {
    if (skip.has(found[1].toLowerCase())) continue;
    const before = body.slice(0, found.index);
    const starts = !/[\p{L}\p{N},;:'’"“”()&-]\s*$/u.test(before) || /\n\s*$/.test(before);
    if (!starts || found[2]) return found[1];
  }
  return null;
}

type Signals = { name: string | null; detail: boolean; feeling: boolean; worry: boolean };
const signals = (text: string, ours: string): Signals => ({ name: nameIn(text, ours), detail: DETAIL.test(text), feeling: FEELING.test(text) && !NOT_FEELING.test(text), worry: WORRY.test(text) });
const points = ({ name, detail, feeling, worry }: Signals) => (name ? 2 : 0) + (detail ? 1 : 0) + (feeling ? 2 : 0) + (worry ? 2 : 0);

export type ReviewToScore = { body: string; stars: number | null; saidOn: string | null; /** The product's name. */ product: string };
export type ReviewScore = { score: number; strong: boolean; /** Why, in a few words. */ why: string[]; /** The best sentence or two, as they wrote it. */ quote: string };

export const STRONG_FROM = 6;
const RECENT_DAYS = 90;
const PHONE = { least: 60, most: 400 };
const QUOTE = { least: 20, most: 180 };

/** Pieces of the words, cut only at the ends of sentences and lines, so each is exactly theirs. */
function sentences(body: string): Array<{ from: number; to: number }> {
  return [...new Intl.Segmenter("en", { granularity: "sentence" }).segment(body)].map(({ index, segment }) => ({ from: index, to: index + segment.length })).filter(({ from, to }) => /[\p{L}\p{N}]/u.test(body.slice(from, to)));
}

/** The best sentence, or two side by side, to quote. All of it when it's short. */
export function bestQuote(body: string, ours = ""): string {
  const all = body.trim();
  const parts = sentences(all);
  if (all.length <= QUOTE.most && parts.length <= 2 && !all.includes("\n")) return all;
  const choices = parts.flatMap((part, at) => {
    const one = all.slice(part.from, part.to).trim();
    const next = parts[at + 1];
    const two = next ? all.slice(part.from, next.to).trim() : "";
    return [one, two].filter((text) => text && (text === one || !text.includes("\n")));
  });
  const ranked = choices
    .map((text, at) => ({ text, at, fits: text.length >= QUOTE.least && text.length <= QUOTE.most, score: points(signals(text, ours)) }))
    // The one that says most, then the shorter, then the earlier.
    .sort((a, b) => Number(b.fits) - Number(a.fits) || b.score - a.score || a.text.length - b.text.length || a.at - b.at);
  return ranked[0]?.text ?? all;
}

/** How good a review is to post, out of 10 (MKT43). Three stars or fewer is never strong. */
export function scoreReview({ body, stars, saidOn, product }: ReviewToScore, today: string, shopName = ""): ReviewScore {
  const ours = `${product} ${shopName}`;
  const found = signals(body, ours);
  const length = body.length >= PHONE.least && body.length <= PHONE.most;
  const age = saidOn ? (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${saidOn}T00:00:00Z`)) / 86_400_000 : null;
  const recent = age !== null && age <= RECENT_DAYS;
  const score = points(found) + (length ? 1 : 0) + (recent ? 1 : 0) + (stars === 5 ? 1 : 0);
  const why = [
    found.name ? `Names ${found.name}` : null,
    found.feeling ? "Says how it felt" : null,
    found.worry ? "Answers a worry" : null,
    found.detail && !found.name ? "Has a detail" : null,
    length ? "Good length" : null,
    recent ? "Recent" : null,
    stars === 5 ? "5 stars" : null,
  ].filter((each) => each !== null);
  return { score, strong: score >= STRONG_FROM && (stars === null || stars >= 4), why: why.slice(0, 3), quote: bestQuote(body, ours) };
}
