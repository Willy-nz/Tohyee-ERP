import { describe, expect, it } from "vitest";
import { dec } from "@/lib/money/decimal";
import { NO_CARRY, type PropertyYear, type RentalCarry, residentialRental } from "@/lib/tax/income/residential-rental";

const property = (id: string, fields: Partial<Omit<PropertyYear, "rent" | "costs" | "interest" | "opening" | "openingTransferred" | "otherIncome">> & { rent?: string; costs?: string; interest?: string; opening?: string; openingTransferred?: string; otherIncome?: string } = {}): PropertyYear => ({
  propertyId: id,
  name: `Property ${id}`,
  basis: "portfolio",
  exemption: "none",
  interestDeductible: null,
  sale: null,
  transferToPropertyId: null,
  ...fields,
  rent: dec(fields.rent ?? "0"),
  otherIncome: dec(fields.otherIncome ?? "0"),
  costs: dec(fields.costs ?? "0"),
  interest: dec(fields.interest ?? "0"),
  opening: dec(fields.opening ?? "0"),
  openingTransferred: dec(fields.openingTransferred ?? "0"),
});
const year = (properties: PropertyYear[], carried: RentalCarry = NO_CARRY, yearStart = "2025-04-01", march = true) => residentialRental({ yearStart, march, properties, carried });
const lines = (result: ReturnType<typeof year>) => result.adjustments.map((entry) => Number(entry.amount));

