import { ValidationError } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { add, cmp, dec, type Decimal, divide, isPositive, sub, toPlainString, ZERO_DECIMAL } from "@/lib/money/decimal";
import type { EmployeeFacts, LeaveLine } from "@/lib/payroll/leave-facts";
import { addDays, eachDay, laterOf } from "@/lib/payroll/leave/dates";
import { openingDaysBetween } from "@/lib/payroll/leave/opening";
import { NOT_SUPPORTED } from "@/lib/payroll/leave/rules";
import { usualHoursOn, weekHours } from "@/lib/payroll/leave/work-pattern";
import { weekStartOf } from "@/lib/payroll/timesheet-split";

/**
 * Which days were really worked or on paid leave, for average daily pay
 * (s 9A(2) "b"; LTF5, LTF6). A leave line keeps its own dates from when its
 * pay run was made, so a booking changed later never alters a pay already
 * made. Callers check payroll access.
 */

const DAY_TYPES = ["annual", "sick", "bereavement", "family_violence", "alternative"];

function patternOn(facts: EmployeeFacts, date: string) {
  return facts.settings.find((settings) => settings.effectiveFrom <= date)?.pattern ?? null;
}

/** The dates (and hours) a line paid. Lines from before dates were kept use the booking's own days, then the usual week. */
function lineDates(facts: EmployeeFacts, line: LeaveLine): Array<[string, string | null]> {
  if (!line.from || !line.to) return [];
  if (line.from === line.to) return [[line.from, line.hours]];
  if (line.dates) return Object.entries(line.dates).filter(([date, hours]) => date >= line.from! && date <= line.to! && isPositive(dec(hours)));
  const dates: Array<[string, string | null]> = [];
  for (const date of eachDay(line.from, line.to)) {
    const pattern = patternOn(facts, date);
    if (pattern?.kind !== "fixed") {
      throw new ValidationError(
        `${NOT_SUPPORTED}: average daily pay for ${facts.name}, whose leave from ${formatDate(line.from)} to ${formatDate(line.to)} was paid without the days it was for.`,
      );
    }
    const hours = usualHoursOn(pattern, date);
    if (isPositive(hours)) dates.push([date, toPlainString(hours)]);
  }
  return dates;
}

export type LeaveDays = {
  /** Every date on paid leave or a paid public holiday, once, with its hours when known. */
  paid: Map<string, string | null>;
  /** The hours of paid leave or public holiday on a date, beside any worked on it: a part day has only the hours off. */
  hoursOff: Map<string, Decimal>;
  unpaid: Set<string>;
  /** Whether leave alone accounts for a date with no timesheet: nothing was worked on it. */
  explains: (date: string) => boolean;
};

export function leaveDays(facts: EmployeeFacts): LeaveDays {
  const paid = new Map<string, string | null>();
  const hoursOff = new Map<string, Decimal>();
  const off = (date: string, hours: string | null) => {
    const usual = hours === null ? patternOn(facts, date) : null;
    hoursOff.set(date, hours !== null ? dec(hours) : usual?.kind === "fixed" ? usualHoursOn(usual, date) : ZERO_DECIMAL);
  };
  const booked = new Set<string>();
  for (const line of facts.lines) {
    if (line.leaveType === "public_holiday" && line.holidayDate) {
      paid.set(line.holidayDate, line.hours);
      // With hours that vary, the holiday has none of its own: it counts as an average day of the agreed week (s 17).
      const pattern = line.hours === null ? patternOn(facts, line.holidayDate) : null;
      off(line.holidayDate, pattern?.kind === "varies" ? toPlainString(divide(dec(pattern.weekHours), dec(pattern.weekDays), 4)) : line.hours);
    }
    if (!DAY_TYPES.includes(line.leaveType)) continue;
    // Part-days worked aren't days away.
    if (line.basis.partDayHoursWorked) {
      if (line.from) {
        paid.set(line.from, line.hours);
        // Without a part-day agreement the line keeps the whole day's hours, though only the hours off were paid.
        const whole = line.unitHours ?? line.hours;
        off(line.from, whole === null ? null : toPlainString(sub(dec(whole), dec(String(line.basis.partDayHoursWorked)))));
      }
      continue;
    }
    for (const [date, hours] of lineDates(facts, line)) {
      paid.set(date, hours);
      off(date, hours);
    }
    if (line.bookedFrom && line.bookedTo) for (const date of eachDay(line.bookedFrom, line.bookedTo)) booked.add(date);
  }
  const unpaid = new Set<string>();
  for (const leave of facts.unpaid) for (const date of eachDay(leave.start, leave.end)) unpaid.add(date);

  // A whole agreed week (s 17) taken as leave explains the rest of that week too.
  const wholeWeek = (date: string): boolean => {
    const pattern = patternOn(facts, date);
    if (!pattern) return false;
    const start = weekStartOf(date, facts.timesheetFirstDay);
    let hours = ZERO_DECIMAL;
    for (const day of eachDay(start, addDays(start, 6))) {
      const onDay = paid.get(day);
      if (booked.has(day) && onDay) hours = add(hours, dec(onDay));
    }
    return isPositive(hours) && cmp(hours, weekHours(pattern)) >= 0;
  };
  return { paid, hoursOff, unpaid, explains: (date) => unpaid.has(date) || booked.has(date) || wholeWeek(date) };
}

/** A date's leave hours for splitting a pay period's earnings, or null when leave doesn't explain the date. */
export function leaveHoursOn(days: LeaveDays, date: string): Decimal | null {
  return days.explains(date) ? (days.hoursOff.get(date) ?? ZERO_DECIMAL) : null;
}

/**
 * The whole or part days worked or on paid leave (s 9A(2) "b"): days with
 * approved timesheet hours or paid leave in weeks with timesheets; the usual
 * working days of a fixed week otherwise (less unpaid leave). For hours that
 * vary, a week without a timesheet counts only when leave explains it;
 * otherwise it's refused, never taken as no work.
 */
export function daysWorkedOrPaid(facts: EmployeeFacts, from: string, to: string): number {
  const days = leaveDays(facts);
  let count = openingDaysBetween(facts.opening?.earnings.filter((row) => row.periodEnd >= from && row.periodStart <= to) ?? [], from, to);
  for (const period of facts.periods) {
    if (period.openingDays !== undefined) continue;
    for (const date of eachDay(laterOf(period.periodStart, from), period.periodEnd < to ? period.periodEnd : to)) {
      if (date < facts.startDate || (facts.finishDate && date > facts.finishDate)) continue;
      if (facts.timesheetDays.has(date)) {
        if (isPositive(dec(facts.timesheetHours.get(date) ?? "0")) || days.paid.has(date)) count += 1;
        continue;
      }
      const pattern = patternOn(facts, date);
      if (pattern?.kind === "fixed") {
        if (isPositive(usualHoursOn(pattern, date)) && (!days.unpaid.has(date) || days.paid.has(date))) count += 1;
        continue;
      }
      if (!days.explains(date)) {
        throw new ValidationError(
          `${NOT_SUPPORTED}: average daily pay for ${facts.name}, whose hours vary, without approved timesheets for ${formatDate(period.periodStart)} to ${formatDate(period.periodEnd)} (the days worked aren't known). If they didn't work that week, submit and approve its timesheet with no hours.`,
        );
      }
      if (days.paid.has(date)) count += 1;
    }
  }
  return count;
}
