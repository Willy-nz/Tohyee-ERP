import { describe, expect, it } from "vitest";
import { isDecimalString } from "@/lib/money/decimal";
import { couldBecomeAmount, normaliseTypedAmount, typedAmountProblem } from "@/lib/money/typed-amount";

describe("amounts as people type them", () => {
  it.each([
    ["1,250.50", "1250.50"],
    ["$1,250.50", "1250.50"],
    ["$ 1,250.50 ", "1250.50"],
    ["1 250.50", "1250.50"],
    ["1\u00a0250\u00a0000", "1250000"],
    ["-$1,250.50", "-1250.50"],
    ["$-12", "-12"],
    ["-1,250.50", "-1250.50"],
    ["1,234,567", "1234567"],
    ["12.5", "12.5"],
    ["1250.505", "1250.505"],
    ["", ""],
  ])("%j becomes %j", (typed, plain) => {
    expect(normaliseTypedAmount(typed)).toBe(plain);
    expect(typedAmountProblem(typed)).toBeNull();
  });

  it.each(["1,25", "1,2505", "12,34.50", "1250,000", ",250", "1,250 000", "1.250,50", "1 2", "1.2.3", "--5", "-$-5", "12abc", "5%", "(5)", ".", "$"])("%j is left as typed and marked", (typed) => {
    expect(normaliseTypedAmount(typed)).toBe(typed);
    expect(isDecimalString(normaliseTypedAmount(typed))).toBe(false);
    expect(typedAmountProblem(typed)).toBe("Use a number like 1250.50.");
  });

  it("says so when an amount can't be negative", () => {
    expect(typedAmountProblem("-$5", { negative: false })).toBe("This can't be negative.");
    expect(typedAmountProblem("5", { negative: false })).toBeNull();
  });

  it("doesn't call an amount wrong while it's still being typed", () => {
    for (const text of ["$", "-", "1,", "1,2", "1,25", "1,250", "1,250.", "1,250,0", "12.", "1 25"]) expect(couldBecomeAmount(text), text).toBe(true);
    for (const text of ["1,2505", "1,,", "abc", "1.2.", "1250,", "1,25."]) expect(couldBecomeAmount(text), text).toBe(false);
  });

  it("the server still takes plain decimals only", () => {
    expect(isDecimalString("1,250.50")).toBe(false);
    expect(isDecimalString("$1250.50")).toBe(false);
  });
});
