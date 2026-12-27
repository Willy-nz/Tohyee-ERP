import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";
import { add, cmp, dec, neg, toFixedString, ZERO_DECIMAL } from "@/lib/money/decimal";
import { personName } from "@/lib/people/names";
import {
  calculateGstBoxes,
  countsWhenSettled,
  GST_STANDARD_RATE,
  type GstAdjustment,
  type GstReturnFigures,
  settlementShares,
} from "@/lib/reports/gst-boxes";
import type { GstBasis, TaxCategory } from "@/lib/tax/categories";

/**
 * The GST return (NZ GST101A, boxes 5-15), worked out from approved documents
 * on the organisation's GST basis. On the invoice basis a sales invoice,
 * sales credit note, bill or supplier credit note counts on the date it was
 * approved (its own date) and again, the other way, on the date it was
 * voided (G1-G9). On the payments basis they count when they're settled -
 * paid, credited or refunded - each settlement counting the document's lines
 * in proportion; on the hybrid basis sales count as on the invoice basis and
 * purchases as on the payments basis (G10-G19). Bank transactions (BK6, BK7,
 * BK11) count on their date on every basis: spend money like a bill, receive
 * money like an invoice. Drafts, manual journals, stock movements and FX
 * revaluations never count. See "GST return" in docs/ACCOUNTING-EXAMPLES.md.
 */

export const GST_EVENT_TYPES = [
  "invoice_approved",
  "invoice_voided",
  "credit_note_approved",
  "credit_note_voided",
  "bill_approved",
  "bill_voided",
  "supplier_credit_note_approved",
  "supplier_credit_note_voided",
  "bank_transaction_posted",
  "bank_transaction_voided",
  "customer_payment",
  "customer_payment_voided",
  "credit_note_applied",
  "credit_note_application_removed",
  "credit_note_refunded",
  "credit_note_refund_voided",
  "overpayment_applied",
  "overpayment_application_removed",
  "supplier_payment",
  "supplier_payment_voided",
  "supplier_credit_note_applied",
  "supplier_credit_note_application_removed",
  "supplier_credit_note_refunded",
  "supplier_credit_note_refund_voided",
  "expense_claim_approved",
  "expense_claim_voided",
  "expense_claim_payment",
  "expense_claim_payment_voided",
  "rations_adjustment",
] as const;
export type GstEventType = (typeof GST_EVENT_TYPES)[number];

export type GstDocumentType = "sales_invoice" | "sales_credit_note" | "bill" | "supplier_credit_note" | "bank_transaction" | "expense_claim" | "livestock_rations";
export type GstLineBox = "5" | "6" | "11";

/**
 * The earlier period a late claim is dated in: a filed return's, or
 * (`gstReturnId` null) one a person said was missed (`gapAnswerId`, LG9).
 */
export type GstLateSource = { gstReturnId: string | null; gapAnswerId?: string; periodStart: string; periodEnd: string };

/** One document line in a GST event, with the boxes it counts in (none when it's left out). */
export type GstReturnLine = {
  side: "sales" | "purchases";
  eventType: GstEventType;
  eventDate: string;
  documentType: GstDocumentType;
  documentId: string;
  documentNumber: string;
  reference: string | null;
  /** Null for expense claims: their receipts name a supplier rather than a contact. */
  contactId: string | null;
  contactName: string;
  documentLineOrder: number;
  description: string;
  taxCode: string | null;
  category: TaxCategory;
  taxRate: string;
  /** Including GST; negative for credit notes and voids. For a settlement, the line's share. */
  amount: string;
  gst: string;
  boxes: GstLineBox[];
  /** For a settlement (payments and hybrid bases): the amount settled and the document's total. */
  settledAmount: string | null;
  documentTotal: string | null;
  /**
   * For a settlement worked out now: the document line's whole GST, so the
   * share can be checked: GST counted = settled / total x this, with
   * any leftover cent on the largest line. Null otherwise, and on filed
   * returns (they keep only the share).
   */
  lineGst: string | null;
  /** Set on a late claim: where it's from (LG1-LG12). */
  lateFrom?: GstLateSource | null;
};

const MONEY_SCALE = 2;
const money = (value: string) => toFixedString(dec(value), MONEY_SCALE);

