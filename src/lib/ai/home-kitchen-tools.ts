import { type AiTool, schema, type ToolContext, ToolFileAnswer } from "@/lib/ai/tools";
import { IDEMPOTENCY, idempotencyKey } from "@/lib/ai/write-tools";
import { writeAuditEvent } from "@/lib/audit";
import { roleAtLeast } from "@/lib/auth/roles";
import { ConflictError, ForbiddenError, ValidationError } from "@/lib/errors";
import { homeKitchen, homeKitchenPhoto } from "@/lib/work-photos/client";
import { workPhotoTarget } from "@/lib/work-photos/link";

/*
 * The fridge in the linked BooBooHome (HKT1-HKT6), for the owner's or an admin's own AI. AI apps only connect on port 443, which
 * is Tohyee's on a server that runs both, so BooBooHome's fridge comes through here. Nothing of it is kept: each call asks
 * BooBooHome, which refuses unless someone there has turned it on.
 */

const PLACE = { type: "string", enum: ["fridge", "freezer", "bar", "pantry"], description: "Where it is: freezer is the one on top of the fridge, bar is the separate bar freezer with four bins. Left out when adding, it goes in the usual place for that food." } as const;
const DAY = (what: string) => ({ type: ["string", "null"], description: `${what} (YYYY-MM-DD).` }) as const;
const DETAILS = {
  amount: { type: ["string", "null"], maxLength: 60, description: "How much, in words: 2L, 500 g, half a block." },
  place: PLACE,
  bin: { type: "integer", minimum: 1, maximum: 4, description: "Which bin of the bar freezer, 1 at the top. Only with place: bar." },
  packDate: DAY("The date printed on the pack, only if you can read it or were told it; never one you worked out"),
  packKind: { type: "string", enum: ["use", "best"], description: "What the pack says: use (use by) or best (best before)." },
  since: DAY("The day it went in, if not today. From a photo, your best estimate, with sinceGuess: true"),
  sinceGuess: { type: "boolean", description: "True when since is worked out (from how it looks, a packed-on date or an earlier photo) and not something you were told." },
  opened: DAY("The day it was opened; null if it isn't"),
  looks: { type: ["string", "null"], enum: ["good", "ageing", "off", null], description: "How fresh it looks in a photo you've seen: good, ageing (wilting, browning, soft, freezer burn: use it in a day), off (mould, slime, a blown pack). Leave it out when you can't really see the food itself. It only ever brings the time forward: good adds none." },
  looksNote: { type: ["string", "null"], maxLength: 200, description: "What you saw, in a few words: brown at the edges." },
} as const;

const NOT_LINKED = "BooBooHome isn't linked. In BooBooHome, open More, then Your AI and the fridge, and paste the key in Tohyee under Work photos.";
const NOT_ADMIN = "The home fridge is for this organisation's owners and admins.";
const mayUse = (context: ToolContext) => roleAtLeast(context.role, "admin");
function steps(tool: Omit<AiTool, "run" | "runSteps"> & { runSteps: NonNullable<AiTool["runSteps"]> }): AiTool {
  return { ...tool, run: (tx, args, context) => tool.runSteps((work) => work(tx), args, context) };
}
const rows = (value: unknown) => (Array.isArray(value) ? value : []);

