import { describe, expect, it } from "vitest";
import { dec } from "@/lib/money/decimal";
import { monthsToYearEnd, type TaxAssetInput, taxDepreciationYears } from "@/lib/tax/income/depreciation";

const asset = (overrides: Partial<TaxAssetInput>): TaxAssetInput => ({
  cost: dec("10000"),
  method: "dv",
  rate: dec("30"),
  businessUsePercent: dec("100"),
  investmentBoost: false,
  availableOn: "2024-05-20",
  opening: null,
  disposal: null,
  ...overrides,
});

const pick = (rows: ReturnType<typeof taxDepreciationYears>, ...fields: Array<keyof (typeof rows)[number]>) => rows.map((row) => fields.map((field) => row[field]));

describe("tax depreciation (ITX11-ITX17, from IRD's published rules, not yet reviewed)", () => {
  it("counts part months as whole months to 31 March", () => {
    expect(monthsToYearEnd("2024-05-20")).toBe(11);
    expect(monthsToYearEnd("2026-03-01")).toBe(1);
    expect(monthsToYearEnd("2026-04-30")).toBe(12);
  });

  it("ITX12 diminishing value, part year and private use", () => {
    expect(pick(taxDepreciationYears(asset({}), 2026), "incomeYear", "months", "depreciation", "closingAtv")).toEqual([
      [2025, 11, "2750.00", "7250.00"],
      [2026, 12, "2175.00", "5075.00"],
    ]);
    const mixed = taxDepreciationYears(asset({ businessUsePercent: dec("70") }), 2025);
    expect(pick(mixed, "depreciation", "depreciationClaimed", "closingAtv")).toEqual([["2750.00", "1925.00", "7250.00"]]);
  });

  it("ITX13 straight line until it's used up", () => {
    const rows = taxDepreciationYears(asset({ cost: dec("1200"), method: "sl", rate: dec("21"), availableOn: "2024-04-15" }), 2030);
    expect(pick(rows, "incomeYear", "depreciation", "closingAtv")).toEqual([
      [2025, "252.00", "948.00"],
      [2026, "252.00", "696.00"],
      [2027, "252.00", "444.00"],
      [2028, "252.00", "192.00"],
      [2029, "192.00", "0.00"],
      [2030, "0.00", "0.00"],
    ]);
  });

  it("ITX14 Investment Boost with straight line, then a sale", () => {
    const rows = taxDepreciationYears(
      asset({ cost: dec("100000"), method: "sl", rate: dec("20"), investmentBoost: true, availableOn: "2026-04-01", disposal: { date: "2029-06-30", proceeds: dec("40000") } }),
      2031,
    );
    expect(pick(rows, "incomeYear", "investmentBoost", "depreciation", "recovered", "closingAtv")).toEqual([
      [2027, "20000.00", "16000.00", "0.00", "64000.00"],
      [2028, "0.00", "16000.00", "0.00", "48000.00"],
      [2029, "0.00", "16000.00", "0.00", "32000.00"],
      [2030, "0.00", "0.00", "8000.00", "0.00"],
    ]);
    expect(rows[3].disposed).toBe(true);
  });

  it("ITX15 Investment Boost with diminishing value, part year", () => {
    const rows = taxDepreciationYears(asset({ cost: dec("2500"), rate: dec("25"), investmentBoost: true, availableOn: "2025-05-23" }), 2026);
    expect(pick(rows, "investmentBoost", "depreciation", "closingAtv")).toEqual([["500.00", "458.33", "1541.67"]]);
  });

  it("ITX16 mixed use claims the business share of the boost and depreciation", () => {
    const rows = taxDepreciationYears(asset({ cost: dec("45000"), businessUsePercent: dec("50"), investmentBoost: true, availableOn: "2026-03-01" }), 2026);
    expect(pick(rows, "investmentBoost", "boostClaimed", "depreciation", "depreciationClaimed", "closingAtv")).toEqual([["9000.00", "4500.00", "900.00", "450.00", "35100.00"]]);
  });

  it("ITX75 each year uses its own business use, and a sale uses what was claimed", () => {
    const van = (disposal: TaxAssetInput["disposal"]) =>
      taxDepreciationYears(asset({ cost: dec("40000"), businessUsePercent: dec("80"), businessUseYears: [{ incomeYear: 2027, percent: dec("60") }], availableOn: "2025-04-01", disposal }), 2028);
    expect(pick(van(null), "incomeYear", "depreciation", "depreciationClaimed", "closingAtv").slice(0, 2)).toEqual([
      [2026, "12000.00", "9600.00", "28000.00"],
      [2027, "8400.00", "5040.00", "19600.00"],
    ]);
    // 14,640.00 claimed of 20,400.00: 5,400.00 recovered x 14,640 / 20,400; a loss of 3,600.00 the same way.
    expect(van({ date: "2027-06-30", proceeds: dec("25000") }).at(-1)).toMatchObject({ incomeYear: 2028, recovered: "3875.29", loss: "0.00" });
    expect(van({ date: "2027-06-30", proceeds: dec("16000") }).at(-1)).toMatchObject({ recovered: "0.00", loss: "2583.53" });
    // A new percentage in the year of sale changes nothing: no depreciation was claimed at it.
    const sold = taxDepreciationYears(asset({ cost: dec("40000"), businessUsePercent: dec("80"), businessUseYears: [{ incomeYear: 2027, percent: dec("60") }], availableOn: "2025-04-01", disposal: { date: "2026-06-30", proceeds: dec("30000") } }), 2027);
    expect(sold.at(-1)).toMatchObject({ incomeYear: 2027, recovered: "1600.00" });
    // Brought in with its ATV: the earlier claims are at the percentage before the change.
    const older = taxDepreciationYears(asset({ cost: dec("20000"), businessUsePercent: dec("80"), businessUseYears: [{ incomeYear: 2027, percent: dec("60") }], opening: { incomeYear: 2027, atv: dec("10000") }, disposal: { date: "2027-06-30", proceeds: dec("8000") } }), 2028);
    expect(older.at(-1)).toMatchObject({ openingAtv: "7000.00", recovered: "753.85" });
  });

  it("ITX17 low-value write-off, recovery and a loss on sale", () => {
    const laptop = taxDepreciationYears(asset({ cost: dec("950"), method: "low_value", rate: null, availableOn: "2025-07-10", disposal: { date: "2027-05-01", proceeds: dec("300") } }), 2028);
    expect(pick(laptop, "incomeYear", "depreciation", "recovered", "closingAtv")).toEqual([
      [2026, "950.00", "0.00", "0.00"],
      [2027, "0.00", "0.00", "0.00"],
      [2028, "0.00", "300.00", "0.00"],
    ]);
    const car = taxDepreciationYears(
      asset({ cost: dec("20000"), businessUsePercent: dec("85"), opening: { incomeYear: 2027, atv: dec("7864") }, disposal: { date: "2026-09-01", proceeds: dec("6000") } }),
      2027,
    );
    expect(pick(car, "incomeYear", "openingAtv", "loss")).toEqual([[2027, "7864.00", "1584.40"]]);
    // The part above cost isn't taxable: recovered is at most cost less ATV.
    const gain = taxDepreciationYears(asset({ cost: dec("1000"), method: "sl", rate: dec("50"), availableOn: "2025-04-01", disposal: { date: "2026-06-01", proceeds: dec("1500") } }), 2027);
    expect(gain.at(-1)).toMatchObject({ incomeYear: 2027, recovered: "500.00" });
    // Not depreciable (land): no depreciation and no tax effect on sale.
    const land = taxDepreciationYears(asset({ method: "not_depreciable", rate: null, availableOn: "2025-04-01", disposal: { date: "2026-06-01", proceeds: dec("5000") } }), 2027);
    expect(pick(land, "depreciation", "recovered", "loss")).toEqual([
      ["0.00", "0.00", "0.00"],
      ["0.00", "0.00", "0.00"],
    ]);
  });
});

it("NZT7 holds zero-rate disposal losses for review and still recovers the Boost", () => {
  const sold = (proceeds: string) => taxDepreciationYears(asset({
    availableOn: "2025-05-22", method: "sl", rate: dec("0"), cost: dec("500000"), investmentBoost: true,
    disposal: { date: "2026-05-22", proceeds: dec(proceeds) },
  }), 2027)[1];
  expect(sold("350000")).toMatchObject({ loss: "0.00", lossForReview: "50000.00", recovered: "0.00" });
  expect(sold("430000")).toMatchObject({ loss: "0.00", recovered: "30000.00" });
});
