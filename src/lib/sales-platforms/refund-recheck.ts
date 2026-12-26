import type { OrgTx } from "@/lib/db/org-transaction";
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

/** The log's words when a person's credit note already covers the refund. */
export const enteredByHandMessage = (order: PlatformOrder, refunded: string, creditNoteNumber: string): string =>
  `${order.name}'s refund of ${refunded} looks like ${creditNoteNumber}, which was entered by hand, so it wasn't posted again. If ${creditNoteNumber} is for something else, enter this refund by hand.`;
