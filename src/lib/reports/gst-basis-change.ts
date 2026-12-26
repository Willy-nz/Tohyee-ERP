import type { OrgTx } from "@/lib/db/org-transaction";
import { add, dec, toFixedString, ZERO_DECIMAL } from "@/lib/money/decimal";
import { basisChangeAdjustment, type GstAdjustment, gstInOutstanding } from "@/lib/reports/gst-boxes";
import type { GstBasis } from "@/lib/tax/categories";

const MONEY_SCALE = 2;

/**
 * What was still owed at the end of a day, with its GST (G20, G22): approved
 * documents dated on or before it and not voided by then, less what had
 * settled them by then (payments, refunds and applications not voided or
 * removed by then). Credit notes count negative. A foreign-currency
 * document's owed and total are in its currency and its GST is the NZD GST
 * (MC81), so owed x GST / total is its NZD GST's share, at its own rate.
 * Second-hand goods are left out: they count when they're paid for on every
 * basis, so an unpaid one is never adjusted for (SHG5).
 */
export const OUTSTANDING_SQL = `
with outstanding as (
  select 'sales' as side, i.total, coalesce(i.base_tax_total, i.tax_total) as tax_total, 1 as sign,
         i.total
         - coalesce((select sum(p.amount - p.overpayment_amount) from customer_payments p
                      where p.invoice_id = i.id and p.payment_date <= $1
                        and (p.status = 'active' or p.void_date > $1)), 0)
         - coalesce((select sum(a.amount) from sales_credit_note_applications a
                      where a.invoice_id = i.id and a.application_date <= $1
                        and (a.status = 'active' or a.removal_date > $1)), 0)
         - coalesce((select sum(a.amount) from customer_overpayment_applications a
                      where a.invoice_id = i.id and a.application_date <= $1
                        and (a.status = 'active' or a.removal_date > $1)), 0) as owed
    from sales_invoices i
   where i.status in ('approved', 'voided') and i.invoice_date <= $1 and (i.status = 'approved' or i.void_date > $1)
  union all
  select 'sales', n.total, coalesce(n.base_tax_total, n.tax_total), -1,
         n.total
         - coalesce((select sum(a.amount) from sales_credit_note_applications a
                      where a.credit_note_id = n.id and a.application_date <= $1
                        and (a.status = 'active' or a.removal_date > $1)), 0)
         - coalesce((select sum(r.amount) from sales_credit_note_refunds r
                      where r.credit_note_id = n.id and r.refund_date <= $1
                        and (r.status = 'active' or r.void_date > $1)), 0)
    from sales_credit_notes n
   where n.status in ('approved', 'voided') and n.credit_note_date <= $1 and (n.status = 'approved' or n.void_date > $1)
  union all
  select 'purchases', b.total, coalesce(b.base_tax_total, b.tax_total), 1,
         b.total
         - coalesce((select sum(p.amount) from supplier_payments p
                      where p.bill_id = b.id and p.payment_date <= $1
                        and (p.status = 'active' or p.void_date > $1)), 0)
         - coalesce((select sum(a.amount) from supplier_credit_note_applications a
                      where a.bill_id = b.id and a.application_date <= $1
                        and (a.status = 'active' or a.removal_date > $1)), 0)
    from bills b
   where not b.second_hand_goods and b.status in ('approved', 'voided') and b.bill_date <= $1 and (b.status = 'approved' or b.void_date > $1)
  union all
  select 'purchases', s.total, coalesce(s.base_tax_total, s.tax_total), -1,
         s.total
         - coalesce((select sum(a.amount) from supplier_credit_note_applications a
                      where a.credit_note_id = s.id and a.application_date <= $1
                        and (a.status = 'active' or a.removal_date > $1)), 0)
         - coalesce((select sum(r.amount) from supplier_credit_note_refunds r
                      where r.credit_note_id = s.id and r.refund_date <= $1
                        and (r.status = 'active' or r.void_date > $1)), 0)
    from supplier_credit_notes s
   where s.status in ('approved', 'voided') and s.credit_note_date <= $1 and (s.status = 'approved' or s.void_date > $1)
  union all
  select 'purchases', x.total, x.tax_total, 1,
         x.total
         - coalesce((select sum(p.amount) from expense_claim_payments p
                      where p.claim_id = x.id and p.payment_date <= $1
                        and (p.status = 'active' or p.void_date > $1)), 0)
    from expense_claims x
   where x.status in ('approved', 'voided') and x.claim_date <= $1 and (x.status = 'approved' or x.void_date > $1)
)
select side, total::text, tax_total::text, (owed * sign)::text as owed
  from outstanding
 where owed <> 0`;

