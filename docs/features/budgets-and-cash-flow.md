# Features: Budgets and cash flow

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Budgets** (Reporting; BU1-BU8, not yet approved by the owner), as is common's
  budget manager: every organisation has an **overall budget**, and can add
  **named budgets**, each optionally for one tracking value (a Department,
  or a grant or segment as a custom segment). Each holds an amount per
  profit and loss account per month, typed or **quick filled** (the same
  amount each month, optionally changing by a % each month, or last year's
  actuals, optionally changed by a %). Budgets post nothing, are archived
  (never deleted), and every change of amounts is in the history with the
  amounts before and after. **Budget vs actual** shows actual, budget,
  variance and variance % per account with section totals, gross and net
  profit, for whole months; a budget for a tracking value compares with
  only that value's lines. Balance sheet budgets aren't built.
- **Cash flow forecast** (Reports, Cash flow forecast; CF1-CF9, tenant migration 0101), like the usual Cash 360: today's bank
  balance, then money in and out by day, week or month (about 3 months by
  default) from open invoices and bills on their due dates, repeating
  invoices and bills, unpaid expense claims, forecast items (once or every
  week or month) and account averages (e.g. wages from the last 3 or 6
  months), optionally drafts and sales and purchase orders. Shows the lowest
  balance and the first period below zero, each period's documents, and
  exports to CSV, Excel and PDF. The connected AI can read it.
