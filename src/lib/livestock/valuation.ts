import { writeAuditEvent } from "@/lib/audit";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { addDays } from "@/lib/financial-year";
import { assertSameRequest, requestHash } from "@/lib/idempotency";
import { getJournal, parseJournalBody, postJournalBody } from "@/lib/ledger/journals";
import { assertPostingDateAllowed } from "@/lib/ledger/period-controls";
import { add, cmp, dec, type Decimal, isNegative, isZero, mul, mulDiv, neg, parseDecimalInput, sub, sum, toFixedString, ZERO_DECIMAL } from "@/lib/money/decimal";
import { optionalSource, optionalString, requireIdempotencyKey, requireOneOf, requireString } from "@/lib/validation";
import { CHATHAM_KINDS, classesOf, classKey, className, findClass, KIND_NAMES, LIVESTOCK_KINDS, type LivestockKind, NSC_KIND_NAMES, NSC_RATE_KIND } from "./classes";
import { carriedOpeningValue, type HighPricedAnimal, highPricedValueAt, listHighPriced } from "./high-priced";
import { requireLivestock, requireYearEnd, yearFacts, type YearFacts } from "./movements";
import { getLivestockSettings } from "@/lib/reports/livestock-settings";

/*
 * The livestock year-end valuation (examples LV4-LV12). Herd scheme: opening stock revalued to this
 * year's NAMV (non-taxable) and closing stock at NAMV; NSC: rising one-year
 * stock at this year's NSC, last year's rising one-years joining the mature
 * group at their value plus this year's rising two-year NSC, and the mature
 * group averaged. An accountant (admin) approves; that posts one journal.
 */

export type Method = "herd_scheme" | "nsc";
export const METHOD_NAMES: Readonly<Record<Method, string>> = { herd_scheme: "Herd scheme", nsc: "National standard cost" };

export type ClassWorking = {
  classCode: string;
  className: string;
  openingHead: number;
  openingValue: string;
  /** Herd scheme: this year's NAMV; NSC rising one-year: this year's NSC. */
  rate: string | null;
  openingRevalued: string;
  closingHead: number;
  closingValue: string;
};

export type NscWorking = {
  risingOneRate: string;
  risingTwoRate: string;
  /** Beef males turning rising three (LV17), when there are any. */
  risingThreeRate: string | null;
  matureOpeningHead: number;
  matureOpeningValue: string;
  matureOut: number;
  survivorsValue: string;
  intakeHead: number;
  intakeValue: string;
  purchasedHead: number;
  purchasedCost: string;
  matureClosingHead: number;
  matureClosingValue: string;
  matureAverage: string;
  /** Bobby calves bought this year and IRD's NSC for them (LV29), when there were any. */
  bobbyCalves?: { head: number; rate: string } | null;
};

/** A high-priced animal (LV25): at cost in the year bought, then less IRD's rate a year, apart from its class until it reverts. */
export type HighPricedWorking = {
  id: string;
  description: string;
  classCode: string;
  ratePercent: string;
  openingValue: string;
  closingValue: string;
  /** "reverted": at or below its class's NAMV, so in its class at NAMV from this year end; "left": sold or died in the year. */
  status: "high_priced" | "reverted" | "left";
};

export type KindWorking = {
  kind: LivestockKind;
  kindName: string;
  method: Method;
  /** The herd value ratio applied to NAMV (LV24), when the election has one. */
  herdValueRatio: string | null;
  /** Under NSC, with male breeding stock in the herd scheme (LV26). */
  maleBreedingHerdScheme: boolean;
  classes: ClassWorking[];
  highPriced: HighPricedWorking[];
  nsc: NscWorking | null;
  openingValue: string;
  revaluation: string;
  openingRevalued: string;
  closingValue: string;
  valueChange: string;
  sales: string;
  purchases: string;
  taxableProfit: string;
};

export type Workings = {
  yearStart: string;
  yearEnd: string;
  incomeYear: number;
  kinds: KindWorking[];
  /**
   * The classes that were current assets (LV27), their closing value, and
   * what moved it to the current account (closing less that account's balance before).
   * Missing on valuations approved before tenant migration 0161: all non-current.
   */
  current?: { classes: string[]; closingValue: string; transfer: string };
  totals: {
    openingValue: string;
    revaluation: string;
    openingRevalued: string;
    closingValue: string;
    valueChange: string;
    sales: string;
    purchases: string;
    taxableProfit: string;
  };
};

export type JournalPreviewLine = { accountCode: string; accountName: string; description: string; debit: string; credit: string };

export type ValuationPreview = {
  workings: Workings;
  revaluationTarget: "profit_and_loss" | "reserve";
  /** Things to know that don't stop approval (LV28: tax values under general purpose reporting). */
  notices: string[];
  journal: JournalPreviewLine[];
  /** What stops approval; empty when it can be approved. */
  problems: string[];
  /** The asset account's balance at the year end before this valuation, which should equal the opening value. */
  ledgerOpening: string | null;
  approved: Valuation | null;
};

export type Valuation = {
  id: string;
  yearEnd: string;
  incomeYear: number;
  status: "approved" | "replaced";
  revaluationTarget: "profit_and_loss" | "reserve";
  workings: Workings;
  journalId: string | null;
  approvedByEmail: string;
  approvedAt: string;
  replaceReason: string | null;
  reversalJournalId: string | null;
  replacedByEmail: string | null;
  replacedAt: string | null;
};

const money = (value: Decimal) => toFixedString(value, 2);

/**
 * The IRD income year a year end belongs to (2026 = the 2025-26 income year,
 * ending 31 March 2026). A balance date from April to September is a late
 * balance date and belongs to the income year ending the 31 March before it
 * (Kōwhai's 31 May 2026 and Tussock's 30 June 2026 are both 2026, as in LV4
 * and LV10); October to March belongs to the next 31 March.
 */
export function incomeYearOf(yearEnd: string): number {
  const year = Number(yearEnd.slice(0, 4));
  const month = Number(yearEnd.slice(5, 7));
  return month >= 10 ? year + 1 : year;
}

// Rates -----------------------------------------------------------------------

export type Rate = { id: string; incomeYear: number; rateKind: "namv" | "nsc"; kind: string; kindName: string; category: string; categoryName: string; amount: string; source: string; enteredByEmail: string };



const NSC_CATEGORIES = {
  rising_1: "Rising 1 year",
  rising_2: "Rising 2 year",
  rising_3_male: "Rising 3-year male non-breeding",
  purchased_bobby_calves: "Purchased bobby calves",
} as const;

export async function listRates(tx: OrgTx, input: { incomeYear?: unknown } = {}): Promise<Rate[]> {
  const year = input.incomeYear === undefined || input.incomeYear === null || input.incomeYear === "" ? null : Number(parseDecimalInput(input.incomeYear, "incomeYear", { maxScale: 0 }));
  const rows = await tx.query<{ id: string; income_year: number; rate_kind: "namv" | "nsc"; kind: LivestockKind; category: string; amount: string; source: string; entered_by_email: string }>(
    `select id::text, income_year, rate_kind, kind, category, amount::text, source, entered_by_email from livestock_rates
      where ($1::integer is null or income_year = $1) order by income_year desc, rate_kind, kind, livestock_rates.id`,
    [year],
  );
  return rows.rows.map((row) => ({
    id: row.id,
    incomeYear: row.income_year,
    rateKind: row.rate_kind,
    kind: row.kind,
    kindName: row.rate_kind === "namv" ? (KIND_NAMES[row.kind as LivestockKind] ?? row.kind) : (NSC_KIND_NAMES[row.kind] ?? row.kind),
    category: row.category,
    categoryName: row.rate_kind === "namv" ? className(row.kind, row.category) : (NSC_CATEGORIES[row.category as keyof typeof NSC_CATEGORIES] ?? row.category),
    amount: row.amount,
    source: row.source,
    enteredByEmail: row.entered_by_email,
  }));
}

