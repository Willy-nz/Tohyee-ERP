import { describe, expect, it } from "vitest";
import { dueWords, evenPace, type Goal, goalProgress, nextSteps, percentOf, readNotNow, type Step, viewGoal } from "@/lib/marketing/goal-rules";
import { averageWeek, type BankPayment, bankWords, barHeight, dayStart, findSubscriptions, hoursWords, minutesByDay, nextRenewal, onPaceFor, ranTooLong, renewsSoon, renewsWords, sameDayLastMonth, subscriptionTotals, waitedWords } from "@/lib/marketing/hub-rules";
import { lookColours, lookVariables, READABLE, wordsOn } from "@/lib/marketing/look-rules";
import { clockWords, pauseTimer, readTimer, resumeTimer, startTimer, timeLeft } from "@/lib/marketing/timer-rules";
import { contrast } from "@/lib/organisations/brand-colour";

const step = (id: string, goalId: string | null, more: Partial<Step> = {}): Step => ({ id, goalId, words: `Step ${id}`, nextUp: false, sort: Number(id), doneOn: null, ...more });
const goal = (id: string, more: Partial<Goal> = {}): Goal => ({ id, name: `Goal ${id}`, measure: "steps", measureKey: null, measureName: null, target: null, startFrom: "0", now: "0", unit: "", startsOn: "2027-04-01", dueOn: null, status: "on", sort: Number(id), version: 1, ...more });
const ids = (steps: Step[]) => steps.map(({ id }) => id);

describe("Goals", () => {
  it("MKT29 measures from where it started, and says where an even pace would be", () => {
    expect([percentOf("650", "500", "1000"), percentOf("999.99", "0", "1000"), percentOf("400", "500", "1000"), percentOf("1200", "500", "1000")]).toEqual([30, 99, 0, 100]);
    expect([evenPace("2027-04-01", "2027-04-30", "2027-04-15"), evenPace("2027-04-01", "2027-04-30", "2027-03-31"), evenPace("2027-04-01", "2027-04-30", "2027-04-30"), evenPace("2027-04-01", "2027-04-01", "2027-04-01")]).toEqual([50, 0, 100, 100]);
    const on15 = (now: string) => goalProgress(goal("1", { measure: "number", target: "1000", startFrom: "500", now, dueOn: "2027-04-30" }), [], "2027-04-15");
    expect(on15("650")).toEqual({ percent: 30, even: 50, pace: "behind" });
    expect([on15("745").pace, on15("800").pace, on15("1000").pace]).toEqual(["on", "ahead", "ahead"]);
  });

  it("MKT29 counts steps, takes a sales goal by the month, and says nothing it can't tell", () => {
    expect(goalProgress(goal("1", { dueOn: "2027-04-30" }), [step("1", "1", { doneOn: "2027-04-02" }), step("2", "1"), step("3", "1")], "2027-04-10")).toEqual({ percent: 33, even: 33, pace: "on" });
    expect(goalProgress(goal("1", { dueOn: "2027-04-30" }), [], "2027-04-10")).toEqual({ percent: null, even: 33, pace: null });
    expect(goalProgress(goal("1", { measure: "sales", target: "2000", now: "1300", dueOn: "2027-12-31" }), [], "2027-04-15")).toEqual({ percent: 65, even: 50, pace: "ahead" });
    expect(goalProgress(goal("1", { measure: "followers", target: "2000", now: null }), [], "2027-04-15")).toEqual({ percent: null, even: null, pace: null });
    expect([dueWords("2027-04-16", "2027-04-15"), dueWords("2027-05-15", "2027-04-15"), dueWords("2027-04-01", "2027-04-15")]).toEqual(["1 day left", "4 weeks left", "Its day has gone"]);
  });

  it("MKT30 puts chosen steps first, then the next of each goal that's on, in order", () => {
    const goals = [goal("1", { sort: 2 }), goal("2", { sort: 1 }), goal("3", { status: "later", sort: 0 })];
    const steps = [step("1", "1"), step("2", "1"), step("3", "2", { doneOn: "2027-04-01" }), step("4", "2"), step("5", "3", { nextUp: true }), step("6", null), step("7", "1", { nextUp: true })];
    // 7 was chosen and is goal 1's next, so goal 1 doesn't give another until the rest have had a go.
    expect(ids(nextSteps(goals, steps))).toEqual(["7", "4", "6", "1", "2"]);
    expect(ids(nextSteps(goals, steps, new Set(["4"])))).toEqual(["7", "6", "1", "2", "4"]);
    expect(viewGoal(goals[1], steps, "2027-04-10")).toMatchObject({ percent: 50, next: { id: "4" } });
    expect([readNotNow('{"day":"2027-04-10","ids":["4",5]}', "2027-04-10"), readNotNow('{"day":"2027-04-09","ids":["4"]}', "2027-04-10"), readNotNow("{", "2027-04-10")]).toEqual([["4"], [], []]);
  });
});