export const HOME_KITCHEN_TOOLS: readonly AiTool[] = [
  steps({
    name: "get_home_kitchen",
    title: "See what's in the home fridge",
    level: "read",
    description:
      "What's in the family's fridge, freezer, bar freezer (four bins) and pantry at home (kept in BooBooHome, the family's home program; nothing to do with the books), soonest to go off first, with the groceries list, the next fortnight's planned dinners and the family's meals with their ingredients. Each item has its id, name, amount, place, the day it went in (since), when it was opened, the pack's date if known, left (days left; negative is past; null keeps) and state: fresh, soon, today, check (past its usual time: look and smell first), bin (past when it's safe: say to throw it out, never suggest eating it), old (long frozen) or keeps. guess: true means the days are estimated from the sort of food, not a pack date, so say \"about\"; sinceGuess: true means the day it went in is an estimate too. looks is how fresh it looked in a photo on lookedOn. photos are ones the family took for you and that are waiting: when there are any, or they ask you to look at the fridge, look at each with get_home_kitchen_photo, then update_home_kitchen. For owners and admins.",
    inputSchema: schema({}),
    async runSteps(run, _args, context) {
      if (!mayUse(context)) return { linked: false, note: NOT_ADMIN };
      const target = await run((tx) => workPhotoTarget(tx));
      return target ? { linked: true, ...(await homeKitchen(target)) } : { linked: false, note: NOT_LINKED };
    },
  }),
  steps({
    name: "get_home_kitchen_photo",
    title: "Look at a photo of the home fridge",
    level: "read",
    description:
      "One photo the family took of their fridge, a freezer, the pantry or their shopping for you to look at, as an image. photoId is from photos in get_home_kitchen, which also says where it's of. Look at every one waiting before changing anything, as the same food can be in two. For each food, work out what it is, how much, any date you can truly read on the pack, how long it's likely been there, and how fresh it looks. A photo can't show smell or germs: never call something safe because it looks fine, least of all raw meat, fish, cooked rice or leftovers. For owners and admins.",
    inputSchema: schema({ photoId: { type: "string", description: "From photos in get_home_kitchen." } }, ["photoId"]),
    async runSteps(run, args, context) {
      if (!mayUse(context)) throw new ForbiddenError(NOT_ADMIN);
      const target = await run((tx) => workPhotoTarget(tx));
      if (!target) throw new ConflictError(NOT_LINKED);
      const picture = await homeKitchenPhoto(target, args.photoId);
      return new ToolFileAnswer(
        { photo: { photoId: String(args.photoId), contentType: picture.contentType, size: picture.content.length } },
        { uri: `tohyee://home-kitchen/${String(args.photoId)}/${picture.fileName}`, fileName: picture.fileName, contentType: picture.contentType, content: picture.content },
      );
    },
  }),
  steps({
    name: "update_home_kitchen",
    title: "Update the home fridge",
    level: "draft",
    description:
      "Changes what's in the family's fridge, freezers and pantry at home, and adds to their groceries list: add (new items), change (by id: only the fields you send), gone (by id: used or binned), groceries (words, as someone would write them: \"500g mince\"). Up to 100 of each, all done together or none. From a photo of the shopping, a receipt or the open fridge, add what you can actually see and say what you weren't sure of. Read get_home_kitchen first, so nothing already there goes in twice: food that's there and in the photo is a change (looks, a date you can now read, amount), and it keeps its since. Once you've been through photos from get_home_kitchen, put their ids in photosDone, so they stop waiting (BooBooHome clears them a day later), and use say for what the family should know: what you couldn't read, weren't sure of, or can't see any more. Only mark something gone when the person says so or it's plainly not in a photo of the whole fridge and they agree. Freezing or thawing something is a change of place, and its time starts again. The answer has everything that's in now. For owners and admins.",
    inputSchema: schema({
      add: { type: "array", maxItems: 100, items: { type: "object", properties: { name: { type: "string", maxLength: 120, description: "The food in plain words: Chicken thighs, Milk." }, ...DETAILS }, required: ["name"], additionalProperties: false } },
      change: { type: "array", maxItems: 100, items: { type: "object", properties: { id: { type: "integer" }, name: { type: "string", maxLength: 120 }, ...DETAILS }, required: ["id"], additionalProperties: false } },
      gone: { type: "array", maxItems: 100, items: { type: "object", properties: { id: { type: "integer" }, how: { type: "string", enum: ["used", "binned"] } }, required: ["id", "how"], additionalProperties: false } },
      groceries: { type: "array", maxItems: 100, items: { type: "string", maxLength: 120 } },
      photosDone: { type: "array", maxItems: 30, items: { type: "string" }, description: "Ids of the waiting photos you've finished with." },
      say: { type: ["string", "null"], maxLength: 500, description: "With photosDone: a short, plain note shown on the family's Fridge page." },
      idempotencyKey: IDEMPOTENCY,
    }),
    async runSteps(run, args, context) {
      const asked = { add: rows(args.add), change: rows(args.change), gone: rows(args.gone), groceries: rows(args.groceries), photosDone: rows(args.photosDone) };
      if (!Object.values(asked).some((list) => list.length > 0)) throw new ValidationError("Say what to add, change, take out or put on the groceries. Nothing was changed.");
      if (!mayUse(context)) throw new ForbiddenError(NOT_ADMIN);
      const target = await run((tx) => workPhotoTarget(tx));
      if (!target) throw new ConflictError(NOT_LINKED);
      const answer = await homeKitchen(target, { ...asked, say: args.say ?? null, requestKey: idempotencyKey(args.idempotencyKey) });
      await run((tx) => writeAuditEvent(tx, { eventType: "home_kitchen.updated", entityType: "work_photo_link", entityId: "booboohome", details: { added: asked.add.length, changed: asked.change.length, gone: asked.gone.length, groceries: asked.groceries.length, photos: asked.photosDone.length } }));
      return answer;
    },
  }),
];
