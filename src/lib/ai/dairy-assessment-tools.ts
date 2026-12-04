import { tool } from "@/lib/ai/document-action-tools";
import { boundedLimit, CURSOR, limitInput, pageByPosition } from "@/lib/ai/limits";
import { type AiTool, DATE, schema } from "@/lib/ai/tools";
import { IDEMPOTENCY, idempotencyKey } from "@/lib/ai/write-tools";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";
import { FINDING_PARTS, RATINGS } from "@/lib/farming/dairy-assessment-rules";
import { addDairyFinding, closeDairyFinding, getDairyAssessment, getDairyFinding, listDairyAssessments, openDairyFindings, recordDairyAssessment, removeDairyAssessment, reopenDairyFinding } from "@/lib/farming/dairy-assessments";
import { listFarms } from "@/lib/farming/paddocks";

/*
 * Farm dairy assessments for a person's own AI (DA9): reading them, saving
 * one from the assessor's report (an email or a file), closing a finding
 * once it's fixed, and removing one saved wrongly. Saving and closing are
 * at "Make drafts": they're farm records and change no figure in the
 * books. Removing one, or opening a closed finding again, is at "Full
 * access" and shows what it acts on first.
 */

const FARM_ID = { type: "string", description: "The farm, from list_farms_and_paddocks. Left out when there's only one." } as const;
const ALL_RATINGS = [...RATINGS.assessment, ...RATINGS.co_op, ...RATINGS.records];
const FINDING = {
  part: { type: "string", enum: [...FINDING_PARTS], description: 'Which report it is from: "assessment" (the farm dairy assessment itself; the default), "co_op" (the co-op\'s programme verification, one finding per focus area) or "records" (the check of last season\'s farm records, one per section).' },
  section: { type: "string", maxLength: 100, description: "The report's section, e.g. Premise Hygiene." },
  item: { type: "string", maxLength: 150, description: "The item or focus area as the report names it, e.g. Tanker Roadways, or Winter Grazing Management." },
  rating: {
    type: "string",
    enum: ALL_RATINGS,
    description: `As the report rates it. For "assessment": ${RATINGS.assessment.join(", ")}. For "co_op": ${RATINGS.co_op.join(", ")}. For "records": ${RATINGS.records.join(", ")} (comprehensive, some or no records matching what was sent in).`,
  },
  comment: { type: "string", maxLength: 2000, description: "The assessor's comment, shortened if long." },
  actionBy: { ...DATE, description: "The date the report says to act by, if it gives one (YYYY-MM-DD)." },
} as const;

async function farmFor(tx: OrgTx, farmId: unknown): Promise<string> {
  if (farmId !== undefined && farmId !== null && farmId !== "") return String(farmId);
  const farms = (await listFarms(tx)).filter((farm) => farm.isActive);
  if (farms.length === 1) return farms[0].id;
  throw new ValidationError("Say which farm (farmId from list_farms_and_paddocks).");
}

export const DAIRY_ASSESSMENT_READ_TOOLS: AiTool[] = [
  {
    name: "list_dairy_assessments",
    title: "List farm dairy assessments",
    description: "A farm's yearly farm dairy (cowshed) assessments, newest first: visit date, supply number, type of visit, assessor, overall result, section grades, the co-op verification and customer audit outcomes, and how many findings are still open. Removed ones only with includeRemoved.",
    level: "read",
    inputSchema: schema({ farmId: FARM_ID, includeRemoved: { type: "boolean" }, limit: limitInput(50, 200), cursor: CURSOR }),
    run: async (tx, args) => {
      const page = pageByPosition(await listDairyAssessments(tx, { farmId: await farmFor(tx, args.farmId), includeRemoved: args.includeRemoved }), args.cursor, boundedLimit(args.limit, 50, 200));
      return { assessments: page.rows, more: page.more, nextCursor: page.nextCursor };
    },
  },
  {
    name: "get_dairy_assessment",
    title: "Get a farm dairy assessment",
    description: "One farm dairy assessment with every finding: its rating, the assessor's comment, when it's to be done by, and whether it's open or how it was closed.",
    level: "read",
    inputSchema: schema({ assessmentId: { type: "string" } }, ["assessmentId"]),
    run: async (tx, args) => getDairyAssessment(tx, args.assessmentId),
  },
  {
    name: "open_dairy_findings",
    title: "What's still to put right from dairy assessments",
    description: "Every open finding from a farm's dairy assessments, most pressing first, with the visit it came from, when it's to be done by and whether that's passed. Use it to get ready for the next visit: the assessor asks about these.",
    level: "read",
    inputSchema: schema({ farmId: FARM_ID }),
    run: async (tx, args) => ({ findings: await openDairyFindings(tx, { farmId: await farmFor(tx, args.farmId) }) }),
  },
];

