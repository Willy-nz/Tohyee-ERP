import { writeAuditEvent } from "@/lib/audit";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { assertSameRequest, requestHash } from "@/lib/idempotency";
import { add, cmp, dec, parseDecimalInput, ZERO_DECIMAL } from "@/lib/money/decimal";
import {
  INTEREST_EXEMPTIONS,
  type InterestExemption,
  NOT_CLOSE_COMPANY,
  PROPERTY_USE_REFUSALS,
  PROPERTY_USES,
  RENTAL_BASES,
  RENTAL_LINE_KINDS,
  type RentalBasis,
  type RentalLineKind,
  SALE_TAXES,
  type SaleTax,
} from "@/lib/tax/income/residential-rental";
import { getIncomeTaxSettings } from "@/lib/tax/income/settings";
import { requireIncomeYear, requireVersion } from "@/lib/tax/income/years";
import { optionalId, requireArray, requireId, requireIdempotencyKey, requireOneOf, requireString } from "@/lib/validation";

/*
 * Residential rental properties and which books figures are theirs, by income
 * year (ITX78-ITX82). Owners and admins only (the API checks). Nothing posts.
 */

export type RentalLine = { accountId: string; kind: RentalLineKind; percent: string | null; amount: string | null };
export type RentalYearSetup = { incomeYear: number; interestDeductible: string | null; lines: RentalLine[] };
export type RentalProperty = {
  id: string;
  name: string;
  firstIncomeYear: number;
  basis: RentalBasis;
  /** An individual property that joined the portfolio, from this year. */
  portfolioFromYear: number | null;
  openingExcess: string;
  openingTransferred: string;
  interestExemption: InterestExemption;
  sale: { incomeYear: number; tax: SaleTax; profit: string } | null;
  transferToPropertyId: string | null;
  /** Oldest first; each applies until the next. */
  years: RentalYearSetup[];
  assetIds: string[];
  version: number;
  updatedByEmail: string | null;
};

type Row = {
  id: string;
  request_hash: string;
  name: string;
  first_income_year: number;
  basis: RentalBasis;
  portfolio_from_year: number | null;
  opening_excess: string;
  opening_transferred: string;
  interest_exemption: InterestExemption;
  sold_income_year: number | null;
  sale_tax: SaleTax | null;
  sale_profit: string;
  transfer_to_property_id: string | null;
  years: RentalYearSetup[];
  asset_ids: string[];
  version: number;
  updated_by_email: string | null;
};

const SELECT = `select p.id::text, p.request_hash, p.name, p.first_income_year, p.basis, p.portfolio_from_year, p.opening_excess::text, p.opening_transferred::text, p.interest_exemption,
       p.sold_income_year, p.sale_tax, p.sale_profit::text, p.transfer_to_property_id::text, p.version, p.updated_by_email,
       (select coalesce(json_agg(json_build_object('incomeYear', y.income_year, 'interestDeductible', y.interest_deductible::text, 'lines',
                 (select coalesce(json_agg(json_build_object('accountId', l.account_id::text, 'kind', l.kind, 'percent', l.percent::text, 'amount', l.amount::text) order by l.account_id), '[]'::json)
                    from rental_property_lines l where l.property_id = y.property_id and l.income_year = y.income_year)) order by y.income_year), '[]'::json)
          from rental_property_years y where y.property_id = p.id) as years,
       (select coalesce(json_agg(a.asset_id::text order by a.asset_id), '[]'::json) from rental_property_assets a where a.property_id = p.id) as asset_ids
  from rental_properties p`;

function toProperty(row: Row): RentalProperty {
  return {
    id: row.id,
    name: row.name,
    firstIncomeYear: row.first_income_year,
    basis: row.basis,
    portfolioFromYear: row.portfolio_from_year,
    openingExcess: row.opening_excess,
    openingTransferred: row.opening_transferred,
    interestExemption: row.interest_exemption,
    sale: row.sold_income_year === null ? null : { incomeYear: row.sold_income_year, tax: row.sale_tax!, profit: row.sale_profit },
    transferToPropertyId: row.transfer_to_property_id,
    years: row.years,
    assetIds: row.asset_ids,
    version: row.version,
    updatedByEmail: row.updated_by_email,
  };
}

