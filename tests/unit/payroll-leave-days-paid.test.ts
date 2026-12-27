import { describe, expect, it } from "vitest";
import { dec } from "@/lib/money/decimal";
import { daysWorkedOrPaid } from "@/lib/payroll/leave-days-paid";
import { dayWeight, type EmployeeFacts, type LeaveLine } from "@/lib/payroll/leave-facts";
import { earningsBetween } from "@/lib/payroll/leave/earnings";
import { mondayToFriday, type WorkPattern } from "@/lib/payroll/leave/work-pattern";

/** LTF5, LTF6: pay runs approved before the leave's days were kept with them. Friday 6 to Monday 9 November 2026. */
const facts = (pattern: WorkPattern, line: Partial<LeaveLine>, more: Partial<EmployeeFacts> = {}) => {
  const worked = ["02", "03", "04", "05", "10", "11", "12", "13", "14", "15"].slice(0, 8).map((day) => `2026-11-${day}`);
  return {
    name: "Pat", startDate: "2026-11-02", finishDate: null, unpaid: [], opening: null, timesheetFirstDay: 1,
    settings: [{ effectiveFrom: "2026-11-02", pattern }],
    periods: [{ payRunId: "1", periodStart: "2026-11-02", periodEnd: "2026-11-15", gross: "2400.00", irregular: "0.00" }],
    lines: [{ leaveType: "annual", from: "2026-11-06", to: "2026-11-09", hours: "16", basis: {}, ...line }],
    timesheetHours: new Map(worked.map((date) => [date, "8"])),
    timesheetDays: new Set(Array.from({ length: 14 }, (_, index) => `2026-11-${String(index + 2).padStart(2, "0")}`)),
    nilTimesheetDays: new Set<string>(),
    ...more,
  } as unknown as EmployeeFacts;
};
const varies: WorkPattern = { kind: "varies", weekHours: "40", weekDays: "5" };
const count = (value: EmployeeFacts) => daysWorkedOrPaid(value, "2025-11-17", "2026-11-15");

describe("days worked or on paid leave", () => {
  it("older leave lines use the booking's own days, or the usual week's, never the weekend between", () => {
    expect(count(facts(varies, { dates: { "2026-11-06": "8", "2026-11-09": "8" } }))).toBe(10);
    expect(count(facts(mondayToFriday("8"), {}))).toBe(10);
  });

  it("a line with neither is refused, not guessed", () => {
    expect(() => count(facts(varies, {}))).toThrow("paid without the days it was for");
  });

  it("a period with pay but no hours can't be split across the 12 months' start", () => {
    const nil = facts(varies, { from: "2026-11-02", to: "2026-11-02", hours: null }, { timesheetHours: new Map(), nilTimesheetDays: facts(varies, {}).timesheetDays });
    expect(() => earningsBetween(nil.periods, "2026-11-09", "2026-11-15", dayWeight(nil))).toThrow("with pay but no hours");
    // Leave in a nil week places its pay: 8 of 16 hours are in the second week.
    const leave = facts(varies, { dates: { "2026-11-06": "8", "2026-11-09": "8" } }, { timesheetHours: new Map(), nilTimesheetDays: facts(varies, {}).timesheetDays });
    expect(earningsBetween(leave.periods, "2026-11-09", "2026-11-15", dayWeight(leave)).gross.units).toBe(dec("1200.0000000000").units);
  });

  it("LTF10: in timesheet weeks a day weighs the hours worked and the hours off, a part day only once", () => {
    const day = (line: Partial<LeaveLine>, worked: string, date = "2026-11-04") =>
      dayWeight(facts(varies, { from: date, to: date, ...line }, { timesheetHours: new Map([[date, worked]]) }))(date)!.units;
    const hours = (value: string) => dec(value).units;
    const part = { leaveType: "sick" as const, basis: { partDayHoursWorked: "3" }, unitHours: "8" };
    // 3 hours worked and 5 off, whether the line kept the hours off or, with no part-day agreement, the whole day's.
    expect(day({ ...part, hours: "5" }, "3")).toBe(hours("8"));
    expect(day({ ...part, hours: "8" }, "3")).toBe(hours("8"));
    expect(day({ leaveType: "public_holiday", from: null, to: null, holidayDate: "2026-11-04", hours: "8" }, "0")).toBe(hours("8"));
    // A holiday worked is on the timesheet already.
    expect(day({ leaveType: "public_holiday_worked", from: null, to: null, holidayDate: "2026-11-04", hours: "8" }, "8")).toBe(hours("8"));
    // An older line with no hours kept, for a usual week.
    const usual = facts(mondayToFriday("8"), { hours: null });
    expect(dayWeight(usual)("2026-11-09")!.units).toBe(hours("8"));
    expect(dayWeight(usual)("2026-11-07")!.units).toBe(hours("0"));
  });
});
