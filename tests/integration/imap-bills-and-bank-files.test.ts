import { Readable } from "node:stream";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { setMailHostResolverForTests } from "@/lib/analytics/mail-host";
import { setImapFactoryForTests } from "@/lib/analytics/report-email-providers";
import type { SessionUser } from "@/lib/auth/sessions";
import { listBankAccounts, listStatementLines } from "@/lib/bank/accounts";
import { checkFileFeed, createMailboxFeed } from "@/lib/bank/file-feeds";
import { listInbox } from "@/lib/bills/inbox";
import { checkInboxMailbox, createInboxMailbox } from "@/lib/bills/inbox-mailbox";
import type { OrgTx } from "@/lib/db/org-transaction";
import { migration as readAgain } from "@/lib/db/migrations/tenant/0350-read-missed-mail-and-refunds-again";
import { getOrganisation } from "@/lib/organisations/registry";
import { createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, startTestServer, type TestServer } from "../helpers/test-server";

type Attachment = { name: string; type: string; bytes: Buffer };
/** A pretend IMAP mailbox behind the real reader, so which attachments it keeps is tested too. */
const box: { uid: number; attachments: Attachment[] }[] = [];
const opened: string[] = [];
const pretendImap = () =>
  ({
    connect: async () => {},
    logout: async () => {},
    close: () => {},
    list: async () => [],
    mailbox: { uidValidity: BigInt(7), exists: box.length },
    getMailboxLock: async () => ({ release: () => {} }),
    download: async (uid: string, part: string) => {
      const file = box.find((message) => String(message.uid) === uid)!.attachments[Number(part) - 2];
      opened.push(file.name);
      return { content: Readable.from(file.bytes), meta: {} };
    },
    fetch: async function* () {
      for (const [index, message] of box.entries()) {
        yield {
          uid: message.uid,
          seq: index + 1,
          size: 1000,
          internalDate: new Date("2026-10-03T12:00:00Z"),
          envelope: { from: [{ name: "Kauri Supplies", address: "accounts@kauri.example" }], subject: "Your files" },
          headers: Buffer.from("Authentication-Results: mx.example.com; dmarc=pass header.from=kauri.example\r\n"),
          bodyStructure: {
            type: "multipart/mixed",
            childNodes: [
              { part: "1", type: "text/plain", size: 10 },
              ...message.attachments.map((file, at) => ({
                part: String(at + 2),
                type: file.type,
                size: file.bytes.length,
                encoding: "8bit",
                disposition: "attachment",
                dispositionParameters: { filename: file.name },
              })),
            ],
          },
        };
      }
    },
  }) as unknown as ReturnType<Parameters<typeof setImapFactoryForTests>[0] & object>;

const pdf: Attachment = { name: "K-200.pdf", type: "application/pdf", bytes: Buffer.from("%PDF-1.7\nKauri Supplies tax invoice K-200".padEnd(200, "."), "latin1") };
const ofx: Attachment = {
  name: "june.ofx",
  type: "application/x-ofx",
  bytes: Buffer.from(`OFXHEADER:100

<OFX><BANKTRANLIST><DTSTART>20260601<DTEND>20260601
<STMTTRN><DTPOSTED>20260601<TRNAMT>-46.00<FITID>J1<NAME>Z ENERGY
<STMTTRN><DTPOSTED>20260601<TRNAMT>115.00<FITID>J3<NAME>KORU LTD
</BANKTRANLIST></OFX>`),
};
const login = { mailKind: "imap", imapHost: "imap.example.com", imapUsername: "books@koru.example", imapPassword: "app-password-7", mailFolderId: "INBOX", mailFolderName: "Inbox" };

