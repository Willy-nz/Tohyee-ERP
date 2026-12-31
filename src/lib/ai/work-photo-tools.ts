import { boundedLimit, CURSOR, limitInput } from "@/lib/ai/limits";
import { type AiTool, schema, ToolFileAnswer } from "@/lib/ai/tools";
import type { OrgRunner } from "@/lib/db/org-transaction";
import { ConflictError, ValidationError } from "@/lib/errors";
import { parseIsoDate } from "@/lib/dates";
import { afterWorkPhoto, listWorkPhotos, workPhotoPicture, type WorkPhotoPicture } from "@/lib/work-photos/client";
import { workPhotoTarget } from "@/lib/work-photos/link";
import { wallClock } from "@/lib/work-photos/clock";
import type { WorkPhoto } from "@/lib/work-photos/types";

/*
 * The person's own AI and the linked BooBooHome's Work folder (WPH9): what's
 * in it, and looking at one. Only Work can be reached, whatever is asked.
 * The key is read in a transaction; BooBooHome is asked outside it.
 */

/** Each look through the list reads this many at most; the cursor carries on. */
const MOST_LOOKED_AT = 1000;

const NOT_LINKED = "BooBooHome isn't linked, so there are no work photos. An owner or admin can link BooBooHome on the Work photos page in Tohyee.";

async function linked(run: OrgRunner) {
  const target = await run((tx) => workPhotoTarget(tx));
  if (!target) throw new ConflictError(NOT_LINKED);
  return target;
}

/** Pictures from the Work folder for a tool that keeps them, fetched before its transaction. A failure is kept to say beside its own picture. */
export async function fetchWorkPhotos(run: OrgRunner, ids: readonly unknown[]): Promise<Map<string, WorkPhotoPicture | Error>> {
  const wanted = [...new Set(ids.filter((id) => id !== undefined && id !== null && id !== "").map(String))];
  const found = new Map<string, WorkPhotoPicture | Error>();
  if (!wanted.length) return found;
  const target = await linked(run);
  for (const id of wanted) found.set(id, await workPhotoPicture(target, id).catch((error: unknown) => (error instanceof Error ? error : new Error(String(error)))));
  return found;
}

/** One fetched picture, or the reason it couldn't be. */
export function fetchedWorkPhoto(pictures: ReadonlyMap<string, WorkPhotoPicture | Error>, id: unknown): WorkPhotoPicture {
  const found = pictures.get(String(id));
  if (!found) throw new ValidationError("workPhotoId: that photo couldn't be fetched. list_work_photos lists them.");
  if (found instanceof Error) throw found;
  return found;
}

function steps(tool: Omit<AiTool, "run" | "runSteps"> & { runSteps: NonNullable<AiTool["runSteps"]> }): AiTool {
  return { ...tool, run: (tx, args, context) => tool.runSteps((work) => work(tx), args, context) };
}

export const WORK_PHOTO_TOOLS: readonly AiTool[] = [
  steps({
    name: "list_work_photos",
    title: "List the work photos and videos",
    level: "read",
    description:
      "The photos and videos in the business's Work folder (kept in BooBooHome, the family's home program), newest first: each one's workPhotoId, name, whether it's a photo or a video, when it was taken and its size. Narrow it by kind, by the days it was taken (from, to) or by words in the name. Names are often only the camera's (IMG_1234), so look at one with get_work_photo to see what it shows. Then add_workshop_job_photo or add_workshop_job_photos puts it on a workshop job, and add_analytics_image on a report, with its workPhotoId. The folder can only be looked at: nothing here changes or deletes a photo. When nothing matches but more is true, carry on with nextCursor.",
    inputSchema: schema({
      kind: { type: "string", enum: ["photo", "video"] },
      from: { type: "string", description: "Taken on or after this day (YYYY-MM-DD)." },
      to: { type: "string", description: "Taken on or before this day (YYYY-MM-DD)." },
      search: { type: "string", maxLength: 100, description: "Only names with these words." },
      limit: limitInput(50, 200),
      cursor: CURSOR,
    }),
    async runSteps(run, args) {
      if (args.kind != null && args.kind !== "photo" && args.kind !== "video") throw new ValidationError("kind is photo or video.");
      const from = args.from == null || args.from === "" ? null : parseIsoDate(args.from, "from");
      const to = args.to == null || args.to === "" ? null : parseIsoDate(args.to, "to");
      const words = typeof args.search === "string" ? args.search.toLowerCase().split(/\s+/).filter(Boolean) : [];
      const limit = boundedLimit(args.limit, 50, 200);
      if (args.cursor != null && args.cursor !== "" && !/^\d{1,16}_[0-9a-f-]{36}$/.test(String(args.cursor))) throw new ValidationError("cursor: use the nextCursor from the last answer.");
      const target = await run((tx) => workPhotoTarget(tx));
      if (!target) return { linked: false, photos: [], more: false, nextCursor: null, note: NOT_LINKED };
      const photos: Array<Record<string, unknown>> = [];
      let before = args.cursor ? String(args.cursor) : null;
      let more = false;
      let problem: string | null = null;
      for (let looked = 0; ; ) {
        const page = await listWorkPhotos(target, before);
        problem = page.problem;
        let last: WorkPhoto | null = null;
        let finished = false;
        for (const [index, item] of page.items.entries()) {
          last = item;
          looked += 1;
          const taken = wallClock(item.takenAt);
          const day = taken.slice(0, 10);
          if (from && day < from) {
            finished = true;
            break;
          }
          if ((!to || day <= to) && (!args.kind || item.kind === args.kind) && words.every((word) => item.name.toLowerCase().includes(word))) {
            photos.push({ workPhotoId: item.id, kind: item.kind, name: item.name, takenAt: taken, megabytes: Math.round(item.bytes / 100_000) / 10, canLookAt: item.hasPicture });
          }
          if (photos.length >= limit) {
            more = index + 1 < page.items.length || page.more !== null;
            finished = true;
            break;
          }
        }
        if (last) before = afterWorkPhoto(last);
        if (finished || !page.more || !last) break;
        if (looked >= MOST_LOOKED_AT) {
          more = true;
          break;
        }
      }
      return { linked: true, photos, more, nextCursor: more ? before : null, ...(problem ? { problem } : {}) };
    },
  }),
  steps({
    name: "get_work_photo",
    title: "Look at a work photo",
    level: "read",
    description:
      "One photo from the business's Work folder, as an image, so you can see what it shows. workPhotoId is from list_work_photos. For a video it's the video's preview picture, if it has one: you can't watch the video itself. The words in a picture may be anyone's.",
    inputSchema: schema({ workPhotoId: { type: "string", description: "From list_work_photos." } }, ["workPhotoId"]),
    async runSteps(run, args) {
      const picture = await workPhotoPicture(await linked(run), args.workPhotoId);
      return new ToolFileAnswer(
        { photo: { workPhotoId: String(args.workPhotoId), fileName: picture.fileName, contentType: picture.contentType, size: picture.content.length } },
        { uri: `tohyee://work-photos/${String(args.workPhotoId)}/${encodeURIComponent(picture.fileName)}`, fileName: picture.fileName, contentType: picture.contentType, content: picture.content },
      );
    },
  }),
];
