import { describe, expect, it } from "vitest";
import { splitAmount, estimateBatch } from "@/lib/workshop/cost-rules";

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

describe("WKE2 a batch's estimate from the usual rates", () => {
  const rates = [
    { id: "1", label: "Sterling cast only", batchKind: "casting" as const, finish: "cast_only" as const, metal: "Sterling silver", basis: "piece" as const, amount: "25.00" },
    { id: "2", label: "Sterling hand finish", batchKind: "casting" as const, finish: "hand_finish" as const, metal: "Sterling silver", basis: "gram" as const, amount: "15.50" },
    { id: "3", label: "9ct cast only", batchKind: "casting" as const, finish: "cast_only" as const, metal: "9ct gold", basis: "gram" as const, amount: "98.26" },
    { id: "4", label: "9ct pattern fee", batchKind: "casting" as const, finish: "cast_only" as const, metal: "9ct gold", basis: "piece" as const, amount: "4.50" },
    { id: "5", label: "Courier, both ways", batchKind: "casting" as const, finish: null, metal: null, basis: "batch" as const, amount: "14.00" },
    { id: "6", label: "Gold plating", batchKind: "plating" as const, finish: null, metal: null, basis: "piece" as const, amount: "28.50" },
  ];
  it("counts pieces, grams and the batch, by finish and metal", () => {
    const pieces = [
      { metal: "Sterling silver", quantity: "1", weightGrams: null },
      { metal: "sterling silver", quantity: "2", weightGrams: null },
      { metal: "9ct gold", quantity: "1", weightGrams: "2.613" },
    ];
    expect(estimateBatch({ kind: "casting", finish: "cast_only" }, pieces, rates)).toEqual({
      total: "350.25",
      lines: [
        { label: "Sterling cast only", basis: "piece", measure: "3", amount: "75.00" },
        { label: "9ct cast only", basis: "gram", measure: "2.613", amount: "256.75" },
        { label: "9ct pattern fee", basis: "piece", measure: "1", amount: "4.50" },
        { label: "Courier, both ways", basis: "batch", measure: "1", amount: "14.00" },
      ],
      missing: [],
    });
  });
  it("a per-gram rate counts only the pieces weighed, and says how many it left out", () => {
    const pieces = [
      { metal: "Sterling silver", quantity: "1", weightGrams: "4" },
      { metal: "Sterling silver", quantity: "1", weightGrams: null },
    ];
    expect(estimateBatch({ kind: "casting", finish: "hand_finish" }, pieces, rates)).toEqual({
      total: "76.00",
      lines: [
        { label: "Sterling hand finish", basis: "gram", measure: "4", amount: "62.00" },
        { label: "Courier, both ways", basis: "batch", measure: "1", amount: "14.00" },
      ],
      missing: ["Sterling hand finish: 1 piece has no weight yet."],
    });
  });
  it("plating has its own rates; nothing applying is no estimate", () => {
    expect(estimateBatch({ kind: "plating", finish: null }, [{ metal: "Sterling silver", quantity: "2", weightGrams: null }], rates).total).toBe("57.00");
    expect(estimateBatch({ kind: "casting", finish: null }, [{ metal: "Brass", quantity: "1", weightGrams: null }], rates.slice(0, 4))).toEqual({ total: null, lines: [], missing: [] });
  });
});
