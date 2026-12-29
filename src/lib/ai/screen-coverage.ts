import { ACCOUNTING_COVERAGE } from "@/lib/ai/screen-coverage/accounting";
import { AI_COVERAGE } from "@/lib/ai/screen-coverage/ai";
import { ANALYTICS_COVERAGE } from "@/lib/ai/screen-coverage/analytics";
import { BANK_COVERAGE } from "@/lib/ai/screen-coverage/bank";
import { CHAT_COVERAGE } from "@/lib/ai/screen-coverage/chat";
import { CRM_COVERAGE } from "@/lib/ai/screen-coverage/crm";
import { FARMING_COVERAGE } from "@/lib/ai/screen-coverage/farming";
import { LIVESTOCK_COVERAGE } from "@/lib/ai/screen-coverage/livestock";
import { MARKETING_COVERAGE } from "@/lib/ai/screen-coverage/marketing";
import { PAYROLL_COVERAGE } from "@/lib/ai/screen-coverage/payroll";
import { PEOPLE_COVERAGE } from "@/lib/ai/screen-coverage/people";
import { PROJECTS_COVERAGE } from "@/lib/ai/screen-coverage/projects";
import { REPORTS_COVERAGE } from "@/lib/ai/screen-coverage/reports";
import { SALES_AND_PURCHASES_COVERAGE } from "@/lib/ai/screen-coverage/sales-and-purchases";
import { SERVER_COVERAGE } from "@/lib/ai/screen-coverage/server";
import { TAX_COVERAGE } from "@/lib/ai/screen-coverage/tax";
import { WORKSHOP_COVERAGE } from "@/lib/ai/screen-coverage/workshop";

/**
 * Every screen action (a POST, PUT, PATCH or DELETE under /api) and its AI
 * tool, or why it has none ("add the AI tool for everything", area by area). tool: the tool that does it.
 * person: deliberately left to a person, with why. next: not built yet, by
 * area. tests/unit/ai-screen-coverage.test.ts fails when a new screen action
 * isn't listed here, or a listed tool doesn't exist.
 *
 * Each area has its own file in ./screen-coverage/: add an action there.
 */
export type ScreenCoverage = { tool: string } | { person: string } | { next: string };

export const SCREEN_COVERAGE: Record<string, ScreenCoverage> = {
  ...ACCOUNTING_COVERAGE,
  ...AI_COVERAGE,
  ...ANALYTICS_COVERAGE,
  ...BANK_COVERAGE,
  ...CHAT_COVERAGE,
  ...CRM_COVERAGE,
  ...FARMING_COVERAGE,
  ...LIVESTOCK_COVERAGE,
  ...MARKETING_COVERAGE,
  ...PAYROLL_COVERAGE,
  ...PEOPLE_COVERAGE,
  ...PROJECTS_COVERAGE,
  ...REPORTS_COVERAGE,
  ...SALES_AND_PURCHASES_COVERAGE,
  ...SERVER_COVERAGE,
  ...TAX_COVERAGE,
  ...WORKSHOP_COVERAGE,
};
