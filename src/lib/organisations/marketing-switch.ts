import { writeAuditEvent } from "@/lib/audit";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, ValidationError } from "@/lib/errors";
import { crmEnabled } from "@/lib/organisations/crm-switch";

/** Whether Marketing is on for this organisation (MKT1). */
export async function marketingEnabled(tx: OrgTx): Promise<boolean> {
  return (await tx.query<{ enabled: boolean }>("select enabled from marketing_settings where id = true")).rows[0]?.enabled === true;
}

export async function requireMarketing(tx: OrgTx): Promise<void> {
  if (!(await marketingEnabled(tx))) throw new ConflictError("Marketing is off. An admin can turn it on in Settings › Modules.");
}

/** Campaigns belong to both the CRM and Marketing, so they can be changed while either is on (MKT2). */
export async function requireCampaigns(tx: OrgTx): Promise<void> {
  if (!(await crmEnabled(tx)) && !(await marketingEnabled(tx))) throw new ConflictError("The CRM is off (and so is Marketing). An admin can turn either on in Settings › Modules.");
}

/** Turns Marketing on or off. Off hides it; what's in it is kept. */
export async function setMarketingEnabled(tx: OrgTx, enabled: unknown): Promise<{ enabled: boolean }> {
  if (typeof enabled !== "boolean") throw new ValidationError("enabled must be true or false.");
  const changed = await tx.query("update marketing_settings set enabled = $1, updated_by_email = $2, updated_at = now() where id = true and enabled <> $1", [enabled, tx.actor.email]);
  if (changed.rowCount) await writeAuditEvent(tx, { eventType: enabled ? "marketing.turned_on" : "marketing.turned_off", entityType: "organisation", entityId: tx.organisationId, details: {} });
  return { enabled };
}