/**
 * Adds or corrects one rate, with where it came from. A year's rates can't
 * change once a valuation using them is approved.
 */
export async function setRate(tx: OrgTx, input: { incomeYear: unknown; rateKind: unknown; kind: unknown; category: unknown; amount: unknown; source: unknown }): Promise<Rate> {
  await requireLivestock(tx);
  const incomeYear = Number(parseDecimalInput(input.incomeYear, "Income year", { maxScale: 0 }));
  if (incomeYear < 2000 || incomeYear > 2100) throw new ValidationError("The income year must be between 2000 and 2100.");
  const rateKind = requireOneOf(input.rateKind, "rateKind", ["namv", "nsc"] as const);
  const kind = rateKind === "namv" ? requireOneOf(input.kind, "kind", LIVESTOCK_KINDS) : requireOneOf(input.kind, "kind", Object.keys(NSC_KIND_NAMES) as [string, ...string[]]);
  const category = requireString(input.category, "category", { maxLength: 50 });
  if (rateKind === "namv" && !findClass(kind, category)) throw new ValidationError(`${KIND_NAMES[kind as LivestockKind]} has no class "${category}".`);
  if (rateKind === "nsc" && !(category in NSC_CATEGORIES)) throw new ValidationError("An NSC category is rising_1, rising_2, rising_3_male or purchased_bobby_calves.");
  const amount = parseDecimalInput(input.amount, "Amount", { maxScale: 2, allowZero: true });
  const source = requireString(input.source, "Where the rate came from", { maxLength: 500 });
  const used = await tx.query("select 1 from livestock_valuations where income_year = $1 and status = 'approved'", [incomeYear]);
  if (used.rowCount) throw new ConflictError(`A valuation using the ${incomeYear} rates is approved. Replace it before changing them.`);
  const row = await tx.query<{ id: string }>(
    `insert into livestock_rates (income_year, rate_kind, kind, category, amount, source, entered_by_email) values ($1, $2, $3, $4, $5::numeric, $6, $7)
     on conflict (income_year, rate_kind, kind, category) do update set amount = excluded.amount, source = excluded.source,
       entered_by_email = excluded.entered_by_email, entered_at = now()
     returning id::text`,
    [incomeYear, rateKind, kind, category, amount, source, tx.actor.email],
  );
  await writeAuditEvent(tx, { eventType: "livestock.rate_set", entityType: "livestock_rate", entityId: row.rows[0].id, details: { incomeYear, rateKind, kind, category, amount, source } });
  return (await listRates(tx, { incomeYear })).find((rate) => rate.id === row.rows[0].id)!;
}

// Elections -------------------------------------------------------------------

export type Election = {
  id: string;
  kind: LivestockKind;
  kindName: string;
  method: Method;
  methodName: string;
  fromIncomeYear: number;
  /** Herd scheme only: 0.9-1.3 times NAMV, or 0.3 for Chatham Islands sheep and beef (LV24). */
  herdValueRatio: string | null;
  /** NSC only: male breeding stock in the herd scheme (LV26). */
  maleBreedingHerdScheme: boolean;
  note: string | null;
  createdByEmail: string;
  createdAt: string;
};

const HERD_VALUE_RATIOS = ["0.3", "0.9", "1.0", "1.1", "1.2", "1.3"] as const;

export async function listElections(tx: OrgTx): Promise<Election[]> {
  const rows = await tx.query<{
    id: string;
    kind: LivestockKind;
    method: Method;
    from_income_year: number;
    herd_value_ratio: string | null;
    male_breeding_herd_scheme: boolean;
    note: string | null;
    created_by_email: string;
    created_at: string;
  }>(
    `select id::text, kind, method, from_income_year, herd_value_ratio::text, male_breeding_herd_scheme, note, created_by_email, created_at::text
       from livestock_elections order by kind, from_income_year desc`,
  );
  return rows.rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    kindName: KIND_NAMES[row.kind],
    method: row.method,
    methodName: METHOD_NAMES[row.method],
    fromIncomeYear: row.from_income_year,
    herdValueRatio: row.herd_value_ratio,
    maleBreedingHerdScheme: row.male_breeding_herd_scheme,
    note: row.note,
    createdByEmail: row.created_by_email,
    createdAt: row.created_at,
  }));
}

/**
 * Records the farm's method for a kind of livestock from an income year
 *. Attach the evidence as files on the election. Recording
 * it files nothing with IRD.
 */
export async function recordElection(
  tx: OrgTx,
  input: { kind: unknown; method: unknown; fromIncomeYear: unknown; note?: unknown; herdValueRatio?: unknown; maleBreedingHerdScheme?: unknown },
): Promise<Election> {
  await requireLivestock(tx);
  const kind = requireOneOf(input.kind, "kind", LIVESTOCK_KINDS);
  const method = requireOneOf(input.method, "method", ["herd_scheme", "nsc"] as const);
  const fromIncomeYear = Number(parseDecimalInput(input.fromIncomeYear, "From income year", { maxScale: 0 }));
  if (fromIncomeYear < 2000 || fromIncomeYear > 2100) throw new ValidationError("The income year must be between 2000 and 2100.");
  const note = optionalString(input.note, "note", { maxLength: 1000 });
  const ratioInput = input.herdValueRatio === undefined || input.herdValueRatio === null || input.herdValueRatio === "" ? null : String(input.herdValueRatio);
  const herdValueRatio = ratioInput === null ? null : requireOneOf(Number(ratioInput).toFixed(1), "The herd value ratio", HERD_VALUE_RATIOS);
  if (herdValueRatio !== null && method !== "herd_scheme") throw new ValidationError("A herd value ratio is for the herd scheme.");
  if (herdValueRatio === "0.3" && !CHATHAM_KINDS.includes(kind)) throw new ValidationError("The Chatham Islands ratio (0.3) is for sheep and beef cattle only.");
  if (input.maleBreedingHerdScheme !== undefined && typeof input.maleBreedingHerdScheme !== "boolean") throw new ValidationError("maleBreedingHerdScheme must be true or false.");
  const maleBreedingHerdScheme = input.maleBreedingHerdScheme === true;
  if (kind === "pigs" && method !== "herd_scheme") throw new ValidationError("Pigs are valued under the herd scheme in Tohyee: their national standard cost isn't built.");
  if (maleBreedingHerdScheme && method !== "nsc") throw new ValidationError("Male breeding stock in the herd scheme goes with an NSC election; under the herd scheme they're in it already.");
  const later = await tx.query("select 1 from livestock_valuations where income_year >= $1 and status = 'approved'", [fromIncomeYear]);
  if (later.rowCount) throw new ConflictError(`A valuation for the ${fromIncomeYear} income year or later is approved. Replace it before changing elections.`);
  try {
    const row = await tx.query<{ id: string }>(
      `insert into livestock_elections (kind, method, from_income_year, herd_value_ratio, male_breeding_herd_scheme, note, created_by_user_id, created_by_email)
       values ($1, $2, $3, $4::numeric, $5, $6, $7, $8) returning id::text`,
      [kind, method, fromIncomeYear, herdValueRatio, maleBreedingHerdScheme, note, tx.actor.userId, tx.actor.email],
    );
    await writeAuditEvent(tx, {
      eventType: "livestock.election_recorded",
      entityType: "livestock_election",
      entityId: row.rows[0].id,
      details: { kind, method, fromIncomeYear, herdValueRatio, maleBreedingHerdScheme },
    });
    return (await listElections(tx)).find((entry) => entry.id === row.rows[0].id)!;
  } catch (error) {
    if ((error as { code?: string }).code === "23505") throw new ConflictError(`${KIND_NAMES[kind]} already has an election from ${fromIncomeYear}.`);
    throw error;
  }
}

