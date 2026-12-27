import { afterAll, beforeAll, expect, it } from "vitest";
import type { SessionUser } from "@/lib/auth/sessions";
import { recordSupplierPayment, voidSupplierPayment } from "@/lib/bills/payments";
import { billSecondHand, setBillSecondHand } from "@/lib/bills/second-hand";
import { approveBill, createBill, updateBill } from "@/lib/bills/service";
import { createContact } from "@/lib/contacts/service";
import type { OrgTx } from "@/lib/db/org-transaction";
import { recordPayment } from "@/lib/invoices/payments";
import { approveInvoice, createInvoice } from "@/lib/invoices/service";
import { getJournal } from "@/lib/ledger/journals";
import { updateOrganisationSettings } from "@/lib/organisation-settings/update";
import { periodChecklist } from "@/lib/period-close/period-close";
import { answerGstGaps, calculateGstReturn, fileGstReturn, getGstReturn, IRD_NOTE_OLD_PURCHASE } from "@/lib/reports/gst-return";
import type { GstBasis } from "@/lib/tax/categories";
import { createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, key, startTestServer, type TestServer } from "../helpers/test-server";

type Period = { periodStart: string; periodEnd: string };
const FEB_MAR: Period = { periodStart: "2026-02-01", periodEnd: "2026-03-31" };
const APR_MAY: Period = { periodStart: "2026-04-01", periodEnd: "2026-05-31" };
const JUN_JUL: Period = { periodStart: "2026-06-01", periodEnd: "2026-07-31" };
const AUG_SEP: Period = { periodStart: "2026-08-01", periodEnd: "2026-09-30" };
const OCT_NOV: Period = { periodStart: "2026-10-01", periodEnd: "2026-11-30" };

