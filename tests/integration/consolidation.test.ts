import { afterAll, beforeAll, expect, it } from "vitest";
import type { SessionUser } from "@/lib/auth/sessions";
import { createAccount } from "@/lib/accounts/service";
import { approveBill, createBill } from "@/lib/bills/service";
import { getBudget, listBudgets, setBudgetAmounts } from "@/lib/budgets/service";
import { createAdjustment, createGroup, listGroups, removeAdjustment, requireGroup, setBudgetRate, setRateOverride } from "@/lib/consolidation/groups";
import { setIntercompany } from "@/lib/consolidation/intercompany";
import { getChartMapping, setChartMapping } from "@/lib/consolidation/mapping";
import { consolidatedBalanceSheet, consolidatedBudgetVsActual, consolidatedProfitAndLoss, consolidationRates } from "@/lib/consolidation/report";
import { getReportSnapshot, reviewSnapshot, saveReportSnapshot } from "@/lib/consolidation/snapshots";
import type { ConsolidatedReport } from "@/lib/consolidation/types";
import { createContact } from "@/lib/contacts/service";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { applyEcbRates, ecbCrossRate, parseEcbXml, refreshEcbRates, setEcbFetchForTests, updateEcbSettings } from "@/lib/fx/ecb";
import { addExchangeRates, listedRates } from "@/lib/fx/rates";
import { approveInvoice, createInvoice } from "@/lib/invoices/service";
import { postJournal } from "@/lib/ledger/journals";
import { planVoidJournals, voidJournals } from "@/lib/ledger/void-journals";
import { getOrganisation } from "@/lib/organisations/registry";
import { updateOrganisationSettings } from "@/lib/organisation-settings/update";
import { createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, key, startTestServer, type TestServer } from "../helpers/test-server";

/**
 * Examples CO1-CO11 and FX1 in docs/ACCOUNTING-EXAMPLES.md ("Consolidation").
 * Kowhai Holdings Ltd (the parent, NZD, 31 March), Kowhai Retail Ltd (NZD,
 * 31 March) and Kowhai Pty Ltd (AUD, 30 June). Jade owns all three; Mere is a
 * bookkeeper of Retail only; Vic is a viewer of all three.
 */