// Working it out ----------------------------------------------------------------

async function ratesFor(tx: OrgTx, incomeYear: number): Promise<Map<string, string>> {
  const rows = await tx.query<{ rate_kind: string; kind: string; category: string; amount: string }>(
    "select rate_kind, kind, category, amount::text from livestock_rates where income_year = $1",
    [incomeYear],
  );
  return new Map(rows.rows.map((row) => [`${row.rate_kind}.${row.kind}.${row.category}`, row.amount]));
}

type ElectionFor = { method: Method; herdValueRatio: string | null; maleBreedingHerdScheme: boolean };

async function electionFor(tx: OrgTx, kind: string, incomeYear: number): Promise<ElectionFor | null> {
  const row = await tx.query<{ method: Method; herd_value_ratio: string | null; male_breeding_herd_scheme: boolean }>(
    `select method, herd_value_ratio::text, male_breeding_herd_scheme from livestock_elections
      where kind = $1 and from_income_year <= $2 order by from_income_year desc limit 1`,
    [kind, incomeYear],
  );
  const found = row.rows[0];
  return found ? { method: found.method, herdValueRatio: found.herd_value_ratio, maleBreedingHerdScheme: found.male_breeding_herd_scheme } : null;
}

async function valuationRow(tx: OrgTx, where: string, params: unknown[]): Promise<Valuation | null> {
  const rows = await tx.query<{
    id: string;
    year_end: string;
    income_year: number;
    status: "approved" | "replaced";
    revaluation_target: "profit_and_loss" | "reserve";
    workings: Workings;
    journal_id: string | null;
    approved_by_email: string;
    approved_at: string;
    replace_reason: string | null;
    reversal_journal_id: string | null;
    replaced_by_email: string | null;
    replaced_at: string | null;
  }>(
    `select id::text, year_end::text, income_year, status, revaluation_target, workings, journal_id::text, approved_by_email, approved_at::text,
            replace_reason, reversal_journal_id::text, replaced_by_email, replaced_at::text
       from livestock_valuations where ${where} order by livestock_valuations.id desc limit 1`,
    params,
  );
  const row = rows.rows[0];
  if (!row) return null;
  return {
    id: row.id,
    yearEnd: row.year_end,
    incomeYear: row.income_year,
    status: row.status,
    revaluationTarget: row.revaluation_target,
    // Valuations approved before stage 4 have no ratio, male breeding or high-priced fields.
    workings: {
      ...row.workings,
      kinds: row.workings.kinds.map((kind) => ({ ...kind, herdValueRatio: kind.herdValueRatio ?? null, maleBreedingHerdScheme: kind.maleBreedingHerdScheme ?? false, highPriced: kind.highPriced ?? [] })),
    },
    journalId: row.journal_id,
    approvedByEmail: row.approved_by_email,
    approvedAt: row.approved_at,
    replaceReason: row.replace_reason,
    reversalJournalId: row.reversal_journal_id,
    replacedByEmail: row.replaced_by_email,
    replacedAt: row.replaced_at,
  };
}

/** Opening values by class: the first year's from the workpaper, later years' from last year's approved valuation. */
async function openingValues(
  tx: OrgTx,
  firstYearStart: string,
  yearStart: string,
  problems: string[],
): Promise<{ values: Map<string, string>; previousMethods: Map<string, Method>; highPriced: Map<string, string> }> {
  const values = new Map<string, string>();
  const previousMethods = new Map<string, Method>();
  // High-priced animals still apart at last year end, with their values (LV25).
  const highPriced = new Map<string, string>();
  if (yearStart === firstYearStart) {
    const rows = await tx.query<{ kind: string; class_code: string; value: string }>("select kind, class_code, value::text from livestock_openings");
    for (const row of rows.rows) values.set(classKey(row.kind, row.class_code), row.value);
    return { values, previousMethods, highPriced };
  }
  const previous = await valuationRow(tx, "year_end = $1 and status = 'approved'", [addDays(yearStart, -1)]);
  if (!previous) {
    problems.push(`Approve the valuation for the year to ${addDays(yearStart, -1)} first: this year opens with its closing values.`);
    return { values, previousMethods, highPriced };
  }
  for (const kind of previous.workings.kinds) {
    previousMethods.set(kind.kind, kind.method);
    for (const entry of kind.classes) values.set(classKey(kind.kind, entry.classCode), entry.closingValue);
    for (const animal of kind.highPriced ?? []) if (animal.status === "high_priced") highPriced.set(animal.id, animal.closingValue);
  }
  return { values, previousMethods, highPriced };
}

function movementAmount(movement: YearFacts["movements"][number]): string | null {
  return movement.amount ?? movement.linkedNetAmount;
}

