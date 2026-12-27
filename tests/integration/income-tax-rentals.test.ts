import { afterAll, beforeAll, expect, it } from "vitest";
import * as rentalsRoute from "@/app/api/income-tax/rentals/route";
import { createAccount } from "@/lib/accounts/service";
import type { SessionUser } from "@/lib/auth/sessions";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { createFixedAsset, createFixedAssetType } from "@/lib/fixed-assets/service";
import { postJournal } from "@/lib/ledger/journals";
import { setTaxDetails } from "@/lib/tax/income/assets";
import { addDividend, findDividends, removeDividend } from "@/lib/tax/income/dividends";
import { addIcaEntry } from "@/lib/tax/income/ica";
import { addRentalProperty, removeRentalProperty, updateRentalProperty } from "@/lib/tax/income/rentals";
import { buildIncomeTax, getIncomeTaxSettings, getIncomeTaxYear, setAccountTreatment, updateIncomeTaxSettings } from "@/lib/tax/income/service";
import { saveIncomeTaxYear } from "@/lib/tax/income/year-save";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, key, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const TODAY = "2028-06-10";

/** Residential rentals and the dividends list (ITX78-ITX85; not yet reviewed). */
describeWithDatabase("income tax: residential rentals and dividends", () => {
  let server: TestServer;
  let owner: SessionUser;
  const people = "rental-person";
  const company = "rental-company";
  const inOrg = <T>(org: string, work: (tx: OrgTx) => Promise<T>) => inOrganisation(org, { userId: owner.id, email: owner.email }, work);
  const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrg(people, work);
  const book = (org: string, postingDate: string, entries: Record<string, string>) =>
    inOrg(org, (tx) =>
      postJournal(tx, {
        idempotencyKey: key("j"),
        postingDate,
        reference: "Test",
        lines: Object.entries(entries).flatMap(([code, amount]) => (code.startsWith("4") ? [{ accountCode: "1000", debitAmount: amount }, { accountCode: code, creditAmount: amount }] : [{ accountCode: code, debitAmount: amount }, { accountCode: "1000", creditAmount: amount }])),
      }),
    );
  const report = async (org: string, incomeYear: number, today = TODAY) => {
    const built = await inOrg(org, (tx) => buildIncomeTax(tx, { incomeYear, today }));
    if (!built.supported) throw new Error("expected a report");
    return built;
  };
  const save = async (org: string, incomeYear: number, fields: Record<string, unknown>) =>
    inOrg(org, async (tx) => saveIncomeTaxYear(tx, { incomeYear, ...fields, version: (await getIncomeTaxYear(tx, incomeYear)).version }));
  const id = async (code: string, org = people) => (await inOrg(org, (tx) => tx.query<{ id: string }>("select id::text from accounts where code = $1", [code]))).rows[0].id;
  let house: { name: string; basis: string; lines: Array<Record<string, unknown>> };

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("rentals@example.com", { serverAdmin: true });
    for (const [org, taxpayerType] of [[people, "individual"], [company, "company"]] as const) {
      await createTestOrganisation(owner, org);
      const settings = await inOrg(org, (tx) => getIncomeTaxSettings(tx));
      await inOrg(org, (tx) => updateIncomeTaxSettings(tx, { taxpayerType, agentExtension: false, version: settings.version }));
      await inOrg(org, (tx) => createAccount(tx, { code: "4150", name: "Rent received", accountType: "other_income" }));
      await inOrg(org, (tx) => createAccount(tx, { code: "4160", name: "Dividends received", accountType: "other_income" }));
      await inOrg(org, (tx) => createAccount(tx, { code: "6910", name: "Rental costs", accountType: "expense" }));
      await inOrg(org, (tx) => createAccount(tx, { code: "6920", name: "Loan interest", accountType: "expense" }));
    }
    // ITX82: 2025, 30,000.00 of rent, 5,000.00 of costs and 20,000.00 of interest. ITX78: 2026 to 2028.
    await book(people, "2024-06-30", { "4150": "30000", "6910": "5000", "6920": "20000", "4000": "100000" });
    await book(people, "2025-06-30", { "4150": "30000", "6910": "50000", "4000": "100000" });
    await book(people, "2026-06-30", { "4150": "40000", "6910": "25000", "4000": "100000" });
    await book(people, "2027-06-30", { "4150": "40000", "6910": "25000", "4000": "100000" });
    house = { name: "12 Example Street", basis: "portfolio", lines: [{ accountId: await id("4150"), kind: "rent" }, { accountId: await id("6910"), kind: "cost" }, { accountId: await id("6920"), kind: "interest" }] };
  });

  afterAll(async () => {
    await server?.teardown();
  });

  it("shows nothing until a property is added, and refuses what's outside the rules", async () => {
    const none = await report(people, 2026);
    expect([none.rental, none.rentalProperties, none.workpaper.taxableIncome]).toEqual([null, [], "80000.00"]);
    expect(none.notes.join(" ")).not.toMatch(/ring-fenc|residential/i);
    const attempt = (fields: Record<string, unknown>, org = people) => inOrg(org, (tx) => addRentalProperty(tx, { idempotencyKey: key("r"), incomeYear: 2026, use: "residential_rental", ...house, ...fields }));
    await expect(attempt({ use: "main_home" })).rejects.toThrow("outside the ring-fencing rules");
    await expect(attempt({ use: "holiday_home" })).rejects.toThrow("mixed-use");
    await expect(attempt({ use: "always_taxed" })).rejects.toThrow("Check with an accountant");
    await expect(attempt({ closeCompany: false }, company)).rejects.toThrow("only if it's a close company");
    await expect(attempt({ lines: [{ accountId: house.lines[0].accountId, kind: "cost" }] })).rejects.toThrow("isn't an expense account");
    await expect(attempt({ lines: [{ ...house.lines[0], percent: "101" }] })).rejects.toThrow("at most 100");
    await expect(attempt({ sale: { tax: "not_taxable", profit: "1" } })).rejects.toThrow("no taxable profit");
    const outsider = await createTestUser("rental-bookkeeper@example.com");
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'bookkeeper')", [people, outsider.id]);
    const refused = await rentalsRoute.POST(apiRequest("/api/income-tax/rentals", { method: "POST", cookie: await sessionCookieFor(outsider), body: { organisationId: people } }), undefined as unknown);
    expect(refused.status).toBe(403);
  });

  it("ITX78 a rental loss is kept off other income, then used against later rent, through the return and provisional tax", async () => {
    const request = { idempotencyKey: "rental-house", incomeYear: 2026, use: "residential_rental", ...house };
    const added = await as((tx) => addRentalProperty(tx, request));
    expect((await as((tx) => addRentalProperty(tx, request))).property.id).toBe(added.property.id);
    const loss = await report(people, 2026);
    expect(loss.workpaper).toMatchObject({ taxableIncome: "100000.00", residentialNet: "0.00" });
    expect(loss.workpaper.adjustments).toEqual([{ description: "Residential rental deductions carried forward (ring-fenced)", amount: "20000.00", accountId: null }]);
    expect(loss.rental!.boxes).toMatchObject({ A: "30000.00", E: "50000.00", G: "30000.00", H: "0.00", I: "20000.00" });
    expect([loss.ir3!.boxes["22H"], loss.ir3!.boxes["24"], loss.ir3!.boxes["28"]]).toEqual(["0.00", "100000.00", "100000.00"]);
    // 2025 is before the property's first year here, so it's untouched.
    expect((await report(people, 2025)).rental).toBeNull();
    const profit = await report(people, 2027);
    expect([profit.workpaper.taxableIncome, profit.rental!.boxes.F, profit.rental!.boxes.I]).toEqual(["100000.00", "20000.00", "5000.00"]);
    const third = await report(people, 2028);
    expect([third.workpaper.taxableIncome, third.ir3!.boxes["22H"], third.ir3!.boxes["24"], third.rental!.boxes.I]).toEqual(["110000.00", "10000.00", "100000.00", "0.00"]);
    // Provisional tax for 2027 is on the ring-fenced 2026 RIT: 22,877.50 on 100,000.00 (it was 16,277.50 on 80,000.00).
    expect(profit.lastYear.rit).toBe("22877.50");
  });

  it("ITX76, ITX78 what a filed return carried forward stays, even when the books change", async () => {
    await save(people, 2026, { assessedRit: "22877.50", returnFiledOn: "2026-07-01" });
    await book(people, "2025-07-31", { "6910": "1000" });
    expect((await report(people, 2026)).rental!.boxes.I).toBe("21000.00");
    const next = await report(people, 2027);
    expect(next.rental!.boxes.F).toBe("20000.00");
    expect(next.rental!.warnings.join(" ")).toContain("as filed (20000.00). Today's books and settings give 21000.00");
  });

  it("ITX79 shares, typed amounts and year-by-year set-up; nothing counted twice", async () => {
    const property = (await report(people, 2027)).rentalProperties[0];
    const change = { ...house, version: property.version, incomeYear: 2027, lines: [{ ...house.lines[0], percent: "50" }, { accountId: house.lines[1].accountId, kind: "cost", amount: "10000" }] };
    await as((tx) => updateRentalProperty(tx, property.id, change));
    // Rent 20,000.00 less costs 10,000.00 of its own; the rest is ordinary income. 2026 keeps its set-up.
    const changed = await report(people, 2027);
    expect(changed.rental!.boxes).toMatchObject({ A: "20000.00", E: "10000.00", F: "20000.00", I: "10000.00" });
    expect(changed.workpaper.taxableIncome).toBe("105000.00");
    expect((await report(people, 2026)).rental!.boxes.A).toBe("30000.00");
    // 2028 has no amount of its own yet, so it says so instead of using 2027's.
    const later = await report(people, 2028);
    expect(later.rental!.warnings.join(" ")).toContain("amounts were typed for 2027 only");
    await expect(as((tx) => updateRentalProperty(tx, property.id, { ...change, version: property.version }))).rejects.toThrow("Someone else changed");
    await expect(as((tx) => updateRentalProperty(tx, property.id, { ...change, version: property.version + 1, basis: "individual" }))).rejects.toThrow("can't go back");
    // Half of the rent is left for another property, not three quarters.
    await expect(as((tx) => addRentalProperty(tx, { idempotencyKey: key("r"), incomeYear: 2027, use: "residential_rental", name: "Flat", lines: [{ ...house.lines[0], percent: "75" }] }))).rejects.toThrow("more than 100%");
    // A treatment comes first: at 80% business use, 20,000.00 of the 25,000.00 counts, and the property has 10,000.00 of it.
    await as(async (tx) => setAccountTreatment(tx, { incomeYear: 2027, accountId: await id("6910"), treatment: "business_use", businessUsePercent: "80" }));
    expect((await report(people, 2027)).workpaper.taxableIncome).toBe("110000.00");
    await as(async (tx) => setAccountTreatment(tx, { incomeYear: 2027, accountId: await id("6910"), treatment: "full" }));
    await as((tx) => removeRentalProperty(tx, property.id));
    expect([(await report(people, 2027)).rental, (await report(people, 2027)).workpaper.taxableIncome]).toEqual([null, "115000.00"]);
  });

  it("ITX82 the 2025 interest limit, and a chattel's tax depreciation as the property's cost once", async () => {
    const added = await as((tx) => addRentalProperty(tx, { idempotencyKey: key("r"), incomeYear: 2025, use: "residential_rental", ...house }));
    const limited = await report(people, 2025);
    expect([limited.workpaper.taxableIncome, limited.rental!.boxes.E, limited.rental!.interestClaimed]).toEqual(["109000.00", "21000.00", "16000.00"]);
    const exempt = await as((tx) => updateRentalProperty(tx, added.property.id, { ...house, incomeYear: 2025, interestExemption: "new_build", version: added.property.version }));
    expect((await report(people, 2025)).workpaper.taxableIncome).toBe("105000.00");
    // A heat pump, 2,000.00 at 20% DV from April 2025: 400.00 of tax depreciation in 2026, inside the ring-fence.
    const pump = await as(async (tx) => {
      const { type } = await createFixedAssetType(tx, { idempotencyKey: key("type"), name: "Chattels", assetAccountCode: "1640", accumulatedDepreciationAccountCode: "1650", depreciationExpenseAccountCode: "6300", method: "sl", rate: "20" });
      return (await createFixedAsset(tx, { idempotencyKey: key("asset"), name: "Heat pump", typeId: type.id, purchaseDate: "2025-04-01", cost: "2000.00" })).asset.id;
    });
    await expect(as((tx) => updateRentalProperty(tx, added.property.id, { ...house, incomeYear: 2025, assetIds: [pump], version: exempt.version }))).rejects.toThrow("tax details");
    await as((tx) => setTaxDetails(tx, pump, { method: "dv", rate: "20", version: 0 }));
    await as((tx) => updateRentalProperty(tx, added.property.id, { ...house, incomeYear: 2025, assetIds: [pump], version: exempt.version }));
    const with2026 = await report(people, 2026);
    expect(with2026.rental!.boxes.E).toBe("51400.00");
    expect(with2026.workpaper.taxableIncome).toBe("100000.00");
  });

  it("ITX80 a close company, and a taxable sale that releases the rest", async () => {
    await book(company, "2025-06-30", { "4150": "10000", "6910": "18000", "4000": "50000" });
    const lines = [{ accountId: await id("4150", company), kind: "rent" }, { accountId: await id("6910", company), kind: "cost" }];
    await inOrg(company, (tx) => addRentalProperty(tx, { idempotencyKey: key("r"), incomeYear: 2026, use: "residential_rental", closeCompany: true, name: "Flat", basis: "individual", openingExcess: "4000", openingTransferred: "1000", lines, sale: { tax: "bright_line", profit: "5000" } }));
    const sold = await report(company, 2026);
    // Income 15,000.00; 22,000.00 to claim; 7,000.00 left, of which 1,000.00 was transferred in and stays ring-fenced.
    expect(sold.rental!.boxes).toEqual({ A: "10000.00", B: "5000.00", C: "0.00", D: "15000.00", E: "18000.00", F: "4000.00", G: "21000.00", H: "-6000.00", I: "1000.00" });
    expect([sold.workpaper.taxableIncome, sold.ir4!.boxes["19H"], sold.ir4!.boxes["20B"], sold.ir4!.boxes["23"]]).toEqual(["44000.00", "-6000.00", "50000.00", "44000.00"]);
    const next = await report(company, 2027);
    expect([next.rental!.boxes.F, next.rental!.boxes.I]).toEqual(["1000.00", "1000.00"]);
  });

  it("ITX80 a sale in a later year changes nothing before it, and isn't lost by changing an earlier year", async () => {
    const org = "rental-sold-later";
    await createTestOrganisation(owner, org);
    const settings = await inOrg(org, (tx) => getIncomeTaxSettings(tx));
    await inOrg(org, (tx) => updateIncomeTaxSettings(tx, { taxpayerType: "individual", agentExtension: false, version: settings.version }));
    await inOrg(org, (tx) => createAccount(tx, { code: "4150", name: "Rent received", accountType: "other_income" }));
    await inOrg(org, (tx) => createAccount(tx, { code: "6910", name: "Rental costs", accountType: "expense" }));
    await book(org, "2025-06-30", { "4150": "30000", "6910": "50000", "4000": "100000" });
    await book(org, "2026-06-30", { "4150": "40000", "6910": "25000", "4000": "100000" });
    const flat = { name: "Flat", basis: "individual", lines: [{ accountId: await id("4150", org), kind: "rent" }, { accountId: await id("6910", org), kind: "cost" }] };
    const { property } = await inOrg(org, (tx) => addRentalProperty(tx, { idempotencyKey: key("r"), incomeYear: 2026, use: "residential_rental", ...flat }));
    const taxable = async () => [(await report(org, 2026)).workpaper.taxableIncome, (await report(org, 2027)).workpaper.taxableIncome];
    expect(await taxable()).toEqual(["100000.00", "100000.00"]);
    const sold = await inOrg(org, (tx) => updateRentalProperty(tx, property.id, { incomeYear: 2028, version: property.version, ...flat, sale: { tax: "bright_line", profit: "0" } }));
    expect(await taxable()).toEqual(["100000.00", "100000.00"]);
    const renamed = await inOrg(org, (tx) => updateRentalProperty(tx, property.id, { incomeYear: 2026, version: sold.version, ...flat, name: "Flat 2", sale: null }));
    expect([renamed.name, renamed.sale]).toEqual(["Flat 2", { incomeYear: 2028, tax: "bright_line", profit: "0.00" }]);
    expect(await taxable()).toEqual(["100000.00", "100000.00"]);
  });

  it("ITX85 a typed total is settled only when the books prove it, and can be changed", async () => {
    await book(company, "2026-05-31", { "4160": "7200" });
    await save(company, 2027, { imputationCredits: "2800" });
    const settled = await report(company, 2027);
    expect(settled.provenCredits).toMatchObject({ basis: "net", amount: "7200.00" });
    expect(settled.typed.imputationBasis).toBeNull();
    expect(settled.workpaper).toMatchObject({ imputationAdded: "2800.00", taxableIncome: "10000.00", rit: "0.00", imputationUnanswered: false });
    expect(settled.notes.join(" ")).toContain("4160 Dividends received holds 7200.00, exactly the cash");
    await save(company, 2027, { imputationCredits: "2800", imputationBasis: "gross" });
    expect((await report(company, 2027)).workpaper).toMatchObject({ imputationAdded: "0.00", taxableIncome: "7200.00" });
    // A dollar more in the account and it's a question again.
    await save(company, 2027, { imputationCredits: "2800", imputationBasis: null });
    await book(company, "2026-06-30", { "4160": "1" });
    expect(await report(company, 2027)).toMatchObject({ provenCredits: null, workpaper: { imputationUnanswered: true } });
  });

  it("ITX83, ITX84 the dividends list replaces the typed total and is filled from the books", async () => {
    await inOrg(company, (tx) => addIcaEntry(tx, { idempotencyKey: key("ica"), entryDate: "2026-05-31", kind: "dividend_received", amount: "2800", description: "Tui Holdings" }));
    const found = await inOrg(company, (tx) => findDividends(tx, 2027));
    expect(found.map(({ paidOn, amount, imputationCredit, booked }) => [paidOn, amount, imputationCredit, booked])).toEqual([
      ["2026-05-31", "7200.00", "2800.00", "cash"],
      ["2026-06-30", "1.00", null, null],
    ]);
    const add = (fields: Record<string, unknown>) => inOrg(company, (tx) => addDividend(tx, { idempotencyKey: key("div"), incomeYear: 2027, paidOn: "2026-05-31", company: "Tui Holdings", netReceived: "7200", imputationCredit: "2800", booked: "cash", ...fields }));
    await expect(add({ paidOn: "2025-05-31" })).rejects.toThrow("Add this dividend to the year it was paid in");
    const { dividend } = await add({});
    const listed = await report(company, 2027);
    expect(listed.workpaper).toMatchObject({ imputationAdded: "2800.00", imputationCredits: "2800.00", taxableIncome: "10001.00", imputationUnanswered: false });
    expect((await inOrg(company, (tx) => findDividends(tx, 2027))).map((entry) => entry.amount)).toEqual(["1.00"]);
    // One that carries too many credits, with RWT, and isn't in the books: 28% of 10,200.00 is claimed.
    const over = await add({ company: "Kea Ltd", netReceived: "7000", imputationCredit: "3000", rwt: "200", booked: "not_booked" });
    const both = await report(company, 2027);
    expect(both.workpaper).toMatchObject({ dividendsAdded: "7000.00", imputationAdded: "5800.00", rwtAdded: "200.00", imputationCredits: "5656.00", taxCredits: "200.00", taxableIncome: "20201.00" });
    expect(both.notes.join(" ")).toContain("only 28% is claimed");
    for (const entry of [dividend, over.dividend]) await inOrg(company, (tx) => removeDividend(tx, entry.id));
    expect((await report(company, 2027)).dividends).toEqual([]);
  });
});
