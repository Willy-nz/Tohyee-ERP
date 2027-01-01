import { boundedLimit, CURSOR, limitInput } from "@/lib/ai/limits";
import { type AiTool, schema, type ToolContext } from "@/lib/ai/tools";
import { roleAtLeast } from "@/lib/auth/roles";
import { ForbiddenError, ValidationError } from "@/lib/errors";
import { IDEA_KINDS, PERMISSIONS } from "@/lib/marketing/content-rules";
import { HOOK_LIMIT, IDEA_LIMITS, MAX_TAGS } from "@/lib/marketing/idea-rules";
import { changeIdea, getIdea, type Idea, importIdeas, listIdeas } from "@/lib/marketing/ideas";
import { getReadyToShare, type ReadyReview } from "@/lib/marketing/ready-to-share";
import { checkReviews, type ScoredIdea } from "@/lib/marketing/reviews";

/*
 * Ideas for a person's own AI (MKT25, MKT26). Customers' words and saved posts
 * are other people's: the list is marked so (outside-text.ts), and the other
 * tools here answer without repeating them.
 */

function canChange(context: ToolContext) {
  if (!roleAtLeast(context.role, "bookkeeper")) throw new ForbiddenError("Changing Marketing is for bookkeepers and up, as in Tohyee.");
}
const MOST = 50;
const WHERE = "Marketing › Ideas";
const KIND = { type: "string", enum: [...IDEA_KINDS], description: "hook: an opening line. words: what a customer said, word for word. save: someone else's post, kept for the idea in it." } as const;
const TEXT = (maxLength: number, description: string) => ({ type: "string", maxLength, description });
const FIELDS = {
  category: TEXT(IDEA_LIMITS.category, "hook: its category. words: the worry or wish it speaks to. save: the collection it was saved in. Use one there already where it fits."),
  tags: { type: "array", maxItems: MAX_TAGS, items: { type: "string", maxLength: 100 }, description: "words: the product and what it's made of. All of them: replaces the ones there." },
  suits: TEXT(IDEA_LIMITS.suits, "hook: the kind of post it suits. save: what kind of post it is."),
  caption: TEXT(IDEA_LIMITS.caption, "hook: a caption to go with it. save: the other person's caption, as it was."),
  slides: TEXT(IDEA_LIMITS.slides, "hook: the words for each slide."),
  saidBy: TEXT(IDEA_LIMITS.saidBy, "words: who said it. save: whose post it is."),
  source: TEXT(IDEA_LIMITS.source, "words: where they said it, e.g. a shop review. Needed for words."),
  link: TEXT(IDEA_LIMITS.link, "Where to see it. A saved post is known by its link, so give it."),
  permission: { type: "string", enum: [...PERMISSIONS], description: "words: named (can share with their name), unnamed (without it), no, or unknown. Leave it unknown unless the person told you or it was written down: a public review isn't permission." },
  why: TEXT(IDEA_LIMITS.why, "save: why it works, in a line or two."),
  borrow: TEXT(IDEA_LIMITS.borrow, "save: the idea to borrow (the shape, the angle, the first second), not the words."),
  ours: TEXT(IDEA_LIMITS.ours, "save: a new take on the theme for this organisation, in its own voice and about its own work. Never a copy or a light rewording of theirs."),
  note: TEXT(IDEA_LIMITS.note, "Anything else to know."),
  usedBefore: { type: "boolean", description: "True only when the person says it has already been posted." },
} as const;

const ideaForAi = ({ id, link, ...idea }: Idea) => ({
  ideaId: id,
  // What's empty is left out: most of these are, for any one kind.
  ...Object.fromEntries(Object.entries({ ...idea, link }).filter(([name, value]) => value !== "" && value !== null && !(Array.isArray(value) && !value.length) && (name !== "permission" || idea.kind === "words"))),
});

const scored = ({ strength, ...idea }: ScoredIdea) => ({ ...ideaForAi(idea), strong: strength.strong, why: strength.why, quote: strength.quote });
const ready = ({ piece, ...review }: ReadyReview) => ({ ...scored(review), ...(piece ? { workshopPiece: piece } : {}) });

export const MARKETING_IDEA_READ_TOOLS: AiTool[] = [
  {
    name: "get_ready_to_share",
    title: "Reviews and pieces to post next",
    description:
      "What could be posted next: this week's reviews (thisWeek), older strong ones no post was made from (strong), both best first, and finished Workshop pieces with photos that haven't been in a post (pieces). quote is the sentence or two Tohyee would pick, in the customer's exact words, and why says why: a suggestion. Use a customer's words only as they said them, and only when permission is named or unnamed (then leave the name out); for unknown, the person has to ask first. Photos of a customer's piece always need asking, as Tohyee doesn't record whether they may be shared. To make a post from one, use create_marketing_post.",
    level: "read",
    inputSchema: schema({}),
    run: async (tx) => {
      const { thisWeek, strong, pieces } = await getReadyToShare(tx);
      return { thisWeek: thisWeek.map(ready), strong: strong.map(ready), pieces, findThemAt: `${WHERE} › Ready to share` };
    },
  },
  {
    name: "list_marketing_ideas",
    title: "Ideas for posts",
    description:
      "What posts are started from, newest first: hooks, customers' own words, and saved posts. Ask for one kind at a time, and narrow it with q (every word must be in it), category, tag, or unused (true: leaves out ones already used). A customer's words may only go in a post as they said them, and never when permission is no; for unknown, the person has to ask the customer first; for unnamed, leave the name out. A saved post is someone else's work: use only its ours, or write a new take on its theme, never its words. The answer has every category with how many it holds.",
    level: "read",
    inputSchema: schema({ kind: KIND, q: { type: "string", maxLength: 200 }, category: { type: "string" }, tag: { type: "string" }, unused: { type: "boolean" }, limit: limitInput(30, 60), cursor: CURSOR }, ["kind"]),
    run: async (tx, args) => {
      const { ideas, total, nextCursor, categories, tags } = await listIdeas(tx, { kind: args.kind, q: args.q, category: args.category, tag: args.tag, unused: args.unused, cursor: args.cursor }, boundedLimit(args.limit, 30, 60));
      return { ideas: ideas.map(ideaForAi), total, more: nextCursor !== null, nextCursor, categories, tags: tags.slice(0, 200) };
    },
  },
];

