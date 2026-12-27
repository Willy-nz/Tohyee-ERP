import type { OrgTx } from "@/lib/db/org-transaction";
import { formatDate } from "@/lib/format";
import type { PlatformOrder } from "@/lib/sales-platforms/connector";

/*
 * SPC59-SPC60: a refund first read while its money was still going through
 * used to be written down as finished with nothing posted. Those (and any
 * other refund kept with no credit note) are looked at again whenever their
 * order is read. One a person has since entered by hand isn't posted too.
 */

/** Whether a refund read before is finished with: it has its credit note. */
export async function refundHasCreditNote(tx: OrgTx, documentId: string): Promise<boolean> {
  const found = await tx.query("select 1 from sales_platform_documents where id = $1 and credit_note_id is not null", [documentId]);
  return (found.rowCount ?? 0) > 0;
}

/**
 * An approved credit note a person entered that looks like this refund: the
 * same customer and total, dated on or after the invoice. Its number, or null.
 */
export async function refundEnteredByHand(tx: OrgTx, input: { invoiceId: string; total: string }): Promise<string | null> {
  const found = await tx.query<{ credit_note_number: string }>(
    `select n.credit_note_number from sales_credit_notes n
       join sales_invoices i on i.id = $1 and i.contact_id = n.contact_id and i.currency_code = n.currency_code
      where n.status = 'approved' and n.total = $2::numeric and n.credit_note_date >= i.invoice_date
        and n.command_source <> 'sales-platform'
        and not exists (select 1 from sales_platform_documents d where d.credit_note_id = n.id)
      order by n.id limit 1`,
    [input.invoiceId, input.total],
  );
  return found.rows[0]?.credit_note_number ?? null;
}

/**
 * Money a person took out of the account the refund was paid from (spend
 * money or a journal) that looks like this refund: the same amount, on or
 * after the invoice's date. In words, or null. Better to leave one refund to
 * a person than to count it twice.
 */
export async function refundPaidByHand(tx: OrgTx, input: { invoiceId: string; accountCode: string; refunded: string }): Promise<string | null> {
  const found = await tx.query<{ id: string; posting_date: string; bank_transaction: boolean }>(
    `select j.id::text, j.posting_date::text, exists (select 1 from bank_transactions b where b.journal_id = j.id) as bank_transaction
       from ledger_journals j
       join sales_invoices i on i.id = $1 and i.currency_code = $4
      where j.command_source <> 'sales-platform' and coalesce(j.correction_kind, '') <> 'reversal' and j.posting_date >= i.invoice_date
        and not exists (select 1 from ledger_journals r where r.related_journal_id = j.id and r.correction_kind = 'reversal')
        and not exists (select 1 from bank_transactions b where b.journal_id = j.id and b.status = 'voided')
        and (select sum(l.credit_amount - l.debit_amount) from ledger_journal_lines l join accounts a on a.id = l.account_id
              where l.journal_id = j.id and a.code = $2) = $3::numeric
      order by j.posting_date, j.id limit 1`,
    [input.invoiceId, input.accountCode, input.refunded, tx.baseCurrency],
  );
  const row = found.rows[0];
  return row ? `the ${row.bank_transaction ? "bank transaction" : "journal"} of ${formatDate(row.posting_date)} for the same amount` : null;
}

/** The log's words when something a person entered already covers the refund. */
export const enteredByHandMessage = (order: PlatformOrder, refunded: string, entered: string): string =>
  `${order.name}'s refund of ${refunded} looks like ${entered}, which was entered by hand, so it wasn't posted again. If that's for something else, enter this refund by hand.`;
