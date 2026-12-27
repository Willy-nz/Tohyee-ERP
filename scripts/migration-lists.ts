/*
 * Adds new migrations to the lists the app runs (docs/STYLE-GUIDE.md,
 * "Database changes").
 *
 *   npx tsx scripts/migration-lists.ts
 *
 * The migrations in tests/fixtures/migration-checksums.json are frozen: their
 * order is the list in src/lib/db/migrations/tenant.ts (or core.ts), which
 * nobody edits any more. Every other file in the folder is a new one. This
 * writes tenant-new.ts and core-new.ts from those files, in number order, and
 * a checksum file for each one that hasn't got one. It never changes a
 * checksum that's there.
 *
 * If branches being merged clash in a -new.ts file, take either side and run
 * this again.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export type Which = "core" | "tenant";

const ROOT = path.resolve(import.meta.dirname, "..");
const FIXTURES = path.join(ROOT, "tests/fixtures");
const MIGRATIONS = path.join(ROOT, "src/lib/db/migrations");

export const checksum = (sql: string) => createHash("sha256").update(sql).digest("hex");

/** The frozen migrations' checksums, by version. */
export function frozenChecksums(which: Which): Record<string, string> {
  return JSON.parse(readFileSync(path.join(FIXTURES, "migration-checksums.json"), "utf8"))[which];
}

/** The new migrations' checksums, by file name without its ending: one small file each. */
export function newChecksums(which: Which): Record<string, string> {
  const folder = path.join(FIXTURES, "new-migration-checksums", which);
  if (!existsSync(folder)) return {};
  return Object.fromEntries(readdirSync(folder).sort().map((name) => [name.replace(/\.sha256$/, ""), readFileSync(path.join(folder, name), "utf8").trim()]));
}

export function migrationFiles(which: Which): string[] {
  return readdirSync(path.join(MIGRATIONS, which)).filter((name) => name.endsWith(".ts")).sort();
}

/** The files that aren't frozen, in number order. Throws on a number used twice, or one the frozen list has gone past. */
export function newMigrationNames(files: readonly string[], frozenVersions: readonly string[]): string[] {
  const names = files.map((file) => file.replace(/\.ts$/, "")).sort();
  const byVersion = new Map<string, string>();
  for (const name of names) {
    if (!/^\d{4}-[a-z0-9-]+$/.test(name)) throw new Error(`${name}.ts: name a migration NNNN-what-it-does.ts.`);
    const version = name.slice(0, 4);
    const other = byVersion.get(version);
    if (other) throw new Error(`Two migrations are numbered ${version}: ${other} and ${name}. Give the one that isn't released yet the next free number.`);
    byVersion.set(version, name);
  }
  const lastFrozen = [...frozenVersions].sort().at(-1) ?? "";
  const added = names.filter((name) => !frozenVersions.includes(name.slice(0, 4)));
  const low = added.find((name) => name.slice(0, 4) < lastFrozen);
  if (low) throw new Error(`${low}: use a number after ${lastFrozen}, the last one in the frozen list.`);
  return added;
}

/** What tenant-new.ts or core-new.ts should say. */
export function newListSource(which: Which, names: readonly string[]): string {
  const entries = names.map((name) => `  m${name.slice(0, 4)},\n`).join("");
  return [
    `// Made by \`npx tsx scripts/migration-lists.ts\` from the files in ./${which}/. Don't edit it: after a merge clash, take either side and run that again.`,
    'import type { Migration } from "@/lib/db/migrations/types";',
    ...names.map((name) => `import { migration as m${name.slice(0, 4)} } from "@/lib/db/migrations/${which}/${name}";`),
    "",
    `/** The migrations added since the list in ${which}.ts was frozen, in number order. */`,
    `export const ${which === "core" ? "newCoreMigrations" : "newTenantMigrations"}: readonly Migration[] = [${entries ? `\n${entries}` : ""}];`,
    "",
  ].join("\n");
}

export const newListFile = (which: Which) => path.join(MIGRATIONS, `${which}-new.ts`);

async function write(which: Which) {
  const names = newMigrationNames(migrationFiles(which), Object.keys(frozenChecksums(which)));
  const known = newChecksums(which);
  for (const name of names.filter((entry) => !known[entry])) {
    const { migration } = (await import(pathToFileURL(path.join(MIGRATIONS, which, `${name}.ts`)).href)) as { migration: { sql: string } };
    const folder = path.join(FIXTURES, "new-migration-checksums", which);
    mkdirSync(folder, { recursive: true });
    writeFileSync(path.join(folder, `${name}.sha256`), `${checksum(migration.sql)}\n`);
    console.log(`${which} ${name}: checksum written.`);
  }
  writeFileSync(newListFile(which), newListSource(which, names));
  console.log(`${which}-new.ts: ${names.length} new migrations.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  write("core").then(() => write("tenant")).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
