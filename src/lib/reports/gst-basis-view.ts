import type { OrgTx } from "@/lib/db/org-transaction";
import { type FiledBasisChange, SORTABLE_TIME } from "@/lib/reports/gst-basis-change";
import { countsWhenSettled } from "@/lib/reports/gst-boxes";
import { type GstEvent, type GstEventType, readGstEvents } from "@/lib/reports/gst-events";
import type { GstBasis } from "@/lib/tax/categories";

/**
 * Late entries dated before a change of GST basis (G23-G25).
 *
 * The first return on the new basis adjusts for everything outstanding at the
 * change, so once it's filed, what's been returned for the earlier periods is
 * what the new basis would have counted. An entry recorded after that is
 * therefore looked at on the new basis, not the one its period was filed on:
 * a bill entered late after a change to the payments basis counts when it's
 * paid, not again on its own date, and an invoice entered late after a change
 * to the invoice basis counts on its date.
 *
 * That holds only if the adjustment was in the return. Where it wasn't, or
 * isn't known, an entry touching a document that was there at the time is
 * held: listed with a note, and left out of the figures.
 */

export const HELD_BASIS_CHANGE =
  "Entered after a change of GST basis whose adjustment wasn't in the return (or was filed before Tohyee kept it), so it may already be counted. It's left out: check it, and add an adjustment if it's needed.";

/** Where each event's recording time is kept, and whether it's found by the settlement or the document. */
const RECORDED: Record<GstEventType, [table: string, column: string, by: "settlement" | "document"]> = {
  invoice_approved: ["sales_invoices", "approved_at", "document"],
  invoice_voided: ["sales_invoices", "voided_at", "document"],
  credit_note_approved: ["sales_credit_notes", "approved_at", "document"],
  credit_note_voided: ["sales_credit_notes", "voided_at", "document"],
  bill_approved: ["bills", "approved_at", "document"],
  bill_voided: ["bills", "voided_at", "document"],
  supplier_credit_note_approved: ["supplier_credit_notes", "approved_at", "document"],
  supplier_credit_note_voided: ["supplier_credit_notes", "voided_at", "document"],
  bank_transaction_posted: ["bank_transactions", "created_at", "document"],
  bank_transaction_voided: ["bank_transactions", "voided_at", "document"],
  customer_payment: ["customer_payments", "created_at", "settlement"],
  customer_payment_voided: ["customer_payments", "voided_at", "settlement"],
  credit_note_applied: ["sales_credit_note_applications", "created_at", "settlement"],
  credit_note_application_removed: ["sales_credit_note_applications", "removed_at", "settlement"],
  credit_note_refunded: ["sales_credit_note_refunds", "created_at", "settlement"],
  credit_note_refund_voided: ["sales_credit_note_refunds", "voided_at", "settlement"],
  overpayment_applied: ["customer_overpayment_applications", "created_at", "settlement"],
  overpayment_application_removed: ["customer_overpayment_applications", "removed_at", "settlement"],
  supplier_payment: ["supplier_payments", "created_at", "settlement"],
  supplier_payment_voided: ["supplier_payments", "voided_at", "settlement"],
  supplier_credit_note_applied: ["supplier_credit_note_applications", "created_at", "settlement"],
  supplier_credit_note_application_removed: ["supplier_credit_note_applications", "removed_at", "settlement"],
  supplier_credit_note_refunded: ["supplier_credit_note_refunds", "created_at", "settlement"],
  supplier_credit_note_refund_voided: ["supplier_credit_note_refunds", "voided_at", "settlement"],
  expense_claim_approved: ["expense_claims", "approved_at", "document"],
  expense_claim_voided: ["expense_claims", "voided_at", "document"],
  expense_claim_payment: ["expense_claim_payments", "created_at", "settlement"],
  expense_claim_payment_voided: ["expense_claim_payments", "voided_at", "settlement"],
  rations_adjustment: ["livestock_rations_adjustments", "created_at", "document"],
};

const DOCUMENT_TABLES: Record<string, string> = {
  sales_invoice: "sales_invoices",
  sales_credit_note: "sales_credit_notes",
  bill: "bills",
  supplier_credit_note: "supplier_credit_notes",
  expense_claim: "expense_claims",
};

