import { describe, expect, it } from "vitest";
import { dec } from "@/lib/money/decimal";
import { ir3Return } from "@/lib/tax/income/ir3";
import { ir4Return } from "@/lib/tax/income/ir4";
import { residentialRentalWarning } from "@/lib/tax/income/residential-rental";
import { incomeYearDates, workpaper, type TaxpayerType, type WorkpaperAccount } from "@/lib/tax/income/rules";

const line = (code: string, side: "income" | "expense", amount: string): WorkpaperAccount => ({ accountId: code, code, name: code, side, amount: dec(amount), treatment: "full", businessUsePercent: null });
const paper = (type: TaxpayerType, adjustment?: string) =>
  workpaper({
    type,
    year: 2026,
    accounts: [line("4000", "income", "100000"), line("4100", "income", "30000"), line("6000", "expense", "50000")],
    typedAdjustments: adjustment ? [{ description: "Residential rental loss ring-fenced", amount: dec(adjustment) }] : [],
    otherIncome: dec("0"),
    lossesBroughtForward: dec("0"),
    taxCredits: dec("0"),
  });

describe("ITX71 residential rental losses aren't ring-fenced, and Tohyee says so (not yet reviewed)", () => {
  it("shows the loss in the total until a person adds the adjustment", () => {
    expect(paper("individual").taxableIncome).toBe("80000.00");
    expect(paper("individual", "20000").taxableIncome).toBe("100000.00");
  });
  it("the return notes no longer say moving rents never changes the total", () => {
    for (const notes of [ir3Return({ incomeYear: 2026, workpaper: paper("individual"), paidTowardsYear: dec("0") }).notes, ir4Return({ incomeYear: 2026, workpaper: paper("company"), paidTowardsYear: dec("0") }).notes]) {
      expect(notes.join(" ")).not.toMatch(/moving them (there )?doesn't change/);
      expect(notes.join(" ")).toContain("the loss is ring-fenced");
    }
  });
  it("mentions the interest limit only for a year that starts before 1 April 2025", () => {
    expect(residentialRentalWarning(incomeYearDates(2025).start)).toContain("80% deductible");
    expect(residentialRentalWarning(incomeYearDates(2025).start)).toContain("unless an exemption applied");
    expect(residentialRentalWarning(incomeYearDates(2026).start)).not.toContain("80%");
    // A 31 October balance date: the 2026 income year started on 1 November 2024.
    expect(residentialRentalWarning(incomeYearDates(2026, 10).start)).toContain("80% deductible");
  });
});
