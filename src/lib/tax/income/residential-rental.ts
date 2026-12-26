import { formatDate } from "@/lib/format";
import { add, cmp, dec, type Decimal, isNegative, isPositive, isZero, mul, neg, roundHalfUp, sub, toFixedString, ZERO_DECIMAL } from "@/lib/money/decimal";

/*
 * Residential rental ring-fencing (examples ITX78-ITX82). Pure and
 * browser-safe. From IRD's pages and guides, read 27 Dec 2026 through a
 * summarising fetch tool and not yet reviewed: "Residential rental property
 * deductions" and its pages on the portfolio and individual bases, selling a
 * property and transferred excess deductions; IR264 "Rental income"; the IR3
 * guide question 22, IR4 guide question 19 and IR6 guide question 15 (2026).
 * The Act's own text (subpart EL) couldn't be opened.
 *
 * A pool is the portfolio, or one property on the individual basis. Its
 * deductions come off its own income only; the rest carries forward. A
 * taxable sale of an individual property, or of every property in the
 * portfolio, releases what's left against other income, except what was
 * transferred in. After any other sale it goes to another property.
 */

export const RENTAL_BASES = ["portfolio", "individual"] as const;
export type RentalBasis = (typeof RENTAL_BASES)[number];
export const RENTAL_LINE_KINDS = ["rent", "other_income", "cost", "interest"] as const;
export type RentalLineKind = (typeof RENTAL_LINE_KINDS)[number];
export const RENTAL_LINE_KIND_LABELS: Record<RentalLineKind, string> = { rent: "Rent", other_income: "Other income from it", cost: "Cost", interest: "Loan interest" };
export const SALE_TAXES = ["not_taxable", "bright_line", "other_rule"] as const;
export type SaleTax = (typeof SALE_TAXES)[number];
export const SALE_TAX_LABELS: Record<SaleTax, string> = { not_taxable: "Not taxable", bright_line: "Taxable: bright-line", other_rule: "Taxable: another land rule" };
export const INTEREST_EXEMPTIONS = ["none", "new_build", "development", "social_housing", "overseas", "build_to_rent", "other"] as const;
export type InterestExemption = (typeof INTEREST_EXEMPTIONS)[number];
export const INTEREST_EXEMPTION_LABELS: Record<InterestExemption, string> = {
  none: "None: 80% deductible",
  new_build: "New build",
  development: "Land business or development",
  social_housing: "Social, emergency or council housing",
  overseas: "Outside New Zealand",
  build_to_rent: "Approved build-to-rent",
  other: "Another exemption I've checked",
};

/** What a property can be. Only the first is worked out here; the rest say why not. */
export const PROPERTY_USES = ["residential_rental", "main_home", "holiday_home", "farmland", "employee_accommodation", "business_premises", "always_taxed"] as const;
export type PropertyUse = (typeof PROPERTY_USES)[number];
export const PROPERTY_USE_LABELS: Record<PropertyUse, string> = {
  residential_rental: "A residential rental",
  main_home: "Part of the owner's main home",
  holiday_home: "A holiday home also used privately",
  farmland: "Farmland",
  employee_accommodation: "Employee accommodation",
  business_premises: "Mainly business premises",
  always_taxed: "Land taxed whenever it's sold",
};
const OUTSIDE = "is outside the ring-fencing rules. Leave its income and costs in the ordinary accounts.";
export const PROPERTY_USE_REFUSALS: Record<Exclude<PropertyUse, "residential_rental">, string> = {
  main_home: `A main home ${OUTSIDE}`,
  holiday_home: "A holiday home used privately as well can come under the mixed-use asset rules, which Tohyee doesn't work out. Work out its figures with IRD's IR264 guide and add an adjustment.",
  farmland: `Farmland ${OUTSIDE}`,
  employee_accommodation: `Employee accommodation ${OUTSIDE}`,
  business_premises: `Business premises ${OUTSIDE}`,
  always_taxed: "Land that's taxed whenever it's sold can be outside the ring-fencing rules, and some of it only if IRD is told. Check with an accountant, and leave it in the ordinary accounts if it's outside.",
};
export const NOT_CLOSE_COMPANY = "The ring-fencing rules apply to a company only if it's a close company: 5 or fewer people hold more than half of it, counting associated people as one. Leave the rental in the ordinary accounts.";

