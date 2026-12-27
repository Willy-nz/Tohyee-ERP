import { afterAll, beforeAll, expect, it } from "vitest";
import type { SessionUser } from "@/lib/auth/sessions";
import type { OrgTx } from "@/lib/db/org-transaction";
import { toFixedString } from "@/lib/money/decimal";
import { createEmployee } from "@/lib/payroll/employees";
import { createPayGroup } from "@/lib/payroll/groups";
import { addDays } from "@/lib/payroll/leave/dates";
import { earningsBetween } from "@/lib/payroll/leave/earnings";
import { dayWeight, loadEmployeeFacts } from "@/lib/payroll/leave-facts";
import { addUnpaidLeave, cancelLeaveBooking, createLeaveBooking, decidePublicHoliday } from "@/lib/payroll/leave-records";
import { addLeaveSettings, listLeaveSettings, updateOrganisationLeaveSettings } from "@/lib/payroll/leave-settings";
import { createPayItem, listPayItems, type PayItem } from "@/lib/payroll/pay-items";
import { approvePayRun, createPayRun, getPayRun, type PayRun, setPayRunEmployeeLines, updatePayRunLeave, voidPayRun } from "@/lib/payroll/pay-runs";
import { makePayRunPaydayFilingFile, updatePaydayFilingSettings } from "@/lib/payroll/payday-filing-service";
import { approveTimesheet, openTimesheet, reopenTimesheet, saveTimesheetEntries, submitTimesheet } from "@/lib/payroll/timesheets";
import { createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, key, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "payroll-fixes-co";
const FIVE_EIGHTS = ["8", "8", "8", "8", "8", "0", "0"];

/** LTF1-LTF10 in docs/ACCOUNTING-EXAMPLES.md: leave, timesheets and pay lines together. Labour Day is Mon 26 Oct 2026. */
describeWithDatabase("Leave and timesheets in pay runs (LTF1-LTF10)", () => {
  let server: TestServer;
  let jade: SessionUser;
  let items: Record<string, PayItem>;
  const previousSecret = process.env.TOHYEE_SECRET_KEY;
  const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: jade.id, email: jade.email }, work);

  type Person = { id: string; group: string };
  /** An employee alone in a pay group: 30.00 an hour or a salary, with a usual week or hours that vary. */
  const person = async (name: string, options: { start: string; finish?: string; salary?: string; frequency?: string; pattern?: unknown; adp?: boolean }): Promise<Person> => {
    const group = (await as((tx) => createPayGroup(tx, { idempotencyKey: key("group"), name: `Group ${name}`, payFrequency: options.frequency ?? "weekly" }))).group.id;
    const { employee } = await as((tx) =>
      createEmployee(tx, {
        idempotencyKey: key("employee"), firstName: name, lastName: "Test", taxCode: "M", irdNumber: "123456789", kiwiSaverStatus: "not_enrolled", kiwiSaverEmployeeRate: "3.5",
        kiwiSaverEmployerRate: "3.5", studentLoan: false, bankAccount: "03-1234-0123456-00", payFrequency: options.frequency ?? "weekly", payGroupId: group, startDate: options.start,
        finishDate: options.finish,
        ...(options.salary ? { payBasis: "salary", annualSalary: options.salary } : { payBasis: "hourly", hourlyRate: "30", ordinaryHoursPerWeek: "40" }),
      }),
    );
    await as((tx) =>
      addLeaveSettings(tx, employee.id, {
        idempotencyKey: key("settings"),
        pattern: options.pattern ?? { kind: "fixed", days: FIVE_EIGHTS.map((ordinaryHours) => ({ ordinaryHours, extras: [] })) },
        annualPaidInPeriod: true,
        ...(options.adp ? { dailyPay: "adp", adpReason: "varies_within_period" } : {}),
      }),
    );
    return { id: employee.id, group };
  };
  const varies = (weekHours = "40", weekDays = "5") => ({ kind: "varies", weekHours, weekDays });
  const draft = (who: Person, periodStart: string, payDate = addDays(periodStart, 16)) =>
    as((tx) => createPayRun(tx, { idempotencyKey: key("run"), payGroupId: who.group, periodStart, payDate })).then((result) => result.payRun);
  const reload = (run: PayRun) => as((tx) => getPayRun(tx, run.id));
  const approve = (run: PayRun) => as((tx) => approvePayRun(tx, run.id, { idempotencyKey: key("approve") })).then((result) => result.payRun);
  const lines = (run: PayRun) => run.employees[0].lines.map((line) => [line.payItemName, line.quantity, line.amount]);
  const gross = (run: PayRun) => run.employees[0].pay!.gross;
  const problem = (run: PayRun) => run.employees[0].problem;
  const typeHours = (run: PayRun, who: Person, hours: string) =>
    as((tx) => setPayRunEmployeeLines(tx, run.id, who.id, { lines: [{ payItemId: items["Ordinary time"].id, quantity: hours }] })).then((result) => result.payRun);
  const unpaid = (who: Person, startDate: string, endDate: string, reason: string) =>
    as((tx) => addUnpaidLeave(tx, { idempotencyKey: key("unpaid"), employeeId: who.id, startDate, endDate, reason }));
  /** An approved timesheet: hours for each day from its first; none at all is a nil week. */
  const timesheet = async (who: Person, weekStart: string, days: string[]) => {
    const opened = (await as((tx) => openTimesheet(tx, "owner", { idempotencyKey: key("sheet"), employeeId: who.id, weekStart }))).timesheet;
    const hours = Object.fromEntries(days.map((value, index) => [addDays(weekStart, index), value] as const).filter(([, value]) => value !== "0"));
    const nil = Object.keys(hours).length === 0;
    if (!nil) await as((tx) => saveTimesheetEntries(tx, "owner", opened.id, { version: opened.version, rows: [{ hours }] }));
    await as((tx) => submitTimesheet(tx, "owner", opened.id, nil ? { noHours: true } : {}));
    await as((tx) => approveTimesheet(tx, "owner", opened.id));
    return opened.id;
  };
  const book = (who: Person, leaveType: string, startDate: string, endDate = startDate, extra: Record<string, unknown> = {}) =>
    as((tx) => createLeaveBooking(tx, { idempotencyKey: key("book"), employeeId: who.id, leaveType, startDate, endDate, ...extra }));

  beforeAll(async () => {
    process.env.TOHYEE_SECRET_KEY = "payroll-integration-test-secret-key-32-characters";
    server = await startTestServer();
    jade = await createTestUser("jade@payrollfixes.test");
    await createTestOrganisation(jade, ORG);
    await as((tx) => updateOrganisationLeaveSettings(tx, { anniversaryRegion: "wellington" }));
    await as((tx) => createPayItem(tx, { idempotencyKey: key("item"), name: "Shift allowance", kind: "allowance", accountCode: "6200" }));
    items = Object.fromEntries((await as((tx) => listPayItems(tx))).map((item) => [item.name, item]));
  });
  afterAll(async () => {
    await server?.teardown();
    if (previousSecret === undefined) delete process.env.TOHYEE_SECRET_KEY;
    else process.env.TOHYEE_SECRET_KEY = previousSecret;
  });

  it("LTF1: unpaid leave comes off hourly pay, whole weeks and part weeks; a pay run of nothing is approved, with no journal, and voided", async () => {
    const mia = await person("Mia", { start: "2026-10-05" });
    expect(gross(await draft(mia, "2026-10-05"))).toBe("1200.00");
    // Recording it works the draft out again.
    const first = await draft(mia, "2026-10-12");
    await unpaid(mia, "2026-10-12", "2026-10-21", "parental");
    const nothing = await reload(first);
    expect(lines(nothing)).toEqual([["Ordinary time", "0.00", "0.00"]]);
    expect(nothing.employees[0].notes).toContain("Unpaid leave 12 Oct 2026 to 18 Oct 2026 is taken off the usual pay.");
    const approved = await approve(nothing);
    expect([approved.status, approved.approvalJournalId]).toEqual(["approved", null]);
    const part = await draft(mia, "2026-10-19");
    expect(lines(part)).toEqual([["Ordinary time", "16.00", "480.00"]]);
    const voided = await as((tx) => voidPayRun(tx, approved.id, { idempotencyKey: key("void"), voidDate: approved.payDate }));
    expect(voided.payRun.status).toBe("voided");
  });

  it("LTF1: Labour Day inside parental leave or time off isn't paid; other reasons wait for a person's decision", async () => {
    const sal = await person("Sal", { start: "2026-10-19", salary: "62400" });
    await unpaid(sal, "2026-10-26", "2026-11-13", "other");
    const off = await draft(sal, "2026-10-26");
    expect([lines(off), problem(off)]).toEqual([[["Ordinary time", null, "0.00"]], null]);
    expect(off.employees[0].notes.join(" ")).toContain("Labour Day on 26 Oct 2026 is inside Sal Test's unpaid leave, so it isn't paid.");
    // A person who decides it would have been a working day has it paid.
    await as((tx) => decidePublicHoliday(tx, { employeeId: sal.id, holidayDate: "2026-10-26", otherwiseWorking: true }));
    expect(lines(await reload(off))).toEqual([["Ordinary time", null, "0.00"], ["Public holiday", null, "240.00"]]);

    for (const reason of ["parental", "sick", "bereavement", "family_violence", "volunteers", "acc"]) {
      const who = await person(`R${reason.replace("_", "")}`, { start: "2026-10-19" });
      await unpaid(who, "2026-10-26", "2026-10-28", reason);
      const run = await draft(who, "2026-10-26");
      expect(lines(run)[0]).toEqual(["Ordinary time", "16.00", "480.00"]);
      if (reason === "parental") {
        expect([problem(run), gross(run)]).toEqual([null, "480.00"]);
        continue;
      }
      expect(problem(run)).toBe(`Confirm whether Labour Day on 26 Oct 2026 would otherwise have been a working day for R${reason.replace("_", "")} Test: it's inside their unpaid leave.`);
      await expect(approve(run)).rejects.toThrow("can't be approved yet");
      const yes = reason === "sick";
      await as((tx) => decidePublicHoliday(tx, { employeeId: who.id, holidayDate: "2026-10-26", otherwiseWorking: yes }));
      const after = await reload(run);
      expect([problem(after), gross(after)]).toEqual([null, yes ? "720.00" : "480.00"]);
    }
  }, 60_000);

  it("LTF1: with hours that vary, unpaid leave waits until someone saves the pay after it was recorded", async () => {
    const vee = await person("Vee", { start: "2026-11-02", pattern: varies() });
    const run = await draft(vee, "2026-11-02");
    expect(problem(run)).toBeNull();
    await unpaid(vee, "2026-11-04", "2026-11-05", "other");
    const waiting = await reload(run);
    expect(problem(waiting)).toContain("Vee Test has unpaid leave in this pay period, and Tohyee can't tell whether Ordinary time leaves it out");
    await expect(approve(run)).rejects.toThrow("can't tell whether Ordinary time leaves it out");
    const typed = await typeHours(run, vee, "24");
    expect([problem(typed), gross(typed)]).toEqual([null, "720.00"]);
    // More unpaid leave recorded afterwards asks again.
    await unpaid(vee, "2026-11-06", "2026-11-06", "other");
    expect(problem(await reload(run))).toContain("unpaid leave");
    expect((await approve(await typeHours(run, vee, "16"))).status).toBe("approved");

    // A usual week typed over by hand is asked about too, and hours on an unpaid day can't both be right.
    const fay = await person("Fay", { start: "2026-11-02" });
    const byHand = await typeHours(await draft(fay, "2026-11-02"), fay, "40");
    await unpaid(fay, "2026-11-05", "2026-11-05", "other");
    expect(problem(await reload(byHand))).toContain("unpaid leave in this pay period");
    const gil = await person("Gil", { start: "2026-11-02" });
    await unpaid(gil, "2026-11-05", "2026-11-05", "other");
    await timesheet(gil, "2026-11-02", FIVE_EIGHTS);
    expect(problem(await draft(gil, "2026-11-02"))).toContain("Gil Test's timesheet has 8 hours on 5 Nov 2026, a day of unpaid leave.");
  });

  it("LTF2: the usual week's overtime and allowances stay with approved timesheets; hours that don't match wait for a person", async () => {
    const shift = { payItemId: items["Shift allowance"].id, amount: "10", regular: true };
    const overtime = { payItemId: items.Overtime.id, hours: "5", regular: true };
    const pattern = { kind: "fixed", days: FIVE_EIGHTS.map((ordinaryHours, index) => ({ ordinaryHours, extras: index > 4 ? [] : index === 3 ? [overtime, shift] : [shift] })) };
    const ben = await person("Ben", { start: "2026-11-02", pattern });
    const usual = await draft(ben, "2026-11-02");
    expect(gross(usual)).toBe("1475.00");
    await timesheet(ben, "2026-11-02", ["8", "8", "8", "13", "8", "0", "0"]);
    const same = (await as((tx) => updatePayRunLeave(tx, usual.id))).payRun;
    expect([lines(same), gross(same)]).toEqual([[["Ordinary time", "40.00", "1200.00"], ["Overtime", "5.00", "225.00"], ["Shift allowance", null, "50.00"]], "1475.00"]);
    await approve(same);

    // Friday not worked, and 2 of Thursday's 5 overtime hours: 34 h with no Friday allowance.
    await timesheet(ben, "2026-11-09", ["8", "8", "8", "10", "0", "0", "0"]);
    const short = await draft(ben, "2026-11-09");
    expect([lines(short), problem(short)]).toEqual([[["Ordinary time", "32.00", "960.00"], ["Overtime", "2.00", "90.00"], ["Shift allowance", null, "40.00"]], null]);
    await approve(short);

    // A Saturday worked: no overtime is made up, and it isn't dropped silently either.
    await timesheet(ben, "2026-11-16", ["8", "8", "8", "13", "8", "4", "0"]);
    const more = await draft(ben, "2026-11-16");
    expect(problem(more)).toContain("Ben Test's timesheet has more hours than their usual week on 21 Nov 2026");
    await expect(approve(more)).rejects.toThrow("can't tell what overtime or allowances apply");
    const settled = (
      await as((tx) =>
        setPayRunEmployeeLines(tx, more.id, ben.id, {
          lines: [{ payItemId: items["Ordinary time"].id, quantity: "40" }, { payItemId: items.Overtime.id, quantity: "9" }, { payItemId: items["Shift allowance"].id, amount: "60" }],
        }),
      )
    ).payRun;
    expect([problem(settled), gross(settled)]).toEqual([null, "1665.00"]);
    await approve(settled);
  });

  it("LTF3: Labour Day worked by someone whose hours vary is paid once, at time and a half, with an alternative holiday", async () => {
    const cas = await person("Cas", { start: "2026-10-19", pattern: varies() });
    await timesheet(cas, "2026-10-19", FIVE_EIGHTS);
    await approve(await draft(cas, "2026-10-19"));
    await timesheet(cas, "2026-10-26", ["8", "8", "8", "8", "8", "8", "0"]);
    // Decided after the draft was made.
    const run = await draft(cas, "2026-10-26");
    expect(problem(run)).toContain("Confirm whether Labour Day");
    await as((tx) => decidePublicHoliday(tx, { employeeId: cas.id, holidayDate: "2026-10-26", otherwiseWorking: true }));
    const after = await reload(run);
    expect([lines(after), gross(after), problem(after)]).toEqual([[["Ordinary time", "40.00", "1200.00"], ["Public holiday worked", null, "360.00"]], "1560.00", null]);
    expect(after.employees[0].lines[1].leave!.basis.alternativeHoliday).toBe(true);
    expect(gross(await approve(after))).toBe("1560.00");

    // Decided before the draft: the same. Two records that disagree are asked about.
    const dot = await person("Dot", { start: "2026-10-26", pattern: varies() });
    await timesheet(dot, "2026-10-26", ["8", "8", "8", "8", "8", "8", "0"]);
    await as((tx) => decidePublicHoliday(tx, { employeeId: dot.id, holidayDate: "2026-10-26", otherwiseWorking: true, hoursWorked: "8" }));
    const before = await draft(dot, "2026-10-26");
    expect([gross(before), problem(before)]).toEqual(["1560.00", null]);
    await as((tx) => decidePublicHoliday(tx, { employeeId: dot.id, holidayDate: "2026-10-26", otherwiseWorking: true, hoursWorked: "4" }));
    expect(problem(await reload(before))).toContain("timesheet has 8 hours on 26 Oct 2026, but the public holiday record says 4");
  });

  it("LTF3: a holiday not worked takes nothing off the timesheet; a period only partly covered waits for a person", async () => {
    const una = await person("Una", { start: "2026-10-19", pattern: varies(), adp: true });
    await timesheet(una, "2026-10-19", FIVE_EIGHTS);
    await approve(await draft(una, "2026-10-19"));
    await timesheet(una, "2026-10-26", ["0", "8", "8", "8", "8", "0", "0"]);
    await as((tx) => decidePublicHoliday(tx, { employeeId: una.id, holidayDate: "2026-10-26", otherwiseWorking: true }));
    const run = await draft(una, "2026-10-26");
    expect([lines(run), problem(run)]).toEqual([[["Ordinary time", "32.00", "960.00"], ["Public holiday", null, "240.00"]], null]);

    // A fortnight with one week's timesheet: the starting 80 hours may or may not have the holiday's 8 in them.
    const max = await person("Max", { start: "2026-10-19", frequency: "fortnightly", pattern: varies() });
    await timesheet(max, "2026-10-26", ["8", "8", "8", "8", "8", "8", "0"]);
    await as((tx) => decidePublicHoliday(tx, { employeeId: max.id, holidayDate: "2026-10-26", otherwiseWorking: true }));
    const mixed = await draft(max, "2026-10-19");
    expect(problem(mixed)).toContain("Max Test has leave or a public holiday in this pay period, and Tohyee can't tell whether Ordinary time leaves it out");
    const typed = await typeHours(mixed, max, "80");
    expect([gross(typed), problem(typed)]).toEqual(["2760.00", null]);
    // Or the other week's timesheet settles it.
    const ned = await person("Ned", { start: "2026-10-19", frequency: "fortnightly", pattern: varies() });
    await timesheet(ned, "2026-10-26", ["8", "8", "8", "8", "8", "8", "0"]);
    await as((tx) => decidePublicHoliday(tx, { employeeId: ned.id, holidayDate: "2026-10-26", otherwiseWorking: true }));
    const later = await draft(ned, "2026-10-19");
    const sheet = await timesheet(ned, "2026-10-19", FIVE_EIGHTS);
    const covered = (await as((tx) => updatePayRunLeave(tx, later.id))).payRun;
    expect([lines(covered), gross(covered), problem(covered)]).toEqual([[["Ordinary time", "80.00", "2400.00"], ["Public holiday worked", null, "360.00"]], "2760.00", null]);
    // Reopened, it isn't settled any more.
    await as((tx) => reopenTimesheet(tx, "owner", sheet, { reason: "Wrong" }));
    await expect(approve(covered)).rejects.toThrow("can't tell whether Ordinary time leaves it out");
  });

  it("LTF3: a timesheet corrected after the draft is paid as corrected, and one reopened waits for a person", async () => {
    const vic = await person("Vic", { start: "2026-10-19", pattern: varies() });
    await as((tx) => decidePublicHoliday(tx, { employeeId: vic.id, holidayDate: "2026-10-26", otherwiseWorking: false }));
    const first = await timesheet(vic, "2026-10-26", ["8", "8", "8", "8", "8", "8", "0"]);
    const run = await draft(vic, "2026-10-26");
    expect(lines(run)[0]).toEqual(["Ordinary time", "40.00", "1200.00"]);
    await as((tx) => reopenTimesheet(tx, "owner", first, { reason: "Not Labour Day" }));
    const open = (await as((tx) => updatePayRunLeave(tx, run.id))).payRun;
    expect(problem(open)).toContain("timesheets that no longer cover this pay period");
    const sheet = (await as((tx) => openTimesheet(tx, "owner", { idempotencyKey: key("sheet"), employeeId: vic.id, weekStart: "2026-10-26" }))).timesheet;
    const hours = Object.fromEntries([1, 2, 3, 4, 5, 6].map((day) => [addDays("2026-10-26", day), "8"]));
    await as((tx) => saveTimesheetEntries(tx, "owner", sheet.id, { version: sheet.version, rows: [{ hours }] }));
    await as((tx) => submitTimesheet(tx, "owner", sheet.id, {}));
    await as((tx) => approveTimesheet(tx, "owner", sheet.id));
    const after = (await as((tx) => updatePayRunLeave(tx, run.id))).payRun;
    expect([lines(after), problem(after)]).toEqual([[["Ordinary time", "48.00", "1440.00"]], null]);
    expect(gross(await approve(after))).toBe("1440.00");

    // An approved timesheet with no hours is no pay, not the usual 40 hours.
    const wyn = await person("Wyn", { start: "2026-10-19", pattern: varies() });
    await timesheet(wyn, "2026-10-19", ["0", "0", "0", "0", "0", "0", "0"]);
    expect(gross(await draft(wyn, "2026-10-19"))).toBe("0.00");
  });

  it("LTF4: the final 8% is on an untaken alternative holiday's pay too, and counts the last week once", async () => {
    const weeks = ["2026-10-05", "2026-10-12", "2026-10-19", "2026-10-26"];
    const ted = await person("Ted", { start: "2026-10-05", finish: "2026-11-06" });
    await as((tx) => decidePublicHoliday(tx, { employeeId: ted.id, holidayDate: "2026-10-26", otherwiseWorking: true, hoursWorked: "8" }));
    for (const week of weeks) await approve(await draft(ted, week));
    const last = await draft(ted, "2026-11-02");
    expect(last.employees[0].lines.filter((line) => line.source === "leave").map((line) => [line.leave!.basis.part, line.amount])).toEqual([
      ["eight_percent", "508.80"],
      ["alternative_holidays", "240.00"],
    ]);
    // 6,360.00 = 5 weeks of 1,200.00, Labour Day's extra half 120.00 and the alternative holiday 240.00.
    expect(last.employees[0].lines.find((line) => line.leave?.basis.part === "eight_percent")!.leave!.basis.grossEarnings).toBe("6360.000000");
    await approve(last);

    // Finishing on the period's last day: the starting 40 hours and the usual week are the same week. Typed by hand, only that counts.
    const uma = await person("Uma", { start: "2026-10-05", finish: "2026-10-25" });
    for (const week of weeks.slice(0, 2)) await approve(await draft(uma, week));
    const final = await draft(uma, "2026-10-19");
    const eight = (run: PayRun) => run.employees[0].lines.find((line) => line.leave?.basis.part === "eight_percent")!.amount;
    expect(eight(final)).toBe("288.00");
    expect(eight(await typeHours(final, uma, "20"))).toBe("240.00");
  });

  it("LTF5: a week off is known from the leave that explains it, or an approved timesheet with no hours; a missing one is never no work", async () => {
    const adp = { pattern: varies("24", "3"), adp: true, start: "2026-11-02" };
    const threeEights = ["8", "0", "8", "0", "8", "0", "0"];
    const sickDay = async (who: Person, week: string) => {
      await timesheet(who, week, ["0", "0", "8", "0", "8", "0", "0"]);
      await book(who, "sick", week, week, { dayHours: { [week]: "8" }, inAdvanceAgreed: true });
      return draft(who, week);
    };

    // The whole agreed week of 24 hours as annual holidays: 720.00 + 720.00 over 3 + 3 days.
    const ivy = await person("Ivy", adp);
    await timesheet(ivy, "2026-11-02", threeEights);
    await approve(await draft(ivy, "2026-11-02"));
    await book(ivy, "annual", "2026-11-09", "2026-11-13", { dayHours: { "2026-11-09": "8", "2026-11-11": "8", "2026-11-13": "8" } });
    const away = await draft(ivy, "2026-11-09");
    expect(problem(away)).toContain("can't tell whether Ordinary time leaves it out");
    await approve(await typeHours(away, ivy, "0"));
    const sick = await sickDay(ivy, "2026-11-16");
    expect([problem(sick), sick.employees[0].lines[1].amount, sick.employees[0].lines[1].leave!.basis.days]).toEqual([null, "240.00", 6]);

    // Nothing says what happened in Kit's week, so it's refused until a nil timesheet is approved.
    const kit = await person("Kit", adp);
    await timesheet(kit, "2026-11-02", threeEights);
    await approve(await draft(kit, "2026-11-02"));
    await approve(await typeHours(await draft(kit, "2026-11-09"), kit, "0"));
    const refused = await sickDay(kit, "2026-11-16");
    expect(problem(refused)).toContain("without approved timesheets for 9 Nov 2026 to 15 Nov 2026");
    const opened = (await as((tx) => openTimesheet(tx, "owner", { idempotencyKey: key("sheet"), employeeId: kit.id, weekStart: "2026-11-09" }))).timesheet;
    await expect(as((tx) => submitTimesheet(tx, "owner", opened.id))).rejects.toThrow("There are no hours to submit.");
    await as((tx) => submitTimesheet(tx, "owner", opened.id, { noHours: true }));
    expect(problem((await as((tx) => updatePayRunLeave(tx, refused.id))).payRun)).toContain("without approved timesheets");
    await as((tx) => approveTimesheet(tx, "owner", opened.id));
    const known = (await as((tx) => updatePayRunLeave(tx, refused.id))).payRun;
    expect([problem(known), known.employees[0].lines[1].leave!.basis.days]).toEqual([null, 3]);

    // A nil week approved first gives a draft of 0 hours, and the pay run locks it.
    const nil = await timesheet(kit, "2026-11-23", []);
    await approve(known);
    const zero = await approve(await draft(kit, "2026-11-23"));
    expect(lines(zero)).toEqual([["Ordinary time", "0.00", "0.00"]]);
    await expect(as((tx) => reopenTimesheet(tx, "owner", nil, { reason: "Wrong" }))).rejects.toThrow("used this timesheet");
  });

  it("LTF6: average daily pay counts the leave's own days, kept with the pay", async () => {
    const jo = await person("Jo", { start: "2026-11-02", frequency: "fortnightly", pattern: varies(), adp: true });
    await timesheet(jo, "2026-11-02", FIVE_EIGHTS);
    await timesheet(jo, "2026-11-09", ["8", "8", "8", "8", "0", "0", "0"]);
    await approve(await draft(jo, "2026-11-02"));
    // Friday 20 to Monday 23 November: 2 days off, not 4.
    await timesheet(jo, "2026-11-16", ["8", "0", "0", "0", "0", "0", "0"]);
    await timesheet(jo, "2026-11-23", []);
    await book(jo, "annual", "2026-11-20", "2026-11-23", { dayHours: { "2026-11-20": "8", "2026-11-23": "8" } });
    const run = await approve(await draft(jo, "2026-11-16"));
    expect(run.employees[0].lines[1].leave!.basis.leaveDates).toEqual({ "2026-11-20": "8", "2026-11-23": "8" });
    await timesheet(jo, "2026-11-30", ["0", "8", "8", "8", "8", "0", "0"]);
    await timesheet(jo, "2026-12-07", FIVE_EIGHTS);
    await book(jo, "sick", "2026-11-30", "2026-11-30", { dayHours: { "2026-11-30": "8" }, inAdvanceAgreed: true });
    const next = await draft(jo, "2026-11-30");
    // 9 + 1 days worked and 2 on leave. In advance, the leave is 2 days of a 1,080.00 week.
    const { days, gross: earned } = next.employees[0].lines[1].leave!.basis as { days: number; gross: string };
    expect([days, earned, next.employees[0].lines[1].amount]).toEqual([12, "2832.000000", "236.00"]);
    // The booking changing underneath doesn't change the pay already made.
    await as((tx) => tx.query(`update payroll_leave_bookings set day_hours = '{"2026-11-20":"8","2026-11-21":"8","2026-11-22":"8"}'::jsonb where employee_id = $1 and leave_type = 'annual'`, [jo.id]));
    expect((await as((tx) => updatePayRunLeave(tx, next.id))).payRun.employees[0].lines[1].leave!.basis.days).toBe(12);
  });

  it("LTF7: a monthly salary with a sick day, and any holidays, is the salary in every month of 2026", async () => {
    const mon = await person("Mon", { start: "2026-01-01", frequency: "monthly", salary: "62400" });
    const first: Record<string, string> = {};
    for (let month = 1; month <= 12; month += 1) {
      const start = `2026-${String(month).padStart(2, "0")}-01`;
      let day = addDays(start, 13);
      while (new Date(`${day}T00:00:00Z`).getUTCDay() % 6 === 0) day = addDays(day, 1);
      const run = await draft(mon, start, addDays(start, 32));
      // January has its own holidays, and leave is kept from the first approved pay.
      if (month > 1) await book(mon, "sick", day, day, { inAdvanceAgreed: true });
      const now = await reload(run);
      expect([start, problem(now), gross(now)]).toEqual([start, null, "5200.00"]);
      first[start] = lines(now)[0][2]!;
      await approve(now);
    }
    // February: Waitangi Day and a sick day at 240.00 each. The rate for a day's leave hasn't changed.
    expect(first["2026-02-01"]).toBe("4720.00");
  }, 60_000);

  it("LTF7: a monthly salary's unpaid days are the month's share, down to nothing; a holiday worked adds its half", async () => {
    const moa = await person("Moa", { start: "2026-09-01", frequency: "monthly", salary: "62400" });
    // November 2026 has 21 usual days.
    await unpaid(moa, "2026-11-30", "2026-12-31", "other");
    expect(gross(await draft(moa, "2026-11-01", "2026-12-01"))).toBe("4952.38");
    expect(gross(await draft(moa, "2026-12-01", "2027-01-05"))).toBe("0.00");
    await as((tx) => decidePublicHoliday(tx, { employeeId: moa.id, holidayDate: "2026-10-26", otherwiseWorking: true, hoursWorked: "8" }));
    expect(gross(await draft(moa, "2026-10-01", "2026-11-02"))).toBe("5320.00");
  });

  it("LTF8: annual holidays with nothing to work a week's pay out from are refused, not paid at 0.00", async () => {
    const noa = await person("Noa", { start: "2026-11-02", pattern: varies() });
    await timesheet(noa, "2026-11-02", ["8", "8", "8", "8", "0", "0", "0"]);
    const { booking } = await book(noa, "annual", "2026-11-06", "2026-11-06", { dayHours: { "2026-11-06": "8" } });
    const run = await draft(noa, "2026-11-02");
    expect(problem(run)).toContain("Noa Test has no earlier pay to work out a week's holiday pay from, so it would be $0.00.");
    expect(lines(run)).toEqual([["Ordinary time", "32.00", "960.00"]]);
    await expect(approve(run)).rejects.toThrow("so it would be $0.00");
    await as((tx) => cancelLeaveBooking(tx, booking.id));
    expect((await approve(await reload(run))).status).toBe("approved");
  });

  it("LTF10: a week of work and paid leave split by the 12 months counts the hours of both", async () => {
    const window = async (who: Person, from: string, to: string) =>
      as(async (tx) => {
        const facts = await loadEmployeeFacts(tx, who.id, await listLeaveSettings(tx, who.id));
        return toFixedString(earningsBetween(facts.periods, from, to, dayWeight(facts)).gross, 2);
      });
    for (const pattern of [varies(), undefined]) {
      const who = await person(pattern ? "Rua" : "Sia", { start: "2026-10-12", pattern, adp: !!pattern });
      await timesheet(who, "2026-10-12", FIVE_EIGHTS);
      await approve(await draft(who, "2026-10-12"));
      // Mon and Tue worked, Wed to Fri annual holidays: 480.00 + 720.00.
      await timesheet(who, "2026-10-19", ["8", "8", "0", "0", "0", "0", "0"]);
      const dayHours = { "2026-10-21": "8", "2026-10-22": "8", "2026-10-23": "8" };
      await book(who, "annual", "2026-10-21", "2026-10-23", pattern ? { dayHours } : {});
      expect(gross(await approve(await draft(who, "2026-10-19")))).toBe("1200.00");
      expect(await window(who, "2026-10-21", "2026-10-25")).toBe("720.00");
      expect(await window(who, "2026-10-19", "2026-10-20")).toBe("480.00");
      expect(await window(who, "2026-10-22", "2026-10-23")).toBe("480.00");
      // Labour Day off and paid, then two days worked.
      await as((tx) => decidePublicHoliday(tx, { employeeId: who.id, holidayDate: "2026-10-26", otherwiseWorking: true }));
      await timesheet(who, "2026-10-26", ["0", "8", "8", "0", "0", "0", "0"]);
      const labour = gross(await approve(await draft(who, "2026-10-26")));
      expect(labour).toBe("720.00");
      expect(await window(who, "2026-10-26", "2026-10-26")).toBe("240.00");
      expect(await window(who, "2026-10-27", "2026-11-01")).toBe("480.00");
    }
  });

  it("LTF9: the payday file has 0 hours for a salary, leave or not, and an hourly employee's leave hours", async () => {
    await as((tx) => updatePaydayFilingSettings(tx, { employerIrdNumber: "123123123", contactName: "Jade", contactPhone: "034771234", contactEmail: "payroll@example.co.nz" }));
    const filed = async (who: Person) => {
      const run = await approve(await draft(who, "2026-10-19"));
      expect(gross(run)).toBe("2400.00");
      return (await as((tx) => makePayRunPaydayFilingFile(tx, run.id))).content.split("\r\n")[1].split(",")[9];
    };
    expect(await filed(await person("Pia", { start: "2026-10-19", frequency: "fortnightly", salary: "62400" }))).toBe("0");
    expect(await filed(await person("Quin", { start: "2026-10-19", frequency: "fortnightly" }))).toBe("8000");
  });
});