/** LG8-LG13, G23-G25, NR9 and SHG1-SHG6 in docs/ACCOUNTING-EXAMPLES.md. */
describeWithDatabase("the edges of the GST return", () => {
  let server: TestServer;
  let owner: SessionUser;
  let organisations = 0;

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("gst-edges@example.com", { serverAdmin: true });
  });
  afterAll(async () => {
    await server?.teardown();
  });

  async function setup(basis: GstBasis = "invoice") {
    organisations += 1;
    const org = `gst-edges-${organisations}-co`;
    await createTestOrganisation(owner, org);
    const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(org, { userId: owner.id, email: owner.email }, work);
    const setBasis = (gstBasis: GstBasis) => as((tx) => updateOrganisationSettings(tx, { gstBasis }));
    await setBasis(basis);
    const contact = async (name: string, fields: Record<string, unknown>) => (await as((tx) => createContact(tx, { idempotencyKey: key("c"), name, ...fields }))).contact;
    const koru = await contact("Koru Ltd", { isCustomer: true });
    const paw = await contact("Paw Supplies", { isSupplier: true });
    const line = (unitPrice: string, accountCode: string) => ({ description: "Goods", quantity: "1", unitPrice, accountCode, taxCode: "GST" });
    /** `total` includes GST. */
    const invoice = (invoiceDate: string, total: string) =>
      as(async (tx) => {
        const draft = await createInvoice(tx, { idempotencyKey: key("i"), contactId: koru.id, invoiceDate, dueDate: "2027-12-31", amountsMode: "inclusive", lines: [line(total, "4000")] });
        return (await approveInvoice(tx, draft.invoice.id, { idempotencyKey: key("a") })).invoice;
      });
    let bills = 0;
    const draftBill = (billDate: string, total: string, contactId = paw.id) =>
      as(async (tx) => {
        bills += 1;
        return (await createBill(tx, { idempotencyKey: key("b"), contactId, billDate, dueDate: "2027-12-31", supplierInvoiceNumber: `S-${bills}`, amountsMode: "inclusive", lines: [line(total, "6010")] })).bill;
      });
    const approve = (id: string) => as(async (tx) => (await approveBill(tx, id, { idempotencyKey: key("a") })).bill);
    const bill = async (billDate: string, total: string) => approve((await draftBill(billDate, total)).id);
    const receive = (id: string, paymentDate: string, amount: string) =>
      as((tx) => recordPayment(tx, id, { idempotencyKey: key("p"), paymentDate, amount, bankAccountCode: "1000" }));
    const pay = (id: string, paymentDate: string, amount: string) =>
      as((tx) => recordSupplierPayment(tx, id, { idempotencyKey: key("p"), paymentDate, amount, bankAccountCode: "1000" }));
    const calculate = (period: Period, extra: Record<string, unknown> = {}) => as((tx) => calculateGstReturn(tx, { ...period, ...extra }));
    const file = (period: Period, extra: Record<string, unknown> = {}) => as(async (tx) => (await fileGstReturn(tx, { idempotencyKey: key("f"), ...period, ...extra })).gstReturn);
    /** Files the first return on a new basis with the adjustment it suggests. */
    const fileAdjusted = async (period: Period) => {
      const suggestion = (await calculate(period)).basisChange?.suggestion;
      return file(period, { adjustments: suggestion ? [suggestion] : [] });
    };
    const answer = (value: string, ...periods: Period[]) => as((tx) => answerGstGaps(tx, { idempotencyKey: key("g"), answer: value, periods }));
    const gstCheck = async (periodEnd: string) => (await as((tx) => periodChecklist(tx, { periodEnd }))).checks.find((entry) => entry.key === "gst")!;
    return { as, setBasis, contact, invoice, draftBill, approve, bill, receive, pay, calculate, file, fileAdjusted, answer, gstCheck };
  }

  it("LG8, LG9, LG11, LG12: a skipped period is listed, claimed only once it's said to be missed, and only once", async () => {
    const w = await setup();
    await w.file(FEB_MAR);
    await w.bill("2026-05-10", "1150.00");
    await w.file(JUN_JUL);

    const before = await w.calculate(AUG_SEP);
    expect(before.gaps).toEqual([
      expect.objectContaining({ ...APR_MAY, kind: "missing_return", basis: "invoice", entries: 1, salesGst: "0.00", purchasesGst: "150.00", answer: null }),
    ]);
    expect(before.lateClaims).toEqual([]);
    expect(before.boxes.box11).toBe("0.00");
    const warned = await w.gstCheck("2026-07-31");
    expect(warned.status).toBe("warning");
    expect(warned.summary).toContain("1 earlier GST period has no return in Tohyee");
    expect(warned.items.map((item) => item.label)).toEqual(["1 Apr 2026 to 31 May 2026"]);

    await w.answer("missed", APR_MAY);
    expect((await w.gstCheck("2026-07-31")).status).toBe("pass");
    const claimed = await w.calculate(AUG_SEP);
    expect(claimed.boxes).toMatchObject({ box11: "1150.00", box12: "150.00" });
    expect(claimed.lateClaims).toEqual([expect.objectContaining({ from: expect.objectContaining({ gstReturnId: null, ...APR_MAY }), gst: "150.00", included: true })]);
    expect((await w.calculate(AUG_SEP, { excludedLateClaims: [claimed.lateClaims[0].key] })).boxes.box11).toBe("0.00");
    const filed = await w.file(AUG_SEP);
    expect(filed.boxes.box11).toBe("1150.00");
    expect(filed.lines[0].lateFrom).toMatchObject({ gstReturnId: null, ...APR_MAY });

    expect((await w.calculate(OCT_NOV)).lateClaims).toEqual([]);
    await w.bill("2026-05-12", "460.00");
    expect((await w.calculate(OCT_NOV)).boxes.box11).toBe("460.00");

    // LG12: its GST has been returned, so the period can't be filed or called filed elsewhere.
    await expect(w.file(APR_MAY)).rejects.toThrow("already claimed as late in the return for 1 Aug 2026 to 30 Sep 2026");
    await expect(w.answer("filed_elsewhere", APR_MAY)).rejects.toThrow("has to stay as missed");
  });

  it("LG10: GST from before the first return is never claimed on its own; filed elsewhere claims nothing and notices later entries", async () => {
    const w = await setup();
    await w.file(APR_MAY);
    await w.bill("2026-03-20", "1150.00");
    await w.invoice("2026-03-25", "2300.00");
    const listed = await w.calculate(JUN_JUL);
    expect(listed.gaps).toEqual([expect.objectContaining({ ...FEB_MAR, kind: "before_first", entries: 2, salesGst: "300.00", purchasesGst: "150.00", answer: null })]);
    expect(listed.boxes).toMatchObject({ box5: "0.00", box11: "0.00" });
    expect((await w.gstCheck("2026-05-31")).status).toBe("warning");

    await w.answer("filed_elsewhere", FEB_MAR);
    const elsewhere = await w.calculate(JUN_JUL);
    expect(elsewhere.boxes).toMatchObject({ box5: "0.00", box11: "0.00" });
    expect(elsewhere.gaps[0]).toMatchObject({ answer: "filed_elsewhere", changedSinceAnswered: false });
    expect((await w.gstCheck("2026-05-31")).status).toBe("pass");
    await expect(w.file(FEB_MAR)).rejects.toThrow("marked as filed outside Tohyee");

    await w.bill("2026-03-28", "230.00");
    expect((await w.calculate(JUN_JUL)).gaps[0].changedSinceAnswered).toBe(true);
    expect((await w.gstCheck("2026-05-31")).status).toBe("warning");

    // Taken back and said to be missed: both sides are offered.
    await w.answer("cleared", FEB_MAR);
    expect((await w.calculate(JUN_JUL)).gaps[0].answer).toBeNull();
    await w.answer("missed", FEB_MAR);
    expect((await w.calculate(JUN_JUL)).boxes).toMatchObject({ box5: "2300.00", box11: "1380.00" });

    const kept = await w.as((tx) => tx.query("select 1 from audit_events where event_type = 'gst_gap.answered'"));
    expect(kept.rowCount).toBe(3);
    await expect(w.as((tx) => tx.query("update gst_gap_answers set answer = 'missed'"))).rejects.toThrow("kept as they were given");
    await expect(w.answer("missed", APR_MAY)).rejects.toThrow("has already been filed in Tohyee");
  });

  it("LG13: the 2-year note runs from the earlier of the invoice and payment dates to the start of the period", async () => {
    const noteFor = async (basis: GstBasis, old: Period, now: Period, billDate: string, paid: string | null) => {
      const w = await setup(basis);
      await w.file(old);
      const bill = await w.bill(billDate, "115.00");
      if (paid) await w.pay(bill.id, paid, "115.00");
      const claims = (await w.calculate(now)).lateClaims;
      expect(claims).toHaveLength(1);
      return claims[0].irdNote;
    };
    const APR_SEP = { periodStart: "2026-04-01", periodEnd: "2026-09-30" };
    expect(await noteFor("invoice", { periodStart: "2024-07-01", periodEnd: "2024-07-31" }, APR_SEP, "2024-07-10", null)).toBeNull();
    expect(await noteFor("payments", { periodStart: "2024-08-01", periodEnd: "2024-08-31" }, JUN_JUL, "2024-01-15", "2024-08-15")).toBe(IRD_NOTE_OLD_PURCHASE);
    // Exactly 2 years before 1 Jun 2026 isn't more than 2 years; the day before is.
    expect(await noteFor("invoice", { periodStart: "2024-06-01", periodEnd: "2024-06-30" }, JUN_JUL, "2024-06-01", null)).toBeNull();
    expect(await noteFor("invoice", { periodStart: "2024-05-01", periodEnd: "2024-05-31" }, JUN_JUL, "2024-05-31", null)).toBe(IRD_NOTE_OLD_PURCHASE);
  });

  it("G23: invoice to payments: a document entered after the first new return counts when it's paid, once", async () => {
    const w = await setup("invoice");
    const known = await w.bill("2026-03-10", "2300.00");
    const oldReturn = await w.file(FEB_MAR);
    await w.setBasis("payments");
    const first = await w.fileAdjusted(APR_MAY);
    expect(first.boxes.box9).toBe("300.00");

    const bill = await w.bill("2026-03-20", "1150.00");
    await w.pay(bill.id, "2026-06-25", "1150.00");
    const sale = await w.invoice("2026-03-20", "3450.00");
    await w.receive(sale.id, "2026-06-26", "3450.00");
    const junJul = await w.calculate(JUN_JUL);
    expect(junJul.lateClaims).toEqual([]);
    expect(junJul.boxes).toMatchObject({ box5: "3450.00", box11: "1150.00" });

    // Paid in part before the change: that part was never adjusted for or counted, so it's a late claim.
    const part = await w.bill("2026-03-21", "920.00");
    await w.pay(part.id, "2026-03-30", "460.00");
    // The same for a payment dated before the change on a bill the adjustment took off in full.
    await w.pay(known.id, "2026-03-31", "230.00");
    const more = await w.calculate(JUN_JUL);
    expect(more.lateClaims.map((claim) => [claim.eventType, claim.amount, claim.included])).toEqual([
      ["supplier_payment", "460.00", true],
      ["supplier_payment", "230.00", true],
    ]);
    expect(more.boxes.box11).toBe("1840.00");
    await w.file(JUN_JUL);
    expect((await w.calculate(AUG_SEP)).lateClaims).toEqual([]);
    // Filed figures never change.
    expect((await w.as((tx) => getGstReturn(tx, oldReturn.id))).boxes).toEqual(oldReturn.boxes);
    expect((await w.as((tx) => getGstReturn(tx, first.id))).boxes).toEqual(first.boxes);
  });

  it("G24: payments to invoice: a document entered after the first new return counts on its date, once", async () => {
    const w = await setup("payments");
    const known = await w.invoice("2026-03-10", "2300.00");
    await w.file(FEB_MAR);
    await w.setBasis("invoice");
    expect((await w.fileAdjusted(APR_MAY)).boxes.box9).toBe("300.00");

    const sale = await w.invoice("2026-03-20", "1150.00");
    await w.receive(sale.id, "2026-06-25", "1150.00");
    const bill = await w.bill("2026-03-21", "460.00");
    await w.pay(bill.id, "2026-03-30", "460.00");
    // Already adjusted for in full, so a payment dated before the change isn't counted again.
    await w.receive(known.id, "2026-03-31", "2300.00");
    const junJul = await w.calculate(JUN_JUL);
    expect(junJul.lateClaims.map((claim) => [claim.eventType, claim.amount])).toEqual([
      ["invoice_approved", "1150.00"],
      ["bill_approved", "460.00"],
    ]);
    expect(junJul.boxes).toMatchObject({ box5: "1150.00", box11: "460.00" });
    await w.file(JUN_JUL);
    expect((await w.calculate(AUG_SEP)).lateClaims).toEqual([]);
  });

  it("G23, G24: hybrid: only the side that changed is looked at on the new basis", async () => {
    const w = await setup("invoice");
    await w.file(FEB_MAR);
    await w.setBasis("hybrid");
    await w.fileAdjusted(APR_MAY);
    await w.invoice("2026-03-20", "1150.00");
    const bill = await w.bill("2026-03-20", "460.00");
    const junJul = await w.calculate(JUN_JUL);
    expect(junJul.boxes).toMatchObject({ box5: "1150.00", box11: "0.00" });
    await w.pay(bill.id, "2026-07-01", "460.00");
    expect((await w.calculate(JUN_JUL)).boxes).toMatchObject({ box5: "1150.00", box11: "460.00" });
  });

  it("G25: without the adjustment in the return, an entry on a document that was there is held, not counted", async () => {
    const w = await setup("invoice");
    const known = await w.bill("2026-03-10", "2300.00");
    await w.file(FEB_MAR);
    await w.setBasis("payments");
    await w.file(APR_MAY); // The suggested 300.00 left out.
    await w.pay(known.id, "2026-03-31", "230.00");
    const junJul = await w.calculate(JUN_JUL);
    expect(junJul.lateClaims).toEqual([expect.objectContaining({ documentId: known.id, included: false, held: expect.stringContaining("It's left out") })]);
    expect(junJul.boxes.box11).toBe("0.00");
    expect((await w.file(JUN_JUL)).lines).toEqual([]);
    // A document entered since couldn't have been in the adjustment, so it's certain.
    const later = await w.bill("2026-03-20", "1150.00");
    await w.pay(later.id, "2026-08-05", "1150.00");
    expect((await w.calculate(AUG_SEP)).boxes.box11).toBe("1150.00");
  });

  it("G25: a period filed after a later one that adjusted for the change isn't adjusted again", async () => {
    const w = await setup("invoice");
    await w.bill("2026-03-10", "2300.00");
    await w.file(FEB_MAR);
    await w.setBasis("payments");
    expect((await w.fileAdjusted(JUN_JUL)).boxes.box9).toBe("300.00");
    expect((await w.calculate(APR_MAY)).basisChange).toBeNull();
    await w.file(APR_MAY);
    const late = await w.bill("2026-03-20", "1150.00");
    await w.pay(late.id, "2026-08-10", "1150.00");
    expect((await w.calculate(AUG_SEP)).boxes.box11).toBe("1150.00");
  });

  it("NR9: the final return suggests GST on what's owed, only where it hasn't counted yet", async () => {
    const finalOn = async (basis: GstBasis) => {
      const w = await setup(basis);
      await w.invoice("2026-03-10", "11500.00");
      const bill = await w.bill("2026-03-12", "2300.00");
      // Paid after the registration ended but inside the period: already in the boxes on the payments basis.
      await w.pay(bill.id, "2026-03-25", "1150.00");
      await w.as((tx) => updateOrganisationSettings(tx, { gstRegistered: true, gstRegisteredUntil: "2026-03-20", acknowledgeAffectedPeriods: true }));
      const last = await w.calculate(FEB_MAR);
      expect(last.adjustments).toEqual([]);
      return { suggestions: last.finalReturn!.suggestions.map((entry) => [entry.box, entry.amount]), boxes: last.boxes };
    };
    expect(await finalOn("payments")).toMatchObject({ suggestions: [["9", "1500.00"], ["13", "150.00"]], boxes: { box5: "0.00", box11: "1150.00", box9: "0.00" } });
    expect(await finalOn("hybrid")).toMatchObject({ suggestions: [["13", "150.00"]], boxes: { box5: "11500.00", box11: "1150.00" } });
    expect(await finalOn("invoice")).toMatchObject({ suggestions: [], boxes: { box5: "11500.00", box11: "2300.00" } });
  });

  it("SHG1-SHG5: second-hand goods count when and as they're paid, on every basis", async () => {
    for (const basis of ["invoice", "payments"] as const) {
      const w = await setup(basis);
      const neighbour = await w.contact("Sam Neighbour", { isSupplier: true });
      const tractor = await w.draftBill("2026-05-15", "23000.00", neighbour.id);
      await w.as((tx) => setBillSecondHand(tx, tractor.id, { secondHandGoods: true, sellerAddress: "1 Farm Rd, Milton", sellerNotRegistered: true }));
      const approved = await w.approve(tractor.id);
      const journal = await w.as((tx) => getJournal(tx, approved.approvalJournalId!));
      expect(journal.lines.map((line) => [line.debitAmount, line.creditAmount])).toEqual([
        ["20000.00", "0.00"],
        ["3000.00", "0.00"],
        ["0.00", "23000.00"],
      ]);
      const first = await w.pay(tractor.id, "2026-05-20", "11500.00");
      const aprMay = await w.calculate(APR_MAY);
      expect(aprMay.boxes).toMatchObject({ box11: "11500.00", box12: "1500.00" });
      await w.file(APR_MAY);
      await w.pay(tractor.id, "2026-06-20", "11500.00");
      const junJul = await w.calculate(JUN_JUL);
      expect(junJul.lateClaims).toEqual([]);
      expect(junJul.boxes).toMatchObject({ box11: "11500.00", box12: "1500.00" });
      // SHG4: voiding a payment takes its share back on the void date.
      await w.as((tx) => voidSupplierPayment(tx, tractor.id, first.payment.id, { idempotencyKey: key("v"), voidDate: "2026-07-01" }));
      expect((await w.calculate(JUN_JUL)).boxes.box11).toBe("0.00");
      await w.pay(tractor.id, "2026-07-02", "11500.00");
      // SHG5: nothing on it is adjusted for when the basis changes.
      await w.setBasis(basis === "invoice" ? "payments" : "invoice");
      const changed = await w.calculate(JUN_JUL);
      expect(changed.basisChange).toMatchObject({ creditorsGst: "0.00", suggestion: null });
      expect(changed.boxes.box11).toBe("11500.00");
    }
  });

  it("SHG6: what a second-hand goods bill needs", async () => {
    const w = await setup();
    const registered = await w.contact("Machinery Co", { isSupplier: true, gstNumber: "123-456-789" });
    const mark = (id: string, extra: Record<string, unknown> = {}) =>
      w.as((tx) => setBillSecondHand(tx, id, { secondHandGoods: true, sellerAddress: "1 Farm Rd", sellerNotRegistered: true, ...extra }));
    await expect(mark((await w.draftBill("2026-05-15", "115.00", registered.id)).id)).rejects.toThrow("has a GST number");
    const draft = await w.draftBill("2026-05-15", "115.00");
    await expect(mark(draft.id, { sellerNotRegistered: false })).rejects.toThrow("Confirm the seller isn't registered");
    await expect(mark(draft.id, { sellerAddress: "" })).rejects.toThrow("sellerAddress");
    expect(await mark(draft.id)).toMatchObject({ secondHandGoods: true, sellerAddress: "1 Farm Rd" });
    // Another supplier is another seller, so the mark comes off.
    const other = await w.contact("Someone Else", { isSupplier: true });
    await w.as((tx) => updateBill(tx, draft.id, { contactId: other.id }));
    expect(await w.as((tx) => billSecondHand(tx, draft.id))).toMatchObject({ secondHandGoods: false, sellerAddress: null });
    await w.approve(draft.id);
    await expect(mark(draft.id)).rejects.toThrow("Only a draft bill");
  });
});
