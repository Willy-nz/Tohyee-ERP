/*
 * The shared calendar's pure parts, for the server and the screen (SC1-SC5):
 * labels, repeats and which days an event falls on.
 */

export const EVENT_LABELS = ["family", "business"] as const;
export type EventLabel = (typeof EVENT_LABELS)[number];

export const EVENT_REPEATS = ["weekly", "fortnightly", "four_weekly", "monthly", "yearly"] as const;
export type EventRepeat = (typeof EVENT_REPEATS)[number];
export const EVENT_REPEAT_WORDS: Record<EventRepeat, string> = {
  weekly: "Every week",
  fortnightly: "Every 2 weeks",
  four_weekly: "Every 4 weeks",
  monthly: "Every month",
  yearly: "Every year",
};

export type SharedEvent = {
  id: string;
  /** Unique in a list: the id with this date, as a repeat's dates share the id. */
  key: string;
  title: string;
  label: EventLabel;
  /** This one of its dates; `seriesStart` is the first. */
  date: string;
  endDate: string;
  seriesStart: string;
  startTime: string | null;
  endTime: string | null;
  notes: string | null;
  repeat: EventRepeat | null;
  repeatUntil: string | null;
  /** Goes up with each change; a change must name the one it was made to (SC6). */
  version: number;
};

/** A Workshop job's due day (SC5): worked out from the job, changed in Workshop. */
export type DueJob = { jobId: string; date: string; title: string };

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** The start's day `months` later, or that month's last day when it's shorter (SC3). */
function monthsAfter(start: string, months: number): string {
  const [year, month, day] = start.split("-").map(Number);
  const last = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, last))).toISOString().slice(0, 10);
}

const EVERY: Record<EventRepeat, { days: number } | { months: number }> = { weekly: { days: 7 }, fortnightly: { days: 14 }, four_weekly: { days: 28 }, monthly: { months: 1 }, yearly: { months: 12 } };

/** The first days of an event's dates that touch `from` to `to`, counting ones already under way (SC2, SC3). */
export function startsInRange(event: { start: string; end: string; repeat: EventRepeat | null; until: string | null; skips: readonly string[] }, from: string, to: string): string[] {
  const reach = addDays(from, -daysBetween(event.start, event.end));
  if (!event.repeat) return event.start <= to && event.start >= reach ? [event.start] : [];
  const every = EVERY[event.repeat];
  const nth = (step: number) => ("days" in every ? addDays(event.start, step * every.days) : monthsAfter(event.start, step * every.months));
  // Start a step early, so a long or clamped month is never missed.
  const away = daysBetween(event.start, reach);
  const last = event.until && event.until < to ? event.until : to;
  const dates: string[] = [];
  for (let step = Math.max(0, Math.floor(away / ("days" in every ? every.days : every.months * 31)) - 1); nth(step) <= last; step += 1) {
    const date = nth(step);
    if (date >= reach && !event.skips.includes(date)) dates.push(date);
  }
  return dates;
}