describe("The focus timer", () => {
  it("MKT31 goes by the time it ends, through a pause, a sleep and a reload", () => {
    const started = startTimer({ id: "4", words: "Film it" }, 25, 1000);
    expect(clockWords(timeLeft(started, 1000))).toBe("25:00");
    const paused = pauseTimer(started, 1000 + 10 * 60_000);
    expect(clockWords(timeLeft(paused, 9e12))).toBe("15:00");
    const again = resumeTimer(paused, 5_000_000);
    expect(readTimer(JSON.stringify(again))).toEqual(again);
    expect([clockWords(timeLeft(again, 5_000_500)), timeLeft(again, 9e12)]).toEqual(["15:00", 0]);
    for (const bad of [null, "{", "{}", '{"stepId":"1","words":"x","minutes":7,"endsAt":1,"leftMs":1}', '{"stepId":"1","words":"x","minutes":25,"leftMs":1}']) expect(readTimer(bad)).toBeNull();
  });
});

const NZ = "Pacific/Auckland";
describe("Hours", () => {
  it("MKT32 adds up each day, splits midnight, and leaves out a clock that was forgotten", () => {
    const now = Date.parse("2027-04-21T02:00:00Z");
    const entries = [
      { startedAt: "2027-04-19T09:00:00+12:00", endedAt: "2027-04-19T11:30:00+12:00" },
      { startedAt: "2027-04-19T23:00:00+12:00", endedAt: "2027-04-20T00:45:00+12:00" },
      { startedAt: "2027-04-21T13:00:00+12:00", endedAt: null },
    ];
    expect(minutesByDay(entries, ["2027-04-19", "2027-04-20", "2027-04-21", "2027-04-22"], now, NZ)).toEqual([210, 45, 60, 0]);
    const left = { startedAt: "2027-04-20T09:00:00+12:00", endedAt: null };
    expect([ranTooLong(left, now), minutesByDay([left], ["2027-04-20"], now, NZ)]).toEqual([true, [0]]);
    // Clocks go back on 4 April 2027, so that day is 25 hours.
    expect((dayStart("2027-04-05", NZ) - dayStart("2027-04-04", NZ)) / 3_600_000).toBe(25);
    expect([averageWeek([0, 0, 1200, 1800]), averageWeek([1200, 0, 0, 0]), averageWeek([0, 0, 0, 0])]).toEqual([1500, 300, null]);
    expect([hoursWords(390), hoursWords(45), hoursWords(120)]).toEqual(["6 h 30 min", "45 min", "2 h"]);
  });
});

describe("Sales", () => {
  it("MKT33 says where the month would end at the same rate, once there's enough to go on", () => {
    expect([onPaceFor("1000.00", "2027-04-15"), onPaceFor("1000.00", "2027-04-04"), onPaceFor("0.00", "2027-04-15"), onPaceFor("-5.00", "2027-04-15")]).toEqual(["2000", null, null, null]);
    expect([sameDayLastMonth("2027-04-15"), sameDayLastMonth("2027-03-31"), sameDayLastMonth("2027-01-10")]).toEqual(["2027-03-15", "2027-02-28", "2026-12-10"]);
    expect([barHeight("500", "2000"), barHeight("-5", "2000"), barHeight("0", "0")]).toEqual([25, 0, 0]);
  });
});

