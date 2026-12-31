import { type AiTool, schema, type ToolContext } from "@/lib/ai/tools";
import { IDEMPOTENCY, idempotencyKey } from "@/lib/ai/write-tools";
import { writeAuditEvent } from "@/lib/audit";
import { roleAtLeast } from "@/lib/auth/roles";
import { ConflictError, ForbiddenError, ValidationError } from "@/lib/errors";
import { homeKitchen } from "@/lib/work-photos/client";
import { workPhotoTarget } from "@/lib/work-photos/link";

/*
 * The fridge in the linked BooBooHome (HKT1-HKT3), for the owner's or an admin's own AI. AI apps only connect on port 443, which
 * is Tohyee's on a server that runs both, so BooBooHome's fridge comes through here. Nothing of it is kept: each call asks
 * BooBooHome, which refuses unless someone there has turned it on.
 */

const PLACE = { type: "string", enum: ["fridge", "freezer", "pantry"], description: "Where it is. Left out when adding, it goes in the usual place for that food." } as const;
const DAY = (what: string) => ({ type: ["string", "null"], description: `${what} (YYYY-MM-DD).` }) as const;
const DETAILS = {
  amount: { type: ["string", "null"], maxLength: 60, description: "How much, in words: 2L, 500 g, half a block." },
  place: PLACE,
  packDate: DAY("The date printed on the pack, only if you can read it or were told it; never one you worked out"),
  packKind: { type: "string", enum: ["use", "best"], description: "What the pack says: use (use by) or best (best before)." },
  since: DAY("The day it went in, if not today"),
  opened: DAY("The day it was opened; null if it isn't"),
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
      "What's in the family's fridge, freezer and pantry at home (kept in BooBooHome, the family's home program; nothing to do with the books), soonest to go off first, with the groceries list, the next fortnight's planned dinners and the family's meals with their ingredients. Each item has its id, name, amount, place, the day it went in (since), when it was opened, the pack's date if known, left (days left; negative is past; null keeps) and state: fresh, soon, today, check (past its usual time: look and smell first), bin (past when it's safe: say to throw it out, never suggest eating it), old (long frozen) or keeps. guess: true means the days are estimated from the sort of food, not a pack date, so say \"about\". For owners and admins.",
    inputSchema: schema({}),
    async runSteps(run, _args, context) {
      if (!mayUse(context)) return { linked: false, note: NOT_ADMIN };
      const target = await run((tx) => workPhotoTarget(tx));
      return target ? { linked: true, ...(await homeKitchen(target)) } : { linked: false, note: NOT_LINKED };
    },
  }),
  steps({
    name: "update_home_kitchen",
    title: "Update the home fridge",
    level: "draft",
    description:
      "Changes what's in the family's fridge, freezer and pantry at home, and adds to their groceries list: add (new items), change (by id: only the fields you send), gone (by id: used or binned), groceries (words, as someone would write them: \"500g mince\"). Up to 100 of each, all done together or none. From a photo of the shopping, a receipt or the open fridge, add what you can actually see and say what you weren't sure of. Read get_home_kitchen first, so nothing already there goes in twice, and only mark something gone when the person says so or it's plainly not in a photo of the whole fridge and they agree. Freezing or thawing something is a change of place, and its time starts again. The answer has everything that's in now. For owners and admins.",
    inputSchema: schema({
      add: { type: "array", maxItems: 100, items: { type: "object", properties: { name: { type: "string", maxLength: 120, description: "The food in plain words: Chicken thighs, Milk." }, ...DETAILS }, required: ["name"], additionalProperties: false } },
      change: { type: "array", maxItems: 100, items: { type: "object", properties: { id: { type: "integer" }, name: { type: "string", maxLength: 120 }, ...DETAILS }, required: ["id"], additionalProperties: false } },
      gone: { type: "array", maxItems: 100, items: { type: "object", properties: { id: { type: "integer" }, how: { type: "string", enum: ["used", "binned"] } }, required: ["id", "how"], additionalProperties: false } },
      groceries: { type: "array", maxItems: 100, items: { type: "string", maxLength: 120 } },
      idempotencyKey: IDEMPOTENCY,
    }),
    async runSteps(run, args, context) {
      const asked = { add: rows(args.add), change: rows(args.change), gone: rows(args.gone), groceries: rows(args.groceries) };
      if (!Object.values(asked).some((list) => list.length > 0)) throw new ValidationError("Say what to add, change, take out or put on the groceries. Nothing was changed.");
      if (!mayUse(context)) throw new ForbiddenError(NOT_ADMIN);
      const target = await run((tx) => workPhotoTarget(tx));
      if (!target) throw new ConflictError(NOT_LINKED);
      const answer = await homeKitchen(target, { ...asked, requestKey: idempotencyKey(args.idempotencyKey) });
      await run((tx) => writeAuditEvent(tx, { eventType: "home_kitchen.updated", entityType: "work_photo_link", entityId: "booboohome", details: { added: asked.add.length, changed: asked.change.length, gone: asked.gone.length, groceries: asked.groceries.length } }));
      return answer;
    },
  }),
];
