import { writeAuditEvent } from "@/lib/audit";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, ValidationError } from "@/lib/errors";
import { BRAND_SECTIONS, type BrandSection } from "@/lib/marketing/brand-rules";
import { readBrand } from "@/lib/organisations/brand";
import { requireMarketing } from "@/lib/organisations/marketing-switch";
import { optionalString } from "@/lib/validation";

/** What posts and ads should look and sound like (MKT14, MKT22): the organisation's own colour, and sections an AI reads before it makes anything. */
export type MarketingBrand = { colour: string | null; noHyphens: boolean } & Record<BrandSection, string | null>;

const COLUMNS: Record<BrandSection, string> = {
  story: "brand_story",
  sound: "brand_sound",
  use: "brand_use",
  never: "brand_never",
  facts: "brand_facts",
  now: "brand_now",
  examples: "brand_examples",
  notes: "brand_notes",
};
type Saved = Omit<MarketingBrand, "colour">;

async function readSections(tx: OrgTx, lock = false): Promise<Saved> {
  const columns = BRAND_SECTIONS.map(({ key }) => `${COLUMNS[key]} as "${key}"`).join(", ");
  const row = (await tx.query<Saved>(`select ${columns}, brand_no_hyphens as "noHyphens" from marketing_settings where id = true${lock ? " for update" : ""}`)).rows[0];
  return row ?? { story: null, sound: null, use: null, never: null, facts: null, now: null, examples: null, notes: null, noHyphens: false };
}

export async function getMarketingBrand(tx: OrgTx): Promise<MarketingBrand> {
  await requireMarketing(tx);
  return { colour: (await readBrand(tx)).colour, ...(await readSections(tx)) };
}

/**
 * Saves only the sections sent, so two people changing different ones both
 * keep their words. `was` holds what a sent section said when it was opened:
 * if someone has changed that same one since, it's refused.
 */
export async function saveMarketingBrand(tx: OrgTx, input: Record<string, unknown>): Promise<MarketingBrand> {
  await requireMarketing(tx);
  const now = await readSections(tx, true);
  const was = (input.was && typeof input.was === "object" ? input.was : {}) as Record<string, unknown>;
  const changes: Partial<Record<BrandSection | "noHyphens", string | boolean | null>> = {};
  const sets: string[] = [];
  const values: unknown[] = [];
  const set = (key: BrandSection | "noHyphens", column: string, value: string | boolean | null) => {
    if (value === now[key]) return;
    changes[key] = value;
    values.push(value);
    sets.push(`${column} = $${values.length}`);
  };
  for (const { key, title, max } of BRAND_SECTIONS) {
    if (input[key] === undefined) continue;
    const value = optionalString(input[key], title, { maxLength: max }) || null;
    if (was[key] !== undefined && (was[key] || null) !== now[key] && value !== now[key]) throw new ConflictError(`Someone changed "${title}" since you opened it. Copy your words, then open the page again.`);
    set(key, COLUMNS[key], value);
  }
  if (input.noHyphens !== undefined) {
    if (typeof input.noHyphens !== "boolean") throw new ValidationError("No hyphenated words must be on or off.");
    set("noHyphens", "brand_no_hyphens", input.noHyphens);
  }
  if (sets.length) {
    values.push(tx.actor.email);
    await tx.query(`update marketing_settings set ${sets.join(", ")}, updated_by_email = $${values.length}, updated_at = now() where id = true`, values);
    await writeAuditEvent(tx, { eventType: "marketing.brand_changed", entityType: "organisation", entityId: tx.organisationId, details: changes });
  }
  return getMarketingBrand(tx);
}
