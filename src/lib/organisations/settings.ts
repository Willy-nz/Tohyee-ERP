import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { type GstPeriodSetting, gstPeriodSetting } from "@/lib/gst-period";
import type { GstBasis } from "@/lib/tax/categories";
import type { EntityType } from "@/lib/organisations/entity";

export type OrganisationSettings = {
  organisationId: string;
  displayName: string;
  baseCurrency: string;
  /** The financial year ends on the last day of this month (1-12). */
  financialYearEndMonth: number;
  /** For the GST return; nothing else uses it. */
  gstBasis: GstBasis;
  /**
   * How often GST is filed and which months periods end in (GP1-GP6), or
   * null when not set. Used by the GST return, Home and the period close.
   */
  gstPeriod: GstPeriodSetting | null;
  /** The Advanced reporting module: tracking categories, custom fields and salespeople (TC1-TC10, CF1-CF10, SR1-SR8). */
  advancedFeatures: boolean;
  /** The Accounting module (MOD2-MOD7); on unless the organisation only uses the CRM or Analytics. */
  accountingEnabled: boolean;
  /** The CRM module (MOD1, CRM1-CRM9). */
  crmEnabled: boolean;
  /** Payroll (PAO1): on its own, or with Accounting, where it posts to the books. */
  payrollEnabled: boolean;
  /** The Analytics module. */
  analyticsEnabled: boolean;
  /** The Not-for-profit module (NFP1). */
  notForProfitEnabled: boolean;
  /** Livestock, part of Accounting; turned on in Modules or Livestock settings. */
  livestockEnabled: boolean;
  /** Farming: farms, paddocks and maps; turned on in Modules. */
  farmingEnabled: boolean;
  /** Workshop: made-to-order jobs from kit to casting to sending; turned on in Modules. */
  workshopEnabled: boolean;
  /** Marketing (MKT1). */
  marketingEnabled: boolean;
  /** Chat (TCH1): one chat for the whole organisation, its own app; turned on in Modules. */
  chatEnabled: boolean;
  /** Whether stock may go below zero (ST9-ST12); off by default. */
  allowNegativeStock: boolean;
  /** Foreign trade (EX3, EX4): overseas customers' new sales lines start with the tax code for exports. Off by default. */
  foreignTrade: boolean;
  /** The tax code for exports (EX4, EX13): a zero-rated sales tax code, ZERO to start with. */
  exportTaxCode: string | null;
  /** Shown on printed invoices, credit notes and quotes (PD1). */
  postalAddress: string | null;
  /** The organisation's GST number, as digits (PD1); shown on tax invoices. */
  gstNumber: string | null;
  /** Settings › Business structure (ENT1, ENT2); saved there, not with the rest of the settings. */
  entityType: EntityType | null;
  irdNumber: string | null;
  /** Registered for GST (NR1-NR8); new organisations start registered, as a guess until confirmed. */
  gstRegistered: boolean;
  /** Registered from this date (NR5); null = from the start. */
  gstRegisteredFrom: string | null;
  /** Registration ended on this date (NR6), or null while still registered. */
  gstRegisteredUntil: string | null;
  /**
   * When a person confirmed the registration setting (GSR1-GSR10), and
   * who (their email, or what it came from). Null: still Tohyee's guess, so
   * automatic posting doesn't charge or claim GST on its own.
   */
  gstRegistrationConfirmedAt: string | null;
  gstRegistrationConfirmedBy: string | null;
  /** How customers pay, e.g. the bank account number (PD1); shown on printed invoices. */
  paymentDetails: string | null;
  hasPostings: boolean;
};