/** On a customer's words, only a person changes these. */
const THEIRS = ["body", "saidBy", "source", "link", "permission"] as const;
/** An AI can pass on a no, but only a person says a customer agreed. */
const withoutConsent = (idea: Record<string, unknown>) => ({ ...idea, permission: idea.permission === "no" ? "no" : "unknown" });

export const MARKETING_IDEA_WRITE_TOOLS: AiTool[] = [
  {
    name: "check_for_new_reviews",
    title: "Check the shop for new reviews",
    description: `Looks in the connected Shopify store for new Judge.me reviews and adds them to ${WHERE} as customers' own words, as the button there does. Ones already there aren't added twice. They come in as not asked yet: a public review isn't permission, and only a person records that a customer agreed. The answer gives the new ones' ideaIds, the strongest first, and not their words: read those with get_ready_to_share or list_marketing_ideas. The store keeps only the newest few for each product, so older ones may need bringing in from a list.`,
    level: "draft",
    inputSchema: schema({}),
    // The store is called outside any transaction, as the screen does.
    async runSteps(_run, _args, context) {
      canChange(context);
      if (!context.organisation || !context.actor) throw new ValidationError("Checking for reviews needs a connection to Tohyee.");
      const { added, filled, tooLong } = await checkReviews(context.organisation, context.actor);
      return { added: added.length, ideaIds: added.slice(0, MOST).map(({ id }) => id), filledIn: filled, tooLongToAdd: tooLong.length, findThemAt: `${WHERE} › Customer words` };
    },
    run(_tx, args, context) {
      return this.runSteps!(async () => {
        throw new ValidationError("Not used.");
      }, args, context);
    },
  },
  {
    name: "add_marketing_ideas",
    title: "Add ideas for posts",
    description: `Adds up to ${MOST} ideas of one kind to ${WHERE}. Ones already there are left out, so a retry adds nothing twice; all the rest are added or none are. hook: opening lines, at most ${HOOK_LIMIT} characters. words: exactly what a customer said, every word, typo and emoji, with its source; never made up, tidied, shortened or joined together. They're added as not asked yet, unless the customer said no: a person records that they agreed. save: the words on someone else's post with its link and account; write why it works, what to borrow, and ours as a new take on the theme, never a copy.`,
    level: "draft",
    inputSchema: schema(
      {
        kind: KIND,
        ideas: { type: "array", minItems: 1, maxItems: MOST, items: { type: "object", properties: { body: TEXT(IDEA_LIMITS.body, "The hook, the customer's exact words, or the words on the saved post."), ...FIELDS }, required: ["body"], additionalProperties: false } },
      },
      ["kind", "ideas"],
    ),
    run: async (tx, args, context) => {
      canChange(context);
      if (!Array.isArray(args.ideas) || !args.ideas.length || args.ideas.length > MOST) throw new ValidationError(`ideas must be a list of 1 to ${MOST}.`);
      const sourceless = args.kind === "words" ? args.ideas.findIndex((idea) => typeof idea?.source !== "string" || !idea.source.trim()) : -1;
      if (sourceless >= 0) throw new ValidationError(`Number ${sourceless + 1} in the list needs its source: where the customer said it.`);
      const { added, already } = await importIdeas(tx, { kind: args.kind, ideas: args.kind === "words" ? args.ideas.map(withoutConsent) : args.ideas }, MOST);
      return { added: added.length, ideaIds: added, alreadyThere: already.map((at) => at + 1), findThemAt: WHERE };
    },
  },
  {
    name: "update_marketing_idea",
    title: "Change an idea",
    description: "Changes an idea (ideaId from list_marketing_ideas). Only the fields given change. Use it to fill in why, borrow and ours on a saved post: ours is a new take on the theme, never a copy. A customer's own words, who said them, where, and whether they can be shared can't be changed here: a person does that, in Marketing › Ideas.",
    level: "draft",
    inputSchema: schema({ ideaId: { type: "string" }, body: TEXT(IDEA_LIMITS.body, "hook: the hook. save: the words on the post, as they were."), ...FIELDS }, ["ideaId"]),
    run: async (tx, args, context) => {
      canChange(context);
      const { ideaId, ...fields } = args;
      if (THEIRS.some((field) => fields[field] !== undefined) && (await getIdea(tx, ideaId)).kind === "words") throw new ValidationError("A customer's words, who said them and whether they can be shared are for a person to change, in Marketing › Ideas.");
      const idea = await changeIdea(tx, ideaId, fields);
      return { changed: { ideaId: idea.id, kind: idea.kind, version: idea.version }, findItAt: WHERE };
    },
  },
];
