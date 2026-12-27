import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import type { SessionUser } from "@/lib/auth/sessions";
import type { OrgTx } from "@/lib/db/org-transaction";
import { approveInvoice, createInvoice } from "@/lib/invoices/service";
import { updateOrganisationSettings } from "@/lib/organisation-settings/update";
import { getOrganisation } from "@/lib/organisations/registry";
import { applyWhenSentToInvoiced } from "@/lib/sales-platforms/apply-when-sent";
import { problemReason } from "@/lib/sales-platforms/diagnostics";
import { connectStore, syncConnection, updateConnectionSettings } from "@/lib/sales-platforms/service";
import { setSalesPlatformFetchForTests } from "@/lib/sales-platforms/shopify";
import { createTaxCode } from "@/lib/tax/codes";
import { CLIENT_ID, CLIENT_SECRET, fakeShopifyStore, order1001, storeState } from "../helpers/fake-shopify-orders";
import { createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, key, startTestServer, type TestServer } from "../helpers/test-server";

/**
 * SPC56-SPC58 in docs/ACCOUNTING-EXAMPLES.md: a Shopify order changed after
 * it was invoiced (an item added, a second payment taken). Made-up people
 * and amounts.
 */
const SECRET_KEY = "a-test-secret-key-that-is-long-enough-123";

const ADDED = "#1001 was changed in Shopify after it was invoiced: its total there is now 57.50, and INV-0001 is 46.00. The 11.50 added isn't in the books (changes to an invoiced order aren't supported yet). Enter it by hand as an invoice for the same customer with the reference \"#1001 added items\" (11.50 was paid by shopify_payments on 2026-10-10); Tohyee then counts it as part of this order.";