export async function listRentalProperties(tx: OrgTx): Promise<RentalProperty[]> {
  return (await tx.query<Row>(`${SELECT} order by p.name, p.id`)).rows.map(toProperty);
}

/** The set-up that applies to an income year: its own, or the latest before it. */
export function setupFor(property: RentalProperty, incomeYear: number): RentalYearSetup | null {
  return property.years.filter((entry) => entry.incomeYear <= incomeYear).at(-1) ?? null;
}

type Input = Record<string, unknown>;
type Checked = {
  name: string;
  basis: RentalBasis;
  openingExcess: string;
  openingTransferred: string;
  interestExemption: InterestExemption;
  sale: { tax: SaleTax; profit: string } | null;
  transferToPropertyId: string | null;
  interestDeductible: string | null;
  lines: RentalLine[];
  assetIds: string[];
};

const money = (input: unknown, field: string) => (input == null || input === "" ? "0" : parseDecimalInput(input, field, { maxScale: 2, allowZero: true }));
const object = (input: unknown): Input => (typeof input === "object" && input !== null && !Array.isArray(input) ? (input as Input) : {});

async function check(tx: OrgTx, input: Input, incomeYear: number, propertyId: string | null): Promise<Checked> {
  const name = requireString(input.name, "name", { maxLength: 100 });
  const basis = requireOneOf(input.basis ?? "portfolio", "basis", RENTAL_BASES);
  const openingExcess = money(input.openingExcess, "openingExcess");
  const openingTransferred = money(input.openingTransferred, "openingTransferred");
  if (cmp(dec(openingTransferred), dec(openingExcess)) > 0) throw new ValidationError("The part transferred from another property can't be more than the excess deductions brought forward.");
  const interestExemption = requireOneOf(input.interestExemption ?? "none", "interestExemption", INTEREST_EXEMPTIONS);
  let sale: Checked["sale"] = null;
  if (input.sale != null) {
    const given = object(input.sale);
    const tax = requireOneOf(given.tax, "sale.tax", SALE_TAXES);
    const profit = money(given.profit, "sale.profit");
    if (tax === "not_taxable" && cmp(dec(profit), ZERO_DECIMAL) > 0) throw new ValidationError("A sale that isn't taxable has no taxable profit. Choose which rule taxes it, or leave the profit out.");
    sale = { tax, profit };
  }
  const transferToPropertyId = sale ? optionalId(input.transferToPropertyId, "transferToPropertyId") : null;
  if (transferToPropertyId !== null && transferToPropertyId === propertyId) throw new ValidationError("Choose another property for the excess deductions to go to.");
  const interestDeductible = input.interestDeductible == null || input.interestDeductible === "" ? null : money(input.interestDeductible, "interestDeductible");
  const lines = requireArray(input.lines ?? [], "lines", 100).map((entry, index): RentalLine => {
    const line = object(entry);
    const label = `Line ${index + 1}`;
    const amount = line.amount == null || line.amount === "" ? null : money(line.amount, `${label}'s amount`);
    const percent = amount !== null ? null : line.percent == null || line.percent === "" ? "100" : parseDecimalInput(line.percent, `${label}'s percent`, { maxScale: 2 });
    if (percent !== null && cmp(dec(percent), dec("100")) > 0) throw new ValidationError(`${label}'s percent can be at most 100.`);
    return { accountId: requireId(line.accountId, `${label}'s accountId`), kind: requireOneOf(line.kind, `${label}'s kind`, RENTAL_LINE_KINDS), percent, amount };
  });
  if (new Set(lines.map((line) => line.accountId)).size !== lines.length) throw new ValidationError("Each account can be on a property once. Add its amounts together.");
  const accounts = await tx.query<{ id: string; code: string; name: string; account_class: string }>("select id::text, code, name, account_class from accounts where id = any($1::bigint[])", [lines.map((line) => line.accountId)]);
  const others = (await listRentalProperties(tx)).filter((property) => property.id !== propertyId && property.firstIncomeYear <= incomeYear && (!property.sale || property.sale.incomeYear >= incomeYear));
  for (const line of lines) {
    const account = accounts.rows.find((entry) => entry.id === line.accountId);
    if (!account) throw new NotFoundError("Account not found.");
    const income = line.kind === "rent" || line.kind === "other_income";
    if (account.account_class !== (income ? "revenue" : "expense")) throw new ValidationError(`${account.code} ${account.name} isn't an ${income ? "income" : "expense"} account.`);
    const shared = others.flatMap((property) => setupFor(property, incomeYear)?.lines ?? []).filter((entry) => entry.accountId === line.accountId && entry.percent !== null);
    const total = shared.reduce((sum, entry) => add(sum, dec(entry.percent!)), dec(line.percent ?? "0"));
    if (cmp(total, dec("100")) > 0) throw new ValidationError(`${account.code} ${account.name} would be more than 100% allocated to rental properties.`);
  }
  const assetIds = [...new Set(requireArray(input.assetIds ?? [], "assetIds", 200).map((id) => requireId(id, "assetId")))];
  const assets = await tx.query<{ asset_id: string; property_id: string | null }>("select x.asset_id::text, r.property_id::text from fixed_asset_tax_details x left join rental_property_assets r on r.asset_id = x.asset_id where x.asset_id = any($1::bigint[])", [assetIds]);
  if (assets.rows.length !== assetIds.length) throw new ValidationError("Give an asset its tax details under Tax depreciation before adding it to a property.");
  if (assets.rows.some((row) => row.property_id !== null && row.property_id !== propertyId)) throw new ValidationError("One of those assets already belongs to another property.");
  return { name, basis, openingExcess, openingTransferred, interestExemption, sale, transferToPropertyId, interestDeductible, lines, assetIds };
}

