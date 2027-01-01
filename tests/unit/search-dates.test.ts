import { expect, it } from "vitest";
import { dateTerms } from "@/lib/search/service";

it("reads a day in a search, and without a year means this year's and last year's", () => {
  expect(dateTerms("4 Oct", "2027-01-01")).toEqual(["2027-10-04", "2026-10-04"]);
  expect(dateTerms("4 october 2026", "2027-01-01")).toEqual(["2026-10-04"]);
  expect(dateTerms("2026-10-04", "2027-01-01")).toEqual(["2026-10-04"]);
  // Only the year that had one.
  expect(dateTerms("29 Feb", "2029-03-01")).toEqual(["2028-02-29"]);
  for (const words of ["31 Feb", "0 Oct", "40 Oct", "4 Koru", "Oct", "INV-0106"]) expect(dateTerms(words, "2027-01-01"), words).toEqual([]);
});
