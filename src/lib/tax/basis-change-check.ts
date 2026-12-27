import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";
import { countsWhenSettled } from "@/lib/reports/gst-boxes";
import type { GstBasis } from "@/lib/tax/categories";

const MOST_LISTED = 20;

/**
 * MC84: foreign-currency sales can't be counted when they're paid yet
 * (MC11, MC82), so changing to a basis that counts sales that way is refused
 * while any are open, naming them. So is one paid, credited or refunded since
 * the last filed return: its period would then be worked out on the new basis.
 */
export async function assertNoOpenForeignSales(tx: OrgTx, from: GstBasis, to: GstBasis): Promise<void> {
  if (countsWhenSettled(from, "sales") || !countsWhenSettled(to, "sales")) return;
  const found = await tx.query<{ label: string; open: boolean }>(
    `with last_filed as (select max(period_end) as period_end from gst_returns),
     sales as (
       select 'invoice ' || i.invoice_number as label, i.invoice_date as dated,
              i.status = 'approved' and i.total
                - coalesce((select sum(p.amount - p.overpayment_amount) from customer_payments p where p.invoice_id = i.id and p.status = 'active'), 0)
                - coalesce((select sum(a.amount) from sales_credit_note_applications a where a.invoice_id = i.id and a.status = 'active'), 0)
                - coalesce((select sum(a.amount) from customer_overpayment_applications a where a.invoice_id = i.id and a.status = 'active'), 0) <> 0 as open,
              greatest((select max(greatest(p.payment_date, p.void_date)) from customer_payments p where p.invoice_id = i.id),
                       (select max(greatest(a.application_date, a.removal_date)) from sales_credit_note_applications a where a.invoice_id = i.id),
                       (select max(greatest(a.application_date, a.removal_date)) from customer_overpayment_applications a where a.invoice_id = i.id)) as last_settled
         from sales_invoices i where i.base_total is not null and i.status in ('approved', 'voided')
       union all
       select 'credit note ' || n.credit_note_number, n.credit_note_date,
              n.status = 'approved' and n.total
                - coalesce((select sum(a.amount) from sales_credit_note_applications a where a.credit_note_id = n.id and a.status = 'active'), 0)
                - coalesce((select sum(r.amount) from sales_credit_note_refunds r where r.credit_note_id = n.id and r.status = 'active'), 0) <> 0,
              greatest((select max(greatest(a.application_date, a.removal_date)) from sales_credit_note_applications a where a.credit_note_id = n.id),
                       (select max(greatest(r.refund_date, r.void_date)) from sales_credit_note_refunds r where r.credit_note_id = n.id))
         from sales_credit_notes n where n.base_total is not null and n.status in ('approved', 'voided')
     )
     select label, open from sales, last_filed
      where open or last_settled > last_filed.period_end
      order by open desc, dated, label`,
  );
  if (found.rows.length === 0) return;
  const list = (open: boolean) => {
    const labels = found.rows.filter((row) => row.open === open).map((row) => row.label);
    return labels.length > MOST_LISTED ? `${labels.slice(0, MOST_LISTED).join(", ")} and ${labels.length - MOST_LISTED} more` : labels.join(", ");
  };
  const open = list(true);
  const settled = list(false);
  throw new ValidationError(
    [
      "The GST basis can't change to payments yet: Tohyee can't count foreign-currency sales when they're paid.",
      open ? `Still open: ${open}. Get these paid, credited or refunded first.` : "",
      settled ? `Paid or credited since the last filed GST return: ${settled}. File the return for that period on the basis you're on now first.` : "",
    ]
      .filter(Boolean)
      .join(" "),
  );
}
