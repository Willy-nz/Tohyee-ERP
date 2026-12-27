import type { OrgTx } from "@/lib/db/org-transaction";
import { add, cmp, dec, type Decimal, divide, isPositive, isZero, mul, neg, roundHalfUp, sub, toFixedString, ZERO_DECIMAL } from "@/lib/money/decimal";
import type { TaxAsset } from "@/lib/tax/income/assets";
import { listFiledCopies } from "@/lib/tax/income/filed-copies";
import { listRentalProperties, type RentalProperty, setupFor } from "@/lib/tax/income/rentals";
import { NO_CARRY, type PropertyYear, type RentalCarry, type RentalResult, residentialRental } from "@/lib/tax/income/residential-rental";
import { incomeYearDates } from "@/lib/tax/income/rules";
import { accountAdjustment, type WorkpaperAccount } from "@/lib/tax/income/workpaper";

/*
 * Each rental property's share of an income year's books, and the excess
 * deductions carried through the years before it (ITX78-ITX82).
 */

export type YearBooks = {
  accounts: WorkpaperAccount[];
  /** What register assets with tax details did to each account: swapped for tax figures, so never a property's cost twice. */
  bookEffects: Map<string, Decimal>;
  assets: TaxAsset[];
};

export type RentalYear = RentalResult & { propertyIds: string[] };

/** What an account adds to (or takes off) taxable income, after its treatment and without register assets. */
function effectOf(account: WorkpaperAccount, books: YearBooks): Decimal {
  const booked = account.side === "income" ? account.amount : neg(account.amount);
  return sub(add(booked, accountAdjustment(account)), books.bookEffects.get(account.accountId) ?? ZERO_DECIMAL);
}

/** The properties' figures for one income year from its books. Pure. */
export function propertyFigures(properties: RentalProperty[], incomeYear: number, books: YearBooks): { properties: PropertyYear[]; warnings: string[] } {
  const warnings: string[] = [];
  const accounts = new Map(books.accounts.map((account) => [account.accountId, account]));
  // What's left of each account for the next property, so none is counted twice.
  const left = new Map(books.accounts.map((account) => [account.accountId, effectOf(account, books)]));
  const figures = properties
    .filter((property) => property.firstIncomeYear <= incomeYear && (!property.sale || property.sale.incomeYear >= incomeYear))
    .map((property): PropertyYear => {
      const setup = setupFor(property, incomeYear);
      const own = setup?.incomeYear === incomeYear;
      const totals = { rent: ZERO_DECIMAL, other_income: ZERO_DECIMAL, cost: ZERO_DECIMAL, interest: ZERO_DECIMAL };
      for (const line of setup?.lines ?? []) {
        const income = line.kind === "rent" || line.kind === "other_income";
        const account = accounts.get(line.accountId);
        if (line.percent === null && !own) {
          warnings.push(`${property.name}: amounts were typed for ${setup!.incomeYear} only. Type the ${incomeYear} amounts: they aren't counted as its own until you do.`);
          continue;
        }
        if (!account) continue;
        const signed = (value: Decimal) => (income ? value : neg(value));
        const whole = signed(effectOf(account, books));
        const wanted = line.percent !== null ? roundHalfUp(divide(mul(whole, dec(line.percent)), dec("100"), 6), 2) : dec(line.amount!);
        const available = signed(left.get(line.accountId) ?? ZERO_DECIMAL);
        let amount = wanted;
        if (isPositive(wanted) && cmp(wanted, available) > 0) {
          amount = isPositive(available) ? available : ZERO_DECIMAL;
          if (line.amount !== null) warnings.push(`${property.name}: ${toFixedString(wanted, 2)} is typed for ${account.code} ${account.name}, but only ${toFixedString(amount, 2)} of it counts for tax, so that's used.`);
        }
        left.set(line.accountId, sub(left.get(line.accountId) ?? ZERO_DECIMAL, signed(amount)));
        totals[line.kind] = add(totals[line.kind], amount);
      }
      for (const asset of books.assets) {
        if (!asset.year || !property.assetIds.includes(asset.assetId)) continue;
        totals.cost = add(totals.cost, add(add(dec(asset.year.boostClaimed), dec(asset.year.depreciationClaimed)), dec(asset.year.loss)));
        totals.other_income = add(totals.other_income, dec(asset.year.recovered));
      }
      const first = property.firstIncomeYear === incomeYear;
      return {
        propertyId: property.id,
        name: property.name,
        basis: property.basis === "portfolio" || (property.portfolioFromYear !== null && property.portfolioFromYear <= incomeYear) ? "portfolio" : "individual",
        opening: first ? dec(property.openingExcess) : ZERO_DECIMAL,
        openingTransferred: first ? dec(property.openingTransferred) : ZERO_DECIMAL,
        rent: totals.rent,
        otherIncome: totals.other_income,
        costs: totals.cost,
        interest: totals.interest,
        exemption: property.interestExemption,
        interestDeductible: own && setup.interestDeductible !== null ? dec(setup.interestDeductible) : null,
        // A sale in a later year hasn't happened yet.
        sale: property.sale && property.sale.incomeYear <= incomeYear ? { inThisYear: property.sale.incomeYear === incomeYear, tax: property.sale.tax, profit: dec(property.sale.profit) } : null,
        transferToPropertyId: property.transferToPropertyId,
      };
    });
  return { properties: figures, warnings: [...new Set(warnings)] };
}

