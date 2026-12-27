import type { OrgTx } from "@/lib/db/org-transaction";
import { formatDate } from "@/lib/format";
import { add, cmp, dec, type Decimal, divide, isNegative, isPositive, isZero, mul, sub, toFixedString, ZERO_DECIMAL } from "@/lib/money/decimal";
import type { PayFrequency } from "@/lib/payroll/groups";
import { eachDay, weekdayIndex } from "@/lib/payroll/leave/dates";
import type { UnpaidLeave } from "@/lib/payroll/leave/annual";
import { ordinaryPayForHours, type PatternDay, patternDayHours, type PayRateBasis, type WorkPattern } from "@/lib/payroll/leave/work-pattern";
import type { EmployeeFacts } from "@/lib/payroll/leave-facts";
import type { WorkedLine } from "@/lib/payroll/leave-pay-runs";
import { lineAmount, salaryForPeriod } from "@/lib/payroll/pay-calculation";

/**
 * An employee's usual pay on a draft (HL2, TS8, LTF1-LTF3, LTF7): the usual
 * week less leave, public holidays and unpaid leave, or their approved
 * timesheets' hours with the usual week's agreed extras. Callers check
 * payroll access.
 */

export type HolidayDays = Map<string, { otherwiseWorking: boolean; hoursWorked: Decimal }>;

/** The unpaid leave a date is in. */
export function unpaidOn(facts: Pick<EmployeeFacts, "unpaid">, date: string): UnpaidLeave | null {
  return facts.unpaid.find((leave) => leave.start <= date && leave.end >= date) ?? null;
}

/**
 * Whether a public holiday inside unpaid leave would otherwise have been a
 * working day, when nobody has decided it (LTF1; Employment NZ): no during
 * parental leave or planned time off. For the other reasons it depends on
 * the person's leave, agreement and circumstances, so a person decides (null).
 */
export function holidayInUnpaidLeave(leave: UnpaidLeave): false | null {
  return leave.reason === "parental" || leave.reason === "other" ? false : null;
}

export type UsualPay = {
  /** Null when hours vary and the starting hours needn't change. */
  lines: WorkedLine[] | null;
  /** Why the usual pay needs a person; only matters while it's Tohyee's own. */
  problems: string[];
};

type Input = {
  frequency: PayFrequency;
  facts: EmployeeFacts;
  pattern: WorkPattern;
  rate: PayRateBasis;
  from: string;
  to: string;
  holidayDays: HolidayDays;
  /** Days booked as leave. */
  booked: ReadonlySet<string>;
  /** Hours worked on a day partly taken as leave. */
  partDays: ReadonlyMap<string, Decimal>;
  /** The draft has an Ordinary time line Tohyee worked out before. */
  hasTimesheetLine: boolean;
};

/** Approved timesheets cover every day, so they give an hourly employee's hours. */
export function coveredByTimesheets(facts: EmployeeFacts, rate: PayRateBasis, from: string, to: string): boolean {
  const days = eachDay(from, to);
  return rate.payBasis === "hourly" && days.length > 0 && days.every((date) => facts.timesheetDays.has(date));
}

/** The timesheets' hours less public holidays, whose hours have their own line. */
export function timesheetHoursLessHolidays(facts: EmployeeFacts, from: string, to: string, holidays: { has(date: string): boolean }): Decimal {
  return eachDay(from, to).reduce((total, date) => (holidays.has(date) ? total : add(total, dec(facts.timesheetHours.get(date) ?? "0"))), ZERO_DECIMAL);
}

function ordinaryLine(fields: Partial<WorkedLine> & { amount: string; description: string }): WorkedLine {
  return { kind: "ordinary_time", payItemId: null, source: "usual_pay", quantity: null, rate: null, regular: null, leave: null, ...fields };
}

function hourlyLine(hours: Decimal, rate: PayRateBasis, description: string): WorkedLine {
  const quantity = toFixedString(hours, 2);
  return ordinaryLine({ quantity, rate: rate.hourlyRate!, amount: lineAmount(quantity, rate.hourlyRate!), description });
}

type ExtraTotal = { kind: "overtime" | "allowance"; hours: Decimal; multiplier: string | null; amount: Decimal; count: number; regular: boolean };

