import { describe, expect, it } from "vitest";
import {
  datesAfterPayGroupChange,
  isValidIrdCheckDigit,
  kiwiSaverRatesOnStatusChange,
  payPeriodEndFor,
  sameAnswers,
} from "@/components/payroll-form-rules";

describe("payroll form rules", () => {
  describe("KiwiSaver rates when the status changes", () => {
    it("keeps the rates through a savings suspension, so they're there when it ends", () => {
      expect(kiwiSaverRatesOnStatusChange({ employee: "4", employer: "3.5" }, "savings_suspension")).toEqual({ employee: "4", employer: "3.5" });
      expect(kiwiSaverRatesOnStatusChange({ employee: "4", employer: "3.5" }, "enrolled")).toEqual({ employee: "4", employer: "3.5" });
    });

    it("keeps the rates for every status that isn't enrolled", () => {
      for (const status of ["not_enrolled", "opted_out", "not_eligible", ""]) {
        expect(kiwiSaverRatesOnStatusChange({ employee: "6", employer: "3.5" }, status)).toEqual({ employee: "6", employer: "3.5" });
      }
    });

    it("asks for the rates when someone at 0% and 0% becomes enrolled", () => {
      expect(kiwiSaverRatesOnStatusChange({ employee: "0", employer: "0" }, "enrolled")).toEqual({ employee: "", employer: "" });
      expect(kiwiSaverRatesOnStatusChange({ employee: "0", employer: "3.5" }, "enrolled")).toEqual({ employee: "0", employer: "3.5" });
    });
  });

  describe("pay run dates when the pay group changes", () => {
    const blank = { periodStart: "", payDate: "" };
    const suggested = { periodStart: "2026-12-14", payDate: "2026-12-20" };

    it("fills in the next period when the group has an earlier pay run", () => {
      expect(datesAfterPayGroupChange(blank, null, suggested)).toEqual(suggested);
      expect(datesAfterPayGroupChange({ periodStart: "2026-01-01", payDate: "2026-01-07" }, null, suggested)).toEqual(suggested);
    });

    it("clears the last group's suggested dates when the new group has no earlier pay run", () => {
      expect(datesAfterPayGroupChange(suggested, suggested, null)).toEqual(blank);
    });

    it("leaves dates the person typed when the new group has no earlier pay run", () => {
      const typed = { periodStart: "2026-12-14", payDate: "2026-12-22" };
      expect(datesAfterPayGroupChange(typed, suggested, null)).toEqual(typed);
      expect(datesAfterPayGroupChange(typed, null, null)).toEqual(typed);
    });
  });

  describe("whether an employee form has unsaved changes", () => {
    it("treats blank, null and missing answers as the same", () => {
      expect(sameAnswers({ firstName: "Aroha", finishDate: null }, { firstName: "Aroha", finishDate: "" })).toBe(true);
      expect(sameAnswers({ firstName: "Aroha" }, { firstName: "Aroha", jobTitle: null })).toBe(true);
    });

    it("sees a changed answer", () => {
      expect(sameAnswers({ firstName: "Aroha", studentLoan: false }, { firstName: "Aroha", studentLoan: true })).toBe(false);
      expect(sameAnswers({ firstName: "Aroha" }, { firstName: "Aroha", jobTitle: "Milker" })).toBe(false);
    });
  });

  describe("pay period end dates", () => {
    it("computes weekly, fortnightly, four-weekly and calendar-month end dates", () => {
      expect(payPeriodEndFor("2026-10-05", "weekly")).toBe("2026-10-11");
      expect(payPeriodEndFor("2026-10-05", "fortnightly")).toBe("2026-10-18");
      expect(payPeriodEndFor("2026-10-05", "four_weekly")).toBe("2026-11-01");
      expect(payPeriodEndFor("2026-10-01", "monthly")).toBe("2026-10-31");
      expect(payPeriodEndFor("2026-10-05", "monthly")).toBeNull();
    });
  });

  describe("IRD number check digit hint", () => {
    it("accepts valid IRD numbers and flags typos", () => {
      expect(isValidIrdCheckDigit("49-091-850")).toBe(true);
      expect(isValidIrdCheckDigit("136-410-132")).toBe(true);
      expect(isValidIrdCheckDigit("123-456-789")).toBe(false);
    });
  });
});
