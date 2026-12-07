import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { SessionUser } from "@/lib/auth/sessions";
import { backUpNow, deleteBackupFile, getBackupSettings, listBackupFiles, restoreBackupAsCopy, updateBackupSettings } from "@/lib/backups/service";
import { getCorePool } from "@/lib/db/pools";
import type { Actor } from "@/lib/db/org-transaction";
import { createTestOrganisation, createTestUser, describeWithDatabase, inOrganisation, startTestServer, type TestServer } from "../helpers/test-server";

const ORG = "backup-limits-co";
const KEY = "backup-limits-key-0123456789abcdefghijklmn";

/** How many backups are kept, and leaving private mail copies out of them (BKL1-BKL4 in docs/ACCOUNTING-EXAMPLES.md). */
describeWithDatabase("backup limits", () => {
  let server: TestServer;
  let owner: SessionUser;
  let actor: Actor;
  let folder: string;
  const originalKey = process.env.TOHYEE_SECRET_KEY;
  const counts = async (organisationId: string) =>
    (
      await inOrganisation(organisationId, actor, (tx) =>
        tx.query<{ copies: number; rules: number; messages: number; attachments: number; filings: number; waiting: number }>(
          `select (select count(*)::int from private_mail_copies) as copies, (select count(*)::int from private_mail_rules) as rules,
                  (select count(*)::int from private_mail_messages) as messages, (select count(*)::int from private_mail_attachments) as attachments,
                  (select count(*)::int from private_mail_filings) as filings, (select count(*)::int from private_mail_to_file) as waiting`,
        ),
      )
    ).rows[0];

  beforeAll(async () => {
    server = await startTestServer();
    process.env.TOHYEE_SECRET_KEY = KEY;
    folder = await fs.mkdtemp(path.join(os.tmpdir(), "tohyee-backup-limits-"));
    owner = await createTestUser("owner@backup-limits.nz", { serverAdmin: true });
    actor = { userId: owner.id, email: owner.email };
    await createTestOrganisation(owner, ORG);
    await updateBackupSettings({ user: owner }, { folder });
    // A private mail copy with one email, a 300 KB attachment that doesn't compress, a rule, a filing and something waiting to be filed.
    await inOrganisation(ORG, actor, async (tx) => {
      const copy = (await tx.query<{ id: string }>("insert into private_mail_copies (owner_user_id, provider, mailbox_email, data_key_ciphertext) values ($1, 'microsoft', 'owner@example.com', 'sealed') returning id::text", [owner.id])).rows[0].id;
      const message = (
        await tx.query<{ id: string }>(
          "insert into private_mail_messages (copy_id, owner_user_id, external_id, thread_key, sent_at, envelope, body) values ($1, $2, 'm1', 't1', '2026-11-01T00:00:00Z', '\\x01', '\\x02') returning id::text",
          [copy, owner.id],
        )
      ).rows[0].id;
      const attachment = (
        await tx.query<{ id: string }>(
          `insert into private_mail_attachments (message_id, copy_id, owner_user_id, external_id, meta, content, size_bytes)
           select $1, $2, $3, 'a1', '\\x03', string_agg(decode(md5(n::text), 'hex'), ''::bytea), 300000 from generate_series(1, 18750) n returning id::text`,
          [message, copy, owner.id],
        )
      ).rows[0].id;
      const rule = (await tx.query<{ id: string }>("insert into private_mail_rules (copy_id, owner_user_id, seal_ref, criteria, destination) values ($1, $2, 'seal-1', '\\x04', '{}'::jsonb) returning id::text", [copy, owner.id])).rows[0].id;
      const filing = (await tx.query<{ id: string }>("insert into private_mail_filings (copy_id, owner_user_id, attachment_id, destination, filed) values ($1, $2, $3, 'record', '{}'::jsonb) returning id::text", [copy, owner.id, attachment])).rows[0].id;
      await tx.query("insert into private_mail_to_file (copy_id, owner_user_id, rule_id, attachment_id, status, filing_id) values ($1, $2, $3, $4, 'filed', $5)", [copy, owner.id, rule, attachment, filing]);
    });
  });

  afterAll(async () => {
    process.env.TOHYEE_SECRET_KEY = originalKey;
    await server?.teardown();
    await fs.rm(folder, { recursive: true, force: true });
  });

  it("BKL1 keeps 14 days and 12 months unless a server admin chooses otherwise: 3 to 90 days, 0 to 60 months", async () => {
    expect(await getBackupSettings()).toMatchObject({ keepDays: 14, keepMonths: 12, leaveOutMail: false });
    await expect(updateBackupSettings({ user: owner }, { keepDays: 2 })).rejects.toThrow("Days to keep is a whole number from 3 to 90.");
    await expect(updateBackupSettings({ user: owner }, { keepDays: "lots" })).rejects.toThrow("Days to keep is a whole number from 3 to 90.");
    await expect(updateBackupSettings({ user: owner }, { keepMonths: 61 })).rejects.toThrow("Months to keep is a whole number from 0 to 60.");
    await expect(updateBackupSettings({ user: owner }, { leaveOutMail: "yes" })).rejects.toThrow("true or false");
    expect(await updateBackupSettings({ user: owner }, { keepDays: "7", keepMonths: 3 })).toMatchObject({ keepDays: 7, keepMonths: 3, leaveOutMail: false, folder });
    // Saving something else leaves them alone.
    expect(await updateBackupSettings({ user: owner }, { time: "03:00" })).toMatchObject({ keepDays: 7, keepMonths: 3, time: "03:00" });
  });

  it("BKL3, BKL4 leaving mail out makes a smaller backup that restores with the copy and its rules but no emails", async () => {
    const [withMail] = await backUpNow({ trigger: "manual", requestedByEmail: owner.email, organisationId: ORG });
    expect(withMail.status).toBe("ok");
    expect((await listBackupFiles(ORG))[0].header?.withoutMail).toBeUndefined();
    const full = await restoreBackupAsCopy({ id: owner.id, email: owner.email }, { file: (await listBackupFiles(ORG))[0].path, id: "backup-limits-full" });
    expect(await counts(full.id)).toEqual({ copies: 1, rules: 1, messages: 1, attachments: 1, filings: 1, waiting: 1 });

    expect(await updateBackupSettings({ user: owner }, { leaveOutMail: true })).toMatchObject({ leaveOutMail: true, keepDays: 7 });
    await new Promise((resolve) => setTimeout(resolve, 1100)); // the file's name is to the second
    const [withoutMail] = await backUpNow({ trigger: "manual", requestedByEmail: owner.email, organisationId: ORG });
    expect(withoutMail.status).toBe("ok");
    expect(Number(withoutMail.sizeBytes)).toBeLessThan(Number(withMail.sizeBytes) - 250_000);
    const files = await listBackupFiles(ORG);
    const newest = files.find((file) => file.path === withoutMail.filePath || withoutMail.filePath?.endsWith(file.name))!;
    expect(newest.header?.withoutMail).toBe(true);
    // The original still has its mail: only the backup leaves it out.
    expect(await counts(ORG)).toEqual({ copies: 1, rules: 1, messages: 1, attachments: 1, filings: 1, waiting: 1 });
    const lean = await restoreBackupAsCopy({ id: owner.id, email: owner.email }, { file: newest.path, id: "backup-limits-lean" });
    expect(lean).toMatchObject({ provisioningStatus: "ready", migrationStatus: "current" });
    expect(await counts(lean.id)).toEqual({ copies: 1, rules: 1, messages: 0, attachments: 0, filings: 0, waiting: 0 });
    // New emails get ids after the old ones, so nothing left over can be mistaken for them.
    const next = await inOrganisation(lean.id, actor, (tx) => tx.query<{ id: string }>("select nextval('private_mail_attachments_id_seq')::text as id"));
    expect(Number(next.rows[0].id)).toBeGreaterThan(1);
  });

  it("BKL5 an older backup file can be deleted to make room; the newest of a database can't, nor a file outside the folder", async () => {
    const files = (await listBackupFiles(ORG)).filter((file) => file.header?.organisationId === ORG);
    expect(files.length).toBeGreaterThanOrEqual(2);
    const [newest, older] = files;
    await expect(deleteBackupFile({ user: owner }, newest.name)).rejects.toThrow("That's the newest backup of");
    await expect(deleteBackupFile({ user: owner }, "../somewhere/else.tohyee-backup")).rejects.toThrow("That isn't a backup file in the backup folder.");
    await expect(deleteBackupFile({ user: owner }, path.join(ORG, "notes.txt"))).rejects.toThrow("That isn't a backup file in the backup folder.");
    await expect(deleteBackupFile({ user: owner }, path.join(ORG, "missing.tohyee-backup"))).rejects.toThrow("isn't in the backup folder any more");
    const done = await deleteBackupFile({ user: owner }, older.name);
    expect(done).toEqual({ deleted: older.name, freedBytes: older.sizeBytes });
    await expect(fs.stat(older.path)).rejects.toThrow();
    await fs.stat(newest.path);
    expect((await listBackupFiles(ORG)).map((file) => file.name)).not.toContain(older.name);
    const audit = await getCorePool().query<{ details: { file: string } }>("select details from admin_audit_events where event_type = 'server.backup_file_deleted'");
    expect(audit.rows.map((row) => row.details.file)).toEqual([older.name]);
    // A file that can't be read is never the newest good one, so it can always go.
    const junk = path.join(path.dirname(newest.path), "zz-broken.tohyee-backup");
    await fs.writeFile(junk, "not a backup");
    expect((await deleteBackupFile({ user: owner }, path.relative(folder, junk))).freedBytes).toBe(12);
  });

  it("BKL3 the server's own backup has no mail to leave out and isn't marked", async () => {
    const runs = await backUpNow({ trigger: "manual", requestedByEmail: owner.email });
    const serverRun = runs.find((run) => run.organisationId === null)!;
    expect(serverRun.status).toBe("ok");
    const serverFile = (await listBackupFiles()).find((file) => file.header?.kind === "server")!;
    expect(serverFile.header?.withoutMail).toBeUndefined();
  });
});