/** BI8 and BF11 in docs/ACCOUNTING-EXAMPLES.md: IMAP mailboxes give the same files as Gmail and Microsoft ones. */
describeWithDatabase("bills and bank files from an IMAP mailbox (BI8, BF11)", () => {
  const org = "imap-files-co";
  let server: TestServer;
  let jade: SessionUser;
  let bankId = "";
  const as = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(org, { userId: jade.id, email: jade.email }, work);
  const actor = () => ({ userId: jade.id, email: jade.email });

  beforeAll(async () => {
    process.env.TOHYEE_SECRET_KEY = "test-secret-key-that-is-long-enough-123456";
    setMailHostResolverForTests(async () => ["203.0.113.10"]);
    setImapFactoryForTests(pretendImap);
    server = await startTestServer();
    jade = await createTestUser("imap-jade@example.com");
    await createTestOrganisation(jade, org);
    bankId = (await as((tx) => listBankAccounts(tx))).find((account) => account.code === "1000")!.id;
  });
  beforeEach(() => {
    box.length = 0;
    opened.length = 0;
  });
  afterAll(async () => {
    setImapFactoryForTests(null);
    setMailHostResolverForTests(null);
    await server?.teardown();
  });

  it("BI8: a PDF bill in an IMAP mailbox reaches the inbox, and messages passed over before are read again, once", async () => {
    box.push({ uid: 12, attachments: [ofx, pdf] });
    const mailbox = await as((tx) => createInboxMailbox(tx, login));
    // As it was before: message 7:12 marked read with nothing taken; 7:11 gave a file; a Gmail message had no bill.
    const location = "imap:imap.example.com:books@koru.example:INBOX";
    await as((tx) => tx.query("insert into bill_inbox_mail_seen (location, message_id, files_added) values ($1, '7:12', 0), ($1, '7:11', 1), ('crm:5:Label_9', 'g1', 0)", [location]));
    expect(await checkInboxMailbox((await getOrganisation(org))!, actor(), mailbox.id)).toMatchObject({ status: "ok", filesAdded: 0 });
    await as((tx) => tx.query(readAgain.sql));
    expect((await as((tx) => tx.query<{ message_id: string }>("select message_id from bill_inbox_mail_seen order by message_id"))).rows.map((row) => row.message_id)).toEqual(["7:11", "g1"]);
    expect(await checkInboxMailbox((await getOrganisation(org))!, actor(), mailbox.id)).toMatchObject({ status: "ok", filesAdded: 1, filesSkipped: 0 });
    expect((await as((tx) => listInbox(tx))).map((item) => item.fileName)).toEqual(["K-200.pdf"]);
    expect(opened).toEqual(["K-200.pdf"]);
    expect(await checkInboxMailbox((await getOrganisation(org))!, actor(), mailbox.id)).toMatchObject({ filesAdded: 0 });
    expect(await as((tx) => listInbox(tx))).toHaveLength(1);
  });

  it("BF11: an OFX statement in an IMAP mailbox is imported, and messages passed over before are read again, once", async () => {
    box.push({ uid: 12, attachments: [pdf, ofx] });
    const feed = await as((tx) => createMailboxFeed(tx, bankId, login));
    const location = "mailbox:imap:imap.example.com:books@koru.example:INBOX";
    const zeros = "0".repeat(64);
    // 7:12 gave nothing; 7:11 gave a CSV with 3 lines, and stays read.
    await as((tx) =>
      tx.query(
        `insert into bank_file_feed_seen (account_id, location, item_key, content_hash, result, lines_added)
         values ($1, $2, '7:12/', $3, 'no_new', 0), ($1, $2, '7:11/', $3, 'no_new', 0), ($1, $2, '7:11/may.csv', $3, 'imported', 3)`,
        [bankId, location, zeros],
      ),
    );
    expect(await checkFileFeed((await getOrganisation(org))!, actor(), feed.id)).toMatchObject({ status: "ok", filesRead: 0 });
    await as((tx) => tx.query(readAgain.sql));
    expect((await as((tx) => tx.query<{ item_key: string }>("select item_key from bank_file_feed_seen order by item_key"))).rows.map((row) => row.item_key)).toEqual(["7:11/", "7:11/may.csv"]);
    expect(await checkFileFeed((await getOrganisation(org))!, actor(), feed.id)).toMatchObject({ status: "ok", filesRead: 1, linesAdded: 2 });
    expect(opened).toEqual(["june.ofx"]);
    expect(await checkFileFeed((await getOrganisation(org))!, actor(), feed.id)).toMatchObject({ filesRead: 0, linesAdded: 0 });
    expect((await as((tx) => listStatementLines(tx, bankId, { status: "all" }))).lines).toHaveLength(2);
  });
});
