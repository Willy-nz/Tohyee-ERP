/*
 * Which files are already over the 800-line guide (docs/STYLE-GUIDE.md), and
 * how long each was when last counted. tests/unit/file-sizes.test.ts fails when
 * one of them grows past that by more than ALLOWANCE lines.
 *
 *   npx tsx scripts/file-size-baseline.ts
 *
 * counts them again: after splitting a file, or after merging branches that
 * each added a few lines.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export const LIMIT = 800;
/** Lines a file may gain before it has to be split, so small fixes in branches being merged don't trip it. */
export const ALLOWANCE = 25;

const ROOT = path.resolve(import.meta.dirname, "..");
export const BASELINE = path.join(ROOT, "tests/fixtures/file-size-baseline.json");

/** Every source file over the limit, by its path from the repository, with its line count. */
export function filesOverLimit(): Record<string, number> {
  const found: Record<string, number> = {};
  for (const entry of readdirSync(path.join(ROOT, "src"), { recursive: true, encoding: "utf8" }).sort()) {
    if (!/\.(ts|tsx|css)$/.test(entry)) continue;
    const lines = readFileSync(path.join(ROOT, "src", entry), "utf8").trimEnd().split("\n").length;
    if (lines > LIMIT) found[`src/${entry.split(path.sep).join("/")}`] = lines;
  }
  return found;
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const files = filesOverLimit();
  writeFileSync(BASELINE, `${JSON.stringify(files, null, 2)}\n`);
  console.log(`${Object.keys(files).length} files over ${LIMIT} lines written to ${path.relative(ROOT, BASELINE)}.`);
}
