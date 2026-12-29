import { afterAll, beforeAll, expect, it } from "vitest";
import { getAiApprovalSettings, listAiActionRequests, requestAiAction, saveAiApprovalSettings } from "@/lib/ai/action-approvals";
import { AI_TOOLS } from "@/lib/ai/catalogue";
import { mcpServerFor } from "@/lib/ai/mcp-server";
import { isDestructiveTool } from "@/lib/ai/tool-names";
import { type AiTokenIdentity, authenticateAiToken, createAiToken } from "@/lib/ai/tokens";
import { setMarketingEnabled } from "@/lib/organisations/marketing-switch";
import type { SessionUser } from "@/lib/auth/sessions";
import { createBankAccount, listBankAccounts, listStatementLines } from "@/lib/bank/accounts";
import { importStatementFile } from "@/lib/bank/imports";
import { createBankTransaction, createTransfer } from "@/lib/bank/transactions";
import { approveExpenseClaim, createExpenseClaim, recordExpenseClaimPayment, submitExpenseClaim } from "@/lib/expense-claims/service";
import { createFixedAssetType } from "@/lib/fixed-assets/service";
import { updateOrganisationSettings } from "@/lib/organisation-settings/update";
import { recordPaymentBatch } from "@/lib/payments/batches";
import { createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, key, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "ai-action-records";
type Json = Record<string, unknown>;

/**
 * Destructive tools on the CRM, farm, workshop, Spreading and Analytics
 * screens: most are run by those screens' own tests, and one whose preview
 * named nothing would be refused (the last test here).
 */
const CHECKED_ELSEWHERE = new Set([
  "archive_crm_person",
  "delete_analytics_dashboard",
  "remove_dairy_assessment",
  "remove_dairy_visit",
  "remove_dairy_visit_ready_item",
  "remove_herd_test",
  "remove_workshop_batch",
  "remove_workshop_cost_split",
  "remove_workshop_job",
  "remove_workshop_rate",
  "undo_workshop_stage",
  "undo_mob_event",
  "void_livestock_movement",
  "remove_spreading_item",
  "undo_spreading_accrual_arrived",
  "undo_spreading_month",
  // The AI's own unposted draft: it goes without a confirmation, so it's never held.
  "discard_own_draft_journal",
]);

/** What a person sees before approving an AI's void, delete or roll-back (AIH2, AIH7). Made-up figures. */
describeWithDatabase("an AI's request names what it acts on", () => {
  let server: TestServer;
  let owner: SessionUser;
  let identity: AiTokenIdentity;
  const as = <T>(work: Parameters<typeof inOrganisation<T>>[2]) => inOrganisation(ORG, { userId: owner.id, email: owner.email }, work);
  const call = async (name: string, args: Json): Promise<Json> => {
    const answer = await mcpServerFor(identity).callTool(name, args);
    const text = (answer.content[0] as { text: string }).text;
    if (answer.isError) throw new Error(`${name}: ${text}`);
    return JSON.parse(text) as Json;
  };
  const idOf = (answer: Json, name: string) => String((answer[name] as Json).id);
  const line = (unitPrice: string) => [{ description: "Pendant", quantity: "1", unitPrice, accountCode: "4000" }];
  const cost = (unitPrice: string) => [{ description: "Clay", quantity: "1", unitPrice, accountCode: "6010" }];
  let contactId = "";
  const requests = new Map<string, { args: Json; names: string[] }>();

  const invoice = async (amount: string, approve = true) => {
    const id = idOf(await call("create_draft_invoice", { idempotencyKey: key("i"), contactId, invoiceDate: "2026-06-01", dueDate: "2026-06-20", amountsMode: "no_tax", lines: line(amount) }), "invoice");
    if (approve) await call("approve_invoice", { invoiceId: id, idempotencyKey: key("a") });
    return id;
  };
  let bills = 0;
  const bill = async (amount: string, approve = true) => {
    bills += 1;
    const made = await call("create_draft_bill", { idempotencyKey: key("b"), contactId, billDate: "2026-06-01", dueDate: "2026-06-20", supplierInvoiceNumber: `K-${bills}`, amountsMode: "no_tax", lines: cost(amount) });
    const id = idOf(made, "bill");
    if (approve) await call("approve_bill", { billId: id, idempotencyKey: key("a") });
    return id;
  };
  const creditNote = async (amount: string, approve = true) => {
    const id = idOf(await call("create_credit_note", { idempotencyKey: key("cn"), contactId, creditNoteDate: "2026-06-02", amountsMode: "no_tax", lines: line(amount) }), "creditNote");
    if (approve) await call("approve_credit_note", { creditNoteId: id, idempotencyKey: key("a") });
    return id;
  };
  const supplierCreditNote = async (amount: string, approve = true) => {
    bills += 1;
    const made = await call("create_supplier_credit_note", { idempotencyKey: key("scn"), contactId, creditNoteDate: "2026-06-02", supplierCreditNoteNumber: `S-${bills}`, amountsMode: "no_tax", lines: cost(amount) });
    const id = String(((made.supplierCreditNote ?? made.creditNote) as Json).id);
    if (approve) await call("approve_supplier_credit_note", { creditNoteId: id, idempotencyKey: key("a") });
    return id;
  };
  const one = async (sql: string, values: unknown[] = []) => String((await as((tx) => tx.query<{ id: string }>(sql, values))).rows[0].id);
  const journal = async (reference: string) => {
    await call("post_journal", { postingDate: "2026-06-10", reference, lines: [{ accountCode: "6010", debitAmount: "40.00" }, { accountCode: "3000", creditAmount: "40.00" }], idempotencyKey: key("j") });
    return one("select id::text from ledger_journals where reference = $1", [reference]);
  };

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("owner@action-records.nz", { serverAdmin: true });
    await createTestOrganisation(owner, ORG);
    const credential = await createAiToken({ user: owner, sessionId: "test" }, ORG, { name: "Claude", accessLevel: "full", role: "owner", confirmFullAccess: true });
    identity = (await authenticateAiToken(credential.token))!;
    contactId = idOf(await call("create_contact", { idempotencyKey: key("k"), name: "Aroha Made-up", isCustomer: true, isSupplier: true }), "contact");
    const voidDate = "2026-06-25";
    const add = (tool: string, args: Json, ...names: string[]) => requests.set(tool, { args, names });

    // Sales.
    add("void_invoice", { invoiceId: await invoice("101.00"), voidDate }, "Aroha Made-up", "101.00");
    add("delete_draft_invoice", { invoiceId: await invoice("102.00", false) }, "Aroha Made-up", "102.00");
    const paid = await invoice("103.00");
    await call("record_invoice_payment", { invoiceId: paid, paymentDate: "2026-06-05", amount: "103.00", bankAccountCode: "1000", idempotencyKey: key("p") });
    add("void_invoice_payment", { invoiceId: paid, paymentId: await one("select id::text from customer_payments where invoice_id = $1", [paid]), voidDate }, "Aroha Made-up", "103.00", "5 Jun 2026");
    const over = await invoice("50.00");
    await call("record_invoice_payment", { invoiceId: over, paymentDate: "2026-06-06", amount: "90.00", bankAccountCode: "1000", idempotencyKey: key("p") });
    const overpayment = await one("select id::text from customer_payments where invoice_id = $1", [over]);
    const other = await invoice("60.00");
    await call("apply_overpayment", { paymentId: overpayment, applicationDate: "2026-06-07", applications: [{ invoiceId: other, amount: "11.00" }], idempotencyKey: key("ap") });
    await call("refund_overpayment", { paymentId: overpayment, refundDate: "2026-06-08", amount: "12.00", bankAccountCode: "1000", idempotencyKey: key("r") });
    add("remove_overpayment_application", { paymentId: overpayment, applicationId: await one("select id::text from customer_overpayment_applications where payment_id = $1", [overpayment]), removalDate: voidDate }, "Aroha Made-up", "11.00", "7 Jun 2026");
    add("void_overpayment_refund", { paymentId: overpayment, refundId: await one("select id::text from customer_overpayment_refunds where payment_id = $1", [overpayment]), voidDate }, "Aroha Made-up", "12.00", "8 Jun 2026");
    const batchInvoices = [await invoice("21.00"), await invoice("22.00")];
    const batch = await as((tx) => recordPaymentBatch(tx, "customer", { idempotencyKey: key("batch"), paymentDate: "2026-06-09", amount: "43.00", bankAccountCode: "1000", documents: [{ id: batchInvoices[0], amount: "21.00" }, { id: batchInvoices[1], amount: "22.00" }] }));
    add("void_payment_batch", { kind: "customer", batchId: batch.batch.id, voidDate }, "Aroha Made-up", "43.00", "9 Jun 2026");
    add("void_credit_note", { creditNoteId: await creditNote("31.00"), voidDate }, "Aroha Made-up", "31.00");
    add("delete_draft_credit_note", { creditNoteId: await creditNote("32.00", false) }, "Aroha Made-up", "32.00");
    const credit = await creditNote("33.00");
    await call("apply_credit_note", { creditNoteId: credit, applicationDate: "2026-06-11", applications: [{ invoiceId: other, amount: "13.00" }], idempotencyKey: key("ac") });
    await call("refund_credit_note", { creditNoteId: credit, refundDate: "2026-06-12", amount: "14.00", bankAccountCode: "1000", idempotencyKey: key("rc") });
    add("remove_credit_note_application", { creditNoteId: credit, applicationId: await one("select id::text from sales_credit_note_applications where credit_note_id = $1", [credit]), removalDate: voidDate }, "Aroha Made-up", "13.00", "11 Jun 2026");
    add("void_credit_note_refund", { creditNoteId: credit, refundId: await one("select id::text from sales_credit_note_refunds where credit_note_id = $1", [credit]), voidDate }, "Aroha Made-up", "14.00", "12 Jun 2026");
    add("delete_draft_quote", { quoteId: idOf(await call("create_quote", { idempotencyKey: key("q"), contactId, quoteDate: "2026-06-02", amountsMode: "no_tax", lines: line("34.00") }), "quote") }, "Aroha Made-up", "34.00");
    add("delete_draft_sales_order", { salesOrderId: idOf(await call("create_sales_order", { idempotencyKey: key("so"), contactId, orderDate: "2026-06-02", amountsMode: "no_tax", lines: line("35.00") }), "salesOrder") }, "Aroha Made-up", "35.00");

    // Purchases.
    add("void_bill", { billId: await bill("201.00"), voidDate }, "Aroha Made-up", "201.00");
    add("delete_draft_bill", { billId: await bill("202.00", false) }, "Aroha Made-up", "202.00");
    const paidBill = await bill("203.00");
    await call("record_bill_payment", { billId: paidBill, paymentDate: "2026-06-13", amount: "203.00", bankAccountCode: "1000", idempotencyKey: key("p") });
    add("void_bill_payment", { billId: paidBill, paymentId: await one("select id::text from supplier_payments where bill_id = $1", [paidBill]), voidDate }, "Aroha Made-up", "203.00", "13 Jun 2026");
    add("void_supplier_credit_note", { creditNoteId: await supplierCreditNote("41.00"), voidDate }, "Aroha Made-up", "41.00");
    add("delete_draft_supplier_credit_note", { creditNoteId: await supplierCreditNote("42.00", false) }, "Aroha Made-up", "42.00");
    const supplierCredit = await supplierCreditNote("43.00");
    const owing = await bill("204.00");
    await call("apply_supplier_credit_note", { creditNoteId: supplierCredit, applicationDate: "2026-06-14", applications: [{ billId: owing, amount: "15.00" }], idempotencyKey: key("as") });
    await call("refund_supplier_credit_note", { creditNoteId: supplierCredit, refundDate: "2026-06-15", amount: "16.00", bankAccountCode: "1000", idempotencyKey: key("rs") });
    add("remove_supplier_credit_note_application", { creditNoteId: supplierCredit, applicationId: await one("select id::text from supplier_credit_note_applications where credit_note_id = $1", [supplierCredit]), removalDate: voidDate }, "Aroha Made-up", "15.00", "14 Jun 2026");
    add("void_supplier_credit_note_refund", { creditNoteId: supplierCredit, refundId: await one("select id::text from supplier_credit_note_refunds where credit_note_id = $1", [supplierCredit]), voidDate }, "Aroha Made-up", "16.00", "15 Jun 2026");
    add("delete_draft_purchase_order", { purchaseOrderId: idOf(await call("create_purchase_order", { idempotencyKey: key("po"), contactId, orderDate: "2026-06-02", amountsMode: "no_tax", lines: cost("44.00") }), "purchaseOrder") }, "Aroha Made-up", "44.00");

    // Expense claims.
    const claim = async (description: string, supplierName: string, amount: string, approve = true) => {
      const { claim: made } = await as((tx) =>
        createExpenseClaim(tx, { idempotencyKey: key("ec"), description, receipts: [{ receiptDate: "2026-06-03", supplierName, description, accountCode: "6180", taxCode: null, amount }] }),
      );
      if (approve) {
        await as((tx) => submitExpenseClaim(tx, made.id));
        await as((tx) => approveExpenseClaim(tx, "owner", made.id, { idempotencyKey: key("a"), claimDate: "2026-06-10" }));
      }
      return made.id;
    };
    add("delete_draft_expense_claim", { claimId: await claim("Parking at the market", "Car park", "8.00", false) }, "Parking at the market", "8.00");
    add("void_expense_claim", { claimId: await claim("Tolls", "Toll road", "9.00"), voidDate }, "Tolls", "9.00");
    const paidClaim = await claim("Stall hire", "Farmers market", "10.00");
    const claimPayment = await as((tx) => recordExpenseClaimPayment(tx, "owner", paidClaim, { idempotencyKey: key("ecp"), paymentDate: "2026-06-15", amount: "10.00", bankAccountCode: "1000" }));
    add("void_expense_claim_payment", { claimId: paidClaim, paymentId: claimPayment.claim.payments[0].id, voidDate }, "Stall hire", "10.00", "15 Jun 2026");

    // Bank.
    await as((tx) => createBankAccount(tx, { code: "1010", name: "Savings account", accountType: "bank" }));
    const bank = (await as((tx) => listBankAccounts(tx))).find((account) => account.code === "1000")!;
    const spend = (date: string, amount: string) =>
      as((tx) => createBankTransaction(tx, { idempotencyKey: key("spend"), kind: "spend", accountId: bank.id, contactId, date, amountsMode: "no_tax", lines: [{ description: "Clay", accountCode: "6010", amount }] }));
    add("void_bank_transaction", { bankTransactionId: (await spend("2026-06-16", "51.00")).bankTransaction.id, voidDate }, "Aroha Made-up", "51.00", "16 Jun 2026");
    add("recode_bank_transactions", { bankTransactionIds: [(await spend("2026-06-17", "52.00")).bankTransaction.id], change: { accountCode: "6120" } }, "52.00");
    add("void_bank_transfer", { transferId: (await as((tx) => createTransfer(tx, { idempotencyKey: key("t"), fromAccountCode: "1000", toAccountCode: "1010", date: "2026-06-18", amount: "53.00" }))).transfer.id, voidDate }, "53.00", "18 Jun 2026", "1010");
    const rule = await call("create_bank_rule", { name: "Fuel stops", direction: "out", conditions: [{ field: "any", operator: "contains", text: "fuel" }], contactMode: "chosen", contactId, lines: [{ accountCode: "6120", taxCode: "GST", percentage: "100" }] });
    add("delete_bank_rule", { ruleId: idOf(rule, "rule") }, "Fuel stops");
    const csv = "Date,Amount,Payee\n19/06/2026,-61.00,Corner fuel stop\n20/06/2026,-62.00,Clay shop\n21/06/2026,-63.00,Kiln repairs\n22/06/2026,-64.00,Glaze shop\n";
    await as((tx) => importStatementFile(tx, bank.id, { idempotencyKey: key("i"), fileName: "s.csv", fileBase64: Buffer.from(csv).toString("base64") }));
    const statement = (await as((tx) => listStatementLines(tx, bank.id, { status: "all", limit: 50 }))).lines;
    const lineOf = (amount: string) => statement.find((entry) => entry.amount === amount)!.id;
    add("exclude_statement_line", { lineId: lineOf("-61.00"), excluded: true }, "-61.00", "Corner fuel stop", "19 Jun 2026");
    const proposal = await call("propose_bank_coding", { accountId: bank.id, rows: [{ lineId: lineOf("-62.00"), contactId, accountCode: "6010", rationale: "Clay", confidence: "0.9" }], idempotencyKey: key("prop") });
    add("reject_bank_coding_rows", { proposalId: proposal.proposalId, rows: [String((proposal.rows as Json[])[0].id ?? (proposal.rows as Json[])[0].rowId)], reason: "Not clay" }, "-62.00", "Clay shop", "20 Jun 2026");
    for (const amount of ["-63.00", "-64.00"]) {
      await call("create_and_match", { lineId: lineOf(amount), contactId, amountsMode: "no_tax", lines: [{ description: "Studio", accountCode: "6010", amount: amount.slice(1) }], gstEvidence: "no_gst_supply", idempotencyKey: key("cm") });
    }
    add("unmatch_bank_lines", { lineIds: [lineOf("-63.00")] }, "-63.00", "Kiln repairs");
    add("remove_and_redo_bank_lines", { lineIds: [lineOf("-64.00")] }, "-64.00", "Glaze shop");

    // Journals and the lock date.
    add("void_journals", { journalIds: [await journal("Made-up accrual")], reason: "Twice" }, "Made-up accrual");
    add("correct_journal", { journalId: await journal("Made-up freight"), lines: [{ accountCode: "6010", debitAmount: "45.00" }, { accountCode: "3000", creditAmount: "45.00" }] }, "Made-up freight", "45.00");
    const drafted = await call("create_draft_journal", { idempotencyKey: key("dj"), postingDate: "2026-06-10", reference: "Drafted by AI", lines: [{ accountCode: "6010", debitAmount: "46.00" }, { accountCode: "3000", creditAmount: "46.00" }] });
    const draftId = String(((drafted.draft ?? drafted.journal ?? drafted) as Json).id ?? drafted.draftId);
    await call("post_draft_journal", { draftId, idempotencyKey: key("pd") });
    add("void_own_journal", { journalId: await one("select id::text from ledger_journals where reference = 'Drafted by AI'") }, "Drafted by AI");
    add("set_lock_date", { lockDate: "2025-03-31", reason: "Year filed" }, "no lock date → 31 Mar 2025");

    // Fixed assets and budgets.
    const type = (await as((tx) => createFixedAssetType(tx, { idempotencyKey: key("type"), name: "Equipment", assetAccountCode: "1620", accumulatedDepreciationAccountCode: "1630", depreciationExpenseAccountCode: "6300", method: "dv", rate: "50" }))).type;
    const asset = async (name: string) => idOf(await call("register_fixed_asset", { name, typeId: type.id, purchaseDate: "2026-04-10", cost: "2000.00", idempotencyKey: key("fa") }), "asset");
    const kiln = await asset("Kiln");
    await call("run_depreciation", { periodEnd: "2026-04-30", idempotencyKey: key("run") });
    add("roll_back_depreciation_run", { runId: await one("select id::text from fixed_asset_depreciation_runs order by id desc limit 1") }, "30 Apr 2026");
    add("dispose_fixed_asset", { assetId: kiln, disposalDate: "2026-06-24", proceeds: "1500.00", proceedsAccountCode: "4000" }, "Kiln", "1500.00", "24 Jun 2026");
    const old = await asset("Old wheel");
    const disposal = { assetId: old, disposalDate: "2026-06-24", proceeds: "0.00" };
    const first = await call("dispose_fixed_asset", disposal);
    await call("dispose_fixed_asset", { ...disposal, confirmHash: first.confirmHash, idempotencyKey: key("disp") });
    add("undo_fixed_asset_disposal", { assetId: old }, "Old wheel");
    const draftAsset = await asset("Spare shelf");
    add("archive_fixed_asset", { assetId: draftAsset }, "Spare shelf");
    add("archive_budget", { budgetId: idOf(await call("create_budget", { name: "Plan FY27", idempotencyKey: key("bud") }), "budget"), archived: true }, "Plan FY27");
    await as((tx) => updateOrganisationSettings(tx, { advancedFeatures: true }));
    const setup = await call("create_custom_field_section", { record: "contact", name: "Pet details", idempotencyKey: key("sec") });
    add("delete_custom_field_section", { sectionId: (setup.sections as Json[]).find((entry) => entry.name === "Pet details")!.id }, "Pet details");
    await as((tx) => setMarketingEnabled(tx, true));
    const paws = (await call("create_marketing_ad", { name: "Paw story", channel: "tiktok", idempotencyKey: key("paw") })).ad as Json;
    add("discard_marketing_ad", { adId: paws.adId }, "Paw story");
    await as((tx) => saveAiApprovalSettings(tx, { required: true }));
  }, 300_000);
  afterAll(async () => {
    await server?.teardown();
  });

  it("AIH7: every void, delete and roll-back names its record and what was asked", async () => {
    const without: string[] = [];
    for (const tool of AI_TOOLS.filter((entry) => isDestructiveTool(entry.name))) {
      const request = requests.get(tool.name);
      if (!request) {
        if (!CHECKED_ELSEWHERE.has(tool.name)) without.push(tool.name);
        continue;
      }
      const first = await call(tool.name, request.args);
      const hash = first.confirmHash ? { confirmHash: first.confirmHash } : { previewHash: first.previewHash };
      const held = await call(tool.name, { ...request.args, ...hash, idempotencyKey: key("ask") });
      expect(held, tool.name).toMatchObject({ waitingForApproval: true });
      const { waiting } = await as((tx) => listAiActionRequests(tx));
      const shown = waiting.find((entry) => entry.id === held.requestId)!;
      const record = shown.record.map((entry) => `${entry.label}: ${entry.value}`).join("\n");
      for (const name of request.names) expect(record, tool.name).toContain(name);
      expect(shown.asked.length, tool.name).toBeGreaterThanOrEqual(Object.keys(request.args).length);
      expect(JSON.stringify(shown.asked), tool.name).not.toMatch(/hash|idempotency/i);
    }
    // Every destructive tool is checked here or listed as checked elsewhere.
    expect(without).toEqual([]);
  });

  it("AIH7: the lock date shows where it goes from and to, and unlocking says so", async () => {
    const ask = async (args: Json) => {
      const first = await call("set_lock_date", args);
      const held = await call("set_lock_date", { ...args, confirmHash: first.confirmHash, idempotencyKey: key("ld") });
      return (await as((tx) => listAiActionRequests(tx))).waiting.find((entry) => entry.id === held.requestId)!;
    };
    await as((tx) => tx.query("update accounting_period_controls set lock_date = '2026-05-31'"));
    const unlock = await ask({ lockDate: null, reason: "Tidy up" });
    expect(unlock.record).toEqual([{ label: "Lock date", value: "31 May 2026 → no lock date, so every period is unlocked" }]);
    expect(unlock.asked).toHaveLength(2);
    expect(unlock.asked).toEqual(expect.arrayContaining([{ label: "Lock date", value: "none" }, { label: "Reason", value: "Tidy up" }]));
    expect((await ask({ lockDate: "2027-03-31", reason: "Next year" })).record).toEqual([{ label: "Lock date", value: "31 May 2026 → 31 Mar 2027" }]);
  });

  it("AIH7: a request that names nothing isn't left for a person", async () => {
    expect((await as((tx) => getAiApprovalSettings(tx))).required).toBe(true);
    const ask = (preview: unknown) =>
      as((tx) => requestAiAction(tx, { toolName: "void_bill", title: "Void a bill", args: { billId: "1", confirmHash: "x" }, preview, tokenId: identity.tokenId, source: "ai-1", via: "AI" }));
    for (const preview of [{}, { actsOn: {} }, null, { actsOn: { id: null } }]) await expect(ask(preview)).rejects.toThrow("can't show a person what this acts on");
  });
});
