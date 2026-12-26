import { addDays } from "@/lib/farming/farm-words";
import { cmp, dec, divide, toPlainString } from "@/lib/money/decimal";

/*
 * Treatments, withholding and product stock rules (examples TRT1-TRT8, common NZ practice, not yet reviewed). Browser-safe.
 *
 * Withholding periods come from the product's label. Tohyee keeps what the
 * person enters and never supplies one.
 */

export const LABEL_NOTE = "Withholding periods come from the product label. Tohyee keeps what you enter and never fills one in.";

/** The longest withholding Tohyee takes, so a blank one can't matter after it. */
export const LONGEST_WITHHOLDING_DAYS = 1000;

/**
 * Safe for slaughter from (TRT1). With the time given, that time plus the
 * days, exactly: 5 pm on 1 Oct with 14 days is 5 pm on 15 Oct
 * ("2026-10-15T17:00"), as the morning of the 15th is too soon. With no
 * time given the days count from the end of the treatment day, so the whole
 * of the date returned is safe: 1 Oct with 14 days is 16 Oct. Nil (0) is
 * the day of treatment.
 */
export function meatSafeOn(treatedOn: string, days: number | null, givenTime: string | null = null, timeZone = TREATMENT_TIME_ZONE): string | null {
  if (days === null) return null;
  if (days === 0) return treatedOn;
  const elapsed = milkSafeFrom(treatedOn, days * 24, givenTime, timeZone);
  // When clocks go back, whole days end an hour earlier by the clock: the same time of day is kept, to be safe.
  return givenTime ? laterDate(elapsed, `${addDays(treatedOn, days)}T${givenTime}`) : elapsed;
}

export const TREATMENT_TIME_ZONE = "Pacific/Auckland";

