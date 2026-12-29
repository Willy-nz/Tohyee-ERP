import type { AiAccessLevel } from "@/lib/ai/access-levels";
import { ACCOUNTING_CHANGE_WORDS, ACCOUNTING_DRAFT_WORDS, ACCOUNTING_MORE_READ_WORDS, ACCOUNTING_PROPOSAL_WORDS, ACCOUNTING_READ_WORDS, ACCOUNTING_SETUP_WORDS } from "@/lib/ai/tool-names/accounting";
import { AI_WORKSPACE_CHANGE_WORDS, AI_WORKSPACE_READ_WORDS, ORGANISATION_WORDS } from "@/lib/ai/tool-names/ai-workspace";
import { ANALYTICS_CHANGE_WORDS, ANALYTICS_READ_WORDS } from "@/lib/ai/tool-names/analytics";
import { BANK_FIX_WORDS, BANK_READ_WORDS, BANK_RECONCILE_WORDS, BANK_REMOVE_WORDS } from "@/lib/ai/tool-names/bank";
import { CHAT_POST_WORDS, CHAT_READ_WORDS } from "@/lib/ai/tool-names/chat";
import { CRM_WORDS } from "@/lib/ai/tool-names/crm";
import { FARM_DRAFT_WORDS, FARM_MOB_WORDS, FARM_NOTEBOOK_WORDS, FARM_READ_WORDS, FARM_RECORD_WORDS, FARM_SETUP_WORDS, FARM_SUGGESTION_WORDS, FARM_VISIT_READ_WORDS, LIVESTOCK_AND_FARMS_READ_WORDS } from "@/lib/ai/tool-names/farming";
import { MARKETING_WORDS } from "@/lib/ai/tool-names/marketing";
import { APPROVE_AND_PAY_WORDS, ORDER_WORDS, SALES_AND_PURCHASES_CHANGE_WORDS, SALES_AND_PURCHASES_READ_WORDS, VOID_AND_DELETE_WORDS } from "@/lib/ai/tool-names/sales-and-purchases";
import { WORKSHOP_CHANGE_WORDS, WORKSHOP_COST_WORDS, WORKSHOP_READ_WORDS, WORKSHOP_REMOVE_WORDS } from "@/lib/ai/tool-names/workshop";

/** One tool, the access level it needs and what it does in plain words. */
export type AiToolWords = { name: string; level: AiAccessLevel; words: string };

/**
 * What a connected AI can do, in plain words, for the AI page: one entry per
 * tool in `@/lib/ai/catalogue` (a test checks they match), with the access
 * level it needs. Browser-safe.
 *
 * Each area has its own file in ./tool-names/. The AI page shows them in
 * this order, which is why an area has more than one list: add a new tool to
 * the end of the list in its area's file that it fits.
 */
export const AI_TOOL_PLAIN_WORDS: readonly AiToolWords[] = [
  ...ORGANISATION_WORDS,
  ...ACCOUNTING_READ_WORDS,
  ...BANK_READ_WORDS,
  ...FARM_NOTEBOOK_WORDS,
  ...AI_WORKSPACE_READ_WORDS,
  ...LIVESTOCK_AND_FARMS_READ_WORDS,
  ...CHAT_READ_WORDS,
  ...CRM_WORDS,
  ...MARKETING_WORDS,
  ...FARM_READ_WORDS,
  ...WORKSHOP_READ_WORDS,
  ...FARM_VISIT_READ_WORDS,
  ...SALES_AND_PURCHASES_READ_WORDS,
  ...ACCOUNTING_MORE_READ_WORDS,
  ...ANALYTICS_READ_WORDS,
  ...ACCOUNTING_PROPOSAL_WORDS,
  ...FARM_DRAFT_WORDS,
  ...WORKSHOP_CHANGE_WORDS,
  ...FARM_RECORD_WORDS,
  ...WORKSHOP_COST_WORDS,
  ...FARM_MOB_WORDS,
  ...WORKSHOP_REMOVE_WORDS,
  ...FARM_SETUP_WORDS,
  ...CHAT_POST_WORDS,
  ...AI_WORKSPACE_CHANGE_WORDS,
  ...FARM_SUGGESTION_WORDS,
  ...ACCOUNTING_DRAFT_WORDS,
  ...ANALYTICS_CHANGE_WORDS,
  ...APPROVE_AND_PAY_WORDS,
  ...BANK_RECONCILE_WORDS,
  ...VOID_AND_DELETE_WORDS,
  ...BANK_REMOVE_WORDS,
  ...ORDER_WORDS,
  ...ACCOUNTING_CHANGE_WORDS,
  ...BANK_FIX_WORDS,
  ...SALES_AND_PURCHASES_CHANGE_WORDS,
  ...ACCOUNTING_SETUP_WORDS,
];

/**
 * Tools that void, delete, remove, archive, dispose of, undo, roll back,
 * exclude, reject, discard, lock or redo something: AI
 * apps are told they're destructive (MCP's destructiveHint), so an app that
 * asks before such calls asks. Each still confirms first itself.
 */
export function isDestructiveTool(name: string): boolean {
  return (
    /^(void_|delete_|remove_|archive_|dispose_|undo_|roll_back_|exclude_|reject_|discard_)/.test(name) ||
    ["set_lock_date", "recode_bank_transactions", "correct_journal", "unmatch_bank_lines"].includes(name)
  );
}
