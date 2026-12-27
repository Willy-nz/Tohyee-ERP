/**
 * Consolidation (CO1-CO11): what the screens and the server share.
 * Browser-safe.
 */

export type RateKind = "current" | "average" | "historical";

export type ConsolidationMember = {
  organisationId: string;
  name: string;
  currencyCode: string;
  /** The first day in the group (null: from the start) and the last (null: still in it). */
  effectiveFrom: string | null;
  effectiveTo: string | null;
};

export type ConsolidationGroup = {
  id: string;
  name: string;
  /** Its base currency and year end are the group's. */
  parentOrganisationId: string;
  currencyCode: string;
  version: number;
  /**
   * The parent first. On a group, the members that haven't left (in it now
   * or joining later); on a report, the members in the group on its date.
   */
  members: ConsolidationMember[];
  /** Earlier stays that have ended. */
  formerMembers: ConsolidationMember[];
  /** The member whose database holds the group's customer links, stage mappings and saved reports; the parent unless changed. */
  stewardOrganisationId: string;
  createdByEmail: string;
  createdAt: string;
  updatedAt: string;
};

export type ConsolidationAdjustment = {
  id: string;
  date: string;
  description: string;
  createdByEmail: string;
  createdAt: string;
  lines: { organisationId: string; accountCode: string; debit: string; credit: string }[];
};

export type ConsolidatedLine = {
  code: string;
  name: string;
  /** Set when the code alone doesn't name the line: the same code is a different kind of account in another member. */
  key?: string;
  /** Per organisation, in the group's currency. */
  amounts: Record<string, string>;
  /** Per foreign-currency organisation, in its own currency (null for translated-only lines). */
  ownAmounts: Record<string, string> | null;
  eliminations: string;
  consolidated: string;
};

export type ConsolidatedSection = { key: string; label: string; lines: ConsolidatedLine[]; total: ConsolidatedLine };

export type ConsolidatedReport = {
  kind: "profit_and_loss" | "balance_sheet" | "budget_vs_actual";
  group: ConsolidationGroup;
  currencyCode: string;
  from: string | null;
  to: string;
  /** The group's financial year start for `to` (the parent's year end). */
  yearStart: string;
  sections: ConsolidatedSection[];
  /** Net profit (P&L), or the totals (balance sheet). */
  totals: ConsolidatedLine[];
  /** Plain-English notes: intercompany differences, each with the accounts that don't agree. */
  notices: string[];
  /** Absent from reports saved before CO17. */
  workpaper?: import("@/lib/consolidation/workpaper").Workpaper;
};

export type BudgetVsActualLine = { code: string; name: string; actual: string; budget: string; variance: string };
export type ConsolidatedBudgetVsActual = {
  group: ConsolidationGroup;
  currencyCode: string;
  from: string;
  to: string;
  lines: BudgetVsActualLine[];
  /** Net profit: income less costs. */
  total: { actual: string; budget: string; variance: string };
};

export type MonthRates = {
  organisationId: string;
  currencyCode: string;
  month: string;
  current: string | null;
  average: string | null;
  historical: string | null;
  /** Kinds an admin changed. */
  changed: RateKind[];
};
