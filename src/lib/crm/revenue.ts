import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";

type Revenue = { code: string; name: string; preferred: boolean };

export function revenueCode(accounts: Revenue[]) {
  const account = accounts.find(a => a.preferred)
    ?? accounts.find(a => a.code === "4000" && a.name.trim().toLowerCase() === "sales")
    ?? (accounts.length === 1 ? accounts[0] : undefined);
  if (!account) throw new ValidationError(accounts.length
    ? "Choose a default sales account on this customer before converting the opportunity."
    : "There is no active revenue account.");
  return account.code;
}

export async function opportunityRevenue(tx: OrgTx, contactId: string) {
  const accounts = await tx.query<Revenue>(
    `select a.code, a.name, (a.id is not distinct from c.default_sales_account_id) as preferred
       from accounts a cross join contacts c
      where c.id = $1 and a.is_active and a.account_class = 'revenue'`, [contactId]);
  return revenueCode(accounts.rows);
}
