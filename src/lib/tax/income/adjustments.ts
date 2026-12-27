import { writeAuditEvent } from "@/lib/audit";
import type { OrgTx } from "@/lib/db/org-transaction";
import { NotFoundError } from "@/lib/errors";
import { assertSameRequest, requestHash } from "@/lib/idempotency";
import { parseDecimalInput } from "@/lib/money/decimal";
import { requireIncomeYear } from "@/lib/tax/income/years";
import { requireId, requireIdempotencyKey, requireString } from "@/lib/validation";

/* Typed adjustments to an income year's taxable income (ITX3). */

export type TaxAdjustment = { id: string; incomeYear: number; description: string; amount: string; createdByEmail: string | null; createdAt: string };
type AdjustmentRow = { id: string; request_hash: string; income_year: number; description: string; amount: string; created_by_email: string | null; created_at: string };

const toAdjustment = (row: AdjustmentRow): TaxAdjustment => ({ id: row.id, incomeYear: row.income_year, description: row.description, amount: row.amount, createdByEmail: row.created_by_email, createdAt: new Date(row.created_at).toISOString() });
const ADJUSTMENT_COLUMNS = "id::text, request_hash, income_year, description, amount::text, created_by_email, created_at";

export async function listAdjustments(tx: OrgTx, incomeYear: number): Promise<TaxAdjustment[]> {
  const result = await tx.query<AdjustmentRow>(`select ${ADJUSTMENT_COLUMNS} from income_tax_adjustments where income_year = $1 order by income_tax_adjustments.id`, [incomeYear]);
  return result.rows.map(toAdjustment);
}

/** A typed adjustment to taxable income: positive adds, negative takes off (ITX3). */
export async function addAdjustment(tx: OrgTx, input: { idempotencyKey: unknown; incomeYear: unknown; description: unknown; amount: unknown }): Promise<{ created: boolean; adjustment: TaxAdjustment }> {
  const idempotencyKey = requireIdempotencyKey(input.idempotencyKey);
  const incomeYear = requireIncomeYear(input.incomeYear);
  const description = requireString(input.description, "description", { maxLength: 200 });
  const amount = parseDecimalInput(input.amount, "amount", { maxScale: 2, allowNegative: true });
  const hash = requestHash("income_tax_adjustment", { incomeYear, description, amount });
  const existing = await tx.query<AdjustmentRow>(`select ${ADJUSTMENT_COLUMNS} from income_tax_adjustments where idempotency_key = $1`, [idempotencyKey]);
  if (existing.rows[0]) {
    assertSameRequest(existing.rows[0].request_hash, hash, "income tax adjustment");
    return { created: false, adjustment: toAdjustment(existing.rows[0]) };
  }
  const inserted = await tx.query<AdjustmentRow>(
    `insert into income_tax_adjustments (idempotency_key, request_hash, income_year, description, amount, created_by_email)
     values ($1, $2, $3, $4, $5::numeric, $6) returning ${ADJUSTMENT_COLUMNS}`,
    [idempotencyKey, hash, incomeYear, description, amount, tx.actor.email],
  );
  const adjustment = toAdjustment(inserted.rows[0]);
  await writeAuditEvent(tx, { eventType: "income_tax.adjustment_added", entityType: "income_tax_adjustment", entityId: adjustment.id, details: { incomeYear, description, amount } });
  return { created: true, adjustment };
}

export async function removeAdjustment(tx: OrgTx, idInput: unknown): Promise<void> {
  const id = requireId(idInput, "adjustmentId");
  const removed = await tx.query<AdjustmentRow>(`delete from income_tax_adjustments where id = $1 returning ${ADJUSTMENT_COLUMNS}`, [id]);
  const row = removed.rows[0];
  if (!row) throw new NotFoundError("Adjustment not found.");
  await writeAuditEvent(tx, { eventType: "income_tax.adjustment_removed", entityType: "income_tax_adjustment", entityId: id, details: { incomeYear: row.income_year, description: row.description, amount: row.amount } });
}