describeWithDatabase("SPC56-SPC58: an order changed after it was invoiced", () => {
  let server: TestServer;
  let owner: SessionUser;
  const savedKey = process.env.TOHYEE_SECRET_KEY;
  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("edits@example.nz", { serverAdmin: true, displayName: "Edits" });
    process.env.TOHYEE_SECRET_KEY = SECRET_KEY;
  });
  afterEach(() => setSalesPlatformFetchForTests(null));
  afterAll(async () => {
    process.env.TOHYEE_SECRET_KEY = savedKey;
    await server?.teardown();
  });

  it("SPC56-SPC58: the added charge is said in the log, nothing is posted, and a hand-entered invoice with the order's reference settles it", async () => {
    const org = "order-edits-co";
    await createTestOrganisation(owner, org);
    const actor = { userId: owner.id, email: owner.email };
    const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(org, actor, work);
    await as(async (tx) => {
      await createTaxCode(tx, { idempotencyKey: key("tax"), code: "EXPORT", label: "Exports", category: "zero_rated", rate: "0", effectiveFrom: "2010-10-01" });
      await updateOrganisationSettings(tx, { gstNumber: "123-456-789", gstRegistered: true, exportTaxCode: "EXPORT" });
    });
    const state = storeState({ orders: [order1001()] });
    setSalesPlatformFetchForTests(fakeShopifyStore(state));
    const record = (await getOrganisation(org))!;
    const connection = await connectStore(
      record,
      actor,
      { platform: "shopify", storeDomain: "glenmore", authMethod: "client_credentials", clientId: CLIENT_ID, clientSecret: CLIENT_SECRET },
      { webhookOrigin: null, now: new Date("2026-10-01T00:00:00Z") },
    );
    await as((tx) =>
      updateConnectionSettings(tx, connection.id, {
        postToAccounts: true,
        startDate: "2026-10-01",
        newClearingAccount: { code: "1010", name: "Money held by Shopify" },
        payoutAccountCode: "1000",
        feesAccountCode: "6020",
        salesAccountCode: "4000",
        shippingAccountCode: "4000",
        taxCodes: [{ rate: "15", taxCode: "GST" }],
        untaxedTaxCode: "ZERO",
      }),
    );
    const sync = (at: string) => syncConnection(record, connection.id, undefined, new Date(at));
    const count = async (table: string) => Number((await as((tx) => tx.query<{ n: string }>(`select count(*)::text as n from ${table}`))).rows[0].n);
    const lines = async () =>
      (await as((tx) => tx.query<{ action: string; message: string }>("select action, message from sales_platform_sync_log where record_kind = 'order' and external_id = '5001' order by id"))).rows;

    // #1001 is invoiced at 46.00 and paid into 1010 on 2 Oct.
    await sync("2026-10-03T01:00:00Z");
    const invoice = (await as((tx) => tx.query<{ id: string; invoice_number: string; total: string; contact_id: string }>("select id::text, invoice_number, total::text, contact_id::text from sales_invoices"))).rows;
    expect(invoice).toMatchObject([{ invoice_number: "INV-0001", total: "46.00" }]);
    const journals = await count("ledger_journals");
    const before = (await lines()).length;

    // SPC56: on 10 Oct a gift wrap (11.50, GST 1.50) is added in the shop and a second payment taken.
    const edited = order1001({
      updatedAt: "2026-10-10T02:00:00Z",
      total: "57.50",
      lines: [...order1001().lines, { id: 4002, name: "Gift wrap", sku: null, quantity: 1, variantId: null, originalTotal: "11.50", tax: [{ title: "GST", rate: 0.15, amount: "1.50" }] }],
      transactions: [...order1001().transactions, { id: 9002, kind: "SALE", amount: "11.50", processedAt: "2026-10-10T01:55:00Z" }],
    });
    state.orders.splice(0, 1, edited);
    await sync("2026-10-10T03:00:00Z");
    expect((await lines()).slice(before)).toEqual([{ action: "failed", message: ADDED }]);
    expect(problemReason("failed", ADDED)).toBe("order_edited");
    // Nothing is guessed into the books.
    expect(await count("sales_invoices")).toBe(1);
    expect(await count("customer_payments")).toBe(1);
    expect(await count("ledger_journals")).toBe(journals);
    // The same change read again says nothing more.
    state.orders.splice(0, 1, { ...edited, updatedAt: "2026-10-10T04:00:00Z" });
    await sync("2026-10-10T05:00:00Z");
    expect((await lines()).length).toBe(before + 1);

    // SPC58: Sales when sent is turned on and applied to this order. While the added 11.50 is missing from the
    // books nothing is held: what's held comes from the shop's lines (57.50), which is more than was invoiced.
    await as((tx) => updateConnectionSettings(tx, connection.id, { newSalesWhenSentAccount: { code: "2350", name: "Income in advance" } }));
    state.orders.splice(0, 1, { ...edited, updatedAt: "2026-10-10T06:00:00Z", fulfilmentStatus: "UNFULFILLED" });
    await sync("2026-10-10T07:00:00Z");
    expect(await as((tx) => applyWhenSentToInvoiced(tx, { connectionId: connection.id, orderIds: ["5001"] }))).toEqual({ marked: 1 });
    await sync("2026-10-10T08:00:00Z");
    expect(await count("ledger_journals")).toBe(journals);
    expect((await as((tx) => tx.query<{ apply_when_sent: boolean; sales_when_sent: boolean }>("select apply_when_sent, sales_when_sent from sales_platform_documents where external_id = '5001'"))).rows[0]).toEqual({ apply_when_sent: true, sales_when_sent: false });
    expect((await lines()).length).toBe(before + 1);

    // SPC57: a person enters the added 11.50 by hand, with the order's reference. Tohyee counts it as part of the order.
    await as(async (tx) => {
      const made = await createInvoice(tx, {
        idempotencyKey: key("by-hand"),
        contactId: invoice[0].contact_id,
        invoiceDate: "2026-10-10",
        dueDate: "2026-10-10",
        reference: "#1001 added items",
        amountsMode: "inclusive",
        lines: [{ description: "Gift wrap", quantity: "1", unitPrice: "11.50", accountCode: "4000", taxCode: "GST" }],
      });
      await approveInvoice(tx, made.invoice.id, { idempotencyKey: key("by-hand-approve") });
    });
    const journalsAfter = await count("ledger_journals");
    state.orders.splice(0, 1, { ...edited, updatedAt: "2026-10-11T01:00:00Z", fulfilmentStatus: "UNFULFILLED" });
    await sync("2026-10-11T02:00:00Z");
    expect((await lines()).slice(before + 1)).toEqual([
      { action: "kept", message: "#1001's change in Shopify is in the books now: INV-0001 (46.00) and 11.50 on other invoices with its reference come to its 57.50." },
      // SPC58: now that it's all invoiced, the whole 50.00 before GST still to be sent is held, in one journal.
      { action: "posted", message: "#1001 (INV-0001) is now under Sales when sent: 50.00 still to be sent moved from sales to 2350. The invoice and its payment are unchanged." },
    ]);
    expect(await count("sales_invoices")).toBe(2);
    expect(await count("ledger_journals")).toBe(journalsAfter + 1);
    // And it stays quiet after that.
    state.orders.splice(0, 1, { ...edited, updatedAt: "2026-10-12T01:00:00Z", fulfilmentStatus: "UNFULFILLED" });
    await sync("2026-10-12T02:00:00Z");
    expect((await lines()).length).toBe(before + 3);
  }, 120_000);
});
