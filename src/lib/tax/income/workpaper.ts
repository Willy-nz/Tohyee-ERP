import { add, cmp, dec, type Decimal, divide, isNegative, isPositive, isZero, mul, roundHalfUp, sub, toPlainString, truncate, ZERO_DECIMAL } from "@/lib/money/decimal";
import type { RentalResult } from "@/lib/tax/income/residential-rental";
import { creditsInIncome, type ImputationBasis, totalAdded } from "@/lib/tax/income/dividend-credits";
import { money, taxOn, type TaxpayerType, type Treatment } from "@/lib/tax/income/rules";
import { type BeneficiaryYear, type TrustClass, type TrustReturn, trusteeAfterCredits, trustReturn } from "@/lib/tax/income/trust-return";
import { type Beneficiary, type TrustKind, type TrustTax, trustTax } from "@/lib/tax/income/trusts";

/* Accounting profit to taxable income, tax and RIT. Pure and browser-safe. */

export type WorkpaperAccount = {
  accountId: string;
  code: string;
  name: string;
  side: "income" | "expense";
  /** In the account's natural direction: income and costs both positive. */
  amount: Decimal;
  treatment: Treatment;
  businessUsePercent: Decimal | null;
};

export type Adjustment = { description: string; amount: string; accountId: string | null };

export type Workpaper = {
  netProfit: string;
  adjustments: Adjustment[];
  otherIncome: string;
  /** This year's imputation credits, and RWT, added to income because the books hold what was received (ITX72, ITX74). */
  imputationAdded: string;
  rwtAdded: string;
  /** Dividends on the list that the books don't have (ITX83). */
  dividendsAdded: string;
  /** Net residential rental income after ring-fencing, inside beforeLosses; null without rentals (ITX78). */
  residentialNet: string | null;
  /** Credits are typed but not whether income includes them: the tax, and any loss or credits carried forward, can't be relied on (ITX73). */
  imputationUnanswered: boolean;
  /** An individual's typed other income and added credits: in the total, but not the business's (IR3 box 24, IR10 box 29). */
  outsideBusiness: string;
  beforeLosses: string;
  lossesBroughtForward: string;
  lossesUsed: string;
  taxableIncome: string;
  lossCarriedForward: string;
  tax: string;
  /** Overseas tax paid: comes off the tax, but never below nil (ITX60). */
  overseasTaxPaid: string;
  /** Imputation credits on dividends received: come off what's left, never below nil (ITX58). */
  imputationCredits: string;
  /** An individual's excess imputation credits brought forward from last year (IR3 box 34; ITX65). */
  imputationBroughtForward: string;
  /** Imputation credits more than the tax they can come off (ITX59, ITX61, ITX65). */
  excessImputationCredits: string;
  /** A company's excess imputation credits turned into a loss (excess ÷ 0.28), included in the loss carried forward (ITX59). */
  imputationLoss: string;
  /** RWT, PAYE and other credits: refunded if more than the tax. */
  taxCredits: string;
  /** A trust's trustee and beneficiary income (TRU3-TRU11); null for a company or individual. */
  trust: TrustTax | null;
  /** A trust's credits shared with beneficiaries, its IR6Bs and the tax it pays for them (TRU15-TRU25). */
  trustReturn: TrustReturn | null;
  /** Tax less credits: negative is a refund. */
  taxToPay: string;
  /** Residual income tax: tax to pay, but never below nil. */
  rit: string;
};

/** The adjustment an account's treatment makes to taxable income (ITX2, ITX3): positive adds. */
export function accountAdjustment(account: WorkpaperAccount): Decimal {
  switch (account.treatment) {
    case "not_deductible":
      return account.side === "expense" ? account.amount : ZERO_DECIMAL;
    case "entertainment_50":
      return account.side === "expense" ? divide(account.amount, dec("2"), 2) : ZERO_DECIMAL;
    case "business_use": {
      if (account.side !== "expense" || !account.businessUsePercent) return ZERO_DECIMAL;
      return divide(mul(account.amount, sub(dec("100"), account.businessUsePercent)), dec("100"), 2);
    }
    case "not_taxable":
      return account.side === "income" ? mul(account.amount, dec("-1")) : ZERO_DECIMAL;
    default:
      return ZERO_DECIMAL;
  }
}

function adjustmentText(account: WorkpaperAccount): string {
  const name = `${account.code} ${account.name}`;
  switch (account.treatment) {
    case "not_deductible":
      return `${name}: not deductible`;
    case "entertainment_50":
      return `${name}: entertainment, half not deductible`;
    case "business_use":
      return `${name}: private use (${account.businessUsePercent ? toPlainString(sub(dec("100"), account.businessUsePercent)) : "0"}%)`;
    case "not_taxable":
      return `${name}: not taxable`;
    default:
      return name;
  }
}

