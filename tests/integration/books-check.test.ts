import { afterAll, beforeAll, expect, it } from "vitest";
import * as booksCheckRoute from "@/app/api/ledger/books-check/route";
import type { SessionUser } from "@/lib/auth/sessions";
import { approveBill, createBill, voidBill } from "@/lib/bills/service";
import { type Contact, createContact } from "@/lib/contacts/service";
import type { Actor, OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { booksCheck, checkBalance, uncheckBalance } from "@/lib/ledger/books-check";
import { aiEntries, checkEntries, type EntryView, uncheckEntries } from "@/lib/ledger/books-check-entries";
import { postJournal } from "@/lib/ledger/journals";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, key, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const VIA = 'AI app "Claude"';
const MAY = "2026-05-31";

/** Examples BC1-BC9 in docs/ACCOUNTING-EXAMPLES.md. Each test gets its own organisation. */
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
    const journal = async (as: typeof asAi, postingDate: string, debit: string, credit: string, amount: string) =>
      (await as((tx) =>
        postJournal(tx, {
          idempotencyKey: key("journal"), postingDate, reference: "J",
          lines: [{ accountCode: debit, debitAmount: amount, creditAmount: "" }, { accountCode: credit, debitAmount: "", creditAmount: amount }],
        }),
      )).journal.id;
    const entries = (view: EntryView, asAt = MAY) => asPerson((tx) => aiEntries(tx, { asAt, view }));
    const check = (periodEnd = MAY) => asPerson((tx) => booksCheck(tx, { periodEnd }));
    return { org, asPerson, asAi, bill, journal, entries, check };
  }

  it("BC1, BC2: lists what the AI posted, with the unusual ones to look at first and why", async () => {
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
    await w.journal(w.asAi, "2026-05-24", "6010", "3000", "10.00");
    expect((await w.entries("look")).entries[0].reasons).toEqual(["Manual journal"]);
    // Dated after the month end: not this month's.
    expect((await w.entries("look", "2026-04-30")).counts).toEqual({ look: 0, routine: 0, query: 0, checked: 0 });
  });

  it("BC1: an AI's voided entry is left out, but its void of a person's entry is listed", async () => {
    const w = await setup();
    const own = await w.bill(w.asAi, "2026-05-01", "120.00");
    const persons = await w.bill(w.asPerson, "2026-05-02", "80.00");
    await w.asAi((tx) => voidBill(tx, own, { voidDate: "2026-05-03", idempotencyKey: key("void") }));
    expect((await w.entries("look")).counts).toEqual({ look: 0, routine: 0, query: 0, checked: 0 });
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
    const persons = await w.journal(w.asPerson, "2026-05-02", "6010", "3000", "30.00");
    await expect(w.asAi((tx) => checkEntries(tx, { journalIds: [first], status: "checked" }))).rejects.toThrow("an AI can't check its own work");
    await expect(w.asPerson((tx) => checkEntries(tx, { journalIds: [second], status: "query" }))).rejects.toThrow("Say what needs looking into");
    await expect(w.asPerson((tx) => checkEntries(tx, { journalIds: [persons], status: "checked" }))).rejects.toThrow("Only entries an AI posted");
    await w.asPerson((tx) => checkEntries(tx, { journalIds: [first], status: "checked" }));
    await w.asPerson((tx) => checkEntries(tx, { journalIds: [second], status: "query", note: "Is this drawings?" }));
    const query = await w.entries("query");
    expect(query.counts).toEqual({ look: 0, routine: 0, query: 1, checked: 1 });
    expect(query.entries[0].check).toMatchObject({ status: "query", note: "Is this drawings?", byEmail: owner.email });
    await w.asPerson((tx) => uncheckEntries(tx, { journalIds: [first] }));
    expect((await w.entries("look")).counts).toEqual({ look: 1, routine: 0, query: 1, checked: 0 });
    const events = await w.asPerson((tx) => tx.query<{ event_type: string }>("select event_type from audit_events where event_type like 'books_check.%' order by id"));
    expect(events.rows.map((row) => row.event_type)).toEqual(["books_check.entry_checked", "books_check.entry_queried", "books_check.entry_unchecked"]);

    const cookie = await sessionCookieFor(viewer);
    const refused = await booksCheckRoute.POST(
      apiRequest("/api/ledger/books-check", { method: "POST", cookie, body: { organisationId: w.org, action: "check_entries", journalIds: [first], status: "checked" } }), undefined,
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
});
