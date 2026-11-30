/*
 * The openpasture and OpenCollar versions Tohyee's virtual fencing page was
 * last checked against (VF8). The weekly "Virtual fencing: keep up" workflow
 * (.github/workflows/virtual-fencing-upstream.yml) runs the contract test in
 * tests/contract against the newest openpasture release with its collar
 * simulator, reads the newest entry in OpenCollar's protocol changelog, and
 * opens an issue when either has moved past these or the test fails. Once
 * Tohyee has been checked against the new one, these move up with it.
 */

/** The openpasture server release the contract test last passed against. */
export const TESTED_OPENPASTURE = "0.2.2";

/** The newest entry ("## 2026-11-03") in OpenCollar's protocol/CHANGELOG.md when last checked. */
export const TESTED_COLLAR_PROTOCOL = "2026-11-03";

/** A version's numbers ("v0.10.1" → [0, 10, 1]), or null when it isn't one. */
export function versionParts(text: unknown): number[] | null {
  if (typeof text !== "string") return null;
  const match = /^v?(\d+)\.(\d+)(?:\.(\d+))?(?:[-+].*)?$/.exec(text.trim());
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)];
}

/** -1, 0 or 1; null when either isn't a version. */
export function compareVersions(a: unknown, b: unknown): number | null {
  const left = versionParts(a);
  const right = versionParts(b);
  if (!left || !right) return null;
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] < right[index] ? -1 : 1;
  }
  return 0;
}

export type VersionCheck = { state: "tested" | "newer" | "older" | "unknown"; text: string };

/** What the page says about the version an openpasture server reports (VF8). */
export function openpastureVersionCheck(version: unknown, tested = TESTED_OPENPASTURE): VersionCheck {
  const order = compareVersions(version, tested);
  const shown = typeof version === "string" && version.trim() ? version.trim().slice(0, 40) : null;
  if (order === null) return { state: "unknown", text: `openpasture didn't say which version it is. Tohyee has been checked with ${tested}.` };
  if (order === 0) return { state: "tested", text: `openpasture ${shown}: the version Tohyee has been checked with.` };
  if (order > 0)
    return {
      state: "newer",
      text: `openpasture ${shown} is newer than ${tested}, the version Tohyee has been checked with. Reading should still work; a Tohyee update that has been checked with it is on its way.`,
    };
  return { state: "older", text: `openpasture ${shown} is older than ${tested}, the version Tohyee has been checked with. Update openpasture if anything here looks wrong.` };
}

/** The newest dated entry in a protocol changelog ("## 2026-11-03"), or null. */
export function newestChangelogEntry(markdown: string): string | null {
  for (const line of markdown.split(/\r?\n/)) {
    const match = /^##\s+(\d{4}-\d{2}-\d{2})\b/.exec(line);
    if (match) return match[1];
  }
  return null;
}