/** Residential interest is deductible in full from this date; 80% in the year before it. */
export const RESIDENTIAL_INTEREST_IN_FULL_FROM = "2025-04-01";
export function interestLimited(yearStart: string): boolean {
  return yearStart < RESIDENTIAL_INTEREST_IN_FULL_FROM;
}

const cents = (value: Decimal) => toFixedString(value, 2);
const atLeastZero = (value: Decimal) => (isNegative(value) ? ZERO_DECIMAL : value);
const least = (a: Decimal, b: Decimal) => (cmp(a, b) <= 0 ? a : b);

/** What a property earned and could deduct in a year, from its share of the books. */
export type PropertyYear = {
  propertyId: string;
  name: string;
  basis: RentalBasis;
  /** Excess deductions carried in from before Tohyee, in the property's first year. */
  opening: Decimal;
  openingTransferred: Decimal;
  rent: Decimal;
  /** Other residential income, including depreciation recovered. */
  otherIncome: Decimal;
  /** Costs other than interest, including tax depreciation. */
  costs: Decimal;
  interest: Decimal;
  exemption: InterestExemption;
  /** Deductible interest typed for the year. */
  interestDeductible: Decimal | null;
  /** The property's sale, once it's sold in this year or an earlier one. */
  sale: { inThisYear: boolean; tax: SaleTax; profit: Decimal } | null;
  transferToPropertyId: string | null;
};

/** What a pool carries into the next year. `portfolioTaxed`: every portfolio sale so far was taxable. */
export type RentalCarry = {
  pools: Record<string, { excess: string; transferred: string }>;
  /** From a property sold with no other to go to: waits for the next one. */
  waiting: string;
  portfolioTaxed: boolean;
};
export const NO_CARRY: RentalCarry = { pools: {}, waiting: "0.00", portfolioTaxed: true };

/** The return's boxes, by the letter they all share (IR3 question 22, IR4 question 19, IR6 question 15). */
export const RENTAL_BOXES = ["A", "B", "C", "D", "E", "F", "G", "H", "I"] as const;
export type RentalBox = (typeof RENTAL_BOXES)[number];
export const RENTAL_BOX_LABELS: Record<RentalBox, string> = {
  A: "Gross residential rental income",
  B: "Net bright-line profit",
  C: "Other residential income",
  D: "Total combined residential income",
  E: "Residential rental deductions",
  F: "Excess residential rental deductions brought forward",
  G: "Residential rental deductions claimed this year",
  H: "Net residential income",
  I: "Excess residential rental deductions carried forward",
};

export type RentalPool = { key: string; name: string; income: string; deductions: string; broughtForward: string; claimed: string; released: string; net: string; carriedForward: string };
export type RentalResult = {
  boxes: Record<RentalBox, string>;
  method: "portfolio" | "individual" | "combination";
  pools: RentalPool[];
  interestIncurred: string;
  interestClaimed: string;
  /** Lines that take the ordinary figures to the ring-fenced ones, in the workpaper. */
  adjustments: Array<{ description: string; amount: string }>;
  carry: RentalCarry;
  warnings: string[];
};

export const PORTFOLIO = "portfolio";

type Pool = {
  key: string;
  name: string;
  rent: Decimal;
  brightLine: Decimal;
  other: Decimal;
  deductions: Decimal;
  /** From last year, before Tohyee, or another property; `transferred` is the part that can never be released. */
  brought: Decimal;
  transferred: Decimal;
  /** A property in it is still held at the end of the year. */
  open: boolean;
  /** Every sale in it was taxable, so what's left is released once nothing's held. */
  taxed: boolean;
  to: string | null;
};

