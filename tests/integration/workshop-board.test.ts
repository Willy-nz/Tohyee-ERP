import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import * as moveRoute from "@/app/api/workshop/jobs/[jobId]/move/route";
import * as summaryRoute from "@/app/api/workshop/summary/route";
import { findAiTool } from "@/lib/ai/catalogue";
import type { SessionUser } from "@/lib/auth/sessions";
import { approveBill, createBill } from "@/lib/bills/service";
import { createContact } from "@/lib/contacts/service";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { getOrganisation } from "@/lib/organisations/registry";
import { updateOrganisationSettings } from "@/lib/organisation-settings/update";
import { connectStore, syncConnection, updateConnectionSettings } from "@/lib/sales-platforms/service";
import { setSalesPlatformFetchForTests } from "@/lib/sales-platforms/shopify";
import { createTaxCode } from "@/lib/tax/codes";
import { getBatch, listBatches, receiveBatch, sendBatch, stillToPay, updateBatch } from "@/lib/workshop/batches";
import { listRates, removeRate, setRate } from "@/lib/workshop/rates";
import { moveJob, workshopSummary } from "@/lib/workshop/board";
import { byUrgency } from "@/lib/workshop/rules";
import { addJob, getJob, linkJobToOrder, listJobProducts, listJobs, listStatusTags, recordJobStage, setStatusTag, updateJob, updateJobSettings } from "@/lib/workshop/jobs";
import { AROHA, CLIENT_ID, CLIENT_SECRET, fakeShopifyStore, type OrderFixture, storeState } from "../helpers/fake-shopify-orders";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, key, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "workshop-board-co";
const SECRET_KEY = "a-test-secret-key-that-is-long-enough-123";
const GST = (amount: string) => [{ title: "GST", rate: 0.15, amount }];
type Handler = (request: Request, context: never) => Promise<Response>;

const order = (id: number, name: string, lines: OrderFixture["lines"], tags: string[] = []): OrderFixture => ({
  id,
  name,
  processedAt: "2026-10-31T20:00:00Z",
  updatedAt: "2026-10-31T20:01:00Z",
  financialStatus: "PAID",
  taxesIncluded: true,
  total: lines.reduce((sum, line) => sum + Number(line.originalTotal), 0).toFixed(2),
  customer: AROHA,
  billingCountry: "NZ",
  lines,
  shipping: [],
  tags,
  transactions: [{ id: id + 2000, kind: "SALE", amount: lines.reduce((sum, line) => sum + Number(line.originalTotal), 0).toFixed(2), processedAt: "2026-10-31T20:00:00Z" }],
});
const pendant = (id: number) => ({ id, name: "Sterling Silver Paw Pendant - Round", sku: "GIFTBOX", quantity: 1, variantId: 3004, originalTotal: "115.00", tax: GST("15.00") });
const kit = (id: number) => ({ id, name: "Impression kit", sku: "CANDLE-L", quantity: 1, variantId: 3001, originalTotal: "23.00", tax: GST("3.00") });

