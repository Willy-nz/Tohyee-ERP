import { afterAll, beforeAll, expect, it } from "vitest";
import type { Role } from "@/lib/auth/roles";
import type { SessionUser } from "@/lib/auth/sessions";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery } from "@/lib/db/transactions";
import { listTopBarNotices } from "@/lib/notices/top-bar";
import { newWrappedDataKey } from "@/lib/private-mail/crypto";
import { createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, startTestServer, type TestServer } from "../helpers/test-server";

/** Example CON1 in docs/ACCOUNTING-EXAMPLES.md: each stopped connection is said once, to the right people. */
describeWithDatabase("connections that need attention (CON1)", () => {
  const org = "attention-co";
  let server: TestServer;
  let jade: SessionUser;
  let ana: SessionUser;
  let mere: SessionUser;
  let viewer: SessionUser;
  const as = <T>(user: SessionUser, work: (tx: OrgTx) => Promise<T>) => inOrganisation(org, { userId: user.id, email: user.email }, work);
  const known = /^(sales-platform|payments|bank-files|bills-mailbox|lead-mailbox|crm-mail|farm-mail|my-mail)-/;
  const notices = async (user: SessionUser, role: Role) =>
    (await as(user, (tx) => listTopBarNotices(tx, role))).filter((notice) => known.test(notice.id)).map((notice) => notice.id.replace(/-\d+$/, ""));
  const BOOKS = ["sales-platform", "payments-stripe", "payments-paypal", "payments-gocardless", "bank-files", "bank-files", "bills-mailbox"];

  beforeAll(async () => {
    process.env.TOHYEE_SECRET_KEY = "test-secret-key-that-is-long-enough-123456";
    server = await startTestServer();
    jade = await createTestUser("con-jade@example.com");
    ana = await createTestUser("con-ana@example.com");
    mere = await createTestUser("con-mere@example.com");
    viewer = await createTestUser("con-viewer@example.com");
    await createTestOrganisation(jade, org);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'owner'), ($1, $3, 'bookkeeper'), ($1, $4, 'viewer')", [org, ana.id, mere.id, viewer.id]);
    await as(jade, async (tx) => {
      await tx.query("update organisation_settings set crm_enabled = true");
      await tx.query("update farming_settings set enabled = true");
      const run = (sql: string, values: unknown[] = []) => tx.query(sql, values);
      await run(
        `insert into sales_platform_connections (platform, store_domain, auth_method, credentials_ciphertext, webhook_key, status, failures, last_error, connected_by_email)
         values ('shopify', 'glenmore.myshopify.com', 'admin_token', 'x', repeat('k', 32), 'paused', 3, 'no', 'j@example.com'), ('shopify', 'fine.myshopify.com', 'admin_token', 'x', repeat('m', 32), 'active', 0, null, 'j@example.com')`,
      );
      await run("insert into online_payment_settings (provider, enabled, last_check_status) values ('stripe', true, 'failed'), ('paypal', true, 'failed') on conflict (provider) do update set enabled = true, last_check_status = 'failed'");
      await run("update gocardless_settings set access_token_ciphertext = 'x', last_check_status = 'failed'");
      await run(
        `insert into bank_file_feeds (account_id, kind, subfolder, last_status) select id, 'folder', 'ANZ', 'failed' from accounts where code = '1000'`,
      );
      await run(
        `insert into bank_file_feeds (account_id, kind, mail_kind, imap_host, imap_username, imap_password_ciphertext, mail_folder_id, mail_folder_name, owner_user_id, last_status)
         select id, 'mailbox', 'imap', 'imap.example.com', 'u', 'x', 'INBOX', 'Inbox', $1, 'failed' from accounts where code = '1000'`,
        [jade.id],
      );
      const mailbox = "(mail_kind, imap_host, imap_username, imap_password_ciphertext, mail_folder_id, mail_folder_name, owner_user_id, last_status) values ('imap', 'imap.example.com', 'u', 'x', 'INBOX', 'Inbox', $1, 'failed')";
      await run(`insert into bill_inbox_mailboxes ${mailbox}`, [jade.id]);
      await run(`insert into crm_lead_mailboxes ${mailbox}`, [jade.id]);
      await run("insert into crm_connected_accounts (user_id, provider, email, refresh_token_ciphertext, status) values ($1, 'google', 'mere@example.com', 'x', 'paused')", [mere.id]);
      const farm = await run(
        "insert into farm_mail_accounts (user_id, provider, email, refresh_token_ciphertext, history_days, history_from, checked_through, status) values ($1, 'google', 'jade@example.com', 'x', 90, now(), now(), 'paused') returning id",
        [jade.id],
      );
      await run("insert into private_mail_copies (owner_user_id, account_id, provider, mailbox_email, data_key_ciphertext, paused, failures) values ($1, $2, 'google', 'jade@example.com', $3, true, 3)", [jade.id, farm.rows[0].id, newWrappedDataKey()]);
    });
  });
  afterAll(async () => server?.teardown());

  it("says each one once, to people who can put it right, and a private mailbox only to its owner", async () => {
    expect(await notices(jade, "owner")).toEqual([...BOOKS, "lead-mailbox", "farm-mail", "my-mail-stopped"]);
    // Another owner isn't told about Jade's mail, by any words.
    expect(await notices(ana, "owner")).toEqual([...BOOKS, "lead-mailbox"]);
    expect(JSON.stringify(await as(ana, (tx) => listTopBarNotices(tx, "owner")))).not.toMatch(/jade@|My mail/);
    expect(await notices(mere, "bookkeeper")).toEqual([...BOOKS, "crm-mail"]);
    expect(await notices(viewer, "viewer")).toEqual([]);
    expect((await as(mere, (tx) => listTopBarNotices(tx, "bookkeeper"))).find((notice) => notice.id.startsWith("sales-platform"))).toMatchObject({
      message: "Shopify (glenmore.myshopify.com) has stopped syncing.",
      href: "/operations/settings/sales-platforms",
    });
  });

  it("says nothing about a module that's off, or a connection that's working again", async () => {
    await as(jade, (tx) => tx.query("update organisation_settings set accounting_enabled = false, crm_enabled = false"));
    expect(await notices(jade, "owner")).toEqual(["my-mail-stopped"]);
    expect(await notices(mere, "bookkeeper")).toEqual([]);
    await as(jade, async (tx) => {
      await tx.query("update organisation_settings set accounting_enabled = true");
      await tx.query("update sales_platform_connections set status = 'active'");
      await tx.query("update online_payment_settings set last_check_status = 'ok'");
      await tx.query("update gocardless_settings set last_check_status = 'ok'");
      await tx.query("update bank_file_feeds set last_status = 'ok'");
      await tx.query("update bill_inbox_mailboxes set last_status = 'ok'");
      await tx.query("update private_mail_copies set paused = false");
      await tx.query("update farm_mail_accounts set status = 'active'");
    });
    expect(await notices(jade, "owner")).toEqual([]);
  });
});
