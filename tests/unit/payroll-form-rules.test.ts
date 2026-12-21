import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  datesAfterPayGroupChange,
  ESCT_RATES,
  isValidIrdCheckDigit,
  kiwiSaverRatesOnStatusChange,
  NZ_TAX_CODES,
  payPeriodEndFor,
  payRunTabs,
  sameAnswers,
  splitIrdPeriods,
} from "@/components/payroll-form-rules";
import { PAYROLL_TABS } from "@/components/payroll-nav";
import { cmp, dec } from "@/lib/money/decimal";
import { TAX_CODES } from "@/lib/payroll/calculations";
import { payPeriodEnd } from "@/lib/payroll/pay-calculation";
import { isValidIrdCheckDigit as payrollIrdCheck } from "@/lib/payroll/payday-filing";
import { PAYROLL_RATE_EDITIONS } from "@/lib/payroll/rates";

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

  // The screens keep their own copies of these so browser code doesn't import payroll modules.
  // These tests fail if a copy stops matching what a pay run uses.
  describe("the screens' copies match payroll", () => {
    it("offers exactly the tax codes a pay run can calculate", () => {
      expect([...NZ_TAX_CODES]).toEqual([...TAX_CODES]);
    });

    it("offers exactly the ESCT rates in IRD's tables", () => {
      const fromTables = [
        ...new Set(PAYROLL_RATE_EDITIONS.flatMap((edition) => edition.esct.flatMap((dated) => dated.value.map((band) => band.rate)))),
      ].sort((a, b) => cmp(dec(a), dec(b)));
      expect([...ESCT_RATES]).toEqual(fromTables);
    });

    it("works out the same pay period end as a pay run", () => {
      for (const start of ["2026-01-01", "2026-02-01", "2026-03-30", "2026-10-05", "2026-12-28", "2028-02-01"]) {
        for (const frequency of ["weekly", "fortnightly", "four_weekly", "monthly"] as const) {
          let expected: string | null;
          try {
            expected = payPeriodEnd(start, frequency);
          } catch {
            expected = null;
          }
          expect(payPeriodEndFor(start, frequency), `${start} ${frequency}`).toBe(expected);
        }
      }
    });

    it("checks an IRD number the same way payday filing does", () => {
      for (const number of ["49-091-850", "136-410-132", "35901981", "49098576", "123-456-789", "9125568", "150000001", "49091851", "", "abc"]) {
        expect(isValidIrdCheckDigit(number), number).toBe(payrollIrdCheck(number));
      }
    });
  });

  describe("the payroll section strip", () => {
    it("only links to pages that show the strip, so it never disappears after a click", () => {
      for (const tab of PAYROLL_TABS) {
        const page = `src/app${tab.href}/page.tsx`;
        expect(existsSync(page), page).toBe(true);
        expect(readFileSync(page, "utf8").includes("PayrollAccessGate"), `${tab.label} shows the strip`).toBe(true);
      }
    });
  });

  describe("a pay run's tabs", () => {
    const keys = (status: "draft" | "approved" | "voided", accountingOn: boolean) => payRunTabs(status, accountingOn).map((tab) => tab.key);

    it("a draft has its people and its totals: nothing to file or pay yet", () => {
      expect(keys("draft", true)).toEqual(["people", "totals"]);
    });

    it("an approved pay run adds payday filing, paying the wages and payslips", () => {
      expect(keys("approved", true)).toEqual(["people", "filing", "pay", "payslips", "totals"]);
      // With Accounting off there's still a bank file to make.
      expect(keys("approved", false)).toEqual(["people", "filing", "pay", "payslips", "totals"]);
    });

    it("a voided pay run keeps its wage payments only where the books record them", () => {
      expect(keys("voided", true)).toEqual(["people", "pay", "totals"]);
      expect(keys("voided", false)).toEqual(["people", "totals"]);
    });
  });

  describe("IRD periods: what's still to pay, and what's finished", () => {
    const period = (start: string, totalOwing: string) => ({ start, totalOwing });

    it("puts periods with anything owing under to pay, oldest first, and the rest under finished", () => {
      const split = splitIrdPeriods([period("2026-11-01", "120.00"), period("2026-10-01", "0.00"), period("2026-09-01", "35.50"), period("2026-08-01", "0.00")]);
      expect(split.toPay.map((entry) => entry.start)).toEqual(["2026-09-01", "2026-11-01"]);
      expect(split.finished.map((entry) => entry.start)).toEqual(["2026-10-01", "2026-08-01"]);
    });

    it("has nothing to pay when every period is paid", () => {
      expect(splitIrdPeriods([period("2026-10-01", "0.00")]).toPay).toEqual([]);
    });
  });
});
