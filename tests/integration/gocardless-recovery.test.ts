import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import type { SessionUser } from "@/lib/auth/sessions";
import { createBankAccount } from "@/lib/bank/accounts";
import { createContact } from "@/lib/contacts/service";
import type { OrgTx } from "@/lib/db/org-transaction";
import { listPayments, recordPayment, voidPayment } from "@/lib/invoices/payments";
import { approveInvoice, createInvoice } from "@/lib/invoices/service";
import { getOrganisation } from "@/lib/organisations/registry";
import { checkGoCardless, connectGoCardless, disconnectGoCardless, getGoCardlessStatus, getInvoiceDirectDebit, retryDirectDebit, setInvoiceDirectDebitSkip, updateGoCardlessSettings } from "@/lib/payments/gocardless";
import { setGoCardlessFetchForTests } from "@/lib/payments/gocardless-client";
import { createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, key, startTestServer, type TestServer } from "../helpers/test-server";

const token = (name: string) => `sandbox_${name.padEnd(30, "x")}`;
const FIRST = token("first");
const SECOND = token("second");
const OTHER = token("other");

type Payment = { id: string; creditor: string; amount: number; currency: string; charge_date: string | null; status: string; links: { mandate: string }; metadata: Record<string, string>; key: string };
/** A pretend GoCardless with two creditors; each token reads its own creditor's records only. */
const gc = {
  tokens: new Map<string, string>(),
  mandates: new Map<string, { id: string; creditor: string; status: string }>(),
  payments: [] as Payment[],
  payouts: [] as Record<string, unknown>[],
  lose: null as "create" | "cancel" | null,
};
const problem = (status: number, message: string, detail: object = {}) => Response.json({ error: { message, errors: [detail] } }, { status });

async function fakeFetch(input: string, init?: RequestInit): Promise<Response> {
  const url = new URL(input);
  const headers = (init?.headers ?? {}) as Record<string, string>;
  const creditor = gc.tokens.get(headers.Authorization.replace("Bearer ", ""));
  if (!creditor) return problem(401, "Invalid token");
  const path = url.pathname;
  if (path === "/creditors") return Response.json({ creditors: [{ id: creditor, name: `Creditor ${creditor}` }] });
  const mandate = /^\/mandates\/(\w+)$/.exec(path);
  if (mandate) {
    const found = gc.mandates.get(mandate[1]);
    return found?.creditor === creditor ? Response.json({ mandates: { id: found.id, status: found.status, next_possible_charge_date: null, links: { creditor } } }) : problem(404, "not found");
  }
  if (path === "/payouts") return Response.json({ payouts: gc.payouts.filter((payout) => String(payout.created_at) >= url.searchParams.get("created_at[gte]")!) });
  const mine = gc.payments.filter((payment) => payment.creditor === creditor);
  if (path === "/payments" && init?.method === "POST") {
    const idem = headers["Idempotency-Key"];
    const earlier = mine.find((payment) => payment.key === idem);
    if (earlier) return problem(409, "already created", { reason: "idempotent_creation_conflict", links: { conflicting_resource_id: earlier.id } });
    const asked = (JSON.parse(String(init.body)) as { payments: Payment }).payments;
    const payment: Payment = { ...asked, id: `PM${gc.payments.length + 1}`, creditor, charge_date: asked.charge_date ?? null, status: "pending_submission", key: idem };
    gc.payments.push(payment);
    if (gc.lose === "create") {
      gc.lose = null;
      throw new Error("socket hang up");
    }
    return Response.json({ payments: payment }, { status: 201 });
  }
  if (path === "/payments") return Response.json({ payments: mine.filter((payment) => payment.links.mandate === url.searchParams.get("mandate")) });
  const one = /^\/payments\/(\w+)(?:\/actions\/(cancel|retry))?$/.exec(path);
  const payment = one ? mine.find((entry) => entry.id === one[1]) : undefined;
  if (!payment) return problem(404, "not found");
  if (one![2] === "cancel") {
    if (payment.status !== "pending_submission") return problem(422, "can no longer be cancelled", { reason: "cancellation_failed" });
    payment.status = "cancelled";
    if (gc.lose === "cancel") {
      gc.lose = null;
      throw new Error("socket hang up");
    }
  }
  return Response.json({ payments: payment });
}

