import { getStatementLine } from "@/lib/bank/accounts";
import { getProposal } from "@/lib/bank/coding-proposals";
import { getBankRule } from "@/lib/bank/rules";
import { getBankTransaction, getTransfer } from "@/lib/bank/transactions";
import { listSupplierPayments } from "@/lib/bills/payments";
import { getBill } from "@/lib/bills/service";
import { getBudgetSummary } from "@/lib/budgets/service";
import { listApplications } from "@/lib/credit-notes/applications";
import { listRefunds } from "@/lib/credit-notes/refunds";
import { getCreditNote } from "@/lib/credit-notes/service";
import { getCustomFieldSetup } from "@/lib/custom-fields/service";
import type { OrgTx } from "@/lib/db/org-transaction";
import { NotFoundError } from "@/lib/errors";
import { getExpenseClaim } from "@/lib/expense-claims/service";
import { getDepreciationRun, previewDisposal } from "@/lib/fixed-assets/runs";
import { getFixedAsset } from "@/lib/fixed-assets/service";
import { formatDate } from "@/lib/format";
import { getOverpayment, listOverpaymentApplications, listOverpaymentRefunds } from "@/lib/invoices/overpayments";
import { listPayments } from "@/lib/invoices/payments";
import { getInvoice } from "@/lib/invoices/service";
import { getPeriodControls } from "@/lib/ledger/period-controls";
import { getPaymentBatch } from "@/lib/payments/batches";
import { listSupplierCreditNoteApplications } from "@/lib/supplier-credit-notes/applications";
import { listSupplierCreditNoteRefunds } from "@/lib/supplier-credit-notes/refunds";
import { getSupplierCreditNote } from "@/lib/supplier-credit-notes/service";
import { requireId } from "@/lib/validation";

/*
 * The record an AI's void, delete or roll-back acts on, as its confirmation
 * and a person's approval show it: enough to recognise it without opening it.
 */

type Args = Record<string, unknown>;

/** Shown whole, unlike a full record, which is cut down to its main fields. */
export class RecordFacts {
  constructor(readonly facts: Record<string, unknown>) {}
}

/** One of a document's payments, refunds or applications, refused when it isn't on that document. */
function one<T extends { id: string }>(entries: T[], idInput: unknown, name: string, what: string): T {
  const id = requireId(idInput, name);
  const found = entries.find((entry) => String(entry.id) === id);
  if (!found) throw new NotFoundError(`That ${what} wasn't found.`);
  return found;
}

export async function invoicePaymentRecord(tx: OrgTx, args: Args) {
  const invoice = await getInvoice(tx, args.invoiceId);
  const payment = one(await listPayments(tx, args.invoiceId), args.paymentId, "paymentId", "payment");
  return new RecordFacts({
    id: invoice.id, invoiceNumber: invoice.invoiceNumber, contactName: invoice.contactName, status: invoice.status, total: invoice.total,
    paymentDate: payment.paymentDate, paymentAmount: payment.amount, currencyCode: payment.currencyCode, bankAccount: payment.bankAccountName, paymentStatus: payment.status,
  });
}

export async function billPaymentRecord(tx: OrgTx, args: Args) {
  const bill = await getBill(tx, args.billId);
  const payment = one(await listSupplierPayments(tx, args.billId), args.paymentId, "paymentId", "payment");
  return new RecordFacts({
    id: bill.id, supplierInvoiceNumber: bill.supplierInvoiceNumber, contactName: bill.contactName, status: bill.status, total: bill.total,
    paymentDate: payment.paymentDate, paymentAmount: payment.amount, currencyCode: payment.currencyCode, bankAccount: payment.bankAccountName, paymentStatus: payment.status,
  });
}

export async function creditNoteApplicationRecord(tx: OrgTx, args: Args) {
  const note = await getCreditNote(tx, args.creditNoteId);
  const applied = one(await listApplications(tx, args.creditNoteId), args.applicationId, "applicationId", "application");
  return new RecordFacts({
    id: note.id, creditNoteNumber: applied.creditNoteNumber, contactName: note.contactName, appliedToInvoice: applied.invoiceNumber,
    applicationDate: applied.applicationDate, amount: applied.amount, currencyCode: applied.currencyCode, status: applied.status,
  });
}

