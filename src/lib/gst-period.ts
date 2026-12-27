import { ValidationError } from "@/lib/errors";

/*
 * The GST period setting (GP1-GP6). Shared with the browser, so no server
 * imports here. Working out periods from it is in `reports/gst-boxes.ts`.
 */

/** A return covers this many whole calendar months. */
export const GST_RETURN_PERIOD_MONTHS = [1, 2, 6] as const;

/**
 * How often the organisation files GST, and which months its periods end in
 * (IRD: monthly, two-monthly or six-monthly; two-monthly periods end in odd
 * or even months). `endMonth` is the first month of the year a period ends
 * in: 1 for monthly, 1 (odd) or 2 (even) for two-monthly, and 1-6 for
 * six-monthly (3 is March and September).
 */
export type GstPeriodSetting = { months: 1 | 2 | 6; endMonth: number };

/** The setting from any month a period ends in (e.g. two-monthly ending in September is odd months: 1). */
export function gstPeriodSetting(months: number, anyEndMonth: number): GstPeriodSetting {
  if (!(GST_RETURN_PERIOD_MONTHS as readonly number[]).includes(months)) {
    throw new ValidationError("The GST filing frequency is monthly (1), two-monthly (2) or six-monthly (6).");
  }
  if (!Number.isInteger(anyEndMonth) || anyEndMonth < 1 || anyEndMonth > 12) {
    throw new ValidationError("The month a GST period ends in is a month number from 1 to 12.");
  }
  return { months: months as GstPeriodSetting["months"], endMonth: ((anyEndMonth - 1) % months) + 1 };
}