/** A year's residential rental figures (ITX78-ITX82). `march`: a 31 March balance date. */
export function residentialRental(input: { yearStart: string; march: boolean; properties: PropertyYear[]; carried: RentalCarry }): RentalResult {
  const warnings: string[] = [];
  const limited = interestLimited(input.yearStart);
  const waitingIn = new Map(Object.entries(input.carried.pools));
  const pools = new Map<string, Pool>();
  const bring = (pool: Pool, excess: Decimal, transferred: Decimal) => {
    pool.brought = add(pool.brought, excess);
    pool.transferred = add(pool.transferred, transferred);
  };
  const bringCarried = (pool: Pool, key: string) => {
    const was = waitingIn.get(key);
    if (!was) return;
    waitingIn.delete(key);
    bring(pool, dec(was.excess), dec(was.transferred));
  };
  let interestIncurred = ZERO_DECIMAL;
  let interestClaimed = ZERO_DECIMAL;
  let salesIncome = ZERO_DECIMAL;
  let broughtForward = Object.values(input.carried.pools).reduce((sum, entry) => add(sum, dec(entry.excess)), dec(input.carried.waiting));

  for (const property of input.properties) {
    if (property.sale && !property.sale.inThisYear) continue;
    const portfolio = property.basis === "portfolio";
    const key = portfolio ? PORTFOLIO : property.propertyId;
    const pool: Pool = pools.get(key) ?? { key, name: portfolio ? "Portfolio" : property.name, rent: ZERO_DECIMAL, brightLine: ZERO_DECIMAL, other: ZERO_DECIMAL, deductions: ZERO_DECIMAL, brought: ZERO_DECIMAL, transferred: ZERO_DECIMAL, open: false, taxed: portfolio ? input.carried.portfolioTaxed : true, to: null };
    pools.set(key, pool);
    bringCarried(pool, key);
    // One that has just joined the portfolio brings its own excess with it.
    bringCarried(pool, property.propertyId);
    bring(pool, property.opening, property.openingTransferred);
    broughtForward = add(broughtForward, property.opening);

    let allowed = property.interest;
    if (property.interestDeductible !== null) {
      allowed = least(property.interestDeductible, property.interest);
      if (cmp(property.interestDeductible, property.interest) > 0) warnings.push(`${property.name}: the deductible interest typed is more than its interest, so ${cents(property.interest)} is used.`);
    } else if (limited && property.exemption === "none" && isPositive(property.interest)) {
      if (input.march) allowed = roundHalfUp(mul(property.interest, dec("0.8")), 2);
      else {
        allowed = ZERO_DECIMAL;
        warnings.push(`${property.name}: this income year has days before ${formatDate(RESIDENTIAL_INTEREST_IN_FULL_FROM)}, when residential interest was limited by date. Type its deductible interest. None is counted until you do.`);
      }
    }
    interestIncurred = add(interestIncurred, property.interest);
    interestClaimed = add(interestClaimed, allowed);
    pool.rent = add(pool.rent, property.rent);
    pool.other = add(pool.other, property.otherIncome);
    pool.deductions = add(pool.deductions, add(property.costs, allowed));
    if (!property.sale) {
      pool.open = true;
      continue;
    }
    const { tax, profit } = property.sale;
    if (tax === "bright_line") pool.brightLine = add(pool.brightLine, profit);
    if (tax === "other_rule") pool.other = add(pool.other, profit);
    salesIncome = add(salesIncome, profit);
    pool.taxed = pool.taxed && tax !== "not_taxable";
    pool.to = property.transferToPropertyId;
  }

  // Excess with no property of its own goes to the one chosen, the only one there is, or the portfolio; else it waits.
  const open = [...pools.values()].filter((pool) => pool.open);
  const moveOn = (amount: Decimal, chosen: string | null): Decimal => {
    if (!isPositive(amount)) return ZERO_DECIMAL;
    const pool = open.find((entry) => entry.key === chosen) ?? (open.length === 1 ? open[0] : open.find((entry) => entry.key === PORTFOLIO));
    if (!pool) return amount;
    bring(pool, amount, amount);
    return ZERO_DECIMAL;
  };
  let waiting = [...waitingIn.values()].reduce((sum, entry) => add(sum, dec(entry.excess)), dec(input.carried.waiting));
  waiting = moveOn(waiting, null);

  const carry: RentalCarry = { pools: {}, waiting: "0.00", portfolioTaxed: true };
  const results: RentalPool[] = [];
  let claimedTotal = ZERO_DECIMAL;
  let net = ZERO_DECIMAL;
  let carriedForward = ZERO_DECIMAL;
  // The sold ones first: what they can't use may go to one that's still held.
  for (const pool of [...pools.values()].sort((a, b) => Number(a.open) - Number(b.open))) {
    const income = add(add(pool.rent, pool.brightLine), pool.other);
    const available = add(pool.deductions, pool.brought);
    const used = atLeastZero(least(income, available));
    // Income below nil (rent refunded) carries forward with the deductions.
    let left = isNegative(income) ? sub(available, income) : sub(available, used);
    let released = ZERO_DECIMAL;
    const transferred = least(pool.transferred, left);
    if (!pool.open) {
      if (pool.taxed) released = sub(left, transferred);
      waiting = add(waiting, moveOn(sub(left, released), pool.to));
      left = ZERO_DECIMAL;
    } else if (isPositive(left)) carry.pools[pool.key] = { excess: cents(left), transferred: cents(transferred) };
    if (pool.key === PORTFOLIO && pool.open) carry.portfolioTaxed = pool.taxed;
    const claimed = add(used, released);
    const poolNet = sub(atLeastZero(income), claimed);
    claimedTotal = add(claimedTotal, claimed);
    net = add(net, poolNet);
    carriedForward = add(carriedForward, left);
    results.push({ key: pool.key, name: pool.name, income: cents(income), deductions: cents(pool.deductions), broughtForward: cents(pool.brought), claimed: cents(claimed), released: cents(released), net: cents(poolNet), carriedForward: cents(left) });
  }
  carry.waiting = cents(waiting);
  carriedForward = add(carriedForward, waiting);

  const sum = (field: "rent" | "brightLine" | "other" | "deductions") => [...pools.values()].reduce((total, pool) => add(total, pool[field]), ZERO_DECIMAL);
  const bases = new Set([...pools.keys()].map((key) => (key === PORTFOLIO ? "portfolio" : "individual")));
  return {
    boxes: {
      A: cents(sum("rent")),
      B: cents(sum("brightLine")),
      C: cents(sum("other")),
      D: cents(add(add(sum("rent"), sum("brightLine")), sum("other"))),
      E: cents(sum("deductions")),
      F: cents(broughtForward),
      G: cents(claimedTotal),
      H: cents(net),
      I: cents(carriedForward),
    },
    method: bases.size === 2 ? "combination" : bases.has("individual") ? "individual" : "portfolio",
    pools: results,
    interestIncurred: cents(interestIncurred),
    interestClaimed: cents(interestClaimed),
    adjustments: [
      { description: "Residential interest over the limit, not deductible", amount: sub(interestIncurred, interestClaimed) },
      { description: "Taxable profit on residential property sold", amount: salesIncome },
      { description: "Residential rental deductions brought forward", amount: neg(broughtForward) },
      { description: "Residential rental deductions carried forward (ring-fenced)", amount: carriedForward },
    ]
      .filter((entry) => !isZero(entry.amount))
      .map((entry) => ({ description: entry.description, amount: cents(entry.amount) })),
    carry,
    warnings,
  };
}
