import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const DOCS = path.resolve(import.meta.dirname, "../../docs");
const read = (file: string) => readFileSync(path.join(DOCS, file), "utf8");

/** IDs that already meant two or three things when the examples were split into files. Don't add to these. */
const numbered = (prefix: string, last: number, first = 1) =>
  Array.from({ length: last - first + 1 }, (_, i) => `${prefix}${first + i}`);
const USED_TWICE = new Set([
  ...numbered("BR", 6),
  ...numbered("CF", 9),
  ...numbered("FA", 8),
  ...numbered("FS", 3),
  ...numbered("FW", 8),
  ...numbered("GA", 4),
  ...numbered("GC", 6),
  ...numbered("PF", 9),
  ...numbered("RC", 6),
  ...numbered("SD", 3),
  ...numbered("SPC", 42, 38),
  ...numbered("ST", 10),
]);

/** An example is defined where its bold ID starts a list item, or fills the first cell of a table row. */
const IN_LIST = /^\s*(?:[-*]|\d+\.)\s+\*\*([A-Z][A-Z-]*\d+[A-Za-z]?)\b/;
const IN_TABLE = /^\s*\|\s*(?:\*\*)?([A-Z][A-Z-]*\d+[A-Za-z]?)(?:\*\*)?\s*\|/;

describe.each([
  ["ACCOUNTING-EXAMPLES.md", "examples"],
  ["FEATURES.md", "features"],
])("docs/%s", (index, folder) => {
  it(`links every file in docs/${folder}, and only files that exist`, () => {
    const linked = [...read(index).matchAll(new RegExp(`\\]\\((${folder}/[^)#]+\\.md)\\)`, "g"))].map((match) => match[1]);
    const files = readdirSync(path.join(DOCS, folder)).map((file) => `${folder}/${file}`);
    expect([...new Set(linked)].sort()).toEqual(files.sort());
  });
});

it("no example ID is defined in two files", () => {
  const files = new Map<string, Set<string>>();
  for (const file of readdirSync(path.join(DOCS, "examples"))) {
    for (const line of read(`examples/${file}`).split("\n")) {
      const id = (IN_LIST.exec(line) ?? IN_TABLE.exec(line))?.[1];
      if (id) files.set(id, (files.get(id) ?? new Set()).add(file));
    }
  }
  expect(files.size).toBeGreaterThan(2000);
  const twice = [...files].filter(([id, where]) => where.size > 1 && !USED_TWICE.has(id));
  expect(twice.map(([id, where]) => `${id}: ${[...where].join(", ")}`), "Give the new example an ID no other file uses").toEqual([]);
});
