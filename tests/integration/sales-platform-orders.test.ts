import fs from "node:fs";
import { migration as retryPaidInAnotherCurrency } from "@/lib/db/migrations/tenant/0343-retry-orders-paid-in-another-currency";
import os from "node:os";
import nodePath from "node:path";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import { refreshBooks } from "@/lib/analytics/books";
import { runTile } from "@/lib/analytics/dashboards";
import { closeAnalytics, listTables } from "@/lib/analytics/engine";
import { builtInMeasures, measureFromSaved } from "@/lib/analytics/measure-library";
import * as connectionRoute from "@/app/api/sales-platforms/connections/[connectionId]/route";
import * as stockStuckRoute from "@/app/api/sales-platforms/connections/[connectionId]/stock-stuck/route";
import * as logRoute from "@/app/api/sales-platforms/connections/[connectionId]/log/route";
import * as webhookRoute from "@/app/api/sales-platforms/webhooks/[organisationId]/[webhookKey]/route";
import type { SessionUser } from "@/lib/auth/sessions";
import { createAccount } from "@/lib/accounts/service";
import { createBankAccount, listStatementLines } from "@/lib/bank/accounts";
import { importStatementFile } from "@/lib/bank/imports";
import { suggestionsForLine } from "@/lib/bank/reconcile";
import { createBankTransaction } from "@/lib/bank/transactions";
import { approveBill, createBill } from "@/lib/bills/service";
import { createContact, getContact } from "@/lib/contacts/service";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { getInvoice } from "@/lib/invoices/service";
import { updatePeriodControls } from "@/lib/ledger/period-controls";
import { dec, toFixedString } from "@/lib/money/decimal";
import { getOrganisation } from "@/lib/organisations/registry";
import { updateOrganisationSettings } from "@/lib/organisation-settings/update";
import { getSalesOrder } from "@/lib/sales-orders/service";
import { connectStore, listConnections, listSyncLog, syncConnection, updateConnectionSettings } from "@/lib/sales-platforms/service";
import { stockStuck } from "@/lib/sales-platforms/stock-stuck";
import { SHOP_NOT_PERMITTED, setSalesPlatformFetchForTests } from "@/lib/sales-platforms/shopify";
import { createTaxCode } from "@/lib/tax/codes";
import {
  CLIENT_ID,
  CLIENT_SECRET,
  type OrderFixture,
  type StoreState,
  fakeShopifyStore,
  PRODUCTS,
  order1001,
  order1002,
  order1003,
  order1004,
  order1005,
  orderWebhookBody,
  payout70001,
  payout70002,
  payout70003,
  payout70004,
  payout70005,
  payout70006,
  refund6001,
  refundWebhookBody,
  signedWebhook,
  storeState,
} from "../helpers/fake-shopify-orders";
import {
  apiRequest,
  createTestOrganisation,
  createTestUser,
  describeWithDatabase,
  inOrganisation,
  key,
  params,
  sessionCookieFor,
  startTestServer,
  type TestServer,
} from "../helpers/test-server";

const SECRET_KEY = "a-test-secret-key-that-is-long-enough-123";
/** Connected a minute before the examples' first order, so the first token lasts until 2026-10-02T00:03Z (SPC19). */
const CONNECTED_AT = new Date("2026-10-01T00:03:01Z");

