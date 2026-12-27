import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { coreMigrations } from "@/lib/db/migrations/core";
import { tenantMigrations } from "@/lib/db/migrations/tenant";
import { checksum, frozenChecksums, migrationFiles, newChecksums, newListFile, newListSource, newMigrationNames } from "../../scripts/migration-lists";

/*
 * Each migration is its own file. The runner refuses a
 * database whose applied migrations have changed, so moving them between
 * files must leave every one byte for byte the same: this checks each
 * against the checksum it had when it was released.
 */
const RUN = "run `npx tsx scripts/migration-lists.ts`";

/** Each frozen list's length and a checksum of its versions in order: databases were built in that order, so it never changes. */
const FROZEN_ORDER = {
  core: [37, "3d2719f0e83c5399cce6b5488235f06f45a993d32a8cd1cb20726cfbadcba580"],
  tenant: [333, "ae64f145cd7aa12bbbaada2e1b570aa32d225a41d9f3b09bb983267cea9fd092"],
} as const;

describe.each([
  ["core", coreMigrations],
  ["tenant", tenantMigrations],
] as const)("%s migrations", (which, list) => {
  const frozen = frozenChecksums(which);
  const added = newChecksums(which);
  const known: Record<string, string> = { ...frozen, ...Object.fromEntries(Object.entries(added).map(([name, sum]) => [name.slice(0, 4), sum])) };

  it("every released migration is unchanged", () => {
    const now = new Map(list.map((migration) => [migration.version, checksum(migration.sql)]));
    const changed = Object.entries(known).filter(([version, sum]) => now.get(version) !== sum).map(([version]) => version);
    expect(changed, "a released migration changed or went missing: add a new one instead").toEqual([]);
  });

  it("every migration is in the checksum list", () => {
    const missing = list.filter((migration) => !known[migration.version]).map((migration) => migration.version);
    expect(missing, RUN).toEqual([]);
  });

  it("the frozen list is as it was, and the new ones follow it", () => {
    const versions = list.map((migration) => migration.version);
    const [length, order] = FROZEN_ORDER[which];
    expect(Object.keys(frozen)).toHaveLength(length);
    expect(checksum(versions.slice(0, length).join(" ")), "the frozen list's order changed").toBe(order);
    expect(versions.slice(length)).toEqual(versions.slice(length).sort());
  });

  it("the list of new ones is up to date with the folder, with no number used twice", () => {
    const names = newMigrationNames(migrationFiles(which), Object.keys(frozen));
    expect(readFileSync(newListFile(which), "utf8"), RUN).toBe(newListSource(which, names));
    expect(Object.keys(added), `one checksum file for each new migration: ${RUN}`).toEqual(names);
  });

  it("each version once (the list's order is the order they run, which isn't always number order)", () => {
    const versions = list.map((migration) => migration.version);
    expect(new Set(versions).size).toBe(versions.length);
  });

  it("has one file per migration, each in the list", () => {
    const expected = list.map((migration) => `${migration.version}-${migration.name.replace(/_/g, "-")}.ts`).sort();
    expect(migrationFiles(which)).toEqual(expected);
  });
});

describe("adding a migration", () => {
  const frozen = ["0001", "0003", "0002"];
  const files = ["0001-a.ts", "0002-b.ts", "0003-c.ts"];

  it("lists the ones that aren't frozen, in number order", () => {
    expect(newMigrationNames(files, frozen)).toEqual([]);
    const names = newMigrationNames(["0010-later.ts", ...files, "0005-sooner.ts"], frozen);
    expect(names).toEqual(["0005-sooner", "0010-later"]);
    const source = newListSource("tenant", names);
    expect(source).toContain('import { migration as m0005 } from "@/lib/db/migrations/tenant/0005-sooner";');
    expect(source).toContain("newTenantMigrations: readonly Migration[] = [\n  m0005,\n  m0010,\n];\n");
  });

  it("refuses a number two branches both picked, new or frozen", () => {
    expect(() => newMigrationNames([...files, "0005-mine.ts", "0005-yours.ts"], frozen)).toThrow("Two migrations are numbered 0005: 0005-mine and 0005-yours.");
    expect(() => newMigrationNames([...files, "0002-again.ts"], frozen)).toThrow("Two migrations are numbered 0002");
  });

  it("refuses a gap in the frozen numbers, so the last in the list is always the newest version", () => {
    expect(() => newMigrationNames(["0001-a.ts", "0002-late.ts", "0003-c.ts"], ["0001", "0003"])).toThrow("use a number after 0003");
  });

  it("refuses a file that isn't NNNN-what-it-does.ts", () => {
    expect(() => newMigrationNames([...files, "361-short.ts"], frozen)).toThrow("NNNN-what-it-does.ts");
  });
});
