import { afterAll, beforeAll, expect, it } from "vitest";
import { createAccount } from "@/lib/accounts/service";
import type { SessionUser } from "@/lib/auth/sessions";
import type { OrgTx } from "@/lib/db/org-transaction";
import { postJournal } from "@/lib/ledger/journals";
import { buildIncomeTax, getIncomeTaxSettings, getIncomeTaxYear, updateIncomeTaxSettings } from "@/lib/tax/income/service";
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
});
