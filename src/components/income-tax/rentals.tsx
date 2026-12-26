"use client";

import { type FormEvent,useState } from "react";
import { Money } from "@/components/books";
import { useApiData } from "@/components/hooks";
import { Button,Card,Field,Notice,ui } from "@/components/ui";
import { api,errorMessage,newIdempotencyKey } from "@/lib/client/api";
import type { RentalProperty } from "@/lib/tax/income/rentals";
import {
  INTEREST_EXEMPTION_LABELS,
  INTEREST_EXEMPTIONS,
  type InterestExemption,
  interestLimited,
  NOT_CLOSE_COMPANY,
  PROPERTY_USE_LABELS,
  PROPERTY_USE_REFUSALS,
  PROPERTY_USES,
  type PropertyUse,
  RENTAL_BOX_LABELS,
  RENTAL_BOXES,
  RENTAL_LINE_KIND_LABELS,
  type RentalBasis,
  type RentalLineKind,
  SALE_TAX_LABELS,
  SALE_TAXES,
  type SaleTax,
} from "@/lib/tax/income/residential-rental";
import type { AccountTreatment } from "@/lib/tax/income/treatments";
import { Status,Supported } from "@/components/income-tax/shared";

type LineForm = { accountId: string; kind: RentalLineKind; by: "percent" | "amount"; value: string };
const NEW_LINE: LineForm = { accountId: "", kind: "rent", by: "percent", value: "100" };

function isSome(value: string): boolean {
  return /[1-9]/.test(value);
}

function currentBasis(property: RentalProperty, year: number): RentalBasis {
  return property.basis === "portfolio" || (property.portfolioFromYear !== null && property.portfolioFromYear <= year) ? "portfolio" : "individual";
}

