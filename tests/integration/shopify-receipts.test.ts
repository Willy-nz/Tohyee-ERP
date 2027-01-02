import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import * as webhook from "@/app/api/sales-platforms/webhooks/[organisationId]/[webhookKey]/route";
import type { SessionUser } from "@/lib/auth/sessions";
import type { OrgTx } from "@/lib/db/org-transaction";
import { recordPayment } from "@/lib/invoices/payments";
import { getInvoice } from "@/lib/invoices/service";
import { updatePeriodControls } from "@/lib/ledger/period-controls";
import { updateOrganisationSettings } from "@/lib/organisation-settings/update";
import { getOrganisation } from "@/lib/organisations/registry";
import { calculateGstReturn } from "@/lib/reports/gst-return";
import { connectStore, syncConnection, updateConnectionSettings } from "@/lib/sales-platforms/service";
import { setSalesPlatformFetchForTests } from "@/lib/sales-platforms/shopify";
import { createTaxCode } from "@/lib/tax/codes";
import { CLIENT_ID, CLIENT_SECRET, fakeShopifyStore, order1001, orderWebhookBody, refund6001, signedWebhook, storeState, type OrderFixture } from "../helpers/fake-shopify-orders";
import { createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, key, params, startTestServer, type TestServer } from "../helpers/test-server";

// SPC61-SPC63. Made-up payments on either side of midnight in New Zealand.
const first = { id: 9001, kind: "SALE", amount: "115.00", processedAt: "2026-11-30T10:59:00Z" };
const second = { ...first, id: 9002, processedAt: "2026-12-01T11:00:00Z" };
const order = order1001({
  processedAt: "2026-11-30T10:58:00Z",
  updatedAt: "2026-12-01T11:01:00Z",
  total: "230.00",
  lines: [{ ...order1001().lines[0], originalTotal: "230.00", tax: [{ rate: 0.15, title: "GST", amount: "30.00" }] }],
  transactions: [second, first],
});
const partial = { ...order, updatedAt: first.processedAt, financialStatus: "PARTIALLY_PAID", transactions: [first] };
const november = { day: "2026-11-30", amount: "115.00" };
const december = { day: "2026-12-02", amount: "115.00" };

