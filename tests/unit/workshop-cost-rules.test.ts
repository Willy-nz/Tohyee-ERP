import { describe, expect, it } from "vitest";
import { splitAmount } from "@/lib/workshop/cost-rules";

/** Splitting a cost across jobs (WKC2-WKC4 in docs/ACCOUNTING-EXAMPLES.md, following common practice, not yet reviewed). */
describe("workshop cost splits", () => {
  it("WKC2 splits by weight: 40.00 of silver across 4.80 g and 3.20 g", () => {
    expect(splitAmount("40.00", [{ jobId: "a", measure: "4.80" }, { jobId: "b", measure: "3.20" }])).toEqual([
      { jobId: "a", amount: "24.00" },
      { jobId: "b", amount: "16.00" },
    ]);
    expect(splitAmount("300.00", [{ jobId: "c", measure: "2.00" }])).toEqual([{ jobId: "c", amount: "300.00" }]);
  });

  it("WKC3 splits evenly per piece: a job of two pieces takes two shares", () => {
    const one = { measure: "1" };
    expect(splitAmount("30.00", [{ jobId: "a", ...one }, { jobId: "b", ...one }, { jobId: "c", ...one }]).map((share) => share.amount)).toEqual(["10.00", "10.00", "10.00"]);
    expect(splitAmount("30.00", [{ jobId: "a", measure: "2" }, { jobId: "b", ...one }]).map((share) => share.amount)).toEqual(["20.00", "10.00"]);
  });

  it("WKC4 the cents left over go to the heaviest piece, so the shares add up", () => {
    // 10.00 across 3.00 g, 3.00 g and 1.00 g: 4.28, 4.28 and 1.42 make 9.98; the 2 cents go to the first 3.00 g piece.
    expect(splitAmount("10.00", [{ jobId: "a", measure: "3.00" }, { jobId: "b", measure: "3.00" }, { jobId: "c", measure: "1.00" }]).map((share) => share.amount)).toEqual(["4.30", "4.28", "1.42"]);
    // 10.00 evenly across three pieces: 3.34, 3.33, 3.33.
    expect(splitAmount("10.00", [{ jobId: "a", measure: "1" }, { jobId: "b", measure: "1" }, { jobId: "c", measure: "1" }]).map((share) => share.amount)).toEqual(["3.34", "3.33", "3.33"]);
    expect(() => splitAmount("10.00", [])).toThrow();
    expect(() => splitAmount("10.00", [{ jobId: "a", measure: "0" }])).toThrow();
  });
});
