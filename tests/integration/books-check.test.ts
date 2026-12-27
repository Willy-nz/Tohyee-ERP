import { afterAll, beforeAll, expect, it } from "vitest";
import * as booksCheckRoute from "@/app/api/ledger/books-check/route";
import type { SessionUser } from "@/lib/auth/sessions";
import { approveBill, createBill, voidBill } from "@/lib/bills/service";
import { type Contact, createContact } from "@/lib/contacts/service";
import type { Actor, OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { booksCheck, checkBalance, uncheckBalance } from "@/lib/books-check/books-check";
import { checkEntries, type EntrySet, entriesToCheck, type EntryView, uncheckEntries } from "@/lib/books-check/books-check-entries";
import { checkMatches, looksLike, matchesToCheck } from "@/lib/books-check/books-check-matches";
import { listBankAccounts, listStatementLines } from "@/lib/bank/accounts";
import { importStatementFile } from "@/lib/bank/imports";
import { reconcileStatementLine } from "@/lib/bank/reconcile";
import { compareSpreading } from "@/lib/spreading/compare";
import { postSpreadMonth } from "@/lib/spreading/runs";
import { createSpreadItem, saveSpreadingSettings } from "@/lib/spreading/service";
import { postJournal } from "@/lib/ledger/journals";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, key, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const VIA = 'AI app "Claude"';
const MAY = "2026-05-31";

/** Examples BC1-BC13 in docs/ACCOUNTING-EXAMPLES.md. Each test gets its own organisation. */
describeWithDatabase("books check", () => {
  let server: TestServer;
  let owner: SessionUser;
  let viewer: SessionUser;
  let organisations = 0;

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("check-owner@example.com", { serverAdmin: true });
    viewer = await createTestUser("check-viewer@example.com");
  });
  afterAll(async () => {
    await server?.teardown();
  });

  async function setup() {
    organisations += 1;
    const org = `books-check-${organisations}`;
    await createTestOrganisation(owner, org);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'viewer')", [org, viewer.id]);
    const person: Actor = { userId: owner.id, email: owner.email };
    const asPerson = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(org, person, work);
    const asAi = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(org, { ...person, via: VIA }, work);
    const paw: Contact = (await asPerson((tx) => createContact(tx, { idempotencyKey: key("contact"), name: "Paw Supplies", isSupplier: true }))).contact;
    const bill = async (as: typeof asAi, billDate: string, unitPrice: string, accountCode = "6010") => {
      const made = await as((tx) =>
        createBill(tx, {
          idempotencyKey: key("bill"), contactId: paw.id, billDate, dueDate: "2026-07-20", supplierInvoiceNumber: key("PS"), amountsMode: "exclusive",
          lines: [{ description: "Supplies", quantity: "1", unitPrice, accountCode, taxCode: "GST" }],
        }),
      );
      await as((tx) => approveBill(tx, made.bill.id, { idempotencyKey: key("approve"), approveDespiteWarnings: true }));
      return made.bill.id;
    };
    const journal = async (as: typeof asAi, postingDate: string, debit: string, credit: string, amount: string, description: string | null = "Made-up reason") =>
      (await as((tx) =>
        postJournal(tx, {
          idempotencyKey: key("journal"), postingDate, reference: "J", description,
          lines: [{ accountCode: debit, debitAmount: amount, creditAmount: "" }, { accountCode: credit, debitAmount: "", creditAmount: amount }],
        }),
      )).journal.id;
    const entries = (view: EntryView, asAt = MAY, set: EntrySet = "transactions") => asPerson((tx) => entriesToCheck(tx, { asAt, view, set }));
    const journals = (view: EntryView) => entries(view, MAY, "journals");
    const check = (periodEnd = MAY) => asPerson((tx) => booksCheck(tx, { periodEnd }, [compareSpreading]));
    return { org, asPerson, asAi, bill, journal, entries, journals, check };
  }

  it("BC1, BC2: lists what the AI and people posted, with the unusual ones to look at first and why", async () => {
    const w = await setup();
    await w.bill(w.asPerson, "2026-03-01", "100.00");
    await w.bill(w.asPerson, "2026-04-01", "100.00");
    await w.bill(w.asAi, "2026-05-01", "120.00");
    await w.bill(w.asAi, "2026-05-10", "130.00", "6020");
    await w.bill(w.asAi, "2026-05-20", "6000.00");
    await w.bill(w.asAi, "2026-05-23", "6000.00");
    const routine = await w.entries("routine");
    expect(routine.counts).toEqual({ look: 3, routine: 1, query: 0, checked: 0 });
    expect(routine.entries).toMatchObject([{ postingDate: "2026-05-01", total: "138.00", via: VIA, reasons: [], source: { kind: "bill", contactName: "Paw Supplies" } }]);
    expect(routine.entries[0].lines.map((line) => [line.accountCode, line.debit, line.credit])).toEqual(
      expect.arrayContaining([["6010", "120.00", "0.00"], ["2100", "18.00", "0.00"], ["2000", "0.00", "138.00"]]),
    );
    expect(routine.entries[0].codedTo).toEqual(["6010 Accounting fees"]);
    const look = (await w.entries("look")).entries;
    const twice = "Might be a duplicate: same contact and amount within a few days";
    expect(look.map((entry) => [entry.postingDate, entry.reasons])).toEqual([
      ["2026-05-23", [twice]],
      ["2026-05-20", [twice, "Much bigger than usual for Paw Supplies"]],
      ["2026-05-10", [expect.stringMatching(/^First time Paw Supplies has gone to 6020 /)]],
    ]);
    // Dated after the month end: not this month's.
    // April has the person's own bill. June has none of theirs, but still the AI's nobody has checked.
    expect((await w.entries("routine", "2026-04-30")).entries).toMatchObject([{ postingDate: "2026-04-01", via: null, postedByEmail: owner.email }]);
    expect((await w.entries("look", "2026-06-30")).counts).toEqual({ look: 3, routine: 1, query: 0, checked: 0 });
  });

  it("BC1: an AI's voided entry is left out, but its void of a person's entry is listed", async () => {
    const w = await setup();
    const own = await w.bill(w.asAi, "2026-05-01", "120.00");
    const persons = await w.bill(w.asPerson, "2026-05-02", "80.00");
    await w.asAi((tx) => voidBill(tx, own, { voidDate: "2026-05-03", idempotencyKey: key("void") }));
    expect((await w.entries("look")).counts).toEqual({ look: 0, routine: 1, query: 0, checked: 0 });
    await w.asAi((tx) => voidBill(tx, persons, { voidDate: "2026-05-03", idempotencyKey: key("void") }));
    const look = await w.entries("look");
    expect(look.entries.map((entry) => entry.reasons)).toEqual([["Undid an entry the AI didn't make"]]);
  });

  it("BC3: the same amount a week apart isn't a duplicate", async () => {
    const w = await setup();
    await w.bill(w.asAi, "2026-05-01", "50.00");
    await w.bill(w.asAi, "2026-05-08", "50.00");
    expect((await w.entries("routine")).counts).toMatchObject({ look: 0, routine: 2 });
  });

  it("BC2: a first entry of 5,000.00 or more is large; a contact's usual big one, and paying it, aren't", async () => {
    const w = await setup();
    await w.bill(w.asAi, "2026-03-01", "6000.00");
    await w.bill(w.asAi, "2026-04-01", "6100.00");
    expect((await w.entries("look")).entries.map((entry) => [entry.postingDate, entry.reasons])).toEqual([["2026-03-01", ["Large amount"]]]);
    expect((await w.entries("routine")).entries.map((entry) => entry.postingDate)).toEqual(["2026-04-01"]);
  });

  it("BC4, BC5: a person checks or queries entries; an AI and a viewer can't", async () => {
    const w = await setup();
    const first = await w.journal(w.asAi, "2026-05-01", "6010", "3000", "10.00");
    const second = await w.journal(w.asAi, "2026-05-02", "6010", "3000", "20.00");
    await expect(w.asAi((tx) => checkEntries(tx, { ids: [first], status: "checked" }))).rejects.toThrow("an AI can't check its own work");
    await expect(w.asPerson((tx) => checkEntries(tx, { ids: [second], status: "query" }))).rejects.toThrow("Say what needs looking into");
    await expect(w.asPerson((tx) => checkEntries(tx, { ids: ["999999"], status: "checked" }))).rejects.toThrow("wasn't found");
    await w.asPerson((tx) => checkEntries(tx, { ids: [first], status: "checked" }));
    await w.asPerson((tx) => checkEntries(tx, { ids: [second], status: "query", note: "Is this drawings?" }));
    const query = await w.journals("query");
    expect(query.counts).toMatchObject({ query: 1, checked: 1 });
    expect(query.entries[0].check).toMatchObject({ status: "query", note: "Is this drawings?", byEmail: owner.email });
    await w.asPerson((tx) => uncheckEntries(tx, { ids: [first] }));
    expect((await w.journals("query")).counts).toMatchObject({ query: 1, checked: 0 });
    const events = await w.asPerson((tx) => tx.query<{ event_type: string }>("select event_type from audit_events where event_type like 'books_check.%' order by id"));
    expect(events.rows.map((row) => row.event_type)).toEqual(["books_check.entry_checked", "books_check.entry_queried", "books_check.entry_unchecked"]);

    const cookie = await sessionCookieFor(viewer);
    const refused = await booksCheckRoute.POST(
      apiRequest("/api/ledger/books-check", { method: "POST", cookie, body: { organisationId: w.org, action: "check_entries", ids: [first], status: "checked" } }), undefined,
    );
    expect(refused.status).toBe(403);
  });

  it("BC6, BC7: compares what it can, and a person's tick lapses when the balance changes", async () => {
    const w = await setup();
    await w.journal(w.asPerson, "2026-05-01", "1000", "3000", "1000.00");
    await w.bill(w.asPerson, "2026-05-02", "100.00");
    const find = async (code: string, periodEnd = MAY) => (await w.check(periodEnd)).balances.find((entry) => entry.code === code)!;
    expect(await find("2000")).toMatchObject({ balance: "-115.00", state: "agrees", automatic: true });
    expect(await find("1000")).toMatchObject({ balance: "1000.00", state: "differs", automatic: true });
    // The credit card has never been used: not listed, rather than "agrees".
    const banks = await w.asPerson((tx) => tx.query<{ code: string }>("select code from accounts where account_type in ('bank', 'credit_card') and code <> '1000'"));
    for (const { code } of banks.rows) expect(await find(code)).toBeUndefined();
    const equity = await find("3000");
    expect(equity).toMatchObject({ balance: "-1000.00", state: "to_check", automatic: false });
    const tick = { accountId: equity.accountId, periodEnd: MAY, balance: "-1000.00", note: "Agreed to the bank deposit" };
    await expect(w.asAi((tx) => checkBalance(tx, tick))).rejects.toThrow("an AI can't check");
    await expect(w.asPerson((tx) => checkBalance(tx, { ...tick, note: " " }))).rejects.toThrow("note is required");
    await w.asPerson((tx) => checkBalance(tx, tick));
    expect(await find("3000")).toMatchObject({ state: "checked", detail: "Agreed to the bank deposit" });
    // Nothing posted to it in June, so May's check still stands.
    expect(await find("3000", "2026-06-30")).toMatchObject({ state: "checked", detail: "No change since May 2026: Agreed to the bank deposit" });
    await w.journal(w.asPerson, "2026-06-05", "1000", "3000", "1.00");
    expect(await find("3000", "2026-06-30")).toMatchObject({ state: "to_check" });
    await w.journal(w.asPerson, "2026-05-20", "1000", "3000", "50.00");
    expect(await find("3000")).toMatchObject({ balance: "-1050.00", state: "changed", check: { balance: "-1000.00" } });
    await expect(w.asPerson((tx) => checkBalance(tx, tick))).rejects.toThrow("is now -1050.00, not -1000.00");
    await w.asPerson((tx) => uncheckBalance(tx, tick));
    expect(await find("3000")).toMatchObject({ state: "to_check", check: null });
  });

  it("BC8, BC9: lists accounts unlike the three months before, and the period close checks", async () => {
    const w = await setup();
    const months: Array<[string, string, string, string]> = [
      ["2026-02-10", "100.00", "1000.00", "2000.00"],
      ["2026-03-10", "200.00", "1000.00", "2000.00"],
      ["2026-04-10", "300.00", "1000.00", "2000.00"],
      ["2026-05-10", "900.00", "1400.00", "2600.00"],
    ];
    for (const [date, a, b, c] of months) {
      await w.journal(w.asPerson, date, "6010", "3000", a);
      await w.journal(w.asPerson, date, "6020", "3000", b);
      await w.journal(w.asPerson, date, "6040", "3000", c);
    }
    const may = await w.check();
    expect(may.unusual).toMatchObject([{ code: "6010", month: "900.00", usual: "200.00", difference: "700.00" }]);
    expect(may.checks.map((entry) => entry.key)).toContain("gst");
    expect((await w.check("2026-04-30")).unusual).toBeNull();
    // Once the books have last May, an account that was like this then is seasonal, not unusual.
    await w.journal(w.asPerson, "2025-05-10", "6010", "3000", "850.00");
    expect((await w.check()).unusual?.map((entry) => entry.code)).not.toContain("6010");
  });

  it("BC10: journals by the AI, and by people in the month, with why to look", async () => {
    const w = await setup();
    // How long ago May was depends on when the test runs.
    const backdated = (reasons: string[]) => reasons.filter((reason) => !reason.startsWith("Backdated"));
    await w.journal(w.asAi, "2026-04-10", "6010", "3000", "10.00");
    await w.journal(w.asPerson, "2026-04-11", "6010", "3000", "11.00");
    await w.journal(w.asPerson, "2026-05-12", "6010", "3000", "12.00");
    await w.journal(w.asAi, "2026-05-13", "1100", "4000", "13.00");
    await w.journal(w.asAi, "2026-05-14", "6010", "3000", "14.00", null);
    const all = [...(await w.journals("look")).entries, ...(await w.journals("routine")).entries].sort((a, b) => a.postingDate.localeCompare(b.postingDate));
    expect(all.map((entry) => [entry.postingDate, entry.via, backdated(entry.reasons)])).toEqual([
      ["2026-04-10", VIA, []],
      ["2026-05-12", null, []],
      ["2026-05-13", VIA, ["Straight to 1100 Accounts receivable, which Tohyee keeps itself"]],
      ["2026-05-14", VIA, ["No description"]],
    ]);
    expect((await w.entries("look")).counts).toEqual({ look: 0, routine: 0, query: 0, checked: 0 });
  });

  it("BC11: matched bank lines, and why one might be wrong", async () => {
    const w = await setup();
    const bankId = (await w.asPerson((tx) => listBankAccounts(tx)))[0].id;
    const made = [
      await w.journal(w.asPerson, "2026-05-04", "1000", "3000", "40.00"),
      await w.journal(w.asPerson, "2026-04-14", "1000", "3000", "50.00"),
    ];
    const csv = "Date,Amount,Payee,Description\n04/05/2026,40.00,Aroha,Deposit\n05/05/2026,50.00,Aroha,Deposit\n";
    await w.asPerson((tx) => importStatementFile(tx, bankId, { source: "test", idempotencyKey: key("import"), fileName: "may.csv", fileBase64: Buffer.from(csv).toString("base64") }));
    const lines = (await w.asPerson((tx) => listStatementLines(tx, bankId, {}))).lines;
    for (const [index, amount] of ["40.00", "50.00"].entries()) {
      const line = lines.find((entry) => entry.amount === amount)!;
      const journalLine = (await w.asPerson((tx) => tx.query<{ id: string }>("select id::text from ledger_journal_lines where journal_id = $1 and debit_amount > 0", [made[index]]))).rows[0].id;
      await w.asAi((tx) => reconcileStatementLine(tx, line.id, { source: "test", idempotencyKey: key("match"), kind: "match", journalLineIds: [journalLine] }));
    }
    const look = await w.asPerson((tx) => matchesToCheck(tx, { asAt: MAY, view: "look" }));
    expect(look.counts).toEqual({ look: 1, routine: 1, query: 0, checked: 0 });
    expect(look.matches).toMatchObject([{ lineDate: "2026-05-05", amount: "50.00", via: VIA, reasons: ["21 days apart"], matched: [{ date: "2026-04-14" }] }]);
    const ids = [look.matches[0].reconciliationId];
    await expect(w.asAi((tx) => checkMatches(tx, { ids, status: "checked" }))).rejects.toThrow("an AI can't check");
    await w.asPerson((tx) => checkMatches(tx, { ids, status: "checked" }));
    expect((await w.check()).matches).toEqual({ look: 0, routine: 1, query: 0, checked: 1 });
    // A person's match is listed for its month only.
    const own = await w.journal(w.asPerson, "2026-05-06", "1000", "3000", "60.00");
    await w.asPerson((tx) => importStatementFile(tx, bankId, { source: "test", idempotencyKey: key("import"), fileName: "more.csv", fileBase64: Buffer.from("Date,Amount,Payee,Description\n06/05/2026,60.00,Aroha,Deposit\n").toString("base64") }));
    const line = (await w.asPerson((tx) => listStatementLines(tx, bankId, {}))).lines.find((entry) => entry.amount === "60.00")!;
    const ownLine = (await w.asPerson((tx) => tx.query<{ id: string }>("select id::text from ledger_journal_lines where journal_id = $1 and debit_amount > 0", [own]))).rows[0].id;
    await w.asPerson((tx) => reconcileStatementLine(tx, line.id, { source: "test", idempotencyKey: key("match"), kind: "match", journalLineIds: [ownLine] }));
    expect((await w.asPerson((tx) => matchesToCheck(tx, { asAt: MAY, view: "routine" }))).matches[0]).toMatchObject({ amount: "60.00", via: null, matchedByEmail: owner.email });
    expect((await w.check("2026-06-30")).matches).toEqual({ look: 0, routine: 1, query: 0, checked: 1 });
  });

  it("BC11: compares the bank's name with the contact's the way banks write them", () => {
    expect(looksLike("RIDGEVIEWVET DD 8841", "Ridgeview Vets Ltd", "")).toBe(true);
    expect(looksLike("KOTUKU ENG", "Kōtuku Engineering", "")).toBe(true);
    expect(looksLike("D J SMITH INV-0042", "Taieri Stock Agents Ltd", "INV-0042")).toBe(true);
    expect(looksLike("COUNTDOWN MOSGIEL", "Ridgeview Vets Ltd", "VET-9007")).toBe(false);
  });

  it("BC12: compares spreading's accounts with the worksheet, and says when a month isn't posted", async () => {
    const w = await setup();
    await w.asPerson((tx) => saveSpreadingSettings(tx, {}));
    await w.journal(w.asPerson, "2026-05-01", "1200", "3000", "1200.00");
    await w.asPerson((tx) => createSpreadItem(tx, { idempotencyKey: key("item"), kind: "prepayment", description: "Farm insurance", targetAccountCode: "6080", amount: "1200.00", startDate: "2026-05-01", endDate: "2027-04-30" }));
    const prepaid = async () => (await w.check()).balances.find((entry) => entry.code === "1200")!;
    expect(await prepaid()).toMatchObject({ balance: "1200.00", state: "differs", detail: "Matches the Spreading worksheet today (1,200.00). 1 item hasn't been posted up to this month." });
    await w.asPerson((tx) => postSpreadMonth(tx, { idempotencyKey: key("month"), kind: "prepayment", month: "2026-05" }));
    expect(await prepaid()).toMatchObject({ balance: "1100.00", state: "agrees", detail: "Matches the Spreading worksheet today (1,100.00)." });
    // Something coded to it that isn't on the worksheet: a person can say why.
    await w.journal(w.asPerson, "2026-05-20", "1200", "3000", "80.00");
    const out = await prepaid();
    expect(out).toMatchObject({ state: "differs", detail: "Spreading worksheet 1,100.00, account 1,180.00 today: out by 80.00." });
    await w.asPerson((tx) => checkBalance(tx, { accountId: out.accountId, periodEnd: MAY, balance: "1180.00", note: "Rates, to add in June" }));
    expect(await prepaid()).toMatchObject({ state: "checked", detail: "Rates, to add in June · Spreading worksheet 1,100.00, account 1,180.00 today: out by 80.00." });
  });
});
