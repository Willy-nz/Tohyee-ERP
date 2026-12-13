import { parseCurrencyCode } from "@/lib/money/currency";
import { listSearchPattern } from "@/lib/lists/search";

export type DocumentFilters = { search?: unknown; currencyCode?: unknown };

/** The first four parameters are status, page cursor, awaiting payment and contact. */
export function documentFilters(kind: "invoice" | "bill", input: DocumentFilters) {
  const search = listSearchPattern(input.search);
  const currency = input.currencyCode ? parseCurrencyCode(input.currencyCode) : null;
  const alias = kind === "invoice" ? "i" : "b";
  const fields = kind === "invoice" ? "i.invoice_number, i.reference, i.invoice_date" : "b.supplier_invoice_number, b.bill_date";
  return {
    sql: `and ($5::text is null or concat_ws(' ', c.name, ${fields}, ${alias}.id, ${alias}.total) ilike $5)
          and ($6::text is null or ${alias}.currency_code = $6)`,
    params: [search, currency],
  };
}