/** Works out the valuation for a year end, with anything that stops approval (LV4-LV11). */
export async function workOut(tx: OrgTx, yearEnd: string): Promise<{ workings: Workings; problems: string[]; openingTotal: string; openingKnown: boolean }> {
  const settings = await requireLivestock(tx);
  const facts = await yearFacts(tx, yearEnd);
  const incomeYear = incomeYearOf(yearEnd);
  const problems: string[] = [];
  const rates = await ratesFor(tx, incomeYear);
  const before = problems.length;
  const { values: opening, previousMethods, highPriced: highPricedOpening } = await openingValues(tx, settings.firstYearStart, facts.yearStart, problems);
  const animals = await listHighPriced(tx);
  // The first year opens with any high-priced animals bought before it, at their value then (LV25B).
  if (facts.yearStart === settings.firstYearStart) {
    for (const animal of animals) {
      const value = carriedOpeningValue(animal, settings.firstYearStart, settings.financialYearEndMonth);
      if (value !== null && (animal.leftOn === null || animal.leftOn >= settings.firstYearStart)) highPricedOpening.set(animal.id, money(value));
    }
  }
  const missingPrevious = problems.length > before;

  for (const step of facts.ageing.needsSplit) {
    problems.push(`Say how many ${step.className.toLowerCase()} (${step.head}) turned rising five at the start of the year.`);
  }
  for (const entry of facts.unexplained) {
    problems.push(`${entry.className}: ${entry.counted} counted but ${entry.expected} expected (${Math.abs(entry.difference)} not explained, LV2).`);
  }

  const kinds: KindWorking[] = [];
  for (const kind of LIVESTOCK_KINDS) {
    const classes = classesOf(kind);
    const headOf = (map: Map<string, number>, code: string) => map.get(classKey(kind, code)) ?? 0;
    const kindMovements = facts.movements.filter((movement) => movement.kind === kind);
    const hasStock = classes.some((entry) => headOf(facts.opening, entry.code) !== 0 || headOf(facts.closing, entry.code) !== 0) || kindMovements.length > 0;
    if (!hasStock) continue;
    const kindName = KIND_NAMES[kind];
    const election = await electionFor(tx, kind, incomeYear);
    if (!election) {
      problems.push(`${kindName}: record which valuation method the farm uses (its election) for the ${incomeYear} income year.`);
      continue;
    }
    const { method } = election;
    const previousMethod = previousMethods.get(kind);
    if (previousMethod && previousMethod !== method) {
      problems.push(`${kindName}: changing from ${METHOD_NAMES[previousMethod]} to ${METHOD_NAMES[method]} isn't supported yet.`);
      continue;
    }
    // Male breeding stock: in the herd scheme with the rest, or alongside NSC when elected (OS 25/02 para 40, LV26).
    const maleInHerd = method === "nsc" && election.maleBreedingHerdScheme;
    // Stock bought from an associated person who used the herd scheme stays in it (s EC 4B; LV31).
    if (method !== "herd_scheme") {
      const bound = await tx.query<{ class_code: string; movement_date: string; head: number }>(
        `select class_code, movement_date::text, head from livestock_movements
          where kind = $1 and bound_to_herd_scheme and voided_at is null and movement_date <= $2 order by movement_date, id`,
        [kind, facts.yearEnd],
      );
      for (const row of bound.rows.filter((entry) => !(maleInHerd && findClass(kind, entry.class_code)?.maleBreeding))) {
        problems.push(
          `${kindName}: ${row.head} ${className(kind, row.class_code).toLowerCase()} bought on ${row.movement_date} came from an associated person who used the herd scheme, so they must stay in the herd scheme (s EC 4B). Elect the herd scheme for ${kindName.toLowerCase()}, or correct the purchase if an exception applies.`,
        );
      }
    }
    if (method === "nsc" && !maleInHerd) {
      for (const entry of classes) {
        if (entry.maleBreeding && (headOf(facts.opening, entry.code) > 0 || headOf(facts.closing, entry.code) > 0)) {
          problems.push(`${kindName}: ${entry.name.toLowerCase()} under national standard cost aren't supported. Elect them into the herd scheme (with the NSC election) instead.`);
        }
      }
    }
    let sales = ZERO_DECIMAL;
    let purchases = ZERO_DECIMAL;
    for (const movement of kindMovements) {
      if (movement.movementType !== "sale" && movement.movementType !== "purchase") continue;
      const amount = movementAmount(movement);
      if (amount === null) {
        problems.push(`${kindName}: give the amount (excluding GST) of the ${movement.movementType} of ${movement.head} ${className(kind, movement.classCode).toLowerCase()} on ${movement.movementDate}.`);
        continue;
      }
      if (movement.movementType === "sale") sales = add(sales, dec(amount));
      else purchases = add(purchases, dec(amount));
    }
    const openingOf = (code: string) => opening.get(classKey(kind, code)) ?? "0.00";
    const inHerd = (code: string) => method === "herd_scheme" || (maleInHerd && Boolean(findClass(kind, code)?.maleBreeding));
    const ratio = method === "herd_scheme" ? election.herdValueRatio : null;
    const highPriced = highPricedFor(
      kind,
      animals.filter((animal) => animal.kind === kind),
      highPricedOpening,
      facts,
      rates,
      ratio,
      settings.financialYearEndMonth,
      inHerd,
      problems,
    );
    const working =
      method === "herd_scheme"
        ? herdScheme(kind, facts, rates, incomeYear, openingOf, problems, { ratio, apart: highPriced.apart })
        : nsc(kind, facts, rates, incomeYear, openingOf, problems);
    if (!working) continue;
    if (maleInHerd) {
      const males = herdScheme(kind, facts, rates, incomeYear, openingOf, problems, { ratio: null, only: (code) => Boolean(findClass(kind, code)?.maleBreeding), apart: highPriced.apart });
      if (!males) continue;
      working.classes.push(...males.classes);
    }
    const apartOpening = sum(highPriced.rows.map((row) => dec(row.openingValue)));
    const apartClosing = sum(highPriced.rows.map((row) => dec(row.closingValue)));
    const openingValue = add(sum(working.classes.map((entry) => dec(entry.openingValue))), apartOpening);
    const openingRevalued = add(sum(working.classes.map((entry) => dec(entry.openingRevalued))), apartOpening);
    const closingValue = add(sum(working.classes.map((entry) => dec(entry.closingValue))), apartClosing);
    const valueChange = sub(closingValue, openingRevalued);
    kinds.push({
      kind,
      kindName,
      method,
      herdValueRatio: ratio,
      maleBreedingHerdScheme: maleInHerd,
      classes: working.classes,
      highPriced: highPriced.rows,
      nsc: working.nsc,
      openingValue: money(openingValue),
      revaluation: money(sub(openingRevalued, openingValue)),
      openingRevalued: money(openingRevalued),
      closingValue: money(closingValue),
      valueChange: money(valueChange),
      sales: money(sales),
      purchases: money(purchases),
      taxableProfit: money(add(sub(sales, purchases), valueChange)),
    });
  }
  const total = (field: keyof Workings["totals"]) => money(sum(kinds.map((entry) => dec(entry[field]))));
  return {
    workings: {
      yearStart: facts.yearStart,
      yearEnd,
      incomeYear,
      kinds,
      totals: {
        openingValue: total("openingValue"),
        revaluation: total("revaluation"),
        openingRevalued: total("openingRevalued"),
        closingValue: total("closingValue"),
        valueChange: total("valueChange"),
        sales: total("sales"),
        purchases: total("purchases"),
        taxableProfit: total("taxableProfit"),
      },
    },
    problems,
    // Every class's opening value, whether or not its kind could be worked out, for the ledger check.
    openingTotal: money(add(sum([...opening.values()].map((value) => dec(value))), sum([...highPricedOpening.values()].map((value) => dec(value))))),
    openingKnown: !missingPrevious,
  };
}

type KindResult = { classes: ClassWorking[]; nsc: NscWorking | null } | null;

/**
 * High-priced animals of a kind for the year (LV25): each one's opening
 * (last year's value, when it was apart then) and closing value, and how
 * many of each class's head are valued apart. An animal at or below its
 * class's NAMV (with any herd value ratio) at the year end, or that stopped
 * breeding, reverts to its class.
 */
function highPricedFor(
  kind: LivestockKind,
  animals: HighPricedAnimal[],
  openingValues: Map<string, string>,
  facts: YearFacts,
  rates: Map<string, string>,
  ratio: string | null,
  yearEndMonth: number,
  inHerd: (code: string) => boolean,
  problems: string[],
): { rows: HighPricedWorking[]; apart: Map<string, { opening: number; closing: number }> } {
  const rows: HighPricedWorking[] = [];
  const apart = new Map<string, { opening: number; closing: number }>();
  const count = (code: string) => {
    const entry = apart.get(code) ?? { opening: 0, closing: 0 };
    apart.set(code, entry);
    return entry;
  };
  for (const animal of animals) {
    const boughtThisYear = animal.boughtOn >= facts.yearStart && animal.boughtOn <= facts.yearEnd;
    const apartAtOpening = openingValues.has(animal.id);
    if (!boughtThisYear && !apartAtOpening) continue;
    if (!inHerd(animal.classCode)) {
      problems.push(`${KIND_NAMES[kind]}: high-priced ${animal.className.toLowerCase()} (${animal.description}) are only supported where the class is in the herd scheme.`);
      continue;
    }
    if (apartAtOpening) count(animal.classCode).opening += 1;
    const openingValue = apartAtOpening ? openingValues.get(animal.id)! : "0.00";
    const leftInYear = animal.leftOn !== null && animal.leftOn <= facts.yearEnd;
    let status: HighPricedWorking["status"] = "high_priced";
    let closingValue = ZERO_DECIMAL;
    if (leftInYear && animal.leftHow === "sold_or_died") {
      status = "left";
    } else {
      const value = highPricedValueAt(animal, facts.yearEnd, yearEndMonth);
      const namv = rates.get(`namv.${kind}.${animal.classCode}`);
      const classRate = namv === undefined ? null : ratio ? mul(dec(namv), dec(ratio)) : dec(namv);
      if (leftInYear || (classRate !== null && cmp(value, classRate) <= 0)) {
        status = "reverted";
      } else {
        closingValue = value;
        count(animal.classCode).closing += 1;
      }
    }
    rows.push({
      id: animal.id,
      description: animal.description,
      classCode: animal.classCode,
      ratePercent: animal.ratePercent,
      openingValue: money(dec(openingValue)),
      closingValue: money(closingValue),
      status,
    });
  }
  return { rows, apart };
}

