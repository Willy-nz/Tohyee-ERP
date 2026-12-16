import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import type { SessionUser } from "@/lib/auth/sessions";
import type { OrgTx } from "@/lib/db/org-transaction";
import { getOrganisation } from "@/lib/organisations/registry";
import { updateOrganisationSettings } from "@/lib/organisations/settings";
import { connectStore, syncConnection, updateConnectionSettings } from "@/lib/sales-platforms/service";
import { setSalesPlatformFetchForTests } from "@/lib/sales-platforms/shopify";
import { createTaxCode } from "@/lib/tax/codes";
import { getBatch, listBatches, receiveBatch, sendBatch } from "@/lib/workshop/batches";
import { addJob, getJob, linkJobToOrder, listJobs, recordJobStage, undoJobStage, updateJobSettings } from "@/lib/workshop/jobs";
import { AROHA, CLIENT_ID, CLIENT_SECRET, fakeShopifyStore, type OrderFixture, storeState } from "../helpers/fake-shopify-orders";
import { createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, key, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "workshop-sent-back-co";
const SECRET_KEY = "a-test-secret-key-that-is-long-enough-123";
const GST = (amount: string) => [{ title: "GST", rate: 0.15, amount }];

const order = (id: number, name: string, lines: OrderFixture["lines"]): OrderFixture => ({
  id,
  name,
  processedAt: "2026-11-02T20:00:00Z",
  updatedAt: "2026-11-02T20:01:00Z",
  financialStatus: "PAID",
  taxesIncluded: true,
  total: lines.reduce((sum, line) => sum + Number(line.originalTotal), 0).toFixed(2),
  customer: AROHA,
  billingCountry: "NZ",
  lines,
  shipping: [],
  tags: [],
  transactions: [{ id: id + 2000, kind: "SALE", amount: lines.reduce((sum, line) => sum + Number(line.originalTotal), 0).toFixed(2), processedAt: "2026-11-02T20:00:00Z" }],
});
const necklace = (id: number) => ({ id, name: "9ct Solid Gold Impression Necklace - Round / 45cm", sku: "CANDLE-L", quantity: 1, variantId: 3001, originalTotal: "690.00", tax: GST("90.00") });

/** WKL9 in docs/ACCOUNTING-EXAMPLES.md (following common practice, not yet reviewed): a piece sent to the client is back from its casting or plating. */
describeWithDatabase("workshop: a piece sent to the client is back from its batch", () => {
  let server: TestServer;
  let owner: SessionUser;
  const savedKey = process.env.TOHYEE_SECRET_KEY;
  const state = storeState();
  let sync: (at: string) => Promise<unknown>;
  const run = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: owner.id, email: owner.email }, work);
  const itemOf = async (batchId: string, jobId: string) => (await run((tx) => getBatch(tx, batchId))).items.find((item) => item.jobId === jobId)!;
  const handJob = async (description: string, plated = false) => {
    const id = (await run((tx) => addJob(tx, { description, metal: "Sterling silver", plated }))).job.id;
    await run((tx) => recordJobStage(tx, id, { stage: "impression_received", on: "2026-11-10" }));
    return id;
  };

  beforeAll(async () => {
    server = await startTestServer();
    process.env.TOHYEE_SECRET_KEY = SECRET_KEY;
    owner = await createTestUser("jess@workshop-sent-back.nz", { serverAdmin: true });
    await createTestOrganisation(owner, ORG);
    await run(async (tx) => {
      await createTaxCode(tx, { idempotencyKey: key("tax"), code: "EXPORT", label: "Exports", category: "zero_rated", rate: "0", effectiveFrom: "2010-10-01" });
      await updateOrganisationSettings(tx, { gstNumber: "123-456-789", gstRegistered: true, exportTaxCode: "EXPORT" });
    });
    setSalesPlatformFetchForTests(fakeShopifyStore(state));
    const record = (await getOrganisation(ORG))!;
    const connection = await connectStore(
      record,
      { userId: owner.id, email: owner.email },
      { platform: "shopify", storeDomain: "glenmore", authMethod: "client_credentials", clientId: CLIENT_ID, clientSecret: CLIENT_SECRET },
      { webhookOrigin: null, now: new Date("2026-10-01T00:03:01Z") },
    );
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
    await run((tx) => updateJobSettings(tx, { enabled: true }));
  });
  afterEach(() => setSalesPlatformFetchForTests(null));
  afterAll(async () => {
    process.env.TOHYEE_SECRET_KEY = savedKey;
    await server?.teardown();
  });

  it("WKL9 with WKL7: the shop's 'sent' before the piece went to casting doesn't count, so it stays away", async () => {
    state.orders.push({
      ...order(7193, "#1193", [necklace(8193)]),
      fulfilmentStatus: "FULFILLED",
      fulfilments: [{ id: 9193, createdAt: "2026-11-13T22:00:00Z", lines: [{ lineId: 8193, quantity: 1 }] }],
      updatedAt: "2026-11-15T01:00:00Z",
    });
    await sync("2026-11-15T02:00:00Z");
    const made = await handJob("1193 necklace");
    const batch = (await run((tx) => sendBatch(tx, { kind: "casting", jobIds: [made], sentOn: "2026-11-18" }))).batch;
    expect(await run((tx) => linkJobToOrder(tx, made, { orderName: "#1193" }))).toMatchObject({ state: "open", reached: "sent_to_casting" });
    await sync("2026-11-20T02:00:00Z");
    expect(await itemOf(batch.id, made)).toMatchObject({ receivedOn: null, outcome: null });
  });

  it("WKL9 the shop fulfils #1192: its casting is marked back, by the day it was polished, and the batch is no longer away", async () => {
    state.orders.push({ ...order(7192, "#1192", [necklace(8192)]), updatedAt: "2026-11-21T00:00:00Z" });
    await sync("2026-11-21T01:00:00Z");
    const job = (await run((tx) => listJobs(tx, { state: "all" }))).find((entry) => entry.orderName === "#1192")!;
    await run((tx) => recordJobStage(tx, job.id, { stage: "impression_received", on: "2026-11-18" }));
    const batch = (await run((tx) => sendBatch(tx, { kind: "casting", jobIds: [job.id], sentOn: "2026-11-18" }))).batch;
    // Nobody records it coming back; it's polished by 15 Dec.
    await run((tx) => recordJobStage(tx, job.id, { stage: "polished", on: "2026-12-15", dateUnknown: true }));
    expect(await itemOf(batch.id, job.id)).toMatchObject({ receivedOn: null, outcome: null });

    // The shop fulfils it on 16 Dec (NZ time).
    state.orders[state.orders.length - 1] = {
      ...state.orders[state.orders.length - 1],
      fulfilmentStatus: "FULFILLED",
      fulfilments: [{ id: 9192, createdAt: "2026-12-15T22:00:00Z", lines: [{ lineId: 8192, quantity: 1 }] }],
      updatedAt: "2026-12-15T22:01:00Z",
    };
    await sync("2026-12-16T01:00:00Z");

    const sent = await run((tx) => getJob(tx, job.id));
    expect(sent).toMatchObject({ state: "done", reached: "sent_to_client" });
    expect(sent.stages.find((entry) => entry.stage === "sent_to_client")).toMatchObject({ on: "2026-12-16", how: "worked_out" });
    expect(sent.stages.find((entry) => entry.stage === "casting_received")).toMatchObject({ on: "2026-12-15", how: "worked_out" });
    const item = await itemOf(batch.id, job.id);
    expect(item).toMatchObject({ receivedOn: "2026-12-15", outcome: "back" });
    expect(item.outcomeNote).toBe("Not recorded coming back; taken as back when it was sent to the client on 16 Dec 2026.");
    expect((await run((tx) => listBatches(tx, { away: true }))).map((entry) => entry.id)).not.toContain(batch.id);

    // Read again: nothing changes, and a weight can still be added.
    await sync("2026-12-16T02:00:00Z");
    expect(await itemOf(batch.id, job.id)).toMatchObject({ receivedOn: "2026-12-15", outcome: "back" });
    await run((tx) => receiveBatch(tx, batch.id, { items: [{ jobId: job.id, weightGrams: "3.55" }] }));
    expect(await itemOf(batch.id, job.id)).toMatchObject({ receivedOn: "2026-12-15", outcome: "back", weightGrams: "3.550" });
  });

  it("WKL9 a person records it sent: the open batch is back on that day; undoing puts back only what was marked this way", async () => {
    const auto = await handJob("Paw pendant");
    const recorded = await handJob("Nose pendant");
    const batch = (await run((tx) => sendBatch(tx, { kind: "casting", jobIds: [auto, recorded], sentOn: "2026-11-18" }))).batch;
    await run((tx) => receiveBatch(tx, batch.id, { items: [{ jobId: recorded, outcome: "back", receivedOn: "2026-11-25" }] }));

    await run((tx) => recordJobStage(tx, auto, { stage: "sent_to_client", on: "2026-11-28" }));
    await run((tx) => recordJobStage(tx, recorded, { stage: "sent_to_client", on: "2026-11-28" }));
    expect(await itemOf(batch.id, auto)).toMatchObject({ receivedOn: "2026-11-28", outcome: "back" });
    expect(await itemOf(batch.id, recorded)).toMatchObject({ receivedOn: "2026-11-25", outcome: "back", outcomeNote: null });

    await run((tx) => undoJobStage(tx, auto, { stage: "sent_to_client" }));
    await run((tx) => undoJobStage(tx, recorded, { stage: "sent_to_client" }));
    expect(await itemOf(batch.id, auto)).toMatchObject({ receivedOn: null, outcome: null, outcomeNote: null });
    expect(await itemOf(batch.id, recorded)).toMatchObject({ receivedOn: "2026-11-25", outcome: "back" });
    expect(await run((tx) => getJob(tx, auto))).toMatchObject({ state: "open", waitingOn: "casting_received" });
  });

  it("WKL9 a plated piece sent while at plating: its plating is back", async () => {
    const id = await handJob("Vermeil pendant", true);
    const casting = (await run((tx) => sendBatch(tx, { kind: "casting", jobIds: [id], sentOn: "2026-11-18" }))).batch;
    await run((tx) => receiveBatch(tx, casting.id, { items: [{ jobId: id, outcome: "back", receivedOn: "2026-11-24" }] }));
    const plating = (await run((tx) => sendBatch(tx, { kind: "plating", jobIds: [id], sentOn: "2026-11-25" }))).batch;
    await run((tx) => recordJobStage(tx, id, { stage: "sent_to_client", on: "2026-12-02" }));
    expect(await itemOf(plating.id, id)).toMatchObject({ receivedOn: "2026-12-02", outcome: "back" });
    expect(await itemOf(casting.id, id)).toMatchObject({ receivedOn: "2026-11-24", outcome: "back" });
  });

});
