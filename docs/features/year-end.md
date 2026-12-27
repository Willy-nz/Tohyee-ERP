# Features: Year end and period close

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Year-end pack** (Accounting › Year end › Year-end pack): one
  ZIP for the accountant for a financial year. It holds:
  - the trial balance, profit and loss, balance sheet and general ledger
    (CSV)
  - a bank reconciliation for each bank and credit card account as at the
    year end (PDF)
  - for a farm with co-op shares, the co-op share register for the year
    (CSV) and the statements its entries name (CSR9)
  - a read-me
  The figures come from the same report functions as the screens. Nothing
  is posted.
- **Books check** (Accounting; BC1-BC13, not yet reviewed): a person's
  month-end review, in six lists. The month's transactions, journals and
  bank matches, by the AI and by people, each put the unusual
  ones first and say why, to mark checked or query. Balances shows what backs up
  each balance sheet account: Tohyee compares the bank, receivables, payables,
  stock, fixed assets, prepayments, income in advance, accruals and payroll, and
  a person signs off the rest, with the tick lapsing if the balance changes. Then
  income and expenses unlike the three months before and last year, and the period
  close checks. An AI can't tick anything. GST and income tax balances are agreed
  by hand, and it doesn't stop a period being closed.
- **Period close** (Accounting; PC1-PC12, not yet approved by the owner), like
  ERP software's period close checklist: each financial year and its months,
  Open or Closed; for a month, checks Tohyee works out itself (bank accounts
  reconciled to the month end, no drafts dated in it, depreciation run,
  foreign-currency balances revalued, stock equals 1400 and nothing below
  zero, receivables and payables equal their control accounts, GST returns
  filed by the GST period setting, the opening balance account at 0.00),
  each with a link to fix it. A bank account with no statement is a
  warning an owner or admin can accept, not a block (as is common).
  Closing locks everything up to the month end (the database refuses
  journals dated in it); months are closed in order. Bookkeepers close
  when every check passes; with warnings only owners and admins, after
  confirming. Owners and admins reopen with a reason, which reopens every
  later month; closes, reopens, reasons and accepted warnings are in the
  audit log. It replaces the old lock date and unlock window on Settings.
  The financial year end can't change while a year is closed.