describeWithDatabase("Shopify receipts on different days", () => {
  let server: TestServer;
  let owner: SessionUser;
  let organisations = 0;
  const savedKey = process.env.TOHYEE_SECRET_KEY;
  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("receipts@example.nz", { serverAdmin: true, displayName: "Receipts" });
    process.env.TOHYEE_SECRET_KEY = "a-test-secret-key-that-is-long-enough-123";
  });
  afterEach(() => setSalesPlatformFetchForTests(null));
  afterAll(async () => {
    if (savedKey === undefined) delete process.env.TOHYEE_SECRET_KEY;
    else process.env.TOHYEE_SECRET_KEY = savedKey;
    await server?.teardown();
  });

  async function setup() {
    const org = `receipts-${++organisations}-co`;
    await createTestOrganisation(owner, org);
    const actor = { userId: owner.id, email: owner.email };
    const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(org, actor, work);
    await as(async (tx) => {
      await createTaxCode(tx, { idempotencyKey: key("tax"), code: "EXPORT", label: "Exports", category: "zero_rated", rate: "0", effectiveFrom: "2010-10-01" });
      await updateOrganisationSettings(tx, { gstNumber: "123-456-789", gstRegistered: true, exportTaxCode: "EXPORT", gstBasis: "payments" });
    });
    const state = storeState();
    setSalesPlatformFetchForTests(fakeShopifyStore(state));
    const record = (await getOrganisation(org))!;
    const connection = await connectStore(
      record, actor,
      { platform: "shopify", storeDomain: "glenmore", authMethod: "client_credentials", clientId: CLIENT_ID, clientSecret: CLIENT_SECRET },
      { webhookOrigin: null, now: new Date("2026-10-01T00:00:00Z") },
    );
    await as((tx) => updateConnectionSettings(tx, connection.id, {
      postToAccounts: true,
      startDate: "2026-10-01",
      newClearingAccount: { code: "1010", name: "Shopify clearing" },
      payoutAccountCode: "1000",
      feesAccountCode: "6020",
      salesAccountCode: "4000",
      shippingAccountCode: "4000",
      taxCodes: [{ rate: "15", taxCode: "GST" }],
      untaxedTaxCode: "ZERO",
    }));
    const webhookKey = (await as((tx) => tx.query<{ webhook_key: string }>("select webhook_key from sales_platform_connections where id = $1", [connection.id]))).rows[0].webhook_key;
    const path = { organisationId: org, webhookKey };
    const sync = (at = "2026-12-03T01:00:00Z") => syncConnection(record, connection.id, undefined, new Date(at));
    await sync("2026-10-01T01:00:00Z");
    let delivery = 0;
    const show = (o: OrderFixture) => state.orders.splice(0, state.orders.length, o);
    const hook = async (o: OrderFixture) => {
      show(o);
      const request = signedWebhook(path, "orders/updated", orderWebhookBody(o), { id: `delivery-${++delivery}` });
      expect((await webhook.POST(request, params(path))).status).toBe(200);
    };
    const receipts = async () => (await as((tx) => tx.query(
      "select payment_date::text as day, amount::numeric(18,2)::text as amount from customer_payments order by payment_date, id",
    ))).rows;
    const invoice = () => as(async (tx) => {
      const invoices = await tx.query("select id from sales_invoices");
      expect(invoices.rows).toHaveLength(1);
      return getInvoice(tx, invoices.rows[0].id);
    });
    const boxes = (periodStart: string, periodEnd: string) => as(async (tx) => {
      const { boxes } = await calculateGstReturn(tx, { periodStart, periodEnd });
      return [boxes.box5, boxes.box8];
    });
    const failures = async () => (await as((tx) => tx.query(
      "select message from sales_platform_sync_log where record_kind = 'order' and action = 'failed' order by id",
    ))).rows;
    return { as, hook, show, sync, invoice, receipts, failures, early: () => boxes("2026-10-01", "2026-11-30"), late: () => boxes("2026-12-01", "2027-01-31") };
  }

  it("SPC61: the first receipt counts while money is owing, and repeat deliveries and catch-up add nothing", async () => {
    const w = await setup();
    await w.hook(partial);
    await w.hook(partial);
    expect(await w.receipts()).toEqual([november]);
    const invoice = await w.invoice();
    expect(invoice).toMatchObject({ invoiceDate: november.day, total: "230.00", amountDue: "115.00" });
    expect(await w.early()).toEqual(["115.00", "15.00"]);
    await w.hook(order);
    await w.hook(order);
    await w.sync();
    expect(await w.invoice()).toMatchObject({ id: invoice.id, amountDue: "0.00" });
    expect(await w.receipts()).toEqual([november, december]);
    expect(await w.early()).toEqual(["115.00", "15.00"]);
    expect(await w.late()).toEqual(["115.00", "15.00"]);
    expect(await w.failures()).toEqual([]);
  });

  for (const kind of ["SALE", "CAPTURE"]) {
    it(`SPC62: two ${kind}s first seen together, newest first`, async () => {
      const w = await setup();
      w.show({ ...order, transactions: [
        { ...first, id: 9000, kind: "AUTHORIZATION", amount: "230.00" },
        { ...second, kind }, { ...first, kind },
        { ...second, id: 9003, status: "PENDING" }, { ...second, id: 9004, test: true },
      ] });
      await w.sync();
      expect(await w.receipts()).toEqual([november, december]);
      expect(await w.invoice()).toMatchObject({ invoiceDate: november.day, amountDue: "0.00" });
      expect(await w.early()).toEqual(["115.00", "15.00"]);
      expect(await w.late()).toEqual(["115.00", "15.00"]);
    });
  }

  it("SPC62: freight charged before first import keeps its own date", async () => {
    const w = await setup();
    w.show({ ...order, total: "253.00",
      shipping: [{ id: 4102, title: "Delivery", amount: "23.00", tax: [{ title: "GST", rate: 0.15, amount: "3.00" }] }],
      transactions: [{ ...first, amount: "230.00" }, { ...second, amount: "23.00" }],
    });
    await w.sync();
    expect(await w.receipts()).toEqual([{ ...november, amount: "230.00" }, { ...december, amount: "23.00" }]);
    expect(await w.early()).toEqual(["230.00", "30.00"]);
    expect(await w.late()).toEqual(["23.00", "3.00"]);
  });

  it("SPC63: a manual settlement never turns into an overpayment", async () => {
    const w = await setup();
    await w.hook(partial);
    const invoice = await w.invoice();
    await w.as((tx) => recordPayment(tx, invoice.id, {
      idempotencyKey: key("manual"), bankAccountCode: "1000", paymentDate: december.day, amount: "115.00",
    }));
    await w.hook(order);
    expect(await w.receipts()).toEqual([november, december]);
    expect(await w.failures()).toHaveLength(1);
  });

  it("SPC63: a missing, replaced or repeated transaction cannot settle a part-paid invoice", async () => {
    const w = await setup();
    await w.hook(partial);
    await w.hook({ ...order, transactions: [{ ...second, amount: "230.00" }] });
    await w.hook({ ...order, transactions: [first, first] });
    await w.hook({ ...order, transactions: [first, { ...second, processedAt: "" }] });
    expect(await w.receipts()).toEqual([november]);
    expect((await w.failures()).length).toBeGreaterThan(0);
    await w.hook(order);
    expect(await w.receipts()).toEqual([november, december]);
  });

  it("SPC63: a locked first date leaves both payments unposted until retry", async () => {
    const w = await setup();
    await w.as((tx) => updatePeriodControls(tx, { lockDate: "2026-11-30" }));
    await w.hook(order);
    expect(await w.receipts()).toEqual([]);
    expect(await w.failures()).toHaveLength(1);
    await w.as((tx) => updatePeriodControls(tx, { lockDate: null, reason: "Shopify receipts" }));
    await w.sync();
    expect(await w.receipts()).toEqual([november, december]);
  });

  it("SPC62: a refund after the balance was paid is counted once against the same order", async () => {
    const w = await setup();
    await w.hook(partial);
    const processedAt = "2026-12-04T00:00:00Z";
    const refund = refund6001({
      processedAt,
      lines: [{ lineId: 4001, quantity: 1, subtotal: "115.00", tax: "15.00" }],
      transactions: [{ id: 9101, kind: "REFUND", amount: "115.00", processedAt }],
    });
    const refunded = { ...order, updatedAt: processedAt, financialStatus: "PARTIALLY_REFUNDED", refunds: [refund] };
    await w.hook(refunded);
    await w.hook(refunded);
    expect(await w.receipts()).toEqual([november, december]);
    expect(await w.early()).toEqual(["115.00", "15.00"]);
    expect(await w.late()).toEqual(["0.00", "0.00"]);
    expect(await w.failures()).toEqual([]);
  });

  it("SPC63: a transaction on another order rolls back the entire second invoice", async () => {
    const w = await setup();
    await w.hook({ ...order, transactions: [{ ...second, amount: "230.00" }] });
    await w.hook({ ...order, id: 5002, name: "#1002" });
    expect(await w.receipts()).toEqual([{ ...december, amount: "230.00" }]);
    expect(await w.invoice()).toMatchObject({ amountDue: "0.00" });
    expect(await w.early()).toEqual(["0.00", "0.00"]);
    expect(await w.failures()).toHaveLength(1);
  });

  it("SPC63: a payment before the order date is held for review", async () => {
    const w = await setup();
    await w.hook({ ...order, transactions: [{ ...first, processedAt: "2026-11-28T01:00:00Z" }, second] });
    expect(await w.receipts()).toEqual([]);
    expect((await w.failures())[0].message).toContain("before its order date");
  });

  it("SPC63: a checkout across midnight is recorded on the order's day, and its later payment on its own", async () => {
    const w = await setup();
    const late = { ...first, processedAt: "2026-11-30T10:59:00Z" };
    const made = { ...order, processedAt: "2026-11-30T11:01:00Z" };
    await w.hook({ ...made, updatedAt: made.processedAt, financialStatus: "PARTIALLY_PAID", transactions: [late] });
    expect(await w.receipts()).toEqual([{ day: "2026-12-01", amount: "115.00" }]);
    await w.hook({ ...made, transactions: [late, second] });
    await w.sync();
    expect(await w.receipts()).toEqual([{ day: "2026-12-01", amount: "115.00" }, december]);
    expect(await w.invoice()).toMatchObject({ invoiceDate: "2026-12-01", amountDue: "0.00" });
    expect(await w.failures()).toEqual([]);
  });

  it("SPC63: paid more than an hour before the order, on the day before, is still held for review", async () => {
    const w = await setup();
    await w.hook({ ...order, processedAt: "2026-11-30T12:30:00Z", transactions: [{ ...first, amount: "230.00" }] });
    expect(await w.receipts()).toEqual([]);
    expect((await w.failures())[0].message).toContain("before its order date");
  });

  it("SPC62: two payments on one day are both kept, and the order is counted once", async () => {
    const w = await setup();
    await w.hook({ ...order, transactions: [first, { ...first, id: 9002, processedAt: "2026-11-30T10:59:30Z" }] });
    await w.sync();
    expect(await w.receipts()).toEqual([november, november]);
    expect(await w.invoice()).toMatchObject({ total: "230.00", amountDue: "0.00" });
    expect(await w.early()).toEqual(["230.00", "30.00"]);
    expect(await w.failures()).toEqual([]);
  });

  it("SPC63: warns on a combined receipt already in the ledger without changing its date", async () => {
    const w = await setup();
    await w.hook({ ...order, transactions: [{ ...second, amount: "230.00" }] });
    await w.hook(order);
    expect(await w.receipts()).toEqual([{ ...december, amount: "230.00" }]);
    expect((await w.failures())[0].message).toContain("one receipt");
    expect(await w.early()).toEqual(["0.00", "0.00"]);
  });
});
