import { writeAuditEvent } from "@/lib/audit";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";
import { brandHex } from "./brand-colour";

export async function readBrand(tx: OrgTx) {
  const result = await tx.query<{ brand_colour: string | null }>("select brand_colour from organisation_settings where id = true");
  return { colour: brandHex(result.rows[0]?.brand_colour) };
}

export async function saveBrand(tx: OrgTx, input: unknown) {
  const colour = brandHex(input);
  if (input !== null && !colour) throw new ValidationError("Use a six-digit hex colour such as #2455ce.");
  const result = await tx.query(
    "update organisation_settings set brand_colour = $1, updated_at = now() where id = true and brand_colour is distinct from $1",
    [colour],
  );
  if (result.rowCount) {
    await writeAuditEvent(tx, { eventType: "organisation.brand_changed", entityType: "organisation_settings", entityId: "brand", details: { colour } });
  }
  return readBrand(tx);
}