/** "7:30" or "07:30" as "07:30"; null when blank; undefined when it isn't a time. */
export function parseTimeGiven(text: string | null | undefined): string | null | undefined {
  if (text === null || text === undefined || text.trim() === "") return null;
  const match = /^(\d{1,2}):(\d{2})(?::00)?$/.exec(text.trim());
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return undefined;
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

/** The farm's local wall time on a date as an instant, in a time zone (daylight saving included). */
function localInstant(date: string, time: string, timeZone: string): number {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const offset = (at: number) => {
    const parts = new Intl.DateTimeFormat("en-NZ", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(at));
    const get = (type: string) => Number(parts.find((part) => part.type === type)!.value);
    return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute")) - at;
  };
  let instant = guess - offset(guess);
  instant = guess - offset(instant);
  return instant;
}

/** An instant as the farm's local "YYYY-MM-DDTHH:MM". */
function localText(instant: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-NZ", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(instant));
  const get = (type: string) => parts.find((part) => part.type === type)!.value;
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

export type MilkBasis = "time_given" | "end_of_day";

/**
 * Milk safe from (TRT2). With the time given (the farm's
 * local time), it's that time plus the label's hours, exactly: given 7:30
 * am on 1 Oct with 96 hours is 7:30 am on 5 Oct ("2026-10-05T07:30"),
 * across a daylight saving change too. With no time given, the hours count
 * from the end of the treatment day: 96 hours from 1 Oct is 6 Oct (a date).
 * Nil (0) is the time given, or the day of treatment.
 */
export function milkSafeFrom(treatedOn: string, hours: number | null, givenTime: string | null = null, timeZone = TREATMENT_TIME_ZONE): string | null {
  if (hours === null) return null;
  if (givenTime) return localText(localInstant(treatedOn, givenTime, timeZone) + hours * 3_600_000, timeZone);
  if (hours === 0) return treatedOn;
  return addDays(treatedOn, 1 + Math.ceil(hours / 24));
}

export function milkBasis(givenTime: string | null): MilkBasis {
  return givenTime ? "time_given" : "end_of_day";
}

/** "7:30 am" from "07:30". */
export function timeText(time: string): string {
  const [hh, mm] = time.split(":").map(Number);
  return `${hh % 12 === 0 ? 12 : hh % 12}:${String(mm).padStart(2, "0")} ${hh < 12 ? "am" : "pm"}`;
}

/** How the milk date was counted, for the screens: "from 7:30 am" or "from end of day, no time given". */
export function milkBasisText(givenTime: string | null): string {
  return givenTime ? `from ${timeText(givenTime)}` : "from end of day, no time given";
}

/** A safe date or date-time in words: "6 Oct" or "5 Oct 7:30 am" (`date` formats the day). */
export function safeText(value: string, date: (iso: string) => string = (iso) => iso): string {
  const [day, time] = value.split("T");
  return time ? `${date(day)} ${timeText(time)}` : date(day);
}

/** The later of two dates (either may be null). */
export function laterDate(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}

/** A treatment whose withholding was left blank: not entered, never nil. */
export type WithholdingGap = { treatmentId: string; product: string; treatedOn: string; missing: "meat" | "milk" | "both" };

export type Withholding = {
  /** A date (safe all that day) or a local "YYYY-MM-DDTHH:MM" (safe from that time). */
  meatSafeOn: string | null;
  milkSafeFrom: string | null;
  /** Treatments with a blank withholding, newest first: whether it's safe isn't known. Left out when there are none. */
  notEntered?: WithholdingGap[];
};

/** Kinds milked for sale: a blank milk withholding on its own is only asked about for these. */
const MILKED_KINDS: readonly string[] = ["dairy_cattle", "goats_dairy"];

/** What's missing from a treatment's withholding, for stock of this kind; null when nothing is. */
export function missingWithholding(kind: string | null, meat: number | null, milk: number | null): WithholdingGap["missing"] | null {
  if (meat === null) return milk === null ? "both" : "meat";
  return milk === null && (kind === null || MILKED_KINDS.includes(kind)) ? "milk" : null;
}

/** The later of each date, and every blank one once. */
export function combineWithholding(a: Withholding | null, b: Withholding | null): Withholding | null {
  if (!a || !b) return a ?? b;
  const gaps = [...(a.notEntered ?? []), ...(b.notEntered ?? []).filter((gap) => !a.notEntered?.some((other) => other.treatmentId === gap.treatmentId))].sort(newestFirst);
  return { meatSafeOn: laterDate(a.meatSafeOn, b.meatSafeOn), milkSafeFrom: laterDate(a.milkSafeFrom, b.milkSafeFrom), ...(gaps.length ? { notEntered: gaps } : {}) };
}

export function newestFirst(a: WithholdingGap, b: WithholdingGap): number {
  return a.treatedOn === b.treatedOn ? Number(b.treatmentId) - Number(a.treatmentId) : a.treatedOn < b.treatedOn ? 1 : -1;
}

/** Blank withholdings that could still matter on `today`. */
export function gapsOn(withholding: Withholding | null, today: string): WithholdingGap[] {
  return (withholding?.notEntered ?? []).filter((gap) => gap.treatedOn <= today && addDays(gap.treatedOn, LONGEST_WITHHOLDING_DAYS + 1) > today);
}

/** Whether stock is still withheld on `today` (a safe date or time after it starts), and whether a withholding is unknown because it was left blank. */
export function withheld(withholding: Withholding | null, today: string): { meat: boolean; milk: boolean; unknown: boolean } {
  return { meat: Boolean(withholding?.meatSafeOn && withholding.meatSafeOn > today), milk: Boolean(withholding?.milkSafeFrom && withholding.milkSafeFrom > today), unknown: gapsOn(withholding, today).length > 0 };
}

/** "Pour-on on 1 Oct (meat), Drench X on 3 Oct (meat and milk) and 2 more". */
export function gapsText(gaps: readonly WithholdingGap[], date: (iso: string) => string = (iso) => iso): string {
  const shown = gaps.slice(0, 3).map((gap) => `${gap.product} on ${date(gap.treatedOn)} (${gap.missing === "both" ? "meat and milk" : gap.missing})`);
  return gaps.length > 3 ? `${shown.join(", ")} and ${gaps.length - 3} more` : shown.join(", ");
}

/** The dates still to come on `today`: "safe for slaughter from 15 Oct 5:00 pm; milk safe from 6 Oct". Null when there are none. */
export function withholdingDatesText(withholding: Withholding | null, today: string, date: (iso: string) => string = (iso) => iso): string | null {
  const now = withheld(withholding, today);
  const parts = [now.meat ? `safe for slaughter from ${safeText(withholding!.meatSafeOn!, date)}` : null, now.milk ? `milk safe from ${safeText(withholding!.milkSafeFrom!, date)}` : null].filter(Boolean);
  return parts.length ? parts.join("; ") : null;
}

/** Words for a mob's withholding on `today`, blank ones too, or null when there's nothing to say. */
export function withholdingText(withholding: Withholding | null, today: string, date: (iso: string) => string = (iso) => iso): string | null {
  const gaps = gapsOn(withholding, today);
  const parts = [withholdingDatesText(withholding, today, date), gaps.length ? `not entered for ${gapsText(gaps, date)}` : null].filter(Boolean);
  return parts.length ? `Withholding: ${parts.join("; ")}` : null;
}

/** What to say when stock leaves for sale: within a withholding period, one that was never entered, or both. Null when neither. */
export function saleWarning(name: string, withholding: Withholding | null, onDate: string, date: (iso: string) => string = (iso) => iso): string | null {
  const dates = withholdingDatesText(withholding, onDate, date);
  const gaps = gapsOn(withholding, onDate);
  const parts = [dates ? `${name} is within a withholding period (${dates}).` : null, gaps.length ? `The withholding wasn't entered for ${gapsText(gaps, date)}, so check the label.` : null].filter(Boolean);
  return parts.length ? parts.join(" ") : null;
}

/** Units product stock is kept in. mL and g are turned into L and kg to add up (TRT7). */
export const STOCK_UNITS = ["L", "mL", "kg", "g", "doses", "each"] as const;
export type StockUnit = (typeof STOCK_UNITS)[number];

/** Each unit's base, and how many of it make one base unit (tractor jobs also use t). */
const BASE: Readonly<Record<string, { base: string; per: string }>> = {
  L: { base: "L", per: "1" },
  mL: { base: "L", per: "1000" },
  kg: { base: "kg", per: "1" },
  g: { base: "kg", per: "1000" },
  t: { base: "kg", per: "0.001" },
  doses: { base: "doses", per: "1" },
  each: { base: "each", per: "1" },
};

/**
 * A quantity in its unit's base (L, kg, doses, each); null for a unit Tohyee
 * doesn't know. Six places, so any amount entered (up to three places of mL
 * or g) converts exactly: 0.4 mL is 0.0004 L, not nothing.
 */
export function toBase(quantity: string, unit: string): { quantity: string; unit: string } | null {
  const entry = BASE[unit];
  if (!entry) return null;
  return { quantity: toPlainString(divide(dec(quantity), dec(entry.per), 6)), unit: entry.base };
}

/** The units a product counted in `base` can be entered in (OPF2): L or mL for litres, kg or g for kilograms. All of them before it has a unit. */
export function unitsFor(base: string | null): StockUnit[] {
  if (base === null) return [...STOCK_UNITS];
  const fits = STOCK_UNITS.filter((unit) => BASE[unit].base === base);
  return fits.length ? fits : [...STOCK_UNITS];
}

export function isPositiveQuantity(text: string): boolean {
  return /^\d+(\.\d{1,3})?$/.test(text) && cmp(dec(text), dec("0")) > 0;
}
