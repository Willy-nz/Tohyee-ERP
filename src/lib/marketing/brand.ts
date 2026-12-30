import { writeAuditEvent } from "@/lib/audit";
import type { OrgTx } from "@/lib/db/org-transaction";
import { readBrand } from "@/lib/organisations/brand";
import { requireMarketing } from "@/lib/organisations/marketing-switch";
import { optionalString } from "@/lib/validation";

/** What the ads should look and sound like (MKT14): the organisation's own colour, and notes an AI reads before it makes anything. */
export type MarketingBrand = { colour: string | null; notes: string | null };

export async function getMarketingBrand(tx: OrgTx): Promise<MarketingBrand> {
  await requireMarketing(tx);
  const notes = (await tx.query<{ notes: string | null }>("select brand_notes as notes from marketing_settings where id = true")).rows[0]?.notes ?? null;
  return { colour: (await readBrand(tx)).colour, notes };
}

export async function saveMarketingBrand(tx: OrgTx, input: Record<string, unknown>): Promise<MarketingBrand> {
  await requireMarketing(tx);
  const notes = optionalString(input.notes, "The notes", { maxLength: 4000 }) || null;
  const saved = await tx.query("update marketing_settings set brand_notes = $1, updated_by_email = $2, updated_at = now() where id = true and brand_notes is distinct from $1", [notes, tx.actor.email]);
  if (saved.rowCount) await writeAuditEvent(tx, { eventType: "marketing.brand_changed", entityType: "organisation", entityId: tx.organisationId, details: { notes } });
  return getMarketingBrand(tx);
}