/** A document line in an event, before a settlement's share is worked out. */
export type RawEventRow = {
  side: "sales" | "purchases";
  event_type: GstEventType;
  event_date: string;
  sign: number;
  settlement_id: string | null;
  settled: string | null;
  document_total: string;
  document_type: GstDocumentType;
  document_id: string;
  document_number: string;
  reference: string | null;
  contact_id: string | null;
  contact_name: string;
  document_line_order: number;
  description: string;
  tax_code: string | null;
  category: TaxCategory;
  tax_rate: string;
  line_amount: string;
  line_gst: string;
  /** Set on lines of foreign-currency invoices, bills and credit notes (MC13). */
  foreign_currency?: boolean;
  /** Set on bills for second-hand goods, which count when paid on every basis (SHG1). */
  second_hand?: boolean;
};

/** A counted line as it was filed. */
export type StoredLineRow = Omit<RawEventRow, "sign" | "settlement_id" | "settled" | "document_total" | "line_amount" | "line_gst"> & {
  amount: string;
  gst: string;
  settled_amount: string | null;
  document_total: string | null;
  late_from_return_id?: string | null;
  late_from_gap_id?: string | null;
  late_reversal?: boolean | null;
  late_from_period_start?: string | null;
  late_from_period_end?: string | null;
};

/** Settlements: payments, credit applied, refunds and overpayments applied, and their voids and removals. */
const SETTLEMENTS_SQL = `
  select 'sales' as side, 'customer_payment' as event_type, p.payment_date as event_date, 1 as sign,
         'sales_invoice' as document_type, p.invoice_id as document_id, p.id as settlement_id,
         p.amount - p.overpayment_amount as settled
    from customer_payments p
   where $3 and p.payment_date between $1 and $2 and p.amount > p.overpayment_amount
  union all
  select 'sales', 'customer_payment_voided', p.void_date, -1, 'sales_invoice', p.invoice_id, p.id,
         p.amount - p.overpayment_amount
    from customer_payments p
   where $3 and p.status = 'voided' and p.void_date between $1 and $2 and p.amount > p.overpayment_amount
  union all
  select 'sales', 'credit_note_applied', a.application_date, 1, 'sales_invoice', a.invoice_id, a.id, a.amount
    from sales_credit_note_applications a
   where $3 and a.application_date between $1 and $2
  union all
  select 'sales', 'credit_note_applied', a.application_date, -1, 'sales_credit_note', a.credit_note_id, a.id, a.amount
    from sales_credit_note_applications a
   where $3 and a.application_date between $1 and $2
  union all
  select 'sales', 'credit_note_application_removed', a.removal_date, -1, 'sales_invoice', a.invoice_id, a.id, a.amount
    from sales_credit_note_applications a
   where $3 and a.status = 'removed' and a.removal_date between $1 and $2
  union all
  select 'sales', 'credit_note_application_removed', a.removal_date, 1, 'sales_credit_note', a.credit_note_id, a.id,
         a.amount
    from sales_credit_note_applications a
   where $3 and a.status = 'removed' and a.removal_date between $1 and $2
  union all
  select 'sales', 'credit_note_refunded', r.refund_date, -1, 'sales_credit_note', r.credit_note_id, r.id, r.amount
    from sales_credit_note_refunds r
   where $3 and r.refund_date between $1 and $2
  union all
  select 'sales', 'credit_note_refund_voided', r.void_date, 1, 'sales_credit_note', r.credit_note_id, r.id, r.amount
    from sales_credit_note_refunds r
   where $3 and r.status = 'voided' and r.void_date between $1 and $2
  union all
  select 'sales', 'overpayment_applied', a.application_date, 1, 'sales_invoice', a.invoice_id, a.id, a.amount
    from customer_overpayment_applications a
   where $3 and a.application_date between $1 and $2
  union all
  select 'sales', 'overpayment_application_removed', a.removal_date, -1, 'sales_invoice', a.invoice_id, a.id, a.amount
    from customer_overpayment_applications a
   where $3 and a.status = 'removed' and a.removal_date between $1 and $2
  union all
  select 'purchases', 'supplier_payment', p.payment_date, 1, 'bill', p.bill_id, p.id, p.amount
    from supplier_payments p
   where ($4 or p.bill_id in (select id from bills where second_hand_goods)) and p.payment_date between $1 and $2
  union all
  select 'purchases', 'supplier_payment_voided', p.void_date, -1, 'bill', p.bill_id, p.id, p.amount
    from supplier_payments p
   where ($4 or p.bill_id in (select id from bills where second_hand_goods)) and p.status = 'voided' and p.void_date between $1 and $2
  union all
  select 'purchases', 'supplier_credit_note_applied', a.application_date, 1, 'bill', a.bill_id, a.id, a.amount
    from supplier_credit_note_applications a
   where ($4 or a.bill_id in (select id from bills where second_hand_goods)) and a.application_date between $1 and $2
  union all
  select 'purchases', 'supplier_credit_note_applied', a.application_date, -1, 'supplier_credit_note', a.credit_note_id,
         a.id, a.amount
    from supplier_credit_note_applications a
   where $4 and a.application_date between $1 and $2
  union all
  select 'purchases', 'supplier_credit_note_application_removed', a.removal_date, -1, 'bill', a.bill_id, a.id, a.amount
    from supplier_credit_note_applications a
   where ($4 or a.bill_id in (select id from bills where second_hand_goods)) and a.status = 'removed' and a.removal_date between $1 and $2
  union all
  select 'purchases', 'supplier_credit_note_application_removed', a.removal_date, 1, 'supplier_credit_note',
         a.credit_note_id, a.id, a.amount
    from supplier_credit_note_applications a
   where $4 and a.status = 'removed' and a.removal_date between $1 and $2
  union all
  select 'purchases', 'supplier_credit_note_refunded', r.refund_date, -1, 'supplier_credit_note', r.credit_note_id,
         r.id, r.amount
    from supplier_credit_note_refunds r
   where $4 and r.refund_date between $1 and $2
  union all
  select 'purchases', 'supplier_credit_note_refund_voided', r.void_date, 1, 'supplier_credit_note', r.credit_note_id,
         r.id, r.amount
    from supplier_credit_note_refunds r
   where $4 and r.status = 'voided' and r.void_date between $1 and $2
  union all
  select 'purchases', 'expense_claim_payment', p.payment_date, 1, 'expense_claim', p.claim_id, p.id, p.amount
    from expense_claim_payments p
   where $4 and p.payment_date between $1 and $2
  union all
  select 'purchases', 'expense_claim_payment_voided', p.void_date, -1, 'expense_claim', p.claim_id, p.id, p.amount
    from expense_claim_payments p
   where $4 and p.status = 'voided' and p.void_date between $1 and $2`;

