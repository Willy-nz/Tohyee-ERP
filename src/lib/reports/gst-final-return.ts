import type { OrgTx } from "@/lib/db/org-transaction";
import { abs, dec, isNegative, isZero, toFixedString } from "@/lib/money/decimal";
import { formatDate } from "@/lib/format";
import { outstandingGst } from "@/lib/reports/gst-basis-change";
import { countsWhenSettled, type GstAdjustment } from "@/lib/reports/gst-boxes";
import type { GstBasis } from "@/lib/tax/categories";

/**
 * NR9: the final return's debtors and creditors. Where a side counts when
 * it's paid, the GST in what's still owed hasn't been returned yet and no
 * later return will pick it up, so it's suggested here. Where a side counts
 * when it's approved, it's already been returned and nothing is suggested.
 *
 * It's worked out at the end of the return's period, not the day the
 * registration ended: a payment between the two is already in the boxes.
 */
export type GstFinalReturn = {
  asAt: string;
  /** Null when that side already counted on approval. */
  debtorsGst: string | null;
  creditorsGst: string | null;
  /** To accept or leave: nothing is added on its own. */
  suggestions: GstAdjustment[];
};

export async function finalReturnFor(tx: OrgTx, basis: GstBasis, periodEnd: string): Promise<GstFinalReturn> {
  const outstanding = await outstandingGst(tx, periodEnd);
  const debtorsGst = countsWhenSettled(basis, "sales") ? outstanding.debtorsGst : null;
  const creditorsGst = countsWhenSettled(basis, "purchases") ? outstanding.creditorsGst : null;
  const suggestions: GstAdjustment[] = [];
  const suggest = (gst: string | null, owed: string, box: "9" | "13") => {
    if (gst === null || isZero(dec(gst))) return;
    // More unused credit notes than money owed goes the other way.
    const other = box === "9" ? "13" : "9";
    suggestions.push({
      box: isNegative(dec(gst)) ? other : box,
      description: `Final return: GST on what ${owed} at ${formatDate(periodEnd)}`,
      amount: toFixedString(abs(dec(gst)), 2),
    });
  };
  suggest(debtorsGst, "customers still owed", "9");
  suggest(creditorsGst, "was still owed to suppliers", "13");
  return { asAt: periodEnd, debtorsGst, creditorsGst, suggestions };
}
