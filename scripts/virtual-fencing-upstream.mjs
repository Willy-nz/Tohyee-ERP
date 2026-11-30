// Weekly check that Tohyee's virtual fencing keeps up with openpasture and
// OpenCollar (example VF8). Run by .github/workflows/virtual-fencing-upstream.yml:
//
//   node scripts/virtual-fencing-upstream.mjs <openpasture version> <protocol CHANGELOG.md> <contract outcome>
//
// Prints what changed and writes `report.md` and `changed=true|false` to
// GITHUB_OUTPUT. The workflow opens or comments on an issue when changed.
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const [latestOpenpasture = "", changelogPath = "", contract = "unknown"] = process.argv.slice(2);
const compat = readFileSync(new URL("../src/lib/virtual-fencing/compat.ts", import.meta.url), "utf8");
const constant = (name) => new RegExp(`export const ${name} = "([^"]+)"`).exec(compat)?.[1] ?? null;
const testedOpenpasture = constant("TESTED_OPENPASTURE");
const testedProtocol = constant("TESTED_COLLAR_PROTOCOL");

let changelog = "";
try {
  changelog = changelogPath ? readFileSync(changelogPath, "utf8") : "";
} catch {
  changelog = "";
}
const newestProtocol = /^##\s+(\d{4}-\d{2}-\d{2})\b/m.exec(changelog)?.[1] ?? null;
const cleanVersion = latestOpenpasture.replace(/^v/, "").trim();

const notes = [];
if (!cleanVersion) notes.push("- Couldn't find openpasture's newest release (or its Linux server download).");
else if (cleanVersion !== testedOpenpasture) notes.push(`- openpasture **${cleanVersion}** is out; Tohyee was checked with ${testedOpenpasture}.`);
if (!newestProtocol) notes.push("- Couldn't read OpenCollar's protocol changelog.");
else if (newestProtocol !== testedProtocol) notes.push(`- OpenCollar's protocol changelog has a new entry, **${newestProtocol}**; Tohyee was checked as of ${testedProtocol}. Read it for anything that changes what openpasture sends Tohyee, and for welfare changes.`);
if (contract !== "success") notes.push(`- The contract test against openpasture ${cleanVersion || "(unknown)"} didn't pass (${contract}). See the workflow run.`);

const changed = notes.length > 0;
const report = changed
  ? [
      "Tohyee's virtual fencing needs checking against openpasture or OpenCollar (example VF8).",
      "",
      ...notes,
      "",
      "To do: check the change, fix Tohyee if needed, then move `TESTED_OPENPASTURE` and `TESTED_COLLAR_PROTOCOL` in `src/lib/virtual-fencing/compat.ts` up and update VF8. Tohyee stays the record book: nothing that moves stock, sets fences or cues collars.",
    ].join("\n")
  : `Tohyee's virtual fencing is up to date with openpasture ${cleanVersion} and the OpenCollar protocol as of ${newestProtocol}.`;

console.log(report);
writeFileSync("report.md", `${report}\n`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\n`);
