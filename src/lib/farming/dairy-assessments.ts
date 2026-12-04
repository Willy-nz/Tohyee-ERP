import { writeAuditEvent } from "@/lib/audit";
import { parseIsoDate, parseOptionalIsoDate, todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { requireFarmAccess } from "@/lib/farming/access";
import { requireBooks, requireFarmId } from "@/lib/farming/animals";
import { requireFarming } from "@/lib/farming/paddocks";
import { CLOSED_HOW, type ClosedHow, FINDING_PARTS, type FindingPart, type FindingRating, findingDueOn, NEEDS_ACTION, RATING_WORDS, RATINGS, URGENCY } from "@/lib/farming/dairy-assessment-rules";
import { optionalString, requireId, requireOneOf, requireString } from "@/lib/validation";

/*
 * Farm dairy assessments (examples DA1-DA10, following common practice, not
 * yet reviewed). Each year an assessor sent by the dairy company visits a
 * farm dairy (cowshed) and reports what was found: an overall result, a
 * grade for each section, and items rated from compliant to critical. At
 * the same visit the co-op's own programme is verified (each focus area
 * verified complete or incomplete) and last season's farm records are
 * checked against what was sent in.
 *
 * The report is kept as written. What Tohyee adds is the follow-up: a
 * finding that needs action stays open until someone closes it (fixed, or
 * decided against), with a date to do it by where the report's own rules
 * give one. Open findings from earlier visits stay on the list, since the
 * assessor asks about them next time.
 */

const MAX_FINDINGS = 300;
const MAX_GRADES = 20;

export type SectionGrade = { section: string; grade: string };

export type DairyFinding = {
  id: string;
  assessmentId: string;
  part: FindingPart;
  section: string | null;
  item: string;
  rating: FindingRating;
  comment: string | null;
  actionBy: string | null;
  /** Whether this rating asks for something to be done. */
  needsAction: boolean;
  /** Needs action and hasn't been closed. */
  open: boolean;
  /** When to do it by: the report's date, else the day after the visit for a critical, else the re-verification date for a co-op area verified incomplete. */
  dueOn: string | null;
  closedOn: string | null;
  closedHow: ClosedHow | null;
  closedNote: string | null;
  closedByEmail: string | null;
};

export type DairyAssessmentSummary = {
  id: string;
  farmId: string;
  supplyNumber: string | null;
  assessedOn: string;
  visitType: string | null;
  assessor: string | null;
  overallResult: string | null;
  sectionGrades: SectionGrade[];
  verificationOutcome: string | null;
  reverifyBy: string | null;
  /** The outcome of a customer incentive audit done at the same visit, as reported. */
  auditOutcome: string | null;
  note: string | null;
  source: "typed" | "ai";
  status: "active" | "removed";
  removedReason: string | null;
  createdByEmail: string;
  createdAt: string;
  findings: number;
  openFindings: number;
};

export type OpenFinding = DairyFinding & { assessedOn: string; supplyNumber: string | null; overdue: boolean };

type AssessmentRow = {
  id: string;
  farm_id: string;
  supply_number: string | null;
  assessed_on: string;
  visit_type: string | null;
  assessor: string | null;
  overall_result: string | null;
  section_grades: SectionGrade[];
  verification_outcome: string | null;
  reverify_by: string | null;
  audit_outcome: string | null;
  note: string | null;
  source: "typed" | "ai";
  status: "active" | "removed";
  removed_reason: string | null;
  created_by_email: string;
  created_at: string;
  findings: number;
  open_findings: number;
};

const NEEDS_ACTION_SQL = NEEDS_ACTION.map((rating) => `'${rating}'`).join(", ");

const SUMMARY_SQL = `
  select a.id::text, a.farm_id::text, a.supply_number, a.assessed_on::text, a.visit_type, a.assessor, a.overall_result, a.section_grades,
         a.verification_outcome, a.reverify_by::text, a.audit_outcome, a.note, a.source, a.status, a.removed_reason, a.created_by_email, a.created_at::text,
         count(f.id)::int as findings,
         count(f.id) filter (where f.closed_on is null and f.rating in (${NEEDS_ACTION_SQL}))::int as open_findings
    from dairy_assessments a left join dairy_assessment_findings f on f.assessment_id = a.id`;

function toSummary(row: AssessmentRow): DairyAssessmentSummary {
  return {
    id: row.id,
    farmId: row.farm_id,
    supplyNumber: row.supply_number,
    assessedOn: row.assessed_on,
    visitType: row.visit_type,
    assessor: row.assessor,
    overallResult: row.overall_result,
    sectionGrades: row.section_grades,
    verificationOutcome: row.verification_outcome,
    reverifyBy: row.reverify_by,
    auditOutcome: row.audit_outcome,
    note: row.note,
    source: row.source,
    status: row.status,
    removedReason: row.removed_reason,
    createdByEmail: row.created_by_email,
    createdAt: row.created_at,
    findings: row.findings,
    openFindings: row.open_findings,
  };
}

type FindingRow = {
  id: string;
  assessment_id: string;
  part: FindingPart;
  section: string | null;
  item: string;
  rating: FindingRating;
  comment: string | null;
  action_by: string | null;
  closed_on: string | null;
  closed_how: ClosedHow | null;
  closed_note: string | null;
  closed_by_email: string | null;
  assessed_on: string;
  reverify_by: string | null;
  supply_number: string | null;
};

const FINDING_SQL = `
  select f.id::text, f.assessment_id::text, f.part, f.section, f.item, f.rating, f.comment, f.action_by::text,
         f.closed_on::text, f.closed_how, f.closed_note, f.closed_by_email, a.assessed_on::text, a.reverify_by::text, a.supply_number
    from dairy_assessment_findings f join dairy_assessments a on a.id = f.assessment_id`;

function toFinding(row: FindingRow): DairyFinding {
  const needsAction = NEEDS_ACTION.includes(row.rating);
  return {
    id: row.id,
    assessmentId: row.assessment_id,
    part: row.part,
    section: row.section,
    item: row.item,
    rating: row.rating,
    comment: row.comment,
    actionBy: row.action_by,
    needsAction,
    open: needsAction && row.closed_on === null,
    dueOn: findingDueOn({ rating: row.rating, actionBy: row.action_by, assessedOn: row.assessed_on, reverifyBy: row.reverify_by }),
    closedOn: row.closed_on,
    closedHow: row.closed_how,
    closedNote: row.closed_note,
    closedByEmail: row.closed_by_email,
  };
}

async function summary(tx: OrgTx, id: string): Promise<DairyAssessmentSummary> {
  const row = await tx.query<AssessmentRow>(`${SUMMARY_SQL} where a.id = $1 group by a.id`, [id]);
  if (!row.rows[0]) throw new NotFoundError("Dairy assessment not found.");
  return toSummary(row.rows[0]);
}

/** A farm's dairy assessments, newest first, with how many findings are still open (DA5). Removed ones only when asked. */
export async function listDairyAssessments(tx: OrgTx, input: { farmId: unknown; includeRemoved?: unknown }): Promise<DairyAssessmentSummary[]> {
  const farmId = await requireFarmId(tx, input.farmId);
  const rows = await tx.query<AssessmentRow>(`${SUMMARY_SQL} where a.farm_id = $1 and ($2 or a.status = 'active') group by a.id order by a.assessed_on desc, a.id desc limit 200`, [
    farmId,
    input.includeRemoved === true || input.includeRemoved === "true",
  ]);
  return rows.rows.map(toSummary);
}

/** One assessment with every finding, in the report's order (DA5). */
export async function getDairyAssessment(tx: OrgTx, idInput: unknown): Promise<DairyAssessmentSummary & { items: DairyFinding[] }> {
  await requireFarming(tx);
  const id = requireId(idInput, "assessmentId");
  const assessment = await summary(tx, id);
  await requireFarmAccess(tx, assessment.farmId, "Dairy assessment not found.");
  const rows = await tx.query<FindingRow>(`${FINDING_SQL} where f.assessment_id = $1 order by f.position, f.id`, [id]);
  return { ...assessment, items: rows.rows.map(toFinding) };
}

/**
 * Everything still to put right on a farm, from every visit that isn't
 * removed (DA6): most pressing first, then the earliest date. `dueBy`
 * keeps only findings with a date on or before it.
 */
export async function openDairyFindings(tx: OrgTx, input: { farmId: unknown; dueBy?: unknown; today?: string }): Promise<OpenFinding[]> {
  const farmId = await requireFarmId(tx, input.farmId);
  const dueBy = parseOptionalIsoDate(input.dueBy, "Due by");
  const today = input.today ?? todayIsoDate();
  const rows = await tx.query<FindingRow>(`${FINDING_SQL} where a.farm_id = $1 and a.status = 'active' and f.closed_on is null and f.rating in (${NEEDS_ACTION_SQL}) order by a.assessed_on desc, f.position, f.id`, [farmId]);
  const open = rows.rows.map((row) => {
    const finding = toFinding(row);
    return { ...finding, assessedOn: row.assessed_on, supplyNumber: row.supply_number, overdue: finding.dueOn !== null && finding.dueOn < today };
  });
  const rank = (finding: OpenFinding) => URGENCY.indexOf(finding.rating);
  return open
    .filter((finding) => dueBy === null || (finding.dueOn !== null && finding.dueOn <= dueBy))
    .sort((a, b) => rank(a) - rank(b) || (a.dueOn ?? "9999").localeCompare(b.dueOn ?? "9999"));
}

function grades(input: unknown): SectionGrade[] {
  if (input === undefined || input === null) return [];
  if (!Array.isArray(input)) throw new ValidationError("Section grades are a list of { section, grade }.");
  if (input.length > MAX_GRADES) throw new ValidationError(`An assessment can have at most ${MAX_GRADES} section grades.`);
  const seen = new Set<string>();
  return input.map((raw, index) => {
    const entry = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const section = requireString(entry.section, `Section grade ${index + 1}: section`, { maxLength: 100 }).trim();
    const grade = requireString(entry.grade, `Section grade ${index + 1}: grade`, { maxLength: 30 }).trim();
    if (seen.has(section.toLowerCase())) throw new ValidationError(`${section} is graded twice.`);
    seen.add(section.toLowerCase());
    return { section, grade };
  });
}

type FindingValues = { part: FindingPart; section: string | null; item: string; rating: FindingRating; comment: string | null; actionBy: string | null };

function findingValues(raw: unknown, label: string, assessedOn: string): FindingValues {
  const entry = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const part = entry.part === undefined || entry.part === null || entry.part === "" ? "assessment" : requireOneOf(entry.part, `${label}: part`, FINDING_PARTS);
  const rating = requireOneOf(entry.rating, `${label}: rating`, RATINGS[part] as readonly FindingRating[]);
  const actionBy = parseOptionalIsoDate(entry.actionBy, `${label}: action by`);
  if (actionBy && actionBy < assessedOn) throw new ValidationError(`${label}: the date to act by is before the visit.`);
  if (actionBy && !NEEDS_ACTION.includes(rating)) throw new ValidationError(`${label}: a date to act by goes with a finding that needs action, not "${RATING_WORDS[rating]}".`);
  return {
    part,
    section: optionalString(entry.section, `${label}: section`, { maxLength: 100 }),
    item: requireString(entry.item, `${label}: item`, { maxLength: 150 }).trim(),
    rating,
    comment: optionalString(entry.comment, `${label}: comment`, { maxLength: 2000 }),
    actionBy,
  };
}

async function insertFinding(tx: OrgTx, assessmentId: string, position: number, values: FindingValues): Promise<string> {
  const row = await tx.query<{ id: string }>(
    `insert into dairy_assessment_findings (assessment_id, position, part, section, item, rating, comment, action_by, created_by_email)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id::text`,
    [assessmentId, position, values.part, values.section, values.item, values.rating, values.comment, values.actionBy, tx.actor.email],
  );
  return row.rows[0].id;
}

export type DairyAssessmentInput = {
  farmId: unknown;
  supplyNumber?: unknown;
  assessedOn: unknown;
  visitType?: unknown;
  assessor?: unknown;
  overallResult?: unknown;
  sectionGrades?: unknown;
  verificationOutcome?: unknown;
  reverifyBy?: unknown;
  auditOutcome?: unknown;
  note?: unknown;
  findings?: unknown;
  source?: unknown;
  /** Sending the same key again returns the assessment already saved. */
  operationKey?: string | null;
};

/**
 * Saves an assessment as its report gives it (DA1, DA2): bookkeepers and
 * up. A second one for the same farm dairy on the same day is refused, so
 * a report read twice isn't kept twice.
 */
export async function recordDairyAssessment(tx: OrgTx, input: DairyAssessmentInput): Promise<{ created: boolean; assessment: DairyAssessmentSummary }> {
  requireBooks(tx, "Recording a dairy assessment");
  const farmId = await requireFarmId(tx, input.farmId);
  const assessedOn = parseIsoDate(input.assessedOn, "The visit date");
  if (assessedOn > todayIsoDate()) throw new ValidationError("The visit date is in the future: an assessment is saved once it has happened.");
  const supplyNumber = optionalString(input.supplyNumber, "Supply number", { maxLength: 20 });
  if (input.operationKey) {
    const earlier = await tx.query<{ id: string; farm_id: string; assessed_on: string }>("select id::text, farm_id::text, assessed_on::text from dairy_assessments where operation_key = $1", [input.operationKey]);
    if (earlier.rows[0]) {
      if (earlier.rows[0].farm_id !== farmId || earlier.rows[0].assessed_on !== assessedOn) throw new ConflictError("That idempotencyKey was used for a different dairy assessment.");
      return { created: false, assessment: await summary(tx, earlier.rows[0].id) };
    }
  }
  const visitType = optionalString(input.visitType, "Visit type", { maxLength: 100 });
  const assessor = optionalString(input.assessor, "Assessor", { maxLength: 100 });
  const overallResult = optionalString(input.overallResult, "Overall result", { maxLength: 100 });
  const sectionGrades = grades(input.sectionGrades);
  const verificationOutcome = optionalString(input.verificationOutcome, "Verification outcome", { maxLength: 200 });
  const reverifyBy = parseOptionalIsoDate(input.reverifyBy, "Re-verify by");
  if (reverifyBy && reverifyBy < assessedOn) throw new ValidationError("The re-verification date is before the visit.");
  const auditOutcome = optionalString(input.auditOutcome, "Audit outcome", { maxLength: 200 });
  const note = optionalString(input.note, "Note", { maxLength: 500 });
  const list = input.findings === undefined || input.findings === null ? [] : input.findings;
  if (!Array.isArray(list)) throw new ValidationError("Findings are a list.");
  if (list.length > MAX_FINDINGS) throw new ValidationError(`An assessment can have at most ${MAX_FINDINGS} findings.`);
  const findings = list.map((raw, index) => findingValues(raw, `Finding ${index + 1}`, assessedOn));
  if (!overallResult && !verificationOutcome && !auditOutcome && sectionGrades.length === 0 && findings.length === 0) throw new ValidationError("Give what the report says: an overall result, section grades, a verification or audit outcome, or at least one finding.");

  const same = await tx.query<{ id: string }>("select id::text from dairy_assessments where farm_id = $1 and assessed_on = $2 and status = 'active' and supply_number is not distinct from $3", [farmId, assessedOn, supplyNumber]);
  if (same.rows[0]) throw new ConflictError(`There's already a dairy assessment for ${supplyNumber ? `supply number ${supplyNumber}` : "this farm"} on that day (assessment ${same.rows[0].id}). Add findings to it, or remove it first.`);

  const source = input.source === "ai" ? "ai" : "typed";
  const inserted = await tx.query<{ id: string }>(
    `insert into dairy_assessments (farm_id, supply_number, assessed_on, visit_type, assessor, overall_result, section_grades, verification_outcome, reverify_by, audit_outcome, note, source, operation_key, created_by_email)
     values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12, $13, $14) returning id::text`,
    [farmId, supplyNumber, assessedOn, visitType, assessor, overallResult, JSON.stringify(sectionGrades), verificationOutcome, reverifyBy, auditOutcome, note, source, input.operationKey ?? null, tx.actor.email],
  );
  const id = inserted.rows[0].id;
  for (const [index, values] of findings.entries()) await insertFinding(tx, id, index + 1, values);
  await writeAuditEvent(tx, { eventType: "farming.dairy_assessment_recorded", entityType: "dairy_assessment", entityId: id, details: { farmId, assessedOn, supplyNumber, findings: findings.length, source } });
  return { created: true, assessment: await summary(tx, id) };
}

async function lockAssessment(tx: OrgTx, id: string): Promise<{ farmId: string; status: string; assessedOn: string }> {
  const row = await tx.query<{ farm_id: string; status: string; assessed_on: string }>("select farm_id::text, status, assessed_on::text from dairy_assessments where id = $1 for update", [id]);
  if (!row.rows[0]) throw new NotFoundError("Dairy assessment not found.");
  await requireFarmAccess(tx, row.rows[0].farm_id, "Dairy assessment not found.");
  return { farmId: row.rows[0].farm_id, status: row.rows[0].status, assessedOn: row.rows[0].assessed_on };
}

/** Adds one more finding to an assessment, after the ones it has (DA2). Bookkeepers and up. */
export async function addDairyFinding(tx: OrgTx, assessmentIdInput: unknown, input: unknown): Promise<DairyFinding> {
  await requireFarming(tx);
  requireBooks(tx, "Adding a finding");
  const assessmentId = requireId(assessmentIdInput, "assessmentId");
  const assessment = await lockAssessment(tx, assessmentId);
  if (assessment.status !== "active") throw new ValidationError("That dairy assessment is removed.");
  const values = findingValues(input, "Finding", assessment.assessedOn);
  const count = await tx.query<{ count: number; next: number }>("select count(*)::int as count, coalesce(max(position), 0)::int + 1 as next from dairy_assessment_findings where assessment_id = $1", [assessmentId]);
  if (count.rows[0].count >= MAX_FINDINGS) throw new ValidationError(`An assessment can have at most ${MAX_FINDINGS} findings.`);
  const id = await insertFinding(tx, assessmentId, count.rows[0].next, values);
  await writeAuditEvent(tx, { eventType: "farming.dairy_finding_added", entityType: "dairy_assessment_finding", entityId: id, details: { assessmentId, part: values.part, item: values.item, rating: values.rating } });
  return loadFinding(tx, id);
}

/** One finding, for people who can see its farm. */
export async function getDairyFinding(tx: OrgTx, idInput: unknown): Promise<DairyFinding> {
  await requireFarming(tx);
  const id = requireId(idInput, "findingId");
  const row = await tx.query<{ farm_id: string }>("select a.farm_id::text from dairy_assessment_findings f join dairy_assessments a on a.id = f.assessment_id where f.id = $1", [id]);
  if (!row.rows[0]) throw new NotFoundError("Finding not found.");
  await requireFarmAccess(tx, row.rows[0].farm_id, "Finding not found.");
  return loadFinding(tx, id);
}

async function loadFinding(tx: OrgTx, id: string): Promise<DairyFinding> {
  const row = await tx.query<FindingRow>(`${FINDING_SQL} where f.id = $1`, [id]);
  return toFinding(row.rows[0]);
}

async function lockFinding(tx: OrgTx, idInput: unknown): Promise<{ id: string; rating: string; closedOn: string | null; assessedOn: string }> {
  await requireFarming(tx);
  const id = requireId(idInput, "findingId");
  const row = await tx.query<{ assessment_id: string; rating: string; closed_on: string | null }>("select assessment_id::text, rating, closed_on::text from dairy_assessment_findings where id = $1 for update", [id]);
  if (!row.rows[0]) throw new NotFoundError("Finding not found.");
  const assessment = await lockAssessment(tx, row.rows[0].assessment_id).catch((error) => {
    throw error instanceof NotFoundError ? new NotFoundError("Finding not found.") : error;
  });
  if (assessment.status !== "active") throw new ValidationError("That dairy assessment is removed.");
  return { id, rating: row.rows[0].rating, closedOn: row.rows[0].closed_on, assessedOn: assessment.assessedOn };
}

/**
 * Closes a finding that needs action (DA4): fixed on a day, or decided
 * against ("not_doing", which needs a note saying why). Anyone who records
 * farm work on that farm can, since the person who fixes it is often not
 * the person in the office.
 */
export async function closeDairyFinding(tx: OrgTx, idInput: unknown, input: { how?: unknown; on?: unknown; note?: unknown }): Promise<DairyFinding> {
  const finding = await lockFinding(tx, idInput);
  if (!NEEDS_ACTION.includes(finding.rating)) throw new ValidationError("That finding doesn't need action, so there's nothing to close.");
  if (finding.closedOn) throw new ValidationError("That finding is closed already.");
  const how = input.how === undefined || input.how === null || input.how === "" ? "fixed" : requireOneOf(input.how, "How", CLOSED_HOW);
  const today = todayIsoDate();
  const on = parseOptionalIsoDate(input.on, "The date") ?? today;
  if (on > today) throw new ValidationError("The date is in the future.");
  if (on < finding.assessedOn) throw new ValidationError("The date is before the visit that found it.");
  const note = optionalString(input.note, "Note", { maxLength: 500 });
  if (how === "not_doing" && !note) throw new ValidationError("Say why it isn't being done.");
  await tx.query("update dairy_assessment_findings set closed_on = $2, closed_how = $3, closed_note = $4, closed_by_email = $5, closed_at = now() where id = $1", [finding.id, on, how, note, tx.actor.email]);
  await writeAuditEvent(tx, { eventType: "farming.dairy_finding_closed", entityType: "dairy_assessment_finding", entityId: finding.id, details: { how, on, note } });
  return loadFinding(tx, finding.id);
}

/** Opens a closed finding again (DA4), e.g. closed by mistake. Bookkeepers and up. */
export async function reopenDairyFinding(tx: OrgTx, idInput: unknown): Promise<DairyFinding> {
  requireBooks(tx, "Opening a finding again");
  const finding = await lockFinding(tx, idInput);
  if (!finding.closedOn) throw new ValidationError("That finding is open already.");
  await tx.query("update dairy_assessment_findings set closed_on = null, closed_how = null, closed_note = null, closed_by_email = null, closed_at = null where id = $1", [finding.id]);
  await writeAuditEvent(tx, { eventType: "farming.dairy_finding_reopened", entityType: "dairy_assessment_finding", entityId: finding.id, details: { closedOn: finding.closedOn } });
  return loadFinding(tx, finding.id);
}

/** Removes an assessment saved wrongly: kept, marked removed with the reason, its findings no longer listed as open (DA8). Bookkeepers and up. */
export async function removeDairyAssessment(tx: OrgTx, idInput: unknown, input: { reason: unknown }): Promise<DairyAssessmentSummary> {
  await requireFarming(tx);
  requireBooks(tx, "Removing a dairy assessment");
  const id = requireId(idInput, "assessmentId");
  const reason = requireString(input.reason, "Reason", { maxLength: 500 });
  const assessment = await lockAssessment(tx, id);
  if (assessment.status !== "active") throw new ValidationError("That dairy assessment is removed already.");
  await tx.query("update dairy_assessments set status = 'removed', removed_reason = $2 where id = $1", [id, reason]);
  await writeAuditEvent(tx, { eventType: "farming.dairy_assessment_removed", entityType: "dairy_assessment", entityId: id, details: { reason } });
  return summary(tx, id);
}
