import { businessTimeZone, isoDateAt } from "@/lib/dates";
import { addDays, monthEndOf } from "@/lib/financial-year";

export const frequencies = ["off", "daily", "weekly", "monthly"] as const;
export type Frequency = typeof frequencies[number];
export const reviewKinds = ["bank", "drafts", "close"] as const;
export type ReviewKind = typeof reviewKinds[number];
export const reviews = {
  bank: { title: "Unreconciled bank lines", href: "/operations/bank-accounts" },
  drafts: { title: "Draft invoices and bills", href: "/operations/invoices?show=drafts" },
  close: { title: "Previous month’s close", href: "/operations/period-close" },
};

export function nextReview(today: string, cadence: Frequency) {
  if (cadence === "off") return null;
  if (cadence === "monthly") return addDays(monthEndOf(today), 1);
  if (cadence === "weekly") {
    const day = new Date(today + "T00:00:00Z").getUTCDay();
    return addDays(today, 7 - ((day + 6) % 7));
  }
  return addDays(today, 1);
}

/** Most recent local date whose 07:00 start has passed. */
export function reviewDate(now: Date, zone = businessTimeZone()) {
  const today = isoDateAt(now, zone);
  const hour = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", hourCycle: "h23" }).format(now);
  return Number(hour) >= 7 ? today : addDays(today, -1);
}
