import { describe, expect, it } from "vitest";
import { type EventRepeat, startsInRange } from "@/lib/shared-calendar/rules";

const starts = (start: string, end: string, repeat: EventRepeat | null, from: string, to: string, until: string | null = null, skips: string[] = []) => startsInRange({ start, end, repeat, until, skips }, from, to);

/** Which dates an event falls on (SC2-SC4). */
describe("shared calendar dates", () => {
  it("SC2 shows an event of several days while any of it is in view", () => {
    expect(starts("2026-12-30", "2027-01-08", null, "2027-01-04", "2027-01-10")).toEqual(["2026-12-30"]);
    expect(starts("2026-12-30", "2027-01-08", null, "2027-01-09", "2027-01-10")).toEqual([]);
    expect(starts("2026-12-30", "2027-01-08", null, "2026-12-01", "2026-12-29")).toEqual([]);
  });
  it("SC3 repeats weekly, fortnightly, four-weekly, monthly and yearly", () => {
    expect(starts("2027-01-05", "2027-01-05", "weekly", "2027-01-01", "2027-01-31")).toEqual(["2027-01-05", "2027-01-12", "2027-01-19", "2027-01-26"]);
    expect(starts("2027-01-05", "2027-01-05", "fortnightly", "2027-01-10", "2027-02-10")).toEqual(["2027-01-19", "2027-02-02"]);
    expect(starts("2027-01-05", "2027-01-05", "four_weekly", "2027-01-06", "2027-03-02")).toEqual(["2027-02-02", "2027-03-02"]);
    expect(starts("2027-01-31", "2027-01-31", "monthly", "2027-02-01", "2027-04-30")).toEqual(["2027-02-28", "2027-03-31", "2027-04-30"]);
    expect(starts("2020-12-18", "2020-12-18", "yearly", "2026-12-01", "2027-12-31")).toEqual(["2026-12-18", "2027-12-18"]);
    expect(starts("2028-02-29", "2028-02-29", "yearly", "2029-01-01", "2032-12-31")).toEqual(["2029-02-28", "2030-02-28", "2031-02-28", "2032-02-29"]);
  });
  it("SC3 finds a repeat's date many years on, one day at a time", () => {
    for (const repeat of ["monthly", "yearly"] as const) expect(starts("2000-01-31", "2000-01-31", repeat, "2060-01-31", "2060-01-31")).toEqual(["2060-01-31"]);
  });
  it("SC3, SC4 stops at its end and leaves out removed dates, including one that spans days", () => {
    expect(starts("2027-01-05", "2027-01-05", "weekly", "2027-01-01", "2027-03-01", "2027-01-19", ["2027-01-12"])).toEqual(["2027-01-05", "2027-01-19"]);
    expect(starts("2027-01-01", "2027-01-03", "weekly", "2027-01-10", "2027-01-10")).toEqual(["2027-01-08"]);
  });
});
