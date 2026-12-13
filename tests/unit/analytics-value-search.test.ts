import { expect, test } from "vitest";
import { buildDistinctValuesSql } from "@/lib/analytics/query";

test("viewer value search binds literal text and searches before limiting the tile's values", () => {
  const term = "O'Brien_100%";
  const built = buildDistinctValuesSql({
    table: "sales", groupBy: null, measures: [], filters: [], dateField: null,
    sort: {by: "category", direction: "asc"}, limit: null
  }, [{name: "customer", type: "VARCHAR"}], "customer", {}, term);
  expect(built.sql).not.toContain(term);
  expect(built.params).toEqual([term]);
  expect(built.sql).toMatch(/contains.*order by 1 limit 500/i);
});