export async function creditNoteRefundRecord(tx: OrgTx, args: Args) {
  const note = await getCreditNote(tx, args.creditNoteId);
  const refund = one(await listRefunds(tx, args.creditNoteId), args.refundId, "refundId", "refund");
  return new RecordFacts({
    id: note.id, creditNoteNumber: refund.creditNoteNumber, contactName: note.contactName,
    refundDate: refund.refundDate, amount: refund.amount, currencyCode: refund.currencyCode, bankAccount: refund.bankAccountName, status: refund.status,
  });
}

export async function supplierCreditNoteApplicationRecord(tx: OrgTx, args: Args) {
  const note = await getSupplierCreditNote(tx, args.creditNoteId);
  const applied = one(await listSupplierCreditNoteApplications(tx, args.creditNoteId), args.applicationId, "applicationId", "application");
  return new RecordFacts({
    id: note.id, supplierCreditNoteNumber: applied.supplierCreditNoteNumber, contactName: note.contactName, appliedToBill: applied.supplierInvoiceNumber,
    applicationDate: applied.applicationDate, amount: applied.amount, currencyCode: applied.currencyCode, status: applied.status,
  });
}

export async function supplierCreditNoteRefundRecord(tx: OrgTx, args: Args) {
  const note = await getSupplierCreditNote(tx, args.creditNoteId);
  const refund = one(await listSupplierCreditNoteRefunds(tx, args.creditNoteId), args.refundId, "refundId", "refund");
  return new RecordFacts({
    id: note.id, supplierCreditNoteNumber: refund.supplierCreditNoteNumber, contactName: note.contactName,
    refundDate: refund.refundDate, amount: refund.amount, currencyCode: refund.currencyCode, bankAccount: refund.bankAccountName, status: refund.status,
  });
}

export async function overpaymentApplicationRecord(tx: OrgTx, args: Args) {
  const payment = await getOverpayment(tx, args.paymentId);
  const applied = one(await listOverpaymentApplications(tx, args.paymentId), args.applicationId, "applicationId", "application");
  return new RecordFacts({
    id: payment.id, contactName: payment.contactName, overpaidInvoice: payment.invoiceNumber, paymentDate: payment.paymentDate, appliedToInvoice: applied.invoiceNumber,
    applicationDate: applied.applicationDate, amount: applied.amount, currencyCode: applied.currencyCode, status: applied.status,
  });
}

export async function overpaymentRefundRecord(tx: OrgTx, args: Args) {
  const payment = await getOverpayment(tx, args.paymentId);
  const refund = one(await listOverpaymentRefunds(tx, args.paymentId), args.refundId, "refundId", "refund");
  return new RecordFacts({
    id: payment.id, contactName: payment.contactName, overpaidInvoice: payment.invoiceNumber, paymentDate: payment.paymentDate,
    refundDate: refund.refundDate, amount: refund.amount, currencyCode: refund.currencyCode, bankAccount: refund.bankAccountName, status: refund.status,
  });
}

export async function paymentBatchRecord(tx: OrgTx, args: Args) {
  const batch = await getPaymentBatch(tx, args.kind === "supplier" ? "supplier" : "customer", args.batchId);
  return new RecordFacts({
    id: batch.id, contactName: batch.contactName, paymentDate: batch.paymentDate, amount: batch.amount, currencyCode: batch.currencyCode,
    bankAccount: batch.bankAccountName, reference: batch.reference, status: batch.status, pays: batch.parts.map((part) => `${part.documentNumber} (${part.amount})`),
  });
}

export async function bankTransactionRecord(tx: OrgTx, args: Args) {
  const transaction = await getBankTransaction(tx, args.bankTransactionId);
  return new RecordFacts({
    id: transaction.id, kind: transaction.kind === "spend" ? "spend money" : "receive money", contactName: transaction.contactName, date: transaction.date, total: transaction.total,
    currencyCode: transaction.currencyCode, bankAccount: `${transaction.accountCode} ${transaction.accountName}`, reference: transaction.reference, status: transaction.status,
  });
}