/** Herd scheme (LV4, LV5, LV10): opening head revalued at this year's NAMV, closing head at NAMV, by class. */
function herdScheme(
  kind: LivestockKind,
  facts: YearFacts,
  rates: Map<string, string>,
  incomeYear: number,
  openingOf: (code: string) => string,
  problems: string[],
  options: { ratio: string | null; only?: (code: string) => boolean; apart: Map<string, { opening: number; closing: number }> },
): KindResult {
  const classes: ClassWorking[] = [];
  let missing = false;
  for (const entry of classesOf(kind)) {
    if (options.only && !options.only(entry.code)) continue;
    // High-priced animals are valued on their own (LV25), so they're left out of their class's head here.
    const apart = options.apart.get(entry.code) ?? { opening: 0, closing: 0 };
    const openingHead = (facts.opening.get(classKey(kind, entry.code)) ?? 0) - apart.opening;
    const closingHead = (facts.closing.get(classKey(kind, entry.code)) ?? 0) - apart.closing;
    const openingValue = openingOf(entry.code);
    if (openingHead === 0 && closingHead === 0 && isZero(dec(openingValue))) continue;
    const namv = rates.get(`namv.${kind}.${entry.code}`);
    // A herd value ratio scales NAMV per head, to the cent (LV24).
    const rate = namv === undefined ? undefined : options.ratio ? money(mul(dec(namv), dec(options.ratio))) : namv;
    if (rate === undefined) {
      problems.push(`${KIND_NAMES[kind]}: there's no ${incomeYear} national average market value for ${entry.name.toLowerCase()}. Add it from IRD's determination.`);
      missing = true;
      continue;
    }
    classes.push({
      classCode: entry.code,
      className: entry.name,
      openingHead,
      openingValue: money(dec(openingValue)),
      rate,
      openingRevalued: money(mul(dec(String(openingHead)), dec(rate))),
      closingHead,
      closingValue: money(mul(dec(String(closingHead)), dec(rate))),
    });
  }
  return missing ? null : { classes, nsc: null };
}

/**
 * National standard cost, averaging the mature group (LV6, LV11; decision
 * 503: the mature group is rising two and older). Rising one-year stock is
 * at this year's NSC; last year's rising one-years join the mature group at
 * their value plus this year's rising two-year NSC; mature stock that left is
 * taken out at the opening average, and purchases join at cost.
 */