export async function getOrganisationSettings(tx: OrgTx): Promise<OrganisationSettings> {
  const result = await tx.query<{
    organisation_id: string;
    display_name: string;
    base_currency: string;
    financial_year_end_month: number;
    gst_basis: GstBasis;
    gst_period_months: number | null;
    gst_period_end_month: number | null;
    advanced_features: boolean;
    accounting_enabled: boolean;
    payroll_enabled: boolean;
    crm_enabled: boolean;
    analytics_enabled: boolean;
    not_for_profit_enabled: boolean;
    livestock_enabled: boolean;
    farming_enabled: boolean;
    workshop_enabled: boolean;
    marketing_enabled: boolean;
    chat_enabled: boolean;
    allow_negative_stock: boolean;
    foreign_trade: boolean;
    export_tax_code: string | null;
    postal_address: string | null;
    gst_number: string | null;
    entity_type: EntityType | null;
    ird_number: string | null;
    gst_registered: boolean;
    gst_registered_from: string | null;
    gst_registered_until: string | null;
    gst_registration_confirmed_at: string | null;
    gst_registration_confirmed_by: string | null;
    payment_details: string | null;
    has_postings: boolean;
  }>(
    `select organisation_id, display_name, base_currency, financial_year_end_month, gst_basis, gst_period_months, gst_period_end_month, advanced_features, accounting_enabled, payroll_enabled, crm_enabled, analytics_enabled, not_for_profit_enabled, allow_negative_stock,
            foreign_trade, (select t.code from tax_codes t where t.id = export_tax_code_id) as export_tax_code,
            postal_address, gst_number, entity_type, ird_number, gst_registered, gst_registered_from::text, gst_registered_until::text, payment_details,
            to_char(gst_registration_confirmed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as gst_registration_confirmed_at, gst_registration_confirmed_by,
            coalesce((select enabled from livestock_settings where id = true), false) as livestock_enabled,
            coalesce((select enabled from farming_settings where id = true), false) as farming_enabled,
            coalesce((select enabled from workshop_settings where id = true), false) as workshop_enabled,
            coalesce((select enabled from marketing_settings where id = true), false) as marketing_enabled,
            coalesce((select enabled from team_chat_settings where id = true), false) as chat_enabled,
            exists (select 1 from ledger_journals) as has_postings
       from organisation_settings where id = true`,
  );
  const row = result.rows[0];
  return {
    organisationId: row.organisation_id,
    displayName: row.display_name,
    baseCurrency: row.base_currency,
    financialYearEndMonth: row.financial_year_end_month,
    gstBasis: row.gst_basis,
    gstPeriod:
      row.gst_period_months === null || row.gst_period_end_month === null
        ? null
        : gstPeriodSetting(row.gst_period_months, row.gst_period_end_month),
    advancedFeatures: row.advanced_features,
    accountingEnabled: row.accounting_enabled,
    payrollEnabled: row.payroll_enabled,
    crmEnabled: row.crm_enabled,
    analyticsEnabled: row.analytics_enabled,
    notForProfitEnabled: row.not_for_profit_enabled,
    livestockEnabled: row.livestock_enabled,
    farmingEnabled: row.farming_enabled,
    workshopEnabled: row.workshop_enabled,
    marketingEnabled: row.marketing_enabled,
    chatEnabled: row.chat_enabled,
    allowNegativeStock: row.allow_negative_stock,
    foreignTrade: row.foreign_trade,
    exportTaxCode: row.export_tax_code,
    postalAddress: row.postal_address,
    gstNumber: row.gst_number,
    entityType: row.entity_type ?? null,
    irdNumber: row.ird_number ?? null,
    gstRegistered: row.gst_registered,
    gstRegisteredFrom: row.gst_registered_from,
    gstRegisteredUntil: row.gst_registered_until,
    gstRegistrationConfirmedAt: row.gst_registration_confirmed_at,
    gstRegistrationConfirmedBy: row.gst_registration_confirmed_by,
    paymentDetails: row.payment_details,
    hasPostings: row.has_postings,
  };
}


/**
 * Copies the name and base currency into the core registry (used for listings).
 * Called after the organisation transaction has committed.
 */
export async function syncOrganisationRegistry(settings: OrganisationSettings): Promise<void> {
  await coreQuery(
    `update organisations set display_name = $2, base_currency = $3, updated_at = now() where id = $1`,
    [settings.organisationId, settings.displayName, settings.baseCurrency],
  );
}
