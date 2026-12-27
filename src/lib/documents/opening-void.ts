import { ValidationError } from "@/lib/errors";
import { dec, isZero } from "@/lib/money/decimal";
import { requireOneOf } from "@/lib/validation";

/**
 * Why an opening invoice or bill (brought in from the old system) is voided
 * (IM29). Its GST was returned before Tohyee, so taking it back depends on
 * the reason: one brought in by mistake changes no GST, while one whose
 * supply was cancelled has GST to correct on the void date.
 */
export const VOID_GST_REASONS = ["entered_by_mistake", "supply_cancelled"] as const;
export type VoidGstReason = (typeof VOID_GST_REASONS)[number];

/** The reason to keep, or null when there's none to give. Asks when an opening document has GST and no reason was given. */
export function voidGstReason(noun: "invoice" | "bill", document: { isOpeningBalance: boolean; taxTotal: string }, input: unknown): VoidGstReason | null {
  const given = input === undefined || input === null || input === "" ? null : requireOneOf(input, "gstReason", VOID_GST_REASONS);
  if (!document.isOpeningBalance) {
    if (given) throw new ValidationError(`gstReason is only for opening ${noun}s, brought in from the old system. Voiding this ${noun} takes its GST back already.`);
    return null;
  }
  if (isZero(dec(document.taxTotal))) {
    if (given === "supply_cancelled") {
      throw new ValidationError(
        `This opening ${noun} was brought in without its GST, so voiding it can't correct any. If GST was returned on it before, add an adjustment to the GST return, then void it as entered by mistake.`,
      );
    }
    return given;
  }
  if (!given) {
    throw new ValidationError(
      `This ${noun} was brought in from the old system with GST of ${document.taxTotal}. Say why it's being voided (gstReason): "entered_by_mistake" changes no GST; "supply_cancelled" corrects its GST on the void date.`,
    );
  }
  return given;
}