/** The Workshop board, dashboard and the shop's own status (WKB1-WKB8, WKS1-WKS6 in docs/ACCOUNTING-EXAMPLES.md, following common practice, not yet reviewed). */
describeWithDatabase("workshop board, dashboard and shop status", () => {
  let server: TestServer;
  let owner: SessionUser;
  let viewer: SessionUser;
  const savedKey = process.env.TOHYEE_SECRET_KEY;
  const w = {} as Record<string, string>;
  const state = storeState();
  let sync: (at: string) => Promise<unknown>;
  const as = (user: SessionUser) => <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: user.id, email: user.email }, work);
  const run = <T>(work: (tx: OrgTx) => Promise<T>) => as(owner)(work);
  const context = { source: "ai-test", role: "owner" } as never;
  const byOrder = async (name: string, kind: "piece" | "kit") => (await run((tx) => listJobs(tx, { state: "all" }))).find((job) => job.orderName === name && job.kind === kind)!;

  beforeAll(async () => {
    server = await startTestServer();
    process.env.TOHYEE_SECRET_KEY = SECRET_KEY;
    owner = await createTestUser("jade@workshop-board.nz", { serverAdmin: true });
    viewer = await createTestUser("viewer@workshop-board.nz");
    await createTestOrganisation(owner, ORG);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'viewer')", [ORG, viewer.id]);
    await run(async (tx) => {
      await createTaxCode(tx, { idempotencyKey: key("tax"), code: "EXPORT", label: "Exports", category: "zero_rated", rate: "0", effectiveFrom: "2010-10-01" });
      await updateOrganisationSettings(tx, { gstNumber: "123-456-789", gstRegistered: true, exportTaxCode: "EXPORT" });
    });
    setSalesPlatformFetchForTests(fakeShopifyStore(state));
    const record = (await getOrganisation(ORG))!;
    const actor = { userId: owner.id, email: owner.email };
    const connection = await connectStore(record, actor, { platform: "shopify", storeDomain: "glenmore", authMethod: "client_credentials", clientId: CLIENT_ID, clientSecret: CLIENT_SECRET }, { webhookOrigin: null, now: new Date("2026-10-01T00:03:01Z") });
    await run((tx) =>
      updateConnectionSettings(tx, connection.id, {
        postToAccounts: true,
        startDate: "2026-10-01",
        newClearingAccount: { code: "1010", name: "Shopify clearing" },
        payoutAccountCode: "1000",
        feesAccountCode: "6020",
        salesAccountCode: "4000",
        shippingAccountCode: "4000",
        taxCodes: [{ rate: "15", taxCode: "GST" }],
        untaxedTaxCode: "ZERO",
        newSalesWhenSentAccount: { code: "2350", name: "Income in advance" },
      }),
    );
    sync = (at) => {
      setSalesPlatformFetchForTests(fakeShopifyStore(state));
      return syncConnection(record, connection.id, undefined, new Date(at));
    };
    await sync("2026-10-01T01:00:00Z");
    const item = (await run((tx) => tx.query<{ id: string }>("select id from items where code = 'GIFTBOX'"))).rows[0];
    const supplier = (await run((tx) => createContact(tx, { idempotencyKey: key("c"), name: "Silver Co", isSupplier: true }))).contact;
    const bill = await run((tx) =>
      createBill(tx, { idempotencyKey: key("bill"), contactId: supplier.id, billDate: "2026-10-01", dueDate: "2026-10-20", supplierInvoiceNumber: "S-1", amountsMode: "exclusive", lines: [{ itemId: item.id, description: "Pendants", quantity: "5", unitPrice: "20.00", accountCode: "1400", taxCode: "GST" }] }),
    );
    await run((tx) => approveBill(tx, bill.bill.id, { idempotencyKey: key("a") }));
    await run((tx) => updateJobSettings(tx, { enabled: true }));
  });
  afterEach(() => setSalesPlatformFetchForTests(null));
  afterAll(async () => {
    process.env.TOHYEE_SECRET_KEY = savedKey;
    await server?.teardown();
  });

  it("WKS1, WKS3 the shop's order tags come in, and a status tag moves the order's jobs on, the day it's first seen", async () => {
    state.orders.push(order(7001, "#1001", [pendant(8001)], ["sterling-silver", "⋮⋮ Status ➡ In production"]));
    state.orders.push(order(7002, "#1002", [pendant(8002)], ["sterling-silver"]));
    state.orders.push(order(7003, "#1003", [pendant(8003)], ["⋮⋮ Status ➡ Shipping soon"]));
    await sync("2026-11-01T01:00:00Z");
    const made = await byOrder("#1001", "piece");
    w.inProduction = made.id;
    expect(made).toMatchObject({ reached: "impression_received", waitingOn: "sent_to_casting", state: "open", daysAtStage: 0 });
    const detail = await run((tx) => getJob(tx, made.id));
    expect(detail.events).toEqual([expect.objectContaining({ stage: "impression_received", source: "shop", note: 'From the shop\'s status "⋮⋮ Status ➡ In production".', createdByEmail: "the shop's status", undone: false })]);
    expect(detail.stages.find((entry) => entry.stage === "impression_received")).toMatchObject({ how: "recorded" });
    // No status tag: left where the books put it. "Shipping soon" is polished.
    expect(await byOrder("#1002", "piece")).toMatchObject({ reached: "paid", waitingOn: "impression_received" });
    w.plain = (await byOrder("#1002", "piece")).id;
    expect(await byOrder("#1003", "piece")).toMatchObject({ reached: "polished", waitingOn: "sent_to_client" });
    // Read again: nothing is recorded twice.
    await sync("2026-11-01T02:00:00Z");
    expect((await run((tx) => getJob(tx, made.id))).events).toHaveLength(1);
  });

  it("WKS2 each tag's meaning is taken from its words until a person says; saying moves the jobs at once", async () => {
    expect(await run((tx) => listStatusTags(tx))).toEqual([
      { tag: "⋮⋮ Status ➡ In production", key: "in production", stage: "impression_received", chosen: false, orders: 1 },
      { tag: "⋮⋮ Status ➡ Shipping soon", key: "shipping soon", stage: "polished", chosen: false, orders: 1 },
      { tag: "sterling-silver", key: "sterling silver", stage: "none", chosen: false, orders: 2 },
    ]);
    await expect(as(viewer)((tx) => setStatusTag(tx, { tag: "sterling-silver", stage: "polished" }))).rejects.toThrow();
    await expect(run((tx) => setStatusTag(tx, { tag: "sterling-silver", stage: "sent_to_casting" }))).rejects.toThrow();
    // This shop decides "Shipping soon" means sent: its job is finished.
    const said = await run((tx) => setStatusTag(tx, { tag: "⋮⋮ Status ➡ Shipping soon", stage: "sent_to_client" }));
    expect(said).toMatchObject({ tag: { key: "shipping soon", stage: "sent_to_client", chosen: true }, jobsMoved: 1 });
    expect(await byOrder("#1003", "piece")).toMatchObject({ reached: "sent_to_client", state: "done" });
  });

  it("WKS4, WKS5 a status only moves a job on; a later tag moves it further, and 'completed' finishes it", async () => {
    // The tag is taken off #1001: nothing goes back.
    state.orders[0].tags = ["sterling-silver"];
    state.orders[0].updatedAt = "2026-11-02T00:00:00Z";
    // #1002 gets "Completed".
    state.orders[1].tags = ["⋮⋮ Status ➡ Completed"];
    state.orders[1].updatedAt = "2026-11-02T00:00:00Z";
    await sync("2026-11-02T01:00:00Z");
    expect(await byOrder("#1001", "piece")).toMatchObject({ reached: "impression_received", state: "open" });
    expect(await byOrder("#1002", "piece")).toMatchObject({ reached: "sent_to_client", state: "done" });
  });

  it("WKS6 a kit sold on its own is finished when the shop sends it; a kit a piece uses waits for its impression", async () => {
    state.orders.push({ ...order(7004, "#1004", [kit(8004)]), updatedAt: "2026-11-02T01:30:00Z" });
    state.orders.push({ ...order(7005, "#1005", [pendant(8005), kit(8006)]), updatedAt: "2026-11-02T01:30:00Z" });
    await sync("2026-11-02T02:00:00Z");
    expect(await byOrder("#1004", "kit")).toMatchObject({ reached: "paid", waitingOn: "kit_sent", state: "open" });
    // The shop sends both kits, and tags the kit-only order completed (which a kit has no stage for).
    Object.assign(state.orders[3], { fulfilmentStatus: "FULFILLED", fulfilments: [{ id: 9904, createdAt: "2026-11-02T22:00:00Z", lines: [{ lineId: 8004, quantity: 1 }] }], tags: ["⋮⋮ Status ➡ Completed"], updatedAt: "2026-11-02T22:00:01Z" });
    Object.assign(state.orders[4], { fulfilmentStatus: "PARTIALLY_FULFILLED", fulfilments: [{ id: 9905, createdAt: "2026-11-02T22:00:00Z", lines: [{ lineId: 8006, quantity: 1 }] }], updatedAt: "2026-11-02T22:00:01Z" });
    await sync("2026-11-03T01:00:00Z");
    expect(await byOrder("#1004", "kit")).toMatchObject({ reached: "kit_sent", waitingOn: null, state: "done", piecesUsingKit: 0 });
    expect(await byOrder("#1005", "kit")).toMatchObject({ reached: "kit_sent", waitingOn: "impression_received", state: "open", piecesUsingKit: 1 });
    w.withKit = (await byOrder("#1005", "piece")).id;
    w.kit = (await byOrder("#1005", "kit")).id;
  });

  it("WKB2, WKB3 moving a job forward does what the stage means: records it, or puts the piece in today's batch", async () => {
    await expect(as(viewer)((tx) => moveJob(tx, w.withKit, { stage: "impression_received" }))).rejects.toThrow();
    await expect(run((tx) => moveJob(tx, w.withKit, { stage: "paid" }))).rejects.toThrow('can\'t go back past "Kit sent": the shop says so: change it in the shop.');
    await expect(run((tx) => moveJob(tx, w.kit, { stage: "polished" }))).rejects.toThrow('has no "Polished and finished" stage');
    await expect(run((tx) => moveJob(tx, w.withKit, { stage: "sent_to_casting" }))).rejects.toThrow("has no impression received yet");
    // The impression arrives: recorded today, on the kit, so the kit job is finished too.
    expect(await run((tx) => moveJob(tx, w.withKit, { stage: "impression_received" }))).toMatchObject({ reached: "impression_received", waitingOn: "sent_to_casting" });
    expect(await run((tx) => getJob(tx, w.kit))).toMatchObject({ state: "done" });
    // Two pieces dragged to casting on the same day travel in one batch.
    const first = await run((tx) => moveJob(tx, w.withKit, { stage: "sent_to_casting" }));
    expect(first).toMatchObject({ reached: "sent_to_casting", waitingOn: "casting_received" });
    const second = await run((tx) => moveJob(tx, w.inProduction, { stage: "sent_to_casting" }));
    expect(second.batches).toHaveLength(1);
    expect(second.batches[0].batchId).toBe(first.batches[0].batchId);
    w.batch = first.batches[0].batchId;
    const batch = await run((tx) => getBatch(tx, w.batch));
    expect(batch).toMatchObject({ kind: "casting", pieces: 2, back: 0 });
    expect(batch.note).toContain("Casting: 2 pieces");
    await expect(run((tx) => moveJob(tx, w.withKit, { stage: "sent_to_casting" }))).resolves.toMatchObject({ reached: "sent_to_casting" });
    await expect(run((tx) => moveJob(tx, w.withKit, { stage: "plating_received" }))).rejects.toThrow('has no "Plating received" stage');
  });

  it("WKB4 moving to 'casting received' records the piece back, right, today; a piece can be moved on past stages nobody recorded", async () => {
    expect(await run((tx) => moveJob(tx, w.withKit, { stage: "casting_received" }))).toMatchObject({ reached: "casting_received", waitingOn: "polished", redo: null });
    expect(await run((tx) => getBatch(tx, w.batch))).toMatchObject({ pieces: 2, back: 1 });
    await expect(run((tx) => moveJob(tx, w.withKit, { stage: "casting_received" }))).resolves.toMatchObject({ reached: "casting_received" });
    expect(await run((tx) => moveJob(tx, w.withKit, { stage: "polished" }))).toMatchObject({ reached: "polished", waitingOn: "sent_to_client" });
    // A hand-made job that was finished before Workshop was turned on: straight to polished.
    const old = await run((tx) => addJob(tx, { description: "Silver paw ring" }));
    w.old = old.job.id;
    await expect(run((tx) => moveJob(tx, w.old, { stage: "paid" }))).rejects.toThrow("comes from the job's invoice and its payment");
    await expect(run((tx) => moveJob(tx, w.old, { stage: "casting_received" }))).rejects.toThrow("isn't away at casting");
    expect(await run((tx) => moveJob(tx, w.old, { stage: "polished" }))).toMatchObject({ reached: "polished", waitingOn: "sent_to_client" });
  });

  it("WKB5 moving a job back undoes what a person recorded; what comes from the shop, the books or a batch says where to change it", async () => {
    // Polished is undone; the casting batch stays where it is.
    expect(await run((tx) => moveJob(tx, w.withKit, { stage: "casting_received" }))).toMatchObject({ reached: "casting_received", waitingOn: "polished" });
    await expect(run((tx) => moveJob(tx, w.withKit, { stage: "impression_received" }))).rejects.toThrow('can\'t go back past "Sent to casting": it\'s in a batch: change that under Casting and plating.');
    await expect(run((tx) => moveJob(tx, w.withKit, { stage: "invoiced" }))).rejects.toThrow("can't go back past");
    expect(await run((tx) => moveJob(tx, w.old, { stage: "impression_received" }))).toMatchObject({ reached: null, waitingOn: "invoiced" });
    // A finished job can be brought back when "sent" was a person's (or the shop status's) word.
    const done = await byOrder("#1002", "piece");
    expect(await run((tx) => moveJob(tx, done.id, { stage: "paid" }))).toMatchObject({ reached: "paid", state: "open" });
    await expect(run((tx) => moveJob(tx, w.kit, { stage: "paid" }))).rejects.toThrow('can\'t go back past "Kit sent": the shop says so: change it in the shop.');
  });

  it("WKB6, WKB7, WKB8 the dashboard counts from the jobs: open, late, finished this week, what needs a look, and what's away", async () => {
    await run((tx) => updateJob(tx, w.old, { promisedOn: "2026-11-01" }));
    await run((tx) => recordJobStage(tx, w.plain, { stage: "impression_received", on: "2026-11-05" }));
    const today = (await run((tx) => workshopSummary(tx))).today;
    const summary = await run((tx) => workshopSummary(tx));
    const jobs = await run((tx) => listJobs(tx, { state: "all" }));
    const open = jobs.filter((job) => job.state === "open");
    expect(summary.active).toBe(open.length);
    expect(summary.late).toBe(1);
    expect(summary.away).toBe(1);
    expect(summary.byStage.reduce((sum, entry) => sum + entry.jobs, 0)).toBe(open.length);
    // Only what was finished in the last 7 days: the kits the shop sent on 3 Nov aren't in it.
    const weekAgo = new Date(Date.parse(`${today}T00:00:00Z`) - 6 * 86_400_000).toISOString().slice(0, 10);
    expect(summary.doneThisWeek).toBe(jobs.filter((job) => job.state === "done" && job.reachedOn! >= weekAgo).length);
    expect(summary.doneThisWeek).toBeGreaterThan(0);
    expect(summary.finishedByWeek).toHaveLength(12);
    expect(summary.finishedByWeek.at(-1)!.jobs).toBe(summary.doneThisWeek);
    expect(summary.batchesAway).toEqual([expect.objectContaining({ batchId: w.batch, kind: "casting", pieces: 2, back: 1, days: 0 })]);
    expect(summary.workInProgress).toBeNull();
    // Late comes first; #1002 has waited on the workshop since 5 Nov.
    expect(summary.attention[0]).toMatchObject({ jobId: w.old, why: expect.stringContaining("Promised by 2026-11-01") });
    expect(summary.attention.find((entry) => entry.jobId === w.plain)?.why).toMatch(/^Waiting on "Sent to casting" for \d+ days$/);
    // A casting back to be redone is pointed at.
    await run((tx) => receiveBatch(tx, w.batch, { items: [{ jobId: w.inProduction, outcome: "redo", note: "Porous" }] }));
    const after = await run((tx) => workshopSummary(tx));
    expect(after).toMatchObject({ toRedo: 1, away: 0, batchesAway: [] });
    expect(after.attention.find((entry) => entry.jobId === w.inProduction)?.why).toBe("Casting came back to be redone");
    expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("the AI's tools and the screen's routes do the same", async () => {
    expect(findAiTool("move_workshop_job")).toMatchObject({ level: "draft" });
    expect(await run((tx) => findAiTool("workshop_summary")!.run(tx, {}, context))).toMatchObject({ toRedo: 1 });
    const tags = (await run((tx) => findAiTool("list_workshop_status_tags")!.run(tx, {}, context))) as { tags: Array<{ key: string }> };
    expect(tags.tags.map((tag) => tag.key)).toContain("completed");
    const moved = (await run((tx) => findAiTool("move_workshop_job")!.run(tx, { jobId: w.old, stage: "impression_received" }, context))) as { job: { reached: string } };
    expect(moved.job.reached).toBe("impression_received");
    expect((await run((tx) => getJob(tx, w.old))).events.at(-1)).toMatchObject({ source: "ai" });
    const ownerCookie = await sessionCookieFor(owner);
    const viewerCookie = await sessionCookieFor(viewer);
    const read = await (summaryRoute.GET as Handler)(apiRequest(`/api/workshop/summary?organisationId=${ORG}`, { cookie: viewerCookie }), {} as never);
    expect(read.status).toBe(200);
    const refused = await (moveRoute.POST as Handler)(apiRequest(`/api/workshop/jobs/${w.old}/move`, { method: "POST", cookie: viewerCookie, body: { organisationId: ORG, stage: "polished" } }), { params: Promise.resolve({ jobId: w.old }) } as never);
    expect(refused.status).toBe(403);
    const done = await (moveRoute.POST as Handler)(apiRequest(`/api/workshop/jobs/${w.old}/move`, { method: "POST", cookie: ownerCookie, body: { organisationId: ORG, stage: "polished" } }), { params: Promise.resolve({ jobId: w.old }) } as never);
    expect(done.status).toBe(200);
    expect(((await done.json()) as { job: { reached: string } }).job.reached).toBe("polished");
  });

  it("WKD1-WKD4 the usual turnaround gives each job a due day; a promised day wins; admins set it", async () => {
    const today = (await run((tx) => workshopSummary(tx))).today;
    const ago = (days: number) => new Date(Date.parse(`${today}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
    // #1002's impression arrived on 5 Nov. No turnaround yet: nothing is due.
    expect(await run((tx) => getJob(tx, w.plain))).toMatchObject({ dueOn: null, dueFrom: null, late: false });
    await expect(run((tx) => updateJobSettings(tx, { pieceWeeks: 0 }))).rejects.toThrow("Weeks to make a piece must be a whole number from 1 to 52, or empty.");
    await expect(as(viewer)((tx) => updateJobSettings(tx, { pieceWeeks: 6 }))).rejects.toThrow("admin");
    expect((await run((tx) => updateJobSettings(tx, { pieceWeeks: "6", platedExtraWeeks: 2, kitWorkingDays: 2 }))).turnaround).toEqual({ pieceWeeks: 6, platedExtraWeeks: 2, kitWorkingDays: 2 });
    expect(await run((tx) => getJob(tx, w.plain))).toMatchObject({ dueOn: "2026-12-17", dueFrom: "turnaround" });
    // A plated piece whose impression came in 60 days ago was due 8 weeks after: 4 days ago.
    const plated = (await run((tx) => addJob(tx, { description: "Vermeil nose print", plated: true }))).job;
    w.platedLate = plated.id;
    expect(plated).toMatchObject({ dueOn: null });
    const late = await run((tx) => recordJobStage(tx, plated.id, { stage: "impression_received", on: ago(60) }));
    expect(late).toMatchObject({ dueOn: ago(4), dueFrom: "turnaround", late: true, urgency: { level: "overdue", rank: 0, why: `Due by ${ago(4)}, 4 days ago`, dueIn: -4 } });
    // Not plated after all: 6 weeks, 18 days ago.
    expect(await run((tx) => updateJob(tx, plated.id, { plated: false }))).toMatchObject({ dueOn: ago(18), late: true });
    // A day promised on the job is used instead.
    expect(await run((tx) => updateJob(tx, plated.id, { promisedOn: ago(-10) }))).toMatchObject({ dueOn: ago(-10), dueFrom: "promised", late: false, urgency: { level: "slow" } });
    expect(await run((tx) => updateJob(tx, plated.id, { promisedOn: null, plated: true }))).toMatchObject({ dueOn: ago(4), late: true });
    // A kit is due two working days after it was added, until it's sent.
    const kitJob = (await run((tx) => addJob(tx, { kind: "kit", description: "Free kit" }))).job;
    expect(kitJob).toMatchObject({ dueFrom: "turnaround", late: false });
    expect(kitJob.dueOn! > today).toBe(true);
    expect(await run((tx) => recordJobStage(tx, kitJob.id, { stage: "kit_sent" }))).toMatchObject({ dueOn: null, state: "done" });
    // The dashboard counts what's past its due day, promised or not.
    expect((await run((tx) => workshopSummary(tx))).attention.find((entry) => entry.jobId === plated.id)).toMatchObject({ level: "overdue", why: `Due by ${ago(4)}, 4 days ago` });
    // Emptied: no due days again.
    await run((tx) => updateJobSettings(tx, { pieceWeeks: null, platedExtraWeeks: "", kitWorkingDays: null }));
    expect(await run((tx) => getJob(tx, plated.id))).toMatchObject({ dueOn: null, late: false });
    await run((tx) => updateJobSettings(tx, { pieceWeeks: 6, platedExtraWeeks: 2, kitWorkingDays: 2 }));
  });

  it("WKD5, WKD6 a rush is marked on the job or by a tag on its order, and sorts first after the overdue", async () => {
    const quick = (await run((tx) => addJob(tx, { description: "Birthday ring" }))).job;
    expect(quick).toMatchObject({ rush: false, rushMarked: false, urgency: { level: "normal" } });
    expect(await run((tx) => updateJob(tx, quick.id, { rush: true }))).toMatchObject({ rush: true, rushMarked: true, urgency: { level: "rush", rank: 1, why: "Rush", rush: true } });
    await expect(run((tx) => updateJob(tx, quick.id, { rush: "yes" }))).rejects.toThrow("rush must be true or false.");
    // An overdue job that's also a rush stays overdue, and is still a rush.
    expect(await run((tx) => updateJob(tx, w.platedLate, { rush: true }))).toMatchObject({ rush: true, urgency: { level: "overdue", rush: true } });
    await run((tx) => updateJob(tx, w.platedLate, { rush: false }));
    // An order tagged "RUSH" in the shop: its jobs are rushes while the tag is on.
    state.orders.push({ ...order(7010, "#1010", [pendant(8010)], ["RUSH", "sterling-silver"]), updatedAt: "2026-11-10T01:30:00Z" });
    await sync("2026-11-10T02:00:00Z");
    const tagged = await byOrder("#1010", "piece");
    expect(tagged).toMatchObject({ rush: true, rushMarked: false, urgency: { level: "rush" } });
    expect((await run((tx) => listStatusTags(tx))).find((tag) => tag.key === "rush")).toMatchObject({ stage: "rush", chosen: false });
    // Said not to mean a rush: the jobs follow at once. And back.
    await run((tx) => setStatusTag(tx, { tag: "RUSH", stage: "none" }));
    expect(await run((tx) => getJob(tx, tagged.id))).toMatchObject({ rush: false, urgency: { rush: false } });
    await run((tx) => setStatusTag(tx, { tag: "RUSH", stage: "rush" }));
    expect(await run((tx) => getJob(tx, tagged.id))).toMatchObject({ rush: true, reached: "paid" });
    // The tag taken off in the shop: no longer a rush.
    Object.assign(state.orders.find((entry) => entry.name === "#1010")!, { tags: ["sterling-silver"], updatedAt: "2026-11-11T01:30:00Z" });
    await sync("2026-11-11T02:00:00Z");
    expect(await run((tx) => getJob(tx, tagged.id))).toMatchObject({ rush: false });
    // The board's order: overdue, then the rush, then the rest.
    const open = (await run((tx) => listJobs(tx, { state: "open" }))).sort(byUrgency);
    expect(open[0].urgency.level).toBe("overdue");
    expect(open.findIndex((job) => job.id === w.platedLate)).toBeLessThan(open.findIndex((job) => job.id === quick.id));
    expect(open.findIndex((job) => job.id === quick.id)).toBe(open.filter((job) => job.urgency.level === "overdue").length);
    // The AI's tool marks a rush too.
    expect(((await run((tx) => findAiTool("change_workshop_job")!.run(tx, { jobId: quick.id, rush: false }, context))) as { job: { rush: boolean } }).job.rush).toBe(false);
  });

  it("WKB12 the AI puts a photo on a job, once, and it's the job's picture", async () => {
    // A 1x1 PNG.
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABh6FO1AAAAABJRU5ErkJggg==";
    const add = findAiTool("add_workshop_job_photo")!;
    expect(add).toMatchObject({ level: "draft" });
    const key = "5b0e7a52-7c1d-4a51-9d7e-2f0c8f1f6a11";
    const before = (await run((tx) => getJob(tx, w.plain))).reached;
    const first = (await run((tx) => add.run(tx, { jobId: w.plain, fileName: "casting.png", contentBase64: png, idempotencyKey: key }, context))) as { attached: boolean; file: { fileId: string; contentType: string } };
    expect(first).toMatchObject({ attached: true, file: { contentType: "image/png" } });
    expect(await run((tx) => add.run(tx, { jobId: w.plain, fileName: "casting.png", contentBase64: png, idempotencyKey: key }, context))).toMatchObject({ attached: false, file: { fileId: first.file.fileId } });
    expect(await run((tx) => getJob(tx, w.plain))).toMatchObject({ photos: 1, photoId: first.file.fileId });
    // Nothing recorded: a photo isn't a stage.
    expect((await run((tx) => getJob(tx, w.plain))).reached).toBe(before);
    await expect(run((tx) => add.run(tx, { jobId: w.plain, fileName: "casting.png", contentBase64: "not base64!", idempotencyKey: "5b0e7a52-7c1d-4a51-9d7e-2f0c8f1f6a12" }, context))).rejects.toThrow("contentBase64 must be the file's bytes");
    await expect(run((tx) => add.run(tx, { jobId: w.plain, idempotencyKey: "5b0e7a52-7c1d-4a51-9d7e-2f0c8f1f6a13" }, context))).rejects.toThrow("Give one of uploadId, workPhotoId, url, or fileName with contentBase64.");
    await expect(run((tx) => add.run(tx, { jobId: w.plain, fileName: "notes.exe", contentBase64: png, idempotencyKey: "5b0e7a52-7c1d-4a51-9d7e-2f0c8f1f6a14" }, context))).rejects.toThrow();
    await expect(run((tx) => add.run(tx, { jobId: "999999", fileName: "casting.png", contentBase64: png, idempotencyKey: "5b0e7a52-7c1d-4a51-9d7e-2f0c8f1f6a15" }, context))).rejects.toThrow();
  });

  it("WKR1-WKR4 a piece is made again: from still away, from back, and after it was sent, with its history kept", async () => {
    const day = (await run((tx) => workshopSummary(tx))).today;
    const ago = (days: number) => new Date(Date.parse(`${day}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
    const make = async (description: string) => {
      const job = (await run((tx) => addJob(tx, { description, metal: "Sterling silver" }))).job;
      await run((tx) => recordJobStage(tx, job.id, { stage: "impression_received", on: ago(30) }));
      return job.id;
    };
    // Still away: the sprue was put on the nose, so it's recast before the first one is back.
    const away = await make("Nose pendant");
    const first = (await run((tx) => sendBatch(tx, { kind: "casting", jobIds: [away], sentOn: ago(20) }))).batch;
    await expect(run((tx) => sendBatch(tx, { kind: "casting", jobIds: [away], sentOn: ago(14) }))).rejects.toThrow("is at casting already. To make it again, send it as a remake, with why.");
    await expect(run((tx) => sendBatch(tx, { kind: "casting", jobIds: [away], sentOn: ago(14), remakes: [{ jobId: away }] }))).rejects.toThrow("Remake 1: why");
    await expect(run((tx) => sendBatch(tx, { kind: "casting", jobIds: [away], sentOn: ago(14), remakes: [{ jobId: w.plain, reason: "x" }] }))).rejects.toThrow("isn't one of the jobs in this batch");
    await expect(run((tx) => sendBatch(tx, { kind: "casting", jobIds: [away], sentOn: ago(25), remakes: [{ jobId: away, reason: "Sprue on the nose" }] }))).rejects.toThrow("a remake can't go before the batch it's remaking went");
    const second = (await run((tx) => sendBatch(tx, { kind: "casting", jobIds: [away], sentOn: ago(14), remakes: [{ jobId: away, reason: "Sprue on the nose" }] }))).batch;
    expect((await run((tx) => getBatch(tx, first.id))).items[0]).toMatchObject({ outcome: "redo", outcomeNote: "Sprue on the nose", receivedOn: ago(14) });
    expect(await run((tx) => getJob(tx, away))).toMatchObject({ reached: "sent_to_casting", reachedOn: ago(14), waitingOn: "casting_received", redo: null, remadeOn: ago(14), remadeKind: "casting", state: "open" });
    // The history: both goes, the first to redo with why.
    expect((await run((tx) => getJob(tx, away))).batches.map((entry) => [entry.batchId, entry.outcome])).toEqual([[first.id, "redo"], [second.id, null]]);

    // Sent to the client, then found to have a hole: recast after it was finished.
    const sent = await make("Heart pendant");
    const one = (await run((tx) => sendBatch(tx, { kind: "casting", jobIds: [sent], sentOn: ago(20) }))).batch;
    await run((tx) => receiveBatch(tx, one.id, { receivedOn: ago(16), items: [{ jobId: sent, outcome: "back" }] }));
    await run((tx) => recordJobStage(tx, sent, { stage: "polished", on: ago(15) }));
    expect(await run((tx) => recordJobStage(tx, sent, { stage: "sent_to_client", on: ago(14) }))).toMatchObject({ state: "done" });
    await expect(run((tx) => sendBatch(tx, { kind: "casting", jobIds: [sent], sentOn: ago(10) }))).rejects.toThrow("is already sent to the client. To make it again, send it as a remake, with why.");
    await run((tx) => sendBatch(tx, { kind: "casting", jobIds: [sent], sentOn: ago(10), remakes: [{ jobId: sent, reason: "Hole in the first casting; credited" }] }));
    const reopened = await run((tx) => getJob(tx, sent));
    expect(reopened).toMatchObject({ state: "open", reached: "sent_to_casting", reachedOn: ago(10), waitingOn: "casting_received", remadeOn: ago(10) });
    expect(reopened.stages.filter((entry) => entry.stage === "polished" || entry.stage === "sent_to_client").map((entry) => entry.on)).toEqual([null, null]);
    expect((await run((tx) => getBatch(tx, one.id))).items[0]).toMatchObject({ outcome: "redo", receivedOn: ago(16), outcomeNote: "Came back and was taken as right; made again: Hole in the first casting; credited" });
    // The new go runs its course, and the stages are recorded afresh.
    const two = (await run((tx) => listBatches(tx, { kind: "casting" }))).find((batch) => batch.sentOn === ago(10))!;
    await run((tx) => receiveBatch(tx, two.id, { receivedOn: ago(5), items: [{ jobId: sent, outcome: "back" }] }));
    await run((tx) => recordJobStage(tx, sent, { stage: "polished", on: ago(4) }));
    expect(await run((tx) => recordJobStage(tx, sent, { stage: "sent_to_client", on: ago(3) }))).toMatchObject({ state: "done", reachedOn: ago(3) });
    // A piece that has never been cast isn't a remake.
    const fresh = await make("New ring");
    await expect(run((tx) => sendBatch(tx, { kind: "casting", jobIds: [fresh], remakes: [{ jobId: fresh, reason: "x" }] }))).rejects.toThrow("hasn't been to casting yet, so it isn't a remake");
    // The AI's tool takes remakes too.
    const viaTool = (await run((tx) => findAiTool("send_workshop_batch")!.run(tx, { kind: "casting", jobIds: [away], sentOn: ago(2), remakes: [{ jobId: away, reason: "Second go was porous" }], idempotencyKey: "5b0e7a52-7c1d-4a51-9d7e-2f0c8f1f6b01" }, context))) as { created: boolean };
    expect(viaTool.created).toBe(true);
    expect(await run((tx) => getJob(tx, away))).toMatchObject({ reachedOn: ago(2), remadeOn: ago(2) });
  });

  it("WKR5 a stage on a day nobody knows is never later than the stage after it", async () => {
    const day = (await run((tx) => workshopSummary(tx))).today;
    const ago = (days: number) => new Date(Date.parse(`${day}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
    const job = (await run((tx) => addJob(tx, { description: "Paw pendant" }))).job;
    await expect(run((tx) => recordJobStage(tx, job.id, { stage: "impression_received", dateUnknown: "yes" }))).rejects.toThrow("dateUnknown must be true or false.");
    const recorded = await run((tx) => recordJobStage(tx, job.id, { stage: "impression_received", dateUnknown: true }));
    expect(recorded.stages.find((entry) => entry.stage === "impression_received")).toEqual({ stage: "impression_received", on: day, how: "recorded", dateUnknown: true });
    // It went to casting 12 days ago, so the impression was in by then.
    await run((tx) => sendBatch(tx, { kind: "casting", jobIds: [job.id], sentOn: ago(12) }));
    const sentAway = await run((tx) => getJob(tx, job.id));
    expect(sentAway.stages.find((entry) => entry.stage === "impression_received")).toEqual({ stage: "impression_received", on: ago(12), how: "recorded", dateUnknown: true });
    expect(sentAway).toMatchObject({ reached: "sent_to_casting", reachedOn: ago(12) });
    // A stage taken from the shop's status has no known day either.
    const tagged = await byOrder("#1001", "piece");
    expect(tagged.stages.find((entry) => entry.stage === "impression_received")).toMatchObject({ dateUnknown: true });
    // The AI says so instead of giving today.
    const toolJob = (await run((tx) => addJob(tx, { description: "Tool pendant" }))).job.id;
    const viaTool = (await run((tx) => findAiTool("record_workshop_stage")!.run(tx, { jobId: toolJob, stage: "impression_received", dateUnknown: true }, context))) as { job: { stages: Array<{ stage: string; dateUnknown?: boolean }> } };
    expect(viaTool.job.stages.find((entry) => entry.stage === "impression_received")?.dateUnknown).toBe(true);
  });

  it("WKR6 a job that isn't an order says what it's for", async () => {
    const prize = (await run((tx) => addJob(tx, { description: "Kiko competition pendant", purpose: "competition" }))).job;
    expect(prize).toMatchObject({ purpose: "competition", orderName: null, invoiceNumber: null });
    await expect(run((tx) => addJob(tx, { description: "x", purpose: "gift" }))).rejects.toThrow("What it's for");
    expect(await run((tx) => updateJob(tx, prize.id, { purpose: "personal" }))).toMatchObject({ purpose: "personal" });
    expect(await run((tx) => updateJob(tx, prize.id, { purpose: null }))).toMatchObject({ purpose: null });
    // A shop order's job is an order.
    await expect(run((tx) => updateJob(tx, w.plain, { purpose: "personal" }))).rejects.toThrow("That job is for an order, so it has no other purpose.");
    const viaTool = (await run((tx) => findAiTool("add_workshop_job")!.run(tx, { description: "Gpa fingerprint", purpose: "personal", idempotencyKey: "5b0e7a52-7c1d-4a51-9d7e-2f0c8f1f6b02" }, context))) as { job: { purpose: string } };
    expect(viaTool.job.purpose).toBe("personal");
  });

  it("WKL1-WKL5 jobs come from every line the shop has: one added by an edit, a piece with its kit in the line, a wrong line sent, and a hand-added job tied back", async () => {
    const later = (at: string) => ({ updatedAt: at });
    // An order of a kit and a pendant; then the customer adds a 9ct pendant: the shop edits the order.
    state.orders.push({ ...order(7030, "#1030", [kit(8030), pendant(8031)]), updatedAt: "2026-11-12T01:00:00Z" });
    await sync("2026-11-12T02:00:00Z");
    expect((await run((tx) => listJobs(tx, { state: "all", search: "#1030" }))).length).toBe(2);
    const edited = state.orders.find((entry) => entry.name === "#1030")!;
    edited.lines.push({ id: 8032, name: "9ct Solid Gold Impression Necklace - Round / No chain", sku: null, quantity: 1, variantId: 3009, originalTotal: "690.00", tax: GST("90.00") });
    Object.assign(edited, later("2026-11-13T01:00:00Z"));
    await sync("2026-11-13T02:00:00Z");
    const added = (await run((tx) => listJobs(tx, { state: "all", search: "#1030" }))).find((job) => job.description.startsWith("9ct"))!;
    expect(added).toMatchObject({ kind: "piece", metal: "9ct gold", orderName: "#1030", state: "open", kitInLine: false });
    // It uses the order's kit like the other piece.
    expect(added.kitJobId).toBe((await byOrder("#1030", "kit")).id);
    // Reading again makes nothing twice.
    Object.assign(edited, later("2026-11-13T03:00:00Z"));
    await sync("2026-11-13T04:00:00Z");
    expect((await run((tx) => listJobs(tx, { state: "all", search: "#1030" }))).length).toBe(3);

    // WKL3: the older kind of product, a piece with its kit in the one line. The shop marks the line sent when the kit goes.
    state.orders.push({
      ...order(7031, "#1031", [{ id: 8033, name: "Gold vermeil necklace (impression kit included) - shape and chain length TBC", sku: null, quantity: 1, variantId: 3010, originalTotal: "230.00", tax: GST("30.00") }]),
      fulfilmentStatus: "FULFILLED",
      fulfilments: [{ id: 9931, createdAt: "2026-11-13T22:00:00Z", lines: [{ lineId: 8033, quantity: 1 }] }],
      updatedAt: "2026-11-13T22:00:01Z",
    });
    await sync("2026-11-14T02:00:00Z");
    const withKit = await byOrder("#1031", "piece");
    expect(withKit).toMatchObject({ kitInLine: true, plated: true, metal: "Sterling silver", state: "open", reached: "kit_sent", waitingOn: "impression_received" });
    expect(withKit.stages.map((entry) => entry.stage)).toEqual(["invoiced", "paid", "kit_sent", "impression_received", "sent_to_casting", "casting_received", "polished", "sent_to_plating", "plating_received", "sent_to_client"]);
    // Its impression is recorded on itself, and it's sent when a person says.
    expect(await run((tx) => recordJobStage(tx, withKit.id, { stage: "impression_received", on: "2026-11-20" }))).toMatchObject({ reached: "impression_received", state: "open" });
    expect((await run((tx) => listJobProducts(tx))).find((product) => product.productKey.includes("kit included"))).toMatchObject({ kind: "piece_with_kit", chosen: false });

    // WKL4: the shop marked the pendant sent, not its kit.
    state.orders.push({
      ...order(7032, "#1032", [kit(8034), pendant(8035)]),
      fulfilmentStatus: "PARTIALLY_FULFILLED",
      fulfilments: [{ id: 9932, createdAt: "2026-11-13T22:00:00Z", lines: [{ lineId: 8035, quantity: 1 }] }],
      updatedAt: "2026-11-14T03:00:00Z",
    });
    await sync("2026-11-14T04:00:00Z");
    const wrong = await byOrder("#1032", "piece");
    expect(wrong).toMatchObject({ state: "done", check: "The shop has this piece as sent but its kit as not sent. If it was the kit that went, mark the kit sent in the shop instead." });
    expect((await run((tx) => workshopSummary(tx))).attention[0]).toMatchObject({ jobId: wrong.id, level: "soon", why: wrong.check });
    expect((await byOrder("#1030", "piece")).check).toBeNull();

    // WKL5: a job added by hand for an order is tied back to its line; the blank job the sync made for it goes.
    state.orders.push({ ...order(7033, "#1033", [pendant(8036)]), updatedAt: "2026-11-14T05:00:00Z" });
    await sync("2026-11-14T06:00:00Z");
    const made = await byOrder("#1033", "piece");
    const byHand = (await run((tx) => addJob(tx, { description: "1033 round paw pendant", metal: "Sterling silver" }))).job;
    await run((tx) => recordJobStage(tx, byHand.id, { stage: "impression_received", on: "2026-11-10" }));
    await expect(run((tx) => linkJobToOrder(tx, byHand.id, { orderName: "#9999" }))).rejects.toThrow('No shop order "#9999" has been read.');
    await expect(run((tx) => linkJobToOrder(tx, byHand.id, { orderName: "#1030" }))).rejects.toThrow("has more than one line this job could be: say which with lineExternalId.");
    const linked = await run((tx) => linkJobToOrder(tx, byHand.id, { orderName: "1033" }));
    expect(linked).toMatchObject({ id: byHand.id, source: "order", orderName: "#1033", reached: "impression_received", contactName: made.contactName });
    expect(linked.invoiceNumber).toBe(made.invoiceNumber);
    expect((await run((tx) => listJobs(tx, { state: "all", search: "#1033", includeRemoved: true }))).map((job) => [job.id, job.status])).toEqual(expect.arrayContaining([[made.id, "removed"], [byHand.id, "active"]]));
    await expect(run((tx) => linkJobToOrder(tx, byHand.id, { orderName: "#1033" }))).rejects.toThrow("That job is on a shop order already.");
    // The next sync doesn't make the line's job again.
    Object.assign(state.orders.find((entry) => entry.name === "#1033")!, later("2026-11-14T07:00:00Z"));
    await sync("2026-11-14T08:00:00Z");
    expect((await run((tx) => listJobs(tx, { state: "all", search: "#1033" }))).length).toBe(1);
    // A line whose job has work on it isn't taken over.
    const other = (await run((tx) => addJob(tx, { description: "Another 1033 pendant" }))).job;
    await expect(run((tx) => linkJobToOrder(tx, other.id, { orderName: "#1033" }))).rejects.toThrow("has no line free for this job");
    expect(findAiTool("link_workshop_job_to_order")).toMatchObject({ level: "draft" });

    // WKL8: the sync's job has only a stage read from the shop's status: that isn't work on it, so the hand-added job takes the line.
    state.orders.push({ ...order(7034, "#1034", [pendant(8037)], ["⋮⋮ Status ➡ Impressions received"]), updatedAt: "2026-11-14T09:00:00Z" });
    await sync("2026-11-14T10:00:00Z");
    const fromShop = await byOrder("#1034", "piece");
    expect(fromShop.reached).toBe("impression_received");
    const cast = (await run((tx) => addJob(tx, { description: "1034 pendant, cast 12 Nov" }))).job;
    const took = await run((tx) => linkJobToOrder(tx, cast.id, { orderName: "#1034" }));
    expect(took).toMatchObject({ id: cast.id, orderName: "#1034", reached: "impression_received" });
    expect((await run((tx) => listJobs(tx, { state: "all", search: "#1034", includeRemoved: true }))).map((job) => [job.id, job.status])).toEqual(expect.arrayContaining([[fromShop.id, "removed"], [cast.id, "active"]]));
    // A job a person removed from a line doesn't stop another being tied to it.
    state.orders.push({ ...order(7035, "#1035", [pendant(8038)]), updatedAt: "2026-11-14T11:00:00Z" });
    await sync("2026-11-14T12:00:00Z");
    const gone = await byOrder("#1035", "piece");
    await run((tx) => tx.query("update workshop_jobs set status = 'removed', removed_reason = 'A duplicate.' where id = $1", [gone.id]));
    const after = (await run((tx) => addJob(tx, { description: "1035 pendant" }))).job;
    expect(await run((tx) => linkJobToOrder(tx, after.id, { orderName: "#1035", lineExternalId: "8038" }))).toMatchObject({ id: after.id, orderName: "#1035" });
  });

  it("WKN1-WKN3, WKE1-WKE3 a batch's note details, piece numbers, usual rates, estimate and what's still to pay", async () => {
    const day = (await run((tx) => workshopSummary(tx))).today;
    const ago = (days: number) => new Date(Date.parse(`${day}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
    const make = async (description: string, metal: string) => {
      const job = (await run((tx) => addJob(tx, { description, metal }))).job;
      await run((tx) => recordJobStage(tx, job.id, { stage: "impression_received", on: ago(9) }));
      return job.id;
    };
    const a = await make("Round nose pendant", "Sterling silver");
    const b = await make("Heart paw pendant", "Sterling silver");
    const c = await make("Round paw pendant", "9ct gold");
    // What tells the waxes apart goes on the job.
    expect(await run((tx) => updateJob(tx, a, { sides: "double", features: "Nose one side, paw the other", finishNote: "Stamp KOBE on the back" }))).toMatchObject({ sides: "double", features: "Nose one side, paw the other", finishNote: "Stamp KOBE on the back" });
    await expect(run((tx) => updateJob(tx, a, { sides: "triple" }))).rejects.toThrow("Sides");
    await expect(run((tx) => sendBatch(tx, { kind: "plating", jobIds: [a], finish: "cast_only" }))).rejects.toThrow();
    await expect(run((tx) => sendBatch(tx, { kind: "casting", jobIds: [c, a, b], sentOn: ago(5), etaOn: ago(6) }))).rejects.toThrow("The day it's due back is before the day it was sent.");
    const sent = (await run((tx) => sendBatch(tx, { kind: "casting", jobIds: [c, a, b], sentOn: ago(5), finish: "cast_only", etaOn: ago(-3), greeting: "Hi Deena, thanks for these." }))).batch;
    expect(sent).toMatchObject({ finish: "cast_only", etaOn: ago(-3), greeting: "Hi Deena, thanks for these.", mixups: null });
    // WKN2: each piece's number is its place in the list, and stays.
    expect(sent.items.map((item) => [item.position, item.jobId, item.sides, item.features])).toEqual([[1, c, null, null], [2, a, "double", "Nose one side, paw the other"], [3, b, null, null]]);
    const changed = await run((tx) => updateBatch(tx, sent.id, { mixups: "#2 and #3 are both round with a paw", etaOn: ago(-5) }));
    expect(changed).toMatchObject({ mixups: "#2 and #3 are both round with a paw", etaOn: ago(-5), finish: "cast_only" });
    await expect(as(viewer)((tx) => updateBatch(tx, sent.id, { etaOn: null }))).rejects.toThrow();
    await expect(run((tx) => updateBatch(tx, sent.id, {}))).rejects.toThrow("Give something to change.");
    // WKE1: no rates yet, no estimate.
    expect(changed.money).toEqual({ estimate: { total: null, lines: [], missing: [] }, billed: "0.00", owing: "0.00", bills: [] });
    await expect(as(viewer)((tx) => setRate(tx, { label: "x", batchKind: "casting", basis: "piece", amount: "1" }))).rejects.toThrow();
    await expect(run((tx) => setRate(tx, { label: "Bad", batchKind: "casting", basis: "piece", amount: "0" }))).rejects.toThrow("The amount is in dollars, above zero, before GST.");
    await expect(run((tx) => setRate(tx, { label: "Bad", batchKind: "plating", finish: "cast_only", basis: "piece", amount: "5" }))).rejects.toThrow("Only a casting batch is hand finish or cast only.");
    const silver = await run((tx) => setRate(tx, { label: "Sterling cast only", batchKind: "casting", finish: "cast_only", metal: "Sterling silver", basis: "piece", amount: "25" }));
    await run((tx) => setRate(tx, { label: "9ct cast only", batchKind: "casting", finish: "cast_only", metal: "9ct gold", basis: "gram", amount: "98.26" }));
    await run((tx) => setRate(tx, { label: "Courier, both ways", batchKind: "casting", basis: "batch", amount: "14.00" }));
    expect((await run((tx) => listRates(tx))).map((rate) => rate.label).sort()).toEqual(["9ct cast only", "Courier, both ways", "Sterling cast only"]);
    // WKE2: two silver pieces and the courier; the 9ct piece has no weight yet.
    expect((await run((tx) => getBatch(tx, sent.id))).money.estimate).toEqual({
      total: "64.00",
      lines: expect.arrayContaining([{ label: "Sterling cast only", basis: "piece", measure: "2", amount: "50.00" }, { label: "Courier, both ways", basis: "batch", measure: "1", amount: "14.00" }]),
      missing: ["9ct cast only: 1 piece has no weight yet."],
    });
    await run((tx) => receiveBatch(tx, sent.id, { receivedOn: ago(1), items: [{ jobId: c, outcome: "back", weightGrams: "2.5" }] }));
    expect((await run((tx) => getBatch(tx, sent.id))).money.estimate).toMatchObject({ total: "309.65", missing: [] });
    // A rate is changed, and taken off.
    expect(await run((tx) => setRate(tx, { rateId: silver.id, label: "Sterling cast only", batchKind: "casting", finish: "cast_only", metal: "Sterling silver", basis: "piece", amount: "26.00" }))).toMatchObject({ id: silver.id, amount: "26.00" });
    expect((await run((tx) => getBatch(tx, sent.id))).money.estimate.total).toBe("311.65");
    // WKE3: nothing billed for it yet, so it's in what's still to pay as an estimate.
    const toPay = await run((tx) => stillToPay(tx));
    expect(Number(toPay.estimated)).toBeGreaterThanOrEqual(311.65);
    expect(toPay.byRate.find((rate) => rate.label === "9ct cast only")).toEqual({ label: "9ct cast only", amount: "245.65" });
    expect(await run((tx) => removeRate(tx, silver.id))).toEqual({ removed: true });
    expect((await run((tx) => getBatch(tx, sent.id))).money.estimate.total).toBe("259.65");
    // A piece moved over on the board takes the next number in today's batch.
    const d = await make("Second heart", "Sterling silver");
    const e = await make("Third heart", "Sterling silver");
    await run((tx) => moveJob(tx, d, { stage: "sent_to_casting" }));
    await run((tx) => moveJob(tx, e, { stage: "sent_to_casting" }));
    const today = (await run((tx) => listBatches(tx, { kind: "casting" }))).find((batch) => batch.sentOn === day)!;
    expect((await run((tx) => getBatch(tx, today.id))).items.filter((item) => item.jobId === d || item.jobId === e).map((item) => item.position).sort()).toHaveLength(2);
    expect(new Set((await run((tx) => getBatch(tx, today.id))).items.map((item) => item.position)).size).toBe((await run((tx) => getBatch(tx, today.id))).items.length);
    // The AI's tools.
    expect(findAiTool("change_workshop_batch")).toMatchObject({ level: "draft" });
    expect(findAiTool("set_workshop_rate")).toMatchObject({ level: "full" });
    expect(findAiTool("remove_workshop_rate")).toMatchObject({ level: "full" });
    const viaTool = (await run((tx) => findAiTool("change_workshop_batch")!.run(tx, { batchId: sent.id, greeting: null }, context))) as { greeting: string | null };
    expect(viaTool.greeting).toBeNull();
    expect(((await run((tx) => findAiTool("workshop_still_to_pay")!.run(tx, {}, context))) as { suppliers: unknown[] }).suppliers.length).toBeGreaterThan(0);
  });

  it("issue 213: extras in the estimate, a settled batch, the note's photo, several photos, a shop 'sent' before a batch, and an order whose lines can't be read", async () => {
    const day = (await run((tx) => workshopSummary(tx))).today;
    const ago = (days: number) => new Date(Date.parse(`${day}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
    const piece = (await run((tx) => addJob(tx, { description: "Stone-set heart", metal: "Sterling silver" }))).job.id;
    await run((tx) => recordJobStage(tx, piece, { stage: "impression_received", on: ago(9) }));
    // WKE4: a stone and two stamps on the piece.
    expect(await run((tx) => updateJob(tx, piece, { stones: 1, stamps: "2" }))).toMatchObject({ stones: 1, stamps: 2, engravings: 0 });
    await expect(run((tx) => updateJob(tx, piece, { stones: 100 }))).rejects.toThrow("Stones set must be a whole number from 0 to 99.");
    await run((tx) => setRate(tx, { label: "Stone setting", batchKind: "casting", basis: "stone", amount: "25" }));
    await run((tx) => setRate(tx, { label: "Hand stamp", batchKind: "casting", basis: "stamp", amount: "10" }));
    const batch = (await run((tx) => sendBatch(tx, { kind: "casting", jobIds: [piece], sentOn: ago(4), finish: "hand_finish" }))).batch;
    expect(batch.items[0].extras).toEqual({ stones: 1, stamps: 2, engravings: 0 });
    expect(batch.money.estimate.lines).toEqual(expect.arrayContaining([{ label: "Stone setting", basis: "stone", measure: "1", amount: "25.00" }, { label: "Hand stamp", basis: "stamp", measure: "2", amount: "20.00" }]));
    // WKE5: paid on the day by card, no bill to come: it leaves what's still to pay.
    const before = await run((tx) => stillToPay(tx));
    const settled = await run((tx) => updateBatch(tx, batch.id, { settledNote: "Paid by card when dropped off" }));
    expect(settled.settledNote).toBe("Paid by card when dropped off");
    const after = await run((tx) => stillToPay(tx));
    expect(Number(before.estimated) - Number(after.estimated)).toBeCloseTo(Number(batch.money.estimate.total), 2);
    expect((await run((tx) => updateBatch(tx, batch.id, { settledNote: null }))).settledNote).toBeNull();

    // WKN6: the picture for the note is the one chosen, over the newest.
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABh6FO1AAAAABJRU5ErkJggg==";
    const add = findAiTool("add_workshop_job_photo")!;
    const wax = (await run((tx) => add.run(tx, { jobId: piece, fileName: "front.png", contentBase64: png, forNote: true, idempotencyKey: "issue213-photo-0001" }, context))) as { file: { fileId: string }; forNote: boolean };
    const finished = (await run((tx) => add.run(tx, { jobId: piece, fileName: "finished.png", contentBase64: png.replace("AAABCAYAAAAf", "AAABCAYAAAAf"), idempotencyKey: "issue213-photo-0002" }, context))) as { file: { fileId: string } };
    expect(wax.forNote).toBe(true);
    expect((await run((tx) => getJob(tx, piece))).notePhotoId).toBe(wax.file.fileId);
    expect((await run((tx) => getBatch(tx, batch.id))).items[0].photoId).toBe(wax.file.fileId);
    expect(Number(finished.file.fileId)).toBeGreaterThanOrEqual(Number(wax.file.fileId));
    await expect(run((tx) => updateJob(tx, piece, { notePhotoId: "999999" }))).rejects.toThrow("That isn't one of this job's pictures.");
    expect((await run((tx) => updateJob(tx, piece, { notePhotoId: null }))).notePhotoId).toBeNull();
    // Several at once: each done or refused by itself.
    const other = (await run((tx) => addJob(tx, { description: "Second piece" }))).job.id;
    const many = (await run((tx) => findAiTool("add_workshop_job_photos")!.run(tx, { photos: [{ jobId: other, uploadId: "999999" }, { jobId: "999999", url: "https://example.com/x.png" }, { jobId: other }], idempotencyKey: "issue213-photos-0001" }, context))) as { attached: number; refused: number; photos: Array<{ ok: boolean; why?: string }> };
    expect(many).toMatchObject({ attached: 0, refused: 3 });
    expect(many.photos[2].why).toContain("Give one of uploadId, workPhotoId, url, or fileName with contentBase64.");
    // The job is still there and usable after the refusals.
    expect((await run((tx) => getJob(tx, other))).status).toBe("active");

    // WKL7: the shop marked the pendant sent, but it went to casting after that day: it's still being made.
    state.orders.push({
      ...order(7040, "#1040", [kit(8040), pendant(8041)]),
      fulfilmentStatus: "PARTIALLY_FULFILLED",
      fulfilments: [{ id: 9940, createdAt: "2026-11-13T22:00:00Z", lines: [{ lineId: 8041, quantity: 1 }] }],
      updatedAt: "2026-11-15T01:00:00Z",
    });
    await sync("2026-11-15T02:00:00Z");
    expect(await byOrder("#1040", "piece")).toMatchObject({ state: "done" });
    // It had been added by hand and sent to casting on 18 Nov; tied to its order line, the batch wins over the shop's "sent" of 14 Nov.
    const made = (await run((tx) => addJob(tx, { description: "1040 pendant", metal: "Sterling silver" }))).job.id;
    await run((tx) => recordJobStage(tx, made, { stage: "impression_received", on: "2026-11-16" }));
    await run((tx) => sendBatch(tx, { kind: "casting", jobIds: [made], sentOn: "2026-11-18" }));
    const beingMade = await run((tx) => linkJobToOrder(tx, made, { orderName: "#1040" }));
    expect(beingMade).toMatchObject({ orderName: "#1040", state: "open", reached: "sent_to_casting", check: null });

    // WKL6: an order the shop won't give the lines of: asked about again later, and a hand job ties to the order itself.
    await run((tx) => tx.query("delete from sales_platform_order_lines where order_external_id = '7002'"));
    await run((tx) => tx.query("update sales_platform_order_details set lines_read = false, lines_tried_at = now() where order_external_id = '7002'"));
    const hand = (await run((tx) => addJob(tx, { description: "1002 by hand" }))).job;
    const tied = await run((tx) => linkJobToOrder(tx, hand.id, { orderName: "#1002" }));
    expect(tied).toMatchObject({ source: "order", orderName: "#1002" });
    expect(tied.invoiceNumber).not.toBeNull();
    const old = (await run((tx) => addJob(tx, { description: "old" }))).job.id;
    await expect(run((tx) => linkJobToOrder(tx, old, { orderName: "#0001" }))).rejects.toThrow("so an older one can't be tied to.");
  });
});
