import { writeAuditEvent } from "@/lib/audit";
import { parseIsoDate, todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, ValidationError } from "@/lib/errors";
import { cmp, dec, isZero, parseDecimalInput } from "@/lib/money/decimal";
import { financialYearEndMonth } from "@/lib/reports/financial";
import { IMPUTATION_BASES } from "@/lib/tax/income/dividend-credits";
import { keepFiledCopy, listFiledCopies } from "@/lib/tax/income/filed-copies";
import { incomeYearDates, shortDate } from "@/lib/tax/income/rules";
import { buildIncomeTax } from "@/lib/tax/income/service";
import { getIncomeTaxYear, type IncomeTaxYear, requireIncomeYear, requireVersion, toYear, YEAR_COLUMNS, type YearRow } from "@/lib/tax/income/years";
import { optionalBoolean, requireOneOf } from "@/lib/validation";

function amountOrZero(input: unknown, field: string, allowNegative = false): string {
  if (input == null || input === "") return "0";
  return parseDecimalInput(input, field, { maxScale: 2, allowZero: true, allowNegative });
}

/** Saves what IRD has for an income year, typed in (ITX3-ITX6). */
export async function saveIncomeTaxYear(
  tx: OrgTx,
  input: { incomeYear: unknown; assessedRit?: unknown; returnFiledOn?: unknown; lossesBroughtForward?: unknown; taxCredits?: unknown; imputationCredits?: unknown; imputationBasis?: unknown; rwtNotInIncome?: unknown; overseasTaxPaid?: unknown; imputationBroughtForward?: unknown; otherIncome?: unknown; multipleActivity?: unknown; version: unknown },
): Promise<IncomeTaxYear> {
  const incomeYear = requireIncomeYear(input.incomeYear);
  const version = typeof input.version === "number" && input.version === 0 ? 0 : requireVersion(input.version);
  const assessedRit = input.assessedRit == null || input.assessedRit === "" ? null : parseDecimalInput(input.assessedRit, "assessedRit", { maxScale: 2, allowZero: true });
  const returnFiledOn = input.returnFiledOn == null || input.returnFiledOn === "" ? null : parseIsoDate(input.returnFiledOn, "returnFiledOn");
  if ((assessedRit === null) !== (returnFiledOn === null)) {
    throw new ValidationError("Type both IRD's assessed RIT and the date the return was filed, or neither.");
  }
  const yearEnd = incomeYearDates(incomeYear, await financialYearEndMonth(tx)).end;
  if (returnFiledOn !== null && returnFiledOn <= yearEnd) throw new ValidationError(`The ${incomeYear} return can't be filed before the income year ends on ${shortDate(yearEnd)}.`);
  const losses = amountOrZero(input.lossesBroughtForward, "lossesBroughtForward");
  const credits = amountOrZero(input.taxCredits, "taxCredits");
  const otherIncome = amountOrZero(input.otherIncome, "otherIncome", true);
  const multipleActivity = optionalBoolean(input.multipleActivity, "multipleActivity") ?? false;
  const before = await getIncomeTaxYear(tx, incomeYear);
  // Left out (undefined), these two keep what's saved, so callers from before they existed don't wipe them.
  const imputation = input.imputationCredits === undefined ? before.imputationCredits : amountOrZero(input.imputationCredits, "imputationCredits");
  // ITX73: an answer is about the credits it was given for, so new credits without one start as not answered.
  const imputationBasis = isZero(dec(imputation))
    ? null
    : input.imputationBasis === undefined
      ? cmp(dec(imputation), dec(before.imputationCredits)) === 0 ? before.imputationBasis : null
      : input.imputationBasis === null || input.imputationBasis === "" ? null : requireOneOf(input.imputationBasis, "imputationBasis", IMPUTATION_BASES);
  const rwt = isZero(dec(credits))
    ? null
    : input.rwtNotInIncome === undefined
      ? cmp(dec(credits), dec(before.taxCredits)) === 0 ? before.rwtNotInIncome : null
      : input.rwtNotInIncome === null || input.rwtNotInIncome === "" ? null : amountOrZero(input.rwtNotInIncome, "rwtNotInIncome");
  if (rwt !== null && cmp(dec(rwt), dec(credits)) > 0) throw new ValidationError("RWT not yet in income can't be more than the tax credits it's part of.");
  const overseas = input.overseasTaxPaid === undefined ? before.overseasTaxPaid : amountOrZero(input.overseasTaxPaid, "overseasTaxPaid");
  const broughtForward = input.imputationBroughtForward === undefined ? before.imputationBroughtForward : amountOrZero(input.imputationBroughtForward, "imputationBroughtForward");
  if (!isZero(dec(broughtForward))) {
    const type = await tx.query<{ taxpayer_type: string | null }>("select taxpayer_type from income_tax_settings where id");
    if (type.rows[0]?.taxpayer_type === "company") throw new ValidationError("A company doesn't bring excess imputation credits forward: they become a loss to carry forward instead.");
  }
  if (before.version !== version) throw new ConflictError(`Someone else changed the ${incomeYear} figures. Reload and try again.`);
  const saved = await tx.query<YearRow>(
    `insert into income_tax_years (income_year, assessed_rit, return_filed_on, losses_brought_forward, tax_credits, other_income, multiple_activity, updated_by_email, imputation_credits, overseas_tax_paid, imputation_brought_forward, imputation_basis, rwt_not_in_income)
     values ($1, $2::numeric, $3::date, $4::numeric, $5::numeric, $6::numeric, $8, $7, $9::numeric, $10::numeric, $11::numeric, $12, $13::numeric)
     on conflict (income_year) do update set assessed_rit = excluded.assessed_rit, return_filed_on = excluded.return_filed_on,
       losses_brought_forward = excluded.losses_brought_forward, tax_credits = excluded.tax_credits, other_income = excluded.other_income,
       imputation_credits = excluded.imputation_credits, overseas_tax_paid = excluded.overseas_tax_paid, imputation_brought_forward = excluded.imputation_brought_forward,
       imputation_basis = excluded.imputation_basis, rwt_not_in_income = excluded.rwt_not_in_income,
       multiple_activity = excluded.multiple_activity, version = income_tax_years.version + 1, updated_by_email = excluded.updated_by_email, updated_at = now()
     returning ${YEAR_COLUMNS}`,
    [incomeYear, assessedRit, returnFiledOn, losses, credits, otherIncome, tx.actor.email, multipleActivity, imputation, overseas, broughtForward, imputationBasis, rwt],
  );
  const after = toYear(saved.rows[0]);
  await writeAuditEvent(tx, {
    eventType: "income_tax.year_saved",
    entityType: "income_tax_year",
    entityId: String(incomeYear),
    details: {
      from: { assessedRit: before.assessedRit, returnFiledOn: before.returnFiledOn, lossesBroughtForward: before.lossesBroughtForward, taxCredits: before.taxCredits, imputationCredits: before.imputationCredits, imputationBasis: before.imputationBasis, rwtNotInIncome: before.rwtNotInIncome, overseasTaxPaid: before.overseasTaxPaid, imputationBroughtForward: before.imputationBroughtForward, otherIncome: before.otherIncome, multipleActivity: before.multipleActivity },
      to: { assessedRit: after.assessedRit, returnFiledOn: after.returnFiledOn, lossesBroughtForward: after.lossesBroughtForward, taxCredits: after.taxCredits, imputationCredits: after.imputationCredits, imputationBasis: after.imputationBasis, rwtNotInIncome: after.rwtNotInIncome, overseasTaxPaid: after.overseasTaxPaid, imputationBroughtForward: after.imputationBroughtForward, otherIncome: after.otherIncome, multipleActivity: after.multipleActivity },
    },
  });
  // ITX76: marking the return filed (or a new assessment) keeps a copy of the year's figures as they are now.
  if (after.returnFiledOn !== null && after.assessedRit !== null) {
    const latest = (await listFiledCopies(tx, incomeYear))[0];
    if (!latest || latest.returnFiledOn !== after.returnFiledOn || cmp(dec(latest.assessedRit), dec(after.assessedRit)) !== 0) {
      const today = todayIsoDate();
      const report = await buildIncomeTax(tx, { incomeYear, today: today > after.returnFiledOn ? today : after.returnFiledOn });
      if (report.supported) await keepFiledCopy(tx, { returnFiledOn: after.returnFiledOn, assessedRit: after.assessedRit, report });
    }
  }
  return after;
}
