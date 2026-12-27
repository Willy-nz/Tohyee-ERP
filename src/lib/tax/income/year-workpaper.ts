import type { OrgTx } from "@/lib/db/org-transaction";
import { add, type Decimal, dec, isPositive, isZero } from "@/lib/money/decimal";
import { financialYearEndMonth } from "@/lib/reports/financial";
import { listAdjustments, type TaxAdjustment } from "@/lib/tax/income/adjustments";
import { type AssetAdjustments, assetAdjustments, listTaxAssets, type TaxAsset } from "@/lib/tax/income/assets";
import { beneficiaryYears } from "@/lib/tax/income/beneficiaries";
import { type Dividend, listDividends } from "@/lib/tax/income/dividends";
import { dividendTotals, type ProvenBasis, provenBasis } from "@/lib/tax/income/dividend-list";
import { type RentalYear, rentalYear, type YearBooks } from "@/lib/tax/income/rental-year";
import { listRentalProperties, type RentalProperty } from "@/lib/tax/income/rentals";
import { incomeYearDates, isSupportedIncomeYear, type TaxpayerType } from "@/lib/tax/income/rules";
import { getIncomeTaxSettings } from "@/lib/tax/income/settings";
import type { AccountTreatment } from "@/lib/tax/income/treatments";
import { workpaper, type Workpaper, type WorkpaperAccount } from "@/lib/tax/income/workpaper";
import { toWorkpaperAccounts, treatmentsById, yearAmounts } from "@/lib/tax/income/year-amounts";
import { emptyYear, getIncomeTaxYear, type IncomeTaxYear } from "@/lib/tax/income/years";

/* Everything that goes into an income year's workpaper, loaded the same way for the year shown and for last year. */

export type YearWorkpaper = {
  amounts: Awaited<ReturnType<typeof yearAmounts>>;
  treatments: Map<string, AccountTreatment>;
  accounts: WorkpaperAccount[];
  typed: IncomeTaxYear;
  adjustments: TaxAdjustment[];
  fromAssets: AssetAdjustments;
  taxAssets: TaxAsset[];
  dividends: Dividend[];
  /** Set when the books prove how a typed total of credits was entered, and nobody has said (ITX85). */
  proven: ProvenBasis | null;
  rentalProperties: RentalProperty[];
  rental: RentalYear | null;
  paper: Workpaper;
};

/** A trust's kind and beneficiary income for the workpaper (TRU1-TRU11). */
async function trustInput(tx: OrgTx, year: number, endMonth: number) {
  const settings = await getIncomeTaxSettings(tx);
  const years = await beneficiaryYears(tx, year);
  return {
    kind: settings.trustKind,
    dateOfDeath: settings.dateOfDeath,
    endMonth,
    yearEnd: incomeYearDates(year, endMonth).end,
    allocations: years.filter((entry) => isPositive(entry.amount)).map((entry) => ({ beneficiary: entry.beneficiary, amount: entry.amount, fromMaoriAuthority: entry.fromMaoriAuthority })),
    trustClass: settings.trustClass,
    years,
  };
}

async function loadBooks(tx: OrgTx, year: number, today: string) {
  const amounts = await yearAmounts(tx, year, today);
  const treatments = await treatmentsById(tx, year);
  const fromAssets = await assetAdjustments(tx, year, treatments, amounts.budgetFrom);
  return { amounts, treatments, fromAssets, accounts: toWorkpaperAccounts(amounts.lines.values(), treatments), taxAssets: await listTaxAssets(tx, year) };
}

/** The credits a year claims and adds to income: from its dividends list, or its typed total (ITX72-ITX74, ITX83-ITX85). */
function creditsFor(type: TaxpayerType, typed: IncomeTaxYear, dividends: Dividend[], accounts: WorkpaperAccount[], adjustments: Array<{ description: string; amount: Decimal }>) {
  const rwtNotInIncome = typed.rwtNotInIncome === null ? null : dec(typed.rwtNotInIncome);
  if (dividends.length > 0) {
    const totals = dividendTotals(dividends, type);
    return {
      proven: null,
      input: {
        imputationCredits: totals.imputationCredits,
        imputationToAdd: totals.imputationToAdd,
        dividendsNotBooked: totals.notBooked,
        taxCredits: add(dec(typed.taxCredits), totals.rwt),
        rwtNotInIncome: isZero(totals.rwtToAdd) ? rwtNotInIncome : add(rwtNotInIncome ?? dec("0"), totals.rwtToAdd),
      },
    };
  }
  const credits = dec(typed.imputationCredits);
  const proven = typed.imputationBasis === null && isPositive(credits) ? provenBasis({ credits, accounts, adjustments, otherIncome: dec(typed.otherIncome) }) : null;
  return { proven, input: { imputationCredits: credits, imputationBasis: typed.imputationBasis ?? proven?.basis ?? null, taxCredits: dec(typed.taxCredits), rwtNotInIncome } };
}

export async function yearWorkpaper(tx: OrgTx, type: TaxpayerType, year: number, today: string): Promise<YearWorkpaper> {
  const endMonth = await financialYearEndMonth(tx);
  const books = await loadBooks(tx, year, today);
  const { amounts, treatments, fromAssets, accounts, taxAssets } = books;
  const typed = isSupportedIncomeYear(year) ? await getIncomeTaxYear(tx, year) : emptyYear(year);
  const adjustments = await listAdjustments(tx, year);
  const dividends = await listDividends(tx, year);
  const rentalProperties = await listRentalProperties(tx);
  const toBooks = (entry: typeof books): YearBooks => ({ accounts: entry.accounts, bookEffects: entry.fromAssets.bookEffects, assets: entry.taxAssets });
  const rental = await rentalYear(tx, year, endMonth, async (wanted) => toBooks(wanted === year ? books : await loadBooks(tx, wanted, today)), rentalProperties);
  const typedAdjustments = adjustments.map((entry) => ({ description: entry.description, amount: dec(entry.amount) }));
  const credits = creditsFor(type, typed, dividends, accounts, typedAdjustments);
  const paper = workpaper({
    type,
    year,
    accounts,
    typedAdjustments: [...fromAssets.adjustments, ...typedAdjustments],
    otherIncome: dec(typed.otherIncome),
    lossesBroughtForward: dec(typed.lossesBroughtForward),
    overseasTaxPaid: dec(typed.overseasTaxPaid),
    imputationBroughtForward: dec(typed.imputationBroughtForward),
    ...credits.input,
    rental,
    trust: type === "trust" ? await trustInput(tx, year, endMonth) : undefined,
  });
  return { amounts, treatments, accounts, typed, adjustments, fromAssets, taxAssets, dividends, proven: credits.proven, rentalProperties, rental, paper };
}
