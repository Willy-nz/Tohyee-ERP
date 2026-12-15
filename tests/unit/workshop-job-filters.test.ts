import { expect, it } from "vitest";
import { inJobWindow, matchesJob } from "@/lib/workshop/job-filters";

it("uses the same seven calendar dates as the finished dashboard count", () => {
  const range = { kind: "finished", today: "2027-01-03" } as const;
  const visible = (reachedOn: string | null) => inJobWindow({ dueOn: null, reachedOn }, range);
  expect(["2026-12-27", "2026-12-28", "2027-01-03", "2027-01-04", null].map(visible)).toEqual([false, true, true, false, false]);
});

it("checks the promised date independently of the last stage", () => {
  const job = { reachedOn: "2026-12-12", dueOn: "2026-12-15" };
  expect(inJobWindow(job, { kind: "due", today: "2026-12-15" })).toBe(true);
  expect(inJobWindow(job, { kind: "due", today: "2026-12-12" })).toBe(false);
  expect(inJobWindow(job)).toBe(true);
});

it("combines words across customer, piece, metal, order and invoice", () => {
  const job = { orderName: "#112", contactName: "Taylor", description: "Oval ring", metal: "Silver", invoiceNumber: "INV-34" };
  expect(matchesJob(job, " tayLOR  112 ring INV-34 silver ")).toBe(true);
  expect(matchesJob(job, "Taylor gold")).toBe(false);
  expect(matchesJob({ ...job, metal: null }, " ")).toBe(true);
});
