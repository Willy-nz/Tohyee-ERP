import { businessTimeZone } from "@/lib/dates";

/** A moment as the business's own clock shows it: "2026-12-29 20:55:00". */
export function wallClock(iso: string): string {
  return new Date(iso).toLocaleString("sv-SE", { timeZone: businessTimeZone() });
}
