/*
 * The words and rules of a farm dairy assessment (DA1-DA10), safe to use
 * in the browser: the parts of a visit, the ratings each part uses, which
 * ratings ask for something to be done, and when it's to be done by.
 */

export const FINDING_PARTS = ["assessment", "co_op", "records"] as const;
export type FindingPart = (typeof FINDING_PARTS)[number];

export const RATINGS = {
  assessment: ["critical", "major_revisit", "major", "minor", "recommended", "compliant", "commendation"],
  co_op: ["verified_complete", "verified_incomplete", "pending"],
  records: ["comprehensive", "some", "none", "not_applicable"],
} as const satisfies Record<FindingPart, readonly string[]>;
export type FindingRating = (typeof RATINGS)[FindingPart][number];

/** Ratings that need something done; the rest are kept as the report's record. */
export const NEEDS_ACTION: readonly string[] = ["critical", "major_revisit", "major", "minor", "verified_incomplete", "none"];
/** Most pressing first, for the list of what's open. */
export const URGENCY: readonly string[] = ["critical", "major_revisit", "major", "verified_incomplete", "none", "minor"];

export const RATING_WORDS: Record<FindingRating, string> = {
  critical: "Critical",
  major_revisit: "Major, revisit",
  major: "Major",
  minor: "Minor",
  recommended: "Recommended",
  compliant: "Compliant",
  commendation: "Commendation",
  verified_complete: "Verified complete",
  verified_incomplete: "Verified incomplete",
  pending: "Pending",
  comprehensive: "Comprehensive records",
  some: "Some records",
  none: "No records, or not matching",
  not_applicable: "Not applicable",
};

export const PART_WORDS: Record<FindingPart, string> = { assessment: "Farm dairy assessment", co_op: "Co-op programme verification", records: "Last season's farm records" };

export const CLOSED_HOW = ["fixed", "not_doing"] as const;
export type ClosedHow = (typeof CLOSED_HOW)[number];

function dayAfter(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

/** When a finding is to be done by, from the report's own rules (DA3). */
export function findingDueOn(input: { rating: string; actionBy: string | null; assessedOn: string; reverifyBy: string | null }): string | null {
  if (!NEEDS_ACTION.includes(input.rating)) return null;
  if (input.actionBy) return input.actionBy;
  if (input.rating === "critical") return dayAfter(input.assessedOn);
  if (input.rating === "verified_incomplete") return input.reverifyBy;
  return null;
}

