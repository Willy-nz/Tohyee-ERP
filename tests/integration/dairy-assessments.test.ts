import { afterAll, beforeAll, expect, it } from "vitest";
import * as closeRoute from "@/app/api/farming/dairy-findings/[findingId]/close/route";
import * as listRoute from "@/app/api/farming/farms/[farmId]/dairy-assessments/route";
import { findAiTool } from "@/lib/ai/catalogue";
import type { SessionUser } from "@/lib/auth/sessions";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { addDairyFinding, closeDairyFinding, getDairyAssessment, listDairyAssessments, openDairyFindings, recordDairyAssessment, reopenDairyFinding } from "@/lib/farming/dairy-assessments";
import { saveFarm, setFarmingEnabled } from "@/lib/farming/paddocks";
import { addAttachment, addNote, getRecordExtras } from "@/lib/records/extras";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, params, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "dairy-assessment-farm";
type Handler = (request: Request, context: never) => Promise<Response>;

/** Farm dairy assessments (DA1-DA10 in docs/ACCOUNTING-EXAMPLES.md, following common practice, not yet reviewed). */
describeWithDatabase("farm dairy assessments", () => {
  let server: TestServer;
  let owner: SessionUser;
  let viewer: SessionUser;
  const w = {} as Record<string, string>;
  const as = (user: SessionUser) => <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: user.id, email: user.email }, work);
  const context = { source: "ai:test", role: "owner" } as never;

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("dairy-owner@example.com");
    viewer = await createTestUser("dairy-viewer@example.com");
    await createTestOrganisation(owner, ORG);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'viewer')", [ORG, viewer.id]);
    await as(owner)((tx) => setFarmingEnabled(tx, { enabled: true }));
    w.farm = (await as(owner)((tx) => saveFarm(tx, { name: "River Flat" })))[0].id;
  });

  afterAll(async () => {
    await server?.teardown();
  });

  it("DA1, DA2, DA3 saves the report as given; each finding that needs action is open, with a date where the report's rules give one", async () => {
    const saved = await as(owner)((tx) =>
      recordDairyAssessment(tx, {
        farmId: w.farm,
        supplyNumber: "12345",
        assessedOn: "2025-02-13",
        visitType: "Modified Sanitation & Structures Assessment",
        assessor: "Pat Assessor",
        overallResult: "Satisfactory",
        sectionGrades: [
          { section: "Quality Management", grade: "B to A" },
          { section: "Premise Hygiene", grade: "B" },
        ],
        verificationOutcome: "Verified Incomplete",
        reverifyBy: "2025-04-30",
        findings: [
          { section: "Quality Management", item: "Animal Health Records", rating: "major_revisit", comment: "Treatments not recorded per cow.", actionBy: "2025-03-13" },
          { section: "Premise Hygiene", item: "Tanker Roadways", rating: "minor", comment: "Weeds on the side of the tanker track." },
          { section: "Quality Management", item: "Milking Machine Test", rating: "commendation" },
          { section: "Premise Hygiene", item: "Milk Room", rating: "critical", comment: "Made up for the example." },
          { part: "co_op", item: "Animal Wellbeing Plan", rating: "verified_complete" },
          { part: "co_op", item: "Winter Grazing Management", rating: "verified_incomplete", comment: "Chosen not to take part." },
          { part: "records", item: "Crops", rating: "none", comment: "Crops grazed weren't in the records sent in." },
          { part: "records", item: "Cow Numbers", rating: "comprehensive" },
        ],
      }),
    );
    expect(saved.created).toBe(true);
    expect(saved.assessment).toMatchObject({ supplyNumber: "12345", assessedOn: "2025-02-13", overallResult: "Satisfactory", verificationOutcome: "Verified Incomplete", reverifyBy: "2025-04-30", source: "typed", findings: 8, openFindings: 5, sectionGrades: [{ section: "Quality Management", grade: "B to A" }, { section: "Premise Hygiene", grade: "B" }] });
    w.assessment = saved.assessment.id;
    const detail = await as(owner)((tx) => getDairyAssessment(tx, w.assessment));
    expect(detail.items.map((item) => [item.item, item.rating, item.open, item.dueOn])).toEqual([
      ["Animal Health Records", "major_revisit", true, "2025-03-13"],
      ["Tanker Roadways", "minor", true, null],
      ["Milking Machine Test", "commendation", false, null],
      // A critical with no date: the day after the visit.
      ["Milk Room", "critical", true, "2025-02-14"],
      ["Animal Wellbeing Plan", "verified_complete", false, null],
      // A co-op area verified incomplete: the re-verification date.
      ["Winter Grazing Management", "verified_incomplete", true, "2025-04-30"],
      ["Crops", "none", true, null],
      ["Cow Numbers", "comprehensive", false, null],
    ]);
    for (const item of detail.items) w[item.item] = item.id;
  });

  it("DA2 refuses what a report can't say, and the same visit twice", async () => {
    const run = as(owner);
    const base = { farmId: w.farm, supplyNumber: "12345", overallResult: "Satisfactory" };
    await expect(run((tx) => recordDairyAssessment(tx, { ...base, assessedOn: "2025-02-13" }))).rejects.toThrow("already a dairy assessment for supply number 12345 on that day");
    await expect(run((tx) => recordDairyAssessment(tx, { farmId: w.farm, assessedOn: "2025-02-20" }))).rejects.toThrow("Give what the report says");
    await expect(run((tx) => recordDairyAssessment(tx, { ...base, assessedOn: "2099-01-01" }))).rejects.toThrow("in the future");
    await expect(run((tx) => recordDairyAssessment(tx, { ...base, assessedOn: "2025-02-20", findings: [{ part: "co_op", item: "Effluent", rating: "minor" }] }))).rejects.toThrow("Finding 1: rating must be one of: verified_complete, verified_incomplete, pending.");
    await expect(run((tx) => recordDairyAssessment(tx, { ...base, assessedOn: "2025-02-20", findings: [{ item: "Dairy Water", rating: "compliant", actionBy: "2025-03-01" }] }))).rejects.toThrow('not "Compliant"');
    await expect(run((tx) => recordDairyAssessment(tx, { ...base, assessedOn: "2025-02-20", findings: [{ item: "Dairy Water", rating: "major", actionBy: "2025-01-01" }] }))).rejects.toThrow("before the visit");
    await expect(run((tx) => recordDairyAssessment(tx, { ...base, assessedOn: "2025-02-20", reverifyBy: "2025-02-01" }))).rejects.toThrow("re-verification date is before the visit");
    await expect(run((tx) => recordDairyAssessment(tx, { ...base, assessedOn: "2025-02-20", sectionGrades: [{ section: "Hygiene", grade: "A" }, { section: "hygiene", grade: "B" }] }))).rejects.toThrow("graded twice");
    // A finding from a later re-verification report is added after the rest.
    const added = await run((tx) => addDairyFinding(tx, w.assessment, { part: "records", item: "Nitrogen Fertiliser", rating: "some" }));
    expect(added).toMatchObject({ part: "records", rating: "some", needsAction: false, open: false });
    expect((await run((tx) => getDairyAssessment(tx, w.assessment))).items.at(-1)!.item).toBe("Nitrogen Fertiliser");
  });

  it("DA4, DA6 what's open, most pressing first; closing as fixed or not doing; opening again", async () => {
    const run = as(owner);
    const open = await run((tx) => openDairyFindings(tx, { farmId: w.farm, today: "2025-03-01" }));
    expect(open.map((finding) => [finding.item, finding.dueOn, finding.overdue, finding.assessedOn])).toEqual([
      ["Milk Room", "2025-02-14", true, "2025-02-13"],
      ["Animal Health Records", "2025-03-13", false, "2025-02-13"],
      ["Winter Grazing Management", "2025-04-30", false, "2025-02-13"],
      ["Crops", null, false, "2025-02-13"],
      ["Tanker Roadways", null, false, "2025-02-13"],
    ]);
    // Due on or before a day: only findings with a date.
    expect((await run((tx) => openDairyFindings(tx, { farmId: w.farm, dueBy: "2025-03-13", today: "2025-03-01" }))).map((finding) => finding.item)).toEqual(["Milk Room", "Animal Health Records"]);

    const fixed = await run((tx) => closeDairyFinding(tx, w["Milk Room"], { on: "2025-02-14", note: "Cleaned and checked" }));
    expect(fixed).toMatchObject({ open: false, closedOn: "2025-02-14", closedHow: "fixed", closedNote: "Cleaned and checked", closedByEmail: owner.email });
    await expect(run((tx) => closeDairyFinding(tx, w["Winter Grazing Management"], { how: "not_doing" }))).rejects.toThrow("Say why it isn't being done.");
    const declined = await run((tx) => closeDairyFinding(tx, w["Winter Grazing Management"], { how: "not_doing", on: "2025-02-20", note: "We chose not to take part" }));
    expect(declined).toMatchObject({ open: false, closedHow: "not_doing" });
    await expect(run((tx) => closeDairyFinding(tx, w["Milk Room"], {}))).rejects.toThrow("closed already");
    await expect(run((tx) => closeDairyFinding(tx, w["Milking Machine Test"], {}))).rejects.toThrow("doesn't need action");
    await expect(run((tx) => closeDairyFinding(tx, w["Crops"], { on: "2025-02-01" }))).rejects.toThrow("before the visit that found it");
    await expect(run((tx) => closeDairyFinding(tx, w["Crops"], { on: "2099-01-01" }))).rejects.toThrow("in the future");
    expect((await run((tx) => listDairyAssessments(tx, { farmId: w.farm })))[0].openFindings).toBe(3);

    const again = await run((tx) => reopenDairyFinding(tx, w["Milk Room"]));
    expect(again).toMatchObject({ open: true, closedOn: null, closedHow: null });
    await expect(run((tx) => reopenDairyFinding(tx, w["Milk Room"]))).rejects.toThrow("open already");
    await run((tx) => closeDairyFinding(tx, w["Milk Room"], { on: "2025-02-14" }));
  });

  it("DA5, DA7 open findings from an earlier visit stay on the list after the next one; viewers see but don't change", async () => {
    const run = as(owner);
    const next = await run((tx) => recordDairyAssessment(tx, { farmId: w.farm, supplyNumber: "12345", assessedOn: "2026-02-10", visitType: "Full Assessment", overallResult: "Satisfactory", findings: [{ section: "Plant & Equipment Structures", item: "Air System", rating: "minor" }] }));
    w.second = next.assessment.id;
    expect((await run((tx) => listDairyAssessments(tx, { farmId: w.farm }))).map((assessment) => [assessment.assessedOn, assessment.openFindings])).toEqual([
      ["2026-02-10", 1],
      ["2025-02-13", 3],
    ]);
    expect((await run((tx) => openDairyFindings(tx, { farmId: w.farm, today: "2026-02-11" }))).map((finding) => [finding.item, finding.assessedOn, finding.overdue])).toEqual([
      ["Animal Health Records", "2025-02-13", true],
      ["Crops", "2025-02-13", false],
      ["Air System", "2026-02-10", false],
      ["Tanker Roadways", "2025-02-13", false],
    ]);
    // The same supply number on another day is another visit; another farm dairy on the same day is too.
    expect((await run((tx) => recordDairyAssessment(tx, { farmId: w.farm, supplyNumber: "67890", assessedOn: "2026-02-10", overallResult: "Satisfactory" }))).created).toBe(true);

    const seen = await (listRoute.GET as Handler)(apiRequest(`/api/farming/farms/${w.farm}/dairy-assessments?organisationId=${ORG}`, { cookie: await sessionCookieFor(viewer) }), params({ farmId: w.farm }) as never);
    expect(seen.status).toBe(200);
    expect(((await seen.json()) as { assessments: unknown[] }).assessments).toHaveLength(3);
    const refusedSave = await (listRoute.POST as Handler)(apiRequest(`/api/farming/farms/${w.farm}/dairy-assessments`, { method: "POST", cookie: await sessionCookieFor(viewer), body: { organisationId: ORG, assessedOn: "2026-03-01", overallResult: "Satisfactory" } }), params({ farmId: w.farm }) as never);
    expect(refusedSave.status).toBe(403);
    const refusedClose = await (closeRoute.POST as Handler)(apiRequest(`/api/farming/dairy-findings/${w["Crops"]}/close`, { method: "POST", cookie: await sessionCookieFor(viewer), body: { organisationId: ORG } }), params({ findingId: w["Crops"] }) as never);
    expect(refusedClose.status).toBe(403);
    const closed = await (closeRoute.POST as Handler)(apiRequest(`/api/farming/dairy-findings/${w["Crops"]}/close`, { method: "POST", cookie: await sessionCookieFor(owner), body: { organisationId: ORG, on: "2025-06-30", note: "Records updated" } }), params({ findingId: w["Crops"] }) as never);
    expect(closed.status).toBe(200);
    expect(await closed.json()).toMatchObject({ open: false, closedHow: "fixed", closedOn: "2025-06-30" });
  });

  it("DA9 the AI saves one from a report, once; reads what's open; closes a finding", async () => {
    const record = findAiTool("record_dairy_assessment")!;
    expect(record.level).toBe("draft");
    const args = { assessedOn: "2026-11-26", supplyNumber: "12345", visitType: "Modified Sanitation Assessment", overallResult: "Satisfactory", auditOutcome: "Verified, awaiting the co-op's review", note: "From the report emailed 26 Nov 2026", findings: [{ item: "Farm Dairy Exterior", section: "Premise Hygiene", rating: "minor", comment: "Algae near the water tanks." }], idempotencyKey: "assessment-2026-11-26" };
    const first = (await as(owner)((tx) => record.run(tx, args, context))) as { created: boolean; assessment: { id: string; source: string; openFindings: number } };
    expect(first).toMatchObject({ created: true, assessment: { source: "ai", openFindings: 1, auditOutcome: "Verified, awaiting the co-op's review" } });
    const again = (await as(owner)((tx) => record.run(tx, args, context))) as { created: boolean; assessment: { id: string } };
    expect(again).toMatchObject({ created: false, assessment: { id: first.assessment.id } });
    w.ai = first.assessment.id;
    const open = (await as(owner)((tx) => findAiTool("open_dairy_findings")!.run(tx, {}, context))) as { findings: Array<{ id: string; item: string }> };
    const exterior = open.findings.find((finding) => finding.item === "Farm Dairy Exterior")!;
    const closed = (await as(owner)((tx) => findAiTool("close_dairy_finding")!.run(tx, { findingId: exterior.id, note: "Water-blasted" }, context))) as { finding: { open: boolean; closedHow: string } };
    expect(closed.finding).toMatchObject({ open: false, closedHow: "fixed" });
    // What's due on the farm lists findings that are overdue or due in the range.
    const due = (await as(owner)((tx) => findAiTool("farm_whats_due")!.run(tx, { farmId: w.farm }, context))) as { dairyAssessmentFindings: Array<{ item: string; overdue: boolean }> };
    expect(due.dairyAssessmentFindings).toEqual([expect.objectContaining({ item: "Animal Health Records", dueOn: "2025-03-13", overdue: true })]);
  });

  it("DA8 removing keeps the assessment, marked removed; its findings leave the open list; the AI's removal shows what it acts on first", async () => {
    const tool = findAiTool("remove_dairy_assessment")!;
    expect(tool.level).toBe("full");
    const preview = (await as(owner)((tx) => tool.run(tx, { assessmentId: w.second, reason: "Wrong farm" }, context))) as { preview: boolean; confirmHash: string; actsOn: Record<string, unknown> };
    expect(preview).toMatchObject({ preview: true, actsOn: { status: "active", assessedDate: "2026-02-10", contactName: "Supply number 12345, 1 findings" } });
    expect((await as(owner)((tx) => getDairyAssessment(tx, w.second))).status).toBe("active");
    const done = (await as(owner)((tx) => tool.run(tx, { assessmentId: w.second, reason: "Wrong farm", confirmHash: preview.confirmHash, idempotencyKey: "remove-assessment-1" }, context))) as { assessment: { status: string; removedReason: string } };
    expect(done.assessment).toMatchObject({ status: "removed", removedReason: "Wrong farm" });
    expect((await as(owner)((tx) => openDairyFindings(tx, { farmId: w.farm }))).map((finding) => finding.item)).toEqual(["Animal Health Records", "Tanker Roadways"]);
    expect((await as(owner)((tx) => listDairyAssessments(tx, { farmId: w.farm }))).map((assessment) => assessment.assessedOn)).toEqual(["2026-11-26", "2026-02-10", "2025-02-13"]);
    expect((await as(owner)((tx) => listDairyAssessments(tx, { farmId: w.farm, includeRemoved: true }))).filter((assessment) => assessment.status === "removed")).toHaveLength(1);
    // Nothing more is added to or closed on a removed assessment; the same visit can be saved again.
    const air = (await as(owner)((tx) => getDairyAssessment(tx, w.second))).items[0].id;
    await expect(as(owner)((tx) => closeDairyFinding(tx, air, {}))).rejects.toThrow("is removed");
    await expect(as(owner)((tx) => addDairyFinding(tx, w.second, { item: "Utensils", rating: "minor" }))).rejects.toThrow("is removed");
    expect((await as(owner)((tx) => recordDairyAssessment(tx, { farmId: w.farm, supplyNumber: "12345", assessedOn: "2026-02-10", overallResult: "Satisfactory" }))).created).toBe(true);
  });

  it("DA11 the report file and notes are kept on the assessment, for people who can see its farm", async () => {
    const pdf = new Uint8Array(Buffer.from("%PDF-1.4 a made-up report"));
    const added = await as(owner)((tx) => addAttachment(tx, "owner", "dairy-assessment", w.assessment, { idempotencyKey: "report-file-1", fileName: "Assessment report.pdf", content: pdf }));
    expect(added).toMatchObject({ created: true, attachment: { fileName: "Assessment report.pdf", contentType: "application/pdf" } });
    await as(owner)((tx) => addNote(tx, "owner", "dairy-assessment", w.assessment, { idempotencyKey: "report-note-1", body: "Assessor happy with the milk room." }));
    const extras = await as(viewer)((tx) => getRecordExtras(tx, "viewer", "dairy-assessment", w.assessment));
    expect(extras).toMatchObject({ recordType: "dairy_assessment", attachments: [{ fileName: "Assessment report.pdf" }], notes: [{ body: "Assessor happy with the milk room." }], canAdd: false });
    await expect(as(owner)((tx) => getRecordExtras(tx, "owner", "dairy-assessment", "999999"))).rejects.toThrow("Dairy assessment not found.");
  });

  it("DA10 an assessment or finding can't be deleted from the database", async () => {
    await expect(as(owner)((tx) => tx.query("delete from dairy_assessment_findings"))).rejects.toThrow();
    await expect(as(owner)((tx) => tx.query("delete from dairy_assessments"))).rejects.toThrow();
  });
});
