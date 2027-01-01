import { writeAuditEvent } from "@/lib/audit";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";
import { type Look, LOOK_PARTS, LOOK_WORDS } from "@/lib/marketing/look-rules";
import { brandHex } from "@/lib/organisations/brand-colour";
import { requireMarketing } from "@/lib/organisations/marketing-switch";

/** Marketing's own colours (MKT35); null is Tohyee's. */
export async function readLook(tx: OrgTx): Promise<Look> {
  await requireMarketing(tx);
  return (await tx.query<Look>("select look_main as main, look_accent as accent, look_paper as paper from marketing_settings where id = true")).rows[0];
}

/** Changes only the colours sent. */
export async function saveLook(tx: OrgTx, input: Record<string, unknown>): Promise<Look> {
  const look = await readLook(tx);
  for (const part of LOOK_PARTS) {
    if (input[part] === undefined) continue;
    look[part] = brandHex(input[part]);
    if (input[part] !== null && !look[part]) throw new ValidationError(`${LOOK_WORDS[part]} must be a colour like #35506b.`);
  }
  await tx.query("update marketing_settings set look_main = $1, look_accent = $2, look_paper = $3, updated_by_email = $4, updated_at = now() where id = true", [look.main, look.accent, look.paper, tx.actor.email]);
  await writeAuditEvent(tx, { eventType: "marketing.look_changed", entityType: "organisation", entityId: tx.organisationId, details: look });
  return look;
}
