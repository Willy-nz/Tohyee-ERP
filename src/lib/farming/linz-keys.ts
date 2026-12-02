import { writeAuditEvent } from "@/lib/audit";
import { businessTimeZone } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, ValidationError } from "@/lib/errors";
import { requireFarming } from "@/lib/farming/paddocks";

/*
 * The organisation's own LINZ Data Service key (LZ1): for looking up
 * addresses and land parcels from Tohyee's server. Each organisation brings
 * its own from data.linz.govt.nz and agrees to LINZ's terms; Tohyee doesn't
 * ship one. Unlike the Basemaps key for aerial photos, it never goes to a
 * browser: screens are told only whether one is saved.
 */

export type LinzDataKeyState = { saved: boolean; savedOn: string | null; endsWith: string | null };

export async function linzDataKeyState(tx: OrgTx): Promise<LinzDataKeyState> {
  const row = await tx.query<{ key: string | null; saved_on: string | null }>("select linz_data_key as key, (linz_data_key_saved_at at time zone $1)::date::text as saved_on from farming_settings where id = true", [businessTimeZone()]);
  const key = row.rows[0]?.key ?? null;
  return { saved: key !== null, savedOn: row.rows[0]?.saved_on ?? null, endsWith: key ? key.slice(-4) : null };
}

/** Sets or clears (null or "") the LINZ Data Service key. Admins. */
export async function setLinzDataKey(tx: OrgTx, input: { linzDataKey: unknown }): Promise<LinzDataKeyState> {
  await requireFarming(tx);
  let key: string | null = null;
  if (input.linzDataKey !== null && input.linzDataKey !== undefined && input.linzDataKey !== "") {
    if (typeof input.linzDataKey !== "string") throw new ValidationError("The LINZ Data Service key must be text.");
    key = input.linzDataKey.trim();
    if (!/^[A-Za-z0-9]{16,64}$/.test(key)) throw new ValidationError("That doesn't look like a LINZ Data Service API key: it should be letters and numbers only, as LINZ shows it under API Keys.");
  }
  await tx.query(
    `update farming_settings set linz_data_key = $1::text,
       linz_data_key_saved_at = case when $1::text is null then null when linz_data_key is not distinct from $1::text then linz_data_key_saved_at else now() end,
       updated_by_email = $2, updated_at = now() where id = true`,
    [key, tx.actor.email],
  );
  await writeAuditEvent(tx, { eventType: key ? "farming.linz_data_key_set" : "farming.linz_data_key_removed", entityType: "organisation", entityId: tx.organisationId, details: {} });
  return linzDataKeyState(tx);
}

/** The keys themselves, for Tohyee's server to ask LINZ with. Never sent to a screen or an AI. */
export async function linzKeysForServer(tx: OrgTx): Promise<{ dataKey: string | null; basemapsKey: string | null }> {
  await requireFarming(tx);
  const row = await tx.query<{ linz_data_key: string | null; linz_basemaps_key: string | null }>("select linz_data_key, linz_basemaps_key from farming_settings where id = true");
  return { dataKey: row.rows[0]?.linz_data_key ?? null, basemapsKey: row.rows[0]?.linz_basemaps_key ?? null };
}

export function requireDataKey(key: string | null): string {
  if (!key) throw new ConflictError("There's no LINZ Data Service key saved. An owner or admin adds one on the farm Map, under Aerial photos (free, from data.linz.govt.nz).");
  return key;
}

export function requireBasemapsKey(key: string | null): string {
  if (!key) throw new ConflictError("Aerial photos aren't set up. An owner or admin adds the LINZ key on the farm Map, under Aerial photos (free, 1 minute).");
  return key;
}