function nsc(
  kind: LivestockKind,
  facts: YearFacts,
  rates: Map<string, string>,
  incomeYear: number,
  openingOf: (code: string) => string,
  problems: string[],
): KindResult {
  const kindName = KIND_NAMES[kind];
  const before = problems.length;
  const rateKind = NSC_RATE_KIND[kind];
  const risingOneRate = rates.get(`nsc.${rateKind}.rising_1`);
  const risingTwoRate = rates.get(`nsc.${rateKind}.rising_2`);
  if (risingOneRate === undefined || risingTwoRate === undefined) {
    problems.push(`${kindName}: there are no ${incomeYear} national standard costs (rising 1 and rising 2 year). Add them from IRD's determination.`);
    return null;
  }
  const classes = classesOf(kind);
  const groupOf = (code: string) => findClass(kind, code)?.nsc ?? "unsupported";
  const headOf = (map: Map<string, number>, code: string) => map.get(classKey(kind, code)) ?? 0;
  for (const entry of classes) {
    if (entry.nsc === "unsupported" && !entry.maleBreeding && (headOf(facts.opening, entry.code) > 0 || headOf(facts.closing, entry.code) > 0)) {
      problems.push(`${kindName}: ${entry.name.toLowerCase()} under national standard cost aren't supported yet.`);
    }
  }
  let matureOut = 0;
  const risingTwoOut = new Map<string, number>();
  // This year's rising one-year stock by class: born, bought and what the bought cost (LV23).
  const risingOneIn = new Map<string, { born: number; bought: number; cost: Decimal; bobby: number; sold: number }>();
  let bobbyHead = 0;
  let purchasedHead = 0;
  let purchasedCost = ZERO_DECIMAL;
  for (const movement of facts.movements.filter((entry) => entry.kind === kind)) {
    const group = groupOf(movement.classCode);
    const label = `${movement.head} ${className(kind, movement.classCode).toLowerCase()} on ${movement.movementDate}`;
    if (movement.movementType === "found") problems.push(`${kindName}: found stock (${label}) under national standard cost isn't supported yet.`);
    if (movement.movementType === "sale" && group === "rising_1" && !movement.bobbyCalves) {
      // Item b of clause 3: sold this year, apart from dairy calves sold as bobby calves.
      const entry = risingOneIn.get(movement.classCode) ?? { born: 0, bought: 0, cost: ZERO_DECIMAL, bobby: 0, sold: 0 };
      entry.sold += movement.head;
      risingOneIn.set(movement.classCode, entry);
    }
    if (movement.movementType === "birth" && group === "rising_1") {
      const entry = risingOneIn.get(movement.classCode) ?? { born: 0, bought: 0, cost: ZERO_DECIMAL, bobby: 0, sold: 0 };
      entry.born += movement.head;
      risingOneIn.set(movement.classCode, entry);
    }
    if (movement.movementType === "purchase" && group === "rising_1") {
      // Bought young stock is at its cost, blended with the farm-bred (OS 25/02 paras 26-27, LV23).
      const entry = risingOneIn.get(movement.classCode) ?? { born: 0, bought: 0, cost: ZERO_DECIMAL, bobby: 0, sold: 0 };
      entry.bought += movement.head;
      // Bobby calves also carry IRD's NSC for acquired bobby calves, for rearing them (LV29).
      if (movement.bobbyCalves) {
        entry.bobby += movement.head;
        bobbyHead += movement.head;
      }
      const amount = movementAmount(movement);
      if (amount !== null) entry.cost = add(entry.cost, dec(amount));
      risingOneIn.set(movement.classCode, entry);
    }
    if (movement.movementType === "purchase" && group === "rising_2") {
      problems.push(`${kindName}: bought young stock (${label}) under national standard cost isn't supported yet.`);
    }
    if (movement.movementType === "reclass" && groupOf(movement.toClassCode ?? "") !== group) {
      problems.push(`${kindName}: a class change between young and mature stock (${label}) isn't supported yet.`);
    }
    const leaving = movement.movementType === "sale" || movement.movementType === "death" || movement.movementType === "rations" || movement.movementType === "missing";
    if (group === "rising_2" && leaving) risingTwoOut.set(movement.classCode, (risingTwoOut.get(movement.classCode) ?? 0) + movement.head);
    if (group !== "mature") continue;
    if (leaving) matureOut += movement.head;
    if (movement.movementType === "purchase") {
      purchasedHead += movement.head;
      const amount = movementAmount(movement);
      if (amount !== null) purchasedCost = add(purchasedCost, dec(amount));
    }
  }
  const working: ClassWorking[] = [];
  let matureOpeningHead = 0;
  let matureOpeningValue = ZERO_DECIMAL;
  for (const entry of classes) {
    if (entry.nsc !== "mature") continue;
    matureOpeningHead += headOf(facts.opening, entry.code);
    matureOpeningValue = add(matureOpeningValue, dec(openingOf(entry.code)));
  }
  let intakeHead = 0;
  let intakeValue = ZERO_DECIMAL;
  const risingThreeRate = rates.get(`nsc.${rateKind}.rising_3_male`) ?? null;
  let usedRisingThree = false;
  // Beef males that turned rising two this year: their value (last year's plus the rising two NSC) and head, by class (LV17).
  const risingTwoIn = new Map<string, { head: number; value: Decimal }>();
  for (const step of facts.ageing.steps.filter((entry) => entry.kind === kind)) {
    const from = groupOf(step.classCode);
    const to = groupOf(step.toClassCode);
    // Ageing moves every head on hand at the end of last year, so its value is the class's whole opening value.
    if (from === "rising_1" && to === "mature") {
      intakeHead += step.head;
      intakeValue = add(intakeValue, add(dec(openingOf(step.classCode)), mul(dec(String(step.head)), dec(risingTwoRate))));
    } else if (from === "rising_1" && to === "rising_2") {
      risingTwoIn.set(step.toClassCode, { head: step.head, value: add(dec(openingOf(step.classCode)), mul(dec(String(step.head)), dec(risingTwoRate))) });
    } else if (from === "rising_2" && to === "mature") {
      if (risingThreeRate === null) {
        problems.push(`${kindName}: there's no ${incomeYear} rising 3-year male non-breeding national standard cost. Add it from IRD's determination.`);
        continue;
      }
      usedRisingThree = true;
      intakeHead += step.head;
      intakeValue = add(intakeValue, add(dec(openingOf(step.classCode)), mul(dec(String(step.head)), dec(risingThreeRate))));
    } else if (from === "rising_1" || from === "rising_2") {
      problems.push(`${kindName}: ${step.className.toLowerCase()} turn ${step.toClassName.toLowerCase()}, which national standard cost doesn't support yet.`);
    }
  }
  for (const entry of classes.filter((item) => item.nsc === "rising_2")) {
    const aged = risingTwoIn.get(entry.code)?.head ?? 0;
    if ((risingTwoOut.get(entry.code) ?? 0) > aged) {
      problems.push(`${kindName}: more ${entry.name.toLowerCase()} left than turned rising two this year, which isn't supported yet.`);
    }
  }
  if (matureOut > matureOpeningHead) {
    problems.push(`${kindName}: more mature stock left (${matureOut}) than was on hand at the start of the year (${matureOpeningHead}), which isn't supported yet.`);
  }
  // IRD lists the bobby calf NSC under dairy cattle; it applies to bobby calves bought by beef or dairy farms (1993 determination, clause 3).
  const bobbyRate = bobbyHead > 0 ? (rates.get("nsc.dairy_cattle.purchased_bobby_calves") ?? null) : null;
  if (bobbyHead > 0 && bobbyRate === null) {
    problems.push(`${kindName}: there's no ${incomeYear} national standard cost for purchased bobby calves. Add it from IRD's determination (it's listed under dairy cattle).`);
  }
  if (problems.length > before) return null;
  const survivorsValue = matureOpeningHead === 0 ? ZERO_DECIMAL : mulDiv(matureOpeningValue, dec(String(matureOpeningHead - matureOut)), dec(String(matureOpeningHead)), 2);
  const matureClosingValue = add(add(survivorsValue, intakeValue), purchasedCost);
  const matureClosingHead = classes.filter((entry) => entry.nsc === "mature").reduce((total, entry) => total + headOf(facts.closing, entry.code), 0);
  if (matureClosingHead !== matureOpeningHead - matureOut + intakeHead + purchasedHead) {
    problems.push(`${kindName}: the mature group's head doesn't follow from its movements, so national standard cost can't value it.`);
    return null;
  }
  // The mature group's value is shared across its classes by head (the last class takes any rounding), so next year opens with it.
  const matureClasses = classes.filter((entry) => entry.nsc === "mature" && (headOf(facts.opening, entry.code) > 0 || headOf(facts.closing, entry.code) > 0 || !isZero(dec(openingOf(entry.code)))));
  let allocated = ZERO_DECIMAL;
  const withHead = matureClasses.filter((entry) => headOf(facts.closing, entry.code) > 0);
  for (const entry of classes) {
    const openingHead = headOf(facts.opening, entry.code);
    const closingHead = headOf(facts.closing, entry.code);
    const openingValue = dec(openingOf(entry.code));
    if (entry.nsc === "rising_1") {
      if (openingHead === 0 && closingHead === 0 && isZero(openingValue)) continue;
      // Clause 3 of IRD's 1993 NSC determination: the average is
      // ((a + b - c) x d + e + f x g) / (a + b), with a on hand, b sold, c bought, d this year's NSC, e what the bought
      // cost, f bobby calves bought and g their NSC; if a + b - c is negative, (e + f x g) / c. Those that died carry
      // no NSC: the farm-bred count is the ones still here or sold, a + b - c.
      const arrived = risingOneIn.get(entry.code) ?? { born: 0, bought: 0, cost: ZERO_DECIMAL, bobby: 0, sold: 0 };
      const bobbyCost = arrived.bobby > 0 && bobbyRate !== null ? mul(dec(String(arrived.bobby)), dec(bobbyRate)) : ZERO_DECIMAL;
      const total = arrived.born + arrived.bought;
      if (closingHead > total) {
        problems.push(`${kindName}: more ${entry.name.toLowerCase()} on hand (${closingHead}) than were born or bought this year (${total}).`);
        return null;
      }
      const a = closingHead;
      const b = arrived.sold;
      const c = arrived.bought;
      const bought = add(arrived.cost, bobbyCost);
      const closingValue =
        a === 0
          ? ZERO_DECIMAL
          : a + b - c >= 0
            ? mulDiv(add(mul(dec(String(a + b - c)), dec(risingOneRate)), bought), dec(String(a)), dec(String(a + b)), 2)
            : mulDiv(bought, dec(String(a)), dec(String(c)), 2);
      working.push({
        classCode: entry.code,
        className: entry.name,
        openingHead,
        openingValue: money(openingValue),
        rate: risingOneRate,
        openingRevalued: money(openingValue),
        closingHead,
        closingValue: money(closingValue),
      });
    } else if (entry.nsc === "rising_2") {
      const aged = risingTwoIn.get(entry.code);
      if (openingHead === 0 && closingHead === 0 && isZero(openingValue) && !aged) continue;
      // Those that turned rising two this year, less any that left at their average (LV17).
      const closingValue = aged && aged.head > 0 ? mulDiv(aged.value, dec(String(closingHead)), dec(String(aged.head)), 2) : ZERO_DECIMAL;
      working.push({
        classCode: entry.code,
        className: entry.name,
        openingHead,
        openingValue: money(openingValue),
        rate: risingTwoRate,
        openingRevalued: money(openingValue),
        closingHead,
        closingValue: money(closingValue),
      });
    } else if (entry.nsc === "mature" && matureClasses.includes(entry)) {
      let closingValue = ZERO_DECIMAL;
      if (closingHead > 0) {
        const last = withHead[withHead.length - 1] === entry;
        closingValue = last ? sub(matureClosingValue, allocated) : mulDiv(matureClosingValue, dec(String(closingHead)), dec(String(matureClosingHead)), 2);
        allocated = add(allocated, closingValue);
      }
      working.push({
        classCode: entry.code,
        className: entry.name,
        openingHead,
        openingValue: money(openingValue),
        rate: null,
        openingRevalued: money(openingValue),
        closingHead,
        closingValue: money(closingValue),
      });
    }
  }
  return {
    classes: working,
    nsc: {
      risingOneRate,
      risingTwoRate,
      risingThreeRate: usedRisingThree ? risingThreeRate : null,
      matureOpeningHead,
      matureOpeningValue: money(matureOpeningValue),
      matureOut,
      survivorsValue: money(survivorsValue),
      intakeHead,
      intakeValue: money(intakeValue),
      purchasedHead,
      purchasedCost: money(purchasedCost),
      matureClosingHead,
      matureClosingValue: money(matureClosingValue),
      matureAverage: matureClosingHead === 0 ? "0.00" : money(mulDiv(matureClosingValue, dec("1"), dec(String(matureClosingHead)), 2)),
      ...(bobbyHead > 0 && bobbyRate !== null ? { bobbyCalves: { head: bobbyHead, rate: bobbyRate } } : {}),
    },
  };
}

