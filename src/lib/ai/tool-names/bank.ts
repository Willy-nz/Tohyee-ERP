import type { AiToolWords } from "@/lib/ai/tool-names";

/** Bank accounts, lines, rules, batches and proposals. */
export const BANK_READ_WORDS: readonly AiToolWords[] = [
  { name: "list_bank_accounts", level: "read", words: "Bank and credit card accounts, with their balances and how many lines are left to reconcile" },
  { name: "list_bank_lines", level: "read", words: "Bank statement lines, by account, dates, status, text or amount" },
  { name: "get_bank_line", level: "read", words: "One bank statement line, with Tohyee's suggested matches and the bank rule that applies" },
  { name: "list_bank_rules", level: "read", words: "Bank rules" },
  { name: "get_bank_rule", level: "read", words: "One bank rule" },
  { name: "list_accounting_reviews", level: "read", words: "Your scheduled accounting checks and recent results" },
  { name: "reconciliation_summary", level: "read", words: "Per bank account: lines left to reconcile, the oldest, and the statement vs ledger difference" },
  { name: "get_bank_batch", level: "read", words: "A batch of bank actions with what happened to each (done, refused, not started or outcome unknown)" },
  { name: "list_bank_batches", level: "read", words: "The newest batches of bank actions, with their counts" },
  { name: "list_mixed_use_lines", level: "read", words: "Which bank and card accounts are personal or mixed use, and their lines with how each was reviewed" },
  { name: "list_bank_coding_proposals", level: "read", words: "Bank coding proposals, with how many rows are proposed, posted, failed or rejected" },
  { name: "get_bank_coding_proposal", level: "read", words: "One bank coding proposal: each row's state, problems, and totals by account and GST" },
];

/** Reconciling. */
export const BANK_RECONCILE_WORDS: readonly AiToolWords[] = [
  { name: "match_bank_line", level: "full", words: "Reconcile a bank line with what's already posted, or by paying invoices or bills from it" },
  { name: "create_and_match", level: "full", words: "Code a bank line as spend or receive money (accounts, GST, contact) and reconcile it" },
  { name: "transfer_and_match", level: "full", words: "Record a transfer from a bank line, and match the other account's line too when it's clear which" },
  { name: "apply_bank_rule", level: "full", words: "Code bank lines with a bank rule, as OKing its suggestion does" },
  { name: "bulk_reconcile", level: "full", words: "Do up to 100 of these at once, as a batch: each line is done or refused on its own, and a batch cut short can be resumed" },
  { name: "resume_bank_batch", level: "full", words: "Carry on with one of its own batches after a lost answer, a rate limit or a restart, without doing anything twice" },
  { name: "unmatch_bank_line", level: "full", words: "Undo its own reconciliation within 24 hours (reversing what it posted on the line's date); anything else is for a person" },
  { name: "review_mixed_use_line", level: "full", words: "Review a line on a personal or mixed-use account as business, private, split or a refund (posting what the screen would)" },
  { name: "review_mixed_use_lines", level: "full", words: "Review up to 100 lines on personal or mixed-use accounts as a batch" },
  { name: "unreview_mixed_use_line", level: "full", words: "Undo its own review within 24 hours (voiding what it posted on the line's date); anything else is for a person" },
];

/** Bank rules, lines and proposals taken out. */
export const BANK_REMOVE_WORDS: readonly AiToolWords[] = [
  { name: "delete_bank_rule", level: "full", words: "Delete a bank rule, after confirming" },
  { name: "exclude_statement_line", level: "full", words: "Exclude a statement line (or include it again), after confirming" },
  { name: "ok_statement_line", level: "full", words: "Reconcile a line with its confident match, after confirming" },
  { name: "reject_bank_coding_rows", level: "full", words: "Reject rows of a bank coding proposal, after confirming" },
];

/** Recoding, redoing and bank rules. */
export const BANK_FIX_WORDS: readonly AiToolWords[] = [
  { name: "recode_bank_transactions", level: "full", words: "Recode spend and receive money in place, after showing the effect by account and month" },
  { name: "remove_and_redo_bank_lines", level: "full", words: "Remove & redo up to 100 reconciled lines after showing what it will do: unreconcile them and void what each line created (payments only if asked)" },
  { name: "unmatch_bank_lines", level: "full", words: "Unreconcile up to 100 lines (anyone's) after showing what it will do, as Unreconcile selected does; nothing is posted or voided" },
  { name: "create_bank_rule", level: "full", words: "Make a bank rule (it only suggests)" },
  { name: "update_bank_rule", level: "full", words: "Edit a bank rule (not switch it off or delete it)" },
];
