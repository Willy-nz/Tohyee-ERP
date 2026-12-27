import { describe, expect, it } from "vitest";
import { dec } from "@/lib/money/decimal";
import { icaLedger, maxCredits } from "@/lib/tax/income/ica";

const move = (date: string, kind: Parameters<typeof icaLedger>[0][number]["kind"], amount: string, dividend: string | null = null, id = date) => ({
  id,
  date,
  kind,
  amount: dec(amount),
  dividend: dividend === null ? null : dec(dividend),
  description: null,
  createdByEmail: null,
});

describe("imputation credit account (ITX25-ITX28, from IR274, not yet reviewed)", () => {
  it("ITX27 credits on a dividend are at most 28/72", () => {
    expect(maxCredits(dec("7200"))).toEqual(dec("2800.00"));
    expect(maxCredits(dec("36000"))).toEqual(dec("14000.00"));
    expect(maxCredits(dec("100"))).toEqual(dec("38.89"));
  });

  it("ITX25, ITX26 the year's entries by date, with a running balance", () => {
    const ica = icaLedger(
      [
        move("2025-04-01", "opening", "5000"),
        move("2025-08-28", "tax_paid", "6183.80"),
        move("2025-10-31", "dividend_received", "280"),
        move("2025-12-15", "dividend_paid", "-2800", "7200"),
        move("2026-01-10", "refund", "-500"),
        move("2026-02-07", "tax_paid", "2000"),
        move("2026-03-31", "rwt_deducted", "140"),
        move("2026-04-01", "tax_paid", "999"),
      ],
      2026,
    );
    expect(ica.opening).toBe("0.00");
    expect(ica.rows.map((row) => [row.date, row.amount, row.balance])).toEqual([
      ["2025-04-01", "5000.00", "5000.00"],
      ["2025-08-28", "6183.80", "11183.80"],
      ["2025-10-31", "280.00", "11463.80"],
      ["2025-12-15", "-2800.00", "8663.80"],
      ["2026-01-10", "-500.00", "8163.80"],
      ["2026-02-07", "2000.00", "10163.80"],
      ["2026-03-31", "140.00", "10303.80"],
    ]);
    expect(ica.closing).toBe("10303.80");
    expect(ica.debitBalance).toBeNull();
    // ITX49: the IR4's imputation return boxes.
    // TXF3: a credit closing balance goes in box 44 (ticked credit); 44B, further income tax payable, is nil.
    expect(ica.ir4).toEqual({ "41": "5000.00", "42A": "8183.80", "42B": "140.00", "42C": "280.00", "42D": "0.00", "42E": "8603.80", "43A": "500.00", "43B": "2800.00", "43C": "0.00", "43D": "3300.00", "44": "10303.80", "44B": "0.00", "45": "0.00" });
    expect(ica.ir4Sides).toEqual({ "41": "credit", "44": "credit" });
    // The next year opens with the closing balance.
    expect(icaLedger([move("2025-04-01", "opening", "5000"), move("2026-01-10", "refund", "-500")], 2027).opening).toBe("4500.00");
  });

  it("ITX70 a typed opening balance replaces everything before its date", () => {
    const entries = [
      move("2024-08-28", "tax_paid", "6000"),
      move("2025-01-15", "tax_paid", "6000"),
      move("2025-04-01", "opening", "5000", null, "9"),
      // The same day as the opening balance: it's the balance at the start of the day, so this still counts.
      move("2025-04-01", "tax_paid", "100", null, "2"),
      move("2025-08-28", "tax_paid", "7000"),
    ];
    const year = icaLedger(entries, 2026);
    expect([year.opening, year.ir4["41"], year.ir4["42A"], year.closing]).toEqual(["0.00", "5000.00", "7100.00", "12100.00"]);
    expect(year.rows.map((row) => [row.kind, row.balance])).toEqual([["opening", "5000.00"], ["tax_paid", "5100.00"], ["tax_paid", "12100.00"]]);
    expect(year.leftOut).toMatchObject({ openingDate: "2025-04-01", openingAmount: "5000.00", total: "12000.00", rows: [{ date: "2024-08-28", amount: "6000.00" }, { date: "2025-01-15", amount: "6000.00" }] });
    // The next year opens with 12,100.00, not 24,100.00.
    const next = icaLedger(entries, 2027);
    expect([next.opening, next.ir4["41"], next.closing]).toEqual(["12100.00", "12100.00", "12100.00"]);
    // The year before the opening balance keeps its own movements.
    const before = icaLedger(entries, 2025);
    expect([before.opening, before.rows.length, before.closing, before.leftOut]).toEqual(["0.00", 2, "12000.00", null]);
  });

  it("ITX70 an opening balance typed partway through a year leaves out that year's earlier movements", () => {
    const entries = [move("2025-06-01", "dividend_paid", "-2800", "7200"), move("2025-10-01", "opening", "0"), move("2026-02-07", "tax_paid", "2000")];
    const year = icaLedger(entries, 2026);
    expect([year.ir4["41"], year.ir4["43B"], year.closing, year.debitBalance]).toEqual(["0.00", "0.00", "2000.00", null]);
    expect(year.leftOut?.rows.map((row) => row.date)).toEqual(["2025-06-01"]);
  });

  it("ITX28 a debit balance at 31 March: further income tax and 10% penalty due 20 June", () => {
    const ica = icaLedger([move("2025-04-01", "opening", "9500"), move("2026-03-01", "dividend_paid", "-14000", "36000")], 2026);
    expect(ica.closing).toBe("-4500.00");
    // TXF3: a debit closing balance goes in box 44 (ticked debit) and in 44B as further income tax payable.
    expect([ica.ir4["41"], ica.ir4["43B"], ica.ir4["43D"], ica.ir4["44"], ica.ir4["44B"], ica.ir4["45"]]).toEqual(["9500.00", "14000.00", "14000.00", "4500.00", "4500.00", "450.00"]);
    expect(ica.ir4Sides).toEqual({ "41": "credit", "44": "debit" });
    expect(ica.notes.join(" ")).toContain("44A");
    expect(ica.debitBalance).toEqual({ furtherIncomeTax: "4500.00", penalty: "450.00", dueDate: "2026-06-20", onTimeBy: { date: "2026-06-22", holidaysChecked: true } });
  });

  it("ITX27 flags a dividend whose ratio differs from the year's first", () => {
    const ica = icaLedger([move("2025-06-01", "dividend_paid", "-2800", "7200", "a"), move("2025-12-01", "dividend_paid", "-1000", "7200", "b")], 2026);
    expect(ica.rows.map((row) => row.ratioDiffers)).toEqual([false, true]);
    expect(ica.notes.join(" ")).toContain("IR407");
  });
});
