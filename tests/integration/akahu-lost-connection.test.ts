import { afterAll, beforeAll, expect, it } from "vitest";
import type { SessionUser } from "@/lib/auth/sessions";
import { getBankAccount, listBankAccounts, listStatementLines } from "@/lib/bank/accounts";
import { setAkahuFetchForTests } from "@/lib/bank/akahu/client";
import { linkBankFeed, saveAkahuSettings } from "@/lib/bank/akahu/settings";
import { syncBankFeedAccount } from "@/lib/bank/akahu/sync";
import type { OrgTx } from "@/lib/db/org-transaction";
import { listTopBarNotices } from "@/lib/notices/top-bar";
import { getOrganisation } from "@/lib/organisations/registry";
import { createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, startTestServer, type TestServer } from "../helpers/test-server";

/** Examples BK47-BK48 in docs/ACCOUNTING-EXAMPLES.md: Akahu answers, but the bank behind it doesn't. */
describeWithDatabase("an Akahu account that lost its bank connection (BK47, BK48)", () => {
  const org = "akahu-lost-co";
  let server: TestServer;
  let owner: SessionUser;
  let bankId = "";
  const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(org, { userId: owner.id, email: owner.email }, work);
  const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
  const day = (iso: string) => iso.slice(0, 10);
  const akahu = { status: "ACTIVE", current: 1000, refreshed: { balance: hoursAgo(1), transactions: hoursAgo(1) }, items: [] as object[] };
  const item = (id: string, amount: number, hours: number) => ({ _id: id, _account: "acc_1", date: hoursAgo(hours), description: "Z ENERGY", amount });
  const sync = async () => syncBankFeedAccount((await getOrganisation(org))!, bankId);
  const account = () => as((tx) => getBankAccount(tx, bankId));

  beforeAll(async () => {
    process.env.TOHYEE_SECRET_KEY = "test-secret-key-that-is-long-enough-123456";
    server = await startTestServer();
    owner = await createTestUser("akahu-lost@example.com");
    await createTestOrganisation(owner, org);
    bankId = (await as((tx) => listBankAccounts(tx))).find((entry) => entry.code === "1000")!.id;
    setAkahuFetchForTests(async (url) =>
      Response.json(
        url.includes("/transactions")
          ? { success: true, items: akahu.items, cursor: { next: null } }
          : { success: true, items: [{ _id: "acc_1", name: "Business", type: "CHECKING", status: akahu.status, balance: { current: akahu.current }, refreshed: akahu.refreshed }] },
      ),
    );
    await as((tx) => saveAkahuSettings(tx, { appToken: "app_token_abc", userToken: "user_token_xyz" }, null));
    await as((tx) => linkBankFeed(tx, bankId, { akahuAccountId: "acc_1", akahuAccountName: "Business", startDate: day(hoursAgo(24 * 20)) }));
  });
  afterAll(async () => {
    setAkahuFetchForTests(null);
    await server?.teardown();
  });

  it("BK47: the feed fails with how to reconnect, the balance keeps its date, and what did arrive is saved", async () => {
    akahu.items = [item("t1", -46, 100)];
    await sync();
    const before = await account();
    expect(before.feed).toMatchObject({ lastSyncStatus: "ok", stale: false });
    expect(new Date(before.statementBalanceAt!).toISOString()).toBe(akahu.refreshed.balance);

    akahu.status = "INACTIVE";
    akahu.current = 900;
    akahu.refreshed = { balance: hoursAgo(0), transactions: hoursAgo(0) };
    akahu.items.push(item("t2", -12.5, 60));
    await expect(sync()).rejects.toThrow("Akahu has lost its connection to this bank, so nothing new is coming in. Reconnect it at my.akahu.nz. The last line Akahu had was added.");
    const after = await account();
    expect(after.feed).toMatchObject({ active: true, lastSyncStatus: "failed", lastSyncError: expect.stringContaining("Reconnect it at my.akahu.nz") });
    expect([after.statementBalance, after.statementBalanceAt]).toEqual([before.statementBalance, before.statementBalanceAt]);
    expect((await as((tx) => listStatementLines(tx, bankId, { status: "all" }))).lines).toHaveLength(2);
    expect((await as((tx) => listTopBarNotices(tx, "owner"))).map((notice) => notice.id)).toContain("bank-feeds-reconnect");

    akahu.status = "ACTIVE";
    await sync();
    expect(await account()).toMatchObject({ statementBalance: "900.00", feed: { lastSyncStatus: "ok", lastSyncError: null } });
  });

  it("BK48: syncing well with an account Akahu last refreshed 5 days ago still shows as not syncing", async () => {
    akahu.refreshed = { balance: hoursAgo(5 * 24), transactions: hoursAgo(5 * 24) };
    await sync();
    const stale = await account();
    expect(stale.feed).toMatchObject({ lastSyncStatus: "ok", stale: true });
    expect(new Date(stale.statementBalanceAt!).toISOString()).toBe(akahu.refreshed.balance);
    expect((await as((tx) => listTopBarNotices(tx, "owner"))).map((notice) => notice.id)).toContain("bank-feeds-stale");
    akahu.refreshed = { balance: hoursAgo(3 * 24), transactions: hoursAgo(3 * 24) };
    await sync();
    expect((await account()).feed.stale).toBe(false);
  });
});
