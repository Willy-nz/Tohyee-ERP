import { addDays } from "@/lib/financial-year";
import { publicHolidayYear } from "@/lib/payroll/leave/public-holiday-dates";

// Payment deadlines use national holidays. Employment information filing
// has a separate Christmas exclusion and uses payroll/tax-working-days.
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function weekdayName(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
}

/** National public holidays for a year, with those that fall on a weekend moved to the next free weekday. Null when the year isn't on Tohyee's list. */
function holidaysIn(year: number): Set<string> | null {
  const data = publicHolidayYear(year);
  if (!data) return null;
  const days = new Set(data.national.map((holiday) => holiday.date));
  for (const holiday of [...data.national].sort((a, b) => a.date.localeCompare(b.date))) {
    if (!holiday.transfer || !isWeekend(holiday.date)) continue;
    let moved = holiday.date;
    while (isWeekend(moved) || days.has(moved)) moved = addDays(moved, 1);
    days.add(moved);
  }
  return days;
}

function isWeekend(date: string): boolean {
  const day = weekdayName(date);
  return day === "Saturday" || day === "Sunday";
}

export type OnTimeBy = { date: string; holidaysChecked: boolean };

/** The date a payment due on `date` is on time by: the next business day when it's a weekend or national public holiday (ITX10). */
export function onTimeBy(date: string): OnTimeBy {
  let day = date;
  let holidaysChecked = true;
  for (;;) {
    const holidays = holidaysIn(Number(day.slice(0, 4)));
    if (!holidays) holidaysChecked = false;
    if (!isWeekend(day) && !holidays?.has(day)) return { date: day, holidaysChecked };
    day = addDays(day, 1);
  }
}
