import { writeAuditEvent } from "@/lib/audit";
import type { OrgTx } from "@/lib/db/org-transaction";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { BATCH_FINISHES, type BatchFinish, RATE_BASES, type Rate } from "@/lib/workshop/cost-rules";
import { requireJobRole, requireJobs } from "@/lib/workshop/jobs";
import { BATCH_KINDS } from "@/lib/workshop/rules";
import { optionalString, requireId, requireOneOf, requireString } from "@/lib/validation";

/*
 * What a caster or plater usually charges (WKE1), for an estimate of a batch
 * before its bill arrives. Never posted: the cost in the books is the bill's.
 */

type RateRow = { id: string; label: string; batch_kind: "casting" | "plating"; finish: BatchFinish | null; metal: string | null; basis: Rate["basis"]; amount: string };
const toRate = (row: RateRow): Rate => ({ id: row.id, label: row.label, batchKind: row.batch_kind, finish: row.finish, metal: row.metal, basis: row.basis, amount: row.amount });

export async function listRates(tx: OrgTx): Promise<Rate[]> {
  await requireJobs(tx);
  const rows = await tx.query<RateRow>("select id::text, label, batch_kind, finish, metal, basis, amount::text from workshop_rates where active order by batch_kind, basis, label, workshop_rates.id");
  return rows.rows.map(toRate);
}

/** Adds a usual rate, or changes one (rateId). Admins. */
export async function setRate(tx: OrgTx, input: { rateId?: unknown; label: unknown; batchKind: unknown; finish?: unknown; metal?: unknown; basis: unknown; amount: unknown }): Promise<Rate> {
  await requireJobs(tx);
  requireJobRole(tx, "Changing the usual rates", "admin");
  const label = requireString(input.label, "What it's for", { maxLength: 100 }).trim();
  const batchKind = requireOneOf(input.batchKind, "Kind", BATCH_KINDS);
  const finish = input.finish === undefined || input.finish === null || input.finish === "" ? null : requireOneOf(input.finish, "Finish", BATCH_FINISHES);
  if (finish && batchKind !== "casting") throw new ValidationError("Only a casting batch is hand finish or cast only.");
  const metal = optionalString(input.metal, "Metal", { maxLength: 60 });
  const basis = requireOneOf(input.basis, "Charged by", RATE_BASES);
  const amount = typeof input.amount === "number" ? String(input.amount) : requireString(input.amount, "Amount", { maxLength: 20 }).trim();
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) throw new ValidationError("The amount is in dollars, above zero, before GST.");
  let id: string;
  if (input.rateId === undefined || input.rateId === null || input.rateId === "") {
    id = (await tx.query<{ id: string }>("insert into workshop_rates (label, batch_kind, finish, metal, basis, amount, set_by_email) values ($1, $2, $3, $4, $5, $6, $7) returning id::text", [label, batchKind, finish, metal, basis, amount, tx.actor.email])).rows[0].id;
  } else {
    id = requireId(input.rateId, "rateId");
    const changed = await tx.query("update workshop_rates set label = $2, batch_kind = $3, finish = $4, metal = $5, basis = $6, amount = $7, set_by_email = $8, set_at = now() where id = $1 and active", [id, label, batchKind, finish, metal, basis, amount, tx.actor.email]);
    if (!changed.rowCount) throw new NotFoundError("That rate isn't there.");
  }
  await writeAuditEvent(tx, { eventType: "workshop.rate_set", entityType: "workshop_rate", entityId: id, details: { label, batchKind, finish, metal, basis, amount } });
  return (await listRates(tx)).find((rate) => rate.id === id)!;
}

/** Takes a usual rate off. Admins. */
export async function removeRate(tx: OrgTx, idInput: unknown): Promise<{ removed: true }> {
  await requireJobs(tx);
  requireJobRole(tx, "Changing the usual rates", "admin");
  const id = requireId(idInput, "rateId");
  const changed = await tx.query("update workshop_rates set active = false, set_by_email = $2, set_at = now() where id = $1 and active", [id, tx.actor.email]);
  if (!changed.rowCount) throw new NotFoundError("That rate isn't there.");
  await writeAuditEvent(tx, { eventType: "workshop.rate_removed", entityType: "workshop_rate", entityId: id, details: {} });
  return { removed: true };
}