const COMPANY_RATE = dec("0.28");

/** Accounting profit to taxable income, tax and RIT (ITX3, ITX4, ITX58-ITX61, ITX72-ITX74). */
export function workpaper(input: {
  type: TaxpayerType;
  year: number;
  accounts: WorkpaperAccount[];
  typedAdjustments: Array<{ description: string; amount: Decimal }>;
  otherIncome: Decimal;
  lossesBroughtForward: Decimal;
  taxCredits: Decimal;
  overseasTaxPaid?: Decimal;
  imputationCredits?: Decimal;
  /** Whether income already includes them; null when nobody has said, left out when the income given is already taxable income. */
  imputationBasis?: ImputationBasis | null;
  rwtNotInIncome?: Decimal | null;
  /** From the dividends list (ITX83): the credits to add, and dividends that aren't in the books at all. */
  imputationToAdd?: Decimal;
  dividendsNotBooked?: Decimal;
  /** The year's residential rentals, ring-fenced (ITX78); left out when there are none. */
  rental?: RentalResult | null;
  /** Individuals only; ignored for a company. */
  imputationBroughtForward?: Decimal;
  /** A trust's kind and beneficiary income (TRU1-TRU11). */
  trust?: {
    kind: TrustKind;
    dateOfDeath: string | null;
    endMonth: number;
    yearEnd: string;
    allocations: Array<{ beneficiary: Beneficiary; amount: Decimal; fromMaoriAuthority?: boolean }>;
    /** Complying, foreign or non-complying (TRU20). */
    trustClass?: TrustClass;
    /** Each beneficiary's figures for the year, beyond the allocation (TRU18, TRU21, TRU24). */
    years?: BeneficiaryYear[];
  };
}): Workpaper {
  let netProfit = ZERO_DECIMAL;
  const adjustments: Adjustment[] = [];
  let adjusted = ZERO_DECIMAL;
  for (const account of input.accounts) {
    netProfit = account.side === "income" ? add(netProfit, account.amount) : sub(netProfit, account.amount);
    const adjustment = accountAdjustment(account);
    if (isZero(adjustment)) continue;
    adjusted = add(adjusted, adjustment);
    adjustments.push({ description: adjustmentText(account), amount: money(adjustment), accountId: account.accountId });
  }
  for (const typed of input.typedAdjustments) {
    adjusted = add(adjusted, typed.amount);
    adjustments.push({ description: typed.description, amount: money(typed.amount), accountId: null });
  }
  for (const line of input.rental?.adjustments ?? []) {
    adjusted = add(adjusted, dec(line.amount));
    adjustments.push({ ...line, accountId: null });
  }
  const otherIncome = input.type === "individual" ? input.otherIncome : ZERO_DECIMAL;
  const answered = creditsInIncome({ imputationCredits: input.imputationCredits ?? ZERO_DECIMAL, basis: input.imputationToAdd ? "gross" : input.imputationBasis, rwtNotInIncome: input.rwtNotInIncome });
  const credited = input.imputationToAdd ? { ...answered, imputationAdded: input.imputationToAdd } : answered;
  const notBooked = input.dividendsNotBooked ?? ZERO_DECIMAL;
  const withCredits = add(add(otherIncome, totalAdded(credited)), notBooked);
  const beforeLosses = add(add(netProfit, adjusted), withCredits);
  let lossesUsed = ZERO_DECIMAL;
  let taxable = beforeLosses;
  let carried = input.lossesBroughtForward;
  let trust: TrustTax | null = null;
  let tax: Decimal | undefined;
  if (input.type === "trust") {
    // TRU3-TRU11: beneficiary income comes off net income; losses come off trustee income only.
    trust = trustTax({
      kind: input.trust?.kind ?? "family",
      dateOfDeath: input.trust?.dateOfDeath ?? null,
      year: input.year,
      endMonth: input.trust?.endMonth ?? 3,
      yearEnd: input.trust?.yearEnd ?? `${input.year}-03-31`,
      netIncome: beforeLosses,
      lossesBroughtForward: input.lossesBroughtForward,
      allocations: input.trust?.allocations ?? [],
    });
    lossesUsed = dec(trust.lossesUsed);
    taxable = dec(trust.trusteeIncome);
    carried = dec(trust.lossCarriedForward);
    tax = dec(trust.tax);
  } else if (isPositive(beforeLosses)) {
    lossesUsed = cmp(input.lossesBroughtForward, beforeLosses) < 0 ? input.lossesBroughtForward : beforeLosses;
    taxable = sub(beforeLosses, lossesUsed);
    carried = sub(input.lossesBroughtForward, lossesUsed);
  } else {
    carried = sub(input.lossesBroughtForward, beforeLosses);
  }
  // Tax is worked out on whole dollars of taxable income: the returns' box (IR4 30A, IR3 worksheet 1) drops the cents.
  tax ??= taxOn(truncate(taxable, 0), input.type, input.year);
  // The IR4's box 30 and the IR3 guide's Question 36 worksheet (ITX58-ITX61).
  const overseas = input.overseasTaxPaid ?? ZERO_DECIMAL;
  const broughtForward = input.type === "individual" ? (input.imputationBroughtForward ?? ZERO_DECIMAL) : ZERO_DECIMAL;
  const imputation = add(input.imputationCredits ?? ZERO_DECIMAL, broughtForward);
  const afterOverseas = cmp(overseas, tax) > 0 ? ZERO_DECIMAL : sub(tax, overseas);
  let afterImputation = cmp(imputation, afterOverseas) > 0 ? ZERO_DECIMAL : sub(afterOverseas, imputation);
  let excessImputation = cmp(imputation, afterOverseas) > 0 ? sub(imputation, afterOverseas) : ZERO_DECIMAL;
  let imputationLoss = input.type === "company" ? roundHalfUp(divide(excessImputation, COMPANY_RATE, 6), 2) : ZERO_DECIMAL;
  let taxToPay = sub(afterImputation, input.taxCredits);
  let shownOverseas = overseas;
  let shownImputation = sub(imputation, broughtForward);
  let shownCredits = input.taxCredits;
  let returned: TrustReturn | null = null;
  if (trust) {
    // TRU15-TRU18: only the trustee's share of the credits comes off; the tax the trustee pays for beneficiaries goes on.
    const year = input.year;
    const years: BeneficiaryYear[] =
      input.trust?.years ??
      (input.trust?.allocations ?? []).map(({ beneficiary, amount }) => ({
        beneficiary: { ...beneficiary, irdNumber: null, jurisdiction: beneficiary.jurisdiction ?? null, tin: null },
        amount,
        trusteePaysTax: false,
        otherIncome: ZERO_DECIMAL,
        taxableDistribution: ZERO_DECIMAL,
        nonTaxableDistribution: ZERO_DECIMAL,
        withdrawn: ZERO_DECIMAL,
        openingBalance: ZERO_DECIMAL,
      }));
    returned = trustReturn({
      trustClass: input.trust?.trustClass ?? "complying",
      trust,
      credits: { overseas, imputation: input.imputationCredits ?? ZERO_DECIMAL, other: input.taxCredits },
      years,
      taxOn: (income, kind) => taxOn(truncate(income, 0), kind === "company" ? "company" : "individual", year),
    });
    const credits = { overseas: dec(returned.trusteeCredits.overseas), imputation: dec(returned.trusteeCredits.imputation), other: dec(returned.trusteeCredits.other) };
    const after = trusteeAfterCredits({ tax, trusteeRate: dec(trust.trusteeRate), credits });
    afterImputation = after.afterImputation;
    excessImputation = after.excessImputation;
    imputationLoss = after.imputationLoss;
    taxToPay = add(after.result, dec(returned.beneficiaryTax));
    shownOverseas = credits.overseas;
    shownImputation = credits.imputation;
    shownCredits = credits.other;
  }
  carried = add(carried, imputationLoss);
  return {
    netProfit: money(netProfit),
    adjustments,
    otherIncome: money(otherIncome),
    imputationAdded: money(credited.imputationAdded),
    rwtAdded: money(credited.rwtAdded),
    dividendsAdded: money(notBooked),
    residentialNet: input.rental?.boxes.H ?? null,
    imputationUnanswered: credited.imputationUnanswered,
    outsideBusiness: money(input.type === "individual" ? withCredits : ZERO_DECIMAL),
    beforeLosses: money(beforeLosses),
    lossesBroughtForward: money(input.lossesBroughtForward),
    lossesUsed: money(lossesUsed),
    taxableIncome: money(taxable),
    lossCarriedForward: money(carried),
    tax: money(tax),
    overseasTaxPaid: money(shownOverseas),
    imputationCredits: money(shownImputation),
    imputationBroughtForward: money(broughtForward),
    excessImputationCredits: money(excessImputation),
    imputationLoss: money(imputationLoss),
    taxCredits: money(shownCredits),
    trust,
    trustReturn: returned,
    taxToPay: money(taxToPay),
    rit: money(isNegative(taxToPay) ? ZERO_DECIMAL : taxToPay),
  };
}
