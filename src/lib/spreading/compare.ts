import type { OrgTx } from "@/lib/db/org-transaction";
import { formatMoney } from "@/lib/format";
import type { Compared } from "@/lib/books-check/books-check-compared";
import { dec, isZero } from "@/lib/money/decimal";
import { getSpreadWorksheet } from "@/lib/spreading/service";

/**
 * Prepayments, income in advance and the two accruals (BC12). The worksheet
 * knows what is held now, not on a past date, so the totals are compared as
 * they are today; and every month up to the month end has to be posted.
 */
export async function compareSpreading(tx: OrgTx, periodEnd: string): Promise<Map<string, Compared>> {
  const found = new Map<string, Compared>();
  const worksheet = await getSpreadWorksheet(tx);
  if (worksheet.booksElsewhere) return found;
  const month = periodEnd.slice(0, 7);
  for (const row of worksheet.tieOut) {
    if (!row.account || (isZero(dec(row.worksheet)) && isZero(dec(row.ledger)))) continue;
    const items = worksheet.items.filter((item) => item.kind === row.kind);
    const waiting = items.filter((item) => item.months.some((entry) => entry.runId === null && entry.month <= month)).length;
    const outBy = !isZero(dec(row.difference));
    const parts = [
      outBy
        ? `Spreading worksheet ${formatMoney(row.worksheet)}, account ${formatMoney(row.ledger)} today: out by ${formatMoney(row.difference)}.`
        : `Matches the Spreading worksheet today (${formatMoney(row.worksheet)}).`,
      waiting > 0 ? `${waiting} ${waiting === 1 ? "item hasn't" : "items haven't"} been posted up to this month.` : "",
    ];
    found.set(row.account.id, { agrees: !outBy && waiting === 0, detail: parts.filter(Boolean).join(" "), href: "/operations/spreading" });
  }
  return found;
}