function carriedTotal(carry: RentalCarry): Decimal {
  return Object.values(carry.pools).reduce((sum, pool) => add(sum, dec(pool.excess)), dec(carry.waiting));
}

/**
 * An income year's residential rental figures, or null when no property
 * applies to it. Works through the years from the first property's. A year
 * marked filed carries forward what its copy has, as its return did (ITX76).
 */
export async function rentalYear(tx: OrgTx, incomeYear: number, endMonth: number, booksFor: (year: number) => Promise<YearBooks>, given?: RentalProperty[]): Promise<RentalYear | null> {
  const properties = given ?? (await listRentalProperties(tx));
  const applying = properties.filter((property) => property.firstIncomeYear <= incomeYear);
  if (applying.length === 0) return null;
  let carried = NO_CARRY;
  let result: RentalYear | null = null;
  const notes: string[] = [];
  for (let year = Math.min(...applying.map((property) => property.firstIncomeYear)); year <= incomeYear; year += 1) {
    const figures = propertyFigures(properties, year, await booksFor(year));
    const worked = residentialRental({ yearStart: incomeYearDates(year, endMonth).start, march: endMonth === 3, properties: figures.properties, carried });
    result = { ...worked, propertyIds: figures.properties.map((property) => property.propertyId).sort(), warnings: [...figures.warnings, ...worked.warnings] };
    carried = worked.carry;
    if (year === incomeYear) break;
    const filed = (await listFiledCopies(tx, year))[0]?.figures.rental;
    // Only a copy that knew the same properties: one added since isn't in it.
    if (filed && filed.propertyIds.join() === result.propertyIds.join()) {
      if (cmp(carriedTotal(filed.carry), carriedTotal(carried)) !== 0) {
        notes.push(`The deductions carried forward from ${year} are as filed (${toFixedString(carriedTotal(filed.carry), 2)}). Today's books and settings give ${toFixedString(carriedTotal(carried), 2)}.`);
      }
      carried = filed.carry;
    } else if (year === incomeYear - 1 && worked.warnings.length + figures.warnings.length > 0) notes.push(...[...figures.warnings, ...worked.warnings].map((text) => `${year}: ${text}`));
  }
  if (!result) return null;
  // Nothing held, sold or carried this year: the same as having none.
  if (result.propertyIds.length === 0 && isZero(dec(result.boxes.F))) return null;
  return { ...result, warnings: [...notes, ...result.warnings] };
}
