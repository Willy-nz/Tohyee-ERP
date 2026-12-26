import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { ALLOWANCE, BASELINE, filesOverLimit } from "../../scripts/file-size-baseline";

const baseline = JSON.parse(readFileSync(BASELINE, "utf8")) as Record<string, number>;

it("no file already over 800 lines grows", () => {
  const grown = Object.entries(filesOverLimit()).flatMap(([file, lines]) =>
    file in baseline && lines > baseline[file] + ALLOWANCE ? [`${file}: ${baseline[file]} -> ${lines} lines`] : [],
  );
  expect(grown, "Put the new part in its own file (docs/STYLE-GUIDE.md). Only after a merge: npx tsx scripts/file-size-baseline.ts").toEqual([]);
});