export async function transferRecord(tx: OrgTx, args: Args) {
  const transfer = await getTransfer(tx, requireId(args.transferId, "transferId"));
  return new RecordFacts({
    id: transfer.id, date: transfer.date, amount: transfer.amount, currencyCode: transfer.currencyCode,
    fromAccount: transfer.fromAccountCode, toAccount: transfer.toAccountCode, reference: transfer.reference, status: transfer.status,
  });
}

export async function bankRuleRecord(tx: OrgTx, args: Args) {
  const rule = await getBankRule(tx, args.ruleId);
  return new RecordFacts({ id: rule.id, name: rule.name, on: rule.isActive, bankAccount: rule.accountCode ?? "all accounts", contactName: rule.contactName, codesTo: rule.lines.map((line) => line.accountCode) });
}

export async function statementLineRecord(tx: OrgTx, args: Args) {
  const line = await getStatementLine(tx, args.lineId);
  return new RecordFacts({ id: line.id, date: line.date, amount: line.amount, currencyCode: line.currencyCode, description: line.description, payee: line.payee, reference: line.reference, status: line.status });
}

export async function proposalRowsRecord(tx: OrgTx, args: Args) {
  const proposal = await getProposal(tx, args.proposalId);
  const wanted = Array.isArray(args.rows) ? args.rows : [];
  const rows = wanted.map((id) => one(proposal.rows, id, "rows", "row"));
  return new RecordFacts({
    id: proposal.id, bankAccount: `${proposal.accountCode} ${proposal.accountName}`, note: proposal.note,
    lines: rows.map((row) => `${formatDate(row.line.date)}, ${row.line.amount}, ${row.line.description} (${row.accountCode}, ${row.state})`),
  });
}

/** From the lock date now to the one asked for. */
export async function lockDateRecord(tx: OrgTx, args: Args) {
  const words = (date: unknown) => (typeof date === "string" && date.trim() ? formatDate(date.trim()) : "no lock date");
  const { lockDate } = await getPeriodControls(tx);
  const unlocks = lockDate !== null && words(args.lockDate) === "no lock date";
  return new RecordFacts({ lockDate: `${words(lockDate)} → ${words(args.lockDate)}${unlocks ? ", so every period is unlocked" : ""}` });
}

export async function sectionRecord(tx: OrgTx, args: Args) {
  const setup = await getCustomFieldSetup(tx);
  const section = one(setup.sections, args.sectionId, "sectionId", "section");
  return new RecordFacts({ id: section.id, name: section.name, record: section.record, fieldsInIt: setup.fields.filter((field) => field.sectionId === section.id).map((field) => field.label) });
}

export async function expenseClaimPaymentRecord(tx: OrgTx, args: Args) {
  const claim = await getExpenseClaim(tx, args.claimId);
  const payment = one(claim.payments, args.paymentId, "paymentId", "payment");
  return new RecordFacts({
    id: claim.id, reference: claim.reference, claimant: claim.claimantEmail, description: claim.description, total: claim.total, status: claim.status,
    paymentDate: payment.paymentDate, paymentAmount: payment.amount, bankAccount: payment.bankAccountName, paymentStatus: payment.status,
  });
}

export async function disposalRecord(tx: OrgTx, args: Args) {
  const preview = await previewDisposal(tx, args.assetId, args);
  const asset = await getFixedAsset(tx, args.assetId);
  return new RecordFacts({
    id: preview.assetId, assetNumber: preview.assetNumber, name: asset.name, status: asset.status, disposalDate: preview.disposalDate, cost: preview.cost, bookValue: preview.bookValue,
    proceeds: preview.proceeds, depreciationCharged: preview.depreciation, depreciationRecovered: preview.depreciationRecovered, capitalGain: preview.capitalGain, loss: preview.loss,
  });
}

export async function depreciationRunRecord(tx: OrgTx, args: Args) {
  const run = await getDepreciationRun(tx, args.runId);
  return new RecordFacts({ id: run.id, reference: run.reference, periodEnd: run.periodEnd, total: run.total, assets: run.lines.length, status: run.status === "active" ? "posted" : "rolled back" });
}

export async function budgetRecord(tx: OrgTx, args: Args) {
  const budget = await getBudgetSummary(tx, args.budgetId);
  return new RecordFacts({ id: budget.id, name: budget.name, tracking: budget.trackingLabel, status: budget.archivedAt ? "archived" : "active" });
}