// Posting -------------------------------------------------------------------------

type AccountIds = { asset: AccountRef; currentAsset: AccountRef | null; valueChange: AccountRef; revaluation: AccountRef };
type AccountRef = { code: string; name: string };

async function postingAccounts(tx: OrgTx, target: "profit_and_loss" | "reserve", problems: string[]): Promise<AccountIds | null> {
  const settings = await getLivestockSettings(tx);
  const revaluation = target === "reserve" ? settings.accounts.reserve : settings.accounts.revaluation;
  const missing: string[] = [];
  if (!settings.accounts.asset) missing.push("livestock on hand");
  if (!settings.accounts.valueChange) missing.push("change in value");
  if (!revaluation) missing.push(target === "reserve" ? "revaluation reserve" : "herd scheme revaluation");
  if (missing.length) {
    problems.push(`Choose the ${missing.join(", ")} account${missing.length > 1 ? "s" : ""} in Livestock › Settings.`);
    return null;
  }
  if (settings.currentClasses.length > 0 && !settings.accounts.currentAsset) {
    problems.push("Choose the livestock on hand (current) account in Livestock › Settings.");
    return null;
  }
  return { asset: settings.accounts.asset!, currentAsset: settings.accounts.currentAsset, valueChange: settings.accounts.valueChange!, revaluation: revaluation! };
}

function journalLines(workings: Workings, accounts: AccountIds): JournalPreviewLine[] {
  const lines: JournalPreviewLine[] = [];
  const push = (account: AccountRef, description: string, amount: Decimal) => {
    if (isZero(amount)) return;
    const value = money(isNegative(amount) ? neg(amount) : amount);
    lines.push({
      accountCode: account.code,
      accountName: account.name,
      description,
      debit: isNegative(amount) ? "0.00" : value,
      credit: isNegative(amount) ? value : "0.00",
    });
  };
  for (const kind of workings.kinds) {
    // Debits positive: the asset moves from last year's closing to this year's.
    push(accounts.asset, `${kind.kindName}: livestock on hand`, sub(dec(kind.closingValue), dec(kind.openingValue)));
    push(accounts.revaluation, `${kind.kindName}: herd scheme revaluation (non-taxable)`, neg(dec(kind.revaluation)));
    push(accounts.valueChange, `${kind.kindName}: change in value`, neg(dec(kind.valueChange)));
  }
  // LV27: the current classes' value moves to (or back from) the current account.
  if (workings.current && accounts.currentAsset && !isZero(dec(workings.current.transfer))) {
    const transfer = dec(workings.current.transfer);
    push(accounts.currentAsset, "Livestock held for sale (current)", transfer);
    push(accounts.asset, "Livestock held for sale (current)", neg(transfer));
  }
  return lines;
}

/** The closing value of the current classes (LV27): their classes' value and any high-priced animals in them. */
function currentClosing(workings: Workings, classes: readonly string[]): Decimal {
  const set = new Set(classes);
  let total = ZERO_DECIMAL;
  for (const kind of workings.kinds) {
    for (const entry of kind.classes) if (set.has(classKey(kind.kind, entry.classCode))) total = add(total, dec(entry.closingValue));
    for (const animal of kind.highPriced ?? []) if (animal.status === "high_priced" && set.has(classKey(kind.kind, animal.classCode))) total = add(total, dec(animal.closingValue));
  }
  return total;
}

/** LV28: under general purpose reporting, the tax values aren't NZ IAS 41's measurement. */
const GENERAL_PURPOSE_NOTICE =
  "These are tax values (herd scheme and national standard cost). For general purpose financial statements, NZ IAS 41 measures livestock at fair value less costs to sell, with changes in profit or loss: your accountant adjusts for any difference. Tohyee doesn't work out fair value.";

async function ledgerBalance(tx: OrgTx, accountCode: string, asAt: string): Promise<string> {
  const row = await tx.query<{ balance: string }>(
    `select coalesce(sum(l.debit_amount - l.credit_amount), 0)::text as balance
       from ledger_journal_lines l join ledger_journals j on j.id = l.journal_id join accounts a on a.id = l.account_id
      where lower(a.code) = lower($1) and j.posting_date <= $2`,
    [accountCode, asAt],
  );
  return money(dec(row.rows[0].balance));
}

/** What the valuation for a year end would be, what it would post, and anything stopping it (LV4-LV12). */
export async function previewValuation(tx: OrgTx, input: { yearEnd: unknown }): Promise<ValuationPreview> {
  const settings = await requireLivestock(tx);
  const yearEnd = requireYearEnd(settings, input.yearEnd);
  const approved = await valuationRow(tx, "year_end = $1 and status = 'approved'", [yearEnd]);
  if (approved) {
    const accounts = await postingAccounts(tx, approved.revaluationTarget, []);
    return {
      workings: approved.workings,
      revaluationTarget: approved.revaluationTarget,
      notices: settings.reportingBasis === "general_purpose" ? [GENERAL_PURPOSE_NOTICE] : [],
      journal: accounts ? journalLines(approved.workings, accounts) : [],
      problems: [],
      ledgerOpening: null,
      approved,
    };
  }
  const { workings, problems, openingTotal, openingKnown } = await workOut(tx, yearEnd);
  const accounts = await postingAccounts(tx, settings.revaluationTarget, problems);
  let ledgerOpening: string | null = null;
  if (accounts) {
    // LV4's value bridge: the books carry last year's closing exactly, so this year's journal lands on this year's closing.
    // With current classes (LV27), across both accounts.
    const currentBalance = accounts.currentAsset ? await ledgerBalance(tx, accounts.currentAsset.code, yearEnd) : "0.00";
    ledgerOpening = money(add(dec(await ledgerBalance(tx, accounts.asset.code, yearEnd)), dec(currentBalance)));
    if (accounts.currentAsset) {
      const closing = currentClosing(workings, settings.currentClasses);
      workings.current = { classes: [...settings.currentClasses], closingValue: money(closing), transfer: money(sub(closing, dec(currentBalance))) };
    }
    if (openingKnown && cmp(dec(ledgerOpening), dec(openingTotal)) !== 0) {
      problems.push(
        `${accounts.currentAsset ? `Accounts ${accounts.asset.code} and ${accounts.currentAsset.code} show` : `Account ${accounts.asset.code} ${accounts.asset.name} shows`} ${ledgerOpening} at ${yearEnd}, but the livestock opening value is ${openingTotal}. Post the opening balance (or correct it) first, so the closing value ties to the balance sheet.`,
      );
    }
  }
  const later = await tx.query<{ year_end: string }>("select year_end::text from livestock_valuations where year_end > $1 and status = 'approved' limit 1", [yearEnd]);
  if (later.rows[0]) problems.push(`The valuation for the year to ${later.rows[0].year_end} is approved; replace it first.`);
  return {
    workings,
    revaluationTarget: settings.revaluationTarget,
    notices: settings.reportingBasis === "general_purpose" ? [GENERAL_PURPOSE_NOTICE] : [],
    journal: accounts ? journalLines(workings, accounts) : [],
    problems,
    ledgerOpening,
    approved: null,
  };
}

