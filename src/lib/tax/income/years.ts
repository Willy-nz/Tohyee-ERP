import type { OrgTx } from "@/lib/db/org-transaction";
import { ValidationError } from "@/lib/errors";
import type { ImputationBasis } from "@/lib/tax/income/dividend-credits";
import { FIRST_SUPPORTED_INCOME_YEAR, isSupportedIncomeYear } from "@/lib/tax/income/rules";

/* What IRD has for an income year, as typed (ITX3-ITX6). Saving it is in year-save.ts. */

export type IncomeTaxYear = {
  incomeYear: number;
  assessedRit: string | null;
  returnFiledOn: string | null;
  lossesBroughtForward: string;
  /** RWT, PAYE and other refundable credits (IR4 box 17A, IR3 box 21A). */
  taxCredits: string;
  /** Imputation credits on dividends received (IR4 and IR3 box 14). */
  imputationCredits: string;
  /** Whether income already includes those credits (ITX72); null until someone says. */
  imputationBasis: ImputationBasis | null;
  /** RWT in the tax credits that isn't in income yet (ITX74); null until someone says. */
  rwtNotInIncome: string | null;
  /** Overseas tax paid (IR4 box 18A, IR3 box 17A). */
  overseasTaxPaid: string;
  /** An individual's excess imputation credits brought forward, from IRD's letter (IR3 box 34). */
  imputationBroughtForward: string;
  otherIncome: string;
  /** IR10 box 1: more than one line of business. */
  multipleActivity: boolean;
  /** 0 until something's typed for the year. */
  version: number;
  updatedByEmail: string | null;
  updatedAt: string | null;
};

export type YearRow = {
  income_year: number;
  assessed_rit: string | null;
  return_filed_on: string | null;
  losses_brought_forward: string;
  tax_credits: string;
  imputation_credits: string;
  imputation_basis: ImputationBasis | null;
  rwt_not_in_income: string | null;
  overseas_tax_paid: string;
  imputation_brought_forward: string;
  other_income: string;
  multiple_activity: boolean;
  version: number;
  updated_by_email: string | null;
  updated_at: string;
};

export const YEAR_COLUMNS = "income_year, assessed_rit::text, return_filed_on::text, losses_brought_forward::text, tax_credits::text, imputation_credits::text, imputation_basis, rwt_not_in_income::text, overseas_tax_paid::text, imputation_brought_forward::text, other_income::text, multiple_activity, version, updated_by_email, updated_at";

export function toYear(row: YearRow): IncomeTaxYear {
  return {
    incomeYear: row.income_year,
    assessedRit: row.assessed_rit,
    returnFiledOn: row.return_filed_on,
    lossesBroughtForward: row.losses_brought_forward,
    taxCredits: row.tax_credits,
    imputationCredits: row.imputation_credits,
    imputationBasis: row.imputation_basis,
    rwtNotInIncome: row.rwt_not_in_income,
    overseasTaxPaid: row.overseas_tax_paid,
    imputationBroughtForward: row.imputation_brought_forward,
    otherIncome: row.other_income,
    multipleActivity: row.multiple_activity,
    version: row.version,
    updatedByEmail: row.updated_by_email,
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export function emptyYear(incomeYear: number): IncomeTaxYear {
  return { incomeYear, assessedRit: null, returnFiledOn: null, lossesBroughtForward: "0.00", taxCredits: "0.00", imputationCredits: "0.00", imputationBasis: null, rwtNotInIncome: null, overseasTaxPaid: "0.00", imputationBroughtForward: "0.00", otherIncome: "0.00", multipleActivity: false, version: 0, updatedByEmail: null, updatedAt: null };
}

export function requireIncomeYear(input: unknown): number {
  const value = typeof input === "string" && /^\d{4}$/.test(input.trim()) ? Number(input) : input;
  if (typeof value !== "number" || !Number.isInteger(value) || !isSupportedIncomeYear(value)) {
    throw new ValidationError(`incomeYear must be a year from ${FIRST_SUPPORTED_INCOME_YEAR} (the 2026 income year is 1 April 2025 to 31 March 2026).`);
  }
  return value;
}

export async function getIncomeTaxYear(tx: OrgTx, incomeYear: number): Promise<IncomeTaxYear> {
  const result = await tx.query<YearRow>(`select ${YEAR_COLUMNS} from income_tax_years where income_year = $1`, [incomeYear]);
  return result.rows[0] ? toYear(result.rows[0]) : emptyYear(incomeYear);
}

export function requireVersion(input: unknown): number {
  const value = typeof input === "string" ? Number(input) : input;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) throw new ValidationError("version must be the version you loaded.");
  return value;
}
