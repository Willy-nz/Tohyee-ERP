import { describe, expect, it } from "vitest";
import { dec } from "@/lib/money/decimal";
import { basisFromRatio, dividendCheck, dividendTotals, type DividendInput, provenBasis } from "@/lib/tax/income/dividend-list";
import { money } from "@/lib/tax/income/rules";

const dividend = (netReceived: string, imputationCredit: string, booked: DividendInput["booked"], rwt = "0.00"): DividendInput => ({ netReceived, imputationCredit, rwt, booked });
const show = (totals: ReturnType<typeof dividendTotals>) => Object.fromEntries(Object.entries(totals).map(([key, value]) => [key, money(value)]));

describe("dividends received (ITX83-ITX85, following common practice, not yet reviewed)", () => {
  it("ITX83 adds only what income doesn't hold yet", () => {
    const list = [dividend("7200.00", "2800.00", "cash"), dividend("720.00", "280.00", "full"), dividend("67.00", "28.00", "not_booked", "5.00")];
    expect(show(dividendTotals(list, "company"))).toEqual({ imputationCredits: "3108.00", imputationToAdd: "2828.00", rwt: "5.00", rwtToAdd: "5.00", notBooked: "67.00", full: "11100.00" });
  });

  it("ITX84 checks each dividend's credits against 28% of the full dividend", () => {
    expect(dividendCheck(dividend("7200.00", "2800.00", "cash"))).toEqual({ full: "10000.00", claimable: "2800.00", overLimit: false });
    expect(dividendCheck(dividend("67.00", "28.00", "cash", "5.00"))).toEqual({ full: "100.00", claimable: "28.00", overLimit: false });
    // 3,000.00 on 7,200.00: 28% of 10,200.00 is 2,856.00. A total over the year would have hidden it.
    const over = dividend("7200.00", "3000.00", "cash");
    expect(dividendCheck(over)).toEqual({ full: "10200.00", claimable: "2856.00", overLimit: true });
    expect(money(dividendTotals([over, dividend("1000.00", "0.00", "cash")], "company").imputationCredits)).toBe("2856.00");
    expect(money(dividendTotals([over], "individual").imputationCredits)).toBe("3000.00");
  });

  const proof = (accounts: Array<[string, string, ("income" | "expense")?, ("full" | "not_taxable")?]>, credits = "2800", adjustments: Array<[string, string]> = [], otherIncome = "0") =>
    provenBasis({
      credits: dec(credits),
      otherIncome: dec(otherIncome),
      accounts: accounts.map(([name, amount, side = "income", treatment = "full"], index) => ({ code: `45${index}0`, name, side, amount: dec(amount), treatment })),
      adjustments: adjustments.map(([description, amount]) => ({ description, amount: dec(amount) })),
    })?.basis ?? null;

  it("ITX85 the books prove it only at exactly 28:72 or 28:100 on accounts named as dividends", () => {
    expect(proof([["Dividends received", "7200"]])).toBe("net");
    expect(proof([["Dividend income", "10000"]])).toBe("gross");
    expect(proof([["Dividends A", "3600"], ["Dividends B", "3600"], ["Sales", "50000"]])).toBe("net");
    expect(money(dec("38.89")) && basisFromRatio(dec("100"), dec("38.89"))).toBe("net");
    for (const accounts of [[["Dividends received", "7200.05"]], [["Dividends received", "6700"]], [["Investment income", "7200"]], [["Dividends received", "7200", "income", "not_taxable"]], [["Dividends received", "7200"], ["Imputation credits", "2800"]]] as Parameters<typeof proof>[0][]) {
      expect(proof(accounts), JSON.stringify(accounts)).toBeNull();
    }
    // Already grossed up by hand: adding the credits again would tax them twice.
    expect(proof([["Dividends received", "7200"]], "2800", [["Imputation credits on dividends", "2800"]])).toBeNull();
    expect(proof([["Dividends received", "7200"]], "2800", [["Year-end entry", "2800"]])).toBeNull();
    expect(proof([["Dividends received", "7200"]], "2800", [["Holiday pay", "4000"]])).toBe("net");
    // Other income typed for the year could already hold the credits.
    expect(proof([["Dividends received", "7200"]], "2800", [], "2800")).toBeNull();
  });
});
