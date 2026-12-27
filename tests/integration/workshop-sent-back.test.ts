import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import * as invoiceJobsRoute from "@/app/api/workshop/invoice-jobs/route";
import type { SessionUser } from "@/lib/auth/sessions";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { getOrganisation } from "@/lib/organisations/registry";
import { updateOrganisationSettings } from "@/lib/organisation-settings/update";
import { connectStore, syncConnection, updateConnectionSettings } from "@/lib/sales-platforms/service";
import { setSalesPlatformFetchForTests } from "@/lib/sales-platforms/shopify";
import { markHeldOrderSent } from "@/lib/sales-platforms/when-sent";
import { createTaxCode } from "@/lib/tax/codes";
import { getBatch, listBatches, receiveBatch, sendBatch } from "@/lib/workshop/batches";
import { invoiceJobs } from "@/lib/workshop/invoice-jobs";
import { addJob, getJob, listJobs, recordJobStage, removeJob, undoJobStage, updateJobSettings } from "@/lib/workshop/jobs";
import { SENT_BACK_NOTE } from "@/lib/workshop/sent-back";
import { AROHA, CLIENT_ID, CLIENT_SECRET, fakeShopifyStore, type OrderFixture, storeState } from "../helpers/fake-shopify-orders";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, key, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "workshop-sent-back-co";
const SECRET_KEY = "a-test-secret-key-that-is-long-enough-123";
const GST = (amount: string) => [{ title: "GST", rate: 0.15, amount }];
type Handler = (request: Request, context: never) => Promise<Response>;

// Each order its own customer, so a piece without a kit in its order isn't linked to another order's kit.
const order = (id: number, name: string, lines: OrderFixture["lines"]): OrderFixture => ({
  id,
  name,
  processedAt: "2026-11-02T20:00:00Z",
  updatedAt: "2026-11-02T20:01:00Z",
  financialStatus: "PAID",
  taxesIncluded: true,
  total: lines.reduce((sum, line) => sum + Number(line.originalTotal), 0).toFixed(2),
  customer: { ...AROHA, id: id + 100, first: "Customer", last: name, email: `customer${id}@example.nz` },
  billingCountry: "NZ",
  lines,
  shipping: [],
  transactions: [{ id: id + 2000, kind: "SALE", amount: lines.reduce((sum, line) => sum + Number(line.originalTotal), 0).toFixed(2), processedAt: "2026-11-02T20:00:00Z" }],
});
const KIT_NAME = "Impression Kit only (no jewellery included) - No thanks";
const NECKLACE_NAME = "9ct Solid Gold Impression Necklace - Round / 45cm";
const kit = (id: number) => ({ id, name: KIT_NAME, sku: null, quantity: 1, variantId: 3101, originalTotal: "53.10", tax: GST("6.93") });
const necklace = (id: number) => ({ id, name: NECKLACE_NAME, sku: null, quantity: 1, variantId: 3102, originalTotal: "1259.10", tax: GST("164.23") });
const platedNecklace = (id: number) => ({ id, name: "Gold Plated Impression Necklace - Round / 45cm", sku: null, quantity: 1, variantId: 3103, originalTotal: "459.10", tax: GST("59.88") });