/**
 * Every line of every GST event dated in the period, in one statement so the
 * figures come from one consistent snapshot. $3 is true when sales count when
 * settled, $4 when purchases do. A line's amount including GST is its net
 * amount plus its GST (whatever the document's amounts mode); a document's
 * total is the sum of its lines.
 */
const EVENT_LINES_SQL = `
-- Invoices and bills owed at the conversion date (is_opening_balance) were
-- approved before it, so approving one never counts, and voiding one counts
-- only when a person said its supply was cancelled (IM29); on the bases
-- where they count when settled, paying them after it does, like any other
-- (IM11, IM13, IM18, IM19). Second-hand goods from an unregistered seller
-- count when and as they're paid for, on every basis (SHG1-SHG6).
with events as (
  select 'sales' as side, 'invoice_approved' as event_type, i.invoice_date as event_date, 1 as sign,
         'sales_invoice' as document_type, i.id as document_id, null::bigint as settlement_id,
         null::numeric as settled
    from sales_invoices i
   where not $3 and i.status in ('approved', 'voided') and i.invoice_date between $1 and $2 and not i.is_opening_balance
  union all
  select 'sales', 'invoice_voided', i.void_date, -1, 'sales_invoice', i.id, null, null
    from sales_invoices i
   where not $3 and i.status = 'voided' and i.void_date between $1 and $2
     and (not i.is_opening_balance or i.void_gst_reason = 'supply_cancelled')
  union all
  select 'sales', 'credit_note_approved', n.credit_note_date, -1, 'sales_credit_note', n.id, null, null
    from sales_credit_notes n
   where not $3 and n.status in ('approved', 'voided') and n.credit_note_date between $1 and $2
  union all
  select 'sales', 'credit_note_voided', n.void_date, 1, 'sales_credit_note', n.id, null, null
    from sales_credit_notes n
   where not $3 and n.status = 'voided' and n.void_date between $1 and $2
  union all
  select 'purchases', 'bill_approved', b.bill_date, 1, 'bill', b.id, null, null
    from bills b
   where not $4 and b.status in ('approved', 'voided') and b.bill_date between $1 and $2 and not b.is_opening_balance
     and not b.second_hand_goods
  union all
  select 'purchases', 'bill_voided', b.void_date, -1, 'bill', b.id, null, null
    from bills b
   where not $4 and b.status = 'voided' and b.void_date between $1 and $2
     and (not b.is_opening_balance or b.void_gst_reason = 'supply_cancelled') and not b.second_hand_goods
  union all
  select 'purchases', 'supplier_credit_note_approved', s.credit_note_date, -1, 'supplier_credit_note', s.id, null, null
    from supplier_credit_notes s
   where not $4 and s.status in ('approved', 'voided') and s.credit_note_date between $1 and $2
  union all
  select 'purchases', 'supplier_credit_note_voided', s.void_date, 1, 'supplier_credit_note', s.id, null, null
    from supplier_credit_notes s
   where not $4 and s.status = 'voided' and s.void_date between $1 and $2
  union all
  select 'purchases', 'expense_claim_approved', x.claim_date, 1, 'expense_claim', x.id, null, null
    from expense_claims x
   where not $4 and x.status in ('approved', 'voided') and x.claim_date between $1 and $2
  union all
  select 'purchases', 'expense_claim_voided', x.void_date, -1, 'expense_claim', x.id, null, null
    from expense_claims x
   where not $4 and x.status = 'voided' and x.void_date between $1 and $2
  union all
  select case t.kind when 'spend' then 'purchases' else 'sales' end, 'bank_transaction_posted', t.transaction_date, 1,
         'bank_transaction', t.id, null, null
    from bank_transactions t
   where t.transaction_date between $1 and $2
  union all
  select case t.kind when 'spend' then 'purchases' else 'sales' end, 'bank_transaction_voided', t.void_date, -1,
         'bank_transaction', t.id, null, null
    from bank_transactions t
   where t.status = 'voided' and t.void_date between $1 and $2
  union all
  -- The owner's rations (homekill) yearly adjustment with GST counts on its date on every basis (RAT6, RAT7). A voided
  -- one drops out, so one voided after its period is filed is taken back off as a late claim (RAT8).
  select 'sales', 'rations_adjustment', r.adjustment_date, 1, 'livestock_rations', r.id, null, null
    from livestock_rations_adjustments r
   where r.gst_applies and r.voided_at is null and r.adjustment_date between $1 and $2
  union all
  ${SETTLEMENTS_SQL}
),
documents as (
  select 'sales_invoice' as document_type, id as document_id, invoice_number as document_number, reference, contact_id,
         null::text as claimant, total, base_total
    from sales_invoices
  union all
  select 'sales_credit_note', id, credit_note_number, reference, contact_id, null, total, base_total from sales_credit_notes
  union all
  select 'bill', id, supplier_invoice_number, null, contact_id, null, total, base_total from bills
  union all
  select 'supplier_credit_note', id, supplier_credit_note_number, reference, contact_id, null, total, base_total from supplier_credit_notes
  union all
  select 'bank_transaction', id, coalesce(reference, 'BT-' || id), reference, contact_id, null, null, null from bank_transactions
  union all
  select 'expense_claim', id, 'CLAIM-' || id, null, null, claimant_email, null, null from expense_claims
  union all
  select 'livestock_rations', id, 'HOMEKILL-' || year_end, null, null, 'Owner (homekill)', null, null from livestock_rations_adjustments
),
-- Foreign-currency documents count at their base amounts: each line converted
-- at the document's rate, as at the time of supply (GST Act s 77; MC13).
document_lines as (
  select 'sales_invoice' as document_type, invoice_id as document_id, line_order, description, tax_code_id,
         tax_rate, coalesce(base_net_amount, net_amount) as net_amount, coalesce(base_tax_amount, tax_amount) as tax_amount
    from sales_invoice_lines
  union all
  select 'sales_credit_note', credit_note_id, line_order, description, tax_code_id, tax_rate,
         coalesce(base_net_amount, net_amount), coalesce(base_tax_amount, tax_amount)
    from sales_credit_note_lines
  union all
  select 'bill', bill_id, line_order, description, tax_code_id, tax_rate,
         coalesce(base_net_amount, net_amount), coalesce(base_tax_amount, tax_amount)
    from bill_lines
  union all
  select 'supplier_credit_note', credit_note_id, line_order, description, tax_code_id, tax_rate,
         coalesce(base_net_amount, net_amount), coalesce(base_tax_amount, tax_amount)
    from supplier_credit_note_lines
  union all
  -- Foreign-currency spend and receive money count at their base amounts (FXB2).
  select 'bank_transaction', bank_transaction_id, line_order, description, tax_code_id, tax_rate,
         coalesce(base_net_amount, net_amount), coalesce(base_tax_amount, tax_amount)
    from bank_transaction_lines
  union all
  select 'expense_claim', claim_id, line_order, supplier_name || ': ' || description, tax_code_id, tax_rate, net_amount,
         tax_amount
    from expense_claim_receipts
  union all
  select 'livestock_rations', id, 1, 'Owner''s rations (homekill) for the year: ' || reason, tax_code_id, 0.15::numeric, net_amount, gst_amount
    from livestock_rations_adjustments
   where gst_applies
)
select e.side, e.event_type, e.event_date, e.sign, e.settlement_id::text,
       -- A foreign-currency document's settlement is its share of the document's base amount.
       (case when d.base_total is not null and e.settled is not null then round(e.settled * d.base_total / d.total, 2)
             else e.settled end)::text as settled,
       d.base_total is not null as foreign_currency,
       (e.document_type = 'bill' and e.document_id in (select id from bills where second_hand_goods)) as second_hand,
       (sum(l.net_amount + l.tax_amount) over (partition by e.event_type, e.document_type, e.document_id,
                                                           e.settlement_id))::text as document_total,
       e.document_type, e.document_id::text, d.document_number, d.reference,
       d.contact_id::text, coalesce(c.name, d.claimant) as contact_name, l.line_order as document_line_order, l.description,
       t.code as tax_code, coalesce(t.category, 'out_of_scope') as category, l.tax_rate::text,
       (l.net_amount + l.tax_amount)::text as line_amount, l.tax_amount::text as line_gst
  from events e
  join documents d on d.document_type = e.document_type and d.document_id = e.document_id
  join document_lines l on l.document_type = e.document_type and l.document_id = e.document_id
  left join contacts c on c.id = d.contact_id
  left join tax_codes t on t.id = l.tax_code_id
 order by e.side desc, e.event_date, e.document_type, e.document_id, e.event_type, e.settlement_id, l.line_order`;