/** Adds a rental property, or changes one from the income year on screen (ITX78-ITX82). */
export function RentalForm({ organisationId, report, property, onDone, onCancel }: { organisationId: string; report: Supported; property: RentalProperty | null; onDone: () => void; onCancel: () => void }) {
  const year = report.incomeYear;
  const setup = property?.years.filter((entry) => entry.incomeYear <= year).at(-1) ?? null;
  const ownYear = setup?.incomeYear === year;
  const loaded = useApiData<{ treatments: AccountTreatment[] }>("/api/income-tax/treatments", { organisationId, incomeYear: year });
  const accounts = (loaded.data?.treatments ?? []).filter((account) => account.isActive || setup?.lines.some((line) => line.accountId === account.accountId));
  const [key] = useState(() => newIdempotencyKey("rental"));
  const [use, setUse] = useState<PropertyUse>("residential_rental");
  const [close, setClose] = useState("");
  const [name, setName] = useState(property?.name ?? "");
  const [basis, setBasis] = useState<RentalBasis>(property ? currentBasis(property, year) : "portfolio");
  const [lines, setLines] = useState<LineForm[]>(setup?.lines.map((line) => ({ accountId: line.accountId, kind: line.kind, by: line.percent !== null ? "percent" : "amount", value: line.percent ?? (ownYear ? line.amount! : "") })) ?? [NEW_LINE, { ...NEW_LINE, kind: "cost" }]);
  const [exemption, setExemption] = useState<InterestExemption>(property?.interestExemption ?? "none");
  const [interest, setInterest] = useState(ownYear ? (setup?.interestDeductible ?? "") : "");
  const [opening, setOpening] = useState(property?.openingExcess ?? "0.00");
  const [transferred, setTransferred] = useState(property?.openingTransferred ?? "0.00");
  const [assetIds, setAssetIds] = useState<string[]>(property?.assetIds ?? []);
  const [sold, setSold] = useState(property?.sale?.incomeYear === year);
  const [saleTax, setSaleTax] = useState<SaleTax>(property?.sale?.tax ?? "not_taxable");
  const [profit, setProfit] = useState(property?.sale?.profit ?? "0.00");
  const [transferTo, setTransferTo] = useState(property?.transferToPropertyId ?? "");
  const [status, setStatus] = useState<Status>(null);
  const limited = interestLimited(report.start);
  const company = report.settings.taxpayerType === "company";
  const firstYear = !property || property.firstIncomeYear === year;
  const assets = report.taxAssets.filter((asset) => asset.details && !report.rentalProperties.some((entry) => entry.id !== property?.id && entry.assetIds.includes(asset.assetId)));
  const others = report.rentalProperties.filter((entry) => entry.id !== property?.id && !entry.sale);
  const refusal = property ? null : use !== "residential_rental" ? PROPERTY_USE_REFUSALS[use] : company && close === "no" ? NOT_CLOSE_COMPANY : null;
  const setLine = (index: number, change: Partial<LineForm>) => setLines((current) => current.map((line, at) => (at === index ? { ...line, ...change } : line)));

  async function save(event: FormEvent) {
    event.preventDefault();
    const body = {
      organisationId,
      incomeYear: year,
      name,
      basis,
      lines: lines.filter((line) => line.accountId).map((line) => ({ accountId: line.accountId, kind: line.kind, [line.by]: line.value })),
      interestExemption: exemption,
      interestDeductible: interest,
      openingExcess: opening,
      openingTransferred: isSome(opening) ? transferred : "0",
      assetIds,
      sale: sold ? { tax: saleTax, profit: saleTax === "not_taxable" ? "0" : profit } : null,
      transferToPropertyId: sold && transferTo ? transferTo : null,
    };
    try {
      if (property) await api(`/api/income-tax/rentals/${property.id}`, { method: "PUT", body: { ...body, version: property.version } });
      else await api("/api/income-tax/rentals", { method: "POST", body: { ...body, idempotencyKey: key, use, ...(company ? { closeCompany: close === "yes" } : {}) } });
      onDone();
    } catch (error) {
      setStatus({ tone: "error", text: errorMessage(error) });
    }
  }

  return (
    <form onSubmit={save}>
      <div className={ui.grid}>
        <Field label="Property">
          <input value={name} maxLength={100} placeholder="12 Example Street" onChange={(event) => setName(event.target.value)} required />
        </Field>
        {property ? null : (
          <Field label="What is it?">
            <select value={use} onChange={(event) => setUse(event.target.value as PropertyUse)}>
              {PROPERTY_USES.map((value) => (
                <option key={value} value={value}>
                  {PROPERTY_USE_LABELS[value]}
                </option>
              ))}
            </select>
          </Field>
        )}
        {property || !company ? null : (
          <Field label="Is this a close company?" hint="5 or fewer people hold more than half of it.">
            <select value={close} onChange={(event) => setClose(event.target.value)} required>
              <option value="">Choose…</option>
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select>
          </Field>
        )}
        {property && currentBasis(property, year) === "portfolio" ? null : (
          <Field label="Losses" hint="On its own only if it shares no income or costs, such as a loan, with another property. It can join the others later, but not go back.">
            <select value={basis} onChange={(event) => setBasis(event.target.value as RentalBasis)}>
              <option value="portfolio">Shared with your other rentals (portfolio)</option>
              <option value="individual">Kept on its own (individual)</option>
            </select>
          </Field>
        )}
      </div>
      {refusal ? (
        <Notice tone="warning">{refusal}</Notice>
      ) : (
        <>
          <div className={ui.tableWrap}>
            <table className={`${ui.table} ${ui.stackOnPhone}`}>
              <thead>
                <tr>
                  <th>Account</th>
                  <th>What it holds</th>
                  <th>How much is this property&apos;s</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {lines.map((line, index) => {
                  const side = line.kind === "rent" || line.kind === "other_income" ? "income" : "expense";
                  const kinds: RentalLineKind[] = side === "income" ? ["rent", "other_income"] : limited || line.kind === "interest" ? ["cost", "interest"] : ["cost"];
                  return (
                    <tr key={index}>
                      <td data-label="Account">
                        <select
                          aria-label={`Account ${index + 1}`}
                          value={line.accountId}
                          onChange={(event) => {
                            const chosen = accounts.find((account) => account.accountId === event.target.value);
                            setLine(index, { accountId: event.target.value, ...(chosen && chosen.side !== side ? { kind: chosen.side === "income" ? "rent" : "cost" } : {}) });
                          }}
                        >
                          <option value="">Choose…</option>
                          {(["income", "expense"] as const).map((group) => (
                            <optgroup key={group} label={group === "income" ? "Income" : "Expenses"}>
                              {accounts
                                .filter((account) => account.side === group)
                                .map((account) => (
                                  <option key={account.accountId} value={account.accountId}>
                                    {account.code} {account.name}
                                  </option>
                                ))}
                            </optgroup>
                          ))}
                        </select>
                      </td>
                      <td data-label="What it holds">
                        {kinds.length === 1 ? (
                          RENTAL_LINE_KIND_LABELS[line.kind]
                        ) : (
                        <select aria-label={`What account ${index + 1} holds`} value={line.kind} onChange={(event) => setLine(index, { kind: event.target.value as RentalLineKind })}>
                          {kinds.map((kind) => (
                            <option key={kind} value={kind}>
                              {RENTAL_LINE_KIND_LABELS[kind]}
                            </option>
                          ))}
                        </select>
                        )}
                      </td>
                      <td data-label="How much">
                        <input aria-label={`How much of account ${index + 1}`} inputMode="decimal" size={9} value={line.value} onChange={(event) => setLine(index, { value: event.target.value })} />{" "}
                        <select aria-label={`Percent or amount for account ${index + 1}`} value={line.by} onChange={(event) => setLine(index, { by: event.target.value as LineForm["by"], value: event.target.value === "percent" ? "100" : "" })}>
                          <option value="percent">% of it</option>
                          <option value="amount">$ this year</option>
                        </select>
                      </td>
                      <td>
                        <button type="button" className={ui.linkButton} onClick={() => setLines((current) => current.filter((_, at) => at !== index))}>
                          Remove
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className={ui.actions}>
            <Button size="small" variant="secondary" onClick={() => setLines((current) => [...current, { ...NEW_LINE, kind: "cost" }])}>
              Add account
            </Button>
          </div>
          <div className={ui.grid}>
            {limited ? (
              <>
                <Field label="Interest exemption" hint="Before 1 April 2025, 80% of residential interest was deductible unless exempt.">
                  <select value={exemption} onChange={(event) => setExemption(event.target.value as InterestExemption)}>
                    {INTEREST_EXEMPTIONS.map((value) => (
                      <option key={value} value={value}>
                        {INTEREST_EXEMPTION_LABELS[value]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Deductible interest" hint="Only if you've worked it out, such as for a part new build.">
                  <input inputMode="decimal" value={interest} onChange={(event) => setInterest(event.target.value)} />
                </Field>
              </>
            ) : null}
            {firstYear ? (
              <Field label="Excess deductions brought forward" hint={`From before the ${year} income year, on last year's return. For the portfolio, type it all on one property.`}>
                <input inputMode="decimal" value={opening} onChange={(event) => setOpening(event.target.value)} />
              </Field>
            ) : null}
            {firstYear && isSome(opening) ? (
              <Field label="Of that, moved from another property" hint="From a property whose sale wasn't taxable. It can never come off other income.">
                <input inputMode="decimal" value={transferred} onChange={(event) => setTransferred(event.target.value)} />
              </Field>
            ) : null}
          </div>
          {assets.length > 0 ? (
            <fieldset>
              <legend>Assets in it (their tax depreciation is its cost)</legend>
              {assets.map((asset) => (
                <label key={asset.assetId} className={ui.checkbox}>
                  <input type="checkbox" checked={assetIds.includes(asset.assetId)} onChange={(event) => setAssetIds((current) => (event.target.checked ? [...current, asset.assetId] : current.filter((id) => id !== asset.assetId)))} /> {asset.assetNumber} {asset.name}
                </label>
              ))}
            </fieldset>
          ) : null}
          <label className={ui.checkbox}>
            <input type="checkbox" checked={sold} onChange={(event) => setSold(event.target.checked)} /> Sold in the {year} income year
          </label>
          {sold ? (
            <div className={ui.grid}>
              <Field label="Tax on the sale">
                <select value={saleTax} onChange={(event) => setSaleTax(event.target.value as SaleTax)}>
                  {SALE_TAXES.map((value) => (
                    <option key={value} value={value}>
                      {SALE_TAX_LABELS[value]}
                    </option>
                  ))}
                </select>
              </Field>
              {saleTax === "not_taxable" ? null : (
                <Field label="Taxable profit" hint="After its cost, improvements and any interest denied earlier. It's added to income, so make sure the books' gain isn't taxed as well. 0.00 for a loss: Tohyee doesn't work out losses on land sales.">
                  <input inputMode="decimal" value={profit} onChange={(event) => setProfit(event.target.value)} />
                </Field>
              )}
              {others.length > 1 ? (
                <Field label="Unused deductions go to" hint="Those a sale doesn't release move to another rental.">
                  <select value={transferTo} onChange={(event) => setTransferTo(event.target.value)}>
                    <option value="">The portfolio</option>
                    {others.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.name}
                      </option>
                    ))}
                  </select>
                </Field>
              ) : null}
            </div>
          ) : null}
        </>
      )}
      <div className={ui.actions}>
        <Button type="submit" size="small" disabled={refusal !== null}>
          {property ? `Save from ${year} on` : "Add property"}
        </Button>
        <Button size="small" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
      {status ? <Notice tone={status.tone}>{status.text}</Notice> : null}
    </form>
  );
}

/** The year's rental properties and their ring-fenced figures. Only drawn once there's one (ITX78). */
export function RentalsCard({ organisationId, report, onSaved }: { organisationId: string; report: Supported; onSaved: () => void }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const year = report.incomeYear;
  const { rental } = report;
  const shown = report.rentalProperties.filter((property) => property.firstIncomeYear <= year && (!property.sale || property.sale.incomeYear >= year));
  async function remove(property: RentalProperty) {
    if (!window.confirm(`Remove ${property.name}? Its accounts count as ordinary ones again, in every income year.`)) return;
    try {
      await api(`/api/income-tax/rentals/${property.id}`, { method: "DELETE", query: { organisationId } });
      onSaved();
    } catch (failure) {
      setError(errorMessage(failure));
    }
  }
  return (
    <Card title="Residential rentals" actions={<Button size="small" variant="secondary" onClick={() => setEditing("new")}>Add a rental property</Button>}>
      {rental?.warnings.map((text) => (
        <Notice key={text} tone="warning">
          {text}
        </Notice>
      ))}
      {rental ? (
        <div className={ui.tableWrap}>
          <table className={`${ui.table} ${ui.stackOnPhone}`}>
            <thead>
              <tr>
                <th />
                <th className={ui.num}>Income</th>
                <th className={ui.num}>Deductions</th>
                <th className={ui.num}>Brought forward</th>
                <th className={ui.num}>Claimed</th>
                <th className={ui.num}>Taxable</th>
                <th className={ui.num}>Carried forward</th>
              </tr>
            </thead>
            <tbody>
              {rental.pools.map((pool) => (
                <tr key={pool.key}>
                  <td data-label="">{pool.name}</td>
                  <td data-label="Income" className={ui.num}><Money value={pool.income} /></td>
                  <td data-label="Deductions" className={ui.num}><Money value={pool.deductions} /></td>
                  <td data-label="Brought forward" className={ui.num}><Money value={pool.broughtForward} blankZero /></td>
                  <td data-label="Claimed" className={ui.num}><Money value={pool.claimed} /></td>
                  <td data-label="Taxable" className={ui.num}><Money value={pool.net} /></td>
                  <td data-label="Carried forward" className={ui.num}><Money value={pool.carriedForward} blankZero /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {rental && rental.carry.waiting !== "0.00" ? (
        <p>
          <Money value={rental.carry.waiting} /> of deductions wait for your next residential rental.
        </p>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {shown.map((property) =>
        editing === property.id ? (
          <RentalForm key={`${property.id}-${property.version}-${year}`} organisationId={organisationId} report={report} property={property} onDone={() => { setEditing(null); onSaved(); }} onCancel={() => setEditing(null)} />
        ) : (
          <p key={property.id}>
            {property.name}
            {property.sale ? <span className={ui.muted}> (sold)</span> : null}{" "}
            <button type="button" className={ui.linkButton} onClick={() => setEditing(property.id)}>
              Change
            </button>{" "}
            <button type="button" className={ui.linkButton} onClick={() => void remove(property)}>
              Remove
            </button>
          </p>
        ),
      )}
      {editing === "new" ? <RentalForm organisationId={organisationId} report={report} property={null} onDone={() => { setEditing(null); onSaved(); }} onCancel={() => setEditing(null)} /> : null}
    </Card>
  );
}

const QUESTION = { individual: "22", company: "19", trust: "15" } as const;
const RETURN = { individual: "IR3", company: "IR4", trust: "IR6" } as const;
const METHODS = { portfolio: "Portfolio", individual: "Individual", combination: "Combination" } as const;

/** The return's residential property question (IR3 22, IR4 19, IR6 15). */
export function RentalBoxesCard({ report }: { report: Supported }) {
  const { rental } = report;
  if (!rental || report.budgetFrom !== null) return null;
  const type = report.settings.taxpayerType;
  return (
    <Card title={`${RETURN[type]} question ${QUESTION[type]}: residential property (${report.incomeYear})`}>
      <div className={ui.tableWrap}>
        <table className={ui.reportTable}>
          <tbody>
            <tr>
              <td>Method to tick</td>
              <td className={ui.num}>{METHODS[rental.method]}</td>
            </tr>
            {RENTAL_BOXES.map((box) => (
              <tr key={box}>
                <td>
                  <span className={ui.muted}>
                    {QUESTION[type]}
                    {box}
                  </span>{" "}
                  {RENTAL_BOX_LABELS[box]}
                </td>
                <td className={ui.num}>
                  <Money value={rental.boxes[box]} />
                </td>
              </tr>
            ))}
            {interestLimited(report.start) ? (
              <>
                <tr>
                  <td>Total interest on residential property</td>
                  <td className={ui.num}><Money value={rental.interestIncurred} /></td>
                </tr>
                <tr>
                  <td>Interest expense claimed</td>
                  <td className={ui.num}><Money value={rental.interestClaimed} /></td>
                </tr>
              </>
            ) : null}
          </tbody>
        </table>
      </div>
      <Notice tone="warning">From IRD&apos;s 2026 guides, not yet reviewed by an accountant. A bright-line sale also needs an IR833 for each property.</Notice>
    </Card>
  );
}
