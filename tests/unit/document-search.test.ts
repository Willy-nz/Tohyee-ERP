import { expect, test } from "vitest";
import { documentFilters } from "@/lib/document-search";

test("document searches bind text literally and scope currency before paging", () => {
  const search = "  A_100% O'Brien  ";
  const invoices = documentFilters("invoice", { search, currencyCode: "usd" });
  expect(invoices.params).toEqual(["%A\\_100\\% O'Brien%", "USD"]);
  expect(invoices.sql).toContain("i.reference");
  expect(invoices.sql).not.toContain(search.trim());
  expect(invoices.sql).toContain("i.currency_code = $6");
  const bills = documentFilters("bill", {});
  expect(bills.params).toEqual([null, null]);
  expect(bills.sql).toContain("b.supplier_invoice_number");
  expect(bills.sql).not.toContain("i.reference");
  expect(() => documentFilters("invoice", { search: "a".repeat(101) })).toThrow(/shorter/);
  expect(() => documentFilters("bill", { currencyCode: "xyz" })).toThrow();
});
