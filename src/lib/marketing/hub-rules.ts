import { addDays, monthEndOf } from "@/lib/financial-year";
import { add, cmp, dec, divide, isPositive, mul, mulDiv, sub, toFixedString, ZERO_DECIMAL } from "@/lib/money/decimal";

/** Hours, sales and subscriptions, worked out (MKT32-MKT34). Browser-safe. */

// Hours ------------------------------------------------------------------------------------------

/** A clock left running longer than this asks when the person stopped. */
export const LONGEST_RUN_HOURS = 12;
export type Worked = { startedAt: string; endedAt: string | null };

/** How far ahead of UTC a time zone is at a moment, in milliseconds. */
function offsetAt(at: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(at));
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second")) - Math.floor(at / 1000) * 1000;
}

/** The moment a day starts in a time zone, also on the days the clocks change. */
export function dayStart(date: string, timeZone: string): number {
  const utc = Date.parse(`${date}T00:00:00Z`);
  const first = utc - offsetAt(utc, timeZone);
  return utc - offsetAt(first, timeZone);
}

export const ranTooLong = (entry: Worked, now: number) => entry.endedAt === null && now - Date.parse(entry.startedAt) > LONGEST_RUN_HOURS * 3_600_000;

/** Whole minutes worked on each day. Work past midnight is split between its days; a clock left running too long isn't counted until someone says when it stopped. */
export function minutesByDay(entries: readonly Worked[], days: readonly string[], now: number, timeZone: string): number[] {
  return days.map((day) => {
    const from = dayStart(day, timeZone);
    const to = dayStart(addDays(day, 1), timeZone);
    const worked = entries.filter((entry) => !ranTooLong(entry, now)).reduce((total, entry) => total + Math.max(0, Math.min(to, entry.endedAt ? Date.parse(entry.endedAt) : now) - Math.max(from, Date.parse(entry.startedAt))), 0);
    return Math.floor(worked / 60_000);
  });
}

/** The average of the whole weeks given, oldest first, from the first with any work in it; null with none. */
export function averageWeek(weeks: readonly number[]): number | null {
  const first = weeks.findIndex((minutes) => minutes > 0);
  if (first < 0) return null;
  const counted = weeks.slice(first);
  return Math.round(counted.reduce((total, minutes) => total + minutes, 0) / counted.length);
}