/** Puts a day's hours into ordinary time, then the day's agreed extras. Returns the ordinary hours. */
function takeDay(day: PatternDay, worked: Decimal, extras: Map<string, ExtraTotal>): Decimal {
  const least = (a: Decimal, b: Decimal) => (cmp(a, b) < 0 ? a : b);
  const ordinary = least(worked, dec(day.ordinaryHours));
  let left = sub(worked, ordinary);
  for (const extra of day.extras) {
    const entry = extras.get(extra.payItemId) ?? { kind: extra.kind, hours: ZERO_DECIMAL, multiplier: extra.multiplier, amount: ZERO_DECIMAL, count: 0, regular: extra.regular };
    if (extra.kind === "overtime") {
      const hours = least(left, dec(extra.hours ?? "0"));
      left = sub(left, hours);
      entry.hours = add(entry.hours, hours);
    } else {
      entry.amount = add(entry.amount, dec(extra.amount ?? "0"));
      entry.count += 1;
    }
    extras.set(extra.payItemId, entry);
  }
  return ordinary;
}

/** Overtime before allowances, as pay runs order kinds. */
function extraLines(extras: Map<string, ExtraTotal>, rate: PayRateBasis): WorkedLine[] {
  const lines: WorkedLine[] = [];
  for (const [payItemId, entry] of [...extras].sort((a, b) => (a[1].kind === b[1].kind ? 0 : a[1].kind === "overtime" ? -1 : 1))) {
    const base = { payItemId, source: "usual_pay" as const, regular: entry.regular, leave: null };
    if (entry.kind === "overtime") {
      if (!isPositive(entry.hours)) continue;
      const lineRate = toFixedString(mul(dec(rate.hourlyRate!), dec(entry.multiplier ?? "1")), 6);
      const hours = toFixedString(entry.hours, 2);
      lines.push({ ...base, kind: "overtime", quantity: hours, rate: lineRate, amount: lineAmount(hours, lineRate), description: "From the usual week" });
    } else if (isPositive(entry.amount)) {
      lines.push({
        ...base,
        kind: "allowance",
        quantity: null,
        rate: null,
        amount: toFixedString(entry.amount, 2),
        description: `From the usual week: ${entry.count} day${entry.count === 1 ? "" : "s"}`,
      });
    }
  }
  return lines;
}

const hoursText = (value: Decimal) => toFixedString(value, 4).replace(/\.?0+$/, "");

/** Timesheets that can't be right beside the period's leave and holiday records. */
function timesheetClashes(input: Input): string[] {
  const { facts, from, to, holidayDays, booked, partDays } = input;
  const problems: string[] = [];
  for (const date of eachDay(from, to)) {
    const hours = dec(facts.timesheetHours.get(date) ?? "0");
    if (!isPositive(hours)) continue;
    const holiday = holidayDays.get(date);
    const said = `${facts.name}'s timesheet has ${hoursText(hours)} hours on ${formatDate(date)}`;
    if (holiday) {
      if (cmp(holiday.hoursWorked, hours) !== 0) problems.push(`${said}, but the public holiday record says ${hoursText(holiday.hoursWorked)}. Make them the same.`);
    } else if (unpaidOn(facts, date)) problems.push(`${said}, a day of unpaid leave. Fix the timesheet or the unpaid leave.`);
    else if (booked.has(date) && !partDays.has(date)) problems.push(`${said}, a day booked as leave. Fix the timesheet or the booking.`);
  }
  return problems;
}

/** The usual week's hours and extras on the days a timesheet shows were worked (TS8, LTF2). */
function fromTimesheets(input: Input, days: PatternDay[]): UsualPay {
  const { facts, rate, from, to, holidayDays } = input;
  const extras = new Map<string, ExtraTotal>();
  const hasExtras = days.some((day) => day.extras.length > 0);
  const hasOvertime = days.some((day) => day.extras.some((extra) => extra.kind === "overtime"));
  const unclear: string[] = [];
  let ordinary = ZERO_DECIMAL;
  for (const date of eachDay(from, to)) {
    const worked = dec(facts.timesheetHours.get(date) ?? "0");
    if (holidayDays.has(date) || !isPositive(worked)) continue;
    const day = days[weekdayIndex(date)];
    const usual = patternDayHours(day);
    const agreed = cmp(worked, usual) < 0 ? worked : usual;
    const more = sub(worked, agreed);
    // Hours over the usual ones are ordinary time (TS8), but with agreed extras they might not be: a person says.
    if (isPositive(more) && (hasOvertime || (hasExtras && isZero(usual)))) unclear.push(formatDate(date));
    if (isPositive(agreed)) ordinary = add(ordinary, takeDay(day, agreed, extras));
    ordinary = add(ordinary, more);
  }
  const problems = timesheetClashes(input);
  if (unclear.length > 0) {
    problems.push(
      `${facts.name}'s timesheet has more hours than their usual week on ${unclear.join(", ")}, so Tohyee can't tell what overtime or allowances apply. Check them under Edit pay (untick the usual pay) and save.`,
    );
  }
  return { lines: [hourlyLine(ordinary, rate, "From approved timesheets"), ...extraLines(extras, rate)], problems };
}