/** Approves the valuation and posts its journal at the year end, once (LV4, LV9). Admins. */
export async function approveValuation(tx: OrgTx, input: { yearEnd: unknown; source?: unknown; idempotencyKey: unknown }): Promise<{ created: boolean; valuation: Valuation }> {
  const settings = await requireLivestock(tx);
  const source = optionalSource(input.source);
  const idempotencyKey = requireIdempotencyKey(input.idempotencyKey);
  const yearEnd = requireYearEnd(settings, input.yearEnd);
  const hash = requestHash("livestock_valuation", { yearEnd });
  const replay = async () => {
    const earlier = await tx.query<{ id: string; request_hash: string }>(
      "select id::text, request_hash from livestock_valuations where command_source = $1 and idempotency_key = $2",
      [source, idempotencyKey],
    );
    if (!earlier.rows[0]) return null;
    assertSameRequest(earlier.rows[0].request_hash, hash, "livestock valuation");
    return { created: false, valuation: (await valuationRow(tx, "id = $1", [earlier.rows[0].id]))! };
  };
  const earlier = await replay();
  if (earlier) return earlier;
  await tx.query("select 1 from livestock_settings where id = true for update");
  const meanwhile = await replay();
  if (meanwhile) return meanwhile;
  if (await valuationRow(tx, "year_end = $1 and status = 'approved'", [yearEnd])) {
    throw new ConflictError(`The valuation for the year to ${yearEnd} is already approved.`);
  }
  const preview = await previewValuation(tx, { yearEnd });
  if (preview.problems.length > 0) throw new ValidationError(`The valuation can't be approved yet: ${preview.problems.join(" ")}`);
  await assertPostingDateAllowed(tx, yearEnd);
  const { workings } = preview;
  const next = await tx.query<{ id: string }>("select nextval(pg_get_serial_sequence('livestock_valuations', 'id'))::text as id");
  const id = next.rows[0].id;
  let journalId: string | null = null;
  if (preview.journal.length > 0) {
    const posted = await postJournalBody(
      tx,
      "livestock_valuation:approve",
      id,
      parseJournalBody(tx, {
        postingDate: yearEnd,
        reference: `LIVESTOCK-${yearEnd}`,
        description: `Livestock valuation for the year to ${yearEnd} (${workings.incomeYear} income year)`,
        lines: preview.journal.map((line) => ({ accountCode: line.accountCode, debitAmount: line.debit, creditAmount: line.credit, description: line.description })),
      }),
      { origin: "livestock_valuation" },
    );
    journalId = posted.journal.id;
  }
  const totals = workings.totals;
  await tx.query(
    `insert into livestock_valuations (id, command_source, idempotency_key, request_hash, year_end, income_year, revaluation_target, workings,
       opening_value, revaluation, closing_value, value_change, sales, purchases, taxable_profit, journal_id, approved_by_user_id, approved_by_email)
     values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::numeric, $10::numeric, $11::numeric, $12::numeric, $13::numeric, $14::numeric, $15::numeric, $16, $17, $18)`,
    [
      id,
      source,
      idempotencyKey,
      hash,
      yearEnd,
      workings.incomeYear,
      preview.revaluationTarget,
      JSON.stringify(workings),
      totals.openingValue,
      totals.revaluation,
      totals.closingValue,
      totals.valueChange,
      totals.sales,
      totals.purchases,
      totals.taxableProfit,
      journalId,
      tx.actor.userId,
      tx.actor.email,
    ],
  );
  await writeAuditEvent(tx, {
    eventType: "livestock.valuation_approved",
    entityType: "livestock_valuation",
    entityId: id,
    details: { yearEnd, incomeYear: workings.incomeYear, closingValue: totals.closingValue, taxableProfit: totals.taxableProfit, journalId },
  });
  return { created: true, valuation: (await valuationRow(tx, "id = $1", [id]))! };
}

/**
 * Replaces an approved valuation (LV9): its journal is reversed (never
 * edited) and the year can change and be approved again. Refused once a
 * later year's valuation is approved, or in a locked period.
 */
export async function replaceValuation(tx: OrgTx, input: { yearEnd: unknown; reason: unknown }): Promise<Valuation> {
  const settings = await requireLivestock(tx);
  const yearEnd = requireYearEnd(settings, input.yearEnd);
  const reason = requireString(input.reason, "A reason", { maxLength: 500 });
  await tx.query("select 1 from livestock_settings where id = true for update");
  const valuation = await valuationRow(tx, "year_end = $1 and status = 'approved'", [yearEnd]);
  if (!valuation) throw new NotFoundError(`There's no approved valuation for the year to ${yearEnd}.`);
  const later = await tx.query("select 1 from livestock_valuations where year_end > $1 and status = 'approved'", [yearEnd]);
  if (later.rowCount) throw new ConflictError("A later year's valuation is approved. Replace that first.");
  let reversalJournalId: string | null = null;
  if (valuation.journalId) {
    const original = await getJournal(tx, valuation.journalId);
    const posted = await postJournalBody(
      tx,
      "livestock_valuation:replace",
      valuation.id,
      parseJournalBody(tx, {
        postingDate: yearEnd,
        reference: `VOID-${original.reference}`.slice(0, 100),
        description: `Livestock valuation for the year to ${yearEnd} replaced: ${reason}`.slice(0, 500),
        lines: original.lines.map((line) => ({ accountCode: line.accountCode, debitAmount: line.creditAmount, creditAmount: line.debitAmount, description: line.description })),
      }),
      { origin: "livestock_valuation", relatedJournalId: original.id, correctionKind: "reversal" },
    );
    reversalJournalId = posted.journal.id;
  } else {
    await assertPostingDateAllowed(tx, yearEnd);
  }
  await tx.query(
    "update livestock_valuations set status = 'replaced', replace_reason = $2, reversal_journal_id = $3, replaced_by_email = $4, replaced_at = now() where id = $1",
    [valuation.id, reason, reversalJournalId, tx.actor.email],
  );
  await writeAuditEvent(tx, { eventType: "livestock.valuation_replaced", entityType: "livestock_valuation", entityId: valuation.id, details: { yearEnd, reason, reversalJournalId } });
  return (await valuationRow(tx, "id = $1", [valuation.id]))!;
}

export async function listValuations(tx: OrgTx): Promise<Array<Omit<Valuation, "workings"> & { closingValue: string; taxableProfit: string }>> {
  const rows = await tx.query<{ id: string }>("select id::text from livestock_valuations order by year_end desc, livestock_valuations.id desc");
  const result = [];
  for (const row of rows.rows) {
    const valuation = (await valuationRow(tx, "id = $1", [row.id]))!;
    const { workings, ...rest } = valuation;
    result.push({ ...rest, closingValue: workings.totals.closingValue, taxableProfit: workings.totals.taxableProfit });
  }
  return result;
}
