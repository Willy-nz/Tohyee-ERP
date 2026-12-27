import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import * as jobsRoute from "@/app/api/workshop/jobs/route";
import * as settingsRoute from "@/app/api/workshop/settings/route";
import { findAiTool } from "@/lib/ai/catalogue";
import { ToolFileAnswer } from "@/lib/ai/tools";
import type { SessionUser } from "@/lib/auth/sessions";
import { approveBill, createBill } from "@/lib/bills/service";
import { createContact } from "@/lib/contacts/service";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { getOrganisation } from "@/lib/organisations/registry";
import { updateOrganisationSettings } from "@/lib/organisation-settings/update";
import { addAttachment } from "@/lib/records/extras";
import { connectStore, syncConnection, updateConnectionSettings } from "@/lib/sales-platforms/service";
import { setSalesPlatformFetchForTests } from "@/lib/sales-platforms/shopify";
import { createTaxCode } from "@/lib/tax/codes";
import { draftBatchNote, getBatch, listBatches, receiveBatch, removeBatch, sendBatch } from "@/lib/workshop/batches";
import { addJob, getJob, listJobProducts, listJobs, recordJobStage, removeJob, setJobProductKind, undoJobStage, updateJob, updateJobSettings } from "@/lib/workshop/jobs";
import { AROHA, CLIENT_ID, CLIENT_SECRET, fakeShopifyStore, type OrderFixture, storeState } from "../helpers/fake-shopify-orders";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, key, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "workshop-co";
const SECRET_KEY = "a-test-secret-key-that-is-long-enough-123";
const GST = (amount: string) => [{ title: "GST", rate: 0.15, amount }];
type Handler = (request: Request, context: never) => Promise<Response>;

/** A made-up order: a pendant to make (a stock item in the shop) and the impression kit for it, paid 1 Nov. */
const ORDER: OrderFixture = {
  id: 7001,
  name: "#1001",
  processedAt: "2026-10-31T20:00:00Z",
  updatedAt: "2026-10-31T20:01:00Z",
  financialStatus: "PAID",
  taxesIncluded: true,
  total: "138.00",
  customer: AROHA,
  billingCountry: "NZ",
  lines: [
    { id: 8001, name: "Sterling Silver Paw Pendant - Round", sku: "GIFTBOX", quantity: 1, variantId: 3004, originalTotal: "115.00", tax: GST("15.00") },
    { id: 8002, name: "Impression kit", sku: "CANDLE-L", quantity: 1, variantId: 3001, originalTotal: "23.00", tax: GST("3.00") },
  ],
  shipping: [],
  transactions: [{ id: 9701, kind: "SALE", amount: "138.00", processedAt: "2026-10-31T20:00:00Z" }],
};

