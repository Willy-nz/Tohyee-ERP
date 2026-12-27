import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/farming/farm-words";
import { farmMoveWarning } from "@/lib/farming/mob-rules";
import { combineWithholding, laterDate, meatSafeOn, milkBasisText, milkSafeFrom, missingWithholding, parseTimeGiven, safeText, saleWarning, toBase, unitsFor, withheld, withholdingText } from "@/lib/farming/treatment-rules";
import { latestDates } from "@/lib/farming/withholding";

describe("withholding (TRT1-TRT2)", () => {
  it("counts meat days and milk hours from the end of the treatment day when no time is given", () => {
    // Given at 5 pm, the morning of the 15th would be too soon, and nobody knows it wasn't.
    expect(meatSafeOn("2026-10-01", 14)).toBe("2026-10-16");
    expect(meatSafeOn("2026-10-01", 0)).toBe("2026-10-01");
    expect(meatSafeOn("2026-10-01", null)).toBeNull();
    expect(milkSafeFrom("2026-10-01", 96)).toBe("2026-10-06");
    expect(milkSafeFrom("2026-10-01", 36)).toBe("2026-10-04");
    expect(milkSafeFrom("2026-10-01", 0)).toBe("2026-10-01");
    expect(laterDate("2026-10-05", null)).toBe("2026-10-05");
    expect(withholdingText({ meatSafeOn: "2026-10-15", milkSafeFrom: "2026-10-03" }, "2026-10-04")).toBe("Withholding: safe for slaughter from 2026-10-15");
    expect(withholdingText({ meatSafeOn: "2026-10-04", milkSafeFrom: null }, "2026-10-04")).toBeNull();
  });

  it("counts milk hours from the time given exactly, in the farm's time, when it's known (TRT2a)", () => {
    expect(milkSafeFrom("2026-10-01", 96, "07:30")).toBe("2026-10-05T07:30");
    expect(milkSafeFrom("2026-10-01", 36, "18:00")).toBe("2026-10-03T06:00");
    expect(milkSafeFrom("2026-10-01", 0, "07:30")).toBe("2026-10-01T07:30");
    // Across the start of daylight saving (27 Sep 2026, 2 am to 3 am): 48 real hours.
    expect(milkSafeFrom("2026-09-26", 48, "08:00")).toBe("2026-09-28T09:00");
    expect(milkBasisText("07:30")).toBe("from 7:30 am");
    expect(milkBasisText(null)).toBe("from end of day, no time given");
    expect(safeText("2026-10-05T07:30")).toBe("2026-10-05 7:30 am");
    expect(parseTimeGiven("7:30")).toBe("07:30");
    expect(parseTimeGiven("25:00")).toBeUndefined();
    expect(parseTimeGiven("")).toBeNull();
    expect(withholdingText({ meatSafeOn: null, milkSafeFrom: "2026-10-05T07:30" }, "2026-10-05")).toBe("Withholding: milk safe from 2026-10-05 7:30 am");
    expect(laterDate("2026-10-06", "2026-10-06T07:30")).toBe("2026-10-06T07:30");
  });

  it("counts meat days from the time given when it's known, and says the time (TRT1)", () => {
    expect(meatSafeOn("2026-10-01", 14, "17:00")).toBe("2026-10-15T17:00");
    expect(meatSafeOn("2026-10-01", 0, "17:00")).toBe("2026-10-01");
    // Across a change of clocks it's never earlier than the same time of day.
    expect(meatSafeOn("2026-09-26", 2, "08:00")).toBe("2026-09-28T09:00");
    expect(meatSafeOn("2027-04-01", 14, "17:00")).toBe("2027-04-15T17:00");
    // Still withheld on the day it ends, with the time.
    const held = { meatSafeOn: "2026-10-15T17:00", milkSafeFrom: null };
    expect(withheld(held, "2026-10-15").meat).toBe(true);
    expect(withholdingText(held, "2026-10-15")).toBe("Withholding: safe for slaughter from 2026-10-15 5:00 pm");
    expect(withheld(held, "2026-10-16").meat).toBe(false);
  });

  it("a blank withholding is unknown, by product and date, never nil (TRT10)", () => {
    const gap = (treatmentId: string, treatedOn: string, missing: "meat" | "milk" | "both") => ({ treatmentId, product: "Pour-on", treatedOn, missing });
    const blank = { meatSafeOn: null, milkSafeFrom: null, notEntered: [gap("1", "2026-10-01", "both")] };
    expect(withheld(blank, "2026-10-02")).toEqual({ meat: false, milk: false, unknown: true });
    expect(withholdingText(blank, "2026-10-02")).toBe("Withholding: not entered for Pour-on on 2026-10-01 (meat and milk)");
    expect(saleWarning("Milkers", blank, "2026-10-02")).toBe("The withholding wasn't entered for Pour-on on 2026-10-01 (meat and milk), so check the label.");
    expect(farmMoveWarning(blank, "2026-10-02", "Runoff")).toBe("The withholding wasn't entered for Pour-on on 2026-10-01 (meat and milk), so check the label. It goes with them to Runoff.");
    // Not before it was given, nor once the longest withholding there is would have ended.
    expect(withholdingText(blank, "2026-09-30")).toBeNull();
    expect(withholdingText(blank, "2029-06-27")).not.toBeNull();
    expect(withholdingText(blank, "2029-06-28")).toBeNull();
    // A blank milk figure alone matters for stock that are milked.
    expect([missingWithholding("dairy_cattle", 14, null), missingWithholding("sheep", 14, null), missingWithholding("sheep", null, null), missingWithholding("beef_cattle", null, 0), missingWithholding("dairy_cattle", 0, 0)]).toEqual(["milk", null, "both", "meat", null]);
    // Together: the later dates, and each blank once, newest first.
    const both = combineWithholding({ ...blank, meatSafeOn: "2026-10-16" }, { meatSafeOn: "2026-10-15T17:00", milkSafeFrom: "2026-10-05", notEntered: [gap("2", "2026-10-03", "milk"), gap("1", "2026-10-01", "both")] });
    expect(both).toMatchObject({ meatSafeOn: "2026-10-16", milkSafeFrom: "2026-10-05" });
    expect(both!.notEntered!.map((entry) => entry.treatmentId)).toEqual(["2", "1"]);
  });

  it("goes back through every mob stock came from, once each, by the latest day they could have left it (TRT12)", () => {
    // A ring, moved round daily for a year: it ends, and each mob has its latest day.
    const days = Array.from({ length: 365 }, (_, day) => addDays("2026-01-01", day));
    const ring = new Map([
      ["a", new Map([["c", days]])],
      ["b", new Map([["a", days]])],
      ["c", new Map([["b", days]])],
    ]);
    expect([...latestDates("a", ring)]).toEqual([["a", "9999-12-31"], ["c", "2026-12-31"], ["b", "2026-12-31"]]);
    // Two ways back: the later one counts, and only joins before the animals left.
    const ways = new Map([
      ["a", new Map([["b", ["2026-03-01"]], ["c", ["2026-05-01"]]])],
      ["b", new Map([["d", ["2026-02-01", "2026-04-01"]]])],
      ["c", new Map([["d", ["2026-01-10"]]])],
    ]);
    expect(latestDates("a", ways).get("d")).toBe("2026-02-01");
  });

  it("adds product stock in base units (TRT7)", () => {
    expect(toBase("250", "mL")).toEqual({ quantity: "0.25", unit: "L" });
    expect(toBase("1.5", "t")).toEqual({ quantity: "1500", unit: "kg" });
    expect(toBase("3", "doses")).toEqual({ quantity: "3", unit: "doses" });
    expect(toBase("3", "bottles")).toBeNull();
    // Small amounts aren't rounded away (OPF2).
    expect(toBase("0.4", "mL")).toEqual({ quantity: "0.0004", unit: "L" });
    expect(toBase("12.345", "g")).toEqual({ quantity: "0.012345", unit: "kg" });
  });

  it("offers only the units a product's count can take (OPF2)", () => {
    expect(unitsFor("L")).toEqual(["L", "mL"]);
    expect(unitsFor("kg")).toEqual(["kg", "g"]);
    expect(unitsFor("each")).toEqual(["each"]);
    expect(unitsFor(null)).toEqual(["L", "mL", "kg", "g", "doses", "each"]);
  });
});
