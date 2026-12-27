import type { OrgTx } from "@/lib/db/org-transaction";
import { getOrganisationSettings } from "@/lib/organisations/settings";

/** How livestock shows in the books: its accounts, basis and current classes. The livestock module keeps it; the financial statements' notes read it. */

export type LivestockAccount = { code: string; name: string } | null;

export const REPORTING_BASES = ["special_purpose", "general_purpose"] as const;
export type ReportingBasis = (typeof REPORTING_BASES)[number];

export type LivestockSettings = {
  enabled: boolean;
  firstYearStart: string | null;
  financialYearEndMonth: number;
  /** Where the herd scheme revaluation goes (LV12): profit and loss, or an equity reserve (special purpose only, LV28). */
  revaluationTarget: "profit_and_loss" | "reserve";
  /**
   * The financial statements' basis (LV28): special purpose (tax basis, the
   * farm's own stated policy) or general purpose (NZ IFRS or PBE Standards: changes in
   * value through profit or loss only).
   */
  reportingBasis: ReportingBasis;
  /** Classes held for sale in the normal operating cycle: current assets (LV27), as "kind.class". */
  currentClasses: string[];
  accounts: {
    asset: LivestockAccount;
    /** Livestock on hand for the classes that are current (LV27). */
    currentAsset: LivestockAccount;
    valueChange: LivestockAccount;
    revaluation: LivestockAccount;
    reserve: LivestockAccount;
    /** The owner's rations (RAT1): Cr this income account, Dr the drawings account. */
    rationsIncome: LivestockAccount;
    drawings: LivestockAccount;
  };
};

export async function getLivestockSettings(tx: OrgTx): Promise<LivestockSettings> {
  const row = (
    await tx.query<{
      enabled: boolean;
      first_year_start: string | null;
      revaluation_target: "profit_and_loss" | "reserve";
      reporting_basis: ReportingBasis;
      asset_code: string | null;
      current_code: string | null;
      current_name: string | null;
      asset_name: string | null;
      value_change_code: string | null;
      value_change_name: string | null;
      revaluation_code: string | null;
      revaluation_name: string | null;
      reserve_code: string | null;
      reserve_name: string | null;
      rations_code: string | null;
      rations_name: string | null;
      drawings_code: string | null;
      drawings_name: string | null;
    }>(
      `select s.enabled, s.first_year_start::text, s.revaluation_target, s.reporting_basis,
              a.code as asset_code, a.name as asset_name, c.code as current_code, c.name as current_name, v.code as value_change_code, v.name as value_change_name,
              r.code as revaluation_code, r.name as revaluation_name, e.code as reserve_code, e.name as reserve_name,
              ra.code as rations_code, ra.name as rations_name, d.code as drawings_code, d.name as drawings_name
         from livestock_settings s
         left join accounts a on a.id = s.asset_account_id
         left join accounts c on c.id = s.current_asset_account_id
         left join accounts v on v.id = s.value_change_account_id
         left join accounts r on r.id = s.revaluation_account_id
         left join accounts e on e.id = s.reserve_account_id
         left join accounts ra on ra.id = s.rations_income_account_id
         left join accounts d on d.id = s.drawings_account_id
        where s.id = true`,
    )
  ).rows[0];
  const organisation = await getOrganisationSettings(tx);
  const account = (code: string | null | undefined, name: string | null | undefined) => (code && name ? { code, name } : null);
  const current = await tx.query<{ kind: string; class_code: string }>("select kind, class_code from livestock_class_reporting where is_current order by kind, class_code");
  return {
    enabled: row?.enabled ?? false,
    firstYearStart: row?.first_year_start ?? null,
    financialYearEndMonth: organisation.financialYearEndMonth,
    revaluationTarget: row?.revaluation_target ?? "profit_and_loss",
    reportingBasis: row?.reporting_basis ?? "special_purpose",
    currentClasses: current.rows.map((entry) => `${entry.kind}.${entry.class_code}`),
    accounts: {
      asset: account(row?.asset_code, row?.asset_name),
      currentAsset: account(row?.current_code, row?.current_name),
      valueChange: account(row?.value_change_code, row?.value_change_name),
      revaluation: account(row?.revaluation_code, row?.revaluation_name),
      reserve: account(row?.reserve_code, row?.reserve_name),
      rationsIncome: account(row?.rations_code, row?.rations_name),
      drawings: account(row?.drawings_code, row?.drawings_name),
    },
  };
}