/**
 * A salary for the ordinary hours worked: the period's salary × their share
 * of its usual hours. A month isn't a whole number of weeks, so leave and
 * public holidays come off a monthly salary at the same day's pay they're
 * paid at (the salary ÷ 52 by the usual week), not at the month's share, and
 * the two add back to the salary (LTF7). Unpaid days are always the share.
 */
function salaryLine(input: Input, hours: { all: Decimal; worked: Decimal; unpaid: Decimal }): WorkedLine {
  const { frequency, pattern, rate } = input;
  const salary = dec(salaryForPeriod(rate.annualSalary!, frequency));
  const share = (part: Decimal) => (cmp(part, hours.all) === 0 ? salary : divide(mul(salary, part), hours.all, 10));
  let amount = ZERO_DECIMAL;
  if (!isZero(hours.all)) {
    if (frequency === "monthly") {
      const paidAway = sub(sub(hours.all, hours.unpaid), hours.worked);
      amount = share(sub(hours.all, hours.unpaid));
      if (isPositive(paidAway)) amount = sub(amount, ordinaryPayForHours(pattern, rate, paidAway));
      if (isNegative(amount)) amount = ZERO_DECIMAL;
    } else amount = share(hours.worked);
  }
  return ordinaryLine({
    amount: toFixedString(amount, 2),
    description: cmp(hours.worked, hours.all) === 0 ? "From the usual week" : `From the usual week: ${hoursText(hours.worked)} of ${hoursText(hours.all)} ordinary hours`,
  });
}

export function usualPayLines(input: Input): UsualPay {
  const { facts, pattern, rate, from, to, holidayDays, booked, partDays } = input;
  const covered = coveredByTimesheets(facts, rate, from, to);
  if (pattern.kind !== "fixed") {
    if (!covered) return { lines: null, problems: [] };
    const worked = eachDay(from, to).some((date) => holidayDays.has(date) && isPositive(dec(facts.timesheetHours.get(date) ?? "0")));
    // Hours on a public holiday have their own line, so they come out of ordinary time once (LTF3). A line already taken
    // from timesheets follows them when they're corrected, and approved timesheets with no hours are 0, not the usual hours.
    const hours = timesheetHoursLessHolidays(facts, from, to, holidayDays);
    const needed = worked || input.hasTimesheetLine || isZero(hours);
    const lines = needed ? [hourlyLine(hours, rate, worked ? "From approved timesheets, less public holidays worked" : "From approved timesheets")] : null;
    return { lines, problems: timesheetClashes(input) };
  }
  if (covered) return fromTimesheets(input, pattern.days);
  const extras = new Map<string, ExtraTotal>();
  const hours = { all: ZERO_DECIMAL, worked: ZERO_DECIMAL, unpaid: ZERO_DECIMAL };
  for (const date of eachDay(from, to)) {
    const day = pattern.days[weekdayIndex(date)];
    const ordinary = dec(day.ordinaryHours);
    hours.all = add(hours.all, ordinary);
    if (!isPositive(patternDayHours(day))) continue;
    const holiday = holidayDays.get(date);
    if (holiday) {
      if (!holiday.otherwiseWorking && !isPositive(holiday.hoursWorked)) hours.unpaid = add(hours.unpaid, ordinary);
      continue;
    }
    if (unpaidOn(facts, date)) {
      hours.unpaid = add(hours.unpaid, ordinary);
      continue;
    }
    const part = partDays.get(date);
    if (booked.has(date) && !part) continue;
    hours.worked = add(hours.worked, takeDay(day, part ?? patternDayHours(day), extras));
  }
  const main = rate.payBasis === "hourly" ? hourlyLine(hours.worked, rate, "From the usual week") : salaryLine(input, hours);
  return { lines: [main, ...extraLines(extras, rate)], problems: [] };
}

/** How an employee's earnings on a draft were entered. */
export type EarningsEntry = { entry: "default" | "worked_out" | "by_hand" | null; enteredAt: string | null; hasUsual: boolean; hasTyped: boolean; ordinaryHours: string | null };

