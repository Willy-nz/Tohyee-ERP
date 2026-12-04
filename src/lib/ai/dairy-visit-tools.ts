import { tool } from "@/lib/ai/document-action-tools";
import { boundedLimit, CURSOR, limitInput, pageByPosition } from "@/lib/ai/limits";
import { type AiTool, DATE, schema } from "@/lib/ai/tools";
import { IDEMPOTENCY, idempotencyKey } from "@/lib/ai/write-tools";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";
import { addReadyItems, bookDairyVisit, changeDairyVisit, getDairyVisit, getReadyItem, listDairyVisits, removeDairyVisit, removeReadyItem, setReadyItem } from "@/lib/farming/dairy-visits";
import { listFarms } from "@/lib/farming/paddocks";

/*
 * Booked farm dairy visits for a person's own AI (DV1-DV8): reading them,
 * saving one from the assessor's booking notice, keeping its list of
 * things to have ready, and ticking one off on the person's word. All at
 * "Make drafts" except removing a booking or a thing on its list, which
 * are at "Full access" and show what they act on first.
 */

const FARM_ID = { type: "string", description: "The farm, from list_farms_and_paddocks. Left out when there's only one." } as const;
const VISIT_ID = { type: "string", description: "The booked visit, from list_dairy_visits." } as const;
const OPTIONAL_DATE = (what: string) => ({ ...DATE, description: `${what} (YYYY-MM-DD).` });
const ITEMS = {
  type: "array",
  maxItems: 100,
  description: "Things to have ready for the visit, each named in your own short words (e.g. \"Milking machine test report\"), with a note if it helps. Ones already on the list are left as they are.",
  items: { type: "object", properties: { item: { type: "string", maxLength: 200 }, note: { type: "string", maxLength: 500 } }, required: ["item"] },
} as const;
const DETAILS = {
  bookedTime: { type: "string", maxLength: 20, description: "The time as the notice gives it, e.g. 12:30 pm." },
  assessor: { type: "string", maxLength: 100 },
  covers: { type: "string", maxLength: 200, description: "What the visit covers, e.g. Farm dairy assessment and customer incentive audit." },
  uploadBy: OPTIONAL_DATE("The date the notice gives to send records in by"),
  rescheduleBy: OPTIONAL_DATE("The last day to reschedule without a late fee"),
  note: { type: "string", maxLength: 1000, description: "Anything else the notice says that matters on the day, e.g. what won't be inspected this time, in your own words." },
} as const;

async function farmFor(tx: OrgTx, farmId: unknown): Promise<string> {
  if (farmId !== undefined && farmId !== null && farmId !== "") return String(farmId);
  const farms = (await listFarms(tx)).filter((farm) => farm.isActive);
  if (farms.length === 1) return farms[0].id;
  throw new ValidationError("Say which farm (farmId from list_farms_and_paddocks).");
}

export const DAIRY_VISIT_READ_TOOLS: AiTool[] = [
  {
    name: "list_dairy_visits",
    title: "List booked farm dairy visits",
    description: "A farm's booked farm dairy (cowshed) visits, the latest day first: the day and time, supply number, assessor, what it covers, the dates to send records in and to reschedule by, whether it's coming, awaiting its report or its report is in, and how many things on its list are ready. Removed ones only with includeRemoved.",
    level: "read",
    inputSchema: schema({ farmId: FARM_ID, includeRemoved: { type: "boolean" }, limit: limitInput(50, 200), cursor: CURSOR }),
    run: async (tx, args) => {
      const page = pageByPosition(await listDairyVisits(tx, { farmId: await farmFor(tx, args.farmId), includeRemoved: args.includeRemoved }), args.cursor, boundedLimit(args.limit, 50, 200));
      return { visits: page.rows, more: page.more, nextCursor: page.nextCursor };
    },
  },
  {
    name: "get_dairy_visit",
    title: "Get ready for a booked farm dairy visit",
    description: "One booked visit with its list of things to have ready (ticked or not) and what's still to put right from earlier visits to that farm dairy. Use it to help the person get ready.",
    level: "read",
    inputSchema: schema({ visitId: VISIT_ID }, ["visitId"]),
    run: async (tx, args) => getDairyVisit(tx, args.visitId),
  },
];