/** A piece sent to the client is back from casting, and the jobs on an invoice (WKF1-WKF4, WKI1-WKI2 in docs/ACCOUNTING-EXAMPLES.md, following common practice, not yet reviewed). */
describeWithDatabase("workshop: sent means back, and the jobs on an invoice", () => {
  let server: TestServer;
  let owner: SessionUser;
  let viewer: SessionUser;
  const savedKey = process.env.TOHYEE_SECRET_KEY;
  const state = storeState();
  let sync: (at: string) => Promise<unknown>;
  const as = (user: SessionUser) => <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: user.id, email: user.email }, work);
  const run = <T>(work: (tx: OrgTx) => Promise<T>) => as(owner)(work);
  const byOrder = async (name: string, kind: "piece" | "kit") => (await run((tx) => listJobs(tx, { state: "all", search: name }))).find((job) => job.orderName === name && job.kind === kind)!;
  const stageOf = (job: { stages: Array<{ stage: string }> }, stage: string) => job.stages.find((entry) => entry.stage === stage);
  const w = {} as Record<string, string>;

  beforeAll(async () => {
    server = await startTestServer();
    process.env.TOHYEE_SECRET_KEY = SECRET_KEY;
    owner = await createTestUser("jade@workshop-sent-back.nz", { serverAdmin: true });
    viewer = await createTestUser("viewer@workshop-sent-back.nz");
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
    w.connection = connection.id;
    sync = (at) => {
      setSalesPlatformFetchForTests(fakeShopifyStore(state));
      return syncConnection(record, connection.id, undefined, new Date(at));
    };
    await sync("2026-10-01T01:00:00Z");
    await run((tx) => updateJobSettings(tx, { enabled: true }));
    // Like #1192: a kit and a 9ct necklace, paid 3 Nov.
    state.orders.push(order(7192, "#1192", [kit(8191), necklace(8192)]));
    // A pendant the shop marks sent on 14 Nov that only goes to casting on 18 Nov (WKL7).
    state.orders.push(order(7193, "#1193", [necklace(8193)]));
    // Two pieces a person records as sent.
    state.orders.push(order(7194, "#1194", [necklace(8194)]));
    state.orders.push(order(7195, "#1195", [necklace(8195)]));
    // One marked as sent in Tohyee, and a plated one that's replated after it's sent.
    state.orders.push(order(7196, "#1196", [necklace(8196)]));
    state.orders.push(order(7197, "#1197", [platedNecklace(8197)]));
    await sync("2026-11-03T01:00:00Z");
  });
  afterEach(() => setSalesPlatformFetchForTests(null));
  afterAll(async () => {
    process.env.TOHYEE_SECRET_KEY = savedKey;
    await server?.teardown();
  });

  it("WKF1 the shop sends #1192's necklace: its casting, never recorded back, is marked back on the latest day it can have been", async () => {
    const piece = await byOrder("#1192", "piece");
    w.necklace = piece.id;
    for (const name of ["#1192", "#1194", "#1195"]) await run(async (tx) => recordJobStage(tx, (await byOrder(name, "piece")).id, { stage: "impression_received", on: "2026-11-10" }));
    const batch = (await run(async (tx) => sendBatch(tx, { kind: "casting", jobIds: [piece.id, (await byOrder("#1194", "piece")).id, (await byOrder("#1195", "piece")).id], sentOn: "2026-11-18" }))).batch;
    w.batch = batch.id;
    // Polished, by 15 Dec (the shop's status, a day nobody knows); nobody recorded the casting coming back.
    await run((tx) => recordJobStage(tx, piece.id, { stage: "polished", on: "2026-12-15", dateUnknown: true }));
    expect(await byOrder("#1192", "piece")).toMatchObject({ state: "open", waitingOn: "sent_to_client" });

    const shop = state.orders.find((entry) => entry.name === "#1192")!;
    Object.assign(shop, { fulfilmentStatus: "FULFILLED", fulfilments: [{ id: 9192, createdAt: "2026-12-16T01:00:00Z", lines: [{ lineId: 8191, quantity: 1 }, { lineId: 8192, quantity: 1 }] }], updatedAt: "2026-12-16T01:00:01Z" });
    await sync("2026-12-16T02:00:00Z");

    const sent = await run((tx) => getJob(tx, piece.id));
    expect(sent).toMatchObject({ state: "done", reached: "sent_to_client", reachedOn: "2026-12-16", waitingOn: null });
    expect(stageOf(sent, "casting_received")).toEqual({ stage: "casting_received", on: "2026-12-15", how: "worked_out", dateUnknown: true });
    expect(sent.batches).toEqual([expect.objectContaining({ batchId: batch.id, receivedOn: "2026-12-15", outcome: "back", outcomeNote: SENT_BACK_NOTE, weightGrams: null, receivedWhenSent: true })]);
    const item = (await run((tx) => getBatch(tx, batch.id))).items.find((entry) => entry.jobId === piece.id)!;
    expect(item).toMatchObject({ receivedOn: "2026-12-15", outcome: "back", receivedWhenSent: true });
    // The other two are still away, so the batch is too.
    expect((await run((tx) => listBatches(tx, { away: true }))).map((entry) => entry.id)).toContain(batch.id);
    const audit = await run((tx) => tx.query("select details from audit_events where event_type = 'workshop.batch_item_back_when_sent'"));
    expect(audit.rows).toEqual([{ details: expect.objectContaining({ jobId: piece.id, receivedOn: "2026-12-15", sentToClientOn: "2026-12-16" }) }]);
    // Read again: nothing changes.
    Object.assign(shop, { updatedAt: "2026-12-16T03:00:00Z" });
    await sync("2026-12-16T04:00:00Z");
    expect((await run((tx) => getJob(tx, piece.id))).batches[0]).toMatchObject({ receivedOn: "2026-12-15", receivedWhenSent: true });
  });

  it("WKF2 a piece the shop sent before it went to casting is still away", async () => {
    const piece = await byOrder("#1193", "piece");
    await run((tx) => recordJobStage(tx, piece.id, { stage: "impression_received", on: "2026-11-10" }));
    await run((tx) => sendBatch(tx, { kind: "casting", jobIds: [piece.id], sentOn: "2026-11-18" }));
    // Read after it went: the shop has it as sent on 14 Nov (it was the kit that went).
    const shop = state.orders.find((entry) => entry.name === "#1193")!;
    Object.assign(shop, { fulfilmentStatus: "FULFILLED", fulfilments: [{ id: 9193, createdAt: "2026-11-14T01:00:00Z", lines: [{ lineId: 8193, quantity: 1 }] }], updatedAt: "2026-12-16T05:00:00Z" });
    await sync("2026-12-16T06:00:00Z");
    const still = await run((tx) => getJob(tx, piece.id));
    expect(still).toMatchObject({ state: "open", waitingOn: "casting_received" });
    expect(still.batches[0]).toMatchObject({ receivedOn: null, outcome: null, receivedWhenSent: false });
  });

  it("WKF1, WKF3 a person records a piece sent: back the day it was sent; sent undone: away again, its weight kept; one recorded back by a person stays back", async () => {
    const piece = await byOrder("#1194", "piece");
    // Its weight is added while it's away.
    await run((tx) => receiveBatch(tx, w.batch, { items: [{ jobId: piece.id, weightGrams: "3.55" }] }));
    const sent = await run((tx) => recordJobStage(tx, piece.id, { stage: "sent_to_client", on: "2026-11-30" }));
    expect(sent).toMatchObject({ state: "done", reached: "sent_to_client" });
    const detail = await run((tx) => getJob(tx, piece.id));
    expect(detail.batches[0]).toMatchObject({ receivedOn: "2026-11-30", outcome: "back", receivedWhenSent: true, weightGrams: "3.550" });
    expect(stageOf(detail, "casting_received")).toMatchObject({ on: "2026-11-30", dateUnknown: true });

    const undone = await run((tx) => undoJobStage(tx, piece.id, { stage: "sent_to_client" }));
    expect(undone).toMatchObject({ state: "open", waitingOn: "casting_received" });
    expect((await run((tx) => getJob(tx, piece.id))).batches[0]).toMatchObject({ receivedOn: null, outcome: null, outcomeNote: null, receivedWhenSent: false, weightGrams: "3.550" });

    // #1195 is recorded back by a person, then sent, then sent undone: it stays back.
    const other = await byOrder("#1195", "piece");
    await run((tx) => receiveBatch(tx, w.batch, { items: [{ jobId: other.id, outcome: "back", receivedOn: "2026-11-25" }] }));
    await run((tx) => recordJobStage(tx, other.id, { stage: "sent_to_client", on: "2026-11-30" }));
    await run((tx) => undoJobStage(tx, other.id, { stage: "sent_to_client" }));
    expect((await run((tx) => getJob(tx, other.id))).batches[0]).toMatchObject({ receivedOn: "2026-11-25", outcome: "back", receivedWhenSent: false });
  });

  it("WKF1 an order marked as sent in Tohyee: its piece's casting is back at once", async () => {
    const piece = await byOrder("#1196", "piece");
    await run((tx) => recordJobStage(tx, piece.id, { stage: "impression_received", on: "2026-11-10" }));
    await run((tx) => sendBatch(tx, { kind: "casting", jobIds: [piece.id], sentOn: "2026-11-18" }));
    await run((tx) => markHeldOrderSent(tx, w.connection, "7196", "2026-12-10"));
    const sent = await run((tx) => getJob(tx, piece.id));
    expect(sent).toMatchObject({ state: "done", reached: "sent_to_client", reachedOn: "2026-12-10" });
    expect(sent.batches[0]).toMatchObject({ receivedOn: "2026-12-10", outcome: "back", receivedWhenSent: true });
  });

  it("WKF3 a piece sent, then replated as a remake: its casting, marked back when it was sent, stays back", async () => {
    const piece = await byOrder("#1197", "piece");
    expect(piece.plated).toBe(true);
    await run((tx) => recordJobStage(tx, piece.id, { stage: "impression_received", on: "2026-11-10" }));
    const casting = (await run((tx) => sendBatch(tx, { kind: "casting", jobIds: [piece.id], sentOn: "2026-11-18" }))).batch;
    await run((tx) => recordJobStage(tx, piece.id, { stage: "polished", on: "2026-11-25" }));
    const plating = (await run((tx) => sendBatch(tx, { kind: "plating", jobIds: [piece.id], sentOn: "2026-11-26" }))).batch;
    await run((tx) => receiveBatch(tx, plating.id, { items: [{ jobId: piece.id, outcome: "back", receivedOn: "2026-11-28" }] }));
    await run((tx) => recordJobStage(tx, piece.id, { stage: "sent_to_client", on: "2026-11-30" }));
    const castingLine = async () => (await run((tx) => getJob(tx, piece.id))).batches.find((line) => line.batchId === casting.id);
    // Back by the day it was polished.
    expect(await castingLine()).toMatchObject({ receivedOn: "2026-11-25", outcome: "back", receivedWhenSent: true });

    await run((tx) => sendBatch(tx, { kind: "plating", jobIds: [piece.id], sentOn: "2026-12-05", remakes: [{ jobId: piece.id, reason: "The plating wore through" }] }));
    expect(await run((tx) => getJob(tx, piece.id))).toMatchObject({ state: "open", waitingOn: "plating_received" });
    expect(await castingLine()).toMatchObject({ receivedOn: "2026-11-25", outcome: "back", receivedWhenSent: true });
    expect((await run((tx) => listBatches(tx, { away: true }))).map((entry) => entry.id)).not.toContain(casting.id);
  });

  it("WKF4 a person who knows the day #1192's necklace came back records it over the guess", async () => {
    await run((tx) => receiveBatch(tx, w.batch, { items: [{ jobId: w.necklace, outcome: "back", receivedOn: "2026-12-02", weightGrams: "4.1" }] }));
    const detail = await run((tx) => getJob(tx, w.necklace));
    expect(detail.batches[0]).toMatchObject({ receivedOn: "2026-12-02", outcome: "back", outcomeNote: null, receivedWhenSent: false, weightGrams: "4.100" });
    expect(stageOf(detail, "casting_received")).toEqual({ stage: "casting_received", on: "2026-12-02", how: "worked_out" });
    // Recorded by a person now, so it can't be recorded again.
    await expect(run((tx) => receiveBatch(tx, w.batch, { items: [{ jobId: w.necklace, outcome: "back" }] }))).rejects.toThrow("recorded as back already");
  });

  it("WKI1, WKI2 INV for #1192 shows each line's job and the stage it has reached; a hand-added job naming the invoice is listed apart", async () => {
    const piece = await byOrder("#1192", "piece");
    const kitJob = await byOrder("#1192", "kit");
    expect(piece.invoiceId).not.toBeNull();
    const invoiceId = piece.invoiceId!;
    // Its impression (recorded on the necklace in WKF1) is on the kit.
    const extra = (await run((tx) => addJob(tx, { description: "Matching earrings for #1192", invoiceId }))).job;
    const removed = (await run((tx) => addJob(tx, { description: "Added by mistake", invoiceId }))).job;
    await run((tx) => removeJob(tx, removed.id, { reason: "Wrong invoice" }));

    const found = await run((tx) => invoiceJobs(tx, invoiceId));
    const lines = (await run((tx) => tx.query<{ line_order: number; description: string }>("select line_order, description from sales_invoice_lines where invoice_id = $1 order by line_order", [invoiceId]))).rows;
    const lineOf = (description: string) => lines.find((line) => line.description === description)!.line_order;
    expect(found).toEqual({
      lines: [
        { lineOrder: lineOf(KIT_NAME), job: { id: kitJob.id, kind: "kit", description: KIT_NAME, reached: "impression_received", reachedOn: "2026-11-10", reachedDateUnknown: false, waitingOn: null, state: "done" } },
        { lineOrder: lineOf(NECKLACE_NAME), job: { id: piece.id, kind: "piece", description: NECKLACE_NAME, reached: "sent_to_client", reachedOn: "2026-12-16", reachedDateUnknown: false, waitingOn: null, state: "done" } },
      ],
      others: [expect.objectContaining({ id: extra.id, description: "Matching earrings for #1192", state: "open" })],
    });

    // Anyone who can see the invoice; nothing while Workshop is off.
    const viewerCookie = await sessionCookieFor(viewer);
    const read = await (invoiceJobsRoute.GET as Handler)(apiRequest(`/api/workshop/invoice-jobs?organisationId=${ORG}&invoiceId=${invoiceId}`, { cookie: viewerCookie }), {} as never);
    expect(read.status).toBe(200);
    expect(((await read.json()) as { jobs: { lines: unknown[] } }).jobs.lines).toHaveLength(2);
    const missing = await (invoiceJobsRoute.GET as Handler)(apiRequest(`/api/workshop/invoice-jobs?organisationId=${ORG}&invoiceId=999999`, { cookie: viewerCookie }), {} as never);
    expect(missing.status).toBe(404);
    await run((tx) => updateJobSettings(tx, { enabled: false }));
    expect(await run((tx) => invoiceJobs(tx, invoiceId))).toBeNull();
    await run((tx) => updateJobSettings(tx, { enabled: true }));
  });
});