/** "6 h 30 min", "45 min". */
export function hoursWords(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours === 0 ? `${rest} min` : rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

// Sales ------------------------------------------------------------------------------------------

/** Before this day of the month there's too little to say where it will end up. */
export const FIRST_DAY_TO_SAY = 5;

/** Where a month's sales would end at the same rate, to the dollar; null too early on, or with none. */
export function onPaceFor(soFar: string, today: string): string | null {
  const day = Number(today.slice(8, 10));
  if (day < FIRST_DAY_TO_SAY || !isPositive(dec(soFar))) return null;
  return toFixedString(mulDiv(dec(soFar), dec(monthEndOf(today).slice(8, 10)), dec(String(day)), 0), 0);
}

/** The same day last month, or its last day when it's shorter. */
export function sameDayLastMonth(today: string): string {
  const end = addDays(`${today.slice(0, 7)}-01`, -1);
  return `${end.slice(0, 7)}-${today.slice(8, 10) > end.slice(8, 10) ? end.slice(8, 10) : today.slice(8, 10)}`;
}

/** A bar's height against the tallest, from 0 to 100. */
export function barHeight(value: string, tallest: string): number {
  if (!isPositive(dec(value)) || !isPositive(dec(tallest))) return 0;
  return Math.min(100, Number(mulDiv(dec(value), dec("100"), dec(tallest), 0).units));
}
export const largest = (values: readonly string[]) => values.reduce((most, value) => (cmp(dec(value), dec(most)) > 0 ? value : most), "0");

// Subscriptions ----------------------------------------------------------------------------------

export const EVERY = ["week", "month", "year"] as const;
export type Every = (typeof EVERY)[number];
export const EVERY_WORDS: Record<Every, string> = { week: "a week", month: "a month", year: "a year" };
export const VERDICTS = ["keep", "unsure", "cancel"] as const;
export type SubscriptionVerdict = (typeof VERDICTS)[number];
export const SUBSCRIPTION_VERDICT_WORDS: Record<SubscriptionVerdict, string> = { keep: "Keep", unsure: "Not sure", cancel: "Cancel" };

const TIMES_A_YEAR: Record<Every, string> = { week: "52", month: "12", year: "1" };

/** What they come to a month and a year, one line for each currency. Cancelled ones aren't given here. */
export function subscriptionTotals(subscriptions: ReadonlyArray<{ amount: string; every: Every; currencyCode: string }>): Array<{ currencyCode: string; month: string; year: string }> {
  const years = new Map<string, typeof ZERO_DECIMAL>();
  for (const { amount, every, currencyCode } of subscriptions) years.set(currencyCode, add(years.get(currencyCode) ?? ZERO_DECIMAL, mul(dec(amount), dec(TIMES_A_YEAR[every]))));
  return [...years].sort(([a], [b]) => a.localeCompare(b)).map(([currencyCode, year]) => ({ currencyCode, month: toFixedString(divide(year, dec("12"), 2), 2), year: toFixedString(year, 2) }));
}

/** A day some weeks, months or years after another: 31 Jan and a month is 28 Feb. */
function later(date: string, every: Every, times: number): string {
  if (every === "week") return addDays(date, 7 * times);
  const [year, month, day] = date.split("-").map(Number);
  const first = new Date(Date.UTC(year, month - 1 + times * (every === "year" ? 12 : 1), 1)).toISOString().slice(0, 10);
  const last = monthEndOf(first);
  return `${first.slice(0, 7)}-${String(Math.min(day, Number(last.slice(8, 10)))).padStart(2, "0")}`;
}

/** When it next renews, from a day it did or will. */
export function nextRenewal(renewsOn: string | null, every: Every, today: string): string | null {
  if (!renewsOn) return null;
  let times = 0;
  while (later(renewsOn, every, times) < today) times += 1;
  return later(renewsOn, every, times);
}

/** Days until it renews when that's worth a mention: within 30 days for a yearly one, 7 for a monthly one. */
export function renewsSoon(next: string | null, every: Every, today: string): number | null {
  if (!next || every === "week") return null;
  const days = Math.round((Date.parse(next) - Date.parse(today)) / 86_400_000);
  return days >= 0 && days <= (every === "year" ? 30 : 7) ? days : null;
}
export const renewsWords = (days: number) => (days === 0 ? "renews today" : days === 1 ? "renews tomorrow" : `renews in ${days} days`);

export type BankPayment = { payee: string; date: string; amount: string; currencyCode: string };
export type FoundSubscription = { bankWords: string; name: string; amount: string; currencyCode: string; every: Every; times: number; lastOn: string; renewsOn: string };

/** A payee as it's compared: without the numbers banks add, which change each time. */
export function bankWords(payee: string): string {
  return payee.toLowerCase().split(/[\s*#]+/).filter((word) => word && !/\d/.test(word)).join(" ").slice(0, 200).trim();
}

/** Days between payments, the fewest it takes to be sure, and how long after the last one it's taken as stopped. */
const GAPS: Record<Every, { least: number; most: number; times: number; stopped: number }> = {
  week: { least: 6, most: 8, times: 3, stopped: 14 },
  month: { least: 26, most: 35, times: 3, stopped: 45 },
  year: { least: 350, most: 380, times: 2, stopped: 395 },
};

/** The latest payments that are steadily apart. */
function steady(payments: BankPayment[], today: string): FoundSubscription | null {
  const last = payments[payments.length - 1];
  for (const every of EVERY) {
    const { least, most, times, stopped } = GAPS[every];
    let run = 1;
    while (run < payments.length) {
      const gap = (Date.parse(payments[payments.length - run].date) - Date.parse(payments[payments.length - run - 1].date)) / 86_400_000;
      if (gap < least || gap > most) break;
      run += 1;
    }
    if (run >= times && addDays(last.date, stopped) >= today)
      return { bankWords: bankWords(last.payee), name: last.payee.slice(0, 120), amount: last.amount, currencyCode: last.currencyCode, every, times: run, lastOn: last.date, renewsOn: nextRenewal(later(last.date, every, 1), every, today)! };
  }
  return null;
}

/**
 * Payments that look like subscriptions (MKT34): the same payee, amounts within
 * 15% of each other, steadily a week, a month or a year apart. One for each
 * payee, the one paid most often. `skip` says which payees are already known.
 */
export function findSubscriptions(payments: readonly BankPayment[], today: string, skip: (words: string) => boolean = () => false): FoundSubscription[] {
  const groups = new Map<string, BankPayment[]>();
  for (const payment of payments) {
    const words = bankWords(payment.payee);
    if (!words || skip(words)) continue;
    const key = `${payment.currencyCode}:${words}`;
    groups.set(key, [...(groups.get(key) ?? []), payment]);
  }
  const best = new Map<string, FoundSubscription>();
  for (const group of groups.values()) {
    const clusters: BankPayment[][] = [];
    for (const payment of [...group].sort((a, b) => cmp(dec(a.amount), dec(b.amount)))) {
      const now = clusters[clusters.length - 1];
      if (now && cmp(sub(dec(payment.amount), dec(now[0].amount)), mul(dec(now[0].amount), dec("0.15"))) <= 0) now.push(payment);
      else clusters.push([payment]);
    }
    for (const cluster of clusters) {
      const found = steady(cluster.sort((a, b) => a.date.localeCompare(b.date)), today);
      const before = found && best.get(found.bankWords);
      if (found && (!before || found.times > before.times)) best.set(found.bankWords, found);
    }
  }
  return [...best.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// How long someone has waited --------------------------------------------------------------------

export function waitedWords(since: string, now: number): string {
  const hours = Math.floor((now - Date.parse(since)) / 3_600_000);
  return hours < 1 ? "Just now" : hours < 24 ? `${hours} h` : hours < 48 ? "1 day" : `${Math.floor(hours / 24)} days`;
}
