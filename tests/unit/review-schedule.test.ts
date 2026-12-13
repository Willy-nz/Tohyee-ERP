import { expect, test } from "vitest";
import { nextReview, reviewDate } from "@/lib/ai/review-schedule";

test("a recurring check advances to the next calendar slot, including leap years", () => {
  expect(nextReview("2026-12-31","daily")).toBe("2027-01-01");
  expect(nextReview("2026-12-13","weekly")).toBe("2026-12-14");
  expect(nextReview("2026-12-14","weekly")).toBe("2026-12-21");
  expect(nextReview("2028-02-29","monthly")).toBe("2028-03-01");
  expect(nextReview("2026-12-13","off")).toBeNull();
});

test("7 am is local in summer and winter and missed jobs stay due", () => {
  const date = (iso:string) => reviewDate(new Date(iso),"Pacific/Auckland");
  expect(date("2026-12-12T17:59:59Z")).toBe("2026-12-12");
  expect(date("2026-12-12T18:00:00Z")).toBe("2026-12-13");
  expect(date("2026-06-12T18:59:59Z")).toBe("2026-06-12");
  expect(date("2026-06-12T19:00:00Z")).toBe("2026-06-13");
});
