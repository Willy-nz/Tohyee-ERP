import { afterAll, beforeAll, expect, it } from "vitest";
import * as readyRoute from "@/app/api/farming/dairy-ready-items/[itemId]/ready/route";
import * as visitRoute from "@/app/api/farming/dairy-visits/[visitId]/route";
import * as listRoute from "@/app/api/farming/farms/[farmId]/dairy-visits/route";
import { findAiTool } from "@/lib/ai/catalogue";
import type { SessionUser } from "@/lib/auth/sessions";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { recordDairyAssessment } from "@/lib/farming/dairy-assessments";
import { addReadyItems, bookDairyVisit, changeDairyVisit, dairyVisitsDue, getDairyVisit, listDairyVisits, removeDairyVisit, removeReadyItem, setReadyItem } from "@/lib/farming/dairy-visits";
import { saveFarm, setFarmingEnabled } from "@/lib/farming/paddocks";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, params, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "dairy-visit-farm";
type Handler = (request: Request, context: never) => Promise<Response>;

/** Booked farm dairy visits (DV1-DV8 in docs/ACCOUNTING-EXAMPLES.md, following common practice, not yet reviewed). */
describeWithDatabase("booked farm dairy visits", () => {
  let server: TestServer;
  let owner: SessionUser;
  let viewer: SessionUser;
  const w = {} as Record<string, string>;
  const as = (user: SessionUser) => <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: user.id, email: user.email }, work);
  const context = { source: "ai:test", role: "owner" } as never;

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("visit-owner@example.com");
    viewer = await createTestUser("visit-viewer@example.com");
    await createTestOrganisation(owner, ORG);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'viewer')", [ORG, viewer.id]);
    await as(owner)((tx) => setFarmingEnabled(tx, { enabled: true }));
    w.farm = (await as(owner)((tx) => saveFarm(tx, { name: "River Flat" })))[0].id;
  });

  afterAll(async () => {
    await server?.teardown();
  });

  it("DV1, DV2 saves a booking from its notice, with a list of things to have ready; refuses dates that can't be", async () => {
    const run = as(owner);
    const saved = await run((tx) =>
      bookDairyVisit(tx, {
        farmId: w.farm,
        supplyNumber: "12345",
        bookedOn: "2025-02-13",
        bookedTime: "12:30 pm",
        assessor: "Pat Assessor",
        covers: "Farm dairy assessment",
        uploadBy: "2025-02-06",
        rescheduleBy: "2025-02-06",
        note: "The milking plant won't be inspected this time.",
        readyItems: ["Milking machine test report", { item: "Water test result", note: "From the lab" }, "milking machine test report"],
      }),
    );
    expect(saved).toMatchObject({ created: true, carriedOver: 0, visit: { supplyNumber: "12345", bookedOn: "2025-02-13", bookedTime: "12:30 pm", uploadBy: "2025-02-06", source: "typed", items: 2, itemsReady: 0 } });
    w.first = saved.visit.id;
    const base = { farmId: w.farm, supplyNumber: "12345" };
    await expect(run((tx) => bookDairyVisit(tx, { ...base, bookedOn: "2025-02-13" }))).rejects.toThrow("already a visit booked for supply number 12345 on that day");
    await expect(run((tx) => bookDairyVisit(tx, { ...base, bookedOn: "2025-03-01", uploadBy: "2025-03-02" }))).rejects.toThrow("send records in by is after the visit");
    await expect(run((tx) => bookDairyVisit(tx, { ...base, bookedOn: "2025-03-01", rescheduleBy: "2025-03-02" }))).rejects.toThrow("reschedule by is after the visit");
    await expect(run((tx) => bookDairyVisit(tx, { ...base, bookedOn: "2025-03-01", readyItems: [""] }))).rejects.toThrow("Item 1");
  });

  it("DV3, DV4 rescheduling keeps the list; things are added, ticked, unticked and taken off", async () => {
    const run = as(owner);
    const moved = await run((tx) => changeDairyVisit(tx, w.first, { bookedOn: "2025-02-14", bookedTime: "9:00 am" }));
    expect(moved).toMatchObject({ bookedOn: "2025-02-14", bookedTime: "9:00 am", assessor: "Pat Assessor", items: 2 });
    await expect(run((tx) => changeDairyVisit(tx, w.first, {}))).rejects.toThrow("Give something to change.");
    await expect(run((tx) => changeDairyVisit(tx, w.first, { bookedOn: "2025-02-01" }))).rejects.toThrow("send records in by is after the visit");

    const added = await run((tx) => addReadyItems(tx, w.first, ["Animal health records", "Water test result"]));
    expect(added.added).toBe(1);
    expect(added.readyItems.map((item) => item.item)).toEqual(["Milking machine test report", "Water test result", "Animal health records"]);
    const [machine, water, health] = added.readyItems.map((item) => item.id);
    const ticked = await run((tx) => setReadyItem(tx, machine, { ready: true, on: "2025-02-10" }));
    expect(ticked[0]).toMatchObject({ ready: true, readyOn: "2025-02-10", readyByEmail: owner.email });
    await expect(run((tx) => setReadyItem(tx, machine, { ready: true }))).rejects.toThrow("ticked as ready already");
    await expect(run((tx) => setReadyItem(tx, water, { ready: false }))).rejects.toThrow("isn't ticked");
    await expect(run((tx) => setReadyItem(tx, water, { ready: true, on: "2099-01-01" }))).rejects.toThrow("in the future");
    await run((tx) => setReadyItem(tx, water, { ready: true, on: "2025-02-11" }));
    expect((await run((tx) => setReadyItem(tx, water, { ready: false })))[1]).toMatchObject({ ready: false, readyOn: null });
    expect((await run((tx) => removeReadyItem(tx, health))).map((item) => item.item)).toEqual(["Milking machine test report", "Water test result"]);
    await expect(run((tx) => setReadyItem(tx, health, { ready: true }))).rejects.toThrow("isn't on the list");
    expect(await run((tx) => getDairyVisit(tx, w.first))).toMatchObject({ items: 2, itemsReady: 1 });
  });

  it("DV5, DV6 a visit is coming, then awaiting its report, then its report is in; getting ready shows what's still to put right", async () => {
    const run = as(owner);
    expect((await run((tx) => listDairyVisits(tx, { farmId: w.farm, today: "2025-02-10" })))[0]).toMatchObject({ state: "coming", assessmentId: null });
    expect((await run((tx) => listDairyVisits(tx, { farmId: w.farm, today: "2025-02-14" })))[0].state).toBe("coming");
    expect((await run((tx) => listDairyVisits(tx, { farmId: w.farm, today: "2025-02-20" })))[0].state).toBe("awaiting_report");
    // Another farm dairy's report doesn't count; this one's does.
    await run((tx) => recordDairyAssessment(tx, { farmId: w.farm, supplyNumber: "67890", assessedOn: "2025-02-14", overallResult: "Satisfactory" }));
    expect((await run((tx) => listDairyVisits(tx, { farmId: w.farm, today: "2025-02-20" })))[0].state).toBe("awaiting_report");
    const report = await run((tx) =>
      recordDairyAssessment(tx, { farmId: w.farm, supplyNumber: "12345", assessedOn: "2025-02-14", overallResult: "Satisfactory", findings: [{ section: "Premise Hygiene", item: "Tanker Roadways", rating: "minor" }, { item: "Dairy Water", rating: "compliant" }] }),
    );
    expect((await run((tx) => listDairyVisits(tx, { farmId: w.farm, today: "2025-02-20" })))[0]).toMatchObject({ state: "report_in", assessmentId: report.assessment.id });

    // Next year's booking: last year's list carried over, nothing ticked, with what's still open from last time.
    const next = await run((tx) => bookDairyVisit(tx, { farmId: w.farm, supplyNumber: "12345", bookedOn: "2026-02-10", covers: "Farm dairy assessment and customer incentive audit", readyItems: ["Evidence for last season's farm records", "Water test result"] }));
    expect(next).toMatchObject({ created: true, carriedOver: 2, visit: { items: 3, itemsReady: 0 } });
    w.second = next.visit.id;
    const ready = await run((tx) => getDairyVisit(tx, w.second, { today: "2026-02-01" }));
    expect(ready.readyItems.map((item) => [item.item, item.note, item.ready])).toEqual([
      ["Milking machine test report", null, false],
      ["Water test result", "From the lab", false],
      ["Evidence for last season's farm records", null, false],
    ]);
    expect(ready.state).toBe("coming");
    expect(ready.stillToPutRight.map((finding) => [finding.item, finding.rating, finding.assessedOn])).toEqual([["Tanker Roadways", "minor", "2025-02-14"]]);
    expect((await run((tx) => listDairyVisits(tx, { farmId: w.farm, today: "2026-02-01" }))).map((visit) => [visit.bookedOn, visit.state])).toEqual([
      ["2026-02-10", "coming"],
      ["2025-02-14", "report_in"],
    ]);
  });

  it("DV7 who can do what; removing keeps the booking, marked removed", async () => {
    const seen = await (listRoute.GET as Handler)(apiRequest(`/api/farming/farms/${w.farm}/dairy-visits?organisationId=${ORG}`, { cookie: await sessionCookieFor(viewer) }), params({ farmId: w.farm }) as never);
    expect(seen.status).toBe(200);
    expect(((await seen.json()) as { visits: unknown[] }).visits).toHaveLength(2);
    const refusedBook = await (listRoute.POST as Handler)(apiRequest(`/api/farming/farms/${w.farm}/dairy-visits`, { method: "POST", cookie: await sessionCookieFor(viewer), body: { organisationId: ORG, bookedOn: "2026-03-01" } }), params({ farmId: w.farm }) as never);
    expect(refusedBook.status).toBe(403);
    const refusedMove = await (visitRoute.PATCH as Handler)(apiRequest(`/api/farming/dairy-visits/${w.second}`, { method: "PATCH", cookie: await sessionCookieFor(viewer), body: { organisationId: ORG, bookedOn: "2026-02-11" } }), params({ visitId: w.second }) as never);
    expect(refusedMove.status).toBe(403);
    const item = (await as(owner)((tx) => getDairyVisit(tx, w.second))).readyItems[0].id;
    const refusedTick = await (readyRoute.POST as Handler)(apiRequest(`/api/farming/dairy-ready-items/${item}/ready`, { method: "POST", cookie: await sessionCookieFor(viewer), body: { organisationId: ORG, ready: true } }), params({ itemId: item }) as never);
    expect(refusedTick.status).toBe(403);
    const tick = await (readyRoute.POST as Handler)(apiRequest(`/api/farming/dairy-ready-items/${item}/ready`, { method: "POST", cookie: await sessionCookieFor(owner), body: { organisationId: ORG, ready: true } }), params({ itemId: item }) as never);
    expect(tick.status).toBe(200);

    const extra = await as(owner)((tx) => bookDairyVisit(tx, { farmId: w.farm, supplyNumber: "67890", bookedOn: "2026-03-05" }));
    const removed = await as(owner)((tx) => removeDairyVisit(tx, extra.visit.id, { reason: "Cancelled by the assessor" }));
    expect(removed).toMatchObject({ status: "removed", removedReason: "Cancelled by the assessor" });
    await expect(as(owner)((tx) => removeDairyVisit(tx, extra.visit.id, { reason: "x" }))).rejects.toThrow("is removed");
    await expect(as(owner)((tx) => addReadyItems(tx, extra.visit.id, ["x"]))).rejects.toThrow("is removed");
    expect(await as(owner)((tx) => listDairyVisits(tx, { farmId: w.farm }))).toHaveLength(2);
    expect(await as(owner)((tx) => listDairyVisits(tx, { farmId: w.farm, includeRemoved: true }))).toHaveLength(3);
    await expect(as(owner)((tx) => tx.query("delete from dairy_visit_ready_items"))).rejects.toThrow();
    await expect(as(owner)((tx) => tx.query("delete from dairy_visit_bookings"))).rejects.toThrow();
  });

  it("DV8 what's due lists a visit, or its date to send records in by, in the range; the AI books one once and ticks a thing off", async () => {
    const run = as(owner);
    await run((tx) => changeDairyVisit(tx, w.second, { uploadBy: "2026-02-03" }));
    expect(await run((tx) => dairyVisitsDue(tx, { farmId: w.farm, from: "2026-02-01", to: "2026-02-07", today: "2026-02-01" }))).toEqual([{ id: w.second, supplyNumber: "12345", bookedOn: "2026-02-10", bookedTime: null, uploadBy: "2026-02-03", items: 3, itemsReady: 1 }]);
    expect((await run((tx) => dairyVisitsDue(tx, { farmId: w.farm, from: "2026-02-08", to: "2026-02-14", today: "2026-02-08" }))).map((visit) => visit.id)).toEqual([w.second]);
    expect(await run((tx) => dairyVisitsDue(tx, { farmId: w.farm, from: "2026-01-01", to: "2026-01-31", today: "2026-01-01" }))).toEqual([]);
    // Last year's visit has its report: it isn't due.
    expect(await run((tx) => dairyVisitsDue(tx, { farmId: w.farm, from: "2025-02-10", to: "2025-02-20", today: "2025-02-10" }))).toEqual([]);

    const book = findAiTool("book_dairy_visit")!;
    expect(book.level).toBe("draft");
    const args = { supplyNumber: "12345", bookedOn: "2027-02-09", bookedTime: "10:00 am", note: "From the booking notice emailed 20 Jan 2027", idempotencyKey: "visit-2027-02-09" };
    const first = (await run((tx) => book.run(tx, args, context))) as { created: boolean; carriedOver: number; visit: { id: string; source: string } };
    expect(first).toMatchObject({ created: true, carriedOver: 3, visit: { source: "ai" } });
    expect(await run((tx) => book.run(tx, args, context))).toMatchObject({ created: false, visit: { id: first.visit.id } });
    const ready = (await run((tx) => findAiTool("get_dairy_visit")!.run(tx, { visitId: first.visit.id }, context))) as { readyItems: Array<{ id: string; item: string }> };
    const ticked = (await run((tx) => findAiTool("set_dairy_visit_item_ready")!.run(tx, { itemId: ready.readyItems[0].id, ready: true }, context))) as { readyItems: Array<{ ready: boolean }> };
    expect(ticked.readyItems[0].ready).toBe(true);
    const remove = findAiTool("remove_dairy_visit")!;
    expect(remove.level).toBe("full");
    const preview = (await run((tx) => remove.run(tx, { visitId: first.visit.id, reason: "Booked by mistake" }, context))) as { preview: boolean; confirmHash: string; actsOn: Record<string, unknown> };
    expect(preview).toMatchObject({ preview: true, actsOn: { status: "active", bookedDate: "2027-02-09", contactName: "Supply number 12345, 3 things to have ready" } });
    const done = (await run((tx) => remove.run(tx, { visitId: first.visit.id, reason: "Booked by mistake", confirmHash: preview.confirmHash, idempotencyKey: "remove-visit-1" }, context))) as { visit: { status: string } };
    expect(done.visit.status).toBe("removed");
    const due = (await run((tx) => findAiTool("farm_whats_due")!.run(tx, { farmId: w.farm, from: "2026-02-08", to: "2026-02-14" }, context))) as { dairyVisits: Array<{ id: string }> };
    expect(due.dairyVisits.map((visit) => visit.id)).toEqual([w.second]);
  });
});