describe("residential rental ring-fencing (ITX78-ITX82, from IRD's pages and guides, not yet reviewed)", () => {
  it("ITX78 a loss carries forward, then comes off the next year's rental profit only", () => {
    const loss = year([property("1", { rent: "30000", costs: "50000" })]);
    expect(loss.boxes).toEqual({ A: "30000.00", B: "0.00", C: "0.00", D: "30000.00", E: "50000.00", F: "0.00", G: "30000.00", H: "0.00", I: "20000.00" });
    expect(lines(loss)).toEqual([20000]);
    const profit = year([property("1", { rent: "40000", costs: "25000" })], loss.carry, "2026-04-01");
    // A 15,000.00 profit uses 15,000.00 of it; 5,000.00 is still carried.
    expect(profit.boxes).toMatchObject({ E: "25000.00", F: "20000.00", G: "40000.00", H: "0.00", I: "5000.00" });
    expect(lines(profit)).toEqual([-20000, 5000]);
    const third = year([property("1", { rent: "40000", costs: "25000" })], profit.carry, "2027-04-01");
    expect(third.boxes).toMatchObject({ F: "5000.00", G: "30000.00", H: "10000.00", I: "0.00" });
  });

  it("ITX79 the portfolio shares deductions; an individual property keeps its own (IRD's Minerva and Kauri)", () => {
    const minerva = year([property("1", { rent: "20000", costs: "12000" }), property("2", { rent: "25000", costs: "30000" })]);
    expect([minerva.boxes.H, minerva.boxes.I, minerva.method]).toEqual(["3000.00", "0.00", "portfolio"]);
    const kauri = year([property("A", { rent: "50000", costs: "45000" }), property("C", { basis: "individual", rent: "20000", costs: "23000" })]);
    expect([kauri.boxes.H, kauri.boxes.I, kauri.method]).toEqual(["5000.00", "3000.00", "combination"]);
    expect(kauri.carry.pools).toEqual({ C: { excess: "3000.00", transferred: "0.00" } });
    // C joins the portfolio the next year and brings its excess with it.
    const joined = year([property("A", { rent: "50000", costs: "45000" }), property("C", { rent: "20000", costs: "20000" })], kauri.carry);
    expect([joined.boxes.F, joined.boxes.H, joined.boxes.I]).toEqual(["3000.00", "2000.00", "0.00"]);
  });

  it("ITX80 a taxable sale of an individual property releases what's left (IRD's Nikita)", () => {
    const sale = { inThisYear: true, tax: "bright_line" as const, profit: dec("60000") };
    const sold = year([property("C", { basis: "individual", opening: "80000", sale })]);
    expect(sold.boxes).toMatchObject({ B: "60000.00", G: "80000.00", H: "-20000.00", I: "0.00" });
    expect(sold.pools[0].released).toBe("20000.00");
  });

  it("ITX80 the portfolio releases only when every property is sold and every sale was taxable (IRD's Wang Shu)", () => {
    const sale = (profit: string, tax: "bright_line" | "not_taxable" = "bright_line") => ({ inThisYear: true, tax, profit: dec(profit) });
    const both = year([property("1", { rent: "12000", costs: "20000", sale: sale("6000") }), property("2", { rent: "8000", costs: "15000", sale: sale("4000") })]);
    expect([both.boxes.D, both.boxes.H, both.boxes.I]).toEqual(["30000.00", "-5000.00", "0.00"]);
    const one = year([property("1", { rent: "12000", costs: "20000", sale: sale("6000") }), property("2", { rent: "8000", costs: "15000", sale: sale("0", "not_taxable") })]);
    expect([one.boxes.H, one.boxes.I, one.carry.waiting]).toEqual(["0.00", "9000.00", "9000.00"]);
    // One taxed sale while another property is still held: nothing's released, and a later untaxed sale is remembered.
    const held = year([property("1", { costs: "5000", sale: sale("0", "not_taxable") }), property("2", { rent: "1000", costs: "2000" })]);
    expect([held.boxes.H, held.boxes.I, held.carry.portfolioTaxed]).toEqual(["0.00", "6000.00", false]);
    const last = year([property("1", { sale: { ...sale("0", "not_taxable"), inThisYear: false } }), property("2", { sale: sale("1000") })], held.carry);
    expect([last.boxes.H, last.carry.waiting]).toEqual(["0.00", "5000.00"]);
  });

  it("ITX81 transferred deductions are never released (IRD's Nozomi)", () => {
    const untaxed = { inThisYear: true, tax: "not_taxable" as const, profit: dec("0") };
    const a = year([property("A", { basis: "individual", costs: "2000", sale: untaxed })]);
    expect([a.carry.waiting, a.boxes.I]).toEqual(["2000.00", "2000.00"]);
    // Two years later B is bought and takes the 2,000.00, then is sold in a taxable sale with 3,000.00 of its own.
    const b = year([property("B", { basis: "individual", rent: "0", costs: "3000" })], a.carry);
    expect(b.carry).toEqual({ pools: { B: { excess: "5000.00", transferred: "2000.00" } }, waiting: "0.00", portfolioTaxed: true });
    const sold = year([property("B", { basis: "individual", sale: { ...untaxed, tax: "bright_line" } })], b.carry);
    expect([sold.pools[0].released, sold.boxes.H, sold.boxes.I, sold.carry.waiting]).toEqual(["3000.00", "-3000.00", "2000.00", "2000.00"]);
    // An untaxed sale with another property held moves the excess across in the same year.
    const moved = year([property("A", { basis: "individual", costs: "2000", sale: untaxed }), property("B", { basis: "individual", rent: "5000", costs: "1000" })]);
    expect([moved.boxes.H, moved.boxes.I]).toEqual(["2000.00", "0.00"]);
  });

  it("ITX82 80% of interest in the 2025 income year, unless exempt or typed, and all of it from 2026", () => {
    const of = (fields: Parameters<typeof property>[1], start = "2024-04-01", march = true) => year([property("1", { rent: "30000", costs: "5000", interest: "20000", ...fields })], NO_CARRY, start, march);
    const limited = of({});
    expect([limited.boxes.E, limited.boxes.H, limited.interestIncurred, limited.interestClaimed]).toEqual(["21000.00", "9000.00", "20000.00", "16000.00"]);
    expect(lines(limited)).toEqual([4000]);
    expect(of({ exemption: "new_build" }).boxes.H).toBe("5000.00");
    expect(of({ interestDeductible: dec("18000") }).boxes.H).toBe("7000.00");
    expect(of({}, "2025-04-01").boxes.H).toBe("5000.00");
    // Another balance date isn't guessed.
    const october = of({}, "2024-11-01", false);
    expect([october.interestClaimed, october.warnings.length]).toEqual(["0.00", 1]);
  });
});