export type GstBasisChange = {
  /** The basis of the latest return filed before this period. */
  from: GstBasis;
  to: GstBasis;
  /** The end of that return's period: what was outstanding then is adjusted for. */
  asAt: string;
  lastReturnId: string;
  debtorsGst: string;
  creditorsGst: string;
  /** The Box 9 or Box 13 adjustment IR546 calls for; null when it's 0.00. */
  suggestion: GstAdjustment | null;
};

/** The GST in what customers owed and what was owed to suppliers at the end of a day (G20). */
export async function outstandingGst(tx: OrgTx, asAt: string): Promise<{ debtorsGst: string; creditorsGst: string }> {
  const outstanding = await tx.query<{ side: "sales" | "purchases"; total: string; tax_total: string; owed: string }>(OUTSTANDING_SQL, [asAt]);
  let debtors = ZERO_DECIMAL;
  let creditors = ZERO_DECIMAL;
  for (const row of outstanding.rows) {
    const gst = dec(gstInOutstanding(row.owed, row.tax_total, row.total));
    if (row.side === "sales") debtors = add(debtors, gst);
    else creditors = add(creditors, gst);
  }
  return { debtorsGst: toFixedString(debtors, MONEY_SCALE), creditorsGst: toFixedString(creditors, MONEY_SCALE) };
}

/** A change of basis between two filed returns (G23-G25). */
export type FiledBasisChange = {
  from: GstBasis;
  to: GstBasis;
  /** The end of the last return on the old basis. */
  asAt: string;
  /** When the first return on the new basis was filed (UTC, sorts as text). */
  filedAt: string;
  /** Whether that return included the suggested adjustment; null when it isn't known (filed before Tohyee kept it). */
  adjusted: boolean | null;
};

/** A timestamp as text that sorts in time order, to the microsecond. */
export const SORTABLE_TIME = (column: string) => `to_char(${column} at time zone 'UTC', 'YYYY-MM-DD HH24:MI:SS.US')`;

export async function loadBasisChanges(tx: OrgTx): Promise<FiledBasisChange[]> {
  const filed = await tx.query<{ period_end: string; gst_basis: GstBasis; filed_at: string; adjusted: boolean | null }>(
    `select r.period_end::text, r.gst_basis, ${SORTABLE_TIME("r.filed_at")} as filed_at,
            coalesce(r.basis_change_adjusted,
                     case when exists (select 1 from gst_return_adjustments a
                                        where a.gst_return_id = r.id and a.description like 'Change of GST basis from %') then true end) as adjusted
       from gst_returns r order by r.period_start`,
  );
  const changes: FiledBasisChange[] = [];
  let previous: (typeof filed.rows)[number] | null = null;
  let open: FiledBasisChange | null = null;
  for (const row of filed.rows) {
    if (previous && previous.gst_basis !== row.gst_basis) {
      open = { from: previous.gst_basis, to: row.gst_basis, asAt: previous.period_end, filedAt: row.filed_at, adjusted: row.adjusted };
      changes.push(open);
    } else if (open && open.adjusted !== true && (row.adjusted === true || row.filed_at < open.filedAt)) {
      // The periods after a change can be filed out of order: the one that adjusted for it, else the first filed, decides.
      open.filedAt = row.filed_at;
      open.adjusted = row.adjusted;
    }
    previous = row;
  }
  return changes;
}

/**
 * When the latest return filed before the period was on another basis, the
 * GST on debtors and creditors at the end of its period and the IR546
 * adjustment for the change (G20-G22). Null when there's no change to adjust
 * for.
 */
export async function basisChangeFor(tx: OrgTx, basis: GstBasis, periodStart: string): Promise<GstBasisChange | null> {
  const previous = await tx.query<{ id: string; period_end: string; gst_basis: GstBasis }>(
    `select id::text, period_end, gst_basis from gst_returns where period_end < $1
      order by period_end desc limit 1`,
    [periodStart],
  );
  const last = previous.rows[0];
  if (!last || last.gst_basis === basis) return null;
  // A later period was filed first and already adjusted for this change (G25).
  const adjusted = (await loadBasisChanges(tx)).some((change) => change.asAt === last.period_end && change.adjusted === true);
  if (adjusted) return null;
  const { debtorsGst, creditorsGst } = await outstandingGst(tx, last.period_end);
  return {
    from: last.gst_basis,
    to: basis,
    asAt: last.period_end,
    lastReturnId: last.id,
    debtorsGst,
    creditorsGst,
    suggestion: basisChangeAdjustment({ from: last.gst_basis, to: basis, asAt: last.period_end, debtorsGst, creditorsGst }),
  };
}