/** Sales: standard -> Box 5, zero rated -> Boxes 5 and 6. Purchases: standard -> Box 11. Anything else is left out. */
function boxesFor(side: "sales" | "purchases", category: TaxCategory): GstLineBox[] {
  if (side === "sales") {
    if (category === "standard") return ["5"];
    if (category === "zero_rated") return ["5", "6"];
    return [];
  }
  return category === "standard" ? ["11"] : [];
}

export const DOCUMENT_LABELS: Record<GstDocumentType, string> = {
  sales_invoice: "invoice",
  sales_credit_note: "credit note",
  bill: "bill",
  supplier_credit_note: "supplier credit note",
  bank_transaction: "bank transaction",
  expense_claim: "expense claim",
  livestock_rations: "homekill adjustment",
};

function toLine(
  row: Omit<StoredLineRow, "amount" | "gst" | "settled_amount" | "document_total">,
  counted: { amount: string; gst: string; settledAmount: string | null; documentTotal: string | null; lineGst?: string | null },
): GstReturnLine {
  return {
    side: row.side,
    eventType: row.event_type,
    eventDate: row.event_date,
    documentType: row.document_type,
    documentId: row.document_id,
    documentNumber: row.document_number,
    reference: row.reference,
    contactId: row.contact_id,
    contactName: row.contact_name,
    documentLineOrder: row.document_line_order,
    description: row.description,
    taxCode: row.tax_code,
    category: row.category,
    taxRate: row.tax_rate,
    amount: money(counted.amount),
    gst: money(counted.gst),
    boxes: boxesFor(row.side, row.category),
    settledAmount: counted.settledAmount === null ? null : money(counted.settledAmount),
    documentTotal: counted.documentTotal === null ? null : money(counted.documentTotal),
    lineGst: counted.lineGst == null ? null : money(counted.lineGst),
  };
}