export const DAIRY_ASSESSMENT_WRITE_TOOLS: AiTool[] = [
  {
    name: "record_dairy_assessment",
    title: "Record a farm dairy assessment",
    description:
      "Saves a yearly farm dairy assessment as the assessor's report gives it: the visit date, supply number, type of visit, assessor, overall result, each section's grade, and the findings. Give every item the report rates other than compliant (compliant ones too, if the person wants the whole report kept). If the co-op's programme was verified at the same visit, give its outcome as verificationOutcome, the re-verification date as reverifyBy, and each focus area and farm records section as a finding with part \"co_op\" or \"records\". Nothing is worked out: keep the report's own words and ratings. Say in note which email or file it came from. One assessment per farm dairy per day; sending the same idempotencyKey again does nothing. Bookkeepers and up.",
    level: "draft",
    inputSchema: schema(
      {
        farmId: FARM_ID,
        supplyNumber: { type: "string", maxLength: 20, description: "The farm dairy's supply number with the dairy company." },
        assessedOn: DATE,
        visitType: { type: "string", maxLength: 100, description: "As the report calls it, e.g. Full Assessment." },
        assessor: { type: "string", maxLength: 100 },
        overallResult: { type: "string", maxLength: 100, description: "e.g. Satisfactory." },
        sectionGrades: { type: "array", maxItems: 20, items: { type: "object", properties: { section: { type: "string", maxLength: 100 }, grade: { type: "string", maxLength: 30, description: "As the report gives it, e.g. A, B to A, Pass." } }, required: ["section", "grade"] } },
        verificationOutcome: { type: "string", maxLength: 200, description: "The co-op programme verification's outcome, e.g. Verified Incomplete." },
        reverifyBy: { ...DATE, description: "The date the report gives for re-verification, if any (YYYY-MM-DD)." },
        auditOutcome: { type: "string", maxLength: 200, description: "The outcome of a customer incentive audit done at the same visit, in the report's own words." },
        note: { type: "string", maxLength: 500 },
        findings: { type: "array", maxItems: 300, items: { type: "object", properties: FINDING, required: ["item", "rating"] } },
        idempotencyKey: IDEMPOTENCY,
      },
      ["assessedOn"],
    ),
    run: async (tx, args, context) =>
      recordDairyAssessment(tx, {
        farmId: await farmFor(tx, args.farmId),
        supplyNumber: args.supplyNumber,
        assessedOn: args.assessedOn,
        visitType: args.visitType,
        assessor: args.assessor,
        overallResult: args.overallResult,
        sectionGrades: args.sectionGrades,
        verificationOutcome: args.verificationOutcome,
        reverifyBy: args.reverifyBy,
        auditOutcome: args.auditOutcome,
        note: args.note,
        findings: args.findings,
        source: "ai",
        operationKey: `ai:${context.source}:${idempotencyKey(args.idempotencyKey)}`,
      }),
  },
  {
    name: "add_dairy_finding",
    title: "Add a finding to a dairy assessment",
    description: "Adds one more finding to a saved farm dairy assessment, e.g. one from a re-verification report. Bookkeepers and up.",
    level: "draft",
    inputSchema: schema({ assessmentId: { type: "string" }, ...FINDING }, ["assessmentId", "item", "rating"]),
    run: async (tx, args) => ({ finding: await addDairyFinding(tx, args.assessmentId, args) }),
  },
  {
    name: "close_dairy_finding",
    title: "Close a dairy assessment finding",
    description: "Closes an open finding when the person says it's done: fixed on a day (today when not given), or \"not_doing\" with a note saying why (e.g. the farm chose not to take part). Only on the person's word, never because time has passed.",
    level: "draft",
    inputSchema: schema({ findingId: { type: "string", description: "From get_dairy_assessment or open_dairy_findings." }, how: { type: "string", enum: ["fixed", "not_doing"] }, on: DATE, note: { type: "string", maxLength: 500 } }, ["findingId"]),
    run: async (tx, args) => ({ finding: await closeDairyFinding(tx, args.findingId, { how: args.how, on: args.on, note: args.note }) }),
  },
  tool({
    name: "reopen_dairy_finding",
    title: "Open a dairy assessment finding again",
    description: "Opens again a finding closed by mistake.",
    level: "full",
    input: { findingId: { type: "string", description: "From get_dairy_assessment." } },
    required: ["findingId"],
    shows: async (tx, args) => {
      const finding = await getDairyFinding(tx, args.findingId);
      return { id: finding.id, status: finding.closedOn ? `closed (${finding.closedHow === "fixed" ? "fixed" : "not doing"})` : "open", reference: finding.item, closedDate: finding.closedOn };
    },
    act: async (tx, args) => ({ finding: await reopenDairyFinding(tx, args.findingId) }),
  }),
  tool({
    name: "remove_dairy_assessment",
    title: "Remove a farm dairy assessment",
    description: "Removes a farm dairy assessment saved wrongly, with its findings: they're kept, marked removed with the reason, and no longer listed as open.",
    level: "full",
    input: { assessmentId: { type: "string" }, reason: { type: "string", maxLength: 500 } },
    required: ["assessmentId", "reason"],
    shows: async (tx, args) => {
      const assessment = await getDairyAssessment(tx, args.assessmentId);
      return { id: assessment.id, status: assessment.status, assessedDate: assessment.assessedOn, contactName: `${assessment.supplyNumber ? `Supply number ${assessment.supplyNumber}, ` : ""}${assessment.findings} findings` };
    },
    act: async (tx, args) => ({ assessment: await removeDairyAssessment(tx, args.assessmentId, { reason: args.reason }) }),
  }),
];