async function saveSetup(tx: OrgTx, propertyId: string, incomeYear: number, checked: Checked): Promise<void> {
  await tx.query("insert into rental_property_years (property_id, income_year, interest_deductible) values ($1, $2, $3::numeric) on conflict (property_id, income_year) do update set interest_deductible = excluded.interest_deductible", [propertyId, incomeYear, checked.interestDeductible]);
  await tx.query("delete from rental_property_lines where property_id = $1 and income_year = $2", [propertyId, incomeYear]);
  for (const line of checked.lines) {
    await tx.query("insert into rental_property_lines (property_id, income_year, account_id, kind, percent, amount) values ($1, $2, $3, $4, $5::numeric, $6::numeric)", [propertyId, incomeYear, line.accountId, line.kind, line.percent, line.amount]);
  }
  await tx.query("delete from rental_property_assets where property_id = $1 and not (asset_id = any($2::bigint[]))", [propertyId, checked.assetIds]);
  await tx.query("insert into rental_property_assets (asset_id, property_id) select unnest($2::bigint[]), $1 on conflict (asset_id) do nothing", [propertyId, checked.assetIds]);
}

async function load(tx: OrgTx, id: string): Promise<RentalProperty> {
  const row = (await tx.query<Row>(`${SELECT} where p.id = $1`, [id])).rows[0];
  if (!row) throw new NotFoundError("Rental property not found.");
  return toProperty(row);
}

/** Adds a residential rental, worked out from `incomeYear` on. Refuses property outside the rules, saying why. */
export async function addRentalProperty(tx: OrgTx, input: Input): Promise<{ created: boolean; property: RentalProperty }> {
  const idempotencyKey = requireIdempotencyKey(input.idempotencyKey);
  const incomeYear = requireIncomeYear(input.incomeYear);
  const use = requireOneOf(input.use, "use", PROPERTY_USES);
  if (use !== "residential_rental") throw new ValidationError(PROPERTY_USE_REFUSALS[use]);
  const { taxpayerType } = await getIncomeTaxSettings(tx);
  if (!taxpayerType) throw new ValidationError("Choose the taxpayer under Tax settings first.");
  if (taxpayerType === "company" && input.closeCompany !== true) throw new ValidationError(NOT_CLOSE_COMPANY);
  const hash = requestHash("rental_property", { ...input, idempotencyKey: undefined });
  const existing = await tx.query<{ id: string; request_hash: string }>("select id::text, request_hash from rental_properties where idempotency_key = $1", [idempotencyKey]);
  if (existing.rows[0]) {
    assertSameRequest(existing.rows[0].request_hash, hash, "rental property");
    return { created: false, property: await load(tx, existing.rows[0].id) };
  }
  const checked = await check(tx, input, incomeYear, null);
  const inserted = await tx.query<{ id: string }>(
    `insert into rental_properties (idempotency_key, request_hash, name, first_income_year, basis, opening_excess, opening_transferred, interest_exemption, sold_income_year, sale_tax, sale_profit, transfer_to_property_id, updated_by_email)
     values ($1, $2, $3, $4, $5, $6::numeric, $7::numeric, $8, $9, $10, $11::numeric, $12, $13) returning id::text`,
    [idempotencyKey, hash, checked.name, incomeYear, checked.basis, checked.openingExcess, checked.openingTransferred, checked.interestExemption, checked.sale ? incomeYear : null, checked.sale?.tax ?? null, checked.sale?.profit ?? "0", checked.transferToPropertyId, tx.actor.email],
  );
  const id = inserted.rows[0].id;
  await saveSetup(tx, id, incomeYear, checked);
  await writeAuditEvent(tx, { eventType: "income_tax.rental_added", entityType: "rental_property", entityId: id, details: { incomeYear, ...(taxpayerType === "company" ? { closeCompany: true } : {}), ...checked } });
  return { created: true, property: await load(tx, id) };
}

