import { describe, expect, it } from "vitest";
import { dec } from "@/lib/money/decimal";
import { ir3Return } from "@/lib/tax/income/ir3";
import { ir4Return } from "@/lib/tax/income/ir4";
import type { ImputationBasis } from "@/lib/tax/income/dividend-credits";
import { type TaxpayerType } from "@/lib/tax/income/rules";
import { workpaper } from "@/lib/tax/income/workpaper";

const paper = (type: TaxpayerType, booked: string, basis: ImputationBasis | null, input: { imputation?: string; other?: string; tax?: string; rwt?: string | null; forward?: string } = {}) =>
  workpaper({
    type,
    year: 2026,
    accounts: [{ accountId: "1", code: "4500", name: "Dividends", side: "income", amount: dec(booked), treatment: "full", businessUsePercent: null }],
    typedAdjustments: [],
    otherIncome: dec(input.other ?? "0"),
    lossesBroughtForward: dec("0"),
    taxCredits: dec(input.tax ?? "0"),
    imputationCredits: dec(input.imputation ?? "2800"),
    imputationBasis: basis,
    rwtNotInIncome: input.rwt == null ? null : dec(input.rwt),
    imputationBroughtForward: dec(input.forward ?? "0"),
  });

describe("credits on dividends and interest are income too (ITX72-ITX74, not yet reviewed)", () => {
  it("ITX72 a company with the cash dividend in the books: the credits are added on their own line", () => {
    const net = paper("company", "7200", "net");
    expect(net).toMatchObject({ netProfit: "7200.00", imputationAdded: "2800.00", taxableIncome: "10000.00", tax: "2800.00", rit: "0.00", imputationLoss: "0.00", lossCarriedForward: "0.00", imputationUnanswered: false });
    const ir4 = ir4Return({ incomeYear: 2026, workpaper: net, paidTowardsYear: dec("0") });
    expect([ir4.boxes["20B"], ir4.boxes["30G"], ir4.boxes["30J"]]).toEqual(["10000.00", "2800.00", "0.00"]);
  });

  it("ITX72 with the dividend already in at 10,000.00, nothing is added twice", () => {
    expect(paper("company", "10000", "gross")).toMatchObject({ imputationAdded: "0.00", taxableIncome: "10000.00", rit: "0.00", lossCarriedForward: "0.00", imputationUnanswered: false });
  });

  it("ITX73 not answered: nothing is added, and the figures are marked as not to be relied on", () => {
    expect(paper("company", "7200", null)).toMatchObject({ imputationAdded: "0.00", taxableIncome: "7200.00", imputationUnanswered: true });
    // No credits: nothing to answer.
    expect(paper("company", "7200", null, { imputation: "0" }).imputationUnanswered).toBe(false);
  });

  it("ITX72 an individual on 39% and a trust", () => {
    const unanswered = paper("individual", "0", null, { other: "207200" });
    const net = paper("individual", "0", "net", { other: "207200" });
    expect([unanswered.taxableIncome, net.taxableIncome]).toEqual(["207200.00", "210000.00"]);
    expect([unanswered.rit, net.rit]).toEqual(["57085.50", "58177.50"]);
    const ir3 = ir3Return({ incomeYear: 2026, workpaper: net, paidTowardsYear: dec("0") });
    // The credits go with the dividend's own box, not the business's box 24.
    expect([ir3.boxes["24"], ir3.boxes.other, ir3.boxes["28"], ir3.boxes.W7]).toEqual(["0.00", "210000.00", "210000.00", "2800.00"]);
    expect(paper("trust", "7200", "net")).toMatchObject({ taxableIncome: "10000.00", tax: "3300.00", rit: "500.00", lossCarriedForward: "0.00" });
  });

  it("ITX72 credits brought forward from last year are never income", () => {
    expect(paper("individual", "5000", "net", { imputation: "300", forward: "400" })).toMatchObject({ imputationAdded: "300.00", taxableIncome: "5300.00", imputationBroughtForward: "400.00" });
  });

  it("ITX74 RWT on interest recorded after tax is added to income", () => {
    const given = { imputation: "0", tax: "280" };
    expect(paper("company", "720", null, given)).toMatchObject({ taxableIncome: "720.00", taxToPay: "-78.40" });
    expect(paper("company", "720", null, { ...given, rwt: "280" })).toMatchObject({ rwtAdded: "280.00", taxableIncome: "1000.00", tax: "280.00", taxToPay: "0.00" });
  });
});