export function storedLine(row: StoredLineRow): GstReturnLine {
  const line = toLine(row, {
    amount: row.amount,
    gst: row.gst,
    settledAmount: row.settled_amount,
    documentTotal: row.document_total,
  });
  if (row.late_from_return_id || row.late_from_gap_id) {
    line.lateFrom = {
      gstReturnId: row.late_from_return_id ?? null,
      ...(row.late_from_gap_id ? { gapAnswerId: row.late_from_gap_id } : {}),
      periodStart: row.late_from_period_start!,
      periodEnd: row.late_from_period_end!,
    };
  }
  return line;
}

export const STORED_LINE_COLUMNS = `l.side, l.event_type, l.event_date::text as event_date, l.document_type, l.document_id::text,
  l.document_number, l.reference, l.contact_id::text, l.contact_name, l.document_line_order, l.description, l.tax_code,
  l.category, l.tax_rate::text, l.amount::text, l.gst_amount::text as gst, l.settled_amount::text, l.document_total::text,
  l.late_from_return_id::text, l.late_from_gap_id::text, l.late_reversal,
  coalesce(f.period_start, g.period_start)::text as late_from_period_start, coalesce(f.period_end, g.period_end)::text as late_from_period_end`;

/** The tables STORED_LINE_COLUMNS reads. */
export const STORED_LINE_FROM = `gst_return_lines l
  left join gst_returns f on f.id = l.late_from_return_id
  left join gst_gap_answers g on g.id = l.late_from_gap_id`;