export const DAIRY_VISIT_WRITE_TOOLS: AiTool[] = [
  {
    name: "book_dairy_visit",
    title: "Save a booked farm dairy visit",
    description:
      "Saves a booked farm dairy visit from the assessor's booking notice: the day and time, supply number, assessor, what it covers and the dates the notice gives. Its list of things to have ready starts as the list from the booking before it for the same farm dairy; add more with readyItems. Say in note which email it came from. One booking per farm dairy per day; sending the same idempotencyKey again does nothing. Bookkeepers and up.",
    level: "draft",
    inputSchema: schema({ farmId: FARM_ID, supplyNumber: { type: "string", maxLength: 20 }, bookedOn: DATE, ...DETAILS, readyItems: ITEMS, idempotencyKey: IDEMPOTENCY }, ["bookedOn"]),
    run: async (tx, args, context) =>
      bookDairyVisit(tx, {
        farmId: await farmFor(tx, args.farmId),
        supplyNumber: args.supplyNumber,
        bookedOn: args.bookedOn,
        bookedTime: args.bookedTime,
        assessor: args.assessor,
        covers: args.covers,
        uploadBy: args.uploadBy,
        rescheduleBy: args.rescheduleBy,
        note: args.note,
        readyItems: args.readyItems,
        source: "ai",
        operationKey: `ai:${context.source}:${idempotencyKey(args.idempotencyKey)}`,
      }),
  },
  {
    name: "change_dairy_visit",
    title: "Change a booked farm dairy visit",
    description: "Changes a booked visit when it's rescheduled or its details change: only what you give changes, and its list stays. Bookkeepers and up.",
    level: "draft",
    inputSchema: schema({ visitId: VISIT_ID, bookedOn: DATE, ...DETAILS }, ["visitId"]),
    run: async (tx, args) => ({ visit: await changeDairyVisit(tx, args.visitId, { bookedOn: args.bookedOn, bookedTime: args.bookedTime, assessor: args.assessor, covers: args.covers, uploadBy: args.uploadBy, rescheduleBy: args.rescheduleBy, note: args.note }) }),
  },
  {
    name: "add_dairy_visit_ready_items",
    title: "Add things to have ready for a dairy visit",
    description: "Adds things to have ready to a booked visit's list. Bookkeepers and up.",
    level: "draft",
    inputSchema: schema({ visitId: VISIT_ID, items: ITEMS }, ["visitId", "items"]),
    run: async (tx, args) => addReadyItems(tx, args.visitId, args.items),
  },
  {
    name: "set_dairy_visit_item_ready",
    title: "Tick a thing as ready for a dairy visit",
    description: "Ticks one thing on a booked visit's list as ready (on a day; today when not given), or takes the tick off with ready: false. Only on the person's word that it's ready.",
    level: "draft",
    inputSchema: schema({ itemId: { type: "string", description: "From get_dairy_visit." }, ready: { type: "boolean" }, on: DATE }, ["itemId", "ready"]),
    run: async (tx, args) => ({ readyItems: await setReadyItem(tx, args.itemId, { ready: args.ready, on: args.on }) }),
  },
  tool({
    name: "remove_dairy_visit_ready_item",
    title: "Take a thing off a dairy visit's list",
    description: "Takes one thing off a booked visit's list, e.g. added by mistake or no longer asked for. It's kept, marked removed, and isn't carried to the next booking.",
    level: "full",
    input: { itemId: { type: "string", description: "From get_dairy_visit." } },
    required: ["itemId"],
    shows: async (tx, args) => {
      const item = await getReadyItem(tx, args.itemId);
      return { id: item.id, status: "on the list", reference: item.item, bookedDate: item.bookedOn };
    },
    act: async (tx, args) => ({ readyItems: await removeReadyItem(tx, args.itemId) }),
  }),
  tool({
    name: "remove_dairy_visit",
    title: "Remove a booked farm dairy visit",
    description: "Removes a booked visit that was cancelled or saved wrongly: it's kept, marked removed with the reason. For a visit that has only moved, change its day instead.",
    level: "full",
    input: { visitId: VISIT_ID, reason: { type: "string", maxLength: 500 } },
    required: ["visitId", "reason"],
    shows: async (tx, args) => {
      const visit = await getDairyVisit(tx, args.visitId);
      return { id: visit.id, status: visit.status, bookedDate: visit.bookedOn, contactName: `${visit.supplyNumber ? `Supply number ${visit.supplyNumber}, ` : ""}${visit.items} things to have ready` };
    },
    act: async (tx, args) => ({ visit: await removeDairyVisit(tx, args.visitId, { reason: args.reason }) }),
  }),
];