/** Workshop (WK1-WK16 in docs/ACCOUNTING-EXAMPLES.md, following common practice, not yet reviewed). Not tried against a real store. */
describeWithDatabase("workshop jobs and batches", () => {
  let server: TestServer;
  let owner: SessionUser;
  let viewer: SessionUser;
  const savedKey = process.env.TOHYEE_SECRET_KEY;
  const w = {} as Record<string, string>;
  const state = storeState();
  let sync: (at: string) => Promise<unknown>;
  const as = (user: SessionUser) => <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: user.id, email: user.email }, work);
  const run = <T>(work: (tx: OrgTx) => Promise<T>) => as(owner)(work);
  const context = { source: "ai:test", role: "owner" } as never;
  const stageOf = (job: { stages: Array<{ stage: string; on: string | null; how: string | null }> }, stage: string) => job.stages.find((entry) => entry.stage === stage);

  beforeAll(async () => {
    server = await startTestServer();
    process.env.TOHYEE_SECRET_KEY = SECRET_KEY;
    owner = await createTestUser("jade@workshop.nz", { serverAdmin: true, displayName: "Jade" });
    viewer = await createTestUser("viewer@workshop.nz");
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
    // The products come in (the pendant is a stock item in the fake shop), and one is bought so it can be sent.
    await sync("2026-10-01T01:00:00Z");
    const pendant = (await run((tx) => tx.query<{ id: string }>("select id from items where code = 'GIFTBOX'"))).rows[0];
    const supplier = (await run((tx) => createContact(tx, { idempotencyKey: key("c"), name: "Silver Co", isSupplier: true }))).contact;
    w.caster = supplier.id;
    const bill = await run((tx) =>
      createBill(tx, { idempotencyKey: key("bill"), contactId: supplier.id, billDate: "2026-10-01", dueDate: "2026-10-20", supplierInvoiceNumber: "S-1", amountsMode: "exclusive", lines: [{ itemId: pendant.id, description: "Pendants", quantity: "1", unitPrice: "20.00", accountCode: "1400", taxCode: "GST" }] }),
    );
    await run((tx) => approveBill(tx, bill.bill.id, { idempotencyKey: key("a") }));
  });
  afterEach(() => setSalesPlatformFetchForTests(null));
  afterAll(async () => {
    process.env.TOHYEE_SECRET_KEY = savedKey;
    await server?.teardown();
  });

  it("WK1 is off until an admin turns it on; nothing is made or listed while it's off", async () => {
    state.orders.push(structuredClone(ORDER));
    await sync("2026-11-01T01:00:00Z");
    await expect(run((tx) => listJobs(tx))).rejects.toThrow("Workshop is off");
    expect((await run((tx) => tx.query("select 1 from workshop_jobs"))).rowCount).toBe(0);
    await expect(as(viewer)((tx) => updateJobSettings(tx, { enabled: true }))).rejects.toThrow();
    const on = await run((tx) => updateJobSettings(tx, { enabled: true, castingNote: "From Jade at Glenmore. Please return by courier." }));
    expect(on).toMatchObject({ enabled: true, castingNote: "From Jade at Glenmore. Please return by courier.", jobsMade: 2 });
  });

  it("WK2, WK3, WK5 makes a job for each order line: the kit, and the piece that uses it; stages come from the order and the books", async () => {
    const jobs = await run((tx) => listJobs(tx, { today: "2026-11-02" }));
    expect(jobs).toHaveLength(2);
    const piece = jobs.find((job) => job.kind === "piece")!;
    const kit = jobs.find((job) => job.kind === "kit")!;
    w.piece = piece.id;
    w.kit = kit.id;
    expect(piece).toMatchObject({ source: "order", orderName: "#1001", description: "Sterling Silver Paw Pendant - Round", metal: "Sterling silver", plated: false, kitJobId: kit.id, reached: "paid", waitingOn: "kit_sent", state: "open", daysAtStage: 1 });
    expect(kit).toMatchObject({ source: "order", orderName: "#1001", metal: null, piecesUsingKit: 1, reached: "paid", waitingOn: "kit_sent" });
    expect(stageOf(piece, "invoiced")).toEqual({ stage: "invoiced", on: "2026-11-01", how: "worked_out" });
    expect(stageOf(piece, "paid")).toEqual({ stage: "paid", on: "2026-11-01", how: "worked_out" });
    // Bringing the orders in again makes nothing twice.
    await sync("2026-11-02T01:00:00Z");
    expect(await run((tx) => listJobs(tx))).toHaveLength(2);
    expect(await run((tx) => listJobProducts(tx))).toEqual([
      { productKey: "impression kit", kind: "kit", chosen: false, lines: 1 },
      { productKey: "sterling silver paw pendant", kind: "piece", chosen: false, lines: 1 },
    ]);
  });

  it("WK4, WK5 the kit is sent when the shop sends its line; the impression is recorded on the kit and the piece follows", async () => {
    state.orders[0].fulfilmentStatus = "PARTIALLY_FULFILLED";
    state.orders[0].fulfilments = [{ id: 9901, createdAt: "2026-11-02T22:00:00Z", lines: [{ lineId: 8002, quantity: 1 }] }];
    state.orders[0].updatedAt = "2026-11-02T22:00:01Z";
    await sync("2026-11-03T01:00:00Z");
    const sent = await run((tx) => getJob(tx, w.piece));
    expect(stageOf(sent, "kit_sent")).toEqual({ stage: "kit_sent", on: "2026-11-03", how: "worked_out" });
    expect(sent).toMatchObject({ reached: "kit_sent", waitingOn: "impression_received", kit: { id: w.kit, orderName: "#1001" } });
    expect(stageOf(sent, "sent_to_client")?.on).toBeNull();
    await expect(run((tx) => recordJobStage(tx, w.kit, { stage: "kit_sent", on: "2026-11-03" }))).rejects.toThrow("The shop already says that was sent on 2026-11-03");
    await expect(run((tx) => recordJobStage(tx, w.kit, { stage: "polished" }))).rejects.toThrow('A kit job has no "Polished and finished" stage');
    await expect(run((tx) => recordJobStage(tx, w.piece, { stage: "impression_received", on: "2999-01-01" }))).rejects.toThrow("in the future");
    await expect(as(viewer)((tx) => recordJobStage(tx, w.piece, { stage: "impression_received", on: "2026-11-12" }))).rejects.toThrow();
    // Recorded on the piece, it lands on its kit.
    const back = await run((tx) => recordJobStage(tx, w.piece, { stage: "impression_received", on: "2026-11-12", note: "Good clear print" }));
    expect(back).toMatchObject({ reached: "impression_received", reachedOn: "2026-11-12", waitingOn: "sent_to_casting" });
    const kit = await run((tx) => getJob(tx, w.kit));
    expect(kit).toMatchObject({ state: "done", waitingOn: null });
    expect(kit.events).toEqual([expect.objectContaining({ stage: "impression_received", happenedOn: "2026-11-12", note: "Good clear print", source: "typed", undone: false })]);
    await expect(run((tx) => recordJobStage(tx, w.kit, { stage: "impression_received", on: "2026-11-13" }))).rejects.toThrow("recorded on that job already");
    // Undone, the piece goes back to waiting; recorded again, it moves on.
    expect(await run((tx) => undoJobStage(tx, w.piece, { stage: "impression_received" }))).toMatchObject({ waitingOn: "impression_received" });
    await expect(run((tx) => undoJobStage(tx, w.piece, { stage: "impression_received" }))).rejects.toThrow("isn't recorded on that job");
    await run((tx) => recordJobStage(tx, w.kit, { stage: "impression_received", on: "2026-11-12" }));
    expect((await run((tx) => getJob(tx, w.kit))).events.map((event) => event.undone)).toEqual([true, false]);
  });

  it("WK6, WK7, WK11, WK12 adds jobs by hand: a piece with no kit, and a free kit with no money; details can be changed", async () => {
    const customer = (await run((tx) => createContact(tx, { idempotencyKey: key("c"), name: "Mere Tane", isCustomer: true }))).contact;
    const added = await run((tx) => addJob(tx, { description: "Gold Vermeil Nose Print Necklace", contactId: customer.id, promisedOn: "2026-11-20", operationKey: "screen:k1" }));
    expect(added).toMatchObject({ created: true, job: { kind: "piece", source: "typed", contactName: "Mere Tane", metal: "Sterling silver", plated: true, quantity: "1", reached: null, waitingOn: "invoiced", kitJobId: null } });
    w.plated = added.job.id;
    expect(await run((tx) => addJob(tx, { description: "Something else", operationKey: "screen:k1" }))).toMatchObject({ created: false, job: { id: w.plated } });
    expect(added.job.stages.map((entry) => entry.stage)).toEqual(["invoiced", "paid", "impression_received", "sent_to_casting", "casting_received", "polished", "sent_to_plating", "plating_received", "sent_to_client"]);
    expect((await run((tx) => listJobs(tx, { today: "2026-11-25", search: "nose print" })))[0]).toMatchObject({ id: w.plated, late: true });
    await expect(run((tx) => recordJobStage(tx, w.plated, { stage: "kit_sent" }))).rejects.toThrow("This piece has no kit linked");
    // A free kit: no invoice, no payment, the same stages.
    const free = await run((tx) => addJob(tx, { kind: "kit", description: "Free impression kit", contactId: customer.id }));
    w.freeKit = free.job.id;
    // On its own it's finished once sent (WKS6); a piece linked to it opens it again.
    expect(await run((tx) => recordJobStage(tx, w.freeKit, { stage: "kit_sent", on: "2026-11-04" }))).toMatchObject({ reached: "kit_sent", waitingOn: null, state: "done" });
    // Linking the piece to it brings the kit's stages onto the piece.
    const linked = await run((tx) => updateJob(tx, w.plated, { kitJobId: w.freeKit, note: "Nose print, 45cm chain" }));
    expect(linked).toMatchObject({ kitJobId: w.freeKit, note: "Nose print, 45cm chain", reached: "kit_sent", waitingOn: "impression_received" });
    expect(await run((tx) => getJob(tx, w.freeKit))).toMatchObject({ state: "open", waitingOn: "impression_received", piecesUsingKit: 1 });
    await expect(run((tx) => updateJob(tx, w.freeKit, { plated: true }))).rejects.toThrow("A kit isn't plated");
    await expect(run((tx) => updateJob(tx, w.freeKit, { kitJobId: w.kit }))).rejects.toThrow("A kit job doesn't use another kit");
    await expect(run((tx) => updateJob(tx, w.plated, {}))).rejects.toThrow("Give something to change");
    await run((tx) => recordJobStage(tx, w.plated, { stage: "impression_received", on: "2026-11-13" }));
    expect(await run((tx) => getJob(tx, w.freeKit))).toMatchObject({ state: "done", piecesUsingKit: 1 });
  });

  it("WK14, WK15 drafts the note and sends pieces to casting together; says which can't go", async () => {
    const draft = await run((tx) => draftBatchNote(tx, { kind: "casting", jobIds: [w.piece, w.plated, w.kit] }));
    expect(draft.note).toBe(
      ["From Jade at Glenmore. Please return by courier.", "Casting: 3 pieces", "1. #1001 · Sterling Silver Paw Pendant - Round · Sterling silver", "2. Gold Vermeil Nose Print Necklace · Sterling silver", "3. #1001 · Impression kit"].join("\n"),
    );
    expect(draft.cantGo).toEqual(["#1001 (Impression kit) is a kit, not a piece."]);
    await expect(run((tx) => sendBatch(tx, { kind: "casting", jobIds: [w.piece, w.kit] }))).rejects.toThrow("is a kit, not a piece");
    await expect(run((tx) => sendBatch(tx, { kind: "plating", jobIds: [w.piece] }))).rejects.toThrow("isn't a plated piece");
    await expect(run((tx) => sendBatch(tx, { kind: "plating", jobIds: [w.plated] }))).rejects.toThrow("hasn't come back from casting yet");
    await expect(run((tx) => sendBatch(tx, { kind: "casting", jobIds: [w.piece, w.piece] }))).rejects.toThrow("listed twice");
    await expect(run((tx) => sendBatch(tx, { kind: "casting", jobIds: [w.piece], sentOn: "2999-01-01" }))).rejects.toThrow("in the future");
    const sent = await run((tx) => sendBatch(tx, { kind: "casting", jobIds: [w.piece, w.plated], sentOn: "2026-11-14", contactId: w.caster, operationKey: "screen:b1" }));
    expect(sent).toMatchObject({ created: true, batch: { kind: "casting", sentOn: "2026-11-14", contactName: "Silver Co", pieces: 2, back: 0, allBack: false, source: "typed" } });
    expect(sent.batch.note).toContain("Casting: 2 pieces\n1. #1001");
    w.casting = sent.batch.id;
    expect(await run((tx) => sendBatch(tx, { kind: "casting", jobIds: [w.piece], operationKey: "screen:b1" }))).toMatchObject({ created: false, batch: { id: w.casting } });
    expect(await run((tx) => getJob(tx, w.piece))).toMatchObject({ reached: "sent_to_casting", reachedOn: "2026-11-14", waitingOn: "casting_received" });
    await expect(run((tx) => sendBatch(tx, { kind: "casting", jobIds: [w.piece] }))).rejects.toThrow("is at casting already");
    await expect(run((tx) => removeJob(tx, w.piece, { reason: "wrong" }))).rejects.toThrow("away in a batch");
    expect(await run((tx) => listBatches(tx, { away: true }))).toEqual([expect.objectContaining({ id: w.casting })]);
  });

  it("WK16 records pieces coming back with their weights: one right, one to recast; the recast goes again", async () => {
    await expect(run((tx) => receiveBatch(tx, w.casting, { receivedOn: "2026-11-10", items: [{ jobId: w.piece, outcome: "back" }] }))).rejects.toThrow("before the batch was sent");
    await expect(run((tx) => receiveBatch(tx, w.casting, { receivedOn: "2026-11-28", items: [{ jobId: w.plated, outcome: "redo" }] }))).rejects.toThrow("say why it has to go again");
    await expect(run((tx) => receiveBatch(tx, w.casting, { receivedOn: "2026-11-28", items: [{ jobId: w.piece }] }))).rejects.toThrow("say whether it came back right");
    await expect(run((tx) => receiveBatch(tx, w.casting, { receivedOn: "2026-11-28", items: [{ jobId: w.piece, outcome: "back", weightGrams: "-1" }] }))).rejects.toThrow("the weight is in grams");
    await expect(run((tx) => receiveBatch(tx, w.casting, { receivedOn: "2026-11-28", items: [{ jobId: w.kit, outcome: "back" }] }))).rejects.toThrow("isn't in this batch");
    const back = await run((tx) =>
      receiveBatch(tx, w.casting, {
        receivedOn: "2026-11-28",
        items: [
          { jobId: w.piece, outcome: "back", weightGrams: "4.82", weightSource: "photo" },
          { jobId: w.plated, outcome: "redo", note: "Porous on the back", weightGrams: "3.1" },
        ],
      }),
    );
    expect(back).toMatchObject({ pieces: 2, back: 2, allBack: true });
    expect(back.items).toEqual([
      expect.objectContaining({ jobId: w.piece, receivedOn: "2026-11-28", outcome: "back", weightGrams: "4.820", weightSource: "photo" }),
      expect.objectContaining({ jobId: w.plated, outcome: "redo", outcomeNote: "Porous on the back", weightGrams: "3.100", weightSource: "typed" }),
    ]);
    await expect(run((tx) => receiveBatch(tx, w.casting, { items: [{ jobId: w.piece, outcome: "back" }] }))).rejects.toThrow("is recorded as back already");
    await expect(run((tx) => removeBatch(tx, w.casting, { reason: "wrong" }))).rejects.toThrow("Pieces have come back");
    // A weight can be corrected later, with no outcome.
    expect((await run((tx) => receiveBatch(tx, w.casting, { items: [{ jobId: w.piece, weightGrams: "4.85", weightSource: "asked" }] }))).items[0]).toMatchObject({ weightGrams: "4.850", weightSource: "asked", receivedOn: "2026-11-28" });
    expect(await run((tx) => getJob(tx, w.piece))).toMatchObject({ reached: "casting_received", reachedOn: "2026-11-28", waitingOn: "polished", redo: null });
    expect(await run((tx) => getJob(tx, w.plated))).toMatchObject({ reached: "impression_received", waitingOn: "sent_to_casting", redo: "casting" });
    // The recast: a new batch, saved wrongly once and removed, then sent; both stay on the job.
    const wrong = await run((tx) => sendBatch(tx, { kind: "casting", jobIds: [w.plated], sentOn: "2026-11-29" }));
    expect(await run((tx) => removeBatch(tx, wrong.batch.id, { reason: "Not sent yet" }))).toMatchObject({ status: "removed", removedReason: "Not sent yet" });
    expect(await run((tx) => getJob(tx, w.plated))).toMatchObject({ waitingOn: "sent_to_casting", redo: "casting" });
    const again = await run((tx) => sendBatch(tx, { kind: "casting", jobIds: [w.plated], sentOn: "2026-11-30" }));
    await run((tx) => receiveBatch(tx, again.batch.id, { receivedOn: "2026-12-03", items: [{ jobId: w.plated, outcome: "back", weightGrams: "3.2" }] }));
    const recast = await run((tx) => getJob(tx, w.plated));
    expect(recast).toMatchObject({ reached: "casting_received", reachedOn: "2026-12-03", waitingOn: "polished", redo: null });
    expect(recast.batches.map((line) => [line.sentOn, line.outcome, line.weightGrams])).toEqual([
      ["2026-11-14", "redo", "3.100"],
      ["2026-11-30", "back", "3.200"],
    ]);
    expect(await run((tx) => listBatches(tx, {}))).toHaveLength(2);
    expect(await run((tx) => listBatches(tx, { includeRemoved: true }))).toHaveLength(3);
  });

  it("WK8, WK9 polishing is recorded; a plated piece goes to plating; done when the shop sends the piece", async () => {
    expect(await run((tx) => recordJobStage(tx, w.piece, { stage: "polished", on: "2026-11-29" }))).toMatchObject({ reached: "polished", waitingOn: "sent_to_client" });
    await run((tx) => recordJobStage(tx, w.plated, { stage: "polished", on: "2026-12-04" }));
    const plating = await run((tx) => sendBatch(tx, { kind: "plating", jobIds: [w.plated], sentOn: "2026-12-04" }));
    expect(plating.batch.note).toBe("Plating: 1 piece\n1. Gold Vermeil Nose Print Necklace · Sterling silver");
    expect(await run((tx) => getJob(tx, w.plated))).toMatchObject({ reached: "sent_to_plating", waitingOn: "plating_received" });
    await run((tx) => receiveBatch(tx, plating.batch.id, { receivedOn: "2026-12-05", items: [{ jobId: w.plated, outcome: "back" }] }));
    expect(await run((tx) => getJob(tx, w.plated))).toMatchObject({ reached: "plating_received", waitingOn: "sent_to_client", state: "open" });
    // The shop sends the pendant: the job is done, on the shop's day.
    state.orders[0].fulfilmentStatus = "FULFILLED";
    state.orders[0].fulfilments!.push({ id: 9902, createdAt: "2026-11-30T22:00:00Z", lines: [{ lineId: 8001, quantity: 1 }] });
    state.orders[0].updatedAt = "2026-11-30T22:00:01Z";
    await sync("2026-12-01T01:00:00Z");
    const done = await run((tx) => getJob(tx, w.piece));
    expect(done).toMatchObject({ reached: "sent_to_client", reachedOn: "2026-12-01", waitingOn: null, state: "done" });
    expect(stageOf(done, "sent_to_client")?.how).toBe("worked_out");
    expect((await run((tx) => listJobs(tx))).map((job) => job.id)).toEqual([w.plated]);
    expect((await run((tx) => listJobs(tx, { state: "done" }))).map((job) => job.id).sort()).toEqual([w.piece, w.kit, w.freeKit].sort());
    // A piece sold outside the shop is sent on a person's word.
    expect(await run((tx) => recordJobStage(tx, w.plated, { stage: "sent_to_client", on: "2026-12-05" }))).toMatchObject({ state: "done" });
  });

  it("WK13 removes a job, kept with its reason; a product that's never a job stops making them", async () => {
    const extra = await run((tx) => addJob(tx, { description: "Charm added by mistake" }));
    await expect(run((tx) => removeJob(tx, extra.job.id, { reason: "" }))).rejects.toThrow();
    expect(await run((tx) => removeJob(tx, extra.job.id, { reason: "Entered twice" }))).toMatchObject({ status: "removed", removedReason: "Entered twice" });
    expect((await run((tx) => listJobs(tx, { state: "all" }))).some((job) => job.id === extra.job.id)).toBe(false);
    expect((await run((tx) => listJobs(tx, { state: "all", includeRemoved: true }))).some((job) => job.id === extra.job.id)).toBe(true);
    // A second order comes in; its pendant is then said to be not a job.
    state.orders.push({ ...structuredClone(ORDER), id: 7002, name: "#1002", processedAt: "2026-12-01T20:00:00Z", updatedAt: "2026-12-01T20:01:00Z", lines: [{ id: 8011, name: "Curb Chain - 45cm", sku: "CANDLE-L", quantity: 1, variantId: 3001, originalTotal: "23.00", tax: GST("3.00") }], total: "23.00", transactions: [{ id: 9711, kind: "SALE", amount: "23.00", processedAt: "2026-12-01T20:00:00Z" }] });
    await sync("2026-12-02T01:00:00Z");
    const chain = (await run((tx) => listJobs(tx))).find((job) => job.orderName === "#1002")!;
    expect(chain).toMatchObject({ kind: "piece", description: "Curb Chain - 45cm", kitJobId: w.kit });
    const said = await run((tx) => setJobProductKind(tx, { productKey: "curb chain", kind: "not_a_job" }));
    expect(said).toMatchObject({ product: { productKey: "curb chain", kind: "not_a_job", chosen: true }, jobsRemoved: 1 });
    expect((await run((tx) => listJobs(tx))).some((job) => job.orderName === "#1002")).toBe(false);
    await sync("2026-12-03T01:00:00Z");
    expect((await run((tx) => listJobs(tx, { state: "all" }))).some((job) => job.orderName === "#1002")).toBe(false);
  });

  it("the AI's tools: list and read jobs, look at a photo, and act with the same rules", async () => {
    const photo = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    const attached = await run((tx) => addAttachment(tx, "owner", "workshop-job", w.piece, { idempotencyKey: key("photo"), fileName: "casting.jpg", content: photo }));
    const listed = (await run((tx) => findAiTool("list_workshop_jobs")!.run(tx, { state: "all", limit: 2 }, context))) as { jobs: unknown[]; more: boolean; nextCursor: string | null };
    expect(listed.jobs).toHaveLength(2);
    expect(listed.more).toBe(true);
    const read = (await run((tx) => findAiTool("get_workshop_job")!.run(tx, { jobId: w.piece }, context))) as { photos: number; files: Array<{ fileId: string; fileName: string }> };
    expect(read).toMatchObject({ photos: 1, files: [{ fileId: attached.attachment.id, fileName: "casting.jpg" }] });
    const looked = await run((tx) => findAiTool("get_workshop_job_photo")!.run(tx, { jobId: w.piece, fileId: attached.attachment.id }, context));
    expect(looked).toBeInstanceOf(ToolFileAnswer);
    const added = (await run((tx) => findAiTool("add_workshop_job")!.run(tx, { description: "Silver paw ring", idempotencyKey: "ai-job-0001" }, context))) as { created: boolean; job: { id: string; source: string } };
    expect(added).toMatchObject({ created: true, job: { source: "ai" } });
    expect(await run((tx) => findAiTool("add_workshop_job")!.run(tx, { description: "Silver paw ring", idempotencyKey: "ai-job-0001" }, context))).toMatchObject({ created: false, job: { id: added.job.id } });
    expect(await run((tx) => findAiTool("record_workshop_stage")!.run(tx, { jobId: added.job.id, stage: "impression_received", on: "2026-12-01" }, context))).toMatchObject({ job: { waitingOn: "sent_to_casting" } });
    expect((await run((tx) => getJob(tx, added.job.id))).events[0]).toMatchObject({ source: "ai" });
    expect(findAiTool("undo_workshop_stage")).toMatchObject({ level: "full" });
    expect(findAiTool("remove_workshop_job")).toMatchObject({ level: "full" });
    expect(findAiTool("remove_workshop_batch")).toMatchObject({ level: "full" });
  });

  it("the routes: viewers read, bookkeepers and up write, admins turn it on and off", async () => {
    const ownerCookie = await sessionCookieFor(owner);
    const viewerCookie = await sessionCookieFor(viewer);
    const list = await (jobsRoute.GET as Handler)(apiRequest(`/api/workshop/jobs?organisationId=${ORG}&state=all`, { cookie: viewerCookie }), {} as never);
    expect(list.status).toBe(200);
    expect(((await list.json()) as { jobs: unknown[] }).jobs.length).toBeGreaterThan(3);
    const refused = await (jobsRoute.POST as Handler)(apiRequest("/api/workshop/jobs", { method: "POST", cookie: viewerCookie, body: { organisationId: ORG, description: "Nope" } }), {} as never);
    expect(refused.status).toBe(403);
    const off = await (settingsRoute.PATCH as Handler)(apiRequest("/api/workshop/settings", { method: "PATCH", cookie: viewerCookie, body: { organisationId: ORG, enabled: false } }), {} as never);
    expect(off.status).toBe(403);
    const turned = await (settingsRoute.PATCH as Handler)(apiRequest("/api/workshop/settings", { method: "PATCH", cookie: ownerCookie, body: { organisationId: ORG, enabled: false } }), {} as never);
    expect(turned.status).toBe(200);
    await expect(run((tx) => getBatch(tx, w.casting))).rejects.toThrow("Workshop is off");
  });
});