/**
 * The counted lines from the event rows: a document approved or voided
 * counts its lines whole; a settlement counts each line's share of the
 * amount settled (G11, G12).
 */
function eventLines(rows: readonly RawEventRow[]): GstReturnLine[] {
  const lines: GstReturnLine[] = [];
  let index = 0;
  while (index < rows.length) {
    const first = rows[index];
    let end = index + 1;
    while (
      end < rows.length &&
      rows[end].event_type === first.event_type &&
      rows[end].document_type === first.document_type &&
      rows[end].document_id === first.document_id &&
      rows[end].settlement_id === first.settlement_id
    ) {
      end += 1;
    }
    const group = rows.slice(index, end);
    const signed = (value: string) => toFixedString(first.sign < 0 ? neg(dec(value)) : dec(value), MONEY_SCALE);
    if (first.settled === null) {
      for (const row of group) {
        lines.push(toLine(row, { amount: signed(row.line_amount), gst: signed(row.line_gst), settledAmount: null, documentTotal: null }));
      }
    } else {
      const shares = settlementShares(
        group.map((row) => ({ amount: row.line_amount, gst: row.line_gst })),
        first.settled,
        first.document_total,
      );
      group.forEach((row, position) => {
        lines.push(
          toLine(row, {
            amount: signed(shares[position].amount),
            gst: signed(shares[position].gst),
            settledAmount: first.settled,
            documentTotal: first.document_total,
            lineGst: signed(row.line_gst),
          }),
        );
      });
    }
    index = end;
  }
  return lines;
}

/** Adds up the counted lines into boxes 5-15. */
export function figuresFrom(lines: readonly GstReturnLine[], adjustments: readonly GstAdjustment[]): GstReturnFigures {
  let box5 = ZERO_DECIMAL;
  let box6 = ZERO_DECIMAL;
  let box11 = ZERO_DECIMAL;
  let salesGst = ZERO_DECIMAL;
  let purchasesGst = ZERO_DECIMAL;
  for (const line of lines) {
    if (line.boxes.length === 0) continue;
    const amount = dec(line.amount);
    if (line.boxes.includes("5")) box5 = add(box5, amount);
    if (line.boxes.includes("6")) box6 = add(box6, amount);
    if (line.boxes.includes("11")) box11 = add(box11, amount);
    if (line.side === "sales") salesGst = add(salesGst, dec(line.gst));
    else purchasesGst = add(purchasesGst, dec(line.gst));
  }
  const text = (value: typeof box5) => toFixedString(value, MONEY_SCALE);
  return calculateGstBoxes({
    box5: text(box5),
    box6: text(box6),
    box11: text(box11),
    salesGst: text(salesGst),
    purchasesGst: text(purchasesGst),
    adjustments,
  });
}

