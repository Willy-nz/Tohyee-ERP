import { writeAuditEvent } from "@/lib/audit";
import type { OrgTx } from "@/lib/db/org-transaction";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { cmp, dec, parseDecimalInput } from "@/lib/money/decimal";
import { EXPENSE_TREATMENTS, INCOME_TREATMENTS, TREATMENT_LABELS, TREATMENTS, type Treatment } from "@/lib/tax/income/rules";
import { requireId, requireOneOf } from "@/lib/validation";

/* How each income and expense account counts for income tax (ITX2). */

export type AccountTreatment = {
  accountId: string;
  code: string;
  name: string;
  side: "income" | "expense";
  isActive: boolean;
  treatment: Treatment;
  businessUsePercent: string | null;
  /** Set on this account, rather than the default. */
  isSet: boolean;
};

type TreatmentRow = {
  id: string;
  code: string;
  name: string;
  account_class: "revenue" | "expense";
  system_key: string | null;
  is_active: boolean;
  treatment: Treatment | null;
  business_use_percent: string | null;
};

function toTreatment(row: TreatmentRow): AccountTreatment {
  // The capital gains on disposal account starts as not taxable (ITX2).
  const fallback: Treatment = row.system_key === "fixed_asset_capital_gain" ? "not_taxable" : "full";
  return {
    accountId: row.id,
    code: row.code,
    name: row.name,
    side: row.account_class === "revenue" ? "income" : "expense",
    isActive: row.is_active,
    treatment: row.treatment ?? fallback,
    businessUsePercent: row.business_use_percent,
    isSet: row.treatment !== null,
  };
}

export async function listAccountTreatments(tx: OrgTx): Promise<AccountTreatment[]> {
  const result = await tx.query<TreatmentRow>(
    `select a.id::text, a.code, a.name, a.account_class, a.system_key, a.is_active, t.treatment, t.business_use_percent::text
       from accounts a left join account_tax_treatments t on t.account_id = a.id
      where a.account_class in ('revenue', 'expense')
      order by a.code, a.id`,
  );
  return result.rows.map(toTreatment);
}

/** Sets how an income or expense account counts for income tax (ITX2). */
export async function setAccountTreatment(tx: OrgTx, input: { accountId: unknown; treatment: unknown; businessUsePercent?: unknown }): Promise<AccountTreatment> {
  const accountId = requireId(input.accountId, "accountId");
  const treatment = requireOneOf(input.treatment, "treatment", TREATMENTS);
  const found = await tx.query<TreatmentRow>(
    `select a.id::text, a.code, a.name, a.account_class, a.system_key, a.is_active, t.treatment, t.business_use_percent::text
       from accounts a left join account_tax_treatments t on t.account_id = a.id where a.id = $1 for update of a`,
    [accountId],
  );
  const row = found.rows[0];
  if (!row) throw new NotFoundError("Account not found.");
  if (row.account_class !== "revenue" && row.account_class !== "expense") throw new ValidationError(`${row.code} ${row.name} isn't an income or expense account, so it has no income tax treatment.`);
  const side = row.account_class === "revenue" ? "income" : "expense";
  const allowed = side === "income" ? INCOME_TREATMENTS : EXPENSE_TREATMENTS;
  if (!allowed.includes(treatment)) {
    throw new ValidationError(`${row.code} ${row.name} is an ${side} account: choose ${allowed.map((entry) => TREATMENT_LABELS[entry]).join(", ")}.`);
  }
  let percent: string | null = null;
  if (treatment === "business_use") {
    percent = parseDecimalInput(input.businessUsePercent, "businessUsePercent", { maxScale: 2, allowZero: true });
    if (cmp(dec(percent), dec("100")) >= 0) throw new ValidationError("businessUsePercent must be under 100 (100% business use counts in full).");
  }
  const before = toTreatment(row);
  await tx.query(
    `insert into account_tax_treatments (account_id, treatment, business_use_percent, updated_by_email) values ($1, $2, $3::numeric, $4)
     on conflict (account_id) do update set treatment = excluded.treatment, business_use_percent = excluded.business_use_percent,
       updated_by_email = excluded.updated_by_email, updated_at = now()`,
    [accountId, treatment, percent, tx.actor.email],
  );
  await writeAuditEvent(tx, {
    eventType: "income_tax.treatment_set",
    entityType: "account",
    entityId: accountId,
    details: { code: row.code, from: { treatment: before.treatment, businessUsePercent: before.businessUsePercent }, to: { treatment, businessUsePercent: percent } },
  });
  return { ...before, treatment, businessUsePercent: percent, isSet: true };
}