export async function earningsEntry(tx: OrgTx, runId: string, employeeId: string): Promise<EarningsEntry> {
  const result = await tx.query<{ entry: EarningsEntry["entry"]; entered_at: string | null; usual: boolean | null; typed: boolean | null; ordinary: string | null }>(
    `select pe.earnings_entry as entry, pe.earnings_entered_at::text as entered_at,
            bool_or(l.source = 'usual_pay') as usual,
            bool_or(l.source = 'typed' and l.back_pay_for_pay_run_id is null) as typed,
            (sum(l.quantity) filter (where p.kind = 'ordinary_time' and l.source <> 'leave'))::text as ordinary
       from payroll_pay_run_employees pe
       left join payroll_pay_run_lines l on l.pay_run_id = pe.pay_run_id and l.employee_id = pe.employee_id
       left join payroll_pay_items p on p.id = l.pay_item_id
      where pe.pay_run_id::text = $1 and pe.employee_id::text = $2
      group by pe.earnings_entry, pe.earnings_entered_at`,
    [runId, employeeId],
  );
  const row = result.rows[0];
  return { entry: row?.entry ?? null, enteredAt: row?.entered_at ?? null, hasUsual: row?.usual ?? false, hasTyped: row?.typed ?? false, ordinaryHours: row?.ordinary ?? null };
}

/**
 * Whether the usual pay is still Tohyee's to work out: while the draft has
 * Tohyee's usual pay lines or its untouched starting line, or nothing typed.
 */
export function earningsAreTohyees(entry: EarningsEntry): boolean {
  return entry.hasUsual || !entry.hasTyped || entry.entry === "default";
}

/**
 * Why a person must check the earnings before approval, or null (LTF1, LTF3).
 * Tohyee can't take unpaid leave off earnings it didn't work out, or leave
 * and public holidays off the starting hours of someone whose hours vary.
 * Saving their pay after the last such record settles it, and so do approved
 * timesheets whose hours are the ones being paid.
 */
export async function earningsToCheck(
  tx: OrgTx,
  run: { id: string; period_start: string; period_end: string },
  employeeId: string,
  name: string,
  work: { varies: boolean; hasLeave: boolean; timesheetHours: string | null },
): Promise<string | null> {
  const found = await tx.query<{ unpaid: boolean; settled: boolean }>(
    `with records as (
       select 'unpaid' as kind, created_at as at from payroll_unpaid_leave
        where employee_id::text = $2 and status = 'active' and start_date <= $4 and end_date >= $3
       union all select 'other', decided_at from payroll_public_holiday_decisions
        where employee_id::text = $2 and status = 'current' and holiday_date between $3 and $4 and $5
       union all select 'other', created_at from payroll_leave_bookings
        where employee_id::text = $2 and status = 'booked' and start_date <= $4 and end_date >= $3 and $5
     )
     select coalesce(bool_or(kind = 'unpaid'), false) as unpaid,
            coalesce((select earnings_entry = 'by_hand' and earnings_entered_at >= coalesce((select max(at) from records), earnings_entered_at)
                        from payroll_pay_run_employees where pay_run_id::text = $1 and employee_id::text = $2), false) as settled
       from records`,
    [run.id, employeeId, run.period_start, run.period_end, work.varies],
  );
  const { unpaid, settled } = found.rows[0];
  if (settled || (!unpaid && !(work.varies && work.hasLeave))) return null;
  if (work.timesheetHours !== null) {
    const { ordinaryHours } = await earningsEntry(tx, run.id, employeeId);
    if (cmp(dec(ordinaryHours ?? "0"), dec(work.timesheetHours)) === 0) return null;
  }
  const why = unpaid ? "unpaid leave" : "leave or a public holiday";
  return `${name} has ${why} in this pay period, and Tohyee can't tell whether Ordinary time leaves it out. Check it under Edit pay and save.`;
}

/** Notes for unpaid leave taken off Tohyee's usual pay. The reason is private, so it's never said. */
export function unpaidLeaveNotes(facts: EmployeeFacts, from: string, to: string): string[] {
  return facts.unpaid
    .filter((leave) => leave.start <= to && leave.end >= from)
    .map((leave) => {
      const start = leave.start > from ? leave.start : from;
      const end = leave.end < to ? leave.end : to;
      return `Unpaid leave ${formatDate(start)}${end === start ? "" : ` to ${formatDate(end)}`} is taken off the usual pay.`;
    });
}