const RECORDED_SQL = `
select k.n::integer as n,
       case k.event_type
         ${Object.entries(RECORDED)
           .map(([type, [table, column, by]]) => `when '${type}' then (select ${SORTABLE_TIME(column)} from ${table} where id = k.${by}_id)`)
           .join("\n         ")}
       end as recorded_at,
       case k.document_type
         ${Object.entries(DOCUMENT_TABLES)
           .map(([type, table]) => `when '${type}' then (select ${SORTABLE_TIME("approved_at")} from ${table} where id = k.document_id)`)
           .join("\n         ")}
       end as document_at
  from unnest($1::text[], $2::text[], $3::bigint[], $4::bigint[]) with ordinality as k(event_type, document_type, document_id, settlement_id, n)`;

type Times = { recordedAt: string; documentAt: string };

async function recordedTimes(tx: OrgTx, events: readonly GstEvent[]): Promise<Times[]> {
  if (events.length === 0) return [];
  const found = await tx.query<{ n: number; recorded_at: string | null; document_at: string | null }>(RECORDED_SQL, [
    events.map((event) => event.line.eventType),
    events.map((event) => event.line.documentType),
    events.map((event) => event.line.documentId),
    events.map((event) => event.settlementId),
  ]);
  const times: Times[] = events.map(() => ({ recordedAt: "", documentAt: "" }));
  for (const row of found.rows) times[row.n - 1] = { recordedAt: row.recorded_at ?? "", documentAt: row.document_at ?? "" };
  return times;
}

export type ViewedGstEvent = GstEvent & { held: string | null };

/**
 * The events of an earlier period as they should have been counted by now:
 * on the period's own basis, except that an entry recorded after the first
 * return on a later basis was filed is looked at on that basis.
 */
export async function eventsForEarlierPeriod(
  tx: OrgTx,
  period: { basis: GstBasis; start: string; end: string; filedAt: string | null },
  allChanges: readonly FiledBasisChange[],
): Promise<ViewedGstEvent[]> {
  const base = await readGstEvents(tx, period.basis, period.start, period.end);
  const changes = allChanges.filter((change) => change.asAt >= period.end);
  if (changes.length === 0) return base.map((event) => ({ ...event, held: null }));

  /** The last change whose first return was filed before this was recorded, or null for the period's own basis. */
  const changeAt = (recordedAt: string): FiledBasisChange | null => {
    if (period.filedAt !== null && recordedAt <= period.filedAt) return null;
    let found: FiledBasisChange | null = null;
    for (const change of changes) {
      if (change.filedAt < recordedAt && (found === null || change.asAt > found.asAt)) found = change;
    }
    return found;
  };
  const result: ViewedGstEvent[] = [];
  const keep = (event: GstEvent, times: Times) => {
    const side = event.line.side;
    // Bank transactions, homekill and second-hand goods count the same way on every basis.
    const fixed = event.secondHand || event.line.documentType === "bank_transaction" || event.line.documentType === "livestock_rations";
    if (fixed) return { counts: true, held: null };
    const change = changeAt(times.recordedAt);
    const settled = countsWhenSettled(change?.to ?? period.basis, side);
    const counts = settled === (event.settlementId !== null);
    const switched = change !== null && settled !== countsWhenSettled(period.basis, side);
    const known = change !== null && times.documentAt !== "" && times.documentAt <= change.filedAt;
    return { counts, held: switched && known && change.adjusted !== true ? HELD_BASIS_CHANGE : null };
  };
  const baseTimes = await recordedTimes(tx, base);
  base.forEach((event, index) => {
    const { counts, held } = keep(event, baseTimes[index]);
    if (counts || held) result.push({ ...event, held });
  });
  // The other way each side can count, read once.
  for (const side of ["sales", "purchases"] as const) {
    const other = changes.find((change) => countsWhenSettled(change.to, side) !== countsWhenSettled(period.basis, side));
    if (!other) continue;
    const events = (await readGstEvents(tx, other.to, period.start, period.end)).filter(
      (event) =>
        event.line.side === side &&
        !event.secondHand &&
        event.line.documentType !== "bank_transaction" &&
        event.line.documentType !== "livestock_rations",
    );
    const times = await recordedTimes(tx, events);
    events.forEach((event, index) => {
      const { counts, held } = keep(event, times[index]);
      if (counts) result.push({ ...event, held });
    });
  }
  return result;
}