/** Examples SPC11-SPC23 in docs/ACCOUNTING-EXAMPLES.md ("Sales platform connections, stage 2"). Not tried against a real store. */
describeWithDatabase("Shopify orders into the accounts (stage 2)", () => {
  let server: TestServer;
  let owner: SessionUser;
  let viewer: SessionUser;
  let bookkeeper: SessionUser;
  let organisations = 0;
  const savedKey = process.env.TOHYEE_SECRET_KEY;

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("jade@glenmore-orders.nz", { serverAdmin: true, displayName: "Jade" });
    viewer = await createTestUser("viewer@glenmore-orders.nz");
    bookkeeper = await createTestUser("books@glenmore-orders.nz");
    process.env.TOHYEE_SECRET_KEY = SECRET_KEY;
  });

  afterEach(() => {
    setSalesPlatformFetchForTests(null);
  });

  afterAll(async () => {
    process.env.TOHYEE_SECRET_KEY = savedKey;
    await server?.teardown();
  });

  type Options = { gst?: boolean; foreignTrade?: boolean; post?: boolean; store?: Partial<StoreState> };

  /** Glenmore Ltd as in the examples' setup: GST registered, prices include tax, posting on from 1 Oct 2026. */
  async function setup(options: Options = {}) {
    organisations += 1;
    const org = `orders-${organisations}-co`;
    await createTestOrganisation(owner, org);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'viewer'), ($1, $3, 'bookkeeper')", [
      org,
      viewer.id,
      bookkeeper.id,
    ]);
    const actor = { userId: owner.id, email: owner.email };
    const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(org, actor, work);
    await as(async (tx) => {
      await createTaxCode(tx, { idempotencyKey: key("tax"), code: "EXPORT", label: "Exports", category: "zero_rated", rate: "0", effectiveFrom: "2010-10-01" });
      await updateOrganisationSettings(tx, {
        gstNumber: options.gst === false ? null : "123-456-789",
        gstRegistered: options.gst !== false,
        foreignTrade: options.foreignTrade === true,
        exportTaxCode: "EXPORT",
      });
    });
    const state = storeState(options.store);
    setSalesPlatformFetchForTests(fakeShopifyStore(state));
    const record = (await getOrganisation(org))!;
    const connection = await connectStore(
      record,
      actor,
      { platform: "shopify", storeDomain: "glenmore", authMethod: "client_credentials", clientId: CLIENT_ID, clientSecret: CLIENT_SECRET },
      { webhookOrigin: null, now: CONNECTED_AT },
    );
    if (options.post !== false) {
      await as((tx) =>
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
        }),
      );
    }
    const webhookKey = (await as((tx) => tx.query<{ k: string }>("select webhook_key as k from sales_platform_connections where id = $1", [connection.id])))
      .rows[0].k;
    const path = { organisationId: org, webhookKey };
    let deliveries = 0;
    return {
      org,
      as,
      actor,
      record,
      state,
      connectionId: connection.id,
      path,
      sync: (at: string) => syncConnection(record, connection.id, undefined, new Date(at)),
      /** A signed order webhook (SPC18). */
      orderHook: async (topic: string, order: OrderFixture, id = `D-${(deliveries += 1)}`) => {
        const response = await webhookRoute.POST(signedWebhook(path, topic, orderWebhookBody(order), { id }), params(path));
        return { status: response.status, message: (await response.json()).message as string };
      },
      refundHook: async (order: OrderFixture, id = `D-${(deliveries += 1)}`) => {
        const refund = order.refunds![order.refunds!.length - 1];
        const response = await webhookRoute.POST(signedWebhook(path, "refunds/create", refundWebhookBody(order.id, refund), { id }), params(path));
        return { status: response.status, message: (await response.json()).message as string };
      },
    };
  }

  type World = Awaited<ReturnType<typeof setup>>;

  const count = async (w: World, table: string) => Number((await w.as((tx) => tx.query<{ n: string }>(`select count(*)::text as n from ${table}`))).rows[0].n);
  /** A journal as each account's net (debit positive), e.g. { 1100: "46.00", 4000: "-40.00", 2100: "-6.00" }. */
  const journal = async (w: World, journalId: string | null) =>
    Object.fromEntries(
      (
        await w.as((tx) =>
          tx.query<{ code: string; net: string }>(
            `select a.code, to_char(sum(l.debit_amount - l.credit_amount), 'FM999999990.00') as net
               from ledger_journal_lines l join accounts a on a.id = l.account_id
              where l.journal_id = $1 group by a.code order by a.code`,
            [journalId],
          ),
        )
      ).rows.map((row) => [row.code, row.net]),
    );
  const balance = async (w: World, code: string) =>
    (
      await w.as((tx) =>
        tx.query<{ net: string }>(
          `select to_char(coalesce(sum(l.debit_amount - l.credit_amount), 0), 'FM999999990.00') as net
             from ledger_journal_lines l join accounts a on a.id = l.account_id where a.code = $1`,
          [code],
        ),
      )
    ).rows[0].net;
  type Doc = {
    state: string;
    retry: boolean;
    contact_id: string | null;
    sales_order_id: string | null;
    invoice_id: string | null;
    customer_payment_id: string | null;
    credit_note_id: string | null;
    credit_note_refund_id: string | null;
    transfer_id: string | null;
    bank_transaction_id: string | null;
  };
  const doc = async (w: World, kind: string, externalId: string) =>
    (
      await w.as((tx) =>
        tx.query<Doc>(
          `select state, retry, contact_id::text, sales_order_id::text, invoice_id::text, customer_payment_id::text, credit_note_id::text,
                  credit_note_refund_id::text, transfer_id::text, bank_transaction_id::text
             from sales_platform_documents where record_kind = $1 and external_id = $2`,
          [kind, externalId],
        ),
      )
    ).rows[0] ?? null;
  const journalIdOf = async (w: World, table: string, column: string, id: string | null) =>
    (await w.as((tx) => tx.query<{ j: string }>(`select ${column}::text as j from ${table} where id = $1`, [id]))).rows[0]?.j ?? null;
  const log = async (w: World) => (await w.as((tx) => listSyncLog(tx, w.connectionId))).entries;
  /** A record's log lines, oldest first. */
  const logFor = async (w: World, externalId: string) => (await log(w)).filter((entry) => entry.externalId === externalId).reverse();
  const invoiceLines = async (w: World, invoiceId: string | null) =>
    (await w.as((tx) => getInvoice(tx, invoiceId))).lines.map((line) => [line.description, line.quantity, toFixedString(dec(line.unitPrice), 2), line.taxCode, line.taxAmount]);

  it("SPC11, SPC13, SPC14, SPC15, SPC18: orders, a refund and payouts through to a bank line that matches", async () => {
    const w = await setup();
    // The product sync links the variants to items first.
    await w.sync("2026-10-01T01:00:00Z");
    w.state.orders.push(order1001());

    // SPC18: an orders/paid webhook brings  in as SPC11.
    expect(await w.orderHook("orders/paid", order1001(), "W-1")).toEqual({ status: 200, message: "Done." });
    const first = (await doc(w, "order", "5001"))!;
    expect(first).toMatchObject({ state: "done", retry: false });
    const salesOrder = await w.as((tx) => getSalesOrder(tx, first.sales_order_id));
    expect(salesOrder).toMatchObject({ soNumber: "SO-0001", status: "billed", orderDate: "2026-10-02", reference: "#1001", amountsMode: "inclusive", total: "46.00" });
    const invoice = await w.as((tx) => getInvoice(tx, first.invoice_id));
    expect(invoice).toMatchObject({ invoiceNumber: "INV-0001", status: "approved", invoiceDate: "2026-10-02", total: "46.00", taxTotal: "6.00", amountDue: "0.00" });
    expect(await invoiceLines(w, first.invoice_id)).toEqual([["Large candle", "2", "23.00", "GST", "6.00"]]);
    expect(await journal(w, await journalIdOf(w, "sales_invoices", "approval_journal_id", first.invoice_id))).toEqual({ "1100": "46.00", "2100": "-6.00", "4000": "-40.00" });
    expect(await journal(w, await journalIdOf(w, "customer_payments", "journal_id", first.customer_payment_id))).toEqual({ "1010": "46.00", "1100": "-46.00" });
    expect((await logFor(w, "5001")).map((entry) => entry.action)).toEqual(["posted", "posted"]);
    expect((await logFor(w, "5001")).at(-1)).toMatchObject({ documentType: "invoice", documentId: first.invoice_id });

    // The same delivery again, an orders/updated for the unchanged order, and a catch-up sync post nothing more.
    const journals = await count(w, "ledger_journals");
    const calls = w.state.calls.length;
    expect(await w.orderHook("orders/paid", order1001(), "W-1")).toEqual({ status: 200, message: "Already handled." });
    expect(w.state.calls.length).toBe(calls);
    expect(await w.orderHook("orders/updated", order1001(), "W-2")).toEqual({ status: 200, message: "Done." });
    await w.sync("2026-10-02T02:00:00Z");
    expect(await count(w, "ledger_journals")).toBe(journals);
    expect(await count(w, "sales_orders")).toBe(1);
    expect(await count(w, "sales_invoices")).toBe(1);
    expect(await count(w, "customer_payments")).toBe(1);

    // SPC13: shipping and a discount, by the catch-up sync.
    w.state.orders.push(order1002());
    const synced = await w.sync("2026-10-03T01:00:00Z");
    expect(synced).toMatchObject({ posted: 2, failed: 0 });
    const second = (await doc(w, "order", "5002"))!;
    expect(await invoiceLines(w, second.invoice_id)).toEqual([
      ["Wax melts - Vanilla", "2", "7.33", "GST", "1.91"],
      ["Wax melts - Vanilla", "1", "7.34", "GST", "0.96"],
      ["Shipping: NZ Post standard", "1", "6.90", "GST", "0.90"],
    ]);
    expect(await journal(w, await journalIdOf(w, "sales_invoices", "approval_journal_id", second.invoice_id))).toEqual({
      "1100": "28.90",
      "2100": "-3.77",
      "4000": "-25.13",
    });

    // SPC14: a partial refund, by the refunds/create webhook; once only.
    const refunded = order1001({ financialStatus: "PARTIALLY_REFUNDED", updatedAt: "2026-10-05T22:00:30Z", refunds: [refund6001()] });
    w.state.orders[0] = refunded;
    expect(await w.refundHook(refunded, "R-1")).toEqual({ status: 200, message: "Done." });
    expect(await w.refundHook(refunded, "R-1")).toEqual({ status: 200, message: "Already handled." });
    expect(await w.refundHook(refunded, "R-2")).toEqual({ status: 200, message: "Done." });
    expect(await count(w, "sales_credit_notes")).toBe(1);
    const refund = (await doc(w, "refund", "6001"))!;
    const creditNote = (await w.as((tx) => tx.query<{ n: string; d: string; j: string }>("select credit_note_number as n, credit_note_date::text as d, approval_journal_id::text as j from sales_credit_notes where id = $1", [refund.credit_note_id]))).rows[0];
    expect(creditNote).toMatchObject({ n: "CN-0001", d: "2026-10-06" });
    expect(await journal(w, creditNote.j)).toEqual({ "1100": "-23.00", "2100": "3.00", "4000": "20.00" });
    expect(await journal(w, await journalIdOf(w, "sales_credit_note_refunds", "journal_id", refund.credit_note_refund_id))).toEqual({ "1010": "-23.00", "1100": "23.00" });

    // SPC15: payout 70001 (fees 2.52) leaves the clearing account at 0.00.
    w.state.payouts.push(payout70001());
    await w.sync("2026-10-07T04:00:00Z");
    const payout = (await doc(w, "payout", "70001"))!;
    expect(payout.state).toBe("done");
    const transferJournal = await journalIdOf(w, "bank_transfers", "journal_id", payout.transfer_id);
    expect(await journal(w, transferJournal)).toEqual({ "1000": "49.38", "1010": "-49.38" });
    expect(await journal(w, await journalIdOf(w, "bank_transactions", "journal_id", payout.bank_transaction_id))).toEqual({ "1010": "-2.52", "6020": "2.52" });
    expect(await balance(w, "1010")).toBe("0.00");
    const shopifyContact = (await w.as((tx) => tx.query<{ name: string }>("select c.name from bank_transactions t join contacts c on c.id = t.contact_id where t.id = $1", [payout.bank_transaction_id]))).rows[0];
    expect(shopifyContact.name).toBe("Shopify");

    // The bank statement line on 8 Oct is offered the transfer as its exact match.
    const bank = (await w.as((tx) => tx.query<{ id: string }>("select id from accounts where code = '1000'"))).rows[0].id;
    await w.as((tx) =>
      importStatementFile(tx, bank, { idempotencyKey: key("import"), fileName: "statement.csv", fileBase64: Buffer.from("Date,Amount,Payee\n08/10/2026,49.38,SHOPIFY PAYOUT\n").toString("base64") }),
    );
    const line = (await w.as((tx) => listStatementLines(tx, bank, { status: "unreconciled" }))).lines.find((entry) => entry.amount === "49.38")!;
    const { matches } = await w.as((tx) => suggestionsForLine(tx, line.id));
    expect(matches[0]).toMatchObject({ journalId: transferJournal, amount: "49.38", exact: true });

    // SPC16 (Foreign trade off) and the second payout: an adjustment is its own line.
    w.state.orders.push(order1003());
    w.state.payouts.push(payout70002());
    await w.sync("2026-10-14T04:00:00Z");
    const emma = (await doc(w, "order", "5003"))!;
    expect(await w.as((tx) => getContact(tx, emma.contact_id!))).toMatchObject({ name: "Emma Clarke", billingCountry: "AU" });
    expect(await invoiceLines(w, emma.invoice_id)).toEqual([["Large candle", "1", "23.00", "ZERO", "0.00"]]);
    const second70002 = (await doc(w, "payout", "70002"))!;
    expect(await journal(w, await journalIdOf(w, "bank_transfers", "journal_id", second70002.transfer_id))).toEqual({ "1000": "17.33", "1010": "-17.33" });
    const spend = await w.as((tx) => tx.query<{ amount: string }>("select to_char(sum(l.debit_amount), 'FM990.00') as amount from ledger_journal_lines l join accounts a on a.id = l.account_id join bank_transactions t on t.journal_id = l.journal_id where t.id = $1 and a.code = '6020' group by l.id order by l.id", [second70002.bank_transaction_id]));
    expect(spend.rows.map((row) => row.amount)).toEqual(["0.67", "5.00"]);
    expect(await balance(w, "1010")).toBe("0.00");
    // The payouts already posted aren't fetched or posted again.
    const before = await count(w, "ledger_journals");
    w.state.calls.length = 0;
    await w.sync("2026-10-15T04:00:00Z");
    expect(w.state.calls.filter((call) => call.startsWith("balance:"))).toEqual([]);
    expect(await count(w, "ledger_journals")).toBe(before);
  });

  it("SPC25-SPC30: chargebacks to the chargebacks account, reserves held and released, each payout once", async () => {
    const w = await setup();
    const clearing = (await w.as((tx) => tx.query<{ id: string }>("select id from accounts where code = '1010'"))).rows[0].id;
    const customer = await w.as((tx) => createContact(tx, { idempotencyKey: key("c"), name: "Shopify sales", isCustomer: true }));
    // The orders' payments in the clearing account (SPC11 posts these from each order; here they stand in for #1005-).
    const paid = (date: string, amount: string) =>
      w.as((tx) =>
        createBankTransaction(tx, {
          idempotencyKey: key("paid"),
          kind: "receive",
          accountId: clearing,
          contactId: customer.contact.id,
          date,
          reference: "Orders paid",
          amountsMode: "no_tax",
          lines: [{ description: "Orders", accountCode: "4000", taxCode: null, amount }],
        }),
      );
    const docOf = async (id: string) =>
      (
        await w.as((tx) =>
          tx.query<{ transfer_id: string | null; bank_transaction_id: string | null; receipt_bank_transaction_id: string | null; reserve_held_transfer_id: string | null; reserve_released_transfer_id: string | null }>(
            `select transfer_id::text, bank_transaction_id::text, receipt_bank_transaction_id::text, reserve_held_transfer_id::text, reserve_released_transfer_id::text
               from sales_platform_documents where record_kind = 'payout' and external_id = $1`,
            [id],
          ),
        )
      ).rows[0];
    const lines = async (transactionId: string | null) =>
      (
        await w.as((tx) =>
          tx.query<{ code: string; debit: string; credit: string; description: string | null }>(
            `select a.code, to_char(l.debit_amount, 'FM990.00') as debit, to_char(l.credit_amount, 'FM990.00') as credit, l.description
               from ledger_journal_lines l join accounts a on a.id = l.account_id join bank_transactions t on t.journal_id = l.journal_id
              where t.id = $1 order by l.id`,
            [transactionId],
          ),
        )
      ).rows.map((row) => [row.code, row.debit, row.credit]);

    // SPC30: payout 70003 has a chargeback but there's no chargebacks account yet: nothing posted, logged, tried again.
    await paid("2026-10-20", "69.00");
    w.state.payouts.push(payout70003());
    await w.sync("2026-10-21T04:00:00Z");
    expect(await docOf("70003")).toBeUndefined();
    expect((await logFor(w, "70003")).at(-1)).toMatchObject({ action: "failed", message: "Payout 70003 has a chargeback. Choose a chargebacks account in the Shopify settings." });
    await w.as(async (tx) => {
      await createAccount(tx, { code: "6025", name: "Shopify chargebacks", accountType: "expense" });
      await createBankAccount(tx, { code: "1015", name: "Shopify reserve", accountType: "bank" });
    });
    // The reserve account can't be the clearing or payout account, and must be a bank account.
    await expect(w.as((tx) => updateConnectionSettings(tx, w.connectionId, { reserveAccountCode: "1010" }))).rejects.toThrow("The reserve account must be different");
    await expect(w.as((tx) => updateConnectionSettings(tx, w.connectionId, { reserveAccountCode: "6025" }))).rejects.toThrow("it isn't a bank account.");
    await expect(w.as((tx) => updateConnectionSettings(tx, w.connectionId, { chargebacksAccountCode: "1015" }))).rejects.toThrow("it isn't an expense account.");
    expect(await w.as((tx) => updateConnectionSettings(tx, w.connectionId, { chargebacksAccountCode: "6025", reserveAccountCode: "1015" }))).toMatchObject({
      chargebacksAccountCode: "6025",
      reserveAccountCode: "1015",
    });

    // SPC25: posted once the account is chosen.
    await w.sync("2026-10-21T05:00:00Z");
    const p70003 = (await docOf("70003"))!;
    expect(await journal(w, await journalIdOf(w, "bank_transfers", "journal_id", p70003.transfer_id))).toEqual({ "1000": "13.03", "1010": "-13.03" });
    expect(await lines(p70003.bank_transaction_id)).toEqual([
      ["6020", "2.07", "0.00"],
      ["6025", "28.90", "0.00"],
      ["6020", "25.00", "0.00"],
      ["1010", "0.00", "55.97"],
    ]);
    expect(p70003.receipt_bank_transaction_id).toBeNull();
    expect(await balance(w, "1010")).toBe("0.00");
    expect(await balance(w, "6025")).toBe("28.90");
    await w.sync("2026-10-22T04:00:00Z");
    expect(await count(w, "bank_transfers")).toBe(1);

    // SPC26: the dispute is won and the fee given back.
    await paid("2026-11-03", "23.00");
    w.state.payouts.push(payout70004());
    await w.sync("2026-11-04T04:00:00Z");
    const p70004 = (await docOf("70004"))!;
    expect(await lines(p70004.receipt_bank_transaction_id)).toEqual([
      ["6025", "0.00", "28.90"],
      ["6020", "0.00", "25.00"],
      ["1010", "53.90", "0.00"],
    ]);
    expect(await lines(p70004.bank_transaction_id)).toEqual([
      ["6020", "0.67", "0.00"],
      ["1010", "0.00", "0.67"],
    ]);
    expect(await journal(w, await journalIdOf(w, "bank_transfers", "journal_id", p70004.transfer_id))).toEqual({ "1000": "76.23", "1010": "-76.23" });
    expect(await balance(w, "1010")).toBe("0.00");
    expect(await balance(w, "6025")).toBe("0.00");

    // SPC28: 10.00 held in reserve.
    await paid("2026-11-10", "100.00");
    w.state.payouts.push(payout70005());
    await w.sync("2026-11-11T04:00:00Z");
    const p70005 = (await docOf("70005"))!;
    expect(await journal(w, await journalIdOf(w, "bank_transfers", "journal_id", p70005.reserve_held_transfer_id))).toEqual({ "1010": "-10.00", "1015": "10.00" });
    expect(await journal(w, await journalIdOf(w, "bank_transfers", "journal_id", p70005.transfer_id))).toEqual({ "1000": "87.10", "1010": "-87.10" });
    expect(await balance(w, "1010")).toBe("0.00");
    expect(await balance(w, "1015")).toBe("10.00");

    // SPC29: the reserve released.
    await paid("2027-03-10", "46.00");
    w.state.payouts.push(payout70006());
    await w.sync("2027-03-11T04:00:00Z");
    const p70006 = (await docOf("70006"))!;
    expect(await journal(w, await journalIdOf(w, "bank_transfers", "journal_id", p70006.reserve_released_transfer_id))).toEqual({ "1010": "10.00", "1015": "-10.00" });
    expect(await journal(w, await journalIdOf(w, "bank_transfers", "journal_id", p70006.transfer_id))).toEqual({ "1000": "54.62", "1010": "-54.62" });
    expect(await balance(w, "1010")).toBe("0.00");
    expect(await balance(w, "1015")).toBe("0.00");
    expect((await logFor(w, "70006")).at(-1)).toMatchObject({
      action: "posted",
      message: "Posted payout 70006 on 2027-03-11: 54.62 from 1010 to 1000; 1.38 to 6020 paid out of 1010; 10.00 released from 1015.",
    });
  });

  it("MD5: a Shopify order reaches Analytics once, as the invoice made from it", async () => {
    const w = await setup();
    await w.sync("2026-10-01T01:00:00Z");
    w.state.orders.push(order1001());
    expect(await w.orderHook("orders/paid", order1001(), "W-MD5")).toEqual({ status: 200, message: "Done." });
    const savedDir = process.env.TOHYEE_ANALYTICS_DIR;
    const folder = fs.mkdtempSync(nodePath.join(os.tmpdir(), "tohyee-md5-"));
    process.env.TOHYEE_ANALYTICS_DIR = folder;
    try {
      await w.as((tx) => updateOrganisationSettings(tx, { analyticsEnabled: true }));
      expect((await refreshBooks(w.record, w.actor, "manual")).status).toBe("ok");
      // The books copy has the invoice and its journal; the order itself (sales order, platform record) isn't copied.
      const tables = [...(await listTables(w.org)).keys()];
      expect(tables.filter((name) => /order|platform|shopify/.test(name))).toEqual([]);
      const invoices = await runTile(w.org, { table: "tohyee_invoices", groupBy: null, measures: [{ label: "Invoices", aggregate: "count" }, { label: "Total", aggregate: "sum", field: "total" }], filters: [{ field: "reference", op: "eq", value: "#1001" }] });
      expect(invoices.rows[0]).toEqual({ m0: "1", m1: "46.00" });
      // Sales (the books copy's built-in value) counts the order once: 40.00 excluding GST.
      const sales = builtInMeasures("tohyee_ledger_lines", (await listTables(w.org)).get("tohyee_ledger_lines")!).find((measure) => measure.name === "Sales")!;
      const month = await runTile(w.org, { table: "tohyee_ledger_lines", groupBy: null, dateField: "posting_date", measures: [measureFromSaved(sales)], filters: [] }, { from: "2026-10-01", to: "2026-10-31" });
      expect(month.rows[0].m0).toBe("40.00");
    } finally {
      await closeAnalytics(w.org);
      process.env.TOHYEE_ANALYTICS_DIR = savedDir;
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });

  it("SPC12: a non-GST-registered organisation's order has no tax, and the log says why", async () => {
    const w = await setup({ gst: false });
    await w.sync("2026-10-01T01:00:00Z");
    w.state.orders.push(order1001({ lines: [{ ...order1001().lines[0], tax: [] }] }));
    await w.sync("2026-10-02T02:00:00Z");
    const plain = (await doc(w, "order", "5001"))!;
    expect(await w.as((tx) => getInvoice(tx, plain.invoice_id))).toMatchObject({ amountsMode: "no_tax", total: "46.00", taxTotal: "0.00" });
    expect(await journal(w, await journalIdOf(w, "sales_invoices", "approval_journal_id", plain.invoice_id))).toEqual({ "1100": "46.00", "4000": "-46.00" });
    expect(await journal(w, await journalIdOf(w, "customer_payments", "journal_id", plain.customer_payment_id))).toEqual({ "1010": "46.00", "1100": "-46.00" });

    // Had Shopify charged 6.00, the amounts are the same and the log says so.
    w.state.orders.push({ ...order1001(), id: 5011, name: "#1011", updatedAt: "2026-10-02T03:00:00Z", transactions: [{ id: 9011, kind: "SALE", amount: "46.00", processedAt: "2026-10-02T01:30:00Z" }] });
    await w.sync("2026-10-02T04:00:00Z");
    const taxed = (await doc(w, "order", "5011"))!;
    expect(await w.as((tx) => getInvoice(tx, taxed.invoice_id))).toMatchObject({ total: "46.00", taxTotal: "0.00" });
    expect((await logFor(w, "5011")).find((entry) => entry.documentType === "sales_order")?.message).toContain(
      "Shopify charged 6.00 tax; it's part of the sale because the organisation isn't GST registered.",
    );
  });

  it("SPC54: an order paid in another currency is invoiced at the shop's amounts, and the log says what was paid", async () => {
    const w = await setup();
    await w.sync("2026-10-01T01:00:00Z");
    w.state.orders.push(order1001({ presentmentCurrency: "AUD", presentmentTotal: "39.10" }));
    await w.sync("2026-10-02T02:00:00Z");
    const paid = (await doc(w, "order", "5001"))!;
    expect(paid.state).toBe("done");
    expect(await w.as((tx) => getInvoice(tx, paid.invoice_id))).toMatchObject({ currencyCode: "NZD", total: "46.00", taxTotal: "6.00", amountDue: "0.00" });
    // The payment is the shop's 46.00 into the clearing account, which is what the payout's charge is.
    expect(await journal(w, await journalIdOf(w, "customer_payments", "journal_id", paid.customer_payment_id))).toEqual({ "1010": "46.00", "1100": "-46.00" });
    expect((await logFor(w, "5001")).find((entry) => entry.documentType === "sales_order")?.message).toContain(
      "#1001 was paid in AUD (39.10 AUD); it's brought in at Shopify's NZD amounts, which are what its payout pays.",
    );

    // An order refused for its currency before this was built: nothing changes on it in the shop, so a sync alone leaves it out.
    w.state.orders.push({ ...order1001({ presentmentCurrency: "AUD", presentmentTotal: "39.10" }), id: 5012, name: "#1012", updatedAt: "2026-09-30T00:00:00Z", transactions: [{ id: 9012, kind: "SALE", amount: "46.00", processedAt: "2026-10-02T01:30:00Z" }] });
    await w.as((tx) =>
      tx.query(
        `insert into sales_platform_sync_log (connection_id, source, action, record_kind, external_id, message, actor_email)
         select id, 'sync', 'failed', 'order', '5012', '#1012 was paid in AUD; Tohyee only brings in orders in NZD.', 'sync@example.com' from sales_platform_connections`,
      ),
    );
    await w.sync("2026-10-03T02:00:00Z");
    expect(await doc(w, "order", "5012")).toBeNull();
    // The update's one-off step marks it to be tried again, and the next sync brings it in.
    await w.as((tx) => tx.query(retryPaidInAnotherCurrency.sql));
    await w.sync("2026-10-03T03:00:00Z");
    const retried = (await doc(w, "order", "5012"))!;
    expect(retried.state).toBe("done");
    expect(await w.as((tx) => getInvoice(tx, retried.invoice_id))).toMatchObject({ total: "46.00", amountDue: "0.00" });
    // Run again, it changes nothing: the order is done.
    await w.as((tx) => tx.query(retryPaidInAnotherCurrency.sql));
    expect((await doc(w, "order", "5012"))!.state).toBe("done");
  });

  it("SPC52: GST in the price of sales the store charges no tax on", async () => {
    const w = await setup();
    // A zero-rated code is still allowed for untaxed sales, and now the standard GST code is too.
    await expect(w.as((tx) => updateConnectionSettings(tx, w.connectionId, { untaxedTaxCode: "EXPORT" }))).resolves.toMatchObject({ untaxedTaxCode: "EXPORT" });
    const changed = await w.as((tx) => updateConnectionSettings(tx, w.connectionId, { untaxedTaxCode: "GST" }));
    expect(changed).toMatchObject({ untaxedTaxCode: "GST" });
    await w.sync("2026-10-01T01:00:00Z");
    // A 59.00 kit: the store's prices exclude tax and it charged none.
    w.state.orders.push(
      order1001({ taxesIncluded: false, total: "59.00", lines: [{ id: 4001, name: "Impression kit", sku: "KIT", quantity: 1, variantId: 3001, originalTotal: "59.00", tax: [] }], transactions: [{ id: 9001, kind: "SALE", amount: "59.00", processedAt: "2026-10-02T01:30:00Z" }] }),
    );
    await w.sync("2026-10-02T02:00:00Z");
    const kit = (await doc(w, "order", "5001"))!;
    expect(await w.as((tx) => getInvoice(tx, kit.invoice_id))).toMatchObject({ amountsMode: "inclusive", total: "59.00", taxTotal: "7.70" });
    expect(await invoiceLines(w, kit.invoice_id)).toEqual([["Impression kit", "1", "59.00", "GST", "7.70"]]);
    expect(await journal(w, await journalIdOf(w, "sales_invoices", "approval_journal_id", kit.invoice_id))).toEqual({ "1100": "59.00", "2100": "-7.70", "4000": "-51.30" });
    expect(await journal(w, await journalIdOf(w, "customer_payments", "journal_id", kit.customer_payment_id))).toEqual({ "1010": "59.00", "1100": "-59.00" });
  });

  it("SPC16: with Foreign trade on, an overseas customer's untaxed line takes the export code", async () => {
    const w = await setup({ foreignTrade: true });
    await w.sync("2026-10-01T01:00:00Z");
    w.state.orders.push(order1003());
    await w.sync("2026-10-08T03:00:00Z");
    const emma = (await doc(w, "order", "5003"))!;
    expect(await invoiceLines(w, emma.invoice_id)).toEqual([["Large candle", "1", "23.00", "EXPORT", "0.00"]]);
    expect(await journal(w, await journalIdOf(w, "sales_invoices", "approval_journal_id", emma.invoice_id))).toEqual({ "1100": "23.00", "4000": "-23.00" });
  });

  it("SPC17: a tracked product is a stock item, sold through the invoice at its cost", async () => {
    const w = await setup();
    await w.sync("2026-10-01T01:00:00Z");
    const giftBox = (await w.as((tx) => tx.query<{ id: string; item_type: string }>("select id, item_type from items where code = 'GIFTBOX'"))).rows[0];
    expect(giftBox.item_type).toBe("stock");
    expect((await w.as((tx) => tx.query<{ item_type: string }>("select item_type from items where code = 'CANDLE-L'"))).rows[0].item_type).toBe("non_stock");
    const supplier = (await w.as((tx) => createContact(tx, { idempotencyKey: key("c"), name: "Box Co", isSupplier: true }))).contact;
    const draft = await w.as((tx) =>
      createBill(tx, {
        idempotencyKey: key("bill"),
        contactId: supplier.id,
        billDate: "2026-10-01",
        dueDate: "2026-10-20",
        supplierInvoiceNumber: "B-1",
        amountsMode: "exclusive",
        lines: [{ itemId: giftBox.id, description: "Gift boxes", quantity: "10", unitPrice: "12.00", accountCode: "1400", taxCode: "GST" }],
      }),
    );
    await w.as((tx) => approveBill(tx, draft.bill.id, { idempotencyKey: key("a") }));
    expect(await balance(w, "1400")).toBe("120.00");

    w.state.orders.push(order1004());
    await w.sync("2026-10-09T02:00:00Z");
    const sold = (await doc(w, "order", "5004"))!;
    expect(await journal(w, await journalIdOf(w, "sales_invoices", "approval_journal_id", sold.invoice_id))).toMatchObject({ "1100": "34.50", "2100": "-4.50", "4000": "-30.00" });
    expect(await balance(w, "5000")).toBe("12.00");
    expect(await balance(w, "1400")).toBe("108.00");

    // 20 more than is in stock: the sales order stays approved, the invoice is refused and logged, nothing is posted.
    const journals = await count(w, "ledger_journals");
    w.state.orders.push(order1004({ id: 5006, name: "#1006", updatedAt: "2026-10-09T03:00:00Z", total: "690.00", lines: [{ ...order1004().lines[0], id: 4006, quantity: 20, originalTotal: "690.00", tax: [{ title: "GST", rate: 0.15, amount: "90.00" }] }], transactions: [{ id: 9006, kind: "SALE", amount: "690.00", processedAt: "2026-10-09T03:00:00Z" }] }));
    const result = await w.sync("2026-10-09T04:00:00Z");
    expect(result).toMatchObject({ posted: 1, failed: 1 });
    const big = (await doc(w, "order", "5006"))!;
    expect(big).toMatchObject({ state: "open", retry: true, invoice_id: null });
    expect((await w.as((tx) => getSalesOrder(tx, big.sales_order_id))).status).toBe("pending_billing");
    expect(await count(w, "ledger_journals")).toBe(journals);
    expect((await logFor(w, "5006")).at(-1)).toMatchObject({ action: "failed" });
    expect((await logFor(w, "5006")).at(-1)!.message).toContain("#1006 couldn't be invoiced:");
    // Tried again at the next sync (and logged once, not every time).
    await w.sync("2026-10-09T05:00:00Z");
    expect((await logFor(w, "5006")).filter((entry) => entry.action === "failed")).toHaveLength(1);
  });

  it("SSD1: with stock items off, a tracked product comes in as non-stock", async () => {
    const w = await setup();
    expect((await w.as((tx) => updateConnectionSettings(tx, w.connectionId, { stockItems: false }))).stockItems).toBe(false);
    await w.sync("2026-10-01T01:00:00Z");
    expect((await w.as((tx) => tx.query<{ item_type: string }>("select item_type from items where code = 'GIFTBOX'"))).rows[0].item_type).toBe("non_stock");
    w.state.orders.push(order1004());
    expect(await w.sync("2026-10-09T02:00:00Z")).toMatchObject({ failed: 0 });
    const sold = (await doc(w, "order", "5004"))!;
    expect(await journal(w, await journalIdOf(w, "sales_invoices", "approval_journal_id", sold.invoice_id))).toEqual({ "1100": "34.50", "2100": "-4.50", "4000": "-30.00" });
    expect(await balance(w, "5000")).toBe("0.00");
    await expect(w.as((tx) => updateConnectionSettings(tx, w.connectionId, { stockItems: "no" }))).rejects.toThrow();
  });

  it("SSD2-SSD3: an order stuck for no stock is found, and making the products non-stock lets it through", async () => {
    const w = await setup();
    await w.sync("2026-10-01T01:00:00Z");
    expect(await w.as((tx) => stockStuck(tx, w.connectionId))).toEqual({ orders: [], items: [] });
    w.state.orders.push(order1004());
    expect(await w.sync("2026-10-09T02:00:00Z")).toMatchObject({ failed: 1 });
    expect((await logFor(w, "5004")).at(-1)!.message).toContain("no stock on hand");
    const stuck = await w.as((tx) => stockStuck(tx, w.connectionId));
    expect(stuck.orders).toEqual([{ orderId: "5004", name: "#1004" }]);
    expect(stuck.items.map((item) => item.code)).toEqual(["GIFTBOX"]);

    // Viewers can't look; bookkeepers can look but not fix it; admins can.
    const url = `/x?organisationId=${w.org}`;
    const id = params({ connectionId: w.connectionId });
    expect((await stockStuckRoute.GET(apiRequest(url, { cookie: await sessionCookieFor(viewer) }), id)).status).toBe(403);
    expect((await stockStuckRoute.GET(apiRequest(url, { cookie: await sessionCookieFor(bookkeeper) }), id)).status).toBe(200);
    expect((await stockStuckRoute.POST(apiRequest(url, { method: "POST", cookie: await sessionCookieFor(bookkeeper) }), id)).status).toBe(403);
    const fixed = await stockStuckRoute.POST(apiRequest(url, { method: "POST", cookie: await sessionCookieFor(owner) }), id);
    expect(fixed.status).toBe(200);
    expect(await fixed.json()).toEqual({ items: 1, orders: 1 });
    expect((await w.as((tx) => tx.query<{ item_type: string }>("select item_type from items where code = 'GIFTBOX'"))).rows[0].item_type).toBe("non_stock");
    expect((await w.as((tx) => tx.query<{ s: boolean }>("select stock_items as s from sales_platform_connections"))).rows[0].s).toBe(false);

    expect(await w.sync("2026-10-09T03:00:00Z")).toMatchObject({ failed: 0 });
    const sold = (await doc(w, "order", "5004"))!;
    expect(await journal(w, await journalIdOf(w, "sales_invoices", "approval_journal_id", sold.invoice_id))).toEqual({ "1100": "34.50", "2100": "-4.50", "4000": "-30.00" });
    expect(await w.as((tx) => stockStuck(tx, w.connectionId))).toEqual({ orders: [], items: [] });
  });

  it("GC1-GC5: gift cards sold into a liability, spent out of it, refunded from it", async () => {
    const w = await setup();
    await w.sync("2026-10-01T01:00:00Z");
    const card = { id: 4301, name: "Gift card - $50", sku: null, quantity: 1, variantId: null, originalTotal: "50.00", tax: [], giftCard: true, requiresShipping: false };
    // Before gift cards are set up, an order selling one is refused (SPC23).
    w.state.orders.push(order1001({ id: 5301, name: "#1301", total: "50.00", lines: [card], transactions: [{ id: 9301, kind: "SALE", amount: "50.00", processedAt: "2026-10-02T01:30:00Z" }] }));
    await w.sync("2026-10-02T02:00:00Z");
    expect((await logFor(w, "5301")).at(-1)).toMatchObject({ action: "failed", message: "#1301 sells a gift card; choose where gift cards are held in the Shopify settings to bring it in." });
    expect(await doc(w, "order", "5301")).toBeNull();
    // GC5: the account must be a liability, and not Income in advance.
    await expect(w.as((tx) => updateConnectionSettings(tx, w.connectionId, { giftCardAccountCode: "4000" }))).rejects.toThrow("isn't a liability account");
    const on = await w.as((tx) => updateConnectionSettings(tx, w.connectionId, { newGiftCardAccount: { code: "2360" } }));
    expect(on.giftCardAccountCode).toBe("2360");
    expect((await doc(w, "order", "5301"))!.retry).toBe(true);
    await expect(w.as((tx) => updateConnectionSettings(tx, w.connectionId, { newSalesWhenSentAccount: { code: "2350" }, giftCardAccountCode: "2350" }))).rejects.toThrow(
      "Use a different account for gift cards than for Income in advance",
    );
    await expect(w.as((tx) => updateConnectionSettings(tx, w.connectionId, { newGiftCardAccount: { code: "2361" }, giftCardAccountCode: "2360" }))).rejects.toThrow(
      "Choose a gift card account or add one, not both.",
    );

    // GC1: the 50.00 gift card, paid by card through Shopify Payments, is tried again: held in 2360, no GST.
    await w.sync("2026-10-02T03:00:00Z");
    const sold = (await doc(w, "order", "5301"))!;
    expect(sold.state).toBe("done");
    expect(await invoiceLines(w, sold.invoice_id)).toEqual([["Gift card - $50", "1", "50.00", "GST", "6.52"]]);
    expect(await journal(w, await journalIdOf(w, "sales_invoices", "approval_journal_id", sold.invoice_id))).toEqual({ "1100": "50.00", "2100": "-6.52", "2360": "-43.48" });
    expect(await journal(w, await journalIdOf(w, "customer_payments", "journal_id", sold.customer_payment_id))).toEqual({ "1010": "50.00", "1100": "-50.00" });

    // GC2: two candles (46.00) paid 30.00 by gift card and 16.00 by card: the sale and its GST as usual, 30.00 out of 2360.
    w.state.orders.push(
      order1001({
        id: 5302,
        name: "#1302",
        transactions: [
          { id: 9302, kind: "SALE", gateway: "gift_card", amount: "30.00", processedAt: "2026-10-03T01:30:00Z" },
          { id: 9303, kind: "SALE", amount: "16.00", processedAt: "2026-10-03T01:30:00Z" },
        ],
      }),
    );
    await w.sync("2026-10-03T02:00:00Z");
    const spent = (await doc(w, "order", "5302"))!;
    expect(spent.state).toBe("done");
    expect(await journal(w, await journalIdOf(w, "sales_invoices", "approval_journal_id", spent.invoice_id))).toEqual({ "1100": "46.00", "2100": "-6.00", "4000": "-40.00" });
    expect(await journal(w, await journalIdOf(w, "customer_payments", "journal_id", spent.customer_payment_id))).toEqual({ "1010": "16.00", "1100": "-16.00" });
    const redeemed = (
      await w.as((tx) => tx.query<{ j: string }>("select approval_journal_id::text as j from sales_credit_notes where reference = '#1302 gift card'"))
    ).rows[0];
    expect(await journal(w, redeemed.j)).toEqual({ "2360": "26.09", "2100": "3.91", "1100": "-30.00" });
    expect((await w.as((tx) => getInvoice(tx, spent.invoice_id))).amountDue).toBe("0.00");
    expect(await balance(w, "2360")).toBe("-17.39");
    // GST: 6.52 on the card, 6.00 on the candles, less 3.91 already counted on the 30.00 of the card spent.
    expect(await balance(w, "2100")).toBe("-8.61");

    // GC3: paid wholly by gift card: no payment, all 23.00 from 2360.
    w.state.orders.push(
      order1001({
        id: 5303,
        name: "#1303",
        total: "23.00",
        lines: [{ ...order1001().lines[0], id: 4303, quantity: 1, originalTotal: "23.00", tax: [{ title: "GST", rate: 0.15, amount: "3.00" }] }],
        transactions: [{ id: 9304, kind: "SALE", gateway: "gift_card", amount: "23.00", processedAt: "2026-10-04T01:30:00Z" }],
      }),
    );
    await w.sync("2026-10-04T02:00:00Z");
    const whole = (await doc(w, "order", "5303"))!;
    expect(whole).toMatchObject({ state: "done", customer_payment_id: null });
    expect((await logFor(w, "5303")).at(-1)!.message).toBe("Invoiced #1303 as INV-0003 (23.00) on 2026-10-04, paid with a gift card (23.00 out of 2360).");
    expect((await w.as((tx) => getInvoice(tx, whole.invoice_id))).amountDue).toBe("0.00");
    expect(await balance(w, "2360")).toBe("2.61");

    // GC4: the 50.00 gift card refunded to the customer's card: back out of 2360, no GST.
    w.state.orders.splice(
      w.state.orders.findIndex((order) => order.id === 5301),
      1,
      order1001({
        id: 5301,
        name: "#1301",
        total: "50.00",
        updatedAt: "2026-10-05T22:00:30Z",
        financialStatus: "REFUNDED",
        lines: [card],
        transactions: [{ id: 9301, kind: "SALE", amount: "50.00", processedAt: "2026-10-02T01:30:00Z" }],
        refunds: [
          refund6001({ id: 6301, lines: [{ lineId: 4301, quantity: 1, subtotal: "50.00", tax: "0.00" }], transactions: [{ id: 9305, kind: "REFUND", amount: "50.00", processedAt: "2026-10-05T22:00:00Z" }] }),
        ],
      }),
    );
    await w.sync("2026-10-06T00:00:00Z");
    const back = (await doc(w, "refund", "6301"))!;
    expect(back.state).toBe("done");
    expect(await journal(w, await journalIdOf(w, "sales_credit_notes", "approval_journal_id", back.credit_note_id))).toEqual({ "1100": "-50.00", "2100": "6.52", "2360": "43.48" });
    expect(await balance(w, "2360")).toBe("46.09");
  });

  it("GC6: products sold as gift cards that Shopify doesn't mark as gift cards (a voucher app's)", async () => {
    const voucher = { id: 2009, title: "Gift voucher - $50", updatedAt: "2026-09-30T01:00:00Z", variants: [{ id: 3009, title: "Default Title", sku: null, price: "50.00" }] };
    const w = await setup({ store: { products: [...PRODUCTS, voucher] } });
    await w.sync("2026-10-01T01:00:00Z");
    await w.as((tx) => updateConnectionSettings(tx, w.connectionId, { newGiftCardAccount: { code: "2360" } }));
    const code = (await w.as((tx) => tx.query<{ code: string }>("select i.code from items i join sales_platform_mappings m on m.item_id = i.id where m.external_id = '3009'"))).rows[0].code;
    const listed = (await w.as((tx) => listConnections(tx))).find((connection) => connection.id === w.connectionId)!;
    expect(listed.giftCardItemSuggestions.map((item) => item.code)).toEqual([code]);
    await expect(w.as((tx) => updateConnectionSettings(tx, w.connectionId, { giftCardItemCodes: ["NOPE"] }))).rejects.toThrow("NOPE isn't an item from this store.");
    const chosen = await w.as((tx) => updateConnectionSettings(tx, w.connectionId, { giftCardItemCodes: [code] }));
    expect(chosen.giftCardItems.map((item) => item.code)).toEqual([code]);
    expect(chosen.giftCardItemSuggestions).toEqual([]);

    // Shopify charged GST on it (an ordinary product to Shopify): that GST, and the rest held in 2360.
    const line = { id: 4401, name: "Gift voucher - $50", sku: null, quantity: 1, variantId: 3009, originalTotal: "50.00", tax: [{ title: "GST", rate: 0.15, amount: "6.52" }] };
    w.state.orders.push(order1001({ id: 5401, name: "#1401", total: "50.00", lines: [line], transactions: [{ id: 9401, kind: "SALE", amount: "50.00", processedAt: "2026-10-02T01:30:00Z" }] }));
    // No tax from Shopify: the store's GST code, as a Shopify gift card (GC1).
    w.state.orders.push(
      order1001({ id: 5402, name: "#1402", total: "50.00", lines: [{ ...line, id: 4402, tax: [] }], transactions: [{ id: 9402, kind: "SALE", amount: "50.00", processedAt: "2026-10-02T01:40:00Z" }] }),
    );
    await w.sync("2026-10-02T02:00:00Z");
    for (const id of ["5401", "5402"]) {
      const sold = (await doc(w, "order", id))!;
      expect(await journal(w, await journalIdOf(w, "sales_invoices", "approval_journal_id", sold.invoice_id))).toEqual({ "1100": "50.00", "2100": "-6.52", "2360": "-43.48" });
    }
    expect(await balance(w, "4000")).toBe("0.00");

    // Unticked: from the next order, an ordinary sale again.
    await w.as((tx) => updateConnectionSettings(tx, w.connectionId, { giftCardItemCodes: [] }));
    w.state.orders.push(order1001({ id: 5403, name: "#1403", total: "50.00", lines: [{ ...line, id: 4403 }], transactions: [{ id: 9403, kind: "SALE", amount: "50.00", processedAt: "2026-10-03T01:30:00Z" }] }));
    await w.sync("2026-10-03T02:00:00Z");
    expect(await balance(w, "4000")).toBe("-43.48");
  });

  it("SPC19: a client-credentials token is renewed near expiry, stored encrypted, and never shown", async () => {
    const w = await setup();
    // Connecting asked for the first token (expires 2026-10-02T00:03:00Z).
    expect(w.state.issued).toBe(1);
    const stored = async () =>
      (await w.as((tx) => tx.query<{ c: string | null; e: string }>("select access_token_ciphertext as c, access_token_expires_at as e from sales_platform_connections"))).rows[0];
    expect(new Date((await stored()).e).toISOString()).toBe("2026-10-02T00:03:00.000Z");
    await w.sync("2026-10-01T12:00:00Z");
    expect(w.state.issued).toBe(1);
    await w.sync("2026-10-02T00:00:00Z");
    expect(w.state.issued).toBe(2);
    const renewed = await stored();
    expect(new Date(renewed.e).toISOString()).toBe("2026-10-02T23:59:59.000Z");
    expect(renewed.c).not.toContain("shpat_cc_2");
    await w.sync("2026-10-02T01:00:00Z");
    expect(w.state.issued).toBe(2);
    const everything = JSON.stringify([
      await log(w),
      (await w.as((tx) => tx.query("select * from sales_platform_connections"))).rows,
      (await w.as((tx) => tx.query("select details from audit_events"))).rows,
    ]);
    for (const secret of ["shpat_cc_1", "shpat_cc_2", CLIENT_SECRET]) expect(everything).not.toContain(secret);

    // shop_not_permitted: refused with the "same Shopify organisation" message, nothing saved.
    organisations += 1;
    const other = `orders-${organisations}-co`;
    await createTestOrganisation(owner, other);
    setSalesPlatformFetchForTests(fakeShopifyStore(storeState({ notPermitted: true })));
    await expect(
      connectStore((await getOrganisation(other))!, w.actor, { platform: "shopify", storeDomain: "glenmore", authMethod: "client_credentials", clientId: CLIENT_ID, clientSecret: CLIENT_SECRET }, { webhookOrigin: null }),
    ).rejects.toThrow(SHOP_NOT_PERMITTED);
    expect((await inOrganisation(other, w.actor, (tx) => tx.query("select 1 from sales_platform_connections"))).rowCount).toBe(0);
  });

  it("SPC20: cancelled before payment cancels the sales order, with no journals", async () => {
    const w = await setup();
    await w.sync("2026-10-01T01:00:00Z");
    const journals = await count(w, "ledger_journals");
    w.state.orders.push(order1005());
    await w.sync("2026-10-10T01:00:00Z");
    const pending = (await doc(w, "order", "5005"))!;
    expect(pending).toMatchObject({ state: "open", invoice_id: null });
    expect((await w.as((tx) => getSalesOrder(tx, pending.sales_order_id))).status).toBe("pending_billing");
    expect((await logFor(w, "5005")).map((entry) => entry.action)).toEqual(["posted", "waiting"]);
    // Waiting isn't logged again while nothing changes.
    await w.sync("2026-10-10T02:00:00Z");
    expect((await logFor(w, "5005")).map((entry) => entry.action)).toEqual(["posted", "waiting"]);
    const cancelled = order1005({ financialStatus: "VOIDED", cancelledAt: "2026-10-11T00:00:00Z", updatedAt: "2026-10-11T00:00:00Z" });
    w.state.orders[0] = cancelled;
    expect(await w.orderHook("orders/cancelled", cancelled)).toEqual({ status: 200, message: "Done." });
    expect((await w.as((tx) => getSalesOrder(tx, pending.sales_order_id))).status).toBe("cancelled");
    expect((await doc(w, "order", "5005"))!.state).toBe("cancelled");
    expect(await count(w, "ledger_journals")).toBe(journals);
    // An order cancelled before it was ever brought in is skipped.
    w.state.orders.push(order1005({ id: 5015, name: "#1015", financialStatus: "VOIDED", cancelledAt: "2026-10-11T00:00:00Z", updatedAt: "2026-10-11T01:00:00Z" }));
    await w.sync("2026-10-11T02:00:00Z");
    expect(await count(w, "sales_orders")).toBe(1);
    expect((await logFor(w, "5015"))[0]).toMatchObject({ action: "skipped" });
  });

  it("SPC20: a waiting order that's then cancelled before payment stops being fetched again", async () => {
    const w = await setup();
    // Two contacts share Tama's email, so her order can't be linked to a contact and waits.
    await w.as(async (tx) => {
      await createContact(tx, { idempotencyKey: key("tama-1"), name: "Tama Rewi", email: "tama@example.co.nz", isCustomer: true });
      await createContact(tx, { idempotencyKey: key("tama-2"), name: "T Rewi", email: "tama@example.co.nz", isCustomer: true });
    });
    w.state.orders.push(order1005());
    await w.sync("2026-10-10T01:00:00Z");
    expect(await doc(w, "order", "5005")).toMatchObject({ retry: true, sales_order_id: null });
    w.state.orders[0] = order1005({ financialStatus: "VOIDED", cancelledAt: "2026-10-11T00:00:00Z", updatedAt: "2026-10-11T00:00:00Z" });
    await w.sync("2026-10-11T01:00:00Z");
    expect((await logFor(w, "5005")).at(-1)).toMatchObject({ action: "skipped" });
    expect(await doc(w, "order", "5005")).toMatchObject({ retry: false, sales_order_id: null });
    // It no longer holds one of the sync's retry places (it would have for good), and nothing is posted.
    await w.sync("2026-10-11T02:00:00Z");
    const retrying = await w.as((tx) => tx.query("select 1 from sales_platform_documents where retry"));
    expect(retrying.rowCount).toBe(0);
    expect(await count(w, "sales_orders")).toBe(0);
  });

  it("SPC21: the start date, the switch and the period lock", async () => {
    const w = await setup({ post: false });
    await w.sync("2026-10-01T01:00:00Z");
    w.state.orders.push(order1001());
    // Switched off: a sync and an order webhook fetch and post nothing.
    w.state.calls.length = 0;
    await w.sync("2026-10-02T02:00:00Z");
    expect(w.state.calls.filter((call) => call.startsWith("order") || call === "payouts")).toEqual([]);
    expect(await w.orderHook("orders/paid", order1001())).toEqual({ status: 200, message: "Posting to the accounts is switched off." });
    expect(w.state.calls.filter((call) => call.startsWith("order"))).toEqual([]);
    expect(await count(w, "sales_orders")).toBe(0);

    // Turning it on without a clearing account, or without read_orders, is refused.
    const turnOn = { postToAccounts: true, startDate: "2026-10-01", payoutAccountCode: "1000", feesAccountCode: "6020", salesAccountCode: "4000", shippingAccountCode: "4000", untaxedTaxCode: "ZERO", taxCodes: [{ rate: "15", taxCode: "GST" }] };
    await expect(w.as((tx) => updateConnectionSettings(tx, w.connectionId, turnOn))).rejects.toThrow("Posting to the accounts needs a clearing account.");
    await w.as((tx) => tx.query("update sales_platform_connections set granted_scopes = '{read_customers,read_products}'"));
    await expect(w.as((tx) => updateConnectionSettings(tx, w.connectionId, { ...turnOn, newClearingAccount: { code: "1010" } }))).rejects.toThrow(
      "Shopify hasn't given the app the read_orders scope",
    );
    await w.as((tx) => tx.query("update sales_platform_connections set granted_scopes = '{read_customers,read_products,read_orders}'"));
    // October locked: the order's sales order comes in, its invoice is refused and logged.
    await w.as((tx) => updatePeriodControls(tx, { lockDate: "2026-10-31" }));
    const on = await w.as((tx) => updateConnectionSettings(tx, w.connectionId, { ...turnOn, newClearingAccount: { code: "1010" } }));
    expect(on).toMatchObject({ postToAccounts: true, startDate: "2026-10-01", clearingAccountCode: "1010" });
    w.state.orders.push(order1001({ id: 5000, name: "#1000", processedAt: "2026-09-30T10:00:00Z", updatedAt: "2026-09-30T10:01:00Z" }));
    const journals = await count(w, "ledger_journals");
    await w.sync("2026-10-02T03:00:00Z");
    expect(await count(w, "ledger_journals")).toBe(journals);
    expect((await doc(w, "order", "5001"))).toMatchObject({ retry: true, invoice_id: null });
    expect((await logFor(w, "5001")).at(-1)!.message).toContain("#1001 couldn't be invoiced:");
    // Payouts aren't read without the scopes; the log says so once.
    expect((await log(w)).filter((entry) => entry.message.startsWith("Payouts aren't brought in"))).toHaveLength(1);
    // Before the start date (30 Sep NZ): never brought in. The order list asks only from the start date.
    expect(await doc(w, "order", "5000")).toBeNull();

    // Unlocked, the next sync posts it once.
    await w.as((tx) => updatePeriodControls(tx, { lockDate: null, reason: "Shopify orders" }));
    await w.sync("2026-10-02T04:00:00Z");
    expect((await doc(w, "order", "5001"))).toMatchObject({ state: "done", retry: false });
    await w.sync("2026-10-02T05:00:00Z");
    expect(await count(w, "sales_invoices")).toBe(1);
    expect(await count(w, "customer_payments")).toBe(1);

    // Switched off again: nothing more is posted, even for a new paid order.
    await w.as((tx) => updateConnectionSettings(tx, w.connectionId, { postToAccounts: false }));
    w.state.orders.push(order1002());
    await w.sync("2026-10-03T01:00:00Z");
    expect(await doc(w, "order", "5002")).toBeNull();
  });

  it("SPC22: only admins change the posting settings; everyone can read the log; the webhook takes only signed deliveries", async () => {
    const w = await setup();
    const id = { connectionId: w.connectionId };
    const body = { organisationId: w.org, startDate: "2026-10-02" };
    for (const user of [viewer, bookkeeper]) {
      const cookie = await sessionCookieFor(user);
      expect((await connectionRoute.PATCH(apiRequest("/x", { method: "PATCH", cookie, body }), params(id))).status).toBe(403);
    }
    const ownerCookie = await sessionCookieFor(owner);
    const changed = await connectionRoute.PATCH(apiRequest("/x", { method: "PATCH", cookie: ownerCookie, body }), params(id));
    expect(changed.status).toBe(200);
    expect((await changed.json()).connection).toMatchObject({ startDate: "2026-10-02", postToAccounts: true, feesAccountCode: "6020", untaxedTaxCode: "ZERO" });
    const read = await logRoute.GET(apiRequest(`/x?organisationId=${w.org}`, { cookie: await sessionCookieFor(viewer) }), params(id));
    expect(read.status).toBe(200);
    // A delivery signed with the wrong secret is refused and does nothing.
    w.state.orders.push(order1001());
    const forged = await webhookRoute.POST(signedWebhook(w.path, "orders/paid", orderWebhookBody(order1001()), { id: "W-9", secret: "not-the-secret" }), params(w.path));
    expect(forged.status).toBe(401);
    expect(await count(w, "sales_orders")).toBe(0);
  });

  it("SPC24: guest checkouts go to the contact chosen for them", async () => {
    const w = await setup();
    const guests = (await w.as((tx) => createContact(tx, { idempotencyKey: key("guests"), name: "Shopify customers", isCustomer: true }))).contact;
    const supplier = (await w.as((tx) => createContact(tx, { idempotencyKey: key("box"), name: "Box Co", isSupplier: true }))).contact;
    await expect(w.as((tx) => updateConnectionSettings(tx, w.connectionId, { guestContactId: supplier.id }))).rejects.toThrow(
      "Box Co isn't an active customer, so guest checkouts can't go to it.",
    );
    const changed = await w.as((tx) => updateConnectionSettings(tx, w.connectionId, { guestContactId: guests.id }));
    expect([changed.guestContactId, changed.guestContactName]).toEqual([String(guests.id), "Shopify customers"]);
    w.state.orders.push(order1001({ id: 5201, name: "#1201", customer: null }));
    await w.sync("2026-10-02T02:00:00Z");
    const posted = (await doc(w, "order", "5201"))!;
    expect(posted.contact_id).toBe(String(guests.id));
    expect(posted.invoice_id).not.toBeNull();
    expect((await w.as((tx) => getInvoice(tx, posted.invoice_id!))).contactId).toBe(guests.id);
    // Cleared: guest checkouts are refused again, saying how to bring them in.
    await w.as((tx) => updateConnectionSettings(tx, w.connectionId, { guestContactId: null }));
    w.state.orders.push(order1001({ id: 5202, name: "#1202", customer: null }));
    await w.sync("2026-10-02T03:00:00Z");
    expect((await logFor(w, "5202")).at(-1)!.message).toBe(
      "#1202 has no Shopify customer (a guest checkout). Choose a contact for guest checkouts in the connection's settings to bring it in.",
    );
    // SPC53: nothing changes on #1202 in the shop, so a sync alone doesn't try it again.
    await w.sync("2026-10-02T04:00:00Z");
    expect(await doc(w, "order", "5202")).toBeFalsy();
    // Saving the setting it was waiting on does: it comes in at the next sync, with no change in the shop.
    await w.as((tx) => updateConnectionSettings(tx, w.connectionId, { guestContactId: guests.id }));
    await w.sync("2026-10-02T05:00:00Z");
    expect((await doc(w, "order", "5202"))!.invoice_id).not.toBeNull();
    // Saving again with nothing left to retry changes nothing.
    const invoices = await count(w, "sales_invoices");
    await w.as((tx) => updateConnectionSettings(tx, w.connectionId, { guestContactId: guests.id }));
    await w.sync("2026-10-02T06:00:00Z");
    expect(await count(w, "sales_invoices")).toBe(invoices);
  });

  it("SPC23: refused rather than guessed, logged, nothing posted", async () => {
    const w = await setup();
    await w.sync("2026-10-01T01:00:00Z");
    const journals = await count(w, "ledger_journals");
    w.state.orders.push(
      order1001({ id: 5101, name: "#1101", test: true }),
      order1001({ id: 5102, name: "#1102", customer: null }),
      order1001({ id: 5103, name: "#1103", currency: "AUD" }),
      order1001({ id: 5104, name: "#1104", total: "50.00", transactions: [{ id: 9104, kind: "SALE", amount: "50.00", processedAt: "2026-10-02T01:30:00Z" }] }),
      order1001({ id: 5105, name: "#1105", transactions: [{ id: 9105, kind: "SALE", gateway: "gift_card", amount: "46.00", processedAt: "2026-10-02T01:30:00Z" }] }),
      order1001({ id: 5106, name: "#1106", financialStatus: "PARTIALLY_PAID", transactions: [{ id: 9106, kind: "SALE", status: "PENDING", amount: "20.00", processedAt: "2026-10-02T01:30:00Z" }] }),
    );
    await w.sync("2026-10-02T02:00:00Z");
    const last = async (id: string) => (await logFor(w, id)).at(-1)!;
    expect(await last("5101")).toMatchObject({ action: "failed", message: "#1101 is a test order, so it isn't brought in." });
    expect((await last("5102")).message).toContain("guest checkout");
    expect(await last("5103")).toMatchObject({ action: "failed", message: "#1103 is in AUD; Tohyee only brings in orders in NZD." });
    expect((await last("5104")).message).toContain("Shopify's order total is 50.00");
    expect((await last("5105")).message).toContain("gift card");
    expect(await last("5106")).toMatchObject({ action: "waiting" });
    expect(await count(w, "sales_invoices")).toBe(0);
    // Only the gift-card-paid order and the one with a pending part payment have sales orders (they're approved, not invoiced); nothing is in the ledger.
    expect(await count(w, "sales_orders")).toBe(2);
    expect(await count(w, "ledger_journals")).toBe(journals);
    // A refund with an order adjustment, on an invoiced order, is refused too.
    w.state.orders.push(order1001({ updatedAt: "2026-10-05T22:00:30Z", financialStatus: "PARTIALLY_REFUNDED", refunds: [refund6001({ adjustments: 1 })] }));
    await w.sync("2026-10-06T00:00:00Z");
    expect((await doc(w, "order", "5001"))!.state).toBe("done");
    expect(await count(w, "sales_credit_notes")).toBe(0);
    expect((await last("6001")).message).toContain("order adjustment");
    // A withdrawal whose transactions add up to money paid out, not taken (SPC40 posts the ones that add up).
    w.state.payouts.push(payout70001({ direction: "WITHDRAWAL" }));
    await w.sync("2026-10-07T04:00:00Z");
    expect((await last("70001")).message).toBe("Payout 70001's transactions come to 49.38 but the payout is -49.38, so nothing was posted.");
    expect(await doc(w, "payout", "70001")).toBeNull();
  });
});