/** Examples GC11-GC13 in docs/ACCOUNTING-EXAMPLES.md ("Direct debit with GoCardless"). */
describeWithDatabase("direct debit put right after something goes wrong (GC11-GC13)", () => {
  let server: TestServer;
  let jade: SessionUser;
  let organisations = 0;
  const actor = () => ({ userId: jade.id, email: jade.email });

  beforeAll(async () => {
    process.env.TOHYEE_SECRET_KEY = "test-secret-key-that-is-long-enough-123456";
    setGoCardlessFetchForTests(fakeFetch);
    server = await startTestServer();
    jade = await createTestUser("gcr-jade@example.com");
  });
  beforeEach(() => {
    gc.tokens = new Map([[FIRST, "CR1"], [OTHER, "CR2"]]);
    gc.mandates.clear();
    gc.payments = [];
    gc.payouts = [];
    gc.lose = null;
  });
  afterAll(async () => {
    setGoCardlessFetchForTests(null);
    await server?.teardown();
  });

  /** An organisation collecting by direct debit, with one customer whose authority is active and one 115.00 invoice due 30 Oct. */
  async function setup(mandateId: string) {
    organisations += 1;
    const org = `gc-recovery-${organisations}`;
    await createTestOrganisation(jade, org);
    const organisation = (await getOrganisation(org))!;
    const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(org, actor(), work);
    await connectGoCardless(organisation, actor(), { token: FIRST, environment: "sandbox" });
    gc.mandates.set(mandateId, { id: mandateId, creditor: "CR1", status: "active" });
    const invoiceId = await as(async (tx) => {
      await createBankAccount(tx, { code: "1070", name: "GoCardless", accountType: "bank" });
      await updateGoCardlessSettings(tx, { enabled: true, clearingAccountCode: "1070", payoutAccountCode: "1000", feesAccountCode: "6020" });
      const { contact } = await createContact(tx, { idempotencyKey: key("c"), name: "Koru Cafe", isCustomer: true });
      await tx.query("insert into gocardless_authorities (contact_id, billing_request_id, mandate_id, status, provider_status) values ($1, $2, $3, 'active', 'active')", [contact.id, `BRQ_${mandateId}`, mandateId]);
      const { invoice } = await createInvoice(tx, {
        idempotencyKey: key("inv"),
        contactId: contact.id,
        invoiceDate: "2026-10-01",
        dueDate: "2026-10-30",
        amountsMode: "exclusive",
        lines: [{ description: "Coffee beans", quantity: "1", unitPrice: "100.00", accountCode: "4000", taxCode: "GST" }],
      });
      return (await approveInvoice(tx, invoice.id, { idempotencyKey: key("approve") })).invoice.id;
    });
    return {
      org,
      organisation,
      as,
      invoiceId,
      check: (today: string) => checkGoCardless(organisation, actor(), today),
      directDebit: () => as((tx) => getInvoiceDirectDebit(tx, invoiceId)),
      statuses: () => gc.payments.filter((payment) => payment.links.mandate === mandateId).map((payment) => [payment.amount, payment.status]),
    };
  }

  it("GC11: cancelled in GoCardless, it isn't asked for again until someone presses Try again", async () => {
    const w = await setup("MD1");
    expect(await w.check("2026-10-27")).toMatchObject({ collected: 1, error: null });
    gc.payments[0].status = "cancelled";
    await w.check("2026-10-28");
    expect(await w.check("2026-10-28")).toMatchObject({ collected: 0, error: null });
    expect(w.statuses()).toEqual([[11500, "cancelled"]]);
    expect(await w.directDebit()).toMatchObject({ canRetry: true, collections: [{ status: "cancelled", notice: "Cancelled in GoCardless." }] });
    expect(await retryDirectDebit(w.organisation, actor(), w.invoiceId)).toMatchObject({ canRetry: false, collections: [{ notice: "Cancelled in GoCardless. Tohyee asks for it again within 15 minutes." }] });
    expect(await w.check("2026-10-28")).toMatchObject({ collected: 1 });
    expect(await w.check("2026-10-28")).toMatchObject({ collected: 0 });
    expect(w.statuses()).toEqual([[11500, "cancelled"], [11500, "pending_submission"]]);
  });

  it("GC11: Tohyee's own cancellation still asks again, even when GoCardless's answer to it was lost", async () => {
    const w = await setup("MD1");
    await w.check("2026-10-27");
    await w.as((tx) => recordPayment(tx, w.invoiceId, { idempotencyKey: key("pay"), paymentDate: "2026-10-27", amount: "15.00", bankAccountCode: "1000" }));
    gc.lose = "cancel";
    expect((await w.check("2026-10-28")).error).toContain("couldn't be reached");
    expect(await w.check("2026-10-28")).toMatchObject({ collected: 1, error: null });
    expect(w.statuses()).toEqual([[11500, "cancelled"], [10000, "pending_submission"]]);
    expect((await w.directDebit()).collections[0].notice).toBe("Cancelled because only 100.00 is due now.");
  });

  it("GC11: a cancellation Tohyee gave up on isn't mistaken for a person's later one", async () => {
    const w = await setup("MD1");
    await w.check("2026-10-27");
    await w.as((tx) => setInvoiceDirectDebitSkip(tx, w.invoiceId, true));
    setGoCardlessFetchForTests(async (input, init) => (input.endsWith("/actions/cancel") ? problem(500, "down") : fakeFetch(input, init)));
    await w.check("2026-10-27");
    setGoCardlessFetchForTests(fakeFetch);
    await w.as((tx) => setInvoiceDirectDebitSkip(tx, w.invoiceId, false));
    await w.check("2026-10-27");
    gc.payments[0].status = "cancelled";
    await w.check("2026-10-28");
    await w.check("2026-10-28");
    expect(w.statuses()).toEqual([[11500, "cancelled"]]);
    expect(await w.directDebit()).toMatchObject({ canRetry: true });
  });

  it("GC12: a revoked token is replaced while a collection is on the way, and a payout from the gap is posted once", async () => {
    const w = await setup("MD1");
    await w.check("2026-10-27");
    const before = await w.as((tx) => getGoCardlessStatus(tx));
    await w.as((tx) => tx.query("update gocardless_settings set creditor_id = null"));
    gc.tokens.delete(FIRST);
    gc.tokens.set(SECOND, "CR1");
    expect((await w.check("2026-10-28")).error).toContain("refused the access token");
    gc.payouts.push({ id: "PO1", amount: 11385, deducted_fees: 115, currency: "NZD", status: "paid", arrival_date: "2026-11-05", reference: "PO1", payout_type: "merchant", created_at: new Date(Date.now() + 1000).toISOString() });
    // Another account's token, or the other environment, is refused and changes nothing (its creditor was never kept here).
    await expect(connectGoCardless(w.organisation, actor(), { token: OTHER, environment: "sandbox" })).rejects.toThrow("different GoCardless account");
    await expect(connectGoCardless(w.organisation, actor(), { token: SECOND, environment: "live" })).rejects.toThrow("connected to a sandbox account");
    const replaced = await connectGoCardless(w.organisation, actor(), { token: SECOND, environment: "sandbox" });
    expect(replaced).toMatchObject({ connected: true, enabled: true, clearingAccountCode: "1070", connectedAt: before.connectedAt, lastCheckStatus: null });
    await expect(connectGoCardless(w.organisation, actor(), { token: OTHER, environment: "sandbox" })).rejects.toThrow("different GoCardless account");
    gc.payments[0].status = "confirmed";
    expect(await w.check("2026-11-05")).toMatchObject({ recorded: 1, payouts: 1, error: null });
    expect(await w.check("2026-11-05")).toMatchObject({ recorded: 0, payouts: 0 });
    await w.as((tx) => disconnectGoCardless(tx));
  });

  it("GC13: two organisations with the same invoice number on one GoCardless account each collect their own", async () => {
    const one = await setup("MD1");
    const two = await setup("MD2");
    expect(one.invoiceId).toBe(two.invoiceId);
    expect(await one.check("2026-10-27")).toMatchObject({ collected: 1 });
    expect(await two.check("2026-10-27")).toMatchObject({ collected: 1, error: null });
    expect(one.statuses()).toEqual([[11500, "pending_submission"]]);
    expect(two.statuses()).toEqual([[11500, "pending_submission"]]);
    expect(gc.payments.map((payment) => payment.metadata.tohyee_organisation)).toEqual([one.org, two.org]);
  });

  it("GC13: a collection asked for under the old key, its answer lost, is kept and not asked for twice", async () => {
    const w = await setup("MD1");
    const old = (overrides: Partial<Payment> = {}): Payment => ({ id: "PM1", creditor: "CR1", amount: 11500, currency: "NZD", charge_date: "2026-10-30", status: "confirmed", links: { mandate: "MD1" }, metadata: { tohyee_invoice: w.invoiceId }, key: `tohyee-invoice-${w.invoiceId}-0`, ...overrides });
    gc.payments.push(old());
    expect(await w.check("2026-10-30")).toMatchObject({ collected: 1, error: null });
    expect(await w.check("2026-10-30")).toMatchObject({ collected: 0, recorded: 1 });
    expect(gc.payments).toHaveLength(1);
    expect(await w.as((tx) => listPayments(tx, w.invoiceId))).toMatchObject([{ amount: "115.00" }]);
  });

  it("GC13: a different amount collected is said until it's put right, whatever the status does", async () => {
    const w = await setup("MD1");
    await w.check("2026-10-27");
    gc.payments[0].status = "confirmed";
    expect(await w.check("2026-10-30")).toMatchObject({ recorded: 1, error: null });
    const notice = async () => (await w.directDebit()).collections[0].notice;
    expect(await notice()).toBeNull();
    // 115.00 was recorded; GoCardless now says 120.00, and in the same answer that it's paid out.
    gc.payments[0].amount = 12000;
    gc.payments[0].status = "paid_out";
    const asked = "GoCardless collected 120.00, but 115.00 was recorded here. Correct the payment by hand.";
    await w.check("2026-10-30");
    expect(await notice()).toBe(asked);
    await w.check("2026-10-30");
    expect(await notice()).toBe(asked);
    const [recorded] = await w.as((tx) => listPayments(tx, w.invoiceId));
    await w.as((tx) => voidPayment(tx, w.invoiceId, recorded.id, { idempotencyKey: key("void"), voidDate: "2026-10-30" }));
    await w.check("2026-10-30");
    expect(await notice()).toContain("The 115.00 recorded here was voided, so record 120.00 by hand");
    await w.as((tx) => recordPayment(tx, w.invoiceId, { idempotencyKey: key("right"), paymentDate: "2026-10-30", amount: "120.00", bankAccountCode: "1070" }));
    await w.check("2026-10-30");
    expect(await notice()).toBeNull();
    // Reversed later: the payment recorded by hand is a person's to void.
    gc.payments[0].status = "charged_back";
    expect(await w.check("2026-10-30")).toMatchObject({ failed: 1, error: null });
    expect((await w.directDebit()).collections[0]).toMatchObject({ status: "failed", notice: expect.stringContaining("void that too") });
  });

  it("GC13: another organisation's payment kept by mistake before is let go, never recorded or cancelled", async () => {
    const w = await setup("MD1");
    gc.payments.push({ id: "PM1", creditor: "CR1", amount: 9900, currency: "NZD", charge_date: "2026-10-30", status: "confirmed", links: { mandate: "MD9" }, metadata: { tohyee_invoice: w.invoiceId }, key: "old" });
    await w.as((tx) =>
      tx.query("insert into gocardless_collections (invoice_id, authority_id, provider_payment_id, amount, status, provider_status) select $1, id, 'PM1', 115, 'scheduled', 'pending_submission' from gocardless_authorities", [w.invoiceId]),
    );
    expect(await w.check("2026-10-30")).toMatchObject({ recorded: 0, collected: 0, error: null });
    expect(await w.as((tx) => listPayments(tx, w.invoiceId))).toHaveLength(0);
    expect(await w.directDebit()).toMatchObject({ canRetry: true, collections: [{ status: "cancelled", notice: expect.stringContaining("isn't this invoice's (it's on another authority)") }] });
    expect(gc.payments[0].status).toBe("confirmed");
  });
});