describeWithDatabase("consolidation (CO1-CO11, FX1)", () => {
  let server: TestServer;
  let jade: SessionUser;
  let mere: SessionUser;
  let vic: SessionUser;
  let sets = 0;

  beforeAll(async () => {
    server = await startTestServer();
    jade = await createTestUser("co-jade@example.com", { serverAdmin: true, displayName: "Jade" });
    mere = await createTestUser("co-mere@example.com", { displayName: "Mere" });
    vic = await createTestUser("co-vic@example.com", { displayName: "Vic" });
  });

  afterAll(async () => {
    setEcbFetchForTests(null);
    await server?.teardown();
  });

  async function setup() {
    sets += 1;
    const ids = { holdings: `co${sets}-holdings`, retail: `co${sets}-retail`, pty: `co${sets}-pty` };
    await createTestOrganisation(jade, ids.holdings);
    await createTestOrganisation(jade, ids.retail);
    await createTestOrganisation(jade, ids.pty, { baseCurrency: "AUD" });
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'bookkeeper')", [ids.retail, mere.id]);
    for (const id of Object.values(ids)) await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'viewer')", [id, vic.id]);
    const as = <T>(org: string, work: (tx: OrgTx) => Promise<T>) => inOrganisation(org, { userId: jade.id, email: jade.email }, work);
    await as(ids.pty, (tx) => updateOrganisationSettings(tx, { financialYearEndMonth: 6 }));
    const journal = (org: string, postingDate: string, lines: Array<{ accountCode: string; debitAmount?: string; creditAmount?: string }>) =>
      as(org, (tx) => postJournal(tx, { idempotencyKey: key("j"), postingDate, reference: "Setup", lines }));
    const account = (org: string, code: string, name: string, accountType: string) => as(org, (tx) => createAccount(tx, { code, name, accountType }));
    await account(ids.holdings, "1150", "Loan to Kowhai Retail", "non_current_asset");
    await account(ids.holdings, "1160", "Investment in Kowhai Retail", "non_current_asset");
    await account(ids.holdings, "4150", "Management fees", "revenue");
    await account(ids.retail, "2150", "Loan from Kowhai Holdings", "non_current_liability");
    await account(ids.retail, "6250", "Management fees", "expense");
    // Stock bought outside the stock records (1400 only moves with stock items).
    await account(ids.retail, "1410", "Goods for resale", "current_asset");

    // Holdings: capital, the loan, the investment, accounting fees, and October's fee to Retail (unpaid).
    await journal(ids.holdings, "2026-04-01", [{ accountCode: "1000", debitAmount: "19000.00" }, { accountCode: "3000", creditAmount: "19000.00" }]);
    await journal(ids.holdings, "2026-05-01", [{ accountCode: "1150", debitAmount: "10000.00" }, { accountCode: "1160", debitAmount: "4000.00" }, { accountCode: "1000", creditAmount: "14000.00" }]);
    await journal(ids.holdings, "2026-10-15", [{ accountCode: "6010", debitAmount: "200.00" }, { accountCode: "1000", creditAmount: "200.00" }]);
    const retailContact = (await as(ids.holdings, (tx) => createContact(tx, { idempotencyKey: key("c"), name: "Kowhai Retail Ltd", isCustomer: true }))).contact;
    const fee = (
      await as(ids.holdings, (tx) =>
        createInvoice(tx, {
          idempotencyKey: key("inv"),
          contactId: retailContact.id,
          invoiceDate: "2026-10-31",
          dueDate: "2026-11-20",
          amountsMode: "exclusive",
          lines: [{ description: "October management fee", quantity: "1", unitPrice: "1000.00", accountCode: "4150", taxCode: "GST" }],
        }),
      )
    ).invoice;
    await as(ids.holdings, (tx) => approveInvoice(tx, fee.id, { idempotencyKey: key("ai") }));

    // Retail: capital and the loan from Holdings, stock, October's trading, and Holdings' fee (unpaid).
    await journal(ids.retail, "2026-05-01", [{ accountCode: "1000", debitAmount: "14000.00" }, { accountCode: "3000", creditAmount: "4000.00" }, { accountCode: "2150", creditAmount: "10000.00" }]);
    await journal(ids.retail, "2026-05-02", [{ accountCode: "1410", debitAmount: "3000.00" }, { accountCode: "1000", creditAmount: "3000.00" }]);
    await journal(ids.retail, "2026-10-20", [
      { accountCode: "1000", debitAmount: "6000.00" },
      { accountCode: "5000", debitAmount: "8000.00" },
      { accountCode: "6200", debitAmount: "6000.00" },
      { accountCode: "4000", creditAmount: "20000.00" },
    ]);
    const holdingsContact = (await as(ids.retail, (tx) => createContact(tx, { idempotencyKey: key("c"), name: "Kowhai Holdings Ltd", isSupplier: true }))).contact;
    const bill = (
      await as(ids.retail, (tx) =>
        createBill(tx, {
          idempotencyKey: key("bill"),
          contactId: holdingsContact.id,
          billDate: "2026-10-31",
          dueDate: "2026-11-20",
          supplierInvoiceNumber: "INV-0001",
          amountsMode: "exclusive",
          lines: [{ description: "October management fee", quantity: "1", unitPrice: "1000.00", accountCode: "6250", taxCode: "GST" }],
        }),
      )
    ).bill;
    await as(ids.retail, (tx) => approveBill(tx, bill.id, { idempotencyKey: key("ab") }));

    // Kowhai Pty Ltd (AUD): capital on 1 Sep, October's sales and wages.
    await journal(ids.pty, "2026-09-01", [{ accountCode: "1000", debitAmount: "9000.00" }, { accountCode: "3000", creditAmount: "9000.00" }]);
    await journal(ids.pty, "2026-10-10", [{ accountCode: "1000", debitAmount: "5000.00" }, { accountCode: "4000", creditAmount: "5000.00" }]);
    await journal(ids.pty, "2026-10-20", [{ accountCode: "6200", debitAmount: "3000.00" }, { accountCode: "1000", creditAmount: "3000.00" }]);

    // Holdings' exchange rates list, NZD per AUD.
    await as(ids.holdings, (tx) =>
      addExchangeRates(tx, {
        idempotencyKey: key("rates"),
        rates: [
          { currencyCode: "AUD", effectiveDate: "2026-09-01", rate: "1.1" },
          { currencyCode: "AUD", effectiveDate: "2026-10-01", rate: "1.12" },
          { currencyCode: "AUD", effectiveDate: "2026-10-31", rate: "1.15" },
        ],
      }),
    );
    const user = { id: jade.id, email: jade.email };
    return { ids, as, journal, user, retailContact, holdingsContact };
  }

  async function group(w: Awaited<ReturnType<typeof setup>>) {
    const made = await createGroup(w.user, { name: `Kowhai group ${sets}`, parentOrganisationId: w.ids.holdings, organisationIds: [w.ids.retail, w.ids.pty] });
    // CO2: the intercompany accounts and the contacts that stand for each other.
    await w.as(w.ids.holdings, async (tx) => {
      const id = (code: string) => tx.query<{ id: string }>("select id::text from accounts where code = $1", [code]).then((result) => result.rows[0].id);
      await setIntercompany(tx, {
        accounts: [
          { accountId: await id("1150"), counterpartOrganisationId: w.ids.retail },
          { accountId: await id("4150"), counterpartOrganisationId: w.ids.retail },
        ],
        contacts: [{ contactId: w.retailContact.id, counterpartOrganisationId: w.ids.retail }],
      });
    });
    await w.as(w.ids.retail, async (tx) => {
      const id = (code: string) => tx.query<{ id: string }>("select id::text from accounts where code = $1", [code]).then((result) => result.rows[0].id);
      await setIntercompany(tx, {
        accounts: [
          { accountId: await id("2150"), counterpartOrganisationId: w.ids.holdings },
          { accountId: await id("6250"), counterpartOrganisationId: w.ids.holdings },
        ],
        contacts: [{ contactId: w.holdingsContact.id, counterpartOrganisationId: w.ids.holdings }],
      });
    });
    return made;
  }

  const rows = (report: ConsolidatedReport, ids: { holdings: string; retail: string; pty: string }) =>
    report.sections.flatMap((section) =>
      section.lines
        .filter((line) => !(line.consolidated === "0.00" && Object.values(line.amounts).every((value) => value === "0.00") && line.eliminations === "0.00"))
        .map((line) => [line.code || line.name, line.amounts[ids.holdings], line.amounts[ids.retail], line.amounts[ids.pty], line.eliminations, line.consolidated]),
    );

  it("CO1, CO2: Jade makes the group; who can see it and add to it", async () => {
    const w = await setup();
    const made = await group(w);
    expect([made.currencyCode, made.members.map((member) => [member.organisationId, member.currencyCode])]).toEqual([
      "NZD",
      [
        [w.ids.holdings, "NZD"],
        [w.ids.pty, "AUD"],
        [w.ids.retail, "NZD"],
      ],
    ]);
    expect((await listGroups({ id: mere.id, email: mere.email })).map((item) => item.id)).not.toContain(made.id);
    await expect(requireGroup({ id: mere.id, email: mere.email }, made.id)).rejects.toThrow("Consolidation group not found.");
    expect((await listGroups({ id: vic.id, email: vic.email })).map((item) => item.id)).toContain(made.id);
    // Vic sees it but isn't an admin of the organisations, so can't make one.
    await expect(createGroup({ id: vic.id, email: vic.email }, { name: "Vic's", parentOrganisationId: w.ids.holdings, organisationIds: [w.ids.pty] })).rejects.toThrow(
      `You need to be an admin or owner of Test ${w.ids.holdings} to add it to a consolidation group.`,
    );
    await expect(createGroup(w.user, { name: made.name, parentOrganisationId: w.ids.holdings, organisationIds: [w.ids.retail] })).rejects.toThrow("already a consolidation group");
    // An intercompany account isn't a bank, receivable or payable account; a contact links to another organisation once.
    await expect(
      w.as(w.ids.holdings, async (tx) => setIntercompany(tx, { accounts: [{ accountId: (await tx.query<{ id: string }>("select id::text from accounts where code = '1100'")).rows[0].id, counterpartOrganisationId: w.ids.retail }] })),
    ).rejects.toThrow("1100 can't be an intercompany account");
  });

  it("CO3-CO5, CO8: Kowhai Pty Ltd's rates, and the consolidated profit and loss", async () => {
    const w = await setup();
    const made = await group(w);
    const rates = await consolidationRates(w.user, made.id, { from: "2026-09-01", to: "2026-10-31" });
    expect(rates.map((row) => [row.month, row.current, row.average, row.historical])).toEqual([
      ["2026-09-01", "1.100000", null, "1.100000"],
      ["2026-10-01", "1.150000", "1.120000", null],
    ]);
    const pnl = await consolidatedProfitAndLoss(w.user, made.id, { from: "2026-10-01", to: "2026-10-31" });
    expect(rows(pnl, w.ids)).toEqual([
      ["4000", "0.00", "20000.00", "5600.00", "0.00", "25600.00"],
      ["4150", "1000.00", "0.00", "0.00", "-1000.00", "0.00"],
      ["5000", "0.00", "8000.00", "0.00", "0.00", "8000.00"],
      ["6010", "200.00", "0.00", "0.00", "0.00", "200.00"],
      ["6200", "0.00", "6000.00", "3360.00", "0.00", "9360.00"],
      ["6250", "0.00", "1000.00", "0.00", "-1000.00", "0.00"],
    ]);
    const net = pnl.totals.find((line) => line.name === "Net profit")!;
    expect([net.amounts[w.ids.holdings], net.amounts[w.ids.retail], net.amounts[w.ids.pty], net.eliminations, net.consolidated]).toEqual(["800.00", "5000.00", "2240.00", "0.00", "8040.00"]);
    expect(pnl.notices).toEqual([]);
    // Pty's own currency beside it.
    expect(pnl.sections[0].lines[0].ownAmounts).toEqual({ [w.ids.pty]: "5000.00" });
    // CO8: the group's year to date (from 1 April) is the same; any dates can be run.
    expect((await consolidatedProfitAndLoss(w.user, made.id, { to: "2026-10-31" })).from).toBe("2026-04-01");
    expect((await consolidatedProfitAndLoss(w.user, made.id, { from: "2026-07-01", to: "2027-06-30" })).totals[1].consolidated).toBe("8040.00");
    // A changed rate is used instead, with a reason.
    await setRateOverride(w.user, made.id, { currencyCode: "AUD", month: "2026-10", kind: "average", rate: "1.13", reason: "Bank's average" });
    expect((await consolidatedProfitAndLoss(w.user, made.id, { from: "2026-10-01", to: "2026-10-31" })).sections[0].lines[0].amounts[w.ids.pty]).toBe("5650.00");
    await setRateOverride(w.user, made.id, { currencyCode: "AUD", month: "2026-10", kind: "average", rate: "" });
    await expect(setRateOverride({ id: vic.id, email: vic.email }, made.id, { currencyCode: "AUD", month: "2026-10", kind: "average", rate: "1.2", reason: "x" })).rejects.toThrow("admin or owner of every organisation");
  });

  it("CO12: an adjustment takes out the profit on stock one company sold another that's still on hand", async () => {
    const w = await setup();
    const made = await group(w);
    // Holdings buys goods for 1,000.00 and sells them to Retail for 1,500.00 (paid); Retail still has them on 31 Oct.
    await w.journal(w.ids.holdings, "2026-10-25", [{ accountCode: "5000", debitAmount: "1000.00" }, { accountCode: "1000", creditAmount: "1000.00" }]);
    await w.journal(w.ids.holdings, "2026-10-25", [{ accountCode: "1000", debitAmount: "1500.00" }, { accountCode: "4000", creditAmount: "1500.00" }]);
    await w.journal(w.ids.retail, "2026-10-25", [{ accountCode: "1410", debitAmount: "1500.00" }, { accountCode: "1000", creditAmount: "1500.00" }]);
    const net = async () => (await consolidatedProfitAndLoss(w.user, made.id, { from: "2026-10-01", to: "2026-10-31" })).totals.find((line) => line.name === "Net profit")!.consolidated;
    const stock = async () => {
      const sheet = await consolidatedBalanceSheet(w.user, made.id, { asAt: "2026-10-31" });
      return [sheet.sections[0].lines.find((line) => line.code === "1410")!.consolidated, sheet.totals[0].consolidated, sheet.totals[1].consolidated];
    };
    // Nothing is eliminated automatically: 4000 and 1410 aren't intercompany accounts, so the 500.00 profit is still in.
    expect(await net()).toBe("8540.00");
    expect(await stock()).toEqual(["4500.00", "41950.00", "41950.00"]);
    await createAdjustment(w.user, made.id, {
      date: "2026-10-31",
      description: "Sale to Retail and the profit in its stock",
      lines: [
        { organisationId: w.ids.holdings, accountCode: "4000", debit: "1500.00" },
        { organisationId: w.ids.holdings, accountCode: "5000", credit: "1000.00" },
        { organisationId: w.ids.retail, accountCode: "1410", credit: "500.00" },
      ],
    });
    const bridge = (await consolidatedProfitAndLoss(w.user, made.id, { from: "2026-10-01", to: "2026-10-31" })).workpaper!.profit!;
    expect(bridge).toMatchObject({ combined: "8540.00", adjustments: "-500.00", consolidated: "8040.00", unexplained: "0.00" });
    expect(bridge.entries.map((e) => e.effect).sort()).toEqual(["-1500.00", "1000.00"]);
    // Profit and net assets both drop by 500.00.
    expect(await net()).toBe("8040.00");
    expect(await stock()).toEqual(["4000.00", "41450.00", "41450.00"]);
    const sheet = await consolidatedBalanceSheet(w.user, made.id, { asAt: "2026-10-31" });
    expect(sheet.sections[2].lines.find((line) => line.name === "Current year earnings")!.consolidated).toBe("8040.00");
  });

  it("BKF9: a sale posted and voided in the same month doesn't pull the average rate", async () => {
    const w = await setup();
    const made = await group(w);
    // AUD 50,000.00 of sales on 31 Oct (1.1500), voided the same day.
    const big = await w.journal(w.ids.pty, "2026-10-31", [{ accountCode: "1000", debitAmount: "50000.00" }, { accountCode: "4000", creditAmount: "50000.00" }]);
    const journalId = (big as { journal: { id: string } }).journal.id;
    await w.as(w.ids.pty, async (tx) => {
      const plan = await planVoidJournals(tx, { journalIds: [journalId], voidDate: "2026-10-31" });
      await voidJournals(tx, { journalIds: [journalId], voidDate: "2026-10-31", previewHash: plan.hash, idempotencyKey: key("void") });
    });
    const rates = await consolidationRates(w.user, made.id, { from: "2026-10-01", to: "2026-10-31" });
    // Still (5,000.00 x 1.12 + 3,000.00 x 1.12) / 8,000.00 (CO3); before BKF9 it was pulled to about 1.149.
    expect(rates.map((row) => [row.month, row.average])).toEqual([["2026-10-01", "1.120000"]]);
  });

  it("CO3: with no AUD rate for a date, the report is refused", async () => {
    const w = await setup();
    const made = await group(w);
    await w.journal(w.ids.pty, "2026-08-15", [{ accountCode: "6200", debitAmount: "10.00" }, { accountCode: "1000", creditAmount: "10.00" }]);
    await expect(consolidatedProfitAndLoss(w.user, made.id, { from: "2026-08-01", to: "2026-10-31" })).rejects.toThrow(
      `Test ${w.ids.holdings}'s exchange rates list has no AUD rate for 15 Aug 2026.`,
    );
  });

  it("CO5-CO7, CO9: the consolidated balance sheet, an adjustment, and intercompany differences", async () => {
    const w = await setup();
    const made = await group(w);
    const sheet = await consolidatedBalanceSheet(w.user, made.id, { asAt: "2026-10-31" });
    expect(rows(sheet, w.ids)).toEqual([
      ["1000", "4800.00", "17000.00", "12650.00", "0.00", "34450.00"],
      ["1100", "1150.00", "0.00", "0.00", "-1150.00", "0.00"],
      ["1150", "10000.00", "0.00", "0.00", "-10000.00", "0.00"],
      ["1160", "4000.00", "0.00", "0.00", "0.00", "4000.00"],
      ["1410", "0.00", "3000.00", "0.00", "0.00", "3000.00"],
      ["2000", "0.00", "1150.00", "0.00", "-1150.00", "0.00"],
      ["2100", "150.00", "-150.00", "0.00", "0.00", "0.00"],
      ["2150", "0.00", "10000.00", "0.00", "-10000.00", "0.00"],
      ["3000", "19000.00", "4000.00", "9900.00", "0.00", "32900.00"],
      ["Current year earnings", "800.00", "5000.00", "2240.00", "0.00", "8040.00"],
      ["Foreign currency translation reserve", "0.00", "0.00", "510.00", "0.00", "510.00"],
    ]);
    expect(sheet.totals.map((line) => [line.name, line.consolidated])).toEqual([
      ["Total assets", "41450.00"],
      ["Total liabilities and equity", "41450.00"],
    ]);
    // CO7: the investment against Retail's capital.
    await expect(createAdjustment(w.user, made.id, { date: "2026-10-31", description: "Uneven", lines: [{ organisationId: w.ids.retail, accountCode: "3000", debit: "4000" }, { organisationId: w.ids.holdings, accountCode: "1160", credit: "3999" }] })).rejects.toThrow(
      "must be equal",
    );
    await expect(createAdjustment(w.user, made.id, { date: "2026-10-31", description: "No account", lines: [{ organisationId: w.ids.retail, accountCode: "9999", debit: "1" }, { organisationId: w.ids.holdings, accountCode: "1160", credit: "1" }] })).rejects.toThrow(
      `Test ${w.ids.retail} has no account 9999`,
    );
    await expect(createAdjustment({ id: mere.id, email: mere.email }, made.id, { date: "2026-10-31", description: "x", lines: [] })).rejects.toThrow("not found");
    const adjustments = await createAdjustment(w.user, made.id, {
      date: "2026-10-31",
      description: "Investment in Retail",
      lines: [
        { organisationId: w.ids.retail, accountCode: "3000", debit: "4000.00" },
        { organisationId: w.ids.holdings, accountCode: "1160", credit: "4000.00" },
      ],
    });
    const adjusted = await consolidatedBalanceSheet(w.user, made.id, { asAt: "2026-10-31" });
    expect(adjusted.totals.map((line) => line.consolidated)).toEqual(["37450.00", "37450.00"]);
    expect(adjusted.sections[2].lines.find((line) => line.code === "3000")!.consolidated).toBe("28900.00");
    // Nothing is posted in any organisation.
    const journals = await w.as(w.ids.retail, (tx) => tx.query<{ n: string }>("select count(*)::text as n from ledger_journal_lines l join accounts a on a.id = l.account_id where a.code = '3000'"));
    expect(journals.rows[0].n).toBe("1");
    await removeAdjustment(w.user, made.id, adjustments[0].id);

    // CO9: Retail has the loan as 9,950.00, with 50.00 put elsewhere.
    await w.journal(w.ids.retail, "2026-10-31", [{ accountCode: "2150", debitAmount: "50.00" }, { accountCode: "2200", creditAmount: "50.00" }]);
    const different = await consolidatedBalanceSheet(w.user, made.id, { asAt: "2026-10-31" });
    expect(different.sections[0].lines.at(-1)).toMatchObject({ name: "Intercompany differences (check these)", consolidated: "50.00" });
    expect(different.totals.map((line) => line.consolidated)).toEqual(["41500.00", "41500.00"]);
    expect(different.notices).toEqual([`Test ${w.ids.holdings} 1150 10,000.00 and Test ${w.ids.retail} 2150 9,950.00 don't agree (a difference of 50.00). Check them.`]);

    // CO17: a saved copy with a difference is approved only when the reviewer accepts it, with a note.
    const reviewer = await createTestUser("co-reviewer@example.com", { displayName: "Reviewer" });
    for (const id of Object.values(w.ids)) await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'admin')", [id, reviewer.id]);
    const who = { id: reviewer.id, email: reviewer.email };
    const saved = await saveReportSnapshot(w.user, made.id, { report: "balance_sheet", asAt: "2026-10-31" });
    expect(await getReportSnapshot(who, made.id, saved.id)).toMatchObject({ canReview: true, approvalBlock: null, approvalWarning: expect.stringContaining("differences") });
    const approve = { decision: "approved", note: "50.00 is a bank fee, fixed in November" };
    await expect(reviewSnapshot(who, made.id, saved.id, approve)).rejects.toThrow(/tick that you accept them/);
    await expect(reviewSnapshot(who, made.id, saved.id, { ...approve, note: " ", acceptWarnings: true })).rejects.toThrow(/note/i);
    expect(await reviewSnapshot(who, made.id, saved.id, { ...approve, acceptWarnings: true })).toMatchObject({ review: approve, approvalWarning: expect.stringContaining("differences") });
  });

  it("CO15: three currencies; a code that's a different kind of account in another member isn't left out; rates and the budget's net profit", async () => {
    const ids = { nz: "co15-nz", us: "co15-us", uk: "co15-uk" };
    await createTestOrganisation(jade, ids.nz);
    await createTestOrganisation(jade, ids.us, { baseCurrency: "USD" });
    await createTestOrganisation(jade, ids.uk, { baseCurrency: "GBP" });
    const user = { id: jade.id, email: jade.email };
    const as = <T>(org: string, work: (tx: OrgTx) => Promise<T>) => inOrganisation(org, { userId: jade.id, email: jade.email }, work);
    const journal = (org: string, postingDate: string, lines: Array<{ accountCode: string; debitAmount?: string; creditAmount?: string }>) =>
      as(org, (tx) => postJournal(tx, { idempotencyKey: key("j"), postingDate, reference: "Setup", lines }));
    const account = (org: string, code: string, name: string, accountType: string) => as(org, (tx) => createAccount(tx, { code, name, accountType }));
    await account(ids.nz, "1150", "Loan to US office", "non_current_asset");
    await account(ids.us, "2150", "Loan from NZ", "non_current_liability");
    // 6900 is an expense in NZ and an asset in the US; 6910 is an expense in both, under different names.
    await account(ids.nz, "6900", "Staff training", "expense");
    await account(ids.us, "6900", "Deposits paid", "current_asset");
    await account(ids.nz, "6910", "Advertising", "expense");
    await account(ids.uk, "6910", "Rent", "expense");
    await journal(ids.nz, "2026-04-01", [{ accountCode: "1000", debitAmount: "50000.00" }, { accountCode: "3000", creditAmount: "50000.00" }]);
    await journal(ids.nz, "2026-05-01", [{ accountCode: "1150", debitAmount: "10000.00" }, { accountCode: "1000", creditAmount: "10000.00" }]);
    await journal(ids.nz, "2026-10-10", [{ accountCode: "6900", debitAmount: "700.00" }, { accountCode: "6910", debitAmount: "300.00" }, { accountCode: "1000", creditAmount: "1000.00" }]);
    await journal(ids.nz, "2026-10-12", [{ accountCode: "1000", debitAmount: "9000.00" }, { accountCode: "4000", creditAmount: "9000.00" }]);
    // The US office began in 2024, before the parent's list has any USD rate.
    await journal(ids.us, "2024-07-01", [{ accountCode: "1000", debitAmount: "20000.00" }, { accountCode: "3000", creditAmount: "20000.00" }]);
    await journal(ids.us, "2024-08-15", [{ accountCode: "6200", debitAmount: "4000.00" }, { accountCode: "1000", creditAmount: "4000.00" }]);
    await journal(ids.us, "2026-05-01", [{ accountCode: "1000", debitAmount: "6000.00" }, { accountCode: "2150", creditAmount: "6000.00" }]);
    await journal(ids.us, "2026-10-05", [{ accountCode: "6900", debitAmount: "1500.00" }, { accountCode: "1000", creditAmount: "1500.00" }]);
    await journal(ids.us, "2026-10-20", [{ accountCode: "1000", debitAmount: "8000.00" }, { accountCode: "4000", creditAmount: "8000.00" }]);
    await journal(ids.uk, "2026-09-01", [{ accountCode: "1000", debitAmount: "5000.00" }, { accountCode: "3000", creditAmount: "5000.00" }]);
    await journal(ids.uk, "2026-10-08", [{ accountCode: "6910", debitAmount: "1200.00" }, { accountCode: "1000", creditAmount: "1200.00" }]);
    await journal(ids.uk, "2026-10-25", [{ accountCode: "1000", debitAmount: "3000.00" }, { accountCode: "4000", creditAmount: "3000.00" }]);
    const rates = (list: Array<{ currencyCode: string; effectiveDate: string; rate: string }>) => as(ids.nz, (tx) => addExchangeRates(tx, { idempotencyKey: key("rates"), rates: list }));
    await rates([
      { currencyCode: "USD", effectiveDate: "2026-04-01", rate: "1.65" },
      { currencyCode: "USD", effectiveDate: "2026-10-31", rate: "1.70" },
      { currencyCode: "GBP", effectiveDate: "2026-10-01", rate: "2.10" },
      { currencyCode: "GBP", effectiveDate: "2026-10-31", rate: "2.20" },
    ]);
    const made = await createGroup(user, { name: "Three offices", parentOrganisationId: ids.nz, organisationIds: [ids.us, ids.uk] });
    const idOf = (org: string, code: string) => as(org, (tx) => tx.query<{ id: string }>("select id::text from accounts where code = $1", [code]).then((result) => result.rows[0].id));
    await as(ids.nz, async (tx) => setIntercompany(tx, { accounts: [{ accountId: await idOf(ids.nz, "1150"), counterpartOrganisationId: ids.us }], contacts: [] }));
    await as(ids.us, async (tx) => setIntercompany(tx, { accounts: [{ accountId: await idOf(ids.us, "2150"), counterpartOrganisationId: ids.nz }], contacts: [] }));

    // What's missing is said once a currency, with the one date that fixes it.
    await expect(consolidatedBalanceSheet(user, made.id, { asAt: "2026-10-31" })).rejects.toThrow(
      "Test co15-nz's exchange rates list has no GBP rate for 1 Sep 2026. Test co15-nz's exchange rates list has no USD rate for 1 Jul 2024, or for 1 later date in Test co15-us's books up to 15 Aug 2024. One USD rate dated 1 Jul 2024 or earlier covers them all.",
    );
    // The Rates tab shows no rate where there is none, not 1.
    const before = await consolidationRates(user, made.id, { from: "2026-09-01", to: "2026-10-31" });
    expect(before.filter((row) => row.currencyCode === "GBP").map((row) => [row.month, row.current])).toEqual([
      ["2026-09-01", null],
      ["2026-10-01", "2.200000"],
    ]);
    await rates([
      { currencyCode: "USD", effectiveDate: "2024-07-01", rate: "1.60" },
      { currencyCode: "GBP", effectiveDate: "2026-09-01", rate: "2.10" },
    ]);

    const order = [ids.nz, ids.uk, ids.us];
    const table = (report: ConsolidatedReport) => report.sections.flatMap((section) => section.lines.map((line) => [section.key, line.code || line.name, line.name, ...order.map((id) => line.amounts[id]), line.eliminations, line.consolidated]));
    const pnl = await consolidatedProfitAndLoss(user, made.id, { from: "2026-10-01", to: "2026-10-31" });
    expect(table(pnl)).toEqual([
      ["revenue", "4000", "Sales", "9000.00", "6300.00", "13200.00", "0.00", "28500.00"],
      ["expenses", "6900", "Staff training", "700.00", "0.00", "0.00", "0.00", "700.00"],
      ["expenses", "6910", "Advertising", "300.00", "2520.00", "0.00", "0.00", "2820.00"],
    ]);
    expect(pnl.totals.at(-1)).toMatchObject({ name: "Net profit", consolidated: "24980.00" });
    expect(pnl.notices).toEqual([
      "The same code is a different kind of account in different organisations, so each is on its own line: 6900 is Staff training (an expense) in Test co15-nz and Deposits paid (an asset) in Test co15-us. Give them different codes to tidy this up.",
      "Accounts add up by code. These codes have different names in different organisations and are added together under the first name: 6910 (Advertising in Test co15-nz, Rent in Test co15-uk). If they aren't the same thing, give one a different code.",
    ]);

    const sheet = await consolidatedBalanceSheet(user, made.id, { asAt: "2026-10-31" });
    // The US office's 6900 is an asset: it's on the balance sheet (USD 1,500.00 at 1.70), and both sides agree.
    expect(table(sheet).find((row) => row[1] === "6900")).toEqual(["assets", "6900", "Deposits paid", "0.00", "0.00", "2550.00", "0.00", "2550.00"]);
    expect(sheet.totals.map((line) => [line.name, line.consolidated])).toEqual([
      ["Total assets", "113960.00"],
      ["Total liabilities and equity", "113960.00"],
    ]);
    for (const id of order) expect(sheet.totals[0].amounts[id]).toBe(sheet.totals[1].amounts[id]);
    // The loan: NZD 10,000.00 against USD 6,000.00 at 1.70. The notice says the currencies differ.
    expect(sheet.notices[0]).toBe(
      "Test co15-nz 1150 10,000.00 and Test co15-us 2150 10,200.00 don't agree (a difference of 200.00). Check them. Their books are in different currencies (NZD and USD), so some or all of this can be the exchange rate moving since the amounts were recorded.",
    );

    // Budget vs actual ends in net profit: income less costs, not everything added up.
    const budget = (org: string, accountCode: string, amount: string) =>
      as(org, async (tx) => {
        const overall = (await listBudgets(tx))[0];
        await setBudgetAmounts(tx, overall.id, { version: (await getBudget(tx, overall.id)).budget.version, amounts: [{ accountCode, month: "2026-10", amount }] });
      });
    await budget(ids.nz, "4000", "10000.00");
    await budget(ids.nz, "6910", "500.00");
    await budget(ids.us, "4000", "7000.00");
    await setBudgetRate(user, made.id, { currencyCode: "USD", month: "2026-10", rate: "1.6" });
    const versus = await consolidatedBudgetVsActual(user, made.id, { from: "2026-10-01", to: "2026-10-31" });
    expect(versus.lines.map((line) => [line.code, line.actual, line.budget])).toEqual([
      ["4000", "28500.00", "21200.00"],
      ["6900", "700.00", "0.00"],
      ["6910", "2820.00", "500.00"],
    ]);
    expect(versus.total).toEqual({ actual: "24980.00", budget: "20700.00", variance: "4280.00" });
  });

  it("CO16: chart mapping sends a member's accounts to the parent's, whatever their codes", async () => {
    const ids = { nz: "co16-nz", us: "co16-us" };
    await createTestOrganisation(jade, ids.nz);
    await createTestOrganisation(jade, ids.us, { baseCurrency: "USD" });
    const user = { id: jade.id, email: jade.email };
    const as = <T>(org: string, work: (tx: OrgTx) => Promise<T>) => inOrganisation(org, { userId: jade.id, email: jade.email }, work);
    const journal = (org: string, postingDate: string, lines: Array<{ accountCode: string; debitAmount?: string; creditAmount?: string }>) =>
      as(org, (tx) => postJournal(tx, { idempotencyKey: key("j"), postingDate, reference: "Setup", lines }));
    const account = async (org: string, code: string, name: string, accountType: string) => (await as(org, (tx) => createAccount(tx, { code, name, accountType }))).id;
    const advertising = await account(ids.nz, "6910", "Advertising", "expense");
    const deposits = await account(ids.nz, "1290", "Deposits", "current_asset");
    await account(ids.nz, "6900", "Staff training", "expense");
    // The US office's own chart: other codes, and 6900 for something else altogether.
    const marketing = await account(ids.us, "6500", "Marketing", "expense");
    const usDeposits = await account(ids.us, "6900", "Deposits paid", "current_asset");
    const usRent = await account(ids.us, "7100", "Office rent", "expense");
    await journal(ids.nz, "2026-10-01", [{ accountCode: "1000", debitAmount: "50000.00" }, { accountCode: "3000", creditAmount: "50000.00" }]);
    await journal(ids.nz, "2026-10-10", [{ accountCode: "6910", debitAmount: "300.00" }, { accountCode: "6900", debitAmount: "700.00" }, { accountCode: "1000", creditAmount: "1000.00" }]);
    await journal(ids.us, "2026-10-01", [{ accountCode: "1000", debitAmount: "20000.00" }, { accountCode: "3000", creditAmount: "20000.00" }]);
    await journal(ids.us, "2026-10-05", [{ accountCode: "6500", debitAmount: "1000.00" }, { accountCode: "7100", debitAmount: "2000.00" }, { accountCode: "6900", debitAmount: "1500.00" }, { accountCode: "1000", creditAmount: "4500.00" }]);
    await as(ids.nz, (tx) => addExchangeRates(tx, { idempotencyKey: key("rates"), rates: [{ currencyCode: "USD", effectiveDate: "2026-10-01", rate: "1.70" }] }));
    const made = await createGroup(user, { name: "Two charts", parentOrganisationId: ids.nz, organisationIds: [ids.us] });
    const order = [ids.nz, ids.us];
    const lines = (report: ConsolidatedReport, section: string) =>
      report.sections.find((each) => each.key === section)!.lines.map((line) => [line.code, line.name, ...order.map((id) => line.amounts[id]), line.consolidated]);
    const october = { from: "2026-10-01", to: "2026-10-31" };

    // Before: each of the US office's own codes is a line of its own, and 6900 clashes.
    const before = await consolidatedProfitAndLoss(user, made.id, october);
    expect(lines(before, "expenses")).toEqual([
      ["6500", "Marketing", "0.00", "1700.00", "1700.00"],
      ["6900", "Staff training", "700.00", "0.00", "700.00"],
      ["6910", "Advertising", "300.00", "0.00", "300.00"],
      ["7100", "Office rent", "0.00", "3400.00", "3400.00"],
    ]);
    expect(before.notices.join(" ")).toContain("6900 is Staff training (an expense)");

    // What the screen shows: the accounts with nowhere to go, and the one with the same code.
    const mapping = await getChartMapping(user, made.id, ids.us);
    expect(mapping.accounts.find((each) => each.id === marketing)).toMatchObject({ code: "6500", mappedTo: null, sameCode: null, typeLabel: "Expense" });
    // 6900 is an expense in the parent and an asset here, so the same code is no match.
    expect(mapping.accounts.find((each) => each.id === usDeposits)).toMatchObject({ sameCode: null });
    expect(mapping.accounts.find((each) => each.code === "1000")?.sameCode).toBe(mapping.parentAccounts.find((each) => each.code === "1000")?.id);

    // An account can only go to one of the same kind, and the parent has no mapping of its own.
    await expect(setChartMapping(user, made.id, { organisationId: ids.us, maps: [{ accountId: marketing, parentAccountId: deposits }] })).rejects.toThrow(
      "6500 Marketing is an expense account and 1290 Deposits is an asset account. An account can only go to one of the same kind.",
    );
    await expect(setChartMapping(user, made.id, { organisationId: ids.nz, maps: [] })).rejects.toThrow("The parent's chart is the one the others are mapped to");
    await expect(setChartMapping(user, made.id, { organisationId: ids.us, maps: [{ accountId: marketing, parentAccountId: "999999" }] })).rejects.toThrow("The parent has no such account");

    const saved = await setChartMapping(user, made.id, {
      organisationId: ids.us,
      maps: [
        { accountId: marketing, parentAccountId: advertising },
        { accountId: usDeposits, parentAccountId: deposits },
      ],
    });
    expect(saved.accounts.find((each) => each.id === marketing)?.mappedTo).toBe(advertising);

    // After: Marketing adds up on Advertising; the deposit is on the parent's Deposits; nothing clashes.
    const after = await consolidatedProfitAndLoss(user, made.id, october);
    expect(lines(after, "expenses")).toEqual([
      ["6900", "Staff training", "700.00", "0.00", "700.00"],
      ["6910", "Advertising", "300.00", "1700.00", "2000.00"],
      ["7100", "Office rent", "0.00", "3400.00", "3400.00"],
    ]);
    expect(after.notices).toEqual([]);
    expect(after.totals.at(-1)?.consolidated).toBe(before.totals.at(-1)?.consolidated);
    const sheet = await consolidatedBalanceSheet(user, made.id, { asAt: "2026-10-31" });
    expect(lines(sheet, "assets").find((line) => line[0] === "1290")).toEqual(["1290", "Deposits", "0.00", "2550.00", "2550.00"]);
    expect(lines(sheet, "assets").some((line) => line[0] === "6900")).toBe(false);
    expect(sheet.totals[0].consolidated).toBe(sheet.totals[1].consolidated);
    expect(sheet.notices).toEqual([]);

    // The member's budget follows its accounts.
    await as(ids.us, async (tx) => {
      const overall = (await listBudgets(tx))[0];
      await setBudgetAmounts(tx, overall.id, { version: (await getBudget(tx, overall.id)).budget.version, amounts: [{ accountCode: "6500", month: "2026-10", amount: "800.00" }] });
    });
    await setBudgetRate(user, made.id, { currencyCode: "USD", month: "2026-10", rate: "1.5" });
    const versus = await consolidatedBudgetVsActual(user, made.id, october);
    expect(versus.lines.find((line) => line.code === "6910")).toEqual({ code: "6910", name: "Advertising", actual: "2000.00", budget: "1200.00", variance: "800.00" });

    // A map whose parent account has gone is set aside, and the report says so.
    await coreQuery("insert into consolidation_account_maps (group_id, organisation_id, account_id, parent_account_id, changed_by_email) values ($1, $2, $3, 999999, 'test@example.com')", [made.id, ids.us, usRent]);
    const stale = await consolidatedProfitAndLoss(user, made.id, october);
    expect(lines(stale, "expenses").find((line) => line[0] === "7100")).toEqual(["7100", "Office rent", "0.00", "3400.00", "3400.00"]);
    expect(stale.notices).toEqual(["Some chart mapping no longer fits (1 in Test co16-us): the parent's account was removed or changed kind. Those accounts are back on their own codes. Check Chart mapping."]);
    expect((await getChartMapping(user, made.id, ids.us)).accounts.find((each) => each.id === usRent)).toMatchObject({ mappedTo: null, stale: true });

    // CO17. Several accounts on one line must not eliminate unrelated trading.
    await setChartMapping(user, made.id, { organisationId: ids.us, maps: [{ accountId: usRent, parentAccountId: advertising }] });
    const mark = (accounts: string[]) => as(ids.us, (tx) => setIntercompany(tx, {
      accounts: accounts.map((accountId) => ({ accountId, counterpartOrganisationId: ids.nz })),
    }));
    await mark([marketing]);
    const mixed = await consolidatedProfitAndLoss(user, made.id, october);
    expect(lines(mixed, "expenses").find(([code]) => code === "6910")).toEqual(["6910", "Advertising", "300.00", "5100.00", "3700.00"]);
    expect(mixed.workpaper?.profit).toMatchObject({ combined: "-6100.00", automatic: "1700.00", restored: "-1700.00", unexplained: "0.00" });
    expect(mixed.workpaper?.pairs[0]).toMatchObject({ status: "one_sided", sources: [{ label: "6500", groupKey: "6910", local: "1000.00", group: "1700.00" }] });
    expect((await consolidatedProfitAndLoss(user, made.id, october)).workpaper).toEqual(mixed.workpaper);
    await mark([marketing, usRent]);
    expect((await consolidatedProfitAndLoss(user, made.id, october)).workpaper?.profit?.automatic).toBe("5100.00");
    // A bank balance on the same asset line is external. Only the
    // USD 1,500 deposit is removed, leaving USD 15,500 × 1.70.
    const bankId = mapping.accounts.find((a) => a.code === "1000")!.id;
    await setChartMapping(user, made.id, { organisationId: ids.us, maps: [{ accountId: bankId, parentAccountId: deposits }] });
    await mark([usDeposits]);
    const mixedAssets = await consolidatedBalanceSheet(user, made.id, { asAt: october.to });
    expect(lines(mixedAssets, "assets").find(([code]) => code === "1290")).toEqual(["1290", "Deposits", "0.00", "28900.00", "26350.00"]);
    expect(mixedAssets.totals[0].consolidated).toBe(mixedAssets.totals[1].consolidated);
    await mark([]);

    // Taking a map away puts the account back on its own code.
    await setChartMapping(user, made.id, { organisationId: ids.us, maps: [{ accountId: marketing, parentAccountId: null }, { accountId: usRent, parentAccountId: null }] });
    expect(lines(await consolidatedProfitAndLoss(user, made.id, october), "expenses").map((line) => line[0])).toEqual(["6500", "6900", "6910", "7100"]);
  });

  it("CO11: consolidated budget vs actual at the budget rates", async () => {
    const w = await setup();
    const made = await group(w);
    const budget = (org: string, amount: string) =>
      w.as(org, async (tx) => {
        const overall = (await listBudgets(tx))[0];
        await setBudgetAmounts(tx, overall.id, { version: (await getBudget(tx, overall.id)).budget.version, amounts: [{ accountCode: "4000", month: "2026-10", amount }] });
      });
    await budget(w.ids.pty, "4500.00");
    await budget(w.ids.retail, "18000.00");
    await expect(consolidatedBudgetVsActual(w.user, made.id, { from: "2026-10-01", to: "2026-10-31" })).rejects.toThrow("Enter the budget exchange rates: AUD for 2026-10.");
    await setBudgetRate(w.user, made.id, { currencyCode: "AUD", month: "2026-10", rate: "1.1" });
    const report = await consolidatedBudgetVsActual(w.user, made.id, { from: "2026-10-01", to: "2026-10-31" });
    expect(report.lines.find((line) => line.code === "4000")).toMatchObject({ actual: "25600.00", budget: "22950.00", variance: "2650.00" });
  });

  it("FX1: ECB rates come into the exchange rates list, worked out through the euro; typed rates stay", async () => {
    const w = await setup();
    const xml = `<?xml version="1.0"?><gesmes:Envelope><Cube>
      <Cube time="2026-10-05"><Cube currency="USD" rate="1.0900"/><Cube currency="NZD" rate="1.9000"/><Cube currency="AUD" rate="1.7000"/></Cube>
      <Cube time="2026-10-02"><Cube currency="USD" rate="1.0800"/><Cube currency="NZD" rate="1.8800"/><Cube currency="AUD" rate="1.6900"/></Cube>
    </Cube></gesmes:Envelope>`;
    const days = parseEcbXml(xml);
    expect(days.map((day) => day.date)).toEqual(["2026-10-05", "2026-10-02"]);
    expect([ecbCrossRate(days[0], "NZD", "AUD"), ecbCrossRate(days[0], "AUD", "NZD"), ecbCrossRate(days[0], "NZD", "EUR"), ecbCrossRate(days[0], "NZD", "XYZ")]).toEqual(["1.117647", "0.894737", "1.9", null]);
    setEcbFetchForTests(async () => new Response(xml, { status: 200 }));
    const holdings = (await getOrganisation(w.ids.holdings))!;
    const pty = (await getOrganisation(w.ids.pty))!;
    // Off: nothing is added.
    expect((await refreshEcbRates(holdings)).added).toBe(0);
    await w.as(w.ids.holdings, (tx) => updateEcbSettings(tx, { enabled: true }, "2026-10-05"));
    expect((await refreshEcbRates(holdings)).added).toBe(1);
    const aud = (await w.as(w.ids.holdings, (tx) => listedRates(tx, ["AUD"]))).get("AUD")!;
    expect(aud.find((entry) => entry.date === "2026-10-05")).toEqual({ rate: "1.117647", date: "2026-10-05", until: null, label: "ECB" });
    // A rate already there for the date (typed) is never replaced, and running again adds nothing.
    await w.as(w.ids.pty, (tx) => addExchangeRates(tx, { idempotencyKey: key("rate"), rates: [{ currencyCode: "NZD", effectiveDate: "2026-10-05", rate: "0.9" }] }));
    await w.as(w.ids.pty, (tx) => updateEcbSettings(tx, { enabled: true, extraCurrencies: ["NZD", "USD"] }, "2026-10-02"));
    expect((await refreshEcbRates(pty)).added).toBe(3);
    const ptyRates = await w.as(w.ids.pty, (tx) => listedRates(tx, ["NZD", "USD"]));
    expect(ptyRates.get("NZD")).toEqual([
      { rate: "0.9", date: "2026-10-05", until: null, label: "Exchange rates list" },
      { rate: "0.898936", date: "2026-10-02", until: null, label: "ECB" },
    ]);
    expect(ptyRates.get("USD")!.map((entry) => [entry.date, entry.rate])).toEqual([
      ["2026-10-05", "1.559633"],
      ["2026-10-02", "1.564815"],
    ]);
    expect((await w.as(w.ids.pty, (tx) => applyEcbRates(tx, days))).added).toBe(0);
    // When the ECB can't be reached, the settings say so.
    setEcbFetchForTests(async () => new Response("down", { status: 503 }));
    const failed = await refreshEcbRates(holdings);
    expect(failed.error).toContain("HTTP 503");
  });
});
