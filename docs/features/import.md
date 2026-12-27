# Features: Bringing in existing books

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Import and export** (Accounting > Settings, admins and owners; examples IM1-IM21, not yet approved by the owner): a wizard following the usual import
  assistant for bringing in existing books: upload CSV or Excel, map columns
  (automatic for Tohyee's own columns and for Xero-style exports, labelled
  "From another accounting system"; remembered per organisation), check
  every row, then import the whole file in one transaction or nothing. Steps:
  chart of accounts (by code; Tohyee's own control accounts keep their type
  and can take the other system's code), contacts (by name, with addresses,
  GST number, payment terms and custom fields), products and services (by
  code), then opening balances as at a conversion date: the trial balance,
  stock on hand, and open invoices and bills, posted together once through
  3900 Opening balance (equity, like the usual and other accounting software's opening balance accounts) so accounts receivable,
  payable and inventory equal their documents and stock; open invoices keep
  their numbers and stay out of sales reports. Open invoices and bills carry
  the GST in what's still owed (a GST column, the whole invoice's GST with
  its total, or a GST code), as is common: on the payments basis (and for
  purchases on the hybrid basis) paying them after the conversion puts the
  paid share of their GST in that period's return; on the invoice basis it
  was returned before, so never again. The check shows how the GST account's
  opening balance splits between the old returns and the open documents. A final check compares the trial
  balance at the conversion date with the imported one and locks the period.
  Accounts get a usual GST code, filled in when the account is picked on a
  line. The chart of accounts, contacts and items export as CSV.
  **History** (step 7; IM22-IM28, as is common's journal import does, not yet reviewed): a general ledger from the old system after
  the opening balances, such as a year from MYOB, comes in as one journal
  per date and ID# (MYOB's Src and ID# can be joined), up to 50,000 rows.
  MYOB's layout with account headings works; rows without dates are
  skipped. Every journal must balance and every account exist, or nothing
  posts; a transaction already imported is refused. Imported journals are
  "Imported history", out of the journal list unless chosen there, and in
  every report. No GST codes, so GST returns leave them out.
- **Voiding opening invoices and bills** (IM29): one with GST asks whether it
  was entered by mistake (no GST change) or its supply was cancelled (its GST
  is corrected on the void date).
