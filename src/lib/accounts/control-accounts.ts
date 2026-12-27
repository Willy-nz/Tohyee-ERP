import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";

export type ControlAccount = { systemKey: string; label: string; accountClass: string };

export const RECEIVABLE_ACCOUNT: ControlAccount = { systemKey: "accounts_receivable", label: "accounts receivable", accountClass: "asset" };
export const GST_ACCOUNT: ControlAccount = { systemKey: "gst", label: "GST", accountClass: "liability" };

/**
 * A control account, found by its system key (see the default chart: 1100
 * for accounts receivable, 2000 for accounts payable and 2100 for GST).
 * `refused` says what can't be done without it.
 */
export async function controlAccountCode(tx: OrgTx, control: ControlAccount, refused: string): Promise<string> {
  const result = await tx.query<{ code: string; name: string; account_class: string; currency_code: string | null }>(
    "select code, name, account_class, currency_code from accounts where system_key = $1",
    [control.systemKey],
  );
  const row = result.rows[0];
  if (!row) {
    throw new ValidationError(
      `No account is set up as ${control.label}, so ${refused}. A new organisation gets one in its starting chart of accounts.`,
    );
  }
  if (row.account_class !== control.accountClass) {
    throw new ValidationError(
      `Account ${row.code} (${row.name}) is used for ${control.label}, so it has to be an ${control.accountClass} account.`,
    );
  }
  if (row.currency_code !== null) {
    throw new ValidationError(
      `Account ${row.code} (${row.name}) is used for ${control.label}, so it has to be in the base currency, not ${row.currency_code}.`,
    );
  }
  return row.code;
}