describe("Subscriptions", () => {
  const paid = (payee: string, amount: string, ...dates: string[]): BankPayment[] => dates.map((date) => ({ payee, amount, date, currencyCode: "NZD" }));

  it("MKT34 adds up a month and a year, each currency by itself", () => {
    expect(subscriptionTotals([{ amount: "20.00", every: "month", currencyCode: "NZD" }, { amount: "120.00", every: "year", currencyCode: "NZD" }, { amount: "3.00", every: "week", currencyCode: "NZD" }, { amount: "9.99", every: "month", currencyCode: "USD" }])).toEqual([
      { currencyCode: "NZD", month: "43.00", year: "516.00" },
      { currencyCode: "USD", month: "9.99", year: "119.88" },
    ]);
    expect([nextRenewal("2027-01-31", "month", "2027-02-10"), nextRenewal("2027-01-31", "month", "2027-03-01"), nextRenewal("2025-05-06", "year", "2027-04-20"), nextRenewal(null, "year", "2027-04-20")]).toEqual(["2027-02-28", "2027-03-31", "2027-05-06", null]);
    expect([renewsSoon("2027-05-06", "year", "2027-04-20"), renewsSoon("2027-05-06", "month", "2027-04-20"), renewsSoon("2027-04-21", "week", "2027-04-20")]).toEqual([16, null, null]);
    expect(renewsWords(16)).toBe("renews in 16 days");
  });

  it("MKT34 finds the same payee, a similar amount, steadily apart", () => {
    const payments = [
      ...paid("DESIGN TOOL 8841", "22.00", "2027-01-14", "2027-02-14"), ...paid("Design Tool 9920", "23.50", "2027-03-15", "2027-04-14"),
      ...paid("Web Address Co", "45.00", "2026-04-02", "2027-04-01"),
      ...paid("Corner Dairy", "6.50", "2027-04-01", "2027-04-03", "2027-04-15"),
      ...paid("Two Goes", "10.00", "2027-03-10", "2027-04-10"),
      ...paid("Stopped", "15.00", "2026-10-01", "2026-11-01", "2026-12-01"),
      ...paid("Power Co", "80.00", "2027-02-01"), ...paid("Power Co", "190.00", "2027-03-01"), ...paid("Power Co", "120.00", "2027-04-01"),
    ];
    expect(findSubscriptions(payments, "2027-04-20")).toEqual([
      { bankWords: "design tool", name: "Design Tool 9920", amount: "23.50", currencyCode: "NZD", every: "month", times: 4, lastOn: "2027-04-14", renewsOn: "2027-05-14" },
      { bankWords: "web address co", name: "Web Address Co", amount: "45.00", currencyCode: "NZD", every: "year", times: 2, lastOn: "2027-04-01", renewsOn: "2028-04-01" },
    ]);
    expect(findSubscriptions(payments, "2027-04-20", (words) => words === "design tool").map(({ name }) => name)).toEqual(["Web Address Co"]);
    expect(bankWords("  Design*Tool  #77 ")).toBe("design tool");
  });
});

describe("Who's waiting, and the look", () => {
  it("MKT35 says how long someone has waited", () => {
    const now = Date.parse("2027-04-20T12:00:00Z");
    expect(["2027-04-20T11:30:00Z", "2027-04-20T06:00:00Z", "2027-04-19T06:00:00Z", "2027-04-17T06:00:00Z"].map((since) => waitedWords(since, now))).toEqual(["Just now", "6 h", "1 day", "3 days"]);
  });

  it("MKT35 keeps words readable whatever colours are chosen, in both themes", () => {
    const some = ["#000000", "#ffffff", "#ffff00", "#0000ff", "#ff0000", "#767676", "#777777", "#808080", "#123456", "#e8c98f", "#3f5a45", "#00ff00", "#faf6ef"];
    for (const main of some)
      for (const other of some)
        for (const dark of [false, true]) {
          const look = lookColours({ main, accent: other, paper: other }, dark) as Required<ReturnType<typeof lookColours>>;
          const pairs: Array<[string, string]> = [[look.mainText, look.main], [look.accentText, look.accent], [look.linkText, look.link], [look.link, look.paper], [look.link, dark ? "#121925" : "#ffffff"], [dark ? "#9ba6b6" : "#546072", look.paper], [dark ? "#e4e9f1" : "#1b2533", look.paper]];
          for (const [words, behind] of pairs) expect(contrast(words, behind), `${words} on ${behind} from ${main} ${other} ${dark}`).toBeGreaterThanOrEqual(READABLE);
        }
    expect([wordsOn("#3f5a45"), wordsOn("#e8c98f")]).toEqual(["#ffffff", "#1b2533"]);
  });

  it("MKT35 leaves Tohyee's own look where nothing is chosen", () => {
    expect(lookVariables({ main: null, accent: null, paper: null })).toEqual({});
    expect(Object.keys(lookVariables({ main: null, accent: "#e8c98f", paper: null })).sort()).toEqual(["--look-accent-dark", "--look-accent-light", "--look-accent-text-dark", "--look-accent-text-light"]);
  });
});
