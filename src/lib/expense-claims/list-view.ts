import type { ExpenseClaimSummary } from "./service";
import { personName } from "@/lib/format";

type Claim = Pick<ExpenseClaimSummary, "reference" | "claimantEmail" | "description" | "updatedAt" | "total">;

export function claimResults<T extends Claim>(claims: readonly T[], term: string) {
  const query = term.trim().toLowerCase();
  const matches = query ? claims.filter(claim => [
    claim.reference, personName(claim, "claimant"), claim.description, claim.total,
  ].some(value => value?.toLowerCase().includes(query))) : claims;
  // Preserve the original list order for the table. Recent is scoped to this
  // user's current filter and the same claims returned by the existing API.
  const recent = query ? [] : [...claims]
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .slice(0, 6);
  return { matches, recent };
}
