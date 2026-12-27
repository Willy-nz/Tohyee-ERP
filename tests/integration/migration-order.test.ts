import { randomBytes } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { applyMigrations } from "@/lib/db/migrations/runner";
import type { Migration } from "@/lib/db/migrations/types";
import { describeWithDatabase, testDatabaseUrl, withDb } from "../helpers/test-server";

/*
 * Branches release in any order, so a server may have run 0363 before a later
 * release brings 0362 (docs/STYLE-GUIDE.md, "Database changes").
 */
const table = (version: string): Migration => ({ version, name: `t${version}`, sql: `create table t${version} (id int)` });
const first = table("0001");
const late = table("0362");
const early = table("0363");

describeWithDatabase("a lower-numbered migration released after a higher one", () => {
  const database = `tohyee_migration_order_${randomBytes(4).toString("hex")}`;
  let admin: pg.Client;
  let client: pg.Client;

  beforeAll(async () => {
    admin = new pg.Client({ connectionString: testDatabaseUrl! });
    await admin.connect();
    await admin.query(`create database "${database}"`);
    client = new pg.Client({ connectionString: withDb(testDatabaseUrl!, database) });
    await client.connect();
  });

  afterAll(async () => {
    await client?.end();
    await admin?.query(`drop database if exists "${database}" with (force)`);
    await admin?.end();
  });

  it("runs the missing one, once, and the version stays the newest", async () => {
    expect(await applyMigrations(client, [first, early], "test:order")).toEqual({ applied: ["0001", "0363"], version: "0363" });
    expect(await applyMigrations(client, [first, late, early], "test:order")).toEqual({ applied: ["0362"], version: "0363" });
    expect(await applyMigrations(client, [first, late, early], "test:order")).toEqual({ applied: [], version: "0363" });
    expect((await client.query("select to_regclass('t0362') is not null as made")).rows).toEqual([{ made: true }]);
  });

  it("the earlier release refuses a database that has it, though both say version 0363 (a backup taken after the update)", async () => {
    await expect(applyMigrations(client, [first, early], "test:order")).rejects.toThrow(/doesn't know about \(0362\)/);
  });
});
