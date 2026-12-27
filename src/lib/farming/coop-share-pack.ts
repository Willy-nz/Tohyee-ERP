import type { OrgTx } from "@/lib/db/org-transaction";
import { coopShareSchedule, hasCoopShareRegister, scheduleSourceFiles } from "@/lib/farming/coop-shares";
import { amount, nzDate, type PackCoopShares, row, text } from "@/lib/reports/accountant-pack";
import type { ReportExportRow } from "@/lib/reports/export-types";

/** The co-op share register's part of the year-end accountant pack (CSR9): its tables and the statements its entries name. Null when there's no register. */
export async function packCoopShares(tx: OrgTx, { yearStart, yearEnd }: { yearStart: string; yearEnd: string }): Promise<PackCoopShares | null> {
  if (!(await hasCoopShareRegister(tx))) return null;
  const register = await coopShareSchedule(tx, { yearEnd });
  const source = (entry: { sourceReference: string | null; file: { fileName: string; removed: boolean } | null }) =>
    text([entry.sourceReference, entry.file ? `${entry.file.fileName}${entry.file.removed ? " (removed)" : ""}` : null].filter(Boolean).join("; "));
  const shareRows: ReportExportRow[] = [];
  const paidRows: ReportExportRow[] = [];
  for (const holding of register.holdings) {
    const name = [text(holding.coopName), text(holding.shareClass)];
    shareRows.push(row([...name, text(nzDate(yearStart)), text("Opening"), amount(holding.opening.quantity), amount(holding.opening.value), text("")], "section"));
    for (const movement of holding.movements) {
      shareRows.push(row([...name, text(nzDate(movement.date)), text(movement.kindLabel), amount(movement.quantity), amount(movement.value), source(movement)]));
    }
    shareRows.push(row([...name, text(nzDate(yearEnd)), text("Closing"), amount(holding.closing.quantity), amount(holding.closing.value), text("")], "total"));
    for (const paid of holding.distributions) {
      paidRows.push(row([...name, text(nzDate(paid.date)), text(paid.kindLabel), amount(paid.amount), paid.imputationCredits === null ? text("") : amount(paid.imputationCredits), source(paid)]));
    }
  }
  const totals = register.totals;
  return {
    tables: [
      {
        title: "Shares",
        columns: ["Co-op", "Share class", "Date", "Movement", "Quantity", "Value", "Source statement"],
        rows: [
          ...shareRows,
          row([text(""), text(""), text(""), text("Total opening value"), text(""), amount(totals.openingValue), text("")], "total"),
          row([text(""), text(""), text(""), text("Total closing value"), text(""), amount(totals.closingValue), text("")], "total"),
        ],
      },
      {
        title: "Dividends, rebates and retentions",
        columns: ["Co-op", "Share class", "Date", "Kind", "Amount", "Imputation credits", "Source statement"],
        rows: [
          ...paidRows,
          row([text(""), text(""), text(""), text("Total dividends"), amount(totals.dividends), amount(totals.imputationCredits), text("")], "total"),
          row([text(""), text(""), text(""), text("Total rebates"), amount(totals.rebates), text(""), text("")], "total"),
          row([text(""), text(""), text(""), text("Total retentions"), amount(totals.retentions), text(""), text("")], "total"),
        ],
      },
    ],
    statements: await scheduleSourceFiles(tx, register),
  };
}
