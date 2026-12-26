import { afterAll, beforeAll, expect, it } from "vitest";
import { createAccount } from "@/lib/accounts/service";
import type { SessionUser } from "@/lib/auth/sessions";
import { listBudgets, setBudgetAmounts } from "@/lib/budgets/service";
import type { OrgTx } from "@/lib/db/org-transaction";
import { createFixedAsset, createFixedAssetType } from "@/lib/fixed-assets/service";
import { postJournal } from "@/lib/ledger/journals";
import { listTaxAssets, setTaxDetails } from "@/lib/tax/income/assets";
import { buildIncomeTax, getIncomeTaxSettings, getIncomeTaxYear, listAccountTreatments, setAccountTreatment, updateIncomeTaxSettings } from "@/lib/tax/income/service";
import { taxTasks } from "@/lib/tax/income/workspace";
import { saveIncomeTaxYear } from "@/lib/tax/income/year-save";
import { createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, key, startTestServer, type TestServer } from "../helpers/test-server";

const TODAY = "2026-12-27";

/** Credits in income, year-by-year settings, filed copies and forecasts of last year (ITX72-ITX77; following common practice, not yet reviewed). */
describeWithDatabase("income tax: each year keeps its own answers", () => {
  let server: TestServer;
  let owner: SessionUser;
  const org = "tax-years";
  const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(org, { userId: owner.id, email: owner.email }, work);
  const journal = (postingDate: string, lines: Array<{ accountCode: string; debitAmount?: string; creditAmount?: string }>) => as((tx) => postJournal(tx, { idempotencyKey: key("j"), postingDate, reference: "Test", lines }));
  const report = async (incomeYear: number, today = TODAY) => {
    const built = await as((tx) => buildIncomeTax(tx, { incomeYear, today }));
    if (!built.supported) throw new Error("expected a report");
    return built;
  };
  const save = async (incomeYear: number, fields: Record<string, unknown>) => {
    const { version } = await as((tx) => getIncomeTaxYear(tx, incomeYear));
    return as((tx) => saveIncomeTaxYear(tx, { incomeYear, ...fields, version }));
  };

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("tax-years@example.com", { serverAdmin: true });
    await createTestOrganisation(owner, org);
    const settings = await as((tx) => getIncomeTaxSettings(tx));
    await as((tx) => updateIncomeTaxSettings(tx, { taxpayerType: "company", agentExtension: false, version: settings.version }));
    await as((tx) => createAccount(tx, { code: "6904", name: "Motor vehicle", accountType: "expense" }));
  });

  afterAll(async () => {
    await server?.teardown();
  });

  it("ITX72, ITX73 a year typed before the question starts as not answered, and answering adds the credits", async () => {
    await journal("2025-06-30", [{ accountCode: "1000", debitAmount: "7200" }, { accountCode: "4000", creditAmount: "7200" }]);
    // As a year typed before the upgrade: no answer.
    await save(2026, { imputationCredits: "2800" });
    const before = await report(2026);
    expect(before.typed.imputationBasis).toBeNull();
    expect(before.workpaper).toMatchObject({ taxableIncome: "7200.00", imputationUnanswered: true });
    expect(before.notes.join(" ")).toContain("not whether income already includes them");
    expect(before.notes.join(" ")).toContain("doesn't check the limit for each dividend");
    expect(taxTasks(before).map((task) => task.key)).toContain("imputation");

    await expect(save(2026, { imputationCredits: "2800", imputationBasis: "sometimes" })).rejects.toThrow("imputationBasis");
    await save(2026, { imputationCredits: "2800", imputationBasis: "net" });
    const after = await report(2026);
    expect(after.workpaper).toMatchObject({ imputationAdded: "2800.00", taxableIncome: "10000.00", rit: "0.00", lossCarriedForward: "0.00", imputationUnanswered: false });
    expect([after.ir4!.boxes["20B"], after.ir10!.boxes[29]]).toEqual(["10000.00", "10000.00"]);

    // A save that leaves the answer out keeps it, unless the credits changed.
    expect((await save(2026, { otherIncome: "0" })).imputationBasis).toBe("net");
    expect((await save(2026, { imputationCredits: "2900" })).imputationBasis).toBeNull();
    expect((await save(2026, { imputationCredits: "0", imputationBasis: "net" })).imputationBasis).toBeNull();
  });

  it("ITX74 RWT not in income can't be more than the tax credits", async () => {
    await expect(save(2026, { taxCredits: "280", rwtNotInIncome: "300" })).rejects.toThrow("can't be more than the tax credits");
    expect((await save(2026, { taxCredits: "280", rwtNotInIncome: "280" })).rwtNotInIncome).toBe("280.00");
    expect((await report(2026)).workpaper).toMatchObject({ rwtAdded: "280.00", taxableIncome: "7480.00" });
    expect((await save(2026, { taxCredits: "0" })).rwtNotInIncome).toBeNull();
  });

  it("ITX75 a treatment changed in 2027 leaves 2026 alone, and settings from before the upgrade cover every year", async () => {
    const vehicle = (await as((tx) => tx.query<{ id: string }>("select id::text from accounts where code = '6904'"))).rows[0].id;
    // As set before treatments were kept by year.
    await as((tx) => tx.query("insert into account_tax_treatments (account_id, treatment, business_use_percent) values ($1, 'business_use', 80)", [vehicle]));
    await journal("2025-07-31", [{ accountCode: "6904", debitAmount: "1000" }, { accountCode: "1000", creditAmount: "1000" }]);
    await journal("2026-07-31", [{ accountCode: "6904", debitAmount: "1000" }, { accountCode: "1000", creditAmount: "1000" }]);
    const added = async (year: number) => (await report(year)).accounts.find((account) => account.code === "6904")?.adjustment;
    expect([await added(2026), await added(2027)]).toEqual(["200.00", "200.00"]);
    await expect(as((tx) => setAccountTreatment(tx, { incomeYear: undefined, accountId: vehicle, treatment: "business_use", businessUsePercent: "60" }))).rejects.toThrow("incomeYear");
    await as((tx) => setAccountTreatment(tx, { incomeYear: 2027, accountId: vehicle, treatment: "business_use", businessUsePercent: "60" }));
    expect([await added(2026), await added(2027)]).toEqual(["200.00", "400.00"]);
    // A correction to 2026 stops at 2027, which has its own; 2025 keeps the first setting.
    await as((tx) => setAccountTreatment(tx, { incomeYear: 2026, accountId: vehicle, treatment: "full" }));
    expect([await added(2026), await added(2027)]).toEqual(["0.00", "400.00"]);
    const treatmentIn = async (year: number) => (await as((tx) => listAccountTreatments(tx, year))).find((entry) => entry.accountId === vehicle);
    expect([(await treatmentIn(2025))?.businessUsePercent, (await treatmentIn(2028))?.businessUsePercent]).toEqual(["80", "60"]);
  });

  it("ITX75, ITX76 an asset's business use by year, and the copy kept when 2026 is marked filed", async () => {
    const vanId = await as(async (tx) => {
      const { type } = await createFixedAssetType(tx, { idempotencyKey: key("type"), name: "Vehicles", assetAccountCode: "1640", accumulatedDepreciationAccountCode: "1650", depreciationExpenseAccountCode: "6300", method: "sl", rate: "20" });
      return (await createFixedAsset(tx, { idempotencyKey: key("asset"), name: "Van", typeId: type.id, purchaseDate: "2025-04-01", cost: "40000.00" })).asset.id;
    });
    const saved = await as((tx) => setTaxDetails(tx, vanId, { method: "dv", rate: "30", businessUsePercent: "80", version: 0 }));
    const claimed = async (year: number) => (await as((tx) => listTaxAssets(tx, year))).find((asset) => asset.assetId === vanId)!;
    expect((await claimed(2026)).year?.depreciationClaimed).toBe("9600.00");

    await save(2026, { assessedRit: "1000", returnFiledOn: "2026-06-20" });
    const filed = await report(2026);
    expect(filed.filedCopies).toHaveLength(1);
    expect(filed.filedCopies[0]).toMatchObject({ returnFiledOn: "2026-06-20", assessedRit: "1000.00", figures: { workpaper: { taxableIncome: filed.workpaper.taxableIncome }, taxAssets: [{ details: { businessUsePercent: "80" }, year: { depreciationClaimed: "9600.00" } }] } });

    // The 2027 log book says 60%.
    const change = { method: "dv", rate: "30", businessUsePercent: "60", version: saved.details!.version };
    await expect(as((tx) => setTaxDetails(tx, vanId, change))).rejects.toThrow("which income year");
    const changed = await as((tx) => setTaxDetails(tx, vanId, { ...change, incomeYear: 2027 }));
    expect(changed).toMatchObject({ details: { businessUsePercent: "60" }, year: { incomeYear: 2027, depreciation: "8400.00", depreciationClaimed: "5040.00" } });
    expect(await claimed(2026)).toMatchObject({ details: { businessUsePercent: "80" }, year: { depreciationClaimed: "9600.00" } });
    // Left out, the business use stays.
    const kept = await as((tx) => setTaxDetails(tx, vanId, { method: "dv", rate: "30", version: changed.details!.version }));
    expect(kept.details).toMatchObject({ businessUseYears: [{ incomeYear: 2027, percent: "60" }] });
    expect((await claimed(2027)).details?.businessUsePercent).toBe("60");

    // Correcting 2026 after it's filed changes today's figures, not the copy.
    await as((tx) => setTaxDetails(tx, vanId, { method: "dv", rate: "30", businessUsePercent: "50", incomeYear: 2026, version: kept.details!.version }));
    const corrected = await report(2026);
    expect(corrected.workpaper.taxableIncome).not.toBe(filed.workpaper.taxableIncome);
    expect(corrected.filedCopies).toEqual(filed.filedCopies);
    await expect(as((tx) => tx.query("update income_tax_filed_copies set assessed_rit = 0"))).rejects.toThrow("append-only");
    await expect(as((tx) => tx.query("delete from income_tax_filed_copies"))).rejects.toThrow("append-only");

    // Saving something else keeps the one copy; a reassessment adds another.
    await save(2026, { assessedRit: "1000", returnFiledOn: "2026-06-20", lossesBroughtForward: "1" });
    expect((await report(2026)).filedCopies).toHaveLength(1);
    await save(2026, { assessedRit: "1100", returnFiledOn: "2026-06-20" });
    expect((await report(2026)).filedCopies.map((copy) => copy.assessedRit)).toEqual(["1100.00", "1000.00"]);
  });

  it("ITX77 next year's provisional tax says when last year is only part of a year, or a forecast", async () => {
    const other = "tax-forecast";
    await createTestOrganisation(owner, other);
    const inOther = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(other, { userId: owner.id, email: owner.email }, work);
    const settings = await inOther((tx) => getIncomeTaxSettings(tx));
    await inOther((tx) => updateIncomeTaxSettings(tx, { taxpayerType: "company", agentExtension: false, version: settings.version }));
    const next = async () => {
      const built = await inOther((tx) => buildIncomeTax(tx, { incomeYear: 2028, today: TODAY }));
      if (!built.supported) throw new Error("expected a report");
      return built;
    };
    const earn = (postingDate: string, amount: string) =>
      inOther((tx) => postJournal(tx, { idempotencyKey: key("j"), postingDate, reference: "Sales", lines: [{ accountCode: "1000", debitAmount: amount }, { accountCode: "4000", creditAmount: amount }] }));

    // One month so far: under $5,000 of tax doesn't show that none is due for the year.
    await earn("2026-04-30", "10000");
    const early = await next();
    expect(early.provisional.kind).toBe("unknown");
    expect(early.provisional.notes.join(" ")).toContain("can't tell yet");

    // 10,000.00 a month to 30 November, and no budget.
    for (const month of ["05-31", "06-30", "07-31", "08-31", "09-30", "10-31", "11-30"]) await earn(`2026-${month}`, "10000");
    const part = await next();
    expect(part.lastYear).toEqual({ incomeYear: 2027, rit: "22400.00", typed: false, filedOn: null, coverage: { actualsTo: "2026-11-30", from: "2026-12-01", end: "2027-03-31", budgeted: false } });
    if (part.provisional.kind !== "schedule") throw new Error("expected a schedule");
    expect(part.provisional.total).toBe("23520.00");
    expect(part.provisional.notes[0]).toContain("covers only part of the year (actuals to 30 Nov 2026)");
    expect(part.provisional.instalments[0].basis).toMatch(/^Part-year RIT/);
    expect(part.dueDates.filter((entry) => entry.key !== "end-2028").every((entry) => entry.covers === "Part-year")).toBe(true);
    expect(taxTasks(part).find((task) => task.key === "last-year")?.text).toContain("Add a budget");

    // The overall budget has the other four months.
    const overall = (await inOther((tx) => listBudgets(tx))).find((budget) => budget.isOverall)!;
    await inOther((tx) => setBudgetAmounts(tx, overall.id, { version: overall.version, amounts: ["2026-12", "2027-01", "2027-02", "2027-03"].map((month) => ({ accountCode: "4000", month, amount: "10000" })) }));
    const forecast = await next();
    if (forecast.provisional.kind !== "schedule") throw new Error("expected a schedule");
    expect([forecast.lastYear.rit, forecast.provisional.total]).toEqual(["33600.00", "35280.00"]);
    expect(forecast.lastYear).toMatchObject({ typed: false, coverage: { budgeted: true } });
    expect(forecast.provisional.notes[0]).toContain("a forecast, not an assessment");
    expect(forecast.dueDates.find((entry) => entry.key === "instalment-1")?.covers).toBe("Forecast");
    expect(taxTasks(forecast).map((task) => task.key)).not.toContain("last-year");

    // Once 2027 has ended it's an estimate from the books again.
    const ended = await inOther((tx) => buildIncomeTax(tx, { incomeYear: 2028, today: "2027-04-20" }));
    expect(ended.supported && [ended.lastYear.rit, ended.lastYear.coverage]).toEqual(["22400.00", undefined]);
  });
});
