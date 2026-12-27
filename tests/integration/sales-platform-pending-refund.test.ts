import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import type { SessionUser } from "@/lib/auth/sessions";
import { createBankTransaction } from "@/lib/bank/transactions";
import { approveCreditNote, createCreditNote } from "@/lib/credit-notes/service";
import type { OrgTx } from "@/lib/db/org-transaction";
import { migration as readAgain } from "@/lib/db/migrations/tenant/0350-read-missed-mail-and-refunds-again";
import { getOrganisation } from "@/lib/organisations/registry";
import { updateOrganisationSettings } from "@/lib/organisation-settings/update";
import { setSalesPlatformFetchForTests } from "@/lib/sales-platforms/shopify";
import { connectStore, listSyncLog, syncConnection, updateConnectionSettings } from "@/lib/sales-platforms/service";
import { CLIENT_ID, CLIENT_SECRET, fakeShopifyStore, order1001, refund6001, storeState } from "../helpers/fake-shopify-orders";
import { createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, key, startTestServer, type TestServer } from "../helpers/test-server";

const refundTransaction = (status: string, amount = "23.00", id = 9101) => ({ id, kind: "REFUND", status, amount, processedAt: "2026-10-05T22:00:00Z" });

/** Examples SPC59-SPC60 in docs/ACCOUNTING-EXAMPLES.md: a Shopify refund still going through when it's first read. */
describeWithDatabase("Shopify refunds that take a while (SPC59, SPC60)", () => {
  let server: TestServer;
  let owner: SessionUser;
  let organisations = 0;
  const savedKey = process.env.TOHYEE_SECRET_KEY;

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("pending-refund@example.nz", { serverAdmin: true });
    process.env.TOHYEE_SECRET_KEY = "a-test-secret-key-that-is-long-enough-123";
  });
  afterEach(() => setSalesPlatformFetchForTests(null));
  afterAll(async () => {
    process.env.TOHYEE_SECRET_KEY = savedKey;
    await server?.teardown();
  });

  /** A GST-registered store with #1001 (46.00) invoiced and paid on 2 Oct 2026. */
  async function setup() {
    organisations += 1;
    const org = `pending-refund-${organisations}-co`;
    await createTestOrganisation(owner, org);
    const actor = { userId: owner.id, email: owner.email };
    const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(org, actor, work);
    await as((tx) => updateOrganisationSettings(tx, { gstNumber: "123-456-789", gstRegistered: true }));
    const state = storeState({});
    setSalesPlatformFetchForTests(fakeShopifyStore(state));
    const record = (await getOrganisation(org))!;
    const connection = await connectStore(
      record,
      actor,
      { platform: "shopify", storeDomain: "glenmore", authMethod: "client_credentials", clientId: CLIENT_ID, clientSecret: CLIENT_SECRET },
      { webhookOrigin: null, now: new Date("2026-10-01T00:03:01Z") },
    );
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
    const sync = (at: string) => syncConnection(record, connection.id, undefined, new Date(at));
    await sync("2026-10-01T01:00:00Z");
    state.orders.push(order1001());
    await sync("2026-10-02T02:00:00Z");
    const one = async (sql: string) => (await as((tx) => tx.query<{ v: string }>(sql))).rows[0]?.v ?? null;
    return {
      as,
      state,
      sync,
      /** The order as Shopify has it now; `changed` false leaves its updated time alone, as a refund that settles may. */
      refundWith: (transactions: ReturnType<typeof refundTransaction>[]) => {
        state.orders[0] = order1001({ financialStatus: "PARTIALLY_REFUNDED", updatedAt: "2026-10-05T22:00:30Z", refunds: [refund6001({ transactions })] });
      },
      creditNotes: async () => Number(await one("select count(*)::text as v from sales_credit_notes where status = 'approved'")),
      balance: (code: string) =>
        one(`select to_char(coalesce(sum(l.credit_amount - l.debit_amount), 0), 'FM999990.00') as v from ledger_journal_lines l join accounts a on a.id = l.account_id where a.code = '${code}'`),
      orderRetry: () => one("select retry::text as v from sales_platform_documents where record_kind = 'order'"),
      refundDocuments: async () => Number(await one("select count(*)::text as v from sales_platform_documents where record_kind = 'refund'")),
      lastRefundLog: async () => (await as((tx) => listSyncLog(tx, connection.id))).entries.find((entry) => entry.recordKind === "refund")!,
    };
  }

  it("SPC59: PENDING then SUCCESS makes exactly one credit note, without the order changing in Shopify", async () => {
    const w = await setup();
    w.refundWith([refundTransaction("PENDING")]);
    await w.sync("2026-10-06T00:00:00Z");
    expect(await w.creditNotes()).toBe(0);
    expect(await w.refundDocuments()).toBe(0);
    expect(await w.orderRetry()).toBe("true");
    expect(await w.lastRefundLog()).toMatchObject({ action: "waiting", message: "#1001's refund 6001 is still going through in Shopify, so it isn't posted yet. It's read again at the next sync." });
    w.refundWith([refundTransaction("SUCCESS")]);
    await w.sync("2026-10-09T00:00:00Z");
    expect(await w.creditNotes()).toBe(1);
    expect(await w.balance("4000")).toBe("20.00");
    expect(await w.balance("2100")).toBe("3.00");
    expect(await w.orderRetry()).toBe("false");
    await w.sync("2026-10-10T00:00:00Z");
    expect(await w.creditNotes()).toBe(1);
  });

  it("SPC59: PENDING then FAILURE makes none, and a refund part way through waits for all of it", async () => {
    const w = await setup();
    w.refundWith([refundTransaction("PENDING")]);
    await w.sync("2026-10-06T00:00:00Z");
    w.refundWith([refundTransaction("FAILURE")]);
    await w.sync("2026-10-07T00:00:00Z");
    expect(await w.creditNotes()).toBe(0);
    expect(await w.orderRetry()).toBe("false");
    expect(await w.lastRefundLog()).toMatchObject({ action: "skipped" });

    const split = await setup();
    split.refundWith([refundTransaction("SUCCESS", "10.00", 9101), refundTransaction("PENDING", "13.00", 9102)]);
    await split.sync("2026-10-06T00:00:00Z");
    expect(await split.creditNotes()).toBe(0);
    expect(await split.lastRefundLog()).toMatchObject({ action: "waiting" });
    split.refundWith([refundTransaction("SUCCESS", "10.00", 9101), refundTransaction("SUCCESS", "13.00", 9102)]);
    await split.sync("2026-10-07T00:00:00Z");
    expect(await split.creditNotes()).toBe(1);
    expect(await split.balance("4000")).toBe("20.00");
  });

  /** As it was before: read while pending, kept as done with no credit note, and the order never read again. */
  async function missedBefore() {
    const w = await setup();
    w.refundWith([refundTransaction("FAILURE")]);
    await w.sync("2026-10-06T00:00:00Z");
    expect(await w.refundDocuments()).toBe(1);
    expect(await w.orderRetry()).toBe("false");
    return w;
  }

  it("SPC60: a refund missed before the fix is posted once at the next sync; one that returned no money is left alone", async () => {
    const w = await missedBefore();
    await w.as((tx) => tx.query(readAgain.sql));
    expect(await w.orderRetry()).toBe("true");
    const before = await w.lastRefundLog();
    await w.sync("2026-10-07T00:00:00Z");
    expect(await w.creditNotes()).toBe(0);
    expect(await w.orderRetry()).toBe("false");
    expect(await w.lastRefundLog()).toEqual(before);
    w.refundWith([refundTransaction("SUCCESS")]);
    await w.as((tx) => tx.query(readAgain.sql));
    await w.sync("2026-10-08T00:00:00Z");
    expect(await w.creditNotes()).toBe(1);
    expect(await w.balance("4000")).toBe("20.00");
    await w.as((tx) => tx.query(readAgain.sql));
    expect(await w.orderRetry()).toBe("false");
  });

  it("SPC60: nor one entered as spend money from the store's clearing account", async () => {
    const w = await missedBefore();
    await w.as(async (tx) => {
      const contactId = (await tx.query<{ id: string }>("select contact_id::text as id from sales_invoices")).rows[0].id;
      const accountId = (await tx.query<{ id: string }>("select id::text from accounts where code = '1010'")).rows[0].id;
      await createBankTransaction(tx, {
        source: "ui",
        idempotencyKey: key("spend"),
        kind: "spend",
        accountId,
        contactId,
        date: "2026-10-06",
        amountsMode: "inclusive",
        reference: "Refund",
        lines: [{ description: "Refund", amount: "23.00", accountCode: "4000", taxCode: "GST" }],
      });
      await tx.query(readAgain.sql);
    });
    expect(await w.balance("4000")).toBe("20.00");
    w.refundWith([refundTransaction("SUCCESS")]);
    await w.sync("2026-10-08T00:00:00Z");
    expect(await w.creditNotes()).toBe(0);
    expect(await w.balance("4000")).toBe("20.00");
    expect(await w.lastRefundLog()).toMatchObject({ action: "skipped", message: expect.stringContaining("bank transaction of") });
  });

  it("SPC60: a missed refund a person has since entered by hand isn't posted again", async () => {
    const w = await missedBefore();
    await w.as(async (tx) => {
      const contactId = (await tx.query<{ id: string }>("select contact_id::text as id from sales_invoices")).rows[0].id;
      const { creditNote } = await createCreditNote(tx, {
        source: "ui",
        idempotencyKey: key("cn"),
        contactId,
        creditNoteDate: "2026-10-06",
        amountsMode: "inclusive",
        lines: [{ description: "Candle refunded", quantity: "1", unitPrice: "23.00", accountCode: "4000", taxCode: "GST" }],
      });
      await approveCreditNote(tx, creditNote.id, { source: "ui", idempotencyKey: key("cn") });
      await tx.query(readAgain.sql);
    });
    w.refundWith([refundTransaction("SUCCESS")]);
    await w.sync("2026-10-08T00:00:00Z");
    expect(await w.creditNotes()).toBe(1);
    expect(await w.lastRefundLog()).toMatchObject({ action: "skipped", message: expect.stringContaining("looks like CN-0001, which was entered by hand") });
    expect(await w.orderRetry()).toBe("false");
  });
});
