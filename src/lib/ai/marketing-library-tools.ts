import { boundedLimit, CURSOR, limitInput } from "@/lib/ai/limits";
import { canChange } from "@/lib/ai/marketing-tools";
import { type AiTool, schema, type ToolContext } from "@/lib/ai/tools";
import type { OrgRunner } from "@/lib/db/org-transaction";
import { ConflictError } from "@/lib/errors";
import { joinLibrary, libraryPage, parseLibraryFilter, parseSuggestions, readForChange, readLibrary, suggestLibrary } from "@/lib/marketing/library";
import { ABOUT_LIMIT, AI_BATCH, FOLDER_LIMIT, type LibraryItem, WHY_LIMIT } from "@/lib/marketing/library-rules";
import { findInWork, workFolder } from "@/lib/marketing/library-source";
import { wallClock } from "@/lib/work-photos/clock";

/*
 * The library for a person's own AI (MKT47): it looks (get_work_photo) and
 * suggests; only a person sorts. BooBooHome is asked outside a transaction.
 */

const NOT_LINKED = "BooBooHome isn't linked, so the library is empty. An owner or admin can link it on the Work photos page in Tohyee.";
const WHERE = "Marketing › Library";

const itemForAi = ({ id, kind, name, takenAt, hasPicture, missing, folder, tags, about, choice, suggestedFolder, suggestedChoice, suggestedWhy, sameAs, usedIn }: LibraryItem) => ({
  workPhotoId: id,
  kind,
  name,
  takenAt: wallClock(takenAt),
  canLookAt: hasPicture,
  ...(missing ? { missing } : {}),
  ...(folder ? { folder } : {}),
  ...(tags.length ? { tags } : {}),
  ...(about ? { about } : {}),
  sorted: choice === null ? "not yet" : choice === "keep" ? "kept" : "left out",
  ...(suggestedChoice ? { suggested: { choice: suggestedChoice === "keep" ? "keep" : "leave_out", folder: suggestedFolder, why: suggestedWhy, sameAs } } : {}),
  ...(usedIn.length ? { usedInPosts: usedIn.slice(0, 10) } : {}),
});

async function list(run: OrgRunner, args: Record<string, unknown>) {
  const filter = parseLibraryFilter({ ...args, show: args.show ?? "to_suggest" });
  const { target, ...said } = await run((tx) => readLibrary(tx));
  if (!target) return { linked: false, items: [], total: 0, more: false, nextCursor: null, note: NOT_LINKED };
  const folder = await workFolder(target);
  const page = libraryPage(joinLibrary(said, folder), folder, filter, args.cursor, boundedLimit(args.limit, AI_BATCH, 100));
  return { linked: true, items: page.items.map(itemForAi), total: page.total, more: page.nextCursor !== null, nextCursor: page.nextCursor, folders: page.folders.flatMap(({ name }) => name || []), tags: page.tags.slice(0, 200), ...(page.problem ? { problem: page.problem } : {}) };
}

async function suggest(run: OrgRunner, args: Record<string, unknown>, context: ToolContext) {
  canChange(context);
  const items = parseSuggestions(args.items);
  const ids = items.flatMap((item) => [item.workPhotoId, ...(item.sameAs == null || item.sameAs === "" ? [] : [item.sameAs])]);
  const { target } = await run((tx) => readForChange(tx, ids));
  if (!target) throw new ConflictError(NOT_LINKED);
  const found = await findInWork(target, ids);
  const results = await run((tx) => suggestLibrary(tx, items, found));
  const refused = results.filter((result) => !result.saved).map(({ workPhotoId, why }) => ({ workPhotoId, why }));
  return { suggested: results.length - refused.length, refused, findThemAt: WHERE, next: "The person agrees or changes them there. Nothing has been sorted yet." };
}

export const MARKETING_LIBRARY_READ_TOOLS: readonly AiTool[] = [
  {
    name: "list_marketing_library",
    title: "The library of photos and clips",
    description:
      "The photos and clips in BooBooHome's Work folder with what's been said about each: folder, tags, what it shows, whether it's sorted and the posts it's in. show: to_suggest (not sorted, and nothing suggested yet; the default), unsorted, suggested, kept, left_out, missing (gone from Work) or all (everything but left out). Narrow it with folder, tag, kind, unused (true: in no post yet) or q (words in the name, tags or what it shows). Look at one with get_work_photo when canLookAt is true. To choose something for a post, use show kept with unused.",
    level: "read",
    inputSchema: schema({
      show: { type: "string", enum: ["to_suggest", "unsorted", "suggested", "kept", "left_out", "missing", "all"] },
      folder: { type: "string", maxLength: FOLDER_LIMIT },
      tag: { type: "string", maxLength: 100 },
      kind: { type: "string", enum: ["photo", "video"] },
      unused: { type: "boolean" },
      q: { type: "string", maxLength: 200 },
      limit: limitInput(AI_BATCH, 100),
      cursor: CURSOR,
    }),
    run: (tx, args) => list((work) => work(tx), args),
    runSteps: (run, args) => list(run, args),
  },
];

export const MARKETING_LIBRARY_WRITE_TOOLS: readonly AiTool[] = [
  {
    name: "suggest_marketing_library",
    title: "Suggest how to sort photos and clips",
    description: `Records your first guess for up to ${AI_BATCH} photos and clips, for the person to agree with in ${WHERE}. It sorts nothing and changes no file. Look at each with get_work_photo first; leave out of the list any you couldn't look at. choice: keep, or leave_out for blurry, accidental or unusable ones. Anything that shows a child's face is leave_out with why "Shows a child's face", so the person decides. Never say or guess who a person is, in any field. folder: use one from list_marketing_library where it fits. sameAs: the better one, when this is nearly the same picture. One the person has already sorted is refused. Tags and about are filled in only where they're empty.`,
    level: "draft",
    inputSchema: schema(
      {
        items: {
          type: "array",
          minItems: 1,
          maxItems: AI_BATCH,
          items: {
            type: "object",
            properties: {
              workPhotoId: { type: "string", description: "From list_marketing_library." },
              choice: { type: "string", enum: ["keep", "leave_out"] },
              folder: { type: "string", maxLength: FOLDER_LIMIT, description: "For keep." },
              tags: { type: "array", maxItems: 20, items: { type: "string", maxLength: 100 }, description: "A few plain words to find it by. Use ones there already where they fit." },
              about: { type: "string", maxLength: ABOUT_LIMIT, description: "What it shows, in one short line." },
              why: { type: "string", maxLength: WHY_LIMIT, description: "Why, in a few words." },
              sameAs: { type: "string", description: "The workPhotoId of the better one." },
            },
            required: ["workPhotoId", "choice"],
            additionalProperties: false,
          },
        },
      },
      ["items"],
    ),
    run: (tx, args, context) => suggest((work) => work(tx), args, context),
    runSteps: suggest,
  },
];