/** A counted (or left out) line with what's needed to decide whether it can count. */
export type GstEvent = {
  line: GstReturnLine;
  /** The payment, application or refund behind it; null when the document itself counts. */
  settlementId: string | null;
  /** Second-hand goods: counts when paid on every basis. */
  secondHand: boolean;
  /** Why it can't be counted yet, or null. */
  problem: { kind: "foreign_sale" | "other_rate"; document: string } | null;
};

/** The period's GST event lines on a basis, marking the ones that can't be counted. */
export async function readGstEvents(tx: OrgTx, basis: GstBasis, periodStart: string, periodEnd: string): Promise<GstEvent[]> {
  const result = await tx.query<RawEventRow>(EVENT_LINES_SQL, [
    periodStart,
    periodEnd,
    countsWhenSettled(basis, "sales"),
    countsWhenSettled(basis, "purchases"),
  ]);
  // Expense claims have no contact; their lines show the claimant, by name.
  // eventLines gives one line for each row, in the same order.
  const lines = eventLines(
    result.rows.map((row) => (row.document_type === "expense_claim" && row.contact_id === null ? { ...row, contact_name: personName(tx, row.contact_name) } : row)),
  );
  return lines.map((line, index) => {
    const row = result.rows[index];
    const document = `${DOCUMENT_LABELS[line.documentType]} ${line.documentNumber} (${line.contactName})`;
    // MC11: how a part-paid foreign-currency sale counts when sales count as they're settled isn't settled yet.
    const foreignSale = row.side === "sales" && row.settlement_id !== null && row.foreign_currency === true;
    const otherRate = line.category === "standard" && cmp(dec(line.taxRate), dec(GST_STANDARD_RATE)) !== 0;
    return {
      line,
      settlementId: row.settlement_id,
      secondHand: row.second_hand === true,
      problem: foreignSale ? { kind: "foreign_sale", document } : otherRate ? { kind: "other_rate", document } : null,
    };
  });
}

/**
 * Reads the period's GST event lines on a basis and works out the boxes.
 * Refuses when a line can't be counted (a foreign-currency sale that counts
 * when it's paid, or a standard-rated line at a rate other than 15%), naming
 * the documents.
 */
export async function workOut(
  tx: OrgTx,
  basis: GstBasis,
  periodStart: string,
  periodEnd: string,
  adjustments: readonly GstAdjustment[],
): Promise<{ figures: GstReturnFigures; lines: GstReturnLine[] }> {
  const events = await readGstEvents(tx, basis, periodStart, periodEnd);
  const named = (kind: "foreign_sale" | "other_rate") => [
    ...new Set(events.flatMap((event) => (event.problem?.kind === kind ? [event.problem.document] : []))),
  ];
  const foreign = named("foreign_sale");
  if (foreign.length > 0) {
    // MC84: an organisation that changed basis with foreign invoices still open needs to know what to do.
    throw new ValidationError(
      `Foreign-currency sales can't be counted when they're paid (the payments basis) yet, and these were paid, credited or refunded in this period: ${foreign.join("; ")}. To work out this return, change the GST basis back to invoice or hybrid in Settings › Organisation (GST), and only change to payments once nothing is owing on them. If Inland Revenue already has you on the payments basis, ask your accountant how to return these before you file.`,
    );
  }
  const otherRates = named("other_rate");
  if (otherRates.length > 0) {
    throw new ValidationError(
      `GST returns only handle standard-rated GST at 15%. These documents in the period have standard-rated lines at another rate: ${otherRates.join("; ")}. Other GST rates aren't supported yet.`,
    );
  }
  const lines = events.map((event) => event.line);
  return { figures: figuresFrom(lines, adjustments), lines };
}