/** Changes a property from `incomeYear` on: earlier years keep their set-up. */
export async function updateRentalProperty(tx: OrgTx, idInput: unknown, input: Input): Promise<RentalProperty> {
  const id = requireId(idInput, "propertyId");
  const incomeYear = requireIncomeYear(input.incomeYear);
  const version = requireVersion(input.version);
  await tx.query("select 1 from rental_properties where id = $1 for update", [id]);
  const before = await load(tx, id);
  if (before.version !== version) throw new ConflictError(`Someone else changed ${before.name}. Reload and try again.`);
  if (incomeYear < before.firstIncomeYear) throw new ValidationError(`${before.name} is worked out from the ${before.firstIncomeYear} income year. To start earlier, remove it and add it to the earlier year.`);
  if (before.sale && before.sale.incomeYear < incomeYear) throw new ValidationError(`${before.name} was sold in the ${before.sale.incomeYear} income year. Change it there.`);
  const asked = await check(tx, input, incomeYear, id);
  // A sale in a later year stays: it's changed from its own year.
  const laterSale = before.sale && before.sale.incomeYear > incomeYear ? before.sale : null;
  if (laterSale && asked.sale) throw new ValidationError(`${before.name} was sold in the ${laterSale.incomeYear} income year. Change it there.`);
  const checked = laterSale ? { ...asked, sale: { tax: laterSale.tax, profit: laterSale.profit }, transferToPropertyId: before.transferToPropertyId } : asked;
  const soldYear = laterSale ? laterSale.incomeYear : incomeYear;
  const current: RentalBasis = before.basis === "portfolio" || (before.portfolioFromYear !== null && before.portfolioFromYear <= incomeYear) ? "portfolio" : "individual";
  if (current === "portfolio" && checked.basis === "individual") throw new ValidationError("A property on the portfolio basis can't go back to the individual basis (IRD).");
  const joins = current === "individual" && checked.basis === "portfolio";
  await tx.query(
    `update rental_properties set name = $2, portfolio_from_year = $3, opening_excess = $4::numeric, opening_transferred = $5::numeric, interest_exemption = $6,
       sold_income_year = $7, sale_tax = $8, sale_profit = $9::numeric, transfer_to_property_id = $10, version = version + 1, updated_by_email = $11, updated_at = now() where id = $1`,
    [id, checked.name, joins ? incomeYear : before.portfolioFromYear, checked.openingExcess, checked.openingTransferred, checked.interestExemption, checked.sale ? soldYear : null, checked.sale?.tax ?? null, checked.sale?.profit ?? "0", checked.transferToPropertyId, tx.actor.email],
  );
  await saveSetup(tx, id, incomeYear, checked);
  await writeAuditEvent(tx, { eventType: "income_tax.rental_changed", entityType: "rental_property", entityId: id, details: { incomeYear, from: { ...before, years: setupFor(before, incomeYear) }, to: checked } });
  return load(tx, id);
}

export async function removeRentalProperty(tx: OrgTx, idInput: unknown): Promise<void> {
  const id = requireId(idInput, "propertyId");
  const before = await load(tx, id);
  await tx.query("delete from rental_properties where id = $1", [id]);
  await writeAuditEvent(tx, { eventType: "income_tax.rental_removed", entityType: "rental_property", entityId: id, details: { ...before } });
}
