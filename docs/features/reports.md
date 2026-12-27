# Features: Reports

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Reports**: trial balance, profit and loss, balance sheet, stock valuation,
  aged receivables and payables, account transactions, the journal report,
  customer statements, the GST return and GST audit report (below).
  The financial year end is a setting (default 31 March); the balance sheet
  shows current year earnings and retained earnings (the retained earnings
  account plus all earlier years' profit), with no closing journals, like
  ERP software (YE1-YE4, not yet approved by the owner). The **trial balance** is
  ERP software's (TB1-TB4, decided 1 Oct 2026, not yet approved): income and
  expense accounts show this financial year to date, and earlier years'
  profit is in retained earnings, so it matches the balance sheet and still
  balances.
  Each standard report reads like the usual (not yet reviewed): one toolbar (date presets from This month to Last financial
  year or your own dates, the report's filters, Update, "⋯" and Export to
  PDF, CSV or Excel), then a statement heading (title, organisation, "For
  the period ..." or "As at ...") and the table in statement style (no row
  lines, a line above totals, a double line under net profit and net
  assets, blank zero cells, amounts that link to their transactions). PDFs
  have the same lines and say when they were produced in NZ time. On a
  phone account names wrap and the amounts stay on screen.
  The profit and loss and balance sheet **compare** with up to 11 earlier
  months, quarters or years, with a Total and Year to date on the profit and
  loss and a **% of trading income** column (RX1-RX4); every financial
  report (profit and loss, balance sheet, trial balance, budget vs actual)
  takes a **tracking filter**, including "Not set" (RX5, RX6). Custom report
  amounts and group totals open Account transactions; income and expense
  accounts there open at the start of the financial year (ATX6). The
  connected AI has the same options and a budget_vs_actual tool
  (not yet reviewed). Compared periods run **oldest
  first** (the chosen period on the right, then Total and Year to date);
  **Order** next to "Each period" switches to newest first, and each
  report remembers the last choice in that browser (RX7).
  **Edit layout** on the profit and loss and balance sheet starts from the
  standard rows; the editor has one Save (changes preview first), drag or
  arrow-key row moves, names typed in place, Group for chosen accounts,
  hidden rows, page breaks, row notes, and × ÷ and % of formulas (blank
  when dividing by zero). An account drags onto another group to move it
  there, or ticked accounts **Move to** a group (CR21); an account drags up or
  down within its group, or a ticked one moves **Up** and **Down**, to set the
  group's order (CR26); the editor lists
  every account in use, with or without an amount (CR23); the first Update
  layout makes the layout the one Reports shows (CR22, not yet reviewed). Save as keeps named versions; one can be the
  **default layout** that Reports shows (deliberately unlike other accounting software, which
  keeps one org-wide layout). Saved reports are in the picker, with
  favourites; custom reports export like the standard ones. The AI can
  list and run custom reports and start drafts (CR16-CR20, not yet reviewed).
- **Saved searches** (Reports, Detail; tenant migration 0305): a
  list of one kind of record, filtered, with chosen columns and a sort,
  kept under a name. Invoices, bills, ledger lines, money spent and
  received, contacts (customers and suppliers) and items. An organisation's
  own custom fields are fields too (text, numbers, money, dates, tick boxes
  and lists; one holding several choices is found by any one of them), and
  the custom fields of the customer or supplier a record is for ("Customer:
  Region" on an invoice), with their email and phone. So are its tracking
  categories: a ledger line's own, and on an invoice, bill or bank
  transaction "on any line", where "is" finds those with a line that has
  the value and "isn't" those with none. Filters are
  joined with "and": text (contains, is exactly, starts with, empty), money
  and numbers (more or less than, between), dates (on, before, after,
  between, or a moving range such as this month or the last 30 days) and
  choices such as status. Invoices and bills have "Still owing" and "Days
  overdue". Results come from the live books every time, 100 at a time,
  with a count of all that match and a total for each money column (left
  off when the matches are in more than one currency), and download as a
  CSV file of up to 5,000 rows. A search is private to its maker; a
  bookkeeper or above can share one with everyone who can see the books,
  and only its maker or an admin changes or deletes a shared one. A search
  can only name fields from a fixed list for its kind of record, and what's
  typed is passed as a value, never as part of the query. Invoices and
  A search can have up to five **calculated
  columns**: a name and a sum over the record's own number and money fields
  ({total} - {owing}), with plus, minus, times, divide and brackets. They
  show, filter and sort like any number; dividing by zero leaves the cell
  empty. Money added to or taken from money is shown and totalled as money. The sum is read by a small grammar of its own and written out from
  the fixed field list, so nothing typed is run as it stands. Invoices and
  Bills have **Save this view**, which starts a search from the tab, the
  search text and the sort being looked at. **Show on Home** (tenant migration 0306) puts a search
  on Home with how many match now and its first money total: a private one
  on its maker's Home, a shared one on everyone's. **Email me this** is each
  person's own choice for a search they can open: every day, every week
  (from Monday) or every month, and every time, only when there's something
  in it, or only when there's something new in it. The hourly job (not
  before 6 am; off with TOHYEE_SAVED_SEARCH_EMAILS=off) runs the search as
  that person with the role they have that day, sends the count, the first
  25 rows and the totals as plain text, and stops for someone who has left
  or can no longer open the search. Nothing goes if the server can't send
  email.
- **Custom reports** (Reporting, tabs Home, Custom, Drafts, Published and
  Archived): start from the profit and loss or balance sheet, then change the
  title, the columns (1-12 months, quarters or years, a difference and %
  column, and year to date on profit and loss), and the rows (groups of
  accounts by type or by code, showing each account or just the total,
  formula rows that add and subtract other rows, headings, and the balance
  sheet's earnings lines), move and delete them, and add more tables and
  notes. Accounts left out or counted twice are listed on the report.
  Publishing keeps a frozen copy that never changes (the database refuses);
  drafts and published reports can be archived and brought back, and drafts
  deleted. "Print or save as PDF" prints just the report. A profit and loss
  can show a **budget column** and **actual less budget** (BU7). See
  examples CR1-CR10.
- **Aged receivables** (Reporting): what each customer owes as at a date,
  by days past due (current, 1-30, 31-60, 61-90, over 90) less unused
  credit, each row opening to its invoices, and totalling to accounts
  receivable; with "Roll up sub-customers" a parent shows itself and its
  subs (RC9-RC11).
- **Aged payables** (Reporting; examples AGP1-AGP3, not yet approved by the owner): the same for suppliers, what's owed on each bill as at a date by
  days past its due date, less supplier credit not yet used, each row
  opening to its bills and credit, totalling to accounts payable (the
  ledger's figure is shown beside it).
- **Account transactions** (Reporting; ATX1-ATX5, not yet approved): the
  general ledger detail for one account or all of them over a date range:
  opening balance, every posted line (date, source with a link, description,
  contact, debit, credit, running balance) and closing balance, tying to the
  trial balance; voids and corrections are their own lines; with Advanced
  reporting, only lines tagged with a tracking value (and those under it).
- **Journal report** (Reporting; JR1-JR3, not yet approved): every journal
  posted in a date range with its lines, where it came from and who posted
  it and when.
- **Report commentary** (AC1-AC2, core migration 0008, tenant migration 0103): a commentary card on the cash flow forecast and on a
  group's consolidated profit and loss and balance sheet. The connected AI
  can suggest one ("Suggested by the owner's AI key Claude, not checked") that a
  bookkeeper accepts, edits or removes; people can write their own.
- **Tier 3 and Tier 4 performance reports** (Reports › Financial statements; NPR1-NPR10, not yet reviewed): the organisation chooses
  special purpose statements, Tier 3 (accrual) or Tier 4 (cash). Entity
  information, a statement of service performance with measures for both
  years, statements in XRB's minimum categories (each account's category
  suggested from its type until chosen), cash by what it was for (payments
  split by the invoices and bills they paid, credit cards as cash, GST as one
  line), and draft notes for each tier, as one PDF. Opening balances
  entered during a year show on their own cash line, not as receipts or
  payments (NPR11). Accounts nothing has been posted to are hidden on the
  categories list until asked for.
- **Save transaction reports as custom** (examples CR11-CR15, tenant migration 0086). Account transactions, aged receivables and
  payables, sales by salesperson and the journal report can be saved with
  their own title, filters and columns: contact details and fields, document
  fields, and on account transactions and the journal report, line fields
  and tracking. Columns can be reordered; figures never change.
