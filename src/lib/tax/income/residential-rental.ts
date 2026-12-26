/*
 * What Tohyee doesn't work out for residential rental property (ITX71), from
 * IRD's "Ring-fencing" and "Property interest rules" pages. Tohyee can't tell
 * a residential rental from other income and expenses, so it warns instead of
 * guessing. Pure and browser-safe.
 */

/** From this date residential property interest is deductible in full again (80% in the year before it). */
export const RESIDENTIAL_INTEREST_IN_FULL_FROM = "2025-04-01";

/** The warning for an income year starting on `yearStart`. */
export function residentialRentalWarning(yearStart: string): string {
  const interest =
    yearStart < RESIDENTIAL_INTEREST_IN_FULL_FROM
      ? " It also doesn't limit residential property interest, which was 80% deductible from 1 April 2024 to 31 March 2025 (less before that) unless an exemption applied."
      : "";
  return `Tohyee doesn't ring-fence residential rental losses. Usually a residential rental loss can't reduce other income: it carries forward against residential income.${interest} If there's a residential rental, work these out and add an adjustment.`;
}

/** For the return notes, about moving rents to their own box. */
export function rentalBoxNote(totalBox: string): string {
  return `A residential rental that makes a loss is different: usually the loss is ring-fenced, so it can't reduce other income and box ${totalBox} goes up. Tohyee doesn't work that out, or the limit on residential property interest before 1 April 2025. Add an adjustment first.`;
}
