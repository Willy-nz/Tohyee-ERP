import { writeAuditEvent } from "@/lib/audit";
import { parseIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, ValidationError } from "@/lib/errors";
import { ENTITY_TYPE_LABELS, type EntityType, incomeTaxTaxpayerFor } from "@/lib/organisations/entity";
import { TAXPAYER_TYPE_LABELS, TAXPAYER_TYPES, type TaxpayerType } from "@/lib/tax/income/rules";
import { TRUST_CLASSES, type TrustClass } from "@/lib/tax/income/trust-return";
import { TRUST_KINDS, type TrustKind } from "@/lib/tax/income/trusts";
import { requireVersion } from "@/lib/tax/income/years";
import { requireBoolean, requireOneOf } from "@/lib/validation";

/* Who the taxpayer is (ITX1, ITX10, ENT3, TRU1). */

export type IncomeTaxSettings = {
  taxpayerType: TaxpayerType | null;
  agentExtension: boolean;
  version: number;
  updatedByEmail: string | null;
  updatedAt: string;
  /** Settings › Business structure (ENT3): when set, the taxpayer follows it. */
  entityType: EntityType | null;
  /** Why Tohyee doesn't work out this entity's income tax, for a partnership, look-through company or society. */
  unsupported: string | null;
  /** A trust's kind and an estate's date of death (TRU1, TRU5). */
  trustKind: TrustKind;
  dateOfDeath: string | null;
  /** Complying, foreign or non-complying (TRU20). */
  trustClass: TrustClass;
};

type SettingsRow = {
  taxpayer_type: TaxpayerType | null;
  agent_extension: boolean;
  version: number;
  updated_by_email: string | null;
  updated_at: string;
  entity_type: EntityType | null;
  trust_kind: TrustKind;
  date_of_death: string | null;
  trust_class: TrustClass;
};

function toSettings(row: SettingsRow): IncomeTaxSettings {
  const follows = row.entity_type ? incomeTaxTaxpayerFor(row.entity_type) : null;
  return {
    taxpayerType: row.taxpayer_type,
    agentExtension: row.agent_extension,
    version: row.version,
    updatedByEmail: row.updated_by_email,
    updatedAt: new Date(row.updated_at).toISOString(),
    entityType: row.entity_type,
    unsupported: follows && "unsupported" in follows ? follows.unsupported : null,
    trustKind: row.trust_kind,
    dateOfDeath: row.date_of_death,
    trustClass: row.trust_class,
  };
}

const SETTINGS_COLUMNS =
  "taxpayer_type, agent_extension, version, updated_by_email, updated_at, (select entity_type from organisation_settings where id = true) as entity_type, trust_kind, to_char(date_of_death, 'YYYY-MM-DD') as date_of_death, trust_class";

export async function getIncomeTaxSettings(tx: OrgTx): Promise<IncomeTaxSettings> {
  const result = await tx.query<SettingsRow>(`select ${SETTINGS_COLUMNS} from income_tax_settings where id`);
  return toSettings(result.rows[0]);
}

/** Company or individual, and whether a tax agent's extension of time applies (ITX1, ITX10). */
export async function updateIncomeTaxSettings(
  tx: OrgTx,
  input: { taxpayerType: unknown; agentExtension: unknown; version: unknown; trustKind?: unknown; dateOfDeath?: unknown; trustClass?: unknown },
): Promise<IncomeTaxSettings> {
  const taxpayerType = requireOneOf(input.taxpayerType, "taxpayerType", TAXPAYER_TYPES);
  const agentExtension = requireBoolean(input.agentExtension, "agentExtension");
  const version = requireVersion(input.version);
  const before = await getIncomeTaxSettings(tx);
  // TRU1, TRU5: a trust's kind, and an estate's date of death.
  const trustKind = taxpayerType === "trust" && input.trustKind !== undefined ? requireOneOf(input.trustKind, "trustKind", TRUST_KINDS) : taxpayerType === "trust" ? before.trustKind : "family";
  const dateOfDeath =
    trustKind === "deceased_estate" ? (input.dateOfDeath === undefined ? before.dateOfDeath : input.dateOfDeath === null || input.dateOfDeath === "" ? null : parseIsoDate(input.dateOfDeath, "dateOfDeath")) : null;
  // TRU20: complying, foreign or non-complying.
  const trustClass = taxpayerType === "trust" && input.trustClass !== undefined ? requireOneOf(input.trustClass, "trustClass", TRUST_CLASSES) : taxpayerType === "trust" ? before.trustClass : "complying";
  // ENT3: with a business structure set, the taxpayer follows it.
  if (before.entityType) {
    const follows = incomeTaxTaxpayerFor(before.entityType);
    if ("unsupported" in follows) throw new ValidationError(follows.unsupported);
    if (follows.taxpayerType !== taxpayerType) {
      throw new ValidationError(`Settings › Business structure says this is a ${ENTITY_TYPE_LABELS[before.entityType].toLowerCase()}, so the taxpayer is ${TAXPAYER_TYPE_LABELS[follows.taxpayerType].toLowerCase()}. Change it there.`);
    }
  }
  const updated = await tx.query<SettingsRow>(
    `update income_tax_settings set taxpayer_type = $1, agent_extension = $2, trust_kind = $5, date_of_death = $6, trust_class = $7, version = version + 1, updated_by_email = $3, updated_at = now()
      where id and version = $4
      returning ${SETTINGS_COLUMNS}`,
    [taxpayerType, agentExtension, tx.actor.email, version, trustKind, dateOfDeath, trustClass],
  );
  if (!updated.rows[0]) throw new ConflictError("Someone else changed the income tax settings. Reload and try again.");
  await writeAuditEvent(tx, {
    eventType: "income_tax.settings_updated",
    entityType: "income_tax_settings",
    entityId: "settings",
    details: {
      from: { taxpayerType: before.taxpayerType, agentExtension: before.agentExtension, trustKind: before.trustKind, dateOfDeath: before.dateOfDeath, trustClass: before.trustClass },
      to: { taxpayerType, agentExtension, trustKind, dateOfDeath, trustClass },
    },
  });
  return toSettings(updated.rows[0]);
}
