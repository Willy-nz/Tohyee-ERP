import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";
import { DOCUMENT_NOUNS, type DocumentKind } from "@/lib/fx/documents";
import { countsWhenSettled } from "@/lib/reports/gst-boxes";
import type { GstBasis } from "@/lib/tax/categories";

/**
 * Foreign-currency sales documents while sales count when they're settled
 * (the payments basis) aren't supported yet: which rate the GST return
 * should count a part payment at isn't settled (MC11).
 */
export async function assertForeignSalesBasis(tx: OrgTx, kind: DocumentKind, currencyCode: string): Promise<void> {
  if (currencyCode === tx.baseCurrency || (kind !== "invoice" && kind !== "credit_note")) return;
  const basis = (await tx.query<{ gst_basis: GstBasis }>("select gst_basis from organisation_settings where id = true")).rows[0]?.gst_basis;
  if (basis && countsWhenSettled(basis, "sales")) {
    throw new ValidationError(
      `Foreign-currency ${DOCUMENT_NOUNS[kind]}s aren't supported yet while sales count for GST when they're paid (the payments basis): refused rather than guessed.`,
    );
  }
}
