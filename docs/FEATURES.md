# Tohyee feature scope

What's built, what's intentionally not, and what comes next. "Built" means it
works end to end and has tests; nothing is listed as built if it only records
that something happened.

## Built

- **Organisations**, each with its own PostgreSQL database, created and
  repaired by server admins.
- **The demo farm** (for now, to be taken out
  later: [docs/DEMO-FARM.md](DEMO-FARM.md)): a server admin adds it where
  organisations are added, on the Windows server
  app's Organisations page or the server settings' Organisations page in the
  browser (or runs `tohyee-admin demo add --owner EMAIL`), for themselves or
  another login, and that person gets their own **Kōwhai Dairies
  Ltd**, a made-up ~300-cow Otago dairy farm, made in the background with a
  progress bar (about 20-40 seconds). It's entered through Tohyee's own
  services from 1 June at least a year back to today: co-op milk invoices
  (kg MS), bills, bank statements imported and reconciled (the last few days
  left to do), two-monthly GST returns filed and paid, opening balances and
  fixed assets with monthly depreciation, fortnightly payroll for two staff
  with PAYE paid (on servers with `TOHYEE_SECRET_KEY`), the herd's calving,
  culls, bulls and year-end counts, two farms with paddock maps, farm walks,
  grazings, supplements, fertiliser plans with applications and linked bills,
  soil tests, co-op shares and dividends, benchmark figures, a season budget,
  the farm calendar and notebook, farm safety (hazards and no-go zones, emergency details, an induction with sign-offs and a gate sign-in, equipment with pre-start checks and one machine out of use, training, chemicals with made-up safety data sheets, a near miss and an incident), this week's mobs, readings and calendar jobs, three
  finished spreader jobs with GPS tracks linked to fertiliser applications
 , and Analytics (the books copied in, a
  shaped table of milk solids beside the ledger, and four reports: Farm
  performance with working expenses per kg MS, Accounts: profit, cash and
  GST, Farm and Business overview). A **DEMO** badge shows on every page.
  It never reaches outside Tohyee: its automatic jobs stay paused, and
  sending email, mailbox, bank, IRD and sales connections and adding people
  are refused with a message saying why. **Reset** makes it again from the
  start, **Delete** removes it (both ask first; server admins, on the same
  Organisations pages); one each. The books' organisation menu doesn't offer
  it. `TOHYEE_DEMO_FARM=off`
  turns it off. Not yet reviewed by the owner.
- **The look (2026 redesign, 4 Oct 2026):** a simpler top bar where each menu opens a short grouped panel, one **apps launcher** button (Accounting, CRM, Analytics), one **+ New** button for every "New …" action, a **search / command palette (Ctrl+K)** for any screen, an **AI** item, a **notices bell** for non-blocking warnings, light and dark themes that follow the computer (switch in the user menu), the Inter font with tabular figures, and a short fade between pages. Reports and printed documents stay on white paper.
- **Server settings apart from the books** (organisations, users, remote
  access, email, updates), open only on the server computer itself. On
  Windows they're in the **Tohyee server app**: an icon by the clock (the
  logo with a green, amber or red dot; started when you sign in, like a
  media server's) that shows whether Tohyee is running, restarts it, backs it
  up and opens the logs, and a dark window for the settings with a sidebar
  (Home; Organisations and Users; Backups and Updates; Remote access, Email
  and Analytics; Stats, with a badge where something needs attention). **Home**
  shows whether the server is running (version, how long it's been up), what
  needs attention, the last backup, remote access, the organisations and email at a glance, the latest
  Tohyee news (GitHub releases plus announcements from `website/news.json`,
  fetched at most every four hours and kept for when the computer is
  offline) and a (light-hearted) conference card. On Docker and Linux they're a **command-line tool**
  (`tohyee-admin.cjs` in the image, `npm run admin` from a checkout).
- **Nightly backups** of each organisation (and the server's own database),
  encrypted with the server's backup recovery key, into a folder the server admin
  chooses (a OneDrive folder gets copies off the computer); each checked after
  it's made; 14 daily and 12 monthly kept, or as many days (3 to 90) and
  months (0 to 60) as the server admin sets (BKL1-BKL2); members' private
  mail copies can be left out to make them much smaller, and are copied
  again from the mail provider after a restore (BKL3-BKL4); failures
  retried hourly and emailed to server admins. They can be made **every hour** instead (BKS1-BKS3,
  for a server with a backup server at a second place): the newest 24 are
  kept as well. A fresh Tohyee can be made a **backup server** for another
  one (BKS4-BKS7, Server › Backup server or `backup-server pair`): it takes
  no changes, only server admins can look, and it runs no automatic jobs.
  It **keeps its copy up to date** from the main's backups folder (BKS8-BKS12):
  each newer backup is restored beside the copy in use, checked, then
  swapped in; people and memberships follow the main; it holds the main's
  organisations and no others (one the main removes is archived for 30
  days, then deleted); and the main's Backups page shows what it has taken.
  Each server emails its admins when the other goes quiet (BKS13-BKS14).
  **Switching over** (BKS15-BKS19) is a person's call: a server admin or an
  organisation's Owner types their password again and confirms the old
  main is off; the backup server becomes the main and jobs come on. An old
  main that comes back finds a note in the backups folder and stops, and
  can be paired as the backup server. Given the main's address, the
  backup server asks it every 5 minutes and **offers a switch-over** by email
  after 15 minutes without an answer (BKS20). **Practise a switch-over**
  (BKS21-BKS22) checks every copy opens, the note can be written and the
  outside address answers, without switching.
  **Restoring** makes a copy of the organisation, so
  nothing is overwritten, and works on a new server given the old server's
  recovery kit (below).
- **Menus**: Home, Sales, Purchases, Banking, Payroll, Reports, Accounting,
  Tax and Settings across the top (Contacts under Sales/Purchases), each opening to its overview, lists and settings; a ☰ menu with
  every page until someone has. **Managed backups**: a
  **Backups** page in Server settings (and a Status card in the server app)
  shows the latest backup and its age, when the newest files were last read
  back and checked again (weekly, or **Check backups now**), off-site as
  **not verified** (Tohyee can't see OneDrive uploads; the server app warns
  when OneDrive isn't running), the space used and free, and what needs
  attention or isn't proven, with no "safe" badge. Each file's SHA-256 is
  recorded; a file changed, replaced or deleted afterwards fails the check.
  Damaged files are never counted towards or deleted by pruning; a missing
  folder or a disk that's clearly too full fails the backup at once with a
  message saying what to do, keeping the older backups. **The recovery kit**
 : backups are encrypted with a recovery key of their own
  (format 2), kept apart from the server's live secrets; the kit is that
  key alone, as a recovery code or a passphrase-protected recovery file
  (optional random name, said to be a convenience only), got with the
  password again and checked by giving it back, per key version. A new
  recovery key can be made; older backups keep opening and the status says
  which earlier kit to keep until when. The recovery kit is the only way in:
  the older backup key and the first backup format were removed before anyone
  used Tohyee. **Restore on this computer**: a
  wizard finds backups in any folder (OneDrive, a USB drive), takes the
  recovery code or file, checks the whole backup and its version first,
  restores as a new organisation (keeping its ID on a replacement
  computer), re-encrypts stored secrets for this computer, and starts the
  copy with its automatic jobs paused until a server admin turns them on.
  **Recover people** brings users, passwords, two-step sign-in and
  memberships back from a server backup with their own IDs, so private
  mail stays its owner's, with their Sign in with Google links (a Google account already linked to another login here is reported and left there). **Test a restore** proves the newest backups
  restore, in a scratch database. An interrupted restore is cleaned up.
  Design: `docs/BACKUP-RECOVERY.md`.
- **Menus**: Home, Sales, Purchases, Banking, Payroll, Reports and Accountant
  across the top (Contacts under Sales/Purchases; Tax and Accounting under
  Accountant), each opening to its overview, lists and settings; a ☰ menu with
  the same sections on phones, where line editors stack each line's fields.
  Long columns have grey sub-headings so each group is two to six links, and
  settings live on an **All settings** page of cards (Settings › All settings)
  with the five most used left in the menu. Page titles
  use the interface font and Home has a compact header with no picture
 . Fields in a row line up by their controls, so help
  and error text under one doesn't move the others.
  **Home** is now one page dashboard: four tiles (Cash in bank; Money owed to
  you; Bills to pay with due-this-week; Next GST return), net profit by month,
  a To do card and recent activity. With Farming on, Home is the **farm
  Home** (FH1-FH8): this week on the farm (private to
  you) and Needs checking, stock by class with AI suggestions waiting,
  pasture cover, growth and supplements, fertiliser planned against applied,
  farm working expenses per unit against last season, a small Money card and
  the farm notebook. Each card links to its page, and empty cards are hidden.
  Customise turns cards on and off and orders them, per person, with
  Analytics tiles pinned alongside (up to 10). It also has **Records to
  catch up on** (old farm walks, unmeasured paddocks, missing season
  figures, bank lines to reconcile, stock suggestions and your own calendar
  items to check) and **Cash this season** (month ends from the bank, then the cash flow forecast to the season's end; FH9-FH11). Not
  yet: production and income, FWE against budget and soil tests due.
  **Starting dashboards** (HD1-HD5): sales
  reps and managers start on the CRM Home, farms on the farm Home and
  everyone else on the owner's Home, each with starting cards for their
  kind; your own Customise always wins, and **Go back to the starting
  cards** undoes it. Bills to pay and Needs attention show overdue bills,
  and Home offers Jobs and Sales pipeline tiles. No practice manager
  dashboard.
- **Logins and roles**: server admins; per-organisation owner, admin,
  bookkeeper and viewer; first-time setup; password changes and resets;
  sign-in lockout; admin CLI for recovery.
- **Invite people from People and roles** (as is common practice): an owner or admin enters a name, email and role and presses
  **Invite**. Someone who already has a login is added straight away, as
  before (nothing is sent to them). Someone new gets a login that only
  opens this organisation (never a server admin) and an emailed link to set
  it up: choose a password, or Continue with Google. Until they first sign
  in they show as **Invited**, with **Resend** (a new link; the old one
  stops) and **Cancel** (takes them out, and takes away the login the
  invitation made if nothing else uses it). When the server can't send
  email, the inviter is shown the link to pass on. Only owners invite
  owners. An organisation can add or invite 30 people an hour. Audited.
  The demo farm refuses it. Server › Users still manages every login.
  Each invitation says whether its link was emailed and when it stops. An
  invitation held until the person confirms their address shows under
  **Waiting to join**, with Resend and Cancel.
- **Time-limited access**: when inviting someone, or
  later on People and roles, an owner or admin can choose **Access from**
  and **Access until** (a date, and a time if wanted; New Zealand time).
  Before the start and after the end Tohyee refuses everything they try
  (pages, the API, AI keys and AI apps, farm app keys, calendar links) and
  tells them "Your access to … ended on …. Ask … to extend it." Each person
  shows "Access until 12 Dec", "Ended" or "Starts", with **+1 week**,
  **+1 month**, **Dates** and **End now**, and a filter for access ending
  soon. The member and the owners and admins get an email (when Settings ›
  Email is set up) and a notice 3 days before it ends. Ended members stay
  listed, greyed, with **What they did** (their actions in this organisation, 100 at a time with **Older**; every action shows once, even when many share a time); nothing is deleted. One owner always keeps access with no
  end. There's no way yet to limit someone to one area (for example only
  bank reconciliation): use the role, payroll access and farms.
- **Hire help**: Settings › Hire help writes a job
  brief for hiring a bookkeeper or other help. Tick what needs doing (bank
  reconciliation, GST return, catch-up, year-end, payroll, set-up); Tohyee
  adds facts from the books as counts and periods only (lines not
  reconciled and which months, bank accounts, GST period and basis, modules
  on). Choose the access and how long, check and edit the brief, copy it and
  post it on the hiring site you use. **Invite them** opens the invite on
  People and roles with the role and dates filled in. No names, amounts or
  bank details go in the brief.
- **Payroll employee records** (PE1-PE12; examples not yet approved by the owner):
  employee details, pay frequency, tax code, student loan and KiwiSaver
  settings (including a temporary rate reduction approved by IRD, with its
  dates, PR13b); IRD numbers and bank accounts are encrypted. Employees are
  archived, never deleted. Job title, reports-to, pay groups (each with a pay
  frequency) and employee groups. **Pay rate history**: salary or hourly rate
  from a date, kept for ever; the current rate is the one in effect today.
  **Cost allocation**: where each employee's pay is charged, split by % across
  Department, Class, Location, a project and an R&D activity from the R&D
  register, totalling exactly 100.00%, from a date, keeping the history;
  the employee list shows each person's primary department. Splitting an amount
  shares out the cents so the parts always add back to the whole. **Payroll
  access**: only members an admin has given it to (bookkeeper or higher) can
  see or change any of this; the first owner has it to start with. Pay runs,
  paying wages and IRD, bank files, payslips, the payday filing file,
  timesheets, payroll reports and Holidays Act leave are below.
- **Chart of accounts** with account classes and types, a starting NZ chart,
  archiving, and foreign-currency accounts.
- **General ledger**: manual journals in the base currency (lines on
  foreign-currency accounts also carry the foreign amount and rate), corrections by
  reversal and replacement, period close (below), idempotent
  posting, database-enforced balancing and append-only history.
- **FX revaluation** of foreign-currency asset and liability accounts, with
  carrying amounts and (where Tohyee has them) foreign balances taken from
  the ledger, and automatic next-day reversal; also the open
  foreign-currency invoices, bills, credit notes and overpayments on
  accounts receivable and payable, one currency at a time and, like
  ERP software, each document on its own at its own rate, listed on the
  revaluation (MC8, MC39-MC43). A revaluation can be **voided** (both its
  journals reversed); a transfer out of a foreign account dated before a
  revaluation's reversal is refused, as is revaluing an account again
  before its last revaluation is reversed (FXB12-FXB13).
- **Multi-currency invoices, bills, credit notes and payments** (built overnight 1 Oct 2026 following common practice, examples MC1-MC13 not yet approved by the owner): a contact has a currency (like the usual primary currency); its
  documents are in it at a rate for their date (from the exchange rates
  list, else the last rate used; changeable), each line converted to NZD on
  its own; accounts receivable
  and payable carry the foreign amount beside the NZD; payments are in the
  document's currency into or from a bank account in that currency or NZD, at
  their own rate, with the realised gain or loss on 7020; credit notes applied
  at another rate realise the difference; aged receivables and payables and
  customer statements show the document currency and NZD; overpayments,
  applying them, and refunds of overpayments, credit notes and supplier
  credit notes are in the document's currency at their own rate, realising
  the difference on 7020 (MC14-MC19); one payment can pay several of a
  contact's foreign documents at one rate, each with its own gain or loss
  (MC20-MC24); quotes, sales orders, repeating invoices and bills and purchase orders are
  in the contact's currency with no rate, and the invoice or bill made from
  them takes a rate for its own date (MC25-MC28; repeating ones are approved
  automatically only at a rate from the exchange rates list); stock items on foreign-currency documents are valued in NZD at
  the document's rate, and cost of sales is the NZD average (MC29); like
  ERP software, the cent or two left by rounding when a payment, credit or
  refund settles a foreign document goes to 7050 Rounding gains and losses,
  apart from the realised gain or loss on 7020 (MC31-MC38);
  projects and CRM opportunities for a customer in another currency are in
  it, and so are the invoices made from them (MC61-MC70).
  Any GST code, standard-rated included (built overnight 1 Oct 2026 following common practice and IRD, examples MC71-MC83 not yet approved by the owner):
  GST is worked out in the document's currency and each line's GST
  converted at the document's rate, posted to 2100 in NZD and never changed
  by payments or revaluations; the GST return and GST audit report count
  the NZD amounts, and bills on the payments or hybrid basis their NZD share
  at the bill's rate; the documents' screens show the NZD GST beside the NZD
  total.
- **Currency exchange rates list** (built overnight 1 Oct 2026 following the usual Currency Exchange Rates, examples MC46-MC53 not yet approved by the owner): Accounting › Exchange rates keeps rates for each foreign currency
  with the date each takes effect (NZD per 1 unit), added one at a time or
  pasted from a spreadsheet by bookkeepers, admins and owners, audited, and
  corrected by a newer entry or archiving (never changed or deleted). New
  foreign-currency invoices, bills, credit notes, payments, refunds, bank
  statement lines, accepted quotes and copied purchase orders start with the
  rate in effect on their date (else the last rate used); foreign repeating
  invoices and bills are approved automatically when the list has a rate for
  their date (else left as drafts saying why); FX revaluation suggests the
  list's closing rate. No automatic daily feed (a question for the owner).
- **Stock**: receipts, sales, stocktake adjustments, customer and supplier
  returns, landed cost; weighted-average costing to the cent; every movement
  posts its journal in the same transaction. **Stock tracking** (ST1-ST12):
  stock items on bills, invoices and credit notes move stock with the
  document's journal, at weighted average **per location** (the line's
  Location tag; one pool without locations). Bills put stock lines on the
  inventory account; approving an invoice posts its cost of sales; credit
  notes restock at the original sale's cost; voids put stock back exactly;
  units and kits move the right stock. **Negative stock** is a setting (off
  by default): sales below zero are costed at the average, the last cost or
  the purchase price, and the bill that fills the shortfall tops up cost of
  sales. Stock always equals the inventory account (the database and the
  app keep anything else off it), and the **stock on hand** report shows it
  by item and location beside the ledger. **Transfers between locations**
  (Stock screen; TR1-TR6, not yet approved by the owner) move a quantity at the
  from-location's average cost (the whole remaining value when all of it
  goes) with a journal moving the value between the locations on the
  inventory account, whose total never changes; the negative stock
  setting, backdating and period locks are respected.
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
- **Contacts**: customers and suppliers with optional email, phone, postal
  (billing) address and GST number (format-checked only); search by name or
  email; archiving instead of deleting. Customers are used by sales invoices
  and suppliers by bills. Customers also have a delivery address and
  **payment terms** (N days after the invoice, N days after the end of the
  month, or day N of the following month; six NZ defaults to start, archived
  never deleted), and a new invoice's due date comes from them (still
  editable on the draft). See examples RC1, RC2. **Suppliers** have their
  own payment terms from the same list (like the Terms on ERP software's vendor
  record): a new bill's due date comes from them (still editable on the
  draft), and repeating bills and copy to bill use them. See examples
  SPT1-SPT5 (not yet approved by the owner).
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
- **Customer statements** (Contacts; CST1-CST5, not yet approved): an
  activity statement for a date range (opening balance, invoices, credit
  notes, payments, refunds and their voids, closing balance) or an
  outstanding statement as at a date, both aged by due date at the foot; a
  parent customer can include its sub-customers. Printed or saved as PDF
  with the browser's print, or emailed as a PDF (below).
- **GST audit report** (Tax; GA1-GA4, not yet approved): for a GST period
  on the organisation's basis, or a filed return as filed, every document
  behind Box 5, 6 and 11, the Box 9 and 13 adjustments and the lines left
  out, grouped from the GST return's own lines so each list adds up to its
  box to the cent. Each of these five reports has "Print or save as PDF".
- **Not registered for GST** (NR1-NR8): Settings › GST has **Registered for GST** with optional
  "Registered from" and "Registration ended" dates. On a date the
  organisation isn't registered, only No GST codes can be used on sales,
  purchases, expense claims and bank lines, items don't add their GST code,
  new documents start with No GST amounts, documents print as **Invoice**,
  and the Shopify and WooCommerce postings leave GST out. While not
  registered the GST return and GST audit leave the menus, and period close
  shows the GST check as not applicable. The last return before
  deregistering lists the fixed assets still held as a reminder. Approved
  documents never change; dates that would leave GST in the books outside
  the registration are refused.
- **Confirmed GST registration** (GSR1-GSR10, following common practice, not yet reviewed): a new
  organisation is created with an answer to "Is it registered for GST?"
  (yes, no, or not sure yet: no GST until confirmed). Settings › GST asks
  until someone confirms, and records who and when. While unconfirmed but
  set as registered, Shopify and WooCommerce orders wait and the AI can't
  choose GST codes on bank lines; the store setup only suggests 15% → GST
  for a confirmed registration. Changing registration lists the months
  with entries it reaches and needs the person to say they'll correct
  them; nothing posted is rewritten. MCP's `get_organisation` reports the
  same status. AI bank coding needs `gstEvidence` for registered
  organisations; `supplier_registered` (GSR10a, tenant migration 0334)
  lets the AI claim GST on its own judgement that the supplier charges
  it, except on mixed-use and personal accounts.
- **Tax codes** as settings. Sales invoices and bills apply them; manual
  journals don't. A new organisation starts with the standard NZ codes
  (GST 15%, Zero rated, Exempt, No GST, from 1 Oct 2010); existing
  organisations with no codes at all were given them by migration 0031.
- **A tax code's "Available on"** (built overnight 1 Oct 2026 following common practice, examples TAO1-TAO12 not yet approved by the owner): **Sales**,
  **Purchases** or **Both**, chosen when a code is added and changed by
  admins on the Tax codes screen (audited). Every existing and starting NZ
  code is Both. Sales lines (invoices, credit notes, quotes, repeating
  invoices, receive money, project and CRM invoices) take only Sales or Both
  codes, purchase lines (bills, supplier credit notes, purchase orders,
  repeating bills, spend money, expense claims) only Purchases or Both,
  checked on save and approval; approved documents are never checked again,
  and a draft with a code no longer on its side is refused until it's
  changed. Editors list only the codes for their side. Contact defaults,
  items' codes, bank rules and the tax code for exports must be on their
  side, and a code's Available on can't change while one of those uses it on
  the side it would lose (the refusal lists them).
- **Sales invoices** in the base currency (or the customer's currency, MC1-MC13): drafts that can be edited and
  deleted, tax-exclusive, tax-inclusive or no-tax amounts, GST worked out and
  rounded per line, approval that numbers the invoice (`INV-0001`, with no
  gaps) and posts its journal on the invoice date, and voiding that posts the
  exact reversal on the void date. Period locks apply to both; approving and
  voiding are idempotent. See examples I1-I9. A line can be free (price
  0.00, shown on the invoice) or negative (a discount or trade-in) as long
  as the total is above zero; for less, use a credit note (ZN1-ZN4, following common practice, not yet reviewed). Bills, purchase orders and repeating bills
  take free and negative lines too, except for stock items (ZN5-ZN8).
- **Quotes** (Sales; QT1-QT8, not yet approved by the owner): drafts with the
  same lines as an invoice and an optional expiry date and terms; finalising
  numbers them (`QU-0001`, no gaps) and locks them (the database refuses
  changes); accepting makes a draft invoice with the same lines, due by the
  customer's payment terms or a date given, linked both ways; declining
  closes it; a finalised quote past its expiry date shows as expired;
  copying makes a new draft. Quotes post nothing. A quote shows **Sent**
  only once an email of it has been accepted by the email server (below); its
  status doesn't change. A finalised quote can instead be **accepted as a
  sales order** (SO9).
- **Online acceptance of quotes** (QT9-QT11, following common practice, not yet reviewed): a finalised quote's PDF is sent for the
  customer to sign. They open a one-time link, enter a code emailed to them,
  read the quote and sign (typed or drawn) or decline with a reason. Signing
  accepts the quote with no invoice yet; the invoice or a sales order is made
  from it afterwards. Accepting or declining in Tohyee voids the request.
- **E-signatures, the core** (docs/E-SIGNATURES.md):
  a signing request keeps the PDF's exact bytes and SHA-256, and a signer
  list (members matched by email, who can also sign in Tohyee). One-time
  links, emailed codes, typed or drawn signatures with "I agree to sign
  electronically", the time, IP address and browser. The signed copy adds a
  signature page and an audit certificate and is kept append-only; "Check a
  copy" re-hashes a file to say whether it's unchanged since signing.
  Voiding (with a reason) stops the links; documents never change after
  sending. Emails go through Settings › Email, and none are sent when it
  isn't set up. The AI can list and read signing requests, never sign.
  Not tried with a real customer's mailbox yet.
- **Signing the year-end accounts**: Reports › Financial
  statements sends the year's PDF to the directors or officers to sign (in
  order or any order; members can sign in Tohyee). The signed copy is kept
  with that year. A new version replaces the open request.
- **Signing staff paperwork**: employment agreements
  (an uploaded PDF, from the payroll employee, payroll access only) and
  farm safety inductions (written to a PDF with the farm's hazards and
  emergency details; each person signs their own, and signing adds their
  induction sign-off to the farm's safety records as "signed
  electronically").
- **Signing any PDF**: Sales › Signing lists every request,
  and "Send a document" sends an uploaded PDF to up to 20 people, in order
  or any order, with optional reminders (every day, 3 days or week; each
  reminder is a new link). "Send a new version" replaces a document.
- **Sales orders, stage 1** (Sales; SO1-SO12, not yet approved by the owner),
  following the usual sales orders: drafts to a customer with the same
  lines as an invoice (items, units, price levels, tracking, custom fields,
  salesperson), an order date, an optional expected date, a reference and a
  memo; made by hand or by accepting a quote. Approving numbers them
  (`SO-0001`, no gaps) and locks them (the database refuses changes). They
  post nothing and don't change stock or GST. **Invoice** makes a draft
  invoice for what's left on each line, or less for a part invoice, each
  line linked back to its order line. What's invoiced per line is worked out
  from approved linked invoices (draft ones shown separately), never typed;
  voiding an invoice or deleting a draft gives its quantities back. Linked
  invoice lines keep their item and unit, the invoice keeps its customer,
  and invoices can't add up to more than was ordered on a line (the
  database refuses too). The status (draft, pending billing, partly billed,
  billed, closed, cancelled) is worked out from those figures; an approved
  order can be **closed** (nothing more to invoice; not while it has draft
  invoices) or **cancelled** (only with no invoices other than voided
  ones). In the customer's currency with no rate; each invoice takes a rate
  for its own date (SO10). Cost of sales is still posted when the invoice is
  approved. Not yet: reserving stock, deliveries, line discounts, editing an
  approved order, closing single lines, printing or emailing orders, and CRM
  or Shopify orders.
- **Late fees** (Sales; LATE1-LATE12, following common practice, not yet
  reviewed): an option an admin turns on, after checking their terms of
  trade. A flat fee (once per overdue invoice, GST like the sale) and simple
  daily interest (exempt), after days of grace and over a minimum, each
  overdue invoice charged on a new invoice of its own. Shown first, made
  when someone presses the button or by itself on the 1st of each month;
  drafts or approved, as chosen. Customers can be left out.
- **Repeating invoices** (Sales; RI1-RI10, not yet approved): a template
  with invoice lines, every N weeks or months from a start date to an
  optional end date, due by payment terms or N days, and each invoice saved
  as a draft or approved. A background job (hourly, and "Run now") makes each
  date's invoice once, catching up missed dates in order; the database key
  on (template, date) means two runs never make two. A refused approval
  (locked period, credit limit, required field) leaves the draft with the
  reason in the template's history. Pause, resume (paused dates are
  skipped) and end.
- **Price changes on repeating invoices** (Sales; RP1-RP8, not yet approved): a percentage up or down, or a fixed price for
  one item, across chosen templates, with a minimum increase and rounding
  to 50c, $1, $5 or $10, from a date. A preview shows every line and
  invoice total first. Templates whose next invoice is on or after the date
  change straight away; others change just before their first invoice on
  or after it. Lines edited since are left alone, and undo puts back old
  prices on lines still at the new ones. Nothing posts.
- **Repeating bills** (Purchases; RB1-RB12, not yet approved by the owner), like
  other accounting software's repeating bills and made by the same scheduler as repeating
  invoices: a template with a supplier and bill lines (items fill the
  supplier's price; stock items need a Location once locations are in use),
  a supplier invoice number pattern with {date}, {month} or {n} so each
  bill's number is its own, or no pattern, so each bill is a draft without
  a number to complete from the real invoice (RB11), a due date rule (the
  supplier's payment terms, N days after the bill date, N days after the
  end of its month, or day N of the following month), every N weeks or
  months, and each bill saved as a draft or approved. The hourly job and "Run now" make each
  date's bill once, catching up missed dates; a number the supplier already
  has stops the template at that date with the reason. Pause, resume and
  end; a history of the bills made, linked both ways. Nothing is paid
  automatically.
- **Printed invoices, credit notes and quotes** (PD1-PD8, not yet
  approved): "Print or save as PDF" with the browser's print, showing the
  organisation's name, address and GST number (set in Settings), the
  customer and billing address, the lines with GST, the totals, and on
  approved invoices what's paid, what's due and how to pay. Approved invoices
  from a GST-registered organisation print as **Tax invoice**; drafts, voided
  invoices and quotes say so. The screen warns when a tax invoice over $1,000
  has no customer address, or GST is charged with no GST number in Settings.
  Emailed as a PDF (below).
- **Purchase orders** (Purchases; PO1-PO10, not yet approved by the owner; "Close the rest" of a part-billed one): drafts
  to a supplier with the same lines as a bill (items fill the supplier's
  price), a delivery date, address and instructions; approving numbers them
  (`PO-0001`, no gaps) and locks them (the database refuses changes). They
  post nothing. **Copy to bill** makes a draft bill with what's still to
  bill on each line, linked back line by line; a purchase order can be
  billed in parts, shows what's billed and on draft bills per line, and is
  **billed** once approved bills cover it, worked out from the bills
  (voiding or deleting a bill puts its quantities back). Linked bill lines
  keep their item, the bill keeps its supplier, and bills can't add up to
  more than was ordered (the database refuses too). An approved purchase
  order with no bills can be cancelled. Stock comes in on the bill (ST1).
  "Print or save as PDF" like quotes, or emailed as a PDF (below).
- **Expense claims** (Purchases; EC1-EC12), like
  other accounting software's older expense claims: a member enters the receipts they paid for
  themselves (date, supplier, description, account, tax code, amount
  including GST, optional tracking) and attaches the receipts as files;
  submits the claim; a bookkeeper or admin approves it (not their own,
  unless they're an admin or owner), which posts Dr each expense account
  and GST / Cr **Expense claims payable** (2010, a new system account) on
  the claim date, or declines it back with a reason. Paying it (in full or
  in parts, from a bank account) clears the liability and matches in bank
  reconciliation; payments and unpaid approved claims can be voided (exact
  reversals). Locked periods apply. The GST return counts claims like
  bills (receipts with no tax code are left out). **Mileage** (MI1-MI7): a claim can have mileage lines (date, from, to,
  purpose, kilometres, vehicle type, account, 6120 by default) paid at IRD's
  kilometre rates with no GST: tier 1 for the first 14,000 km of the
  person's mileage per vehicle type in the income year, tier 2 after that,
  with the working shown on the line. **Kilometre rates** (Settings) are per
  income year and vehicle type; Tohyee starts with IRD's 2025-26 rates,
  admins enter later years, and a year an approved claim used can't change.
  Without the line's year's rates, the latest are used and the line says so.
  An admin can choose a draft line's tier. Batch payments and a submit-only
  role aren't built.
- **Fixed assets** (Accounting; FA1-FA14, not yet approved by the owner), like
  other accounting software's fixed asset register: **asset types** (admins) with their asset,
  accumulated depreciation and depreciation expense accounts and a default
  method and rate that the organisation types in (no built-in IRD rates);
  **assets** numbered `FA-0001`, registered from an approved bill line
  (the cost excluding GST, never more than the line; the bill can't then be
  voided) or typed in, optionally with opening accumulated depreciation at
  a month end for bringing in an existing register; registering posts
  nothing. **Diminishing value**, **straight line** or **no depreciation**,
  in whole months, never below a residual value, with settings for whether
  the months of purchase and disposal count. **Depreciation runs** to a
  month end post one journal (Dr depreciation / Cr accumulated depreciation
  per asset type and tracking), go forward only, catch up assets registered
  late, and the latest can be rolled back. **Disposals** (sale or write-off)
  charge depreciation to the disposal, take off cost and accumulated
  depreciation, clear the proceeds from the account the sale was coded to
  and post the loss, depreciation recovered or capital gain (7030, 7040 by
  default); they can be undone. The **fixed asset register** (Reporting)
  shows each asset's cost, accumulated depreciation, book value and this
  year's depreciation by type, disposals this year, and ties to the ledger
  account by account. Tax depreciation beside book, pooling and low-value
  write-offs aren't built.
- **Spreading** (Accounting, Month end; SW1-SW25 accepted by the owner
  24 Nov 2026, SW26-SW30 not yet reviewed): one worksheet in place of the spreadsheet
  for costs **paid in advance**, **income in advance**, costs **not billed
  yet** and income **not invoiced yet**. Each kind has one balance sheet
  account, set when an admin turns it on (1200 Prepayments, and Accrued
  income, Income in advance and Accrued expenses, added if missing). A
  bookkeeper adds an item (what, the amount without GST, the income or
  expense account) and how to spread it: evenly by month, by days, all in
  one month, their own amounts, or when it's done. A grid shows a row an
  item and a column a month. **Month end** previews a kind's month and posts
  it as one journal on the month's last day; months go in order, a locked
  month is refused and never moved, and the latest month can be undone with
  the exact reversal. An accrual is marked when its bill or invoice arrives,
  and what it came to over or under goes in that month. Ending early moves
  what's left into one month. Each tab says whether the worksheet matches
  its account in the ledger. **Spread this** (SW15-SW17) on an approved bill
  or invoice puts a line on the worksheet without recoding it: one journal
  on the bill's or invoice's date moves the line's amount without GST to
  Prepayments or Income in advance, the line's tracking goes on each month's
  journal, removing the item before a month has posted reverses the move,
  and the bill or invoice can't be voided while its line is there. The
  same button is on a spend or receive money transaction (**Spread**,
  SW19). A bill, invoice or bank line can instead be marked as the one an
  accrual was waiting for (SW20), which can be undone until its difference
  has posted (SW21). An item added after some of its months have posted has
  those months caught up in the next month to post (SW18). With Sales when
  sent holding in the same Income in advance account, the orders paid and
  not sent yet show as one line and are counted in the check (SW22). **Books
  kept in other software** (SW23, an admin's tick box): the worksheet runs on
  its own, shows what it holds instead of checking this ledger, and each
  month's journal downloads as a CSV file; in either mode the worksheet
  downloads as a file and items can be brought in from one, all or none.
  A tab that's out has **See what's behind it** (SW24): the entries coded
  to its account from outside the worksheet beside what the worksheet
  expects there. An AI key can read the worksheet, preview a month and
  list a bill's lines, and at Make and post add an item, post a month, end
  an item early and mark one done or arrived; undoing a month or an
  arrival and removing an item need Full access and confirm first.
  An item can carry **tracking and custom fields** (SW25): chosen when
  it's added or with Spread this (which starts from the line's own
  tracking), changed later with Tracking on its row for the months not yet
  posted, and put on the income or expense line of each month's journal.
  The journal's own custom fields are filled in on Month end. A required
  tracking category stops a month until the item has one, and the preview
  names the item. A **Suggested** card (SW26-SW28, tenant migration 0309)
  lists what Tohyee noticed: bill, invoice and bank lines whose words say
  they cover more than a month ("1 Dec 2026 to 30 Nov 2027", "annual",
  "12 months"), with the dates it read, and suppliers who billed an
  expense account in each of the last three months and haven't this
  month, with the average. Nothing is added until someone presses Add;
  "Not this one" keeps a suggestion away. AI keys read and dismiss them.
  **Change** on a row (SW29, SW30) moves an item's last day, and on an
  accrual changes the amount still to come; posted months stay as they
  are and what's left is spread again over the months still to come.
- **Projects and time tracking** (Sales; PJ1-PJ13, not yet approved by the owner), like project tracking in other accounting software: a **project** for a customer with an optional
  estimate and deadline, **In progress** or **Closed** (only by closing and
  reopening). **Tasks** are hourly (a rate), fixed price or non-chargeable,
  with an optional estimate in hours, archived never deleted. **Time** is
  entered in hours and minutes and kept as whole minutes, by each member
  for themselves (admins can enter it for another member); admins set each
  member's **staff cost rate**, copied onto their time as its cost.
  **Expenses** are linked from approved bill lines, expense claim receipts
  and spend money lines coded to expense or direct cost accounts (PJ13) at
  cost excluding GST (never re-posted), chargeable
  or not, with an optional markup; while linked, their document can't be
  voided. **Invoice** makes a draft sales invoice from the ticked unbilled
  items (time grouped per task at its rate, fixed prices, expenses with
  markup) to one income account and tax code, and links each item so it
  can't be invoiced twice; voiding the invoice or deleting the draft makes
  them unbilled again. **Closing** is refused while anything is unbilled or
  on a draft invoice, unless the unbilled items are written off; a closed
  project takes nothing new and its invoices can't be voided until it's
  reopened. **Project profitability** (invoiced less expenses at cost and
  time at cost, draft invoices, unbilled, written off, estimate left) and
  the **time report** (by person, project and task for a date range) are
  under Reporting. Projects post nothing; only their invoices do. A timer,
  deposits and progress billing aren't built. A project is in its
  **customer's currency** (built overnight 1 Oct 2026 following common practice, MC61-MC70 not yet approved by the owner): for a USD customer its rates, prices,
  estimate and invoices are in USD (at a rate for the invoice's date), while
  staff and expense costs and profit stay NZD; its expenses are costs only.
- **Jobs and visits** (Sales, Jobs; JV1-JV9 approved by the owner, tenant migration 0129): a **job** is a project
  with a site address, a contact on site, a checklist and an optional
  service interval. **Visits** are booked for a member on a task and shown
  on the **job calendar** (by week, everyone or one person); overlaps are
  flagged. **My visits** on a phone: Start and Finish fill in the hours,
  which the person confirms into project time; checklist ticks record who
  and when, finishing with open items asks first; photos and the signature
  image are files on the visit, with who signed. **Materials** (items) go on
  the project invoice as item lines, so stock and cost of sales move when
  it's approved; unbilled materials stop a job
  closing unless written off. **Services due** show on the Jobs page. Visits
  download as an .ics calendar file (one way); the CRM's calendar connection
  is read-only, so they aren't pushed to it. Not built: adding visit photos
  to the invoice email straight from the visit.
- **Shared calendar** (Sales and Workshop menus; SC1-SC9, tenant migration
  0345, core migration 0037, not yet reviewed): one calendar everyone in the
  organisation sees, with a Family or business label, events of several days,
  repeats, and Workshop due days worked out from the jobs. **Screens** makes a
  key for a screen on a wall, which reads and changes this same calendar over
  `/api/screens/v1` and gets a few counts, never customers or money. Not yet:
  AI tools for it, and a link for phone calendar apps.
- **Customer payments** against one approved sales invoice at a time:
  recording a payment posts Dr the bank account / Cr accounts receivable on
  the payment date, and voiding it posts the exact reversal on the void date.
  An invoice's amount due and paid status (unpaid, part paid, paid) are worked
  out from its active payments, and the invoice list can show just the
  invoices awaiting payment. An invoice with active payments can't be voided.
  Period locks apply; recording and voiding are idempotent. See examples
  CP1-CP8.
- **Payments for several invoices** ("Receive a payment" under Sales): one
  payment from a customer, with the amount typed for each of their invoices,
  posts one journal with one bank line for the whole amount and one accounts
  receivable line per invoice, so it matches one bank statement line. Anything
  more than the amounts typed is kept as an overpayment, but only when every
  invoice is paid in full. It's voided only as a whole (one reversal), not one
  invoice at a time. See examples MP1-MP10.
- **Customer overpayments**: a payment of more than the amount due pays the
  invoice and keeps the rest as an overpayment, credit for the customer in
  accounts receivable (one journal for the whole payment, no GST on the
  overpayment). It's applied to the customer's other invoices in one
  all-or-nothing command (no journal) or refunded from a bank account, and
  applications can be removed and refunds voided. A payment whose overpayment
  is used can't be voided. A payment for an invoice that's already paid (the
  customer paid twice) is all credit, after a confirmation on screen. Sales >
  Overpayments lists them all (or those with credit left, with the total
  left), each linking to its page. See examples OP1-OP11.
- **Bills** from suppliers in the base currency (or the supplier's currency, MC10): drafts that can be edited and
  deleted, with the supplier's invoice number (a supplier can't have two bills
  that aren't voided with the same number, ignoring case and spaces; a draft
  can wait for it, approving needs it, B9),
  tax-exclusive, tax-inclusive or no-tax amounts and GST worked out and
  rounded per line as on sales invoices. Approving posts Dr each line's
  account and GST / Cr accounts payable on the bill date, and voiding posts
  the exact reversal on the void date. Period locks apply; approving and
  voiding are idempotent. See examples B1-B8. **Likely duplicates** are
  warned about on the bill (DU1-DU5): the same supplier
  and total within 7 days, or another supplier with the same invoice number
  and total. Approving one asks "Approve anyway?" and the history notes it;
  a connected AI can't approve past a warning.
- **Pay now with Stripe** (Settings, Online payments; PN1-PN12, tenant migration 0098), as is common's: approved invoices with
  something due get a Stripe payment link in their email and PDF (and Copy
  payment link on the invoice), for the amount due in the invoice's
  currency, through the organisation's own Stripe connection. Every 15
  minutes (and with Check now) Tohyee records paid links as customer
  payments into the Stripe bank account, where the Stripe feed's charge
  line matches them and fees arrive as their own lines. A link is replaced
  when the amount due changes; paying twice becomes an overpayment; a
  payment Tohyee can't record (a voided invoice, no linked balance) waits as
  a notice. An invoice can leave Pay now off. No surcharges, saved cards,
  webhooks or refunds from Tohyee. **Pay with PayPal** (PPN1-PPN10, tenant migration 0099) works the same way through the
  organisation's PayPal connection: Tohyee makes a copy of the invoice in
  its PayPal account (one line for the amount due; PayPal doesn't email the
  customer), links to PayPal's page, and records PayPal payments into the
  PayPal bank account for the invoice's currency. Only invoices in a
  currency whose PayPal balance is linked offer it.
- **Direct debit with GoCardless** (Settings, Online payments; GC1-GC13, tenant migrations 0113 and 0351): an admin connects the
  organisation's own GoCardless account with an access token and chooses
  a clearing bank account, the payout bank account and a fees account. A
  contact gets a link to GoCardless's page to sign a BECS NZ authority.
  Then every approved NZD invoice for that customer is collected on its due
  date unless ticked "don't collect this one"; confirmed collections are
  recorded as payments into the clearing account, failures are voided and
  shown on the invoice and in the top bar with "Try again" (no automatic
  retry), and payouts are posted with their fees (without GST). One
  cancelled in GoCardless isn't asked for again until "Try again" (GC11),
  and a revoked token can be replaced without disconnecting (GC12). Tested
  against a pretend GoCardless only.
- **Farm calendar from email** (Farm › Farm calendar, FC1-FC16, tenant migration 0162, not yet reviewed): each member
  connects their own Gmail or Microsoft mailbox, read-only, and Tohyee reads
  vet visits, deliveries, stock trucks, contractor work, deadlines and
  meetings out of the emails with fixed rules (no AI): Today, Week, Month
  and Needs checking, filtered by farm and sender, with tentative wording
  marked, moved and cancelled bookings followed, a link to each email, and
  corrections. Private to the member who connects it. Since FC17-FC23
  (tenant migration 0163): items you add yourself, with
  private notes; repeats every 1, 2 or 4 weeks or monthly, with a date
  skipped; sharing chosen items with the whole organisation after a preview
  of exactly what they'll see (never the email or notes); and a private
  calendar link (.ics) for Google, Apple or Outlook to subscribe to, shown
  once. Since FC25-FC31 (tenant migration 0164):
  only the Outlook folders or Gmail labels the member ticks are read, with
  their subfolders if asked, and nothing until one is ticked (mailboxes
  connected earlier stopped until their member chooses); the chosen folders
  show on the mailbox with Change folders; taking a folder off deletes what
  was taken from it, and emails moved out of the chosen folders drop at the
  next check (moved in, they're read). Since FC32: with
  two or more farms, an item placed only by the mailbox's usual farm waits
  in Needs checking with the reason; No farm stays No farm. Not yet: attachments, changing one
  date of a repeat, and repeats read from email wording. The private copy
  (My mail) uses the same connection and folder choice. Since 
  the calendar comes first: mailbox setup opens from Manage
  mailboxes, someone with no mailbox gets a one-line Connect a mailbox
  prompt, an empty week offers Add an item, and the redirect addresses an
  administrator needs are under Settings › Email.
- **Farm safety records** (Farm › Safety, FS1-FS12 in `docs/FARM-SAFETY.md`, tenant migration 0189, not yet reviewed by the owner): each farm's emergency details first (111, WorkSafe,
  address, entrance, assembly point, tap-to-call contacts, first aiders,
  equipment, a no-coverage plan; Print; a copy kept on the phone and shown
  with its age when Tohyee can't be reached), and hazards and no-go zones on
  the farm map (a point or a drawn zone, paddocks, how serious, what's done
  about it, review dates, reviewed and removed). Every record is kept as
  versions dated by the database, nothing can be changed or deleted, a
  mistake is corrected or withdrawn with why, and a hash chain shows changes
  made behind Tohyee's back (**Check the history**, **Compare with a copy**).
  The **WorkSafe pack** is a zip of everything in a date range with its full
  history and a checker that runs anywhere. Restricted incident and medical
  details are for owners, members an owner names, and their author. A
  record-keeping tool, not a compliance claim. Since FS13-FS20: **Report something** (hazard spotted, near miss, incident) on a
  phone, saved on the phone first and sent once; injury details kept apart
  and restricted; WorkSafe's notifiable-event questions prompting a person
  to tell WorkSafe (Tohyee never does) and recording when they did; photos
  with the camera's date and their hash; corrective actions through done
  and checked to a closed report, never closed by an AI or app. Since
  FS21-FS27 (tenant migration 0190): inductions (shared
  or per farm) read with the farm's hazards and emergency details, signed on
  your own login or recorded for someone, kept with the version and hazards
  shown, and "sign again" after a marked change or a new high or no-go
  hazard; On site now (sign in and out, missed sign-outs corrected); and a
  farm sign-in link with a QR code for visitors and contractors without a
  login. Since FS28-FS34: equipment (ours, hired or a
  contractor's, a fixed asset optional) with QR codes and versioned
  checklists; pre-start checks that keep the questions as asked; a failed
  critical check puts a machine out of use with an action until someone
  allowed releases it (only an owner or admin, in person, chooses who besides them may); a training register with expiry and the person
  confirming their own; and each farm's chemicals inventory with safety data
  sheets (a missing one needed; over five years old a prompt to get the
  current one when next supplied). Since FS35-FS38 (tenant migration 0191): a weekly PDF emailed off the farm through the
  organisation's own email, with the latest entry's number and hash, never
  injury details, recorded only when the mail server accepted it; each copy
  picks up after the last entry number a sent copy included, so nothing
  entered between copies is missed; its settings list each
  address, what's in it and left out, and that each address keeps its own
  copy. Since : a report or
  pre-start check saved offline shows the phone's time and when it reached
  Tohyee; screens say Tohyee sends no message and can't tell who has read a
  record; an open report reads "Reported, nothing done yet" or "Actions
  checked, to close"; and the history check, pack and copy say a matching
  hash isn't proof a record is true and doesn't make it privileged. Since
  FS39-FS44: in the farmer's workspace the
  Safety tab, hazards on the map and paddock card, Report a hazard / Near
  miss / Incident in Log, a Safety card on Today and Safety due on the farm
  calendar; farm staff report, check and sign on their assigned farms and
  never see injury or medical details. Since FS45-FS48 (the answers to the open questions; Claude): the five-year keeping period for notifiable-event records (s 57)
  on the report and in the pack, a link to WorkSafe's current guide and
  its site exceptions in the prompt, gate-link sign-offs labelled
  "self-declared, no login" (with the suggestion to invite regular
  contractors as Farm staff), and a short privacy notice on the gate page.
  Since FS49-FS51 (not yet reviewed by the owner): Safety is a small overview (emergency strip with Call
  111 and the address, **Report something**, **Check equipment**, **Sign in
  / induction**, **Needs doing** with links to each record, and **Browse
  safety** with counts) and focused screens with their own addresses and
  Back to Safety; a machine's QR code opens its check directly; reports in
  two short steps, kept in the tab while moving around; WorkSafe's
  questions as Yes / No with unanswered never taken as No; large check
  choices; and actions not on a report listed under Other actions.
- **My mail: a private copy of an Owner's own mail** (user menu › My mail; 250, PM1-PM31, tenant migrations 0168, 0169, 0180 and 0352, not yet reviewed; not tried with a real mailbox): an Owner of any
  organisation keeps a copy of their own Gmail or Microsoft mail, from the
  folders or labels they tick on the farm calendar's one connection and
  folder choice (nothing until they tick one; drafts, spam and trash only
  if ticked, and never for the farm calendar), read-only,
  back to the read-back date. A first copy that resumes, with progress,
  dates covered, last sync and errors; then a sync every 15 minutes, with
  emails moved out of the ticked folders dropped and moved in copied;
  emails deleted in the mailbox are kept, marked (an archive).
  Search (whole words, from: and to), conversations, and attachments to
  download (files over 20 MB keep their name only). Only that Owner can
  read it, through one access layer: everyone else, admins, other Owners,
  accountants, server admins and app keys included, gets "not found", and
  ownership never moves. Encrypted in the database with a key of its own,
  wrapped with the server's key; docs/PRIVATE-MAIL.md says what that does
  and doesn't protect against. Off, Disconnect (keeps the history) and
  Delete imported history are separate. Since PM15-PM19 (tenant migration 0169): the Owner can let their own Look only AI
  keys search and read it over MCP (search_my_mail, read_my_mail), citing
  each email; no other key is offered the tools. Since PM20-PM29
  (tenant migration 0180): **File…** on an attachment
  files a copy into the bills inbox, a soil test, pasture reading or
  fertiliser application import, or an existing record's files, after a
  preview of exactly what others will see and what stays private (each
  feature's own import preview and checks; refused if anything changed
  since). Filed copies say "filed from a private email" and carry nothing of
  the email. Rules (sender or @domain and/or a file name pattern) put
  matches in **To file** for the Owner to confirm one by one. Not yet:
  making the bill while filing, choosing import columns from My mail, rules
  that file without asking.
- **Consolidation** (Reports, Consolidation; CO1-CO12, core migration 0007, tenant migration 0102), like multi-company ERP software:
  groups of organisations on this server in different currencies and with
  different year ends, reported in the parent's currency (profit and loss
  at monthly average rates, the balance sheet at the current rate, equity at
  historical rates, with a translation reserve), with intercompany accounts
  and what's owed between members eliminated and any differences shown.
  Elimination adjustments (including unrealised profit in stock, typed by
  the accountant), changed rates, budget exchange rates and a
  consolidated budget vs actual ending in net profit. Accounts add up by
  code: a code that's a different kind of account in another member gets
  its own line, and codes with different names are named in a notice
  (CO15). **Chart mapping** (CO16, core migration 0030): a tab in the group
  where each account of a member is sent to one of the parent's accounts
  of the same class, so organisations with different charts add up on the
  parent's lines. It opens on the accounts with nowhere to go and can
  match them by name. AI keys read it, and a Full access key sets it. Seen only by people in every member.
- **Group workspace** (CO13-CO14, core migration 0015, tenant migration 0173), the first tab of a consolidation
  group: the members on a date, the consolidated revenue and net profit for
  the year to date (from the existing consolidated profit and loss), each
  member's share and what its customers owe, the CRM pipeline per currency
  (translated into the group's currency only when asked, with the rate
  shown) and by stage, and linked customers. Members have first and last
  days, and reports include the members in the group on their date
  (refusing dates that cross a join or leave). Customers are linked across
  organisations by a person, never merged; stages that differ need a
  person's mapping. Save a copy keeps a consolidated report with the
  members it used. A steward member keeps these records in its own
  database. Missing modules or unreadable members are named, so a partial
  result never passes for the whole group. Says that a group isn't a tax
  group. Not yet: a group selector that stays across modules, group
  analytics datasets and dashboards, group CRM lists and search, exports of
  the workspace, account mappings between different charts, nested groups,
  ownership and minority interest, acquisitions and disposals, moving the
  existing core records to the steward (planned and dry-run tested only), and Projects, Inventory, Payroll and Tax summaries.
- **Exchange rates from the European Central Bank** (FX1):
  turned on per organisation, each working day's ECB rates are added to the
  exchange rates list for the currencies in use; typed rates stay.
- **Several logins per bank feed** (BK30-BK37 approved by the owner 8 Oct 2026, tenant migration 0112): Akahu, SimpleFIN, Stripe,
  PayPal and Wise each take any number of named logins (say the owner's ANZ login and Wilfred's BNZ login). Linking lists every login's accounts as
  "login · account", each account syncs with its own login's tokens, a
  login whose tokens are refused says so without affecting the others, new
  tokens carry its accounts on, and removing a login stops only its feeds.
  Stripe, PayPal and Wise allow one link per currency per login.
- **Feed health**:
  - A feed that hasn't tried to sync for 2 days shows "not syncing" on its
    account, and the top bar says how many have stopped. That usually
    means the server was off or its sync job isn't running.
  - "Needs reconnecting" now counts failed SimpleFIN, Stripe, PayPal and
    Wise feeds as well as Akahu's.
  - Other stopped connections (shops, payment checks, statement file and
    bills mailboxes, a member's own mailboxes) each have a line in the top
    bar too, for the people who can put them right (CON1).
  - There's no re-authorisation link: Akahu feeds use tokens an admin
    pastes in.
- **Accounting as a module** (MOD2-MOD7 approved by the owner 8 Oct 2026, tenant migration 0111): a server admin chooses an
  organisation's modules when creating it (Accounting, Tax = registered for
  GST, CRM, Analytics), and admins change them under Modules (account menu,
  every app). With Accounting off the organisation is CRM or Analytics
  only: no Accounting menus, its pages say it's off, an opportunity can't
  make an invoice, the books copy has only CRM tables, and bank feeds,
  sales platform syncs, repeating documents and the other Accounting jobs
  pause until it's back on. At least one of Accounting, CRM or Analytics
  stays on; Advanced reporting and Not-for-profit need Accounting.
- **Rate source and uploaded rate sets** (FX2-FX9 approved by the owner 8 Oct 2026, tenant migration 0110): Accounting › Exchange
  rates chooses where rates come from: ECB (daily), uploaded rate sets, or
  typed only. A set is a CSV or Excel file of currency and rate for a
  period, named for its source (IRD's monthly averages, the Reserve Bank,
  a bank), quoted either way round and previewed before it's saved. While
  sets are the source, a document dated in a set's period takes its rate
  and a date outside every set asks for one. A set overlapping another
  replaces it with a reason. Changing the source while ECB or sets are in
  use asks for the reason Inland Revenue asks you to keep. Every rate in
  the list shows its source, and invoices, bills and credit notes record
  where their rate came from.
- **Cash flow forecast** (Reports, Cash flow forecast; CF1-CF9, tenant migration 0101), like the usual Cash 360: today's bank
  balance, then money in and out by day, week or month (about 3 months by
  default) from open invoices and bills on their due dates, repeating
  invoices and bills, unpaid expense claims, forecast items (once or every
  week or month) and account averages (e.g. wages from the last 3 or 6
  months), optionally drafts and sales and purchase orders. Shows the lowest
  balance and the first period below zero, each period's documents, and
  exports to CSV, Excel and PDF. The connected AI can read it.
- **Report commentary** (AC1-AC2, core migration 0008, tenant migration 0103): a commentary card on the cash flow forecast and on a
  group's consolidated profit and loss and balance sheet. The connected AI
  can suggest one ("Suggested by the owner's AI key Claude, not checked") that a
  bookkeeper accepts, edits or removes; people can write their own.
- **Approval workflows** (Settings, Approval rules, and Purchases, Approvals; AW1-AW17, tenant migration 0100), like
  ApprovalMax and ERP software's approval routing: rules for bills, purchase
  orders and expense claims (a total at least an amount in the base
  currency, a supplier or claimant, an account or tracking value on any
  line) send a document through approval steps, each needing any one or all
  of its approvers. A matching draft is submitted rather than approved, and
  can't be edited until it's approved, declined (with a reason) or
  withdrawn. Each approver is asked on the Approvals page and by email (a
  link that needs signing in). The approval page shows the steps, who has
  approved, and the month's budget for each account ("Over budget by
  900.00"), never blocking. The last approval approves the document as
  usual; a locked period leaves it waiting with the reason. Nobody approves
  their own document. The connected AI can submit and list, never approve.
  Repeating bills under a rule are submitted instead.
- **Bills inbox** (Purchases, `/operations/bills/inbox`; BI1-BI8, tenant migration 0097): supplier
  bills and receipts (PDF, JPG, PNG, HEIC) waiting to be entered, uploaded
  several at a time or read from a **mailbox folder or Gmail label** (an
  admin's own CRM mailbox or IMAP, every hour or with Check now, each email
  once, with its sender and subject). **Make bill** opens a new draft with
  the file beside it and attaches it when saved; files that aren't bills are
  removed with a reason. The same file arriving twice says where it went
  before. **The organisation's connected AI** (with a "Make drafts" key) can
  list the inbox, read each file and make the draft bill from it, which a
  person then checks and approves; Tohyee itself reads no documents (no OCR).
- **Supplier payments** against one approved bill at a time: recording a
  payment posts Dr accounts payable / Cr the bank account on the payment date,
  and voiding it posts the exact reversal on the void date. A bill's amount
  due and paid status (unpaid, part paid, paid) are worked out from its active
  payments, and the bill list can show just the bills awaiting payment.
  Overpayments are refused, and a bill with active payments can't be voided.
  Period locks apply; recording and voiding are idempotent. See examples
  SP1-SP8.
- **Payments for several bills** ("Pay bills" under Purchases): the same for
  one payment to a supplier (Dr accounts payable per bill / Cr bank once). The
  amounts must add up to the payment exactly, since supplier overpayments
  aren't built. See examples SMP1-SMP6.
- **Sales credit notes** in the base currency (or the customer's currency, MC7): drafts with the same lines,
  amounts modes and per-line GST as invoices (a new draft can start from an
  approved invoice's lines), approval that numbers the credit note
  (`CN-0001`, from its own counter, with no gaps) and posts Dr revenue and GST
  / Cr accounts receivable on its date, and voiding that posts the exact
  reversal. Approved credit is applied to one or more of the same customer's
  approved invoices in one all-or-nothing command (no journal; it lowers their
  amount due), an application can be removed once, and unused credit stays on
  the credit note or is refunded from a bank account (Dr accounts receivable /
  Cr bank; a refund can be voided). Remaining credit, credit status (open,
  part used, used) and an invoice's credit applied are worked out, never
  stored. A credit note with active applications or refunds, or an invoice
  with credit applied, can't be voided. Period locks apply to every step;
  every command is idempotent. See examples CN1-CN12.
- **Supplier credit notes** in the base currency (or the supplier's currency, MC10): drafts with the same lines,
  amounts modes and line account rules as bills (a new draft can start from a
  bill's supplier and lines), carrying the supplier's credit note number
  (required, and unique per supplier among credit notes that aren't voided,
  ignoring case and spaces). Approval posts Dr accounts payable / Cr the line
  accounts and GST on its date, and voiding posts the exact reversal.
  Approved credit is applied to one or more of the same supplier's approved
  bills in one all-or-nothing command (no journal; it lowers their amount
  due), an application can be removed once, and unused credit stays on the
  supplier credit note or is refunded by the supplier into a bank account
  (Dr bank / Cr accounts payable; a refund can be voided). A bill's amount due
  is its total less its active payments and credit applied. A supplier credit
  note with active applications or refunds, or a bill with credit applied,
  can't be voided. Period locks apply to every step; every command is
  idempotent. See examples SCN1-SCN12.
- **Notes, files and history** on journals, sales invoices, bills, sales
  credit notes, supplier credit notes and contacts: notes that their author
  or an admin can edit or delete (the history keeps the old text), files
  (PDF, JPG, PNG, HEIC, Word, Excel, CSV, up to 10 MB each) stored in the
  organisation's own database, and a history of who did what and when,
  including payments, credit and refunds. See examples NF1-NF14.
- **GST basis** setting (invoice, payments or hybrid), used by the GST
  return.
- **GST filing frequency** setting (monthly, two-monthly ending in odd or
  even months, or six-monthly ending in a chosen pair of months), like
  ERP software's tax periods: the GST return opens on the next period, and Home
  and the period close use it (GP1-GP6, not yet approved by the owner).
- **GST return** (NZ GST101A, boxes 5-15) on the invoice, payments or hybrid
  basis, for 1, 2 or 6 whole calendar months, under Reports. For a period
  with no GST registration it says so instead of showing boxes of zeros
  (it isn't a nil return, and it can't be marked as filed); a period the
  registration starts or ends in, or one whose registration isn't
  confirmed, shows a warning. The AI's gst_return says the same
  (`registration`, `notRegistered`, GSR11-GSR14). Worked out from
  sales invoices, sales credit notes, bills, supplier credit notes and spend
  or receive money. On the invoice basis each document counts on its own
  date when approved and the other way on its void date; on the payments
  basis it counts when paid, credited or refunded, each line in proportion;
  the hybrid basis counts sales the invoice way and purchases the payments
  way; spend and receive money count on their date on every basis (examples
  G1-G22). Drafts, manual journals, stock movements and FX revaluations
  never count. After a change of basis the next return suggests IRD's IR546
  adjustment for debtors and creditors, added with one click. Changing to the
  payments basis is refused while foreign-currency sales are open (MC84). Lines go into boxes by their tax code's category
  (standard, zero rated, exempt, out of scope), and every box can be opened
  to see its lines. GST on transactions is shown next to Box 8 and Box 12 for
  information (the difference is rounding). Box 9 and Box 13 adjustments are
  entered with a description. "Mark as filed" (admins) stores the period,
  basis, adjustments, every box and the counted lines, and is idempotent;
  filed returns can't be changed or deleted and can't overlap (the database
  refuses). A period that hasn't ended can't be marked as filed (G8a), and
  one that isn't the filing setting's own period is asked about first
  (G8b). A filed return shows its stored figures and "Changed since
  filed", box by box, if documents in its period were approved or voided
  afterwards. Standard-rated lines at a rate other than 15% are refused. See
  examples G1-G9.
- **Exports and the tax code for overseas customers** (built overnight 1 Oct 2026 following common practice, examples EX1-EX15 not yet approved by the owner).
  Contacts have a **billing country** and an optional **delivery country**
  (ISO codes chosen by name; New Zealand unless set; in the contacts CSV
  import and export), and customers an optional **default sales tax code**.
  Settings › Exports (admins, audited): **Foreign trade** (off to start
  with) and the **Tax code for exports** (ZERO to start with; only an active
  zero-rated code, since exports are zero-rated, not exempt, and go in Box 5
  and Box 6). A new sales line (invoices, credit notes, quotes, repeating
  invoices, project and CRM invoices, item lines) starts with the
  customer's own code, else, with Foreign trade on and the customer outside
  New Zealand by delivery (else billing) country, the tax code for exports,
  else the usual default as before. It's only a starting value: lines can be
  changed and saved documents never change. The currency doesn't decide it.
  Sales documents for an overseas customer show **Export (country)**, and
  with Foreign trade on a standard-rated line shows a warning that never
  blocks, only where lines can still be changed (editors and drafts; not on
  approved documents, decided 1 Oct 2026, EX25).
- **A supplier's default purchase tax code** (built overnight 1 Oct 2026 following the usual contact "Purchase defaults", examples EX16-EX25 not yet approved by the owner). Contacts have an optional **default purchase tax code**
  (any active code available on purchases; inactive ones refused; audited), separate from the
  default sales tax code. A new line on a bill, supplier credit note,
  purchase order, repeating bill or spend money starts with it, beating the
  item's and the account's usual code; without one, the usual default as
  before. Only a starting value: lines can be changed and saved documents
  never change. No import or reverse-charge tax code (refused rather than
  guessed).
- **A contact's default account and tracking** (other accounting software's contact "Purchase defaults" and "Sales defaults", examples SD1-SD3). Contacts
  have an optional default purchase account and tracking (bills, supplier
  credit notes, spend money) and default sales account and tracking
  (invoices, sales credit notes, receive money). Choosing the contact fills
  them into lines nobody has filled in yet, and lines added afterwards start
  with them; bulk coding uses them for a line with no account. Archived
  defaults are kept but not used.
- **Bank accounts and reconciliation**. Bank and credit card accounts (any
  number, any bank) with a statement balance, the balance in Tohyee and a
  count of lines to reconcile. Statements come in as files (CSV and Excel
  with column mapping that's remembered per account, OFX/QFX/QBO, QIF,
  CAMT.053 and MT940; up to 10 MB) or through an **Akahu bank feed** (NZ),
  which can bring in history from a chosen start date (as far back as Akahu
  and the bank allow) and then syncs in the background, re-reading the last
  30 days so late-settling transactions arrive; lines deleted from any API
  feed stay deleted (BK29); an account Akahu has lost its bank connection to
  shows as failed (BK47). **Automatic
  statement files**: for banks without a feed, each account can read new
  statement files by itself from a folder inside the organisation's bank
  files folder (chosen by a server admin) or from a mailbox folder or Gmail
  label (the admin's own CRM mailbox, or IMAP with an app password), every
  6 hours by default (1-24) or with Check now. Each file is imported as if
  by hand, read again only when it changes; CSV and Excel files must match
  the columns of the last file imported by hand, or they wait (examples BF1-BF13); a check says when files are left for the next one, and which rows it left out for having no date. **SimpleFIN bank feeds** for overseas
  accounts (mostly US banks): the organisation connects its own SimpleFIN
  Bridge account with a setup token, links each account (its currency must
  match, so USD accounts work), chooses the bank's time zone, and transactions
  come in every 6 hours or with Sync now, within the Bridge's 24 requests a
  day (examples SF1-SF10). **Stripe as a bank feed**:
  the organisation's Stripe balance becomes a bank account (e.g. 1050
  Stripe), connected with a read-only restricted key; each charge comes in at
  its full amount, with Stripe's fees and any tax on them as separate lines,
  and refunds, disputes and payouts as Stripe reports them, so charges match
  invoices and payouts reconcile as transfers (examples ST1-ST10). **PayPal as a bank feed**, the same way: the live REST app's client
  ID and secret (stored encrypted; PayPal has no read-only credentials, which
  the screen says), each completed payment with its fee as a separate line,
  refunds, chargebacks, holds, currency conversions and withdrawals as PayPal
  reports them, reading back 30 days and to any payment still pending (examples PP1-PP11). **Wise as a bank
  feed**: each currency balance of the organisation's Wise business account
  (based in NZ, Australia, the US, Canada, Singapore or Malaysia), connected
  with a personal API token stored encrypted, with Wise's fees split onto
  their own lines when Wise's running balance confirms them (examples WI1-WI10). Duplicates are
  skipped; lines that look like a file-and-feed duplicate are flagged. Each
  line is reconciled by matching what's already posted (within 60 days),
  paying invoices or bills, creating spend or receive money (with GST), or a
  transfer between accounts; lines can be excluded, unreconciled and imports
  deleted. A **transfer is suggested** when another of your accounts has an
  unreconciled line for the opposite amount within 2 days, in the same
  currency. Choosing it saves the transfer and reconciles both lines at once
 . **Bank rules** fill in spend or receive money for lines that
  meet their conditions (all or any of: payee, description, reference and
  other text *contains*, *equals* or *starts with*; amount *equals*, *at
  least*, *at most* or *between*), with a chosen contact or the contact named
  like the payee, and one or more lines: fixed amounts first, then the rest
  split by percentages, each with its own account, GST code and tracking
  (examples BR1-BR10). Rules only suggest; nothing posts
  until OK. Each organisation sets up its own Akahu personal app (with its own
  bank logins) and an organisation admin enters its tokens, which are checked
  with Akahu and stored encrypted. See examples BK1-BK16. **Guided Akahu
  setup** (BK38-BK42, tenant migration 0217): from
  the Akahu bank feeds card, one step at a time: connect (tokens checked and
  the login saved), choose accounts (each Akahu account into an existing bank
  or credit card account, or one added on the spot), start date, check, then
  link and run the first sync, showing what each account brought in. Each
  login on the card shows its own status (Needs new tokens, Accounts need
  linking with a **Link bank accounts** button, Ready to sync, Last sync
  failed, Last sync succeeded), when Akahu last accepted its tokens, its
  schedule, its last successful sync, and each linked account's last result
  ("Nothing new" apart from "Not synced yet") and lines brought in.
  Existing links are never replaced. **Personal and mixed-use accounts**
  (MU1-MU14, tenant migration 0221): an admin
  marks a card or account as mixed use or personal in a guided setup. Its
  lines are reviewed (business, private, split, or a refund) instead of
  reconciled; a business part posts spend money and an owner journal, so the
  account's balance in the books stays 0.00 and the personal debt never
  becomes a business liability. GST is claimed only on the business part,
  with the receipt ticked (or, for an AI, evidence). Undo voids on the line's
  date. A personal account's lines come in private. Several lines can be
  marked private at once; an AI with Full access can review (one at a time or
  as a batch) and undo its own reviews. **One-click
  matching** (like the usual OK): a line whose only exact-amount candidate (a
  posted transaction on the account, or an invoice or bill due) isn't wanted
  by another line, or that only a bank rule fits, shows the suggestion
  highlighted with an **OK** button, and **OK all confident matches** does
  them all, each line on its own, reporting what failed and why (examples BK17-BK19, not yet approved by the owner). The **bank reconciliation report**
  (Reporting, and linked from each account) shows, as at a date, the
  statement balance (from the bank's running balances or the feed's
  balance), the balance in Tohyee, statement lines not yet in Tohyee and
  transactions in Tohyee not yet on the statement, with the arithmetic and a
  warning when they don't fully explain the difference; it prints or saves as
  PDF (examples BK20, BK21, not yet approved by the owner). **Bulk coding**
  ("cash coding"): tick several lines to reconcile and give them an account,
  GST code and optionally a contact, description and tracking, for all of
  them or line by line; each becomes its own spend or receive money
  reconciled to its line, exactly as if done one at a time, each in its own
  transaction, and the result says which lines were done and why any weren't
  (examples BK22, BK23, not yet approved by the owner). **Small differences**:
  when matching a line or paying invoices or bills from it and the amounts
  differ slightly (a merchant fee taken off a deposit), the difference can be
  recorded in the same step as an adjustment to a chosen account, with an
  optional GST code: spend or receive money for the difference, reconciled
  with the payment or match so the line ties exactly, while the invoice or
  bill is still paid in full (examples BK24, BK25, not yet approved by the owner).
  **One transaction on several lines**: when the bank shows one posted
  payment or deposit as two or more lines, the lines can be reconciled
  together against it ("Part of one transaction"), each to its part; they
  must add up to it exactly (no adjustment), nothing is posted, and
  unreconciling any of them unreconciles them all. One-click OK never
  suggests one, and the reconciliation report counts only the part on lines
  by its date (examples BK26-BK28, not yet approved by the owner).
  **Unreconcile selected and batches** (examples BB1-BB7): on the Statement lines tab, tick reconciled lines and choose
  "Unreconcile selected…"; a preview shows what will be unreconciled (a
  split's other lines with it; a transfer's other side stays reconciled and
  says so) and which lines are left alone and why (locked period, not
  reconciled). Nothing is posted or voided. The **Batches** tab lists every
  batch on the account (an AI's bulk_reconcile, Unreconcile selected, undos)
  with each line's outcome: done, refused (with why), not started, or
  outcome unknown (the server stopped while doing it). **Resume** carries on
  with the original keys, so nothing is done twice; **Undo batch…** (for an
  AI's batch of reconciliations, after a preview) unreconciles its lines,
  with the other side of a transfer, and voids the spend or receive money
  and transfers it posted on the line's date. Payments stay. Bookkeepers
  and above.
  **Bank coding proposals** (examples BCP1-BCP8): an AI with a "Make drafts" key or above proposes coding for
  unreconciled lines (propose_bank_coding); nothing posts. The **Proposals**
  tab shows each proposal with totals by account and GST, a filter
  (including "Needs a look") and CSV export. Bookkeepers edit, reject or
  approve rows or a selection; approving posts as cash coding does, as a
  batch that can be resumed. Rows whose line changed since are marked stale
  and left alone; lock dates and GST are checked again. An AI can't approve.
  **Foreign-currency bank and card accounts** (following common practice, as the owner decided): every posting keeps the foreign amount, the NZD amount and the
  rate; statement files are imported in the account's currency (a file in
  another currency is refused); each line shows its NZD value at the last
  rate used for that currency (filled in, changeable); spend and receive
  money (zero-rated, exempt or no GST), matching, one-click OK, bulk coding
  and the reconciliation report work in the account's currency with NZD
  beside it; transfers to and from NZD accounts take both amounts, money
  leaving at its carrying value with the difference a realised gain or loss
  (7020); an account with postings from before gets its foreign balance
  entered once as at a date; revaluation uses the stored foreign balance
  (examples FXB1-FXB11, not yet approved by the owner).
- **Modules**: Accounting and Tax are always on; the **CRM**, **Advanced
  reporting** and **Not-for-profit** modules are switched on per organisation
  in Settings. Their module-specific menus show only while on (MOD1, NFP1).
  Not-for-profit reuses tracking categories, budgets and custom reports for
  fund activity. Fund equity carryforward, conditional grant accounting and
  donation tax-credit receipts are not supported; see the NFP examples and
  questions in `docs/ACCOUNTING-EXAMPLES.md`.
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
- **CRM** (built in):
  its **own app** at `/crm`, with its own top bar (Home, Contacts, Sales, Tasks, Dashboard, More and Settings, the last ones opening to grouped menus; a ☰ menu on phones), the same
  sign-in, organisations and roles. An **app switcher** (Accounting / CRM)
  beside the Tohyee name in both apps replaces the old CRM menu; it shows
  only while the CRM is on for the organisation, so people without it never
  see it. Old `/operations/crm/...` links redirect to the same pages under
  `/crm`. The CRM's **Home** shows the signed-in person's open opportunities
  (with a total per currency), their tasks due today or overdue, and the
  team's ten most recent calls, meetings and notes (CRM10, not yet approved by the owner), with **Pipeline**, **Conversion** and **Next actions** cards in a
  dashboard frame each person can customise (SD1-SD6), and a card for Shopify: connected stores with their last sync
  and error, or "Connect Shopify" for an admin; CRM › Settings ›
  Integrations opens Settings › Sales platforms. Companies are the contacts, which can now also be **prospects**; **people**
  at each company; **opportunities** with the organisation's own stages
  (starting with New, Screening, Meeting, Proposal, Won and Lost) on a drag-and-drop pipeline board, where a won one makes its draft invoice in
  one click (and makes a prospect a customer); an opportunity for a company
  in another currency is in it, amount and invoice (MC68, MC69), and the
  board totals each currency on its own; **tasks** with due dates and
  assignees; logged **calls, meetings and notes**; and a **timeline** per
  company that also shows its invoices, credit notes, bills and payments.
  People, opportunities, tasks and activities are never deleted (CRM1-CRM9).
- **CRM sales roles and teams**:
  **Sales rep** and **Sales manager** roles use the CRM and nothing else (no
  books, payroll, analytics or settings; anywhere else goes to the CRM, apart
  from their own profile). Everyone in sales sees every company and person
  (one address book) and the company's shared history, but a rep sees only
  the deals and tasks they own or are assigned, their own forecast, and
  activities other than those on someone else's deal; a manager also sees
  their teams'. Sales roles see no invoices, credit notes or payments on a
  company or deal, can't make an invoice or sales order from a won deal, add
  companies as prospects with their contact details only, and can add notes
  and files on a company. **CRM › Teams**: admins and owners make teams (a
  manager and members; one team each). Search finds only a sales person's
  CRM records. Viewers and up see every CRM record as before.
- **CRM leads**: CRM › Leads, for enquiries before
  they're customers: typed in or imported from a
  CSV or Excel file (duplicates of open leads skipped), owned by whoever adds
  them, worked (new, working, unqualified with a reason) and converted into a
  company (a new prospect or an existing one), a person and optionally an
  opportunity, keeping their calls, notes and tasks. Leads show in search,
  scoped like deals for sales roles. Leads also arrive from a **web form**
  on the business's own website (HTML to paste, a hidden trap field and
  limits per sender against spam) and from a **mailbox folder or label**
  (each email once; one from an open lead adds a note to it), unassigned and
  "to review".
  **CRM custom fields** (as is common's): the organisation's own fields
  on companies (contact fields used on prospects), people and
  opportunities, with the same types, required fields, defaults and
  archiving as other custom fields, in named, ordered **sections** per kind
  of record (shown as groups that can be collapsed on the company page and
  the people and opportunity forms; sections only group fields, they don't
  hide them). Fields shown in lists are columns on the Companies and People
  lists and lines on the pipeline cards, and changes are in each record's
  history. Prospects only get the fields an admin turns on for prospects;
  existing customer fields, required or not, stay off them. They need only
  the CRM switch, not Advanced reporting;
  accounting fields still need Advanced reporting, and with it off behave
  as before. A field that's already somewhere can be changed while one of
  its places is switched on, so customer fields can still be changed with
  the CRM off. They never change an amount, account, stage or the invoice
  a won opportunity makes (CRMF1-CRMF12, not yet approved).
  **Record types and page layouts** (CRM software's record types and page
  layouts, ERP software's custom forms): an admin sets up, in CRM › Record
  types, several kinds of company, person and opportunity (like "Standard
  account" and "Funding body"), one the default for each kind. Every record
  has one; existing records got the default, "Standard". Each type's page
  layout says which standard and custom fields show, in which sections and
  order, and which are required or read-only on that type. Required fields
  are checked by the server on every save of a record of that type (even a
  stage move), so a field can be required on one type and not another;
  read-only fields can be changed only by admins and owners. Changing a
  record's type is in its history and needs the new type's required fields
  filled in. Types are archived, never deleted (CRT1-CRT13, not yet approved by the owner).
  **Record page** for companies, people and opportunities (after
  CRM software's Lightning record page): a header with the name, record type
  (changeable by bookkeepers and up) and key fields; a **Details** tab
  showing the layout's sections, which collapse, with a pencil on each
  field the person may change for inline edit (viewers read only); a
  **Related** tab with people, opportunities, invoices, credit notes, tasks
  and notes and files, each with its count and "View all"; and an
  **Activity** panel with "Upcoming & overdue" tasks and planned meetings,
  then past activity grouped by New Zealand month (the timeline), and
  buttons to log a call, a meeting or a note and to add a task. On phones
  the panel goes below the tabs. Not built: CRM software's "Follow", and
  cases, contracts and assets (Tohyee has none).
  **Opportunity stages and forecasts** (after CRM software; CRMS1-CRMS11, not yet approved by the owner): an admin sets up, in CRM ›
  Stages, the organisation's stages in order, each with a type (Open,
  Closed won, Closed lost), a default probability and a forecast category
  (Pipeline, Best case, Commit, Closed, Omitted); the old six stages are
  the starting ones (New 10%, Screening 20%, Meeting 50%, Proposal 75%, Won
  100% Closed, Lost 0% Omitted), so nothing saved changed. Stages are
  archived, never deleted (their opportunities stay); one active stage of
  each type always stays; a stage's type can't change while opportunities
  are in it. Whatever it's called, a Closed won stage is what makes the
  invoice and what's not "open". **Sales processes**: each opportunity
  record type can use a chosen list of stages. Each opportunity has a
  **probability** and **forecast category** (the stage's, changed by
  bookkeepers within the stage type's rules) and a **weighted amount**
  (amount × probability, rounded half up), shown on cards and the record
  page, and a **Stage history** related list (each change of stage, amount,
  probability, category or close date, with who and when). **Forecasts**
  (CRM › Forecasts): by expected close month or financial-year quarter, per
  owner and currency (never added together), CRM software's cumulative
  Closed, Commit, Best case and Open pipeline, the weighted pipeline, and
  each figure opens its opportunities; admins set **quotas** per owner per
  month (base currency) and see attainment. **Team forecasts**
 : each sales team's figures added up with its quotas; a
  team manager (or an admin) can adjust a member's Commit or Best case with
  a reason, shown next to the deals' own figure, with every change kept;
  and a person, a team's manager or an admin can submit a period's
  forecast, kept as it was to compare with now. Not built: converting
  currencies in forecasts (kept apart) and quotas by
  quarter or in other currencies.
  **Email and calendar sync**: each member connects their own Gmail or
  Microsoft 365 mailbox (read-only unless they allow sending; through the organisation's own Google or Microsoft app, tokens encrypted); every 15 minutes Tohyee keeps only the
  emails and meetings with known people, companies and open leads (subject and a short preview, never full bodies or attachments; leads' since) and shows them on timelines and lead pages,
  with each mailbox choosing whether the team sees subjects or only that
  something happened (MAIL1-MAIL9). A mailbox stops being read when its
  owner's access ends, and its tokens are deleted when they leave (MAIL11).
- **CRM duplicates**: CRM › Duplicates suggests
  companies with the same name (ignoring case, accents, punctuation and
  endings like Ltd), email or phone, and people with the same email or the
  same name at the same company. A company with no accounting records can
  be merged into the other (its people, deals, tasks, activities and
  converted leads move across; it's archived and says where it went); two
  that both have accounting records are only linked as the same customer,
  shown on each company's page. People merge within their company. Adding
  a company or a lead warns about similar companies, people and open leads.
  Merging needs the bookkeeper role or higher; anyone who changes CRM
  records can mark a pair as not duplicates.
- **CRM bulk reassignment**: CRM › Settings ›
  Reassign records moves leads, companies, open deals (closed ones if
  ticked), open tasks and active sequences from one person (or someone who
  has left, or nobody) to another, after listing every record that will
  move so any can be unticked. Admins and bookkeepers move anyone's; a sales
  manager only within their teams; reps can't. Each record moved shows it
  in its history, and the page lists recent moves.
- **CRM follow-up rules**: CRM › Follow-ups,
  for admins and owners. Rules make a task for the right person when a new
  lead arrives (its owner, or each sales team manager if nobody owns it), a
  deal reaches a chosen stage (its owner, due N days later), an open deal
  goes quiet for N days (a reminder for its owner, once per quiet spell),
  a task is N days overdue (the assignee's team manager), or a renewal is N
  days away (the deal's owner). Rules are checked
  every 15 minutes or with Run now, and the page lists what each run did.
  Each event makes its task once, even if a check runs twice. Reminders stay
  in Tohyee; nothing is emailed.
- **A friendlier CRM Home and lead page** (CH1-CH10, following common practice, not yet reviewed): Home opens with tiles for open
  leads, chats to link, open opportunities and tasks due, with + Lead,
  + Person, + Opportunity and + Task; empty cards don't show, and an empty
  CRM shows where to start. The leads list shows email and source, with
  its setup folded away. A lead's page has Make a customer, Not a fit,
  tappable contact details and a notes box that logs calls and meetings.
  Companies opens on customers and prospects (suppliers a choice away);
  Companies, People and Leads stack into blocks on a phone (CH8-CH10).
- **CRM: Instagram and Facebook messages** (SM1-SM12, tenant migration 0321, following common practice, not yet reviewed): CRM ›
  More › Instagram and Facebook messages lists the Page's and its
  Instagram account's conversations, read only, through the Meta
  connection (connected with **Also bring in messages** ticked). Meta sends
  each new message to the organisation's webhook address (checked against
  the Meta app's secret) and Tohyee reads changed conversations every five
  minutes, keeping each message once; unsent messages lose their words.
  Who sees them is a setting (owners and admins, or everyone in the CRM).
  A conversation links to a person or lead, or starts a lead (source
  Instagram or Facebook). The AI can list and read them, marked as outside
  text. Tested with a fake Meta only, not yet with a real account.
- **The CRM for a connected AI** (CAI1-CAI8, tenant migration 0322, following common practice, not yet reviewed): list and
  read people and leads; add and change leads (or mark them unqualified),
  add and change people (a Shopify customer by their contact, never twice
  by email), note calls, meetings and notes, link conversations or start
  leads from them, at "Make drafts"; archive a person at "Full access"
  after showing who. The person's own CRM role and lead scope apply.
- **CRM sales emails**: each person can allow
  sending from their own connected Gmail or Microsoft 365 mailbox (a second
  sign-in that adds sending), then use **Send email** on a lead, a person or
  a deal's point of contact. Admins write **email templates** with merge
  fields ({{first_name}}, {{company}}, {{my_name}} and others); the sender
  checks and edits the words, and nothing goes until they press Send. Plain
  text only, logged as a note on the record. People and leads can be marked
  **Don't email**, and are then never sent one. A retry never sends twice;
  one that may have gone is shown as "check your Sent folder" and isn't
  retried.
- **CRM sequences**: admins set out steps
  (email from a template, call, or task) on days from the start; a lead,
  person or deal is added to one from its page, and each step becomes a
  task on its day for the owner. Nothing is sent by itself. It stops when
  they reply, a lead is unqualified or converted, a deal is won or lost, or
  someone stops it; email steps are skipped for people marked "Don't
  email".
- **CRM replies**: when a lead or person replies to a
  sales email (sent in the 30 days before) or while in a sequence, their
  owner gets one task, "Reply from …", due today, checked straight after
  each mail sync; the sequence stops as before. One task per email or
  sequence answered, never two for the same reply. Tested with pretend
  Gmail only, not real Gmail or Microsoft 365.
- **CRM campaigns**: CRM › Campaigns, for
  events, adverts, emails and the like, with dates, a budget and an actual
  cost (for reports only). Each lead and deal has one source campaign
  (set by hand, by a web form or lead mailbox tied to the campaign, or on
  import; a deal from a lead keeps it), so won revenue is counted once.
  Members are added from the Leads list in bulk or from a lead's or
  person's page, and move from added to sent (emailed) to responded
  (replied). Each campaign's page shows leads and deals from it, won and
  open amounts per currency, and cost per lead and per won deal.
- **CRM sales dashboard**: CRM › Dashboard,
  by month or quarter: lead conversion, win rate and won amounts, sales
  cycle (average and median days), open deals by stage with how long
  they've been there, activity per person, quota attainment and campaign
  results. A sales rep sees their own; deal counts open the deals.
- **Line discounts** (DS1-DS6): a "Disc %" on invoice, quote,
  sales order, repeating invoice and credit note lines, rounded once per
  line with GST worked out on the discounted amount, shown on screen and on
  printed and PDF documents, and kept when one document is made from
  another.
- **Deal products and quotes** (DS7-DS9): a deal's product
  lines (item, quantity, price, discount, excluding GST) set its amount;
  Make quote turns them into a draft quote, New revision replaces the open
  one, and accepting the quote wins the deal and links its invoice or
  sales order.
- **CRM account plans and renewals**: a
  company's Related tab has an account plan (where things stand, goals with
  target dates, the part each of its people plays in buying, plus its
  renewals, open deals and open tasks as next steps). A deal and its
  products can have renewal dates, and a follow-up rule reminds the deal's
  owner N days before, once per deal and date.
- **Livestock: movements and head counts** (LV1-LV3): dairy cattle, beef cattle and sheep by IRD's NAMV classes.
  - **Starting:** livestock is a module, turned on in Settings › Modules
    (it needs Accounting, and turning Accounting off turns it off). It
    starts from the current income year, which can change in Livestock
    settings until movements are recorded. That year's opening (head and value by class) comes from
    last year's workpaper.
  - **Movements:** births, purchases, sales, deaths, missing and found
    stock, class changes and moves between locations. A sale or purchase
    can link an approved invoice or bill line, once per class.
  - **Ageing:** worked out at the start of each year. How many mixed-age
    ewes turn rising five is said per year.
  - **Head count reconciliation:** by class, with ageing netting to zero.
    Year-end counts show any difference as "not explained".
  - **Stock held for others** is shown but never counted.
  - **Killed for rations** (RAT1-RAT10, tenant migration 0171, not yet reviewed): homekill for the
    owner and staff rations are head counts and post nothing. Under
    Livestock › Movements, the accountant enters one homekill adjustment a
    year (amount, basis, and GST if it applies on a GST-registered date):
    Dr drawings or current account, Cr rations income, Cr GST. With GST it's
    in that date's GST return. The year's head count is shown beside it.
    Voiding needs a reason. Rations posted per event before 20 Oct 2026
    stay, and are shown so they aren't counted twice.
  - **Never below zero:** no class is let go below zero on any date.
  - **Year-end valuation** (stage 3, LV4-LV12):
    - Herd scheme and national standard cost (mature group averaged). Each
      farm's elections are kept with their evidence.
    - IRD's 2026 rates come with Tohyee, and an admin can add other years
      with their source.
    - The workings and the trading statement show taxable profit, with the
      non-taxable revaluation separate.
    - One approved journal posts at the year end. The revaluation goes to
      profit and loss or a reserve (the reserve only under special purpose reporting; LV28).
    - Each class is current (held for sale) or non-current; the valuation
      moves the current classes' value to 1490 (LV27).
    - Approval is refused until counts, elections, rates, amounts and the
      ledger opening tie.
    - Replacing a valuation reverses its journal.
  - **Agent account sales** (LV13-LV16): stock lines, deductions and
    the net the agent owes, entered once. They are kept as an invoice, a
    bill and a contra, so GST, payments and receivables work as usual.
  - **Beef males under NSC** (LV17) add a cost each year until rising
    three, then join the mature group.
  - **Monthly management values** (LV18-LV20): stock on hand at the
    farm's own values per head, month by month, with head and price
    changes. A report only.
  - **Stage 4** (LV21-LV26, from IRD OS 25/02):
    - Deer and goats.
    - Male breeding stock under the herd scheme, or alongside NSC.
    - Herd value ratios, including Chatham Islands.
    - Bought young stock under NSC at cost.
    - High-priced livestock, with IRD's rate typed by the accountant.
  - **Screens** under Accounting › Assets › Livestock: the head count,
    movements, and the valuation with a step for each. Livestock's
    settings (opening, elections, rates, accounts, locations) are under
    Settings.
- **Advanced reporting** (formerly "Advanced (ERP) features") with
  **tracking categories**: Department, Class and Location, each a tree of
  values (Otago › Dunedin) that admins can rename, move and archive (never
  delete), and each optionally required on income and expense lines before
  approving or posting. Lines of invoices, bills, sales and supplier credit
  notes, spend and receive money and manual journals take one value per
  category; the tags go onto the posted journal lines and are copied onto
  voids and corrections. The profit and loss can be **split by** a category
  (a column per top-level value, "Not set" and the total), and a custom
  profit and loss can be **filtered** to one value and everything under it.
  Tags never change an amount, an account or a GST box. See examples
  TC1-TC10. Admins can add up to 20 **custom segments** of their own (like
  Grant or Project) that work the same way and can be archived (CS1-CS3).
  **Custom fields** (as is common's) add the organisation's own fields to
  contacts (customers, suppliers, prospects or a mix), to the top of
  documents, or to their lines, grouped into named sections if wanted: text, long text, whole and decimal numbers, money, percent,
  date, check box, list, multiple select, email, phone and web address, each
  optionally required, with a default and shown as a column in lists.
  Fields and list options are archived, never deleted, and never reach the
  ledger (CF1-CF10). **Salespeople** (like the usual sales reps): a default
  per customer and one on each sales invoice and credit note, and a **sales
  by salesperson** report (excluding GST, voids on their void date, each row
  opening to its documents) that ties to income (SR1-SR8). Team selling and
  commissions aren't built. **Richer customers** (as is common's): a
  **credit limit** per customer, checked when an invoice is approved against
  their balance (unpaid invoices less unused credit notes and overpayments)
  plus the invoice, either warning (the default; approved and said so) or
  blocking, per organisation; **contact people**, the CRM's people at the
  company, one of them the primary contact for invoices (also with only this
  module on); **customer groups**; **price levels** (a percent on or off the
  base price, used once items arrive); and **parent customers** (no loops,
  at most 4 levels) with aged receivables and customer statements rolled
  up (RC3-RC12, CST3). With it on, items also get ERP software's extras
  (below). The **GST audit report** (step 5, above) is for everyone.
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
- **Products and services** (Sales, like the usual items, for everyone): a
  code (unique ignoring case), name, description, sale and purchase prices,
  income and purchase accounts and sales and purchase tax codes; service,
  non-stock and stock types; archived, never deleted. Picking an item on an
  invoice, bill or credit note line fills its description, price, account
  and tax code, all still editable on a draft; lines without an item work as
  before. With **Advanced reporting** on, ERP software's extras: **units of
  measure** (a base unit and fixed multiples like "Box of 12"; lines keep
  the unit and the exact quantity in the base unit), **price levels**
  pricing items (the level's percent, rounded to cents, or the item's own
  price for that level) from the customer's default level, **supplier
  prices** (one preferred) filling bills, and **kits** (bundles of other
  items; no kits in kits). Stock items move stock (ST1-ST12, above). See
  examples IT1-IT9.
- **Two-step sign-in** for everyone: an authenticator app (QR code set-up)
  plus 10 one-use backup codes; wrong-code limits and lockout; lost-phone
  reset by emailed link, by a server admin, or from the command line; new
  backup codes from your profile.
- **Forgotten password**: a link on the sign-in page emails the login's own
  address (30 minutes, one use). It replaces the password only: the
  authenticator app and backup codes stay, and one of them is still needed
  to sign in. Until it has been, two-step sign-in can't also be reset by
  email, so reading someone's mail is never enough. The answer never says
  whether an address has a login. Needs server email and the public address;
  otherwise a server admin resets it from Users.
- **Confirm your email address** from Your account, or from an invitation,
  by an emailed link opened while signed in. It changes nothing about how
  the person signs in, and any organisation waiting for them adds them.
- **Sign in with Google for invited people**:
  a setup link offers **Continue with Google** (for the Google account with
  the invited address) instead of a password; people with a password link a
  Google account on Your account (password again) and can unlink it while
  they still have their password; the sign-in page shows **Sign in with
  Google**. Linked by Google's account ID, with a verified email; an
  uninvited Google account can never make a login. A Google sign-in relies
  on Google's own checks; password sign-ins keep two-step. Server admins
  always keep a password. Set up per server in Server settings › Sign in
  with Google (client ID and secret, or an organisation's existing Google
  app), with the sign-in address to add to the app and a warning when the
  server has no web address Google accepts. OpenID Connect with state,
  nonce, PKCE and a browser-bound cookie; only `openid email profile`.
  A server admin removing someone's Google sign-in also disconnects their
  AI apps, AI keys, farm app keys and PowerPoint add-in sign-ins; their
  password keeps working. Unlinking your own leaves
  them connected and the email says how to disconnect them.
  Tested against a made-up Google only; not yet tried with a real Google
  account.
- **Sign in with a passkey**: Face ID, a
  fingerprint or Windows Hello. Under **Your account › Passkeys**, enter
  your password, name the passkey ("Jade's iPhone") and **Add a passkey**;
  the sign-in page then has **Sign in with a passkey** (and offers passkeys
  in the email box where the browser can). The face or finger never leaves
  the device: Tohyee keeps only the passkey's public key. A passkey sign-in
  counts as two-step. Passkeys can be renamed and removed; a server admin
  can remove someone's under Users (which also disconnects their apps).
  Resetting a password or two-step, a setup link, changing your password or
  turning a login off ends them. Only on Tohyee's web address (Remote
  access) or on the server computer as localhost; on a home-network
  address the page says why. Recorded in the sign-in monitor and limited
  per address like other sign-ins; a security email for each added or
  removed passkey. Tested with a software authenticator only; not yet tried
  with a real phone.
- **Server email** (Gmail or other SMTP, password encrypted) for security
  alerts and two-step reset links, with a test button.
- **Emailing documents**: invoices, credit
  notes, quotes, purchase orders and customer statements are emailed from
  **each organisation's own email account** (Settings > Email, admins:
  **Microsoft 365 / Outlook (sign in)**, decided with the owner 30 Sep 2026 since
  Microsoft is retiring password SMTP: the organisation registers its own
  Microsoft app once (shared with the CRM's mail sync), an admin clicks
  **Connect Microsoft account** and signs in to the mailbox, which then sends
  for the organisation through Microsoft Graph with the Mail.Send permission,
  showing the connected address, with Disconnect; **Google / Gmail (sign
  in)** (1 Oct 2026), the same for a Gmail or Google Workspace mailbox: the
  organisation's own Google OAuth client (shared with the CRM's mail sync),
  **Connect Google account**, only the gmail.send permission (plus the
  account's address), the message written by the same composer as SMTP and
  sent through the Gmail API (35 MB at most; bigger is refused with a plain
  message), with plain-English errors for access withdrawn, the permission
  unticked, a Workspace admin blocking the app and Gmail's daily limit; the
  settings help explains Google's "unverified app" screen (checked against
  Google's documentation on 1 Oct 2026: gmail.send is a sensitive, not
  restricted, permission; Internal apps for Workspace need no verification;
  for personal Gmail, an External app published In production works
  unverified for up to 100 people, while Testing ends the connection after 7
  days; not yet tried with a real Google app); or **SMTP**: Gmail or
  Google Workspace with an app password, Microsoft 365 with Authenticated
  SMTP, or any SMTP server on port 25, 465, 587 or 2525 at a public
  address (a mail server on the Tohyee server or its local network needs a
  server admin to turn on "Allow local mail relay"); from name, from address, reply-to; the password
  and tokens encrypted with TOHYEE_SECRET_KEY and never sent back to the
  browser; a **Send test email** button). Emails are **HTML** with the
  organisation's **logo** (Settings: PNG or JPEG up to 512 KB, stored in
  the organisation's database so backups have it; embedded in the email,
  never a remote image), the message as paragraphs, a box with the
  document's number, total and due date, and the organisation's contact
  details, plus the plain text for mail clients that want it; templates stay
  plain text with placeholders. The logo is also top left on the PDFs and
  print pages. Each document has an **Email** card
  (bookkeepers and above send; everyone sees the history): To (the contact's
  email and its primary person's), Cc, subject and message from the
  organisation's **templates** (editable in Settings > Email, with
  {contact}, {number}, {total}, {amount due}, {due date}, {organisation} and
  so on), and the PDF's name. The PDF is written on the server with the
  same figures as the print page (pdf-lib, pure JavaScript, so it works on
  the Windows install). Sending is a background job: an email is **Sent**
  only when the SMTP server accepted it (its message id is kept); a busy or
  unreachable server is tried again after 1, 5 and 30 minutes; a wrong
  password or refused address fails straight away with the reason in plain
  English, and **Send again** is offered. Each email is recorded in the
  document's history (the contact's for statements) with who asked, when
  and to whom. Only approved invoices and credit notes, finalised quotes and
  approved purchase orders can be emailed. **Statements** go to one customer,
  or to **every customer with a balance** (a preview shows who gets one and
  at which address, and who is skipped for having no email address; then a
  result per customer). Limits: 100 emails an hour and 500 a day per
  organisation. Addresses are plain `name@domain` only and line breaks are
  taken out of subjects, so nothing typed can add a header; the only
  attachment is the document's own PDF; internal notes are never included.
  Not built: attachments over 3 MB through Microsoft
  (Graph's upload sessions), and tracking whether the email was opened
  (never: no tracking pixels).
- **Sales platform connections, stage 1: Shopify customers and products**
  (Settings › Sales platforms; SPC1-SPC10, examples not yet approved by the owner). **Not tried against a real Shopify store**: the tests use
  Shopify-shaped responses (Admin GraphQL API 2026-07) and webhooks signed
  in the tests. A general connector framework (Shopify is the first
  connector): per-organisation connections with the credentials encrypted
  with TOHYEE_SECRET_KEY, status, last sync and last error; links from the
  platform's records to contacts and items so nothing is brought in twice;
  a sync log everyone can read; a webhook address per connection that
  checks the platform's signature before anything else; and a catch-up
  sync every 15 minutes (off with TOHYEE_SALES_PLATFORM_SYNC_SCHEDULER=off)
  that pauses a store after its login is refused three times in a row. Admins connect a store
  with a Dev Dashboard app's client ID and secret (Shopify's way since
  1 Jan 2026) or an older custom app's Admin API access token and API secret
  key; only `read_customers` and `read_products` are accepted, and a token
  that can change the store is refused. Then: test the connection, choose
  customers and/or products, **Sync now**, and **Disconnect** (the contacts,
  items and log stay; the credentials, the links and Shopify's webhooks
  go). Customers become contacts marked as customers, linked to an existing
  contact with the same email (ignoring case); variants become non-stock
  items, linked to an existing item with the SKU as its code. Unclear ones
  are skipped with the reason (two contacts with the email, a contact with
  the name but another email); a same-name customer waits under
  "Customers to check". Shopify's changes are copied unless
  someone changed that value in Tohyee, which is kept and logged. Prices
  are copied only from a store in the base currency whose prices exclude
  tax. Customer and product create/update webhooks are handled once each
  (a repeated delivery does nothing) and need a public https address
  (Settings › Remote access). Stage 1 posts nothing to the ledger.
- **Sales platform connections, stage 2: Shopify orders, refunds and
  payouts** (SPC11-SPC24, not yet approved by the owner; not tried against a real store). With "Post to the
  accounts" on (Settings › Sales platforms › Posting to the accounts,
  admins; the form was added on 2 Oct 2026, before then only the API could
  set it), paid orders from the start date become approved sales orders
  and invoices with their payment into a clearing account, refunds become
  credit notes and refunds, and payouts move money from the clearing
  account to the bank with the fees. Shopify's tax rates are matched to
  tax codes; untaxed lines take the zero-rated or exempt code chosen, or
  the GST code when GST is in their price (SPC52).
  Guest checkouts go to the customer contact chosen for them, or are
  refused (SPC24). A refund still going through waits and is read again
  until it's done (SPC59). An order paid in another currency comes in at the
  shop's own amounts, which are what its payout pays, and the log says what
  was paid (SPC54, tenant migration 0343 tries the ones refused before
  again); one whose converted lines don't add up to its total is
  refused with what to enter by hand (SPC55). An order changed in the shop
  after it was invoiced (an item added, a further payment taken) is said
  in the log with its figures and what to enter, and an invoice entered by
  hand with the order's reference counts towards it; the added charge isn't
  posted without a person yet (SPC56-SPC58). Refused rather than guessed:
  test orders, stores in another currency, gift cards not set up, tips or
  duties.
- **WooCommerce orders** (WC1-WC10, tenant migration 0105; not tried against a real store): connect a store with a REST API
  key; paid orders become invoices with their payment recorded into the
  account chosen for the order's payment method (Stripe into the Stripe
  feed's account, WooPayments into a clearing account); bank-transfer
  orders are invoiced and left owing for the bank feed to match, and voided
  if cancelled unpaid; refunds become credit notes. Customers matched by
  email, lines by SKU. Surcharges and other currencies are refused. A
  refund line is matched to the order line its `_refunded_item_id` names
 .
- **Shopify checked against Admin API 2026-10**: the
  version, webhook subscriptions by `uri`, payout transactions checked
  against their payout, and a plain message when Shopify withholds
  protected customer data. Still not tried against a real store.
- **Shopify chargebacks and reserves** (SPC25-SPC31, tenant migration 0104): a payout's chargebacks go to the chargebacks
  account chosen in the settings (fees to fees), won disputes come back,
  and money Shopify holds back moves to a reserve bank account until it's
  released. Chargeback holds and anything Shopify doesn't explain are
  still refused. No summary mode: each order keeps its invoice.
- **Shopify payout deposits matched in the bank** (SPR1-SPR10, tenant migration 0219; following common practice, not yet reviewed). Each payout's settlement (gross sales, refunds, fees,
  adjustments, chargebacks, reserves, net) is kept at sync. On the bank
  reconcile screen a Shopify deposit shows its payout and a "Match
  payout" button that ties it to the posted transfer, so sales and fees
  are never posted twice. Matched by payout number, or Shopify's name
  with amount and date; never amount alone. Combined payouts, duplicate
  imports, missing setup and missing settlement data each say so. MCP:
  list_sales_platform_payout_matches (read-only). Tested with made-up
  payouts, not a real store.
- **Shopify payouts from a live store, and payment gateways** (SPC38-SPC46, tenant migration 0222; following common practice, not yet reviewed). A payout's own TRANSFER row is the payout itself, checked
  against it and never posted twice. Withdrawals (Shopify taking money
  from the bank) post as a transfer from the bank into the clearing
  account, with their fees. A payout whose accounts aren't set waits and is
  tried again. Payouts refused before this were read again once after the
  update; "Try again" on the store's Payouts line reads any not in the
  accounts again (none is posted twice). Each Shopify payment gateway
  (Afterpay, PayPal, manual bank deposit...) goes to its own account,
  chosen at a new "Payment methods" step of the setup: Shopify Payments
  always to money held by Shopify, Afterpay and PayPal to their own
  clearing accounts ("Create it for me"), manual payments left owing for
  the bank feed. A gateway not chosen makes its orders wait. Orders posted
  before stay as they are. Tested with made-up Shopify-shaped responses.
- **Store status you can trust, and a Reconnect** (SPR11-SPR15, tenant migration 0226; following common practice, not yet reviewed). A store connected again lists each payout once, and
  the clearing balance in the payout report is the ledger's. The store
  card and the AI's status show the last sync that worked apart from the
  last attempt; a store that's paused or failing is "behind"; a store that
  refuses Tohyee's login (401 or 403) says "Needs reconnecting" with a
  Reconnect button that takes new credentials for the same connection.
  Bank suggestions leave voided transactions and their reversals out
  ("Show voided" lists them), closest amount first; the AI's get_bank_line
  gives 10 by default and the Shopify payout a line looks like. Payouts
  refused for what they are are logged as skipped, with specific reason
  codes; the AI's text has no internal issue or decision numbers or
  customers' emails.
- **Shopify's read-only extras** (SPD1-SPD11, tenant migration 0214): stock levels by location (with a Shopify vs
  Tohyee difference view on Settings › Sales platforms; Tohyee's stock is
  never changed), shop stats from ShopifyQL (logged, not failed, while
  Shopify hasn't approved shop reports), discounts and the discounts used
  on each order, gift cards (last 4 characters only, never the code) and
  their transactions, and shipments and shipping charged on orders. Each
  part is on when the store gave its scopes; the page lists every scope in
  one line to copy. Nothing is posted. Analytics has a **Shopify** source
  (`shopify_*` tables) copied from Tohyee's own data, never from Shopify.
  Not tried against a real store; `read_shipping` isn't asked for (only
  carrier services need it).
- **Shopify abandoned checkouts and email sign-ups** (SPD12-SPD15, tenant migration 0323, following common practice, not yet reviewed):
  checkouts started and not finished in the last 90 days (products, total,
  discount code, whether finished later) and each customer's email
  sign-up state with lifetime orders, read with the scopes already given
  for orders and customers. In Analytics as `shopify_abandoned_checkouts`
  and `shopify_customers`, by contact ID only. Made-up data only so far.
- **Guided shop setup** (SPC32-SPC34; the defaults are "following common practice, not yet reviewed"): Settings › Sales
  platforms walks through connecting a shop one step at a time: "Which
  shop do you use?" (Shopify or WooCommerce, as big tiles), the store's
  key or app, what to bring in (Shopify), then posting: the start date,
  the accounts (filled in from the chart, with "Create it for me" and
  "Add a new account" at every account), a check page with a worked $100
  example, and turning posting on. Nothing posting-related is saved until
  the last step, a "Not saved yet" bar says so, and posting is only ever
  turned on by the person. Chargebacks, reserves and guest checkouts sit
  under More options. Settings › Email now asks how documents are sent with
  the same tiles, and hides the SMTP server details Gmail and Microsoft 365
  fill in.
- **Settings › Email, step by step**: Account and Templates are separate tabs. Setting up the
  account is a guided setup like the shop's (provider, app details or
  server, sign in or account, test email, done), each step saving only when
  its own action works, with a badge on the step that needs a Microsoft 365
  or Google admin. Once set up, it's one summary line ("Sending as … via
  Microsoft 365 · Connected") with Send test email, Change and Disconnect
  (asks first). Templates are a list with each subject on one line; each
  opens on its own page with placeholder buttons that insert at the cursor,
  a preview with made-up values, and Reset to Tohyee's template.
- **What each part brought in**:
  each store shows Customers, Products, Orders and Payouts as off, needs
  setting up, not synced yet, up to date, partly brought in or failed,
  with counts from Tohyee's own records and grouped reasons ("12 skipped:
  no SKU") and a button to set up or see why. The sync log loads 200
  lines at a time with "Load older", and filters by part and by what
  happened.
- **Customers to check** (SPC35-SPC37): a
  Shopify or WooCommerce customer with the same name as a contact and no
  matching email isn't linked, merged or added, and the log no longer
  suggests changing anyone's email. The store's card lists them (customer
  and contact side by side). Admins choose **Same person** (after a
  confirmation: linked to that contact, whose details aren't changed;
  refused when the contact is archived or already linked to another of
  the store's customers) or **Different person** (a new contact under a
  name that tells them apart, e.g. "Alex Example (Shopify)", which they
  can change). The log and audit trail record who decided; later syncs
  treat the customer as linked, and waiting orders come in.
- **Shopify order history, free orders and payout words** (SPC47-SPC51, tenant migration 0291; following common practice, not yet
  reviewed). Shopify gives an app without `read_all_orders` only the last 60 days of orders, so a store
  remembers how far back its orders were read; when its start date is earlier, its Orders line, the AI
  diagnosis and the guided setup say which dates weren't read and that `read_all_orders` is needed. Once the
  store gives it (or the start date moves back within reach) the next sync reads every order from the start
  date again, posting nothing twice. A 0.00 order is logged once as nothing to post instead of failing at
  every sync. A store can list words that mean its payout on the bank line (its own name, say), which count
  like "Shopify" on the payouts account only. A payout's orders not in the books now say why.
- **Shopify import fixes from the first live sync** (SPC38-SPC42, follows the owner's issue report, not yet reviewed). Customers
  can come in as **only customers who have ordered** (a contact is added
  when their first order is posted; the default for new connections,
  offered on existing ones without removing contacts already brought in),
  **all customers** (test customers, tagged "test" or at example.com, are
  left out) or not kept up to date. A customer with no name is named from
  the order's billing, then shipping, address before their email. Names
  are kept as typed (only spaces tidied). A clash on a single first name,
  or an email as the name, isn't treated as maybe the same person: the
  buyer gets their own contact ("Kiri (kiri@…)") and the order posts;
  full-name clashes still wait under "Customers to check", and customers
  left waiting under the old rule are looked at again at the next sync.
  A variant without a SKU comes in as an item coded from its Shopify ID
  (e.g. SHOPIFY-44012345), linked by that ID, and takes a SKU added later
  as its code; the setup warns when many variants have none. Orders are
  posted oldest first, so a first sync numbers invoices in date order.
- **Remote access (remote access)**, three ways, one on at a time (switching
  asks first and turns the other off), all needing two-step sign-in to be in
  force:
  - **Tohyee address** (recommended for most; Windows server app → Phone
    access, or `remote-access address --on`): one click, no sign-up. The
    server asks the Tohyee address service (a Cloudflare Worker the project
    runs; `TOHYEE_ADDRESS_SERVICE_URL`, placeholder
    `https://relay.tohyee.example` until it's deployed) for an address and a
    Cloudflare tunnel token, stores the token and release key encrypted (and a
    random install id, so asking again gets the same address), and runs
    Cloudflare's connector. Turn off keeps the address; giving it back
    releases it. Says "The Tohyee address service isn't available yet" while
    it can't be reached. Tested against a stand-in for the service; the real
    service isn't built in this repository.
  - **Your own domain (Cloudflare)** (free for businesses; needs a domain on
    Cloudflare): the Windows server app's Connect to Cloudflare signs in to
    Cloudflare in the browser (`cloudflared tunnel login`), asks for the name
    and domain, makes the tunnel, adds the DNS name and hands the tunnel's
    token to the server, which runs Cloudflare's connector pointed at
    Tohyee's port. Pasting a tunnel token from Cloudflare's dashboard still
    works. The cloudflared steps still need trying on a real Windows computer
    with a real Cloudflare account.
  - **Tailscale Funnel** (Windows server app → Remote access): the simplest
    set-up, but Tailscale's free plan is for non-commercial use only;
    businesses need a paid Tailscale plan (from US$8 per user a month). One
    button installs Tailscale from Tailscale's package server if needed
    (checksum checked, unattended mode so it works before anyone signs in to
    Windows), signs in to Tailscale in the browser, records the address on
    the server (which refuses without two-step sign-in), and turns Funnel on
    for Tohyee's port in the background so it survives restarts. Tohyee
    doesn't store any Tailscale login. The server tests cover requests
    arriving through Funnel; the Tailscale steps themselves still need trying
    on a real Windows computer.
  Each shows the address with a QR code, Copy address, Open and Turn off.
  **Paused when someone is guessing**: 20 failed sign-ins
  through remote access within 10 minutes, from any logins and addresses,
  pause signing in and signed-in use through remote access for an hour
  (doubling if it happens again the same day, up to a day) and email the
  server admins. The local network, and customers' payment and form links,
  carry on. A server admin can resume it on the server computer (Remote
  access).
  The Remote access pages say plainly who can see the traffic: with a
  Tohyee address or your own domain, Cloudflare decrypts it on its network;
  with Funnel it stays encrypted to this computer. Through remote access,
  `/api/health` gives only up or down, and a Cloudflare sign-in file left by
  an interrupted Connect to Cloudflare is deleted when the server app starts.
- **Updates**: Tohyee checks GitHub for a new release a
  minute after it starts and then daily. On Windows the server app shows a
  notification and installs it in one click: every organisation is backed
  up first (nothing happens if a backup fails), the installer is downloaded
  and checked against GitHub's SHA-256, it runs silently, Tohyee upgrades
  each organisation's database as it starts, and the app comes back to say
  whether everything came up or which organisations are blocked. Each
  server start is recorded (version, previous version, upgrades). Elsewhere
  the server settings show the update and how to install it by hand. Not
  yet tried on a real Windows computer.
  **Update now in Tohyee** (UPD1-UPD6): a server admin can also update a
  Windows server from any device (their menu, Update Tohyee), without signing
  in to the server computer. Tohyee backs everything up, then the Tohyee
  updater (a scheduled task run as SYSTEM) installs GitHub's latest release
  after checking its SHA-256. Not yet tried on a real Windows computer.
  Check now on that page asks GitHub for the latest release straight away,
  in place of waiting for the daily check.
  **Updates that fail** (UPD7-UPD13): setup stops both services for real
  first (with Windows' restart-on-failure off) and keeps the old program in
  a "previous" folder instead of deleting it. If it can't stop them, nothing
  is changed; if the update fails before the new version starts, the old
  one is put back and started; after that it says what to do. The installer
  writes how it ended for Update now, so the button is never left greyed
  out. Tested on GitHub's Windows machines (a held file, and a failure on
  purpose before the start), not yet on a real Windows computer or with a
  restart in the middle.
  **Signed updates** (UPD14-UPD19): the release build signs the Windows
  installer with the owner's own key (kept offline; a GitHub secret signs
  each release) and uploads a `.sig` beside it. Update now and the server
  app's Install check it against the public keys each install shipped with,
  and refuse an update that isn't signed or doesn't match. A server installed
  before signing keeps the SHA-256 check and says "not signed", so the first
  signed version still installs. Keys can be replaced (the file lists more
  than one). Android release APKs are signed with one permanent key from the
  secrets, checked against the previous release's; without it the release
  has the test build and its notes say so. Setting it up:
  `docs/OWNER-SETUP-SIGNING.md`. Checked on GitHub's Windows machines with
  throwaway keys, not yet with the real key or on a real server.
- **Post-quantum connections**: Tohyee needs Node 22.20 or later, whose
  bundled OpenSSL 3.5 agrees keys with the hybrid post-quantum key exchange
  on the server's own outbound calls where the other side offers it. The
  server app's Stats page says whether it's on. It says nothing about how
  people reach the server: that's the remote access option's own encryption.

- **Server stats** in the Windows server app: CPU, memory,
  requests, people using Tohyee, database connections, disk space and each
  organisation's database size, with graphs of the last 24 hours.
- **NZ payroll rates and calculations** (payroll stage P2, PR1-PR16, not yet approved by the owner): IRD's payroll figures for pay dates 1 April 2025 to 31
  March 2027, from IRD's Payroll Calculations and Business Rules
  Specification (2025-26 and 2026-27 editions), as dated data in
  `src/lib/payroll/rates/`, and pure functions for one pay's PAYE (tax codes
  M, ME, SB, S, SH, ST, SA, ND, NSW, CAE, EDW and their SL versions,
  including the ACC earners' levy and the independent earner tax credit),
  student loan deductions, KiwiSaver employee and employer contributions,
  the ESCT rate and ESCT. Weekly, fortnightly, four-weekly and monthly pays.
  The tests use IRD's own examples (the specification, IR335, KS4) and 976
  rows of IRD's PAYE deduction tables IR340 and IR341, which match exactly.
  Refused rather than guessed: STC and WT tax codes, other pay frequencies,
  pay dates outside those two years, ESCT threshold amounts between IRD's
  bands. There's no screen of their own; pay runs (below) use them.
- **NZ payroll pay items and pay runs** (payroll stage P3, PRUN1-PRUN11, not yet approved by the owner; everything needs payroll access and the bookkeeper role, reading too). **Pay items** (Payroll › Pay items): ordinary time,
  overtime (a multiple of the hourly rate), allowances (taxable or not),
  holiday pay typed as an amount, reimbursements, after-tax deductions (e.g.
  union fees) and the employer's KiwiSaver contribution, each with its own
  account and its tax treatment (taxable items are subject to PAYE, the ACC
  earners' levy and student loan together; whether it counts for KiwiSaver).
  Every organisation starts with a set mapped to its chart (wages 6200,
  employer KiwiSaver 6210, and new liability accounts PAYE payable 2200,
  KiwiSaver payable, ESCT payable, Student loan payable, Wages payable and
  Payroll deductions payable at the next free codes); admins add more and
  archive them. **Pay runs** (Payroll › Pay runs): a draft for a pay group,
  period and pay date with a line per employee working in the period, from
  their pay rate (salary per period, or hours for hourly staff); add or change
  earnings and deductions per person. Each person's gross, PAYE, student
  loan, KiwiSaver, deductions, net pay, employer KiwiSaver, ESCT and employer
  cost, and the run's totals, are worked out with IRD's rates for the pay
  date; anyone whose pay can't be worked out is shown with the reason, and the
  run can't be approved until it's fixed. **Approve** posts one journal dated
  the pay date: each earnings and employer KiwiSaver item to its account,
  split by each person's cost allocation on the pay date (cents exact), with
  PAYE, student loan, KiwiSaver (employee plus employer net of ESCT), ESCT,
  deductions and net wages credited to their liability accounts. Journal
  lines show totals by account and tracking, never a person; the per-person
  split is kept separately for people with payroll access. Locked and closed
  periods are respected, and an organisation can require someone other than
  the preparer to approve (someone who changed a draft's employee's tax
  code, student loan, KiwiSaver, ESCT, bank account or pay rate counts as
  preparing it, PRUN7b). Approved pay runs can't be changed, only voided
  with a reversing journal. Refused rather than guessed: child
  support, payroll giving, negative amounts, pay rate changes inside a
  period, tax codes and KiwiSaver rates IRD's rates don't support, and
  employer contributions other than KiwiSaver. (Extra pays, back pay and
  final pays came in P12, and leave in P8, below.)
- **Paying wages and IRD** (payroll stage P4, PPAY1-PPAY12, not yet approved by the owner; bookkeeper role and payroll access). **Wages** (on an approved pay
  run, "Wages paid"): record the net pay leaving a bank or credit card
  account in NZD, dated on or after the pay date, as one payment for the
  pay run or one per employee (so each bank line matches), in full or in
  part, never more than what's unpaid. Each posts Dr Wages payable / Cr the
  bank (WAGES-n), its lines saying "Net pay", never whose; it shows as a
  match suggestion on the bank statement like any payment. Voiding posts the
  exact reversal. **IRD** (Payroll › IRD payments): per IRD period (monthly,
  or twice a month, set under Payroll › Pay items), what the approved pay
  runs paid in it owe for PAYE (incl. the ACC earners' levy), student loan,
  KiwiSaver and ESCT, what's been paid and what's owing, with IRD's due date
  (20th of the next month; twice a month: 20th and 5th, 16-31 December by
  15 January; a weekend shows the Monday IRD accepts). Pay any part of each
  liability up to what's owing (IRD-n: Dr each liability, Cr the bank), and
  void payments. Undo in order: a pay run can't be voided while it has wage
  payments or its IRD period has IRD payments, and a payment matched on the
  bank statement must be unreconciled first. Locked periods apply. Not built:
  public holidays in due dates, IRD penalties and interest, child support.
- **Bank files for paying wages** (payroll stage P5, PBF1-PBF7, not yet approved by the owner; bookkeeper role and payroll access). On an approved pay
  run, "Make bank file" writes a direct credit file of each employee's
  unpaid net pay, from a bank account set up under Settings › Bank files
  (admins enter its account number and bank): ANZ domestic extended, ASB
  FastNet MT9 or BNZ IB4B (one statement line or one per employee), each to
  the bank's published specification, with the hash total. Employees' bank
  accounts are checked (bank-branch-account-suffix) first. Making a file
  posts nothing; record the payment under Wages paid after uploading it.
  Westpac and Kiwibank are refused (no published file specification), as is
  ASB's CSV format. The file pays the bank account kept when the pay run
  was approved, with a warning if the employee's account has changed since
  (PBF8).
- **Payslips** (payroll stage P5, PSLIP1-PSLIP6, not yet approved by the owner; bookkeeper role and payroll access). For each employee on an approved pay
  run: employer, employee and start date, pay period and pay date, tax
  code, earnings with hours and rates, gross, PAYE (incl. ACC earners'
  levy), student loan, KiwiSaver, other deductions, net pay, the bank
  account masked to its last 3 digits, employer KiwiSaver and ESCT, and the
  year to date for the tax year. Print, download as a PDF, or email to the
  employee (one or everyone with an email address) from the organisation's
  email account; the email's text and the audit log have no figures. Since
  P8, leave balances at the end of the period (annual holidays, sick
  leave, alternative holidays; never family violence leave). Not shown:
  hours each day. No employee self-service portal.
- **Payday filing file** (payroll stage P6, PF1-PF9, not yet approved by the owner; bookkeeper role and payroll access). On an approved
  pay run, "Payday filing" makes IRD's employment information file (the
  2026-27 file upload specification's HEI2 header and a DEI line per
  employee: IRD number, name, tax code, start date if in the period, pay
  period, pay cycle, hours paid, taxable gross earnings, PAYE, student loan,
  KiwiSaver deductions, net employer contributions and ESCT) to upload in
  myIR, and shows its due date: 2 working days after the pay date, as the
  tax law counts working days (PF6). Employees starting in the period are
  listed so their details can be given in myIR. An IRD number that doesn't
  pass IRD's check digit is warned about on the card; the file is still
  made (PF11). The employer's IRD number
  and payroll contact are set by admins under Payroll › Pay items. Making
  the file posts nothing and records only an audit event with its SHA-256;
  there's no "filed" tick. Not built: the employee details file, EI
  amendments, filing straight to IRD's gateway, and fields for things
  Tohyee doesn't pay yet (child support, ESS: always 0). Since P12 the
  lump sum indicator, the finish date of a final pay and redundancy (not
  liable for the ACC earners' levy) are filled in. No file has been
  through myIR's checker yet.
- **Farm benchmarks by farm** (Farm › Benchmarks, FR1-FR8, tenant migration 0182, not yet reviewed): as is common practice with tracking
  categories, a chosen tracking category carries the farm and each farm is
  linked to a value. The year's gross farm revenue, working expenses and
  operating surplus are split by farm, with **Not allocated** shown (never
  spread) and a total that is the organisation's benchmarks. Each farm's
  own hectares, cows, stock units and milk solids are entered for the year,
  and its per-unit amounts use only those. Shared costs and charges
  between farms are moved with journals. Needs Advanced features on.
- **Farms each member works on** (People and roles, FMA1-FMA8, tenant migration 0183, assigned farms only"):
  with two or more farms, viewers, bookkeepers and report viewers see and
  record only for their farms (or all farms if chosen); owners and admins
  see every farm. Not assigned yet means no farms, with a warning on the
  screen. Enforced on the server for every farming route, Home's farm
  cards, the shared farm calendar, farm apps and AI tools; the farm
  notebook and Analytics' farm tables need all farms.
- **Farms and paddocks** (Farm menu, tenant migration 0133): an optional module, part of Accounting, turned on in
  Settings, Modules. **Farms** hold **paddocks**. The farm selector supports
  multiple properties within one organisation. Maps, soil, pasture and
  fertiliser share the selected farm in the current browser tab, separately
  for each user and organisation. With multiple farms and no saved choice,
  the user chooses before working; an unavailable saved or linked farm never
  silently falls back to another one, and the page says so. With one farm
  there's no selector. Links can open a farm (`?farm=`); Home's pasture,
  catch-up and fertiliser lines use them. Boundary imports
  show their destination farm in the preview and import button, and an
  archived farm can't be imported into. Farm Home remains an all-farms overview:
  money, livestock and performance are organisation-wide, not separate books
  or farm profitability reports. **All farms compared** (Farm menu, and from the farm selector, PF9): each active farm's
  area, pasture cover with its reading dates and freshness, paddocks
  missing readings, and latest fertiliser plan, with links to that farm's
  records, and a total row worked from every paddock (not an average of
  averages). No money figures. A paddock's identity
  doesn't depend on its name, and its **effective area** (what plans use,
  FB1) sits beside its **mapped area**. The mapped area is worked out from
  its boundary, geodesically on WGS84 with GeographicLib, with no PostGIS.
  Boundaries are versioned GeoJSON; the newest is current and earlier ones
  are kept. **Splits and merges** retire the old paddocks on a date and link
  the new ones to them, so history keeps its own areas (FB7); a retired
  name can be used again. **Importing** a GeoJSON file shows a preview first:
  paddocks are matched by name; new names add paddocks; a changed shape
  adds a boundary version; shapes that cross themselves, aren't closed or
  are in NZTM metres are skipped with the reason. The same file can't be
  imported twice. The **map** draws the paddock outlines to scale, north
  up. With an organisation's own free **LINZ Basemaps key**, **aerial
  photos** show under the outlines. An owner or
  admin adds it in three steps on the farm **Map** (All settings › **Aerial photos for farm maps** opens it there; also on Farms and paddocks): open LINZ Basemaps, copy its API Key box,
  paste it. Tohyee checks it straight away by loading one photo in the
  browser and says "Aerial photos are on" or what went wrong. Tohyee keeps
  the day the key was saved; from day 80 of a standard key's 90 owners and
  admins are reminded on Farm Home. When photos stop
  loading, the map says so and shows the same three steps. Without a key,
  maps show the outlines on a plain background with "Add aerial photos
  (free, 1 minute)". The browser loads photos straight from LINZ, with
  LINZ's attribution; Tohyee's server never keeps them, and fetches one
  only when a person's own AI asks to look at a place (LZ6). Phones
  keep each farm's area (zoom 14-18, capped) for use without a signal (see
  docs/MOBILE-APP.md). Photos can be switched off on the map. In **Analytics**, while Farming is on, the books copy
  also carries these tables, row for row as recorded:
  - `tohyee_farm_paddocks` (with each one's current boundary as GeoJSON)
  - `tohyee_farm_fertiliser_products`
  - `tohyee_farm_fertiliser_plan_lines` (every version)
  - `tohyee_farm_fertiliser_applications`
  - `tohyee_farm_fertiliser_bill_links` (bill id and line, to join
    `tohyee_bill_lines`)
  - `tohyee_farm_soil_results`

  Tapping a paddock shows its soil tests and fertiliser applications.
  **Drawing**: a paddock is drawn on the map by tapping its
  corners, or redrawn from its panel, with pan, zoom and "My location".
  Outlines that cross themselves are refused, and overlaps with other
  paddocks are warned about. **Importing** also reads KML and KMZ (Google
  Earth) and zipped shapefiles. Shapes in NZTM2000 are converted, and
  other projections are refused with a plain message.
- **Co-op shares** (Farm, Co-op shares, tenant migration 0172, examples CSR1-CSR10, not yet reviewed). A register of
  the farm's shares in co-ops (Fonterra, Ballance, Ravensdown, Silver Fern
  Farms and the like), one line per co-op and share class.
  - **What's kept:** each movement (brought forward, bought, issued
    without payment, sold or surrendered, adjustment) with its date,
    quantity, value and source statement; and each dividend (with
    imputation credits), rebate and retention, kept apart from the shares
    and from each other.
  - **The register for a year:** each holding's opening quantity and
    value, the year's movements, the closing quantity and value, and the
    year's dividends, rebates and retentions. A holding can never go below
    no shares or no value.
  - **Statements:** the co-op's statements are files on the holding, and
    each entry names its statement, its file, or both.
  - **Year-end pack:** the register and the year's statements go in it.
  - **Not built:** ledger links or proposed postings, a Fonterra share
    standard calculator, and share valuation.
- **Soil tests** (Farm, Soil tests, tenant migration 0136).
  - **What's kept:** each test is a sample on a paddock and date, with
    the lab, lab reference and depth. Results are kept as the lab
    reported them, units included and "<0.5" kept as written, with no
    conversions and no judgement of high or low.
  - **Importing:** a lab's CSV or Excel (.xlsx) file. The preview shows
    how each column was matched (paddock or sample name, date, lab
    reference, depth, or a result with its unit), and any of it can be
    changed before importing. The same file can't be imported twice.
  - **Entering by hand:** a test can be typed in instead.
  - **Lab reports:** the report is attached to the test as a file.
  - **Summary:** each current paddock's latest results and how long ago
    they were taken, with paddocks never tested flagged.
  - **Analytics:** results are copied as `tohyee_farm_soil_results`.
- **Fertiliser plans** (Farm, Fertiliser plans, FB1-FB8 approved by the owner, tenant migration 0134). Turning Farming on adds **6310
  Fertiliser and lime** and **6320 Fertiliser spreading**, unless those
  codes are already used.
  - **Products** record N, P, K and S as percentages by weight.
  - **Plans** are budgets and post nothing. A plan lists paddock, product,
    kg/ha, treated hectares (starting as the effective area) and quoted
    price a tonne, plus a spreading quote a hectare. Each change is saved as
    a new **version**, and earlier versions are kept.
  - **Bought:** fertiliser is expensed when its bill is approved. Approved
    6310 bill lines are linked to the plan, which posts nothing.
  - **Applied:** applications are entered or **imported** from a CSV
    (Paddock, Product, Date, Tonnes, optionally Treated ha). The import shows
    a preview first, and the same file can't be imported twice. Each
    application is costed at the linked bills' average price. Anything beyond
    what they bought uses the quoted price, marked "quoted", with a warning.
    An application can't be removed while a spreading bill is linked to it.
  - **Spreading:** a 6320 bill line is linked to the applications it
    covered and shared by hectares, for paddock costs only.
  - **Planned against actual** compares, for each product, tonnes planned,
    bought and applied, with cost expensed, applied and not yet applied. For
    each paddock it shows kg N/ha and cost (and cost a hectare).
  - No rates are recommended, and nutrient loss isn't worked out. Tax
    spreading (s EJ 3) is left to the tax return.
- **Rosters** (Payroll, Rosters; RS1-RS4 approved by the owner, tenant migration 0130), like rostering software: **areas** (such as the shop) each with
  a weekly budget, and each week's **shifts** with an unpaid break, costed as
  hours at the employee's hourly rate plus employer KiwiSaver (salaried
  shifts show hours, not cost). **Unavailability** (a weekday every week, or
  dates) is added by the employee under My shifts or by payroll; rostering
  someone then needs a reason. Shifts in booked leave are flagged "on leave"
  and not counted. **Publishing** keeps a copy that employees with a linked
  login see under **My shifts**; later changes are listed until published
  again. **Emailing staff**: publishing can email each
  employee their own shifts for the week, and a later publish emails only
  those whose shifts changed, including anyone taken off. Emails are plain
  text, have no pay figures, and go out through the organisation's own
  email. Anyone not emailed (no address, or email not set up) is listed.
  The weekly budget is typed on the area, not taken from the monthly
  workforce budget. Needs payroll access. Posts
  nothing. **Copy last week** (RS9, following common practice, not yet
  reviewed) copies the week before's shifts a week on at the same local
  times, leaving out and listing anyone unavailable, finished or already
  rostered then.
- **Clocking in** (Payroll, Clock-ins; RS5-RS8 approved by the owner, tenant migration 0131): a **shared device** at the shop is set up by
  someone with payroll access and keeps a key in a cookie; `/clock` on it
  lets staff (login or not) tap their name, type a **PIN** (4-8 digits,
  hashed; five wrong tries lock that person for 15 minutes) and clock in or
  out or start and end a break. Exact minutes, no location. Clocking out puts
  the time on the person's **timesheet** as other work, marked "from
  clock-in"; a submitted or approved week is left alone and the time waits
  under **Needs attention**. A shift not clocked out by midnight needs a
  manager to enter the out time, with a reason, before it reaches the
  timesheet or the person can clock in again. The roster week shows rostered
  against clocked hours and the difference at their rate.
- **Timesheets** (payroll stage P9, TS1-TS11, not yet approved by the owner; tenant migration 0067). Payroll › Timesheets: one
  timesheet per employee per week (Monday to Sunday unless the organisation starts its weeks on another day, TS12) of hours per day, to 2
  decimal places, by R&D activity, Department, project, any combination, or
  "other work" (spread by the default allocation); "Fill from project time"
  suggests rows from the employee's project time. Every entry is stamped by
  the database with who and when, a change replaces the entry (the old one is
  kept) and clearing a cell removes it; entries made more than 14 days after
  the work are flagged "entered late". Employees linked to their login fill
  in and submit their own (viewers can; timesheets show hours, never pay);
  their timesheet approver (bookkeeper or higher), or the login of their
  reports-to manager, or anyone with payroll access approves or rejects with
  a reason, never their own; approval locks the timesheet and only payroll
  access can reopen it, never once an approved pay run used it. Pay runs
  approved afterwards split each employee's costs by the approved hours for
  the days covered and the default allocation for the rest (largest
  remainder, as PE3), keep the shares and the timesheets used, and give an
  hourly employee whose whole period is covered their timesheet hours as
  Ordinary time, with the overtime and allowances agreed in their usual week
  (LTF2; hours that don't match it wait for a person). A week nothing was worked
  in can be submitted and approved with no hours (LTF5); PAYE and the rest are calculated as before. The R&D claim
  counts timesheet shares as time records (the 100% rule stays for the
  allocation's share) and notes timesheets approved after their pay run. Not
  built: leave and overtime from timesheets (since P8 hours on a public
  holiday count as hours worked on it), reallocating a posted pay to a
  late timesheet, copying timesheet hours into project time.
- **Payroll reports** (payroll stage P10, PREP1-PREP8, not yet approved by the owner; no migration). Payroll › Reports, for people with
  payroll access (bookkeeper or higher) only, read-only, by pay date, from
  approved pay runs' stored figures and the shares each used (allocation or
  timesheets), never recalculated: **labour cost** by Department, project,
  R&D activity, pay item or employee with a column per pay item, filtered by
  any of those together (reimbursements on their own line); the **payroll
  summary** (each pay run gross to net, employer KiwiSaver and ESCT, totals
  by pay item); the **reconciliation to the ledger** (each payroll account's
  payroll figure against its ledger movement, with every other journal that
  explains the difference: voided pay runs and payments, manual journals,
  other documents); **headcount and FTE** at a date and by month (usual
  hours ÷ a standard week (saved per organisation, 40.00 unless changed, or typed for one report); usual hours from the employee's
  usual week where they have leave settings, else the pay rate's, and
  salaries without a usual week count 1, marked assumed (PREP9); by Department from the allocation; starters, leavers and who was
  paid); **employee earnings history**; and **PAYE, KiwiSaver and student
  loan** by month, tied to each pay run's employment information file (made
  or not, from the audit log) and IRD payments. Voided pay runs are listed,
  not counted. Each exports as CSV, recorded in the audit log without
  figures or names. (Leave reports are under Payroll › Leave since P8; wage budgets are P11, below.) Not built:
  reports by pay period, a view for people without payroll access.
- **Workforce budgets** (payroll stage P11, WB1-WB7, not yet approved by the owner; tenant migration 0068). Payroll › Workforce
  budget, for people with payroll access (bookkeeper or higher): wages by
  **employee** or **position** (to be hired) and month over 1-24 months,
  salary × FTE ÷ 12 or hourly rate × hours × 52 ÷ 12, whole months from a
  start to an optional end month, **pay rises from a month**, employer
  KiwiSaver at the line's rate (truncated as pay runs do; ESCT adds no
  cost). An employee line copies their pay and KiwiSaver rate when added
  and is split by their cost allocation on the 1st of each month; a
  position has its own % split by Department and project. Each line's
  month is rounded once to the cent and split with the allocation rule, so
  Departments add up. A workforce budget **feeds** chosen budgets (each
  budget fed by at most one): it writes the Ordinary time and KiwiSaver
  employer accounts for all its months, only the shares tagged with a
  Department, Class or Location budget's value, and those amounts are
  read-only on the budget (the database refuses other changes); they're
  rewritten on every save and on **Update budgets**, and the screen says
  when they're out of date (an allocation changed). Taking a budget off
  leaves its amounts as typed amounts. **Budget vs actual for wages** by
  month and Department against P10's labour cost by pay date. Audit events
  without amounts or names. Not built: part months, more than one person
  per position line, overtime, holiday pay and other on-costs, a future
  KiwiSaver minimum rate, following later pay rate changes automatically.
- **Extra pays, back pay and final pays** (payroll stage P12, XP1-XP14, not yet approved by the owner; tenant migration 0069).
  Admins add pay items of the kinds **Extra pay** (bonuses, gratuities,
  lump sums), **Back pay**, **Holiday pay on finishing** (worked out
  outside Tohyee) and **Redundancy**, each to its own account. In a pay
  run, extra pays are taxed under IRD's extra pay rules (payroll
  specification 2026-27 5.11, 5.12): the employee's regular pay in the four
  weeks to the pay date annualised (× 13, or × 12 for a monthly pay; none
  gives $0), plus the extra pay, picks the rate; the ACC earners' levy up to
  its maximum; one truncation to cents. Secondary codes add their low
  threshold; ND and NSW use their flat rate; ME gets no credit on extra
  pays. A final pay with holiday pay on finishing or redundancy uses the
  last 2 paid periods (× 26, 13, 6.5 or 6). Redundancy has no levy and no
  KiwiSaver; student loan is on the whole pay. Back pay: "Add back pay"
  picks a pay rate from the employee's history and adds a line for each
  approved pay period it covers that was paid at less (Ordinary time, and
  overtime at the old rate × its multiplier), never twice. Drafts include
  people finishing in the period (hourly leavers start at 0 hours to fill
  in, or since P8 their usual hours to the finish date); since P8 Tohyee
  works out holiday pay owed on finishing where it keeps the employee's
  leave, and the screen says so where it doesn't. The EI file has the lump sum indicator, the finish date and
  redundancy as not liable for the levy; payslips note extra pays and final
  pays; reports and journals show each new pay item; the R&D claim counts
  bonuses, back pay and holiday pay on finishing. Refused rather than
  guessed: short or mixed four-week windows, fewer than 2 paid periods on
  leaving, an extra pay on a final pay without a termination item,
  termination items on any other pay, CAE and EDW extra pays, redundancy
  for ND and NSW or where the levy's maximum falls inside mixed extra pays,
  a higher rate on request, separate extra-pay pay runs, holiday pay on
  back pay and periods with holiday pay, rates starting part-way through a
  paid period, lower rates, a change of basis, overtime at a typed rate,
  and a salary period that wasn't paid the full salary (XP11b).

- **R&D Tax Incentive register and tagging** (RDTI stage R2; RD1-RD3, RD8, RD9, RD11-RD13 and RD21-RD23 tested, examples not yet approved by the owner): Tax › R&D activities lists each organisation's core and
  supporting activities (project, IR1240's descriptions, income years, New
  Zealand or overseas, and the core activities a supporting one supports).
  Bookkeepers add and change them; admins archive them, never delete them.
  General approvals are entered with IRD's letter attached (required) and
  show "not checked with IRD"; a later change to an approved activity is
  flagged. Files on R&D records are replaced with a new version, never
  deleted. Posted bill, expense claim, spend money and manual journal lines
  are tagged to an activity from the document's page (or Tax › Tagged R&D
  costs) with a share %, an IR1240 category or an ineligible reason, the
  supplementary return flags, goods not used by year end and a contractor's
  own ineligible costs. GST, exchange gains and losses, income and balance
  sheet lines can't be tagged; foreign-currency lines use the document's
  rate. A fixed asset's tax depreciation and Investment Boost are entered
  per income year and split by a usage log of hours, R&D shares rounded down
  to the cent. Everything is stamped by the server with who and when, kept
  in its history, and flagged "entered late" when entered more than 14 days
  after the work. Tagged R&D costs lists what's tagged by activity and
  category for an income year. (Timesheets came with payroll P9.) Not built: criteria and
  methodologies approvals, and purging files after 7 years.

- **R&D claim report** (RDTI stage R3, on branch `claude/rdti-r3-claim-report`, tenant migration 0065; RD3, RD4, RD16-RD20, RD24-RD27 and RD28-RD42 tested, examples not yet approved by the owner): Tax › R&D claim report works out an income year's claim
  from the tags, assets' tax depreciation, overhead rules and approved pay
  runs, for activities with an approval covering the year: the counted
  amounts by activity and category, the 10% overseas limit (rounded down and
  shared across the overseas amounts), the $50,000 minimum after the limit
  (approved research provider expenditure only below it), the $120 million
  maximum, the 15% credit rounded down, and per project the supplementary
  return's figures (categories, of which overseas, internal software,
  commercial production and supporting activity from the year before, and
  the core share). Pay counts from the shares each approved pay run kept:
  from approved timesheets (payroll P9) always, and from the default
  allocation only when it's 100% R&D; other splits are listed as "default
  split, no time record" (pay runs approved before P9 use the allocation
  they used). Each employee's pay only for
  people with payroll access; others see totals. Overhead rules ("% of an
  account" to an activity, with an IR1240 basis and workings attached) are
  set there by bookkeepers, applied when the report runs, changed by adding a
  replacing rule (the earlier figure is shown), and never deleted. What's
  left out is listed with why (no approval, no approved core activity,
  supporting activity before its core activity, feedstock, commercial
  production, goods not used, voided), with ineligible expenditure for the
  return's evaluation questions. Deadlines for a 31 March balance date
  (weekends moved to Monday; public holidays not checked) with reminders 60
  days ahead for owners and admins on the home page. CSV export, which keeps
  the summary figures (never anyone's pay) so later changes show as
  differences. Read-only: it posts nothing, decides nothing is R&D and
  records no "filed" status. Not built: feedstock output values,
  refundability, supporting activity in the following year, other balance
  dates' deadlines, joint ventures.

- **Holidays Act leave** (payroll stage P8, HL1-HL42, not yet approved by the owner; tenant migration 0070; bookkeeper role and payroll access). Built for the Holidays Act 2003 until each
  employee's first pay period starting on or after 6 Aug 2028 (refused
  after that: the Employment Leave Act 2026 comes later). Each employee's
  **usual week** (hours each day, regular overtime and allowances, or hours
  that vary with the agreed week), RDP or ADP with the reason, the
  agreement to pay annual holidays in the usual pay, a part-day sick leave
  agreement, casual or not, and their anniversary day, dated. Drafts get
  the usual pay from the usual week and Tohyee's **leave lines**: annual
  holidays at the greater of ordinary weekly pay and average weekly
  earnings over 12 calendar months (in advance at AWE since the start
  before 12 months, with a warning), sick, bereavement and family
  violence leave ("Special leave") and alternative holidays at relevant or
  average daily pay, public holidays not worked at RDP or ADP and worked
  at time and a half with an alternative holiday, part days, agreed
  **cash-ups** (written request and answer attached, at most 1 week a
  year, an extra pay) and **exchanged alternative holidays**; a final pay
  gets **holiday pay owed on finishing** (untaken weeks, the public
  holidays they'd have covered, the 8%, untaken alternative holidays, which
  the 8% is on too, LTF4). **Unpaid leave** comes off the usual pay; a public
  holiday inside it isn't paid in parental leave or time off, and otherwise
  waits for a decision (LTF1). For hours that vary or were typed by hand, the
  pay run waits until someone checks and saves the pay (tenant migration 0348).
  Monthly salaries with leave or holidays add back to the salary (LTF7).
  Every entry keeps its hours, units and the rate's inputs; balances count
  approved pay runs (voiding gives leave back); approving works leave out
  again and stops if it changed. **Public holidays** 2025-2027 as dated
  data with Employment NZ as the source, moved off weekends per employee;
  for hours that vary Tohyee suggests whether a holiday would otherwise
  have been a working day and the person running pay records it. Unpaid
  leave moves the anniversary unless a written agreement to count it is
  attached. Payroll › Leave: balances, bookings, public holidays and
  decisions, cash-ups, the **leave liability report** by Department with
  the running 8% (posted to the ledger since 2 Oct 2026, below), settings; each employee's
  printable **holiday and leave record** (s 81) with CSV. Refused rather
  than guessed: deducting advance holiday pay over the 8% (IRD's tax treatment not confirmed), back pay over leave, paying holidays before they're taken, and the
  section's own list (closedowns, transfers, being on call, pay-as-you-go
  8%, board, ACC, more than the minimums).
- **Opening leave balances** (HL43-HL48, tenant migration 0071; payroll access). For someone employed before Tohyee's
  first pay run for them: on the employee's leave, their balances as at the
  end of a pay period (annual weeks and the last entitlement date, weeks
  cashed up that entitlement year, advance holiday pay, sick and family
  violence days, untaken alternative holidays with the dates they arose)
  and their earlier earnings one row per pay period (gross, the irregular
  part, days worked or on paid leave), with the source and the previous
  payroll's report attached, both required. Tohyee then treats them as its
  own records, so annual holidays, AWE, ADP, the running 8%, the liability
  report and holiday pay on finishing work for them; typed holiday pay up
  to the opening date is covered. Replaceable (the old one kept) until a
  pay run has paid them leave. Refused: casual employees, an opening date
  inside a pay period, gaps or overlaps in the rows, and leave whose
  window starts before the first row.
- **Employees' own leave requests** (HL49-HL51; Payroll › Leave requests, viewers and up, like Timesheets). An employee
  linked to their login asks for leave and sees their annual and sick
  balances in weeks and days; their timesheet approver, reports-to
  manager's login or payroll access approves, which books the leave as the
  approver (the next pay run pays it), or rejects it with a reason; the
  employee changes or withdraws it until then. Days and hours only, never
  pay; family violence leave shows as "Special leave" to approvers.
- **Posting the leave liability** (HL52-HL56, tenant migration 0072; payroll access and the bookkeeper role). Payroll › Leave › Liability: "Post leave liability" at a date
  makes one journal (LEAVELIAB-n) for the change since the last posting
  not voided: the liability report's total (annual holidays entitled to,
  the running 8%, untaken alternative holidays, any expected sick leave
  assessed; never bereavement or family violence leave) by Department, Dr leave expense / Cr employee
  entitlements, or the other way when it falls, tagged with the
  Department, never naming anyone. Leave paid in pay runs still goes to
  wages; the next posting takes the fall. The two accounts are payroll
  settings (Payroll › Pay items, admins); the entitlements account is
  locked while a posting has left a liability in it. Refused: a date
  before the last posting, a locked period, no accounts, a problem on any
  row of the report (named), nothing to post. Only the latest posting is
  voided, with the reversing journal; the ledger won't correct them.
  Audited without figures. Since (2 Oct 2026, HL53,
  HL57-HL61, tenant migration 0073): someone who has finished stays in the
  report until their final pay's pay date, at the holiday pay on finishing
  on it (a problem that blocks posting while the final pay isn't
  approved); the employer KiwiSaver on enrolled employees' leave (gross,
  truncated to cents) is posted as its own pair of lines, "Employer
  KiwiSaver on leave"; and the home page reminds bookkeepers with payroll
  access to post after each month end with approved pay runs. Sick leave
  carried over (HL62, tenant migration 0160): someone with
  payroll access can record the days an employee is expected to take
  beyond their new entitlements, from a date and with a reason (never more
  than their balance; 0 takes it out); they're valued at a usual day's pay
  and posted with the rest. Without one, it's not in (NZ IAS 19 and PBE
  IPSAS 39 paras 16-17). Tohyee doesn't estimate the days.
- **AI: connect your own AI** (core migration 0005). The
  AI page (`/operations/ai`) lets each member make personal access keys for
  the organisation (shown once, stored hashed, at most 10, revocable), each
  with a level: **Look only** (the default), **Make drafts** (also add and
  edit contacts, make and edit draft invoices, bills and journals, add files
  to the bills inbox and make draft bills from them) or
  **Make and post** (also approve invoices and bills, post draft journals
  and record payments) or **Full access** (Owners only, after ticking a warning: also reconcile bank statement lines, up to 100 a call, and make and edit bank rules; examples AIB1-AIB8). The level is
  capped by the person's role (a viewer's key only looks; a Full access key
  whose owner is no longer an Owner works as Make and post). Any key can
  read bank accounts, statement lines with Tohyee's suggestions, bank rules
  and a reconciliation summary. It shows how to connect Claude Desktop (through
  `mcp-remote`), Claude.ai or ChatGPT custom connectors, or any MCP client
  to `/api/mcp`. The AI can look up the organisation's settings, chart of
  accounts, profit and loss, balance sheet, trial balance, aged receivables
  and payables, invoices, bills, contacts, account transactions, draft
  journals, the GST return for a period and the bills inbox (reading each
  file, BI4), in a read-only database
  transaction; writing tools use the same services as the screens, as the
  key's owner, and the history shows "<person> via AI key <name>". It
  **never deletes**: nothing at any level deletes, voids, archives, rolls
  back or refunds anything, except that a Full access key can undo its own
  bank reconciliation within 24 hours, reversing what it posted for the line
  on the line's date (AIB7), and can unreconcile anyone's bank lines after a
  preview, posting and voiding nothing (unmatch_bank_lines). bulk_reconcile works as a durable batch: each action's outcome is
  kept, get_bank_batch reads it after a lost answer, and resume_bank_batch
  carries on after a rate limit or restart without doing anything twice
 . A "Make drafts" key can propose bank coding for a person to
  review (propose_bank_coding); nothing posts until they approve. Full access also makes, edits and approves
  credit notes, quotes, sales and purchase orders and repeating invoices and
  bills, applies credit and records refunds, approves and pays expense
  claims, adds and edits items, accounts, tracking, budgets, fixed assets and
  fixed asset types (create_fixed_asset_type, update_fixed_asset_type), sets
  an asset's tax details and Investment Boost with register_fixed_asset and
  update_fixed_asset (the Income tax page's checks; owners and admins only,
  shown as taxDetails on get_fixed_asset and list_fixed_assets), and runs
  depreciation (AIF1-AIF9); anything an approval rule
  covers still waits for a person. Payroll isn't included. A key stops working
  when it's revoked, its owner leaves the organisation or their login is
  turned off. Not yet tried against each AI app. When what a connection
  may use changes (its level, its owner's role, a new release), the AI app
  is told on its next request (`notifications/tools/list_changed`) and
  get_organisation says the tool list is out of date until the app fetches
  it again; calls are always checked against the level now. An app that ignores this needs its tools refreshed or the
  connection reconnected. Only the tools for modules the organisation has
  on are offered: farm tools need Farming,
  livestock tools Livestock, tracking tools Advanced reporting, and the
  rest of the books Accounting; turning a module on or off changes the
  tool list and the app is told. get_organisation's `toolGroups` says which
  groups are hidden and why, and a call to a hidden tool is refused with
  the reason.
- **Analytics: the books' codes in words**. In the books'
  tables, account types show as the chart of accounts names them (Bank,
  Current liability, Fixed asset, Other income, Revenue ...), account
  classes as Assets, Liabilities, Equity, Income and Expenses, and
  invoice and bill statuses as Approved and Voided: in tiles, tables,
  pivots, chart groups, slicers, filters and the AI's answers. The data
  keeps the code, so filters and saved reports work as before.
- **AI: Analytics reports** (examples AIA1-AIA9, tenant migration 0230). A connected AI lists the Analytics
  tables the person can use (books, CRM, Shopify, Google Analytics, Search
  Console, Meta, files, databases, prepared tables) with their fields and
  saved values (list_analytics_tables), asks one a question as a tile does
  (run_analytics_query), and reads reports with their figures
  (list_analytics_dashboards, get_analytics_dashboard). With Make drafts it
  makes reports (create_analytics_dashboard) and adds, changes and reorders
  tiles (update_analytics_dashboard), with the editor's chart kinds,
  values, filters, dates and formats. Every tile it adds or changes is run
  first; a broken one is refused with the reason and nothing is saved. It
  can't delete a report, take a tile off, share it or touch sources,
  folders, slicers, pages or images. Owners' and admins' AI can also
  refresh a report's sources or named tables (refresh_analytics_sources),
  through the same loads as Refresh now, changing no connection or
  schedule; get_analytics_dashboard shows each source's freshness.
  Offered only while Analytics is on;
  farm tables need every farm. Every report now has **History** (bookkeepers
  and up): each saved version, who saved it, whether it was through an AI,
  and what changed, with "Put this version back". Tested with made-up
  sales; not yet tried with a real AI app.
- **AI: lossless line edits and paged lists**. Reading a document over MCP (get_invoice, get_bill, get_quote,
  get_sales_order, get_purchase_order, the credit notes and repeating
  templates) gives each line a lineId and its item, unit, tracking, custom
  fields and any order link. The edit tools keep a saved line by its lineId
  and change only the fields sent (null clears one; for tracking and custom
  fields, one category or field at a time). A line without a lineId is new;
  a saved line comes off only when named in removeLineIds. An edit that
  leaves out a saved line is refused with nothing changed, saying what the
  line carries. Header-only edits keep the lines as before. Lists
  (invoices, bills, quotes, sales and purchase orders, credit notes,
  overpayments, items, fixed assets, expense claims, contacts, accounts,
  draft journals and the bills inbox) take a cursor and return nextCursor,
  null on the last page; `more` is true only when there is a next page.
  Quotes, sales and purchase orders now give up to 200 a page, as the tools
  said. Tested with made-up documents only.
- **AI: the same shapes everywhere**. Every list tool (list_* and account_transactions) takes
  `cursor` and `limit` and returns `more` and `nextCursor`; list_bank_lines'
  `offset` and list_sales_platform_log's `beforeId` still work for now as
  other names for `cursor`. account_transactions pages its lines (the
  totals still cover them all). list_accounts gives each account's id and
  code, and the tools that ask for one account (account_transactions,
  list_bank_lines, list_mixed_use_lines, the bank coding proposals) take
  accountId or accountCode; a bank tool given another kind of account says
  it isn't a bank or card account instead of answering with nothing.
  profit_and_loss (one column, compared or split by tracking),
  budget_vs_actual and run_custom_report all answer with `columns` and
  `rows`, with the profit and loss screen's labels (Trading income ...
  Operating expenses); the budget vs actual screen now uses the same
  labels. Every `...At` time in an answer is ISO 8601 in UTC. The payout
  matches give a note that's the same on every payout once, in `notes`.
  list_mixed_use_lines with no account lists every bank and card account
  with how it's used.
- **AI: sales platform diagnostics and the connection's access** (532 part 3). get_organisation now says what the
  key or app connection may do now (Look only, Make drafts, Make and post or
  Full access, capped by the person's role), matching the server's
  instructions. Two Look only tools: get_sales_platform_status (per store:
  what syncs, posting and its start date, missing settings, Shopify scopes
  given against needed, links made, records not brought in by reason such
  as a missing SKU, and how fresh the last sync is) and
  list_sales_platform_log (the sync log, paged and filtered by action,
  record kind, outcome or record, with a reason on each skip or failure).
  They only read and never show credentials, tokens or webhook addresses.
  Tested on made-up stores and log lines, not a real Shopify store.
- **AI apps connect by signing in** (core migration 0018). Claude.ai, ChatGPT and other cloud AI connect by pasting
  one address (the MCP address on the remote access address) and signing in
  to Tohyee (password with two-step, or Google), as the MCP authorisation
  specification expects (OAuth 2.1), instead of pasting a key. A consent
  screen shows the app's name (with a warning that any app can claim any
  name), the address it sends you back to, and lets the person choose the
  organisation and level (the role ceiling applies; Full access for Owners
  only, after ticking the warning). A connection is listed on the AI page
  (name, where it sends you back to, level, connected, last used) and can be
  disconnected; its actions show in history as the person "via AI app
  <name>". It ends when disconnected, when the person is removed or their
  login is turned off, when their password or two-step is reset, or after 60
  days unused. Owner-private mail stays off for a connection unless the
  Owner turns it on in My mail (Look only only). Only through https remote
  access; with it off the page says so and keys still work. Keys stay for
  Claude Desktop and other apps that need them. The AI page now leads with
  "Connect your AI", then Connected apps and Keys; the Claude Desktop
  setup, headers and protocol, and the "what it can do" list fold away.
  Built from the specification and the AI services' published docs; **not
  yet tried with real Claude.ai or ChatGPT**.
- **One AI app sign-in for several organisations** (core migration 0032).
  People set an AI app up once: Claude.ai won't add the same address twice,
  so a second organisation couldn't be connected before. The consent screen
  now ticks the organisations the app may use, each at its own level (the
  same checks as before for each). In each chat the app chooses one with
  `use_organisation` (`list_organisations` lists them); every other tool
  works on that organisation's books at its level until it switches, and
  each answer ends with which organisation it was for. Until it has chosen,
  nothing else works, so a new chat or a server restart never carries on in
  the wrong books (the owner's choices, 2 Dec 2026: switch per chat, tick at
  sign-in and add later, must pick first). An organisation's AI page offers
  "Add these books to an app you've connected" for the person's other
  sign-ins, at a level they choose, without reconnecting; Disconnect there
  takes just that organisation out. A sign-in with one organisation works
  exactly as before (no switching tools). Signing the app out, or a reused
  refresh token, ends it in every organisation. **Not yet tried with real
  Claude.ai**: it needs the app to send its MCP session id back, as the
  specification says it must.
- **AI agent accounts** (core migration 0033; examples AGT1-AGT14; issue
  #222). An AI no longer works as the person who connected it. Each key and
  each AI app sign-in works as an agent account of its own that belongs to
  that person: its own name ("Claude (AI agent of Wiremu Kelly)") and
  address-shaped label (the person's address with "+claude"), no way to sign
  in, and nothing emailed to it. It's a member of the organisation with its
  own role (People and roles shows "AI agent"), never working above its
  person's role, and what it does is in history under its own name. The AI
  page lists "Agent accounts" (rename, pause and turn on, or security lockdown
  which permanently revokes its credentials in every organisation), keys and the sign-in screen
  choose which agent account ("Works as"), and anything made before still
  works as the person until "Give it its own account" is pressed. Their
  private mail (with the scope) and their farms follow the person; where
  nobody approves their own work, the two count as one. **Not yet tried
  with real Claude.ai or ChatGPT.**
- **PowerPoint add-in for Analytics** (core migration 0019; docs/POWERPOINT-ADDIN.md). A content add-in, like Power
  BI's: a live, interactive Analytics report page (or one tile) on a slide,
  with its dates and slicers, click-to-filter, drill-down, tooltips and page
  tabs, while editing and in the slide show. Everyone viewing the slide
  signs in to Tohyee themselves (password and two-step, or Google, in Office's sign-in window; the OAuth, with its own read-only audience) and sees only what they can see in Analytics (a report viewer
  only reports shared with them). Someone who can't sign in sees the
  picture saved the last time someone signed in looked at it, with "Sign
  in to see live data". What the slide shows (organisation, report, page or
  tile, filters pane on or off, keep a picture) is saved in the
  presentation; tokens never are. Slide toolbar: Refresh, Show/Hide
  filters, Open in Tohyee, Change, Sign out. It only reads: no editing,
  sharing, pinning or exports, never a typed question. Settings › PowerPoint
  add-in (admins) downloads the manifest and explains installing it for
  yourself (Upload My Add-in) or for everyone (Microsoft 365 Integrated
  apps); only with https remote access. Sign-ins are listed under Your
  account › Connected apps and can be signed out. **Not yet tried in real
  PowerPoint** (Windows, Mac or web): built from Microsoft's docs and tested
  in Chromium with Office.js stubbed.
- **Draft manual journals** (examples MJD1-MJD9, tenant migration 0081), as is common's: "Save as draft" beside "Post journal", and a
  Draft journals list on the journal page to edit, post or delete them. A
  draft is checked like a journal when saved but posts nothing; posting it
  posts one manual journal through the usual checks and links it, and a
  posted draft can't change.
- **Analytics, step 1: A module
  switched on per organisation, with its own app at `/analytics`. A server
  admin chooses each organisation's folder on the server (server settings ›
  Analytics folders, or `analytics folder` on the command line). Admins set
  up a CSV or Excel (`.xlsx`) file from it: for Excel, Tohyee shows the sheet
  names and previews the selected sheet (first by default); it shows the
  headings, its guess at each type and the first values, and they confirm each
  column (money loads as exact decimals). An Excel source loads one sheet,
  stored on the source; dates and formula results load as Excel shows them
  and numbers as written (0.1 + 0.2 loads as 0.30). Excel files are streamed
  and capped at 50 MB with ZIP-bomb checks; old `.xls`, `.xlsm`, workbooks
  with macros and password-protected files are refused with a reason. Each organisation's loaded data is one DuckDB file in
  `TOHYEE_ANALYTICS_DIR`; a load swaps the table in only when it succeeds.
  Sources reload nightly after 04:00 and on demand, and every load is
  recorded. Tested with a made-up 1M-row CSV (about a second to load).
- **Analytics, step 3: dashboards** (tenant migration 0083). Dashboards at
  `/analytics` (data sources moved to `/analytics/sources`). Each tile asks
  one question of a loaded table: group by a column (dates by day, week,
  month, quarter or year), one to six values (total, average, smallest,
  largest, count, count of different values; a total can multiply two
  columns, e.g. quantity x unit price), optional "and last year", filters,
  order and top N. Shown as columns, bars, line, area, columns and line,
  pie, donut, a key figure or a table (ECharts, from PR , with the checked series colours `--chart-1` to `--chart-8`; every chart in Tohyee shares one theme, `src/lib/charts/theme.ts`). A dashboard has a date
  range and slicers (tick boxes) that apply to every tile. Totals stay
  exact (DuckDB decimals, shown from their text); column and value names
  are checked against the table and typed values go in as parameters.
  Negative money shows as -$27.00, and a value's label follows its column
  and calculation until someone types their own. Sources
  and columns have plain names grouped by source (the real name in a
  tooltip), Yes/No columns show Yes and No, and Dates offers presets from
  This month to This financial year (from the balance date) and All time,
  which a dashboard can keep so it moves with the calendar.
  Tile filters also have is one of / is not one of (ticked from the
  column's values), is blank / is not blank, between, in the last N days
  or months, this or last financial year, and "or" groups.
  Bookkeepers and up make dashboards; everyone in the organisation can see
  them. Tried with the made-up 1M-row CSV: a five-tile dashboard opens in
  about 3 seconds. Analytics also copies Tohyee's books and CRM, shares
  dashboards with report viewers and supports shaping.
  Pivot tiles have one to five row fields, an optional column field and
  exact sum/count/average/minimum/maximum values, with date groups by month,
  quarter or year. DuckDB returns the cells and subtotals without sending raw
  source rows to the browser; results above 2,000 cells ask for more filtering
  or grouping. Subtotals and totals are worked out by DuckDB, so they equal
  their rows exactly. Cells drill into up to 500 matching rows showing only
  the tile's own fields. Shared report viewers can see, drill and export only
  saved pivots on dashboards shared with them. The read-only grid is an
  accessible HTML table; CSV and Excel exports use the standard report
  export.

- **Analytics: database sources** (tenant migration 0166). Under Analytics › Data sources › Add data source, admins and owners
  can connect a **Microsoft SQL Server**, **PostgreSQL** or **MySQL**
  database: server, port (or SQL Server instance), database, user, password
  and encryption (none, encrypted without checking the certificate, i.e.
  SQL Server's "trust server certificate", or encrypted and checked). The
  connection is tested before it's saved; the password is encrypted with
  the server's key and never shown again, and changing the server, database
  or user needs it typed again. Then pick a table or view, or write one
  SELECT query, preview its columns and first 20 rows, confirm each
  column's type (exact decimals load as Money or Number, dates, date-times
  in local time, yes/no; binary data isn't loaded), and load it into the
  organisation's own analytics copy. Database sources reload nightly after
  04:00 and on demand, with the same load history as files, and don't need
  an analytics folder. Tohyee only reads: typed queries must be a single
  SELECT and are checked; PostgreSQL and MySQL queries run in read-only
  transactions; every query has a time limit (30 seconds for a preview, 10
  minutes for a load, `TOHYEE_ANALYTICS_DATABASE_SECONDS`), and a source
  has a row limit (1,000,000 by default, up to 5,000,000) past which the
  load fails rather than loading part of the data. The screens recommend a
  read-only database user. Tohyee's own databases can't be connected to.
  PostgreSQL is tested against a real server; **MySQL and SQL Server are
  only tested with stand-in drivers and haven't been tried against a real
  server yet.**
- **Analytics: calculated values, saved values and templates** (examples BM1-BM4, tenant migration 0165). A chart can add a
  calculated value, a formula over its other values such as
  `[Sales] - [Costs]` or `[Sales] / [Units]`, worked out in exact decimals.
  Any value can be saved on its data source for other charts, and the books
  copy has built-in values: Sales, Cost of sales, Gross profit, Gross
  margin %, Other income, Operating expenses, Net profit, Accounts
  receivable, Accounts payable, Cash in bank and Days to get paid. A new
  report can start from a template: Business overview, Sales & customers,
  Profit & loss, CRM pipeline or Farm.
- **Analytics: Google Analytics for websites** (examples GA1-GA8, tenant migration 0167). In Data sources › Add data
  source › Google Analytics, an admin signs in with Google (the
  organisation's Google app from Settings › Email, read-only Analytics
  access), chooses a GA4 property, and Tohyee loads five daily tables:
  website by day (visitors, new visitors, sessions, engaged sessions, page
  views, engagement rate, key events, revenue), traffic sources (channel,
  source, medium), pages, countries and devices. 13 months of history by
  default (1 to 60), nightly and by Refresh now, in the load history.
  Google's quota limits, a disabled API and an expired sign-in each get a
  plain message, and a failed load keeps the last copy. Disconnect deletes
  the sign-in and the loaded tables. A **Website** report template puts
  visitors, sessions, top pages, channels and devices beside invoiced
  sales. Setting up: in the Google app's Cloud project, enable the Google
  Analytics Data API and Admin API, add the `analytics.readonly` scope to
  the consent screen and `/api/analytics/google/callback` to the redirect
  URIs; while the app is in Testing, Google ends sign-ins after 7 days.
  Tested with canned Google responses only, not a real GA4 property.
- **Analytics: Google Search Console for websites** (examples GSC1-GSC9, tenant migration 0210). In Data sources ›
  Add data source › Google Search Console, an admin signs in with Google
  (the same Google app and return address as Google Analytics, asking only
  to read Search Console), chooses one verified property (a whole domain
  or a URL prefix) and a search type (web by default), and Tohyee loads
  five daily tables: website search by day, search queries, pages,
  countries and devices, each with clicks, impressions, click rate and
  average position (explained in plain words). The first load goes back
  16 months, as far as Google keeps; after that each load (nightly, or
  Refresh now) fetches only new days and the newest days again, which are
  marked "may still change" because Google is 2-3 days behind and still
  counting them; a report's freshness line says from which day. Google's
  limits are waited out and retried; if they last, the whole days already
  read are kept and the next load carries on. Disconnecting deletes the
  sign-in and the tables. A **Website search** report template shows
  clicks and impressions over time, top searches and pages, searches shown
  a lot but rarely clicked, countries and devices. A help page explains
  adding and verifying a site in Search Console (DNS for a domain, or the
  meta tag in a Shopify theme's `theme.liquid`), submitting Shopify's
  `/sitemap.xml`, and why a new property has no data for a few days. In
  Google Cloud, enable the Google Search Console API and add the
  `webmasters.readonly` scope. Tested with a fake Google only; it hasn't
  been tried with a real Search Console property.
- **Analytics: Meta (Facebook and Instagram)** (examples META1-META10, tenant migration 0211). In Data
  sources › Add data source › Meta, an admin first follows **Set up Meta**,
  a guided page: make a free Meta app (type Business), add Facebook Login
  for Business and Instagram (API setup with Facebook login), paste the
  exact return address it shows, and save the App ID and secret (stored
  encrypted). Development mode is fine for your own Page and Instagram:
  no Meta review. **Check setup** asks Meta about each part and says what
  to fix, including making Instagram a professional account linked to the
  Page. Then **Connect Meta** asks only for read permissions (ads only if
  ticked), the admin picks the Page (its Instagram comes with it) and
  optionally an ad account, and Tohyee loads six tables: Page by day
  (followers, new and lost, views, reach, engagements), Page posts,
  Instagram by day (reach, views, accounts engaged, interactions, likes,
  comments, saves, shares, profile link taps, follows, unfollows),
  Instagram follower totals (from the first load), Instagram posts and
  reels, and ads by campaign and day in the ad account's currency (spend
  exact to the cent, impressions, reach, clicks, link clicks, results).
  Only metrics Meta lists now are used: Instagram impressions became
  views. The first load goes back as far as Meta keeps (2 years for the
  Page and posts, 90 days for Instagram, 13 months of ads); after that
  only new days and the last two again (marked "may still change"), posts
  from the last 28 days, and ads from the last 7. Meta's limits are waited
  out, and when Meta says to wait longer Tohyee stops and carries on next
  time. When Meta ends the sign-in (a password change, about 60 days, the
  app removed) loading stops with a plain warning and one Connect again
  button that keeps everything. A **Social media** report template shows
  followers over time, reach and engagement by week, top posts and, with
  ads, spend against clicks. Read-only; tested with a fake Meta only, not
  yet tried with a real Meta account.
- **Analytics: safe report editing** (tenant migration 0178). While a report is being edited, every change (adding,
  changing, moving, duplicating or removing tiles, pasting a format, the
  theme, dates, slicers, name and description) goes into a draft that only
  **Save** or **Save and view** saves; viewers keep seeing the report as
  last saved. The toolbar says whether everything is saved. **Undo** and
  **Redo** (also Ctrl+Z and Ctrl+Shift+Z or Ctrl+Y) step back and forward
  through this session's changes, each named ("Undo remove Sales"), and
  **Discard changes** goes back to the saved report (and can itself be
  undone). Closing the tab or following a link with unsaved changes asks
  first. Every saved report has a version: a save from an older version
  (someone else saved in the meantime) is refused, saying who saved and
  when, and offers **Save mine as a copy** or **Reload the saved report**;
  a refused or failed save keeps the draft.
- **Analytics: values that say what they mean** (examples MD1-MD6). Each value in the chart editor has "What it
  means": what a row is, how it's added up, its unit, movement or balance,
  its date, blanks and zero, and totals. A table's totals row works
  calculated values and averages out from the totals (10/100 and 90/300
  total 25%). Amounts in different currencies are never added together
  (blank, with a note, where they'd mix). A value can be a balance recorded
  on each date, using the latest in each period rather than adding dates
  up. A shaped table's Merge is refused when it would repeat rows or
  numbers, and the preview says how many rows had no match.
- **Analytics: quick calculations** (examples QC1-QC8). Each value on a grouped chart or table has **Show as**: running
  total, % of total, % of row or of column (with a second grouping or in a
  pivot), rank, difference or % change from the previous period, or a
  moving average. They're worked out over every group the filters leave
  (before Top N), shares of the value worked out again for the whole, with
  missing periods blank rather than 0; "What it means" says what each is of.
- **Analytics: year to date and last year** (examples TI1-TI5). Each value with a date has **Over**: financial year
  to date, financial quarter to date, month to date or the last 12 months,
  by the organisation's balance date. A key figure or a table by account
  shows it to the To date, with "and last year" the same dates a year
  before (29 February becomes 28 February); a chart by month shows each
  month's year to date, starting again each financial year.
- **Analytics: calculated fields on a data source** (tenant migration 0184, examples CF1-CF6). Under a chart's
  data source, **Calculated fields on this data source** adds a formula
  worked out on each row (IF, CASE, comparisons, text and date functions,
  financial year and quarter, arithmetic), saved on the table for every
  report. Its kind is checked before it's saved; changing one changes every
  report using it, and removing or renaming one in use is refused.
- **Analytics: what-if parameters and switches**. A report can have sliders (Parameter settings in edit mode) whose
  number formulas use as @name, e.g. `[Sales] * (1 + @growth)`. A tile can
  let the reader show one of its values at a time, or group it by other
  fields its author chose (Interactions tab). Only the report's own steps
  and choices are accepted from readers.
- **Analytics: related tables** (tenant migration 0185, examples RL1-RL5). Under a chart's data source, **Related
  tables** relates each row of the chart's table to one row of another
  (invoice lines to their contact or item), so its fields can be used as
  `customer.region` and the like. It's checked on the data each time:
  a table with two rows for one match is refused (amounts would count
  twice), a related table's numbers aren't added up, and rows with no match
  are counted in a note. Blending isn't built.
- **Analytics: field settings** (examples FS1-FS3). Under a chart's data source, **Field settings** sorts a field
  by another column (month names by month number), says how it's added up
  when chosen, gives it a default number format, and puts it in a folder
  with a description in the field list.
- **Analytics: one access check for every output**.
  The access contract in [ANALYTICS-STUDIO.md](ANALYTICS-STUDIO.md) lists how
  figures, tooltips, totals, drill-through rows, slicer values, CSV and
  Excel, pinned tiles and addresses all use the same server-side check. A
  report viewer's slicer now lists only values in the rows the report's
  tiles read, not the whole column.
- **Analytics: how fresh a report is**. Under a
  report's dates, each source says when it was last refreshed and the
  latest date in its data; a failed refresh shows as a warning that the
  report still has the last good data, and sources refreshed at different
  times are pointed out.
- **Analytics: dashboard layout**. Tiles can be a
  quarter, a third, a half, two-thirds or the full width of a row, and
  charts Small, Medium or Large. In edit mode, tiles can be dragged into
  place (the arrows still work from the keyboard), duplicated, or clicked
  to open, and **+ Add text** adds a heading with notes to split a
  dashboard into sections (**+ Add item** adds an image, shape or button). Up to 40 tiles.
- **Analytics: more Prepare data steps**. Analytics › Prepare data has ten more steps, named as in Power
  Query: Pivot column, Unpivot other columns, Fill down or up, Replace
  values, Remove duplicates (choosing the columns that make a duplicate),
  Conditional column (if, else if, otherwise), Date parts (year, quarter,
  month, month name, ISO week, day, day of the week, day name, and the
  financial year and its quarter from the organisation's balance date),
  Sort rows, Index column and Custom column (a formula over number
  columns, worked out exactly). The new steps have forms (the older ones
  still edit as settings), each step shows the rows after it and the
  change from the step before, and steps can still be moved, edited and
  removed. Existing shaped tables build as before.
- **Analytics: zoom on time charts**. Column,
  line and area charts can have a zoom slider along the bottom axis
  (Interactions tab), with the mouse wheel or a pinch too.
- **Analytics: bookmarks and page buttons**.
  A report can keep bookmarks (a page, dates, slicer choices and hidden
  tiles), opened from the Bookmarks row or a button. Buttons can go to a
  page, open a bookmark, go back, or reset to the report's default.
- **Analytics: slicer styles, page filters and a tile's own dates**. Slicers can be tick boxes, search and tick,
  a drop-down, buttons, a number range, a date range, relative dates or two
  levels (e.g. region then town), in three sizes, on every page or chosen
  pages; number and date columns can be slicers. A page can have its own
  filters (Page settings › Filters on this page), and a chart can keep its
  own dates (Dates for this chart), noted under its title.
- **Analytics: clicks, drill-down and drill-through**. Clicking a group on a chart or table (or choosing it
  from the chart's **Choose a group** list) filters the page's other tiles,
  or highlights the group on tiles grouped the same way; each tile's
  Interactions tab sets Filter, Highlight or No change for each other tile.
  Charts can drill down by financial year, quarter, month and day (or
  calendar years, or other fields), with **Drill down on click**, **↑ Up**
  and **Next level for all**. A page marked as a drill-through page opens
  filtered to a chosen group, with **← Back**. A bar above the tiles shows
  what the page is filtered by, with Clear and **Reset to default**. None of
  this can show a report viewer anything the report's tiles don't.
- **Analytics: report pages**. A report can
  have up to 12 pages, shown as tabs under its dates. In edit mode, **+ Add
  page** and **Page settings** (name, width, background, hide from the
  tabs, move earlier or later, remove). Links can open a page (`?page=`).
  Reports without pages look as they always have.
- **Analytics: a simpler chart panel**. The
  selected chart's panel has **Data**, **Style** and **Interactions** tabs,
  showing only the settings that apply to its chart type. Each Style
  section and each value's number format says whether it's **changed on
  this chart**, comes from **this report's default** for the chart type, or
  from **the theme**, with a **Reset** for just that setting (or for the
  default). Specialist chart types are under **More chart types…**, and
  reference lines, trend lines and projections, colour rules, gridline
  styles and log scales under **Show advanced settings** (shown anyway
  when a chart uses them). In edit mode, tiles can be chosen (**Select**)
  and given the **same width** or **same height**, made to **share a row**
  (two halves, three thirds or four quarters) or have their **heights lined
  up** across a row, all from the keyboard.
- **Analytics: New Zealand maps**. A
  **filled map** colours New Zealand's regions or districts and cities by a
  value, e.g. sales by region; names are matched however they're spelt
  (macrons, "Region", "District" and so on), and names that aren't on the
  map are listed under it. A **map with points** puts a dot at each
  latitude and longitude, sized by a third value if you like. The
  boundaries come with Tohyee (Stats NZ, CC BY 4.0), so no outside map
  service is used.
- **Analytics: text and headings changed beside the report**. **Edit text** on a text box (or clicking it) opens a
  small editor beside the report, which stays in view, and the box shows
  each change as a draft as it's typed. Labelled buttons do bold, italic,
  links and lists, with a text size, alignment and **Text colour** (the
  theme's colours, any other colour, and Reset to theme), on the chosen
  words or the whole box. Clicking a chart's heading changes its words
  and colour the same way, without touching the chart's data. **Save**
  saves the report; **Cancel** drops the draft, and a new box that's
  cancelled is never added. Leaving with unsaved text asks: Save and
  leave, Discard and leave, or Keep editing. **Discard and view** leaves
  editing without saving.
- **Analytics: a profit and loss follows the page's dropdown**. Add a dropdown (slicer) on a tracking category, such as
  Location, and a draft profit and loss on the page shows just the chosen
  values and everything under them, as Reports' own tracking filter does.
  A dropdown on **Salesperson** does the same for a
  salesperson's invoices and credit notes; costs with no salesperson are
  left out. Published reports, reports already filtered in Reports, and
  balance sheets stay as they are, and say so.
- **Analytics: text, images, shapes and buttons**. **+ Add text** and **+ Add item** add these to a report.
  **Text** can use **bold**, *italic*, links, lists and values from the
  data, e.g. "Sales this month: {Sales}", worked out over the report's
  dates and slicers; whatever is typed always shows as text, and only web
  and email links become links. An **image** (JPG or PNG, up to 5 MB) is
  stored with the report and only people who can see the report can see
  it. A **shape or line** (rectangle, rounded, circle, line or arrow) uses
  the report's theme colours unless others are chosen. A **button** resets
  the report's filters; going to another page and opening a bookmark will
  come with report pages and bookmarks.
- **Analytics: pivot table (matrix) improvements**. A pivot can have up to three column fields nested inside each
  other (e.g. year, then channel), with a total for each outer column; rows
  can be laid out stepped (one indented column, each group's total as its
  heading, as is common' matrix) or a column per field as before; each
  group opens and closes (+ / −, with Open all and Close all), and the
  report can choose how many levels are open to start with. Clicking a
  cell under nested columns opens that cell's rows, and exports name each
  column by its whole path.
- **Analytics: small multiples**. A column,
  bar or line chart can show "One small chart for each" value of a second
  field, e.g. a chart per region: every small chart has the same groups
  along the axis and the same value scale, one legend above them all, and
  up to 6 charts (2 to 12 can be chosen). Past that the smaller ones are
  added together exactly as "Other" when the values are totals or counts;
  averages and other values that can't be added are left out, and the
  card says so. Pinned tiles show up to four.
- **Analytics: treemap, heat map, calendar heat map and Sankey**. A **treemap** shows each group as a box sized by
  its total, optionally split into a second grouping ("Inside each box"),
  groups in the theme's colours in order. A **heat map** puts the groups
  across and a second grouping down, each cell coloured on one blue scale
  (or orange-grey-blue when amounts are both sides of zero), with the
  scale under it. A **calendar heat map** colours each day of up to the
  three latest years with data. A **Sankey** diagram shows each group
  flowing to the values of a second grouping ("Flows to"), widths by
  total. Totals are added exactly; treemaps and Sankeys leave out amounts
  of zero or less, which have no size.
- **Analytics: scatter and bubble, histogram and box plot**. A **scatter** chart puts each group at its first
  value across and its second up; a third value makes it a **bubble**
  chart (bubble area in proportion), with an optional straight trend line
  and names by the dots. A **histogram** counts how many groups' value
  falls in each range: bins chosen automatically (round widths), by number
  or by width, worked out exactly so a value on an edge is always in the
  bin it starts. A **box plot** shows the spread of a value: quartiles as
  a spreadsheet's QUARTILE.INC, whiskers to 1.5 box heights and dots
  beyond. With "Each box is made of" (a second grouping, e.g. boxes by
  region made of their customers' totals) there's a box per group;
  without it, one box of every group's value.
- **Analytics: waterfall, funnel, gauge and bullet chart**. New chart types in the chart editor. A **waterfall**
  (a P&L bridge) moves a running total up and down group by group, added
  exactly in decimals, and ends with a total bar (named as you like, or
  left off), with rises, falls and the total in their own colours and thin
  lines joining the bars. A **funnel** draws its stages in the tile's
  order with each stage's share of the first stage or the one before. A
  **gauge** shows one total on a dial from 0 (or a chosen minimum) to a
  chosen maximum, or twice the value, with a target from a second value or
  a typed number. A **bullet chart** shows each group's value as a thin
  bar over grey bands at percentages of its target (60% and 80% unless
  changed), with the target as an upright line. All four use the report's
  theme and the Format panel: number formats, data labels, colours (any
  hex, per group, colour rules), axes and gridlines where they have them,
  tooltips, the card and title. Copying a format or a chart type default
  leaves out a gauge's range and the targets.
- **Analytics: key figure formatting**. Under
  Key figure › Number style: the number's size (small to extra large, or
  exact pixels), colour, alignment, weight and the value's name above or
  below; colour by rules on the value (e.g. green at 1,000 or more) or by
  the comparison (green for good news, red if not); an arrow or dot by the
  number; the trend as a line, area or columns in any colour; and every
  value as its own number in one card.
- **Analytics: richer key figures**. A key
  figure can compare with the previous period (the same length before the
  dashboard's dates), the same period last year or a target, showing the
  change as an amount and a percentage with an arrow, Up or Down, and green
  or red ("Down is good" for costs). An optional trend by month sits under
  the number, and the number has its own format with words before or
  after it. Pinned key figures show the same.
- **Analytics: conditional formatting and table styles**. Tables and pivots can colour each value's cells (background
  or text) by a two- or three-colour scale, rules (e.g. red below zero) or a
  field holding colours, and show data bars and icons (arrows or shapes).
  Charts can colour columns and dots by rules, e.g. red below a target.
  Table and pivot style: header colours, banded rows, gridlines, text size,
  column width, word wrap, a totals row (added exactly) or the grand total,
  totals bold or shaded, and subtotals per level.
- **Analytics: report themes, chart type defaults and the format painter**
  (tenant migration 0176). In a report's
  edit mode, **Theme** chooses the report's look: Tohyee (the default, and
  what every chart outside Analytics keeps), Harbour, Kōwhai, Bush, Bright
  or Strong contrast (each checked for colour-blind readers in light and
  dark), or one of the organisation's own. The theme editor sets up to 12
  chart colours (any hex) for light and dark (or works dark out from
  light), page and card backgrounds, text colours, a font from a safe
  list, text sizes, and the cards' corners, border, shadow and padding,
  with a live preview and colour checks that warn but don't block. Themes
  are saved for the whole organisation, export to a JSON file and import
  from one. "Set as default for columns in this report" (any chart type)
  makes every chart of that type in the report start from that look, and
  **Copy format** / **Paste format** copies a chart's look to others.
- **Analytics: formatting each chart**.
  The Format section now also has: title and subtitle styling (size,
  weight, italic, colour, alignment, a colour behind the title); the card's
  colour and transparency, border colour and width, corners, shadow and
  padding; any colour for a value or a group, with Reset to the theme;
  data label size, colour, own number format and which labels show (a pie
  can show its name, value and percentage in any mix); axes shown or
  hidden, text size, colour, angle, reversed, the value axis's own number
  format and step, label interval and a date range for the group axis; the
  legend in any side or corner, with a size and title; dashed or dotted
  gridlines in a chosen colour and a plot area colour; tooltips off, with a
  total, and values left out of the tooltip or shown only there; reference
  lines (a value, target, average, median, lowest, highest, percentile or a
  shaded band); a trend line and a linear projection per value (oldest first, with missing periods shown as gaps; not the cash flow forecast); column
  thickness, gaps and square ends; each line's width, style, step and dots.
  Chosen colours get a dark version in dark mode, and the editor warns
  when one fails the colour checks.
- **Analytics: chart formatting and a second axis**. The chart panel has a Format section with a live
  preview and Reset to default: colour sets (Tohyee, Tohyee blues, Orange
  first, Green first; all checked for colour-blind readers in light and
  dark), a colour per value, a colour for each group, red when below zero,
  data labels, the legend (automatic, shown or hidden; top, bottom or
  right), axis titles, gridlines, lowest and highest, start at zero and log
  scale, a number format per value (dollars, percentage or plain; decimal
  places; short or full; thousands separator), stacked and 100% stacked,
  smooth lines and dots, a donut's total in the middle, and the card's
  title, subtitle, background and border. Columns and line, Line and Area
  can put each value on a left or right axis (the right with its own scale
  and format), and Columns and line can show each value as columns or a
  line.
- **Analytics, step 2: the books and CRM** (examples AB1-AB10). Each organisation's ledger lines, invoices, bills, contacts, items and
  (with the CRM on) companies, opportunities and activities are copied into
  its analytics every night and by Refresh now, as the same data with the
  ledger's signs; dashboard values can be shown the other way round. Pay run
  lines are copied without names. With the CRM on, also leads, campaigns
  and their members, sequences and enrolments, sales emails (without
  addresses, subjects or words), deal products and tasks, each with a plain
  name (AB11).
- **Analytics: sharing with clients** (tenant migration 0085, core migration 0006). A new "Report viewer" access for clients: they sign
  in like anyone else and see only the Analytics dashboards shared with them
  (Share, in a dashboard's edit mode, for bookkeepers and up), using that
  dashboard's slicers and dates. They can't see the books, the data tables or
  anything else in the organisation.
- **Pinned Analytics tiles**. "Pin to page" on a
  dashboard tile puts it on Home, next to or in place of the default tiles
  (still four at most); Customise lists both. A pinned tile shows the saved
  question with the dashboard's own dates (a key figure, a small chart or a
  table's first rows), has a dashed edge and "From <dashboard name>", and
  opens the dashboard. Access is checked every time the page loads: report
  viewers can only pin dashboards shared with them, and a pin from a deleted
  or unshared dashboard or tile drops off, as all pins do while Analytics is
  off.
- **Keyboard entry**. Date fields in invoices, bills,
  journals, quotes, orders, credit notes, payments, expense claims and bank
  pages take dates typed day first or in shorthand:
  - 14/10/2026, 14/10, 1410, 141026
  - "t" for today
  - +14 or -3 days, +2w
  - +20m for the 20th of the following month
  A due date counts from its document's date. The calendar button still
  opens the browser's date picker. **Ctrl/Cmd+Enter** clicks the form's
  main button (Save, or Post on a journal). **Enter** in a line table moves
  to the next field instead of saving the form.
- **Search everything**. Ctrl K finds records as well as
  pages: contacts, invoices, bills, credit notes, quotes and orders, payments,
  bank lines, journals, items, accounts, fixed assets and CRM records. Search
  by name, number, reference, amount or date, narrow it with chips or "inv",
  "bill" and "c:" prefixes, and see your recently opened records when the box
  is empty.
- **Save transaction reports as custom** (examples CR11-CR15, tenant migration 0086). Account transactions, aged receivables and
  payables, sales by salesperson and the journal report can be saved with
  their own title, filters and columns: contact details and fields, document
  fields, and on account transactions and the journal report, line fields
  and tracking. Columns can be reordered; figures never change.
- **Analytics, step 6: shaping** (tenant migration 0087). Under Analytics ›
  Shaping, admins can save ordered, repeatable steps against a loaded
  CSV or `tohyee_*` table: filter, keep/remove or rename columns, change
  types, split or unpivot, group and aggregate, calculate a number or joined
  text column, merge with another loaded table, or append by column name.
  The selected step previews up to 100 rows. Output tables are rebuilt after
  a dependent source/books load or on demand; a failed rebuild leaves the
  previous output in place, with its result recorded in load history.
- **Analytics, step 5: report emails** (tenant migration 0088). Admins and owners configure their own CRM-connected Gmail or
  Microsoft mailbox, or IMAP with an encrypted app password, in Analytics
  › Data sources. Choose a folder or label and set a mailbox rule to file
  reports there. Checks save CSV, TSV, TXT and Excel (`.xlsx`) attachments,
  or flat CSV/TSV files extracted from ZIPs, in the source folder, replacing
  matching names with the newest receipt (or, as an archive, keeping every
  file dated).
  Mailboxes are checked each night before the reload, or with Check now. PDFs (including BI tools
  reports), `.xls`, and `.xlsm` files aren't accepted, and `.xlsx` files
  with macros or a password are refused. Limits are 25 MB
  per attachment and 100 MB per check, including ZIP and Excel workbook
  expansion. Message IDs prevent repeat saves, and the job records files saved and errors. Checks
  run every 15 minutes while the server runs, or by Check now. Google and
  Microsoft permissions cover the whole mailbox, although checks read only
  the chosen folder; mail is never moved, marked, labelled or deleted.
  Microsoft 365 does not support IMAP passwords: use its CRM connection.
  Provider and IMAP tests use mock mail; live GA4/Google Ads sends have not
  been verified.
- **GST late claims** (examples LG1-LG7, tenant migration 0084), as is common's: anything approved or changed after a return
  was filed but dated in its period is offered in the next return, counted
  in the ordinary boxes unless unticked, with "IRD says ..." notes for
  purchases more than 2 years old and changes over $1,000. Filed returns
  list what later returns claimed for them. An entry dated before a change of
  GST basis and made after it counts once, on the new basis; one Tohyee can't
  be sure of is listed and left out (G23-G25).
- **GST periods with no return** (examples LG8-LG12, tenant migration 0353):
  the GST return and period close list earlier periods with no return in
  Tohyee. Nothing in them is claimed until an admin says each was filed
  outside Tohyee (nothing claimed) or missed (offered as late claims). Every
  answer is kept.
- **Final GST return** (NR9): suggests the GST on money customers still
  owe and suppliers are still owed, only where it hasn't counted yet.
- **Second-hand goods** (examples SHG1-SHG6, tenant migration 0354): a draft
  bill from a seller who isn't registered for GST can be marked, with their
  address; its GST counts when and as it's paid, on every GST basis. Limits
  on buying from associated persons aren't worked out.
- **Voiding opening invoices and bills** (IM29): one with GST asks whether it
  was entered by mistake (no GST change) or its supply was cancelled (its GST
  is corrected on the void date).
- **Income tax, stage 1** (examples ITX1-ITX10, tenant migration 0150), from IRD's published rules and **not yet reviewed by an
  accountant** (the screen says so): for a company or a sole trader with a
  31 March balance date, from the 2025 income year. Tax › Income tax
  (owners and admins), a workspace of pages since :
  Overview (next payment, what needs doing, due dates), Forecast, Tax
  calculation, Payments, Returns and Tax settings, keeping the income year
  between them, with "Forecast incomplete" instead of $0.00 when the year has
  no inputs at all. Taxable income comes from the books, with each income or
  expense account counting in full, not deductible, entertainment 50%,
  business use % or not taxable, plus typed adjustments, losses brought
  forward, other income and tax credits; actuals to the last whole month
  then the overall budget, so the current year is a forecast; tax at the
  company rate or individual rates; standard provisional tax (5% and 10%
  uplifts, a return filed late, six-monthly GST filers' two instalments);
  expected end-of-year tax; and due dates moved to the next business day.
  The Overview says what the end-of-year figure assumes is paid, shows
  overdue instalments first, and says when the figures are part-year
  because nothing is budgeted for the rest of the year (ITX9a-ITX9c). Next
  year's provisional tax, while this year is unfinished, uses actuals and
  the overall budget and is labelled a forecast, or part of a year when
  nothing is budgeted (ITX77).
  IRD's figures and payments to IRD are typed in and labelled. Nothing
  posts, files, pays or chooses a provisional tax option.
- **Provisional tax payments and where they go** (examples ITX6A-ITX6H, tenant migration 0170; Codex, delegated by owner; not yet reviewed by an accountant). On the
  Income tax › Payments page, each payment to IRD has its bank date and IRD's effective
  date, and is allocated to an instalment or the end-of-year tax as
  confirmed by IRD (naming an IRD document), allocated with evidence, or a
  forecast assumption. Unallocated payments are awaiting reconciliation and
  count against no instalment. The provisional tax table shows each
  instalment's amount, what's paid towards it (and how much late), and the
  cash still needed by its date, with credits carried forward and never a
  negative demand. An excess towards instalment 1 reduces instalment 2 (no
  cap). Reallocating needs a reason and keeps the old allocation. A payment
  from the books whose journal was reversed counts for nothing. Nothing is
  paid or filed.
- **Tax depreciation and Investment Boost** (examples ITX11-ITX18, tenant migration 0151; from IRD's pages, not yet reviewed): on the Income tax page, each fixed asset gets tax details
  (diminishing value, straight line, low-value write-off up to 1,000.00 or
  not depreciable; the IRD rate typed from IRD's rate finder; tax cost;
  business use %; first available date; opening ATV for older assets) and
  Investment Boost (20% for new assets first available from 22 May 2025,
  then depreciation on the remaining 80%). Each year shows opening ATV,
  boost, depreciation, depreciation recovered or loss on sale (none in the
  year of sale) and closing ATV. In taxable income, those assets' book
  depreciation and book gains and losses come out and the tax figures go
  in; assets without tax details keep book depreciation and are listed.
- **Income tax settings by year, and the figures as filed** (ITX75, ITX76,
  tenant migrations 0356 and 0357): changing an account's treatment or an
  asset's business use % applies from the income year on screen and leaves
  earlier years alone. A sale uses the percentages the depreciation was
  claimed at. When a return's filing date and assessed RIT are typed, Tohyee
  keeps a copy of the year's figures that never changes, and the Returns
  page shows it beside today's.
- **IR10 financial statements summary** (examples ITX19-ITX24, tenant migration 0152; from IRD's IR10 and IR10G, not yet reviewed): for a finished income year, the Income tax page fills all 60
  IR10 boxes from the books, the taxable income workpaper and the fixed
  asset register (purchases worked out from direct costs and stock, bank
  overdrafts as current loans, tax depreciation including Investment Boost,
  additions, disposals, drawings, dividends and current accounts), checks
  that box 27 matches the profit and loss and that 43 - 50 = 51, and
  downloads as CSV. Each account's box has a default by type (and for the
  starting chart) and can be changed. Nothing is filed.
- **Imputation credit account** (examples ITX25-ITX29, tenant migration 0153; from IRD's IR274, not yet reviewed):
  for companies, the Income tax page keeps the ICA for each 1 April to 31
  March year: income tax paid (from the payments typed there), typed
  dividends paid (credits at most 28/72, a different ratio from the year's
  first dividend flagged), dividends received, RWT, refunds and other
  entries, with a running balance. A debit balance at 31 March shows
  further income tax and the 10% penalty due 20 June. A typed opening
  balance replaces every entry before its date, and the page lists what it
  left out (ITX70).
- **IRD documents read by the connected AI** (examples ITX30-ITX35, tenant migration 0154): owners and admins
  upload IRD files (assessments, statements, letters from myIR) on the
  Income tax page. The organisation's own AI, when its key's owner is an
  owner or admin, can list and read them and the typed figures
  (`list_ird_documents`, `read_ird_document`, `get_income_tax_figures`) and
  propose figures (`propose_ird_figures`: assessed RIT and filing date,
  losses, credits, other income, payments). A person checks each proposal
  beside the current figures and the document, and accepts or declines it;
  payments already typed aren't added twice. Tohyee calls no AI and never
  touches myIR.
- **Importing IRD account files** (examples ITX-IMP1 to ITX-IMP12, tenant migration 0179; Codex, delegated by owner, as delegated, not yet reviewed): on the Income
  tax page, owners and admins bring in a CSV or Excel file of an IRD
  account's transactions, saying whether it was downloaded from myIR or is
  another spreadsheet. They pick the columns (no IRD layout is assumed),
  say what each value in the type and instalment columns means, and see
  every row with any problem before importing; mappings can be saved and
  are chosen again for a file with the same headings. The file is kept as
  an IRD document, optionally linked to a PDF. Each row waits for a person
  to accept or decline it. An accepted payment is added (or linked to the
  same payment already in Tohyee) and allocated only when the row says
  which instalment (confirmed by IRD for a myIR file, with evidence for
  another spreadsheet); otherwise it's awaiting reconciliation. An
  assessment becomes the assessed RIT only when the person says so, with
  the filing date. Interest, penalties, credits and refunds are recorded
  and totalled for the year. No IRD connection, filing or payments.
- **IRD payments from the books** (examples ITX36-ITX40, tenant migration 0155): owners and admins choose the
  accounts income tax payments are coded to; payments to them from a bank
  or credit card (not voided or reversed) are listed with a suggested income
  year from the date and counted with one click, linked to their journal
  line so they can't count twice (a matching typed payment is linked
  instead). Money in on those accounts is listed as possible refunds.
- **Income tax for other balance dates** (examples ITX41-ITX43): income years follow IRD's early/late balance
  date rule (SPS 24/01), and provisional tax dates follow the Income Tax Act
  2007 schedule 3 part A for every balance date month. End-of-year tax for
  April to September balance dates is due in February (April with a tax
  agent) of the calendar year after the balance date. When the month is
  January, it's due on the 15th (ITX43).
- **Use-of-money interest estimate** (examples ITX44-ITX48): the Income tax page estimates interest so far and if
  everything's paid on its due date, at IRD's dated rates, simple and daily,
  with the $60,000 rules for the standard option and nothing on $100 or
  less. Overpayment interest isn't worked out.
- **Provisional tax options** (examples TXF14-TXF18, 26 Nov 2026, not yet reviewed): each income year can use the
  standard option (the default), the estimation option (estimates with their dates; instalments under s RC 10), the
  ratio option (IRD's ratio × GST Box 5 for each two months, six instalments, 31 March balance dates only, with the
  eligibility checks Tohyee can make), or AIM through other software (no instalments or interest worked out). The
  interest estimate and the AI's `get_income_tax_figures` follow the option. Not built: the ratio's asset-sale
  election, stopping the ratio partway through a year, and next year's option on the IR4 and IR3.
- **More trust kinds** (TXF12, TXF13): lines trusts (energy consumer trusts) at 33% and legacy superannuation funds at
  28%.
- **Unpaid leave and the anniversary** (TXF10, TXF11): leave of more than a week that doesn't count moves the
  anniversary only by the days over one week. Leave recorded before 26 Nov 2026 keeps the whole-period move, with a
  note on the employee, until a person chooses "Use the current rule".
- **IR4 imputation return boxes** (ITX49): a company's imputation credit
  account fills boxes 41-45 of the IR4's annual imputation return.
- **IR4 income and tax boxes** (ITX50-ITX53): once a
  company's income year ends, the Income tax page fills IR4 boxes 20B-30L
  (taxable income, tax, credits, provisional tax paid, refund or tax to pay)
  from the workpaper, using the form's own arithmetic. Boxes Tohyee has no
  figures for are 0.00 with a note. Next year's provisional tax (box 33)
  shows the standard option (ITX62); the disclosures and shareholder
  details aren't filled.
- **IR3 income boxes and tax worksheet** (ITX54-ITX57): once
  a sole trader's income year ends, the Income tax page fills IR3 boxes
  24-32 and the IR3 guide's tax calculation worksheet (the refund or tax to
  pay) from the workpaper, and next year's provisional tax (box 39) on the
  standard option. IETC, PIE income, the ACC earners' levy, Working for
  Families and student loans aren't worked out.
- **Imputation credits and overseas tax** (ITX58-ITX61): each
  income year takes imputation credits received and overseas tax paid apart
  from the refundable tax credits, in the IR4 and IR3's order. A company's
  excess imputation credits become a loss carried forward; an individual's
  carry forward as credits. When credits are typed, a person says whether
  income already includes them; if only the cash dividend is in, they're
  added to income on their own line, and until someone answers the page
  warns and doesn't show a loss carried forward (ITX72, ITX73). RWT on
  interest or dividends recorded after tax can be added the same way (ITX74).
- **Imputation credits brought forward** (ITX65): a sole
  trader types last year's excess imputation credits from IRD's letter
  (IR3 box 34); Tohyee says if its own figure for last year differs.
- **Residential rentals** (ITX78-ITX82, tenant migration 0359; from IRD's
  guides, not yet reviewed): add a rental property on the Tax calculation
  page and say which accounts, or shares of them, are its own. Its losses are
  ring-fenced, in a portfolio or on their own, and carried forward to later
  rental income. Handles a sale (released, moved or kept), the 2025 interest
  limit and exemptions, and fills IR3 question 22, IR4 question 19 or IR6
  question 15. Refuses property outside the rules, saying why. Not worked out:
  mixed-use holiday homes, bright-line profit itself, and losses on land sales.
- **Dividends received** (ITX83-ITX85, tenant migration 0360): a list for the
  year, filled from what the books show, works out the credits to add, RWT and
  the most each dividend can carry. Without a list, a typed total of credits
  is settled when the books prove how it was entered, and asked about if not.
- **Whole dollars on the returns and IR10** (ITX66): taxable
  income (IR4 30A, IR3 worksheet 1), next year's provisional tax and every
  IR10 box drop their cents, and the tax is worked out on whole dollars.

- **Pasture and feed** (PF1-PF8): Farming ›
  Pasture and feed records cover readings (typed, or imported from CSV or
  Excel with a preview), shows each paddock's growth and the farm's cover
  and feed wedge on a date, and records grazings (what was eaten, with
  covers before and after) and supplements fed in kg DM. Satellite and
  model readings are labelled as estimates. Records only.

- **Rainfall** (RF1-RF8, tenant migration 0246):
  Farm › More › **Rainfall**. A farm has rain gauges (named, with a note,
  optionally placed on the map as a blue "R"). Farm › Log › **Rain gauge**
  records the mm read that morning for the day before (the rain to 9 am,
  as official records do), with **No rain (0 mm)**, through the
  device's queue, so it works with no signal and is kept once. Readings can
  be changed and backdated, with who and when kept; bookkeepers remove one
  entered by mistake (kept). Rainfall shows this month, this season and the
  last 12 months, and a chart and table by month or season, each beside the
  same time last year, with how many days have a reading (a missing day is
  never counted as dry). Bookkeepers import a gauge's readings from CSV or
  Excel with a preview. In Analytics as `tohyee_farm_rainfall`; the AI has
  a read-only `rainfall` tool. No outside weather data is mixed in (the
  MetService forecast below is kept apart).

- **Offline use is for phones and tablets** (OFC1-OFC4): a computer no
  longer keeps farms for offline use by itself. A laptop that leaves the
  office can turn it on from Farm › More › Offline (**Keep farms on this
  computer**), for that computer only.

- **Herd tests** (HT1-HT8, tenant migration 0326): Farm › More › **Herd
  tests** keeps each test day and every cow's litres, fat and protein
  (percent and kg) and SCC as the testing company reported them, with
  averages and milk solids. The AI adds them from herd test emails
  (`record_herd_test`, matching cows by tag or EID and listing rows it
  couldn't match), reads them (`list_herd_tests`, `get_herd_test`,
  `animal_herd_tests`), and removes one saved wrongly after a preview
  (`remove_herd_test`). Removed tests are kept, marked with the reason.

- **The AI fills a farm in from its papers**: a lab's soil test results
  (`record_soil_test`, as reported, one call a sample, refused when that
  paddock, day and lab reference is already saved), mobs already on the
  farm (`add_mob`, which changes nothing in the books' livestock count),
  animals by tag (`add_animals`, all or none, so herd tests can match
  them), and, for owners and admins after a preview, the first year's
  opening livestock (`set_livestock_openings`). Each calls the service
  its screen calls.

- **Farm dairy assessments** (DA1-DA10, tenant migration 0328): Farm ›
  More › **Dairy assessments** keeps each yearly visit to the farm dairy
  as the assessor's report gives it (result, section grades, every rated
  item), with the co-op's programme verification and farm records check
  done at the same visit. Findings that need action stay open until
  closed as fixed or not being done, with a date to do it by where the
  report's rules give one; **Still to put right** lists them from every
  visit, most pressing first. The AI adds them from report emails
  (`record_dairy_assessment`, `add_dairy_finding`), reads them
  (`list_dairy_assessments`, `get_dairy_assessment`,
  `open_dairy_findings`), closes a finding on the person's word
  (`close_dairy_finding`), and after a preview opens one again
  (`reopen_dairy_finding`) or removes an assessment saved wrongly
  (`remove_dairy_assessment`). `farm_whats_due`
  includes findings overdue or due. The report itself, other files and
  notes are kept on the assessment (DA11); an Owner files one from My
  mail, or their AI does (`attach_dairy_assessment_report`, PM19a). A
  customer incentive audit's outcome is kept in the report's words.

- **Booked farm dairy visits** (DV1-DV8, tenant migration 0328): on the
  same page, **Booked visits** keeps the next visit from the assessor's
  notice (day, time, what it covers, the dates to send records in and to
  reschedule by) with a list of things to have ready that anyone on the
  farm can tick off. The list carries over from the booking before, and
  getting ready also shows what's still open from earlier visits. A visit
  is coming, awaiting its report or has its report in, worked out from
  the assessments saved. AI tools: `list_dairy_visits`,
  `get_dairy_visit`, `book_dairy_visit`, `change_dairy_visit`,
  `add_dairy_visit_ready_items`, `set_dairy_visit_item_ready`,
  `remove_dairy_visit_ready_item` and `remove_dairy_visit` (both after a preview).

- **Workshop** (WK1-WK16, tenant migration 0329, issue #181): a module
  for made-to-order work, at Sales › Projects and jobs › Workshop. Every
  order line the shop connection holds becomes a job (a piece to make, or
  a kit; a piece uses its order's kit), and jobs can be added by hand.
  Each job shows its stages with their days: invoiced, paid, kit sent,
  impression received, sent to casting, casting received, polished and
  finished, sent to plating, plating received, sent to the client. Most
  are worked out from the invoice, its payment, the shop's shipments and
  the batches; a person records the impression arriving and the
  polishing. Pieces go away for casting or plating in batches with a
  drafted note, and come back right or to redo, with a weight in grams.
  Photos and notes go on each job. It opens on a **dashboard** (open,
  late, to redo, waiting on customers, away, finished each week, what
  needs a look), with a **board** of stage columns whose cards are
  dragged (or moved from a menu) to do what the stage means, a list and a
  panel for one job (WKB1-WKB8). A shop that keeps each order's status as
  a tag is followed: a tag that means a stage moves the order's jobs on,
  and a kit sold on its own finishes when it's sent (WKS1-WKS6, tenant
  migration 0332). Cards are sorted most pressing first, in colour
  (WKB9); each job gets a **due day** from the usual turnaround an admin
  sets (weeks from the impression arriving, more when plated; working
  days to send a kit) unless one is promised on the job, and a job can be
  a **rush**, marked on the job or by a tag on its order (WKD1-WKD6,
  tenant migration 0333). Workshop has its own top-bar menu, and the
  board is crossed from a strip of stages along its top (WKB10, WKB11).
  A piece can be **made again** from anywhere, with its earlier goes
  kept; a stage can be on a **day nobody knows**; and a job that isn't an
  order says what it's for (WKR1-WKR6, tenant migration 0335). Jobs are
  made from **every line the shop has on an order** (a line added by an
  edit, an order from before sales were held), a product can be a piece
  with its kit in the one line, a wrongly sent line is flagged, and a
  hand-added job can be tied back to its order (WKL1-WKL5, tenant
  migration 0336). Each batch has a **printable note** with a numbered
  row and photo for each piece, a due-back day, and an **estimate** from
  the usual rates until its bill arrives, with what's still to pay
  (WKN1-WKN5, WKE1-WKE3, tenant migration 0337). Extras on a piece
  (stones, stamps, engravings) are in the estimate, a batch can be marked
  as having nothing more to pay, the note's photo can be chosen, and a
  job can be tied to an order whose lines the shop won't give (WKL6-WKL7,
  WKN6, WKE4-WKE5, tenant migration 0338). A piece **sent to the
  client** has a casting or plating nobody recorded back marked back, on
  the latest day it can have been (date unknown), so it no longer shows
  as away; undoing "sent" puts it away again, and a person who knows the
  day can record it. An **invoice** shows each line's workshop job and
  the stage it has reached, linked to the job (WKF1-WKF4, WKI1-WKI2,
  tenant migration 0342).
  **Costing** (WKC1-WKC12, tenant
  migration 0330): once an admin chooses a work in progress account and a
  cost of sales account, bill lines coded to work in progress are put on
  a batch (by weight within a metal, or evenly per piece) or on one job;
  each job's cost moves to cost of sales the day the piece is sent, and
  back if it turns out not to be. The Costs tab lists work in progress by
  job and ties it to the ledger. AI tools:
  `list_workshop_jobs`, `get_workshop_job`, `get_workshop_job_photo`,
  `list_workshop_products`, `list_workshop_batches`,
  `get_workshop_batch`, `draft_workshop_batch_note`, `add_workshop_job`,
  `change_workshop_job`, `record_workshop_stage`,
  `set_workshop_product_kind`, `send_workshop_batch`,
  `receive_workshop_batch`, and `undo_workshop_stage`,
  `remove_workshop_job`, `remove_workshop_batch` (after a preview); for
  costing `list_workshop_cost_lines`, `list_workshop_cost_splits`,
  `workshop_work_in_progress`, `split_workshop_bill_line` and
  `remove_workshop_cost_split` (after a preview); and `workshop_summary`,
  `move_workshop_job`, `list_workshop_status_tags`,
  `set_workshop_status_tag`.

- **Zips in My mail** (PM17c): `read_my_mail_attachment` lists the files
  in a zipped attachment and reads one of them (`file`), the same way as
  any other attachment.

- **Big PDFs in My mail, a part at a time**: `read_my_mail_attachment`
  reads a PDF of any size as its words (`as: "text"`, page by page, in
  parts) or a few pages at a time as a smaller PDF (`pages: "2-5"`). A
  whole file is now sent only up to 2 MB, because an AI app's connection
  stalled on files of about 4 MB.

- **LINZ for the AI: addresses, land parcels and aerial photos**
  (LZ1-LZ9, tenant migration 0327): with the organisation's own free LINZ
  Data Service key (Farming, **Property boundaries for your AI**; kept on
  the server and never shown again), a person's own AI can look up a
  street address (`linz_find_address`) and the land parcels at a place,
  near it or on a title (`linz_find_parcels`), and save a parcel's shape
  as a paddock. With the aerial photo key it can look at a photo of a
  place with the farm's paddocks drawn on it (`get_aerial_photo`), trace
  a paddock and draw the trace back to check it. Traced boundaries are
  first drafts for a person to check on the map. Nothing from LINZ is
  kept, and LINZ's attribution goes with every answer.

- **Renaming a farm** (FRN1): **Rename** on the farm's card in Farming, for
  bookkeepers and up. The farm keeps its notes, paddocks and history.

- **The AI setting up a farm's map** (AIM1-AIM7): a person's own AI can
  rename a farm (`update_farm`), add paddocks with their areas and boundaries (`add_paddocks`, several at
  once, all or none), rename one or change its area (`update_paddock`),
  give one a new boundary (`set_paddock_boundary`, earlier versions kept)
  and add troughs, gates, fences and the like (`add_farm_map_asset`). It
  only saves shapes it's given: it has no aerial picture to trace.
  Splitting, merging and retiring paddocks stay with a person.

- **Virtual fencing with openpasture and OpenCollar** (VF1-VF8, tenant
  migration 0324): Farm › More › **Virtual fencing**. An admin connects a
  farm to its own openpasture server (address and app token, checked before
  saving; the token kept encrypted). The page reads openpasture's herds,
  collars (outside, near the edge, quiet, low battery) and open alerts each
  time it opens, keeping none of it, and bookkeepers send paddock names and
  outlines to openpasture on a button press. Tohyee never starts a move,
  sets a fence, cues a collar or suggests where stock should go: that's done
  by a person in openpasture. The page says when openpasture is newer than
  the version Tohyee was checked with, and a weekly workflow runs a
  contract test against openpasture's newest release and reads OpenCollar's
  protocol changelog, opening an issue when either moves on. The AI has a
  read-only `get_virtual_fencing` tool.

- **MetService weather forecast** (WX1-WX13, tenant migrations 0257, 0260, 0261 and 0307): each organisation uses its own MetService key.
  Settings › Farm › **Weather (MetService)** (admins) walks through what it
  costs (MetService's API units, paid to MetService), getting a key, pasting
  and testing it, each farm's pin (the middle of its paddocks to start),
  what to fetch (rain, temperature, wind, gusts, cloud) with a units estimate, and
  turning it on. Today has a **Weather forecast** card (the next 48 hours
  and 7 days, frost and heavy rain flags, when it was updated) and More has
  a **Weather** page by the hour; both carry "This data was provided by
  MetService Limited." Each day in the week shows a picture with its
  word: **Frost**, **Rain** (from 1 mm) and **Windy**, from each farm's own
  "Windy from" figure (40 km/h unless an admin changes it; gusts count at
  half as much again). Ticking **Cloud** in what to fetch (one more unit a
  farm at each refresh) adds **Sunny**, **Some cloud** and **Cloudy**, from
  the day's average cloud between 7 am and 7 pm, on days with no rain
  picture. Refreshed every 3 hours by default; a refused key or
  no units left stops refreshing. Only the latest forecast is kept (24
  hours at most), never offline or in backups. An admin can enable forecast
  records after acknowledging responsibility for compliance with MetService's
  terms, without permission paperwork. A second switch enables rain-gauge
  comparisons and access in Analytics
  (`tohyee_farm_weather_forecasts`) and the AI (`weather_forecast_records`).
  Not yet tried against MetService's live service.

- **Farm team tasks** (FT1-FT7, tenant migration 0247): Farm › More › **Tasks**. A task has what needs doing, a due day,
  and optionally who it's for (someone on that farm's team), a repeat
  (weekly, 2-weekly, 4-weekly, monthly), a paddock, a map pin (an amber "T"
  on the Map) and a note. Done and Undo keep who and when; a repeating task
  moves to its next date. Today has a Tasks card with Done (works with no
  signal), the farm calendar shows the next 30 days, and the person it's
  for gets reminders in the Android app with their safety actions.
  Only bookkeepers and up cancel a task; cancelled tasks are kept.
  A task can only be given to someone whose access is current; an open task for someone whose access has ended or not
  started shows **Needs reassigning** on Tasks, Today and the calendar,
  and stays theirs until someone changes it.
 A task can also have a **category** in the farm's own words (FT9, tenant migration 0318), offered from the ones already in use, and the list can be narrowed to one.
- **Mobs** (MOB1-MOB10, tenant migration 0233; common NZ practice, not yet reviewed): Farm › More › Mobs lists each mob (one
  IRD class, head, tag colour, paddock and last weight) with quick actions
  as one-question steps: move, record a weight, deaths, births, split,
  merge, sell, add bought stock, change class and correct the count. A
  move is a grazing out and in. Sales, deaths, births, purchases and class
  changes make or link the livestock movement when Livestock is on, so the
  head count is kept once. Stocking rate now (SU/ha and head/ha) per
  paddock and for the farm, with stock unit factors admins can change.
  A mob's class moves up at the start of the income year with the books'
  (tenant migration 0347), so it isn't changed by hand for age.
  Mob names typed on grazings can be made mob records, and mobs can be
  imported from CSV or Excel. Moves, weights, deaths, births and counts
  work offline through the device's queue.
  **Move to another farm** (OPF7-OPF13, tenant migration 0316; following
  common practice, not yet reviewed), in the mob's "More actions": all or
  some of a mob goes to another farm in the organisation, into a new mob or
  one of the same class there, in three steps that work offline. It's a
  move, not a sale: no livestock movement. Treatments' withholding and the
  history go with the animals, and tagged animals move onto the other
  farm's register. Cattle and deer get a reminder that Tohyee doesn't tell
  NAIT. The AI's tool is move_mob_to_farm.

- **Farm map assets and measuring** (MA1-MA6, tenant migration 0248): on Farm › Map, **Farm assets** puts troughs, gates,
  water points, sheds, bores, tanks, yards and culverts on the map as
  points, and fences, pipes, races and drains as lines (with their length),
  each with a name and note; removed ones are kept. **Measure** gives a
  tapped distance (m, km) or a drawn area (m², ha), saving nothing. Layer
  buttons turn hazards, effluent, assets, rain gauges, tasks and people on
  or off, remembered on the device.

- **Farm water: pipe sizing** (FW1-FW6, tenant migration 0317): Farm ›
  **Water** sizes a pipe as you type a flow (L/min), a length and a rise:
  for each polyethylene size it shows the water's speed, the friction and
  the pressure needed at the start (m and kPa), and suggests the smallest
  size that keeps the water at or under 1.5 m/s. A pipe's own inside
  diameter can be typed instead. Below, the farm's **mapped water pipes**
  are listed with their lengths from the map; farm staff give each a size,
  a flow and a rise, and it shows what that pipe does. A guide, not a
  design: bends, fittings and ring mains aren't counted. **How much the
  stock drink** (FW7) turns head counts into litres a day and the flow to
  keep up at the peak, and hands it to the sizer. **Match a pump**
  (FW8-FW10) takes points from a pump's chart and finds the flow it would
  push through a pipe. AI tools: `get_farm_water`, `size_farm_pipe`,
  `stock_water_demand` and `match_farm_pump` (all look only). The page adds 10% to
  the pipe's friction for **bends and fittings** unless changed (FW11),
  fills the head counts in **from the farm's mobs** (FW12, a best guess
  that can be changed), has a deer allowance, and lists the **metres of
  each pipe size** on the map (FW13).
- **Satellite vegetation: the pipeline** (tenant migration 0253; docs/SATELLITE-VEGETATION.md): optional, free Sentinel-2
  pictures of a farm's paddocks from the organisation's own Copernicus
  account, worked into greenness (NDVI) a paddock: mean and median, clear
  pixels and clear share, tied to the paddock boundary version used. Cloud
  and shadow are missing, never zero; small and narrow paddocks are
  flagged. One quiet worker checks each farm about once a day, with
  idempotent jobs, checkpoints, retries, and pauses at the monthly budget,
  the storage limit or a full disk. Pictures are files on the data disk
  with a retention; the numbers stay. A "Test one farm" measure for the
  pilot. Greenness, not feed: no kg DM/ha. The Copernicus connection is
  not yet tried against the live service; made-up demo pictures stand in
  for tests and the demo farm.

- **Satellite vegetation: setup and the map**: Farm ›
  Map › Satellite vegetation walks owners and admins through it one step a
  screen (the free Copernicus account, the OAuth client, Test connection,
  a farm and its boundaries, Test one farm with a preview, the budget,
  turning it on), saving progress. The farm map gets Aerial / Vegetation /
  Change, the capture date and other dates, a fixed legend with missing
  coverage striped grey, the greenness note and the Copernicus
  attribution; a tapped paddock shows its numbers and trend. The help is in
  docs/SATELLITE-VEGETATION.md.

- **Satellite vegetation: farms, offline, Analytics and the AI**: an overview of every farm you can see; the
  latest clear picture and up to 3 earlier ones (2 MB at most) and each
  paddock's trend in the offline map pack; `tohyee_farm_paddock_greenness`
  in Analytics (members who see every farm); and a read-only
  `paddock_greenness` AI tool with acquisition time, clear share and
  uncertainty, which never converts greenness to kg DM/ha. Not built:
  Wi-Fi-only downloads (browsers can't reliably tell) and pasture cover
  estimates (a separate piece of work).

- **Treatments and withholding** (TRT1-TRT12, tenant migration 0234; common NZ practice, not yet reviewed): treat a mob from
  its card (product from Safety's chemical register or typed, dose,
  quantity, batch, who, the time given if known, and meat and milk withholding from the label; both count from the time given exactly, or from the end of the day without one, and a safe date with a time says the time). Each
  mob shows "safe for slaughter from" and "milk safe from", carried through
  splits, merges, farm moves and reversed sales however many there are, with
  warnings on sales, farm moves and its paddock. A withholding left blank
  shows as "not entered" with the product and date, never as nil. A
  treatment by tag is matched to the animal that had the tag that day and
  shows on its mobs; a tag that matches nothing is reported. A spraying
  tractor job takes the label's grazing withholding, and its paddocks show
  "not safe to graze until" on the map, the paddock card and mob moves
  (warnings, never blocks). Product stock on hand for each chemical, less
  treatments and spray jobs. The treatment register and the stock movement
  history download as CSV or PDF for farm assurance and processor audits.

- **Breeding and rotation planning** (BR1-BR6, tenant migration 0235; common NZ practice, not yet reviewed): per mob, mating
  (with expected births), AI, scanning (scanning % per ewe scanned and per
  ewe mated) and pregnancy tests (in-calf %). A farm's round length, and
  planned rounds that share the days between paddocks by area. The next
  planned paddock shows on the mob, and the paddock list and card show
  days since grazed against the round and the next planned mob.

- **Farm timeline, grazing history import and farm words** (TL1-TL5, tenant migration 0236; common NZ practice, not yet
  reviewed): Farm › More › Farm timeline lists moves, sales and other mob
  events, treatments, weights, breeding records and sprays in one list,
  filtered by mob, paddock, kind and dates. Grazing history imports from
  CSV or Excel (mob records' rows become their moves; no head count
  changes). Admins can rename farm words (mob, actions, kinds and classes)
  for the screens only. The AI reads mobs, treatments and the timeline
  (list_mobs, list_animal_treatments, farm_timeline).

- **Animals, weights and body condition** (AN1-AN10 and BCS1-BCS8, tenant migrations 0237-0240; common NZ practice, not yet reviewed): Farm › More › Animals is a register of animals by tag, with
  EID or NAIT number (a field only), sex, breed, birth date, dam and sire,
  and the mob each is in (with history). A mob shows "N of M head tagged";
  tagging never changes its head or the books, and sales and deaths of
  tagged animals are recorded on the mob, choosing the tags. Each animal's
  page shows its weights with gain per day, body condition scores with the
  trend and NZ targets, treatments by its tag or its mob, its mob's
  breeding records and moves. BCS per animal (half points) or per mob (an
  average, or a tally at each score), with photos; the scale is per kind
  and a farm setting. Quick entry on a phone (tag, score and/or weight,
  next) works offline, and a mob's weigh session can be worked out from
  each tag. Animals, and scores and weights from other tools, import from
  CSV or Excel; unmatched tags are listed, never added. The person's own
  AI can suggest scores from photos, compared with the farm's own
  reference photos; a person accepts, changes or declines each, and only
  accepted ones count. Tohyee itself doesn't estimate a score or weight
  from a photo. Analytics has animals, weights and scores.

- **The AI reads farm data** (AIW10-AIW14): a connected AI
  can read soil tests, fertiliser products and plans, pasture cover,
  readings, grazings and supplements fed, and work out a proposed
  fertiliser application's tonnes, nutrients and cost without saving it.

- **Farm apps and the Farming API** (FA1-FA8): Farm › Farm
  apps makes keys for people's own apps, with scopes to read farms, soil
  and pasture and to record soil samples and pasture readings, through
  `/api/farm-apps/v1` (OpenAPI 3.1). A sample soil sampling app is in
  `examples/farm-apps/soil-sampling`, and soil samples taken in the field
  show on Soil tests. Guide: [FARM-APPS.md](FARM-APPS.md).

- **Farmer-friendly farm pages, step 1**: farm
  pages open on the farm you last worked on (remembered for you on the
  server, on any device, and forgotten when that farm is taken off you or
  archived). Pasture readings, grazings and supplements load from the
  server a page at a time (25, then Show more) with From, To and paddock
  filters; the farm's cover, feed wedge and supplements by month are worked
  out on their own, so paging never changes them. A record sent for one
  farm with a paddock from another is refused, so switching farms can't put
  it on the wrong farm. On a phone, paddocks, the feed wedge, readings,
  grazings, supplements and latest soil tests are one line each that opens;
  Remove sits apart and asks first; buttons and fields are at least 44px.
  Plainer words: "Paddock area", "Farm costs" (with FWE as a hint),
  "Changes" for fertiliser plans; internal codes are gone from farm pages.
  The Farming API's readings and the AI's farm lists use the same pages.

- **Farm staff**: a **Farm staff** role under
  People and roles records field work (cover readings, grazings and days
  out, supplements fed, soil samples) and reads paddocks, pasture, soil and
  the farm calendar, on the farms an owner or admin chooses for them, and
  nothing of the books: journals, contacts, reports, exports, search, money
  on farm pages, the notebook and the AI are all refused on the server. Their
  top bar has the Farm menu's field pages only. Farm app keys work for them,
  on their farms. Removing a record stays with bookkeepers and up.

- **The farmer's workspace** (now the Farm app): Farm › Today (`/operations/farm`) has **Today · Map · Log · Safety · More**, as
  tabs along the bottom of a phone. The farm being worked on stays at the
  top. **Today** has today's and the next few days' jobs from the farm
  calendar, the mobs in now, a compact map that opens to its full height,
  and the farm's app tiles. **Map** colours paddocks by days since grazed
  or by the cover reading's age, with a key, and a list of every paddock;
  tapping one opens its card (cover and how old it is, mob, last grazed,
  recent records, Add cover and Mob in or out). **Safety** is a placeholder
  until farm health and safety. **More** has every table under
  Details, and year-end and setup. Farm staff land on Today. **App tiles**
  (a name and an address) are added by admins on Farm apps, now headed
  Manage integrations for the keys; a tile never holds a key (tenant
  migration 0187). Paddock numbers on the map stay readable on a phone.

- **Quick logs and the farm walk**: the Log tab
  records a mob in, a mob out, a cover reading or feed, one question a
  screen with today and the paddock or mob filled in where known, then a
  check before saving. **Farm walk** goes paddock by paddock with a big
  number box, saving each reading on the phone as it's typed, so closing
  the app and coming back carries on where it was. Every record is kept on
  the phone first (Saved on this phone), sent when there's a signal
  (Synced), or marked Needs attention if Tohyee refuses it or it keeps
  failing (kept and tried again hourly until it goes or the person lets it
  go; it doesn't hold up the others); it's never sent to another farm or written over another person's record. A record changed
  or added while another is being sent is kept and sent as it is now
 . If the phone's storage is full or blocked, it says **Not
  saved on this phone** with a warning to keep the page open, sends it
  straight away, and has **Try saving on this phone again**. Each carries
  its own operation id (tenant migration 0188), so sending it twice makes
  it once. The pages themselves still need a signal to open: there's no
  offline app yet. Not kept in
  Tohyee yet: rainfall, photos and voice notes, treatments, births and
  deaths. (Rainfall is kept now: see Rainfall above.)

- **Tohyee for Android** (see
  [MOBILE-APP.md](MOBILE-APP.md#the-android-app)): an optional Android app
  (APK, from GitHub releases; not on the Play Store yet) built with
  Capacitor in `android/`. The first time, **Your Tohyee address** checks
  the address is HTTPS and a Tohyee server (`GET /api/app/identify`), keeps
  it and opens that server's own pages, so the offline pages, farm
  information and queue work as in the web app; Get Tohyee on this device
  changes it. Links to other sites open in the phone's browser; the back
  button closes dialogs and goes back. In the app: **tractor mode keeps
  recording with the screen locked** (Android's foreground service, "Tohyee
  is recording a tractor job"; permissions asked at Start after saying why;
  gaps still recorded), **reminders as notifications** when turned on
  (pods and irrigator shifts, pond readings, effluent checks and servicing,
  your safety actions, the LINZ key; from `GET /api/app/reminders`,
  scheduled on the phone for two weeks, no push server), and the phone's
  **camera and photo picker** into the same photo path, **Share › Tohyee
  from the gallery** (AIW22-AIW24: up to 20 pictures go to Files for the
  AI in the open organisation after the person confirms, with an optional
  note; signed in, so no key; nothing is attached to a job), and **the app
  updates itself**: once a day it asks GitHub whether a newer release is
  out and offers it; Update the app downloads that release's APK, checks
  it against the release's `.sha256`, and opens Android's installer, which
  asks before installing (and, the first time, to allow Tohyee to install
  its own updates). Only Tohyee's own releases are downloaded, never an
  address from a page. A workflow builds
  `Tohyee-<version>.apk` and `.sha256` on release tags, signed in its own
  job from repository secrets, or a clearly labelled test build without
  them. Get Tohyee on this device has the Android download and install
  steps beside the home-screen web app. Not yet tried on a real Android
  phone. Not in the app yet: downloads, connecting farm mail, iPhone, push.

- **Tohyee on phones and tablets: install** (see
  [MOBILE-APP.md](MOBILE-APP.md)): **Get Tohyee on this device**
  (`/get-tohyee`) gives each device's steps (iPhone and iPad: Safari ›
  Share › Add to Home Screen; Android: Chrome › Install), with the app icon
  and a web app manifest, so Tohyee opens from the Home Screen on the server
  it was added from. A service worker keeps the farm pages (Today, Map, Log,
  Safety, More) so they open with no signal, for 14 days after the last
  online sign-in; other pages say they need a connection. Copies are kept
  per server and account; signing out deletes them after offering to send
  anything not sent, which is kept. A durable queue in IndexedDB
  (`src/lib/offline/queue.ts`) holds work recorded on the device with
  Unsaved / Saved on this device / Waiting to send / Synced / Needs
  attention, sending each once by its operation id; approvals are never
  queued. Needs HTTPS (Remote access or Tailscale HTTPS); a home-network
  http address works in the browser but not offline. Not yet tried on a
  real iPhone or Android phone. Next: offline farm information, then offline safety and Log work through the queue (stage 4).

- **Offline farm information, kept automatically**: every farm the person can see is kept on the device after an
  online sign-in and whenever Tohyee is open with a connection, a part at a
  time: safety (emergency details, hazards, reports without injury
  details), map and paddocks, pasture, grazing and feed for 12 months, the
  calendar, equipment, inductions and training, fertiliser plans, soil,
  the notebook and small copies of photos. Built on the server from the
  farm screens' own reads as the person, so permissions match; never
  injury or medical details, restricted photos, farm mail, the books or
  payroll. With no connection the farm screens show it, labelled **Last
  known information**. The last good copy of each part stays until a new
  one has arrived. Farm › More › **Offline on this device** shows what's
  kept, when and how big, with extras (3 years, original photos), Update
  now and removal (never of unsent work). Not yet tried on a real phone.

- **Phone app fixes from ChatGPT's review**: queued work and farm pack reads name the account they're
  for, and Tohyee refuses them when someone else is signed in, so work is
  never recorded as another person; an old tab whose account changed is
  held and says so. Only Tohyee confirming the same account renews the 14
  offline days (never a public page). Offline histories honour dates,
  paddock and paging, and say what's on the device; a past day's summary
  isn't shown from today's copy. Tractor mode and the farm sections
  (pasture, soil, calendar, fertiliser, notebook, Farms and paddocks) open
  offline with what they read kept in the pack; Ready offline needs both.
  A tractor fix the device refused is kept trying, in order, and a job
  isn't sent until its whole track is kept. Not yet tried on a real phone.

- **Bookkeeping on a phone, and not losing what's typed**:
  - Bank lines to reconcile are cards on a phone, and Review opens the form
    at full width under the line. Bills and invoices are two-line rows, with
    a Sort choice. The GST return shows its result and amount first, and
    every box's amount stays on screen. Pay runs show the latest 10, with
    Show more.
  - Leaving a half-typed invoice, bill, credit note, supplier credit note,
    quote, order, journal, bank line or GST adjustment asks first. An
    invoice or bill is also kept on the device as it's typed, and comes back
    after Back, a reload or a closed browser: only for the same person and
    organisation, for 30 days, and never over a version saved since. It's
    deleted once saved, on signing out, and when someone else signs in there.
    It isn't sent by itself.
  - Amounts can be typed or pasted as `$1,250.50`; `1,25` is marked beside
    its box. The server still takes plain numbers only.
  - The Contacts page shows 50 at a time, and invoices, bills and
    reconciling search for a contact as you type.
  - A page that's slow for 30 seconds says "Tohyee is taking a while"; only
    a lost connection says offline. The offline banner says records are kept
    on the device only where a form on the page keeps them, and not when the
    device's storage is refusing them.
  - Not yet tried on a real phone.

- **Offline work and safety without a signal**: safety reports with photos, pre-start checks, marking your
  action done, induction sign-offs, signing in and out, and the Log's
  records are kept on the device first and sent once when Tohyee can be
  reached, through the one queue (the Log's and safety's old localStorage
  drafts move into it). Photos are compressed copies with the phone's time
  and, if asked, where the phone was (tenant migration 0193); a photo's
  operation id is its file id, so it's never kept twice. A failed critical
  check shows **Fault on this device** at once; a changed checklist or
  induction makes a queued check or sign-off need attention; sign-ins keep
  the phone's time and show as **Pending**. Releasing machines and
  checking or closing actions always need a connection. Not yet tried on a
  real phone.

- **Tractor and spreader mode** (tenant migration 0197): Farm › Map › **Tractor mode** (also under More). Choose
  spreading, spraying, mowing or other work, the paddocks (or none, an
  **Unassigned paddock** job) and the equipment, whose working width and
  implement offset are saved as dated versions. **Start** opens a
  full-screen map (portrait phone or landscape tablet) with the GPS
  accuracy, a big **Working ON/OFF** separate from recording, **Pause**,
  **Finish**, follow and recentre, north up, the estimated worked area,
  overlap and share of the paddocks, and Safety's hazards and no-go zones as
  a reminder. It records only while Tohyee is on screen, keeping the screen
  awake where the browser allows, and says **NOT RECORDING** when the screen
  went off, GPS was lost or weak, or location permission was removed. Each
  GPS fix is kept on the device as it comes; Carry on picks a job up after
  Tohyee closed. Coverage is worked out from the width swept with Working
  ON, overlapping passes counted once, clipped to the paddocks, with GPS
  gaps, jumps and standing still shown as gaps, not invented coverage.
  **Finish** shows the map and numbers, takes the product, rate and
  quantity (marked entered, not measured) and sends the job through the
  device's one queue, with the same statuses as other work kept on the
  device; sending twice makes it once. With no
  connection the map's hazards can come from the farm's offline copy,
  with its age. On the website each job shows the track against the
  worked footprint, what happened when, the settings used, links to a
  fertiliser plan or a chemical, re-clipping to chosen paddocks,
  withdrawal, and **GeoJSON**, **GPX** and plain-text **Summary** exports.
  Everything says it's a phone GPS estimate, that Working ON/OFF is the
  operator's switch and that entered values aren't measured. Every change
  to a job's details is kept as a version with who, Tohyee's time and,
  for a correction (the wrong units, quantity or product), why; the
  **History** card and every export show earlier → new values. **Working
  was left ON?** marks a time as not working: the estimate leaves it out,
  the track stays as recorded. Jobs changed before this show "Earlier
  edits not recorded" (tenant migration 0205).
  Nothing posts to the books. Not tried in a real paddock or on a real
  phone yet.


- **Farm as its own app, from real phone use**: **Farm** is an app beside Accounting, CRM and
  Analytics (the app switcher, the phone menu and Ctrl K). Its top bar is
  Today, Map, Log, Safety, Effluent and More. Farm staff have Farm only.
  Permissions are unchanged; farm pages keep their addresses. The **Farm
  tabs** (Today · Map · Log · Safety · More) come from the farm pages'
  shared layout, so they're on every farm page: direct links, reloads,
  pages opened offline, and Farms and paddocks, Pasture, Soil and the
  calendar too. The page's tab is marked, the chosen farm stays, and pages
  leave room for the tabs and the phone's own bar. **More** shows
  the farm's pages the way a phone shows its apps: a grid of pictures with
  their names underneath, under the Farm menu's own headings (Paddocks and
  feed, Stock, Weather, Jobs and records, Year end and money, Apps and this
  device), Effluent first. The phone's ☰ menu draws Farm's More the same way.
  Both come from the one Farm menu, so a page added to it appears in each.
  **Mobs**, **Tasks** and **Rainfall** open with the same dark panel as the
  medicine cabinet (`FarmHero`): the farm's name, a few figures, and the
  page's own tiles to tap. Mobs shows each mob with its head, class and
  paddock (amber when it's in no paddock, red while a withholding is in
  force); Tasks shows what's overdue or due today; Rainfall shows each
  gauge's last reading (amber when it hasn't been read for a week).
  **Animals** shows the tagged animals in each mob beside the mob's head
  (tapping a mob lists its animals), and **Soil tests** shows the eight
  newest results with how many paddocks have been tested. Each tile has a
  small picture drawn in code (`farm-hero-art.tsx`): a gauge that fills to
  the reading, a pen with a dot per fifty head, an ear tag in the mob's tag
  colour, a pinned note, a soil core. **Pasture and feed** opens with the
  feed wedge drawn as a chart (a bar per paddock, highest cover first, the
  average as a dashed line), and **Fertiliser plans** shows each plan as a
  tile to open. **Weather** opens with a tile for each of the next seven
  days (high, low, rain, wind and the day's pictures; red while a frost or
  heavy-rain warning stands) over a chart of the next 48 hours' temperature
  and rain. **All farms compared** shows each farm's cover as a tile, amber
  when its last farm walk is over 14 days old. **Water** shows the farm's
  mapped pipes as tiles; tapping one sizes it, as the list below does. The
  water sums themselves are unchanged. They are first drafts; issue #121
  tracks better artwork and the pages still without a panel. The lists,
  forms and what they record are unchanged. **Safety** has a labelled
  **Emergency details** area (address, entrance, contacts to tap, 111 as a
  phone link); the large Call 111 button is gone. **Get Tohyee on this
  device** picks the steps for the browser it's opened in (Safari,
  Chrome, Edge, Samsung Internet, Firefox, Opera; iPhone, Android,
  computer), says it's a web app (the Android APK is offered beside it), says honestly where a
  browser can't install, and lists every other browser's steps. **Use my
  location** is on every map (farm map, paddocks, hazards, effluent,
  tractor mode's start): not asked, allowed, blocked, unavailable or timed
  out; accuracy; after a block, that browser's steps and **Check again**.
  It only moves the map on this device. **Tractor mode** says "Limited —
  keep Tohyee open and your screen unlocked while recording…" before
  Start and beside its controls (in a browser; the Android app says what it does instead). Not built here: farm members on the map
  (separate work). Checked in Chromium only; not on real
  phones, and not in a real Firefox or Safari.
- **Farm dairy effluent** (docs/FARM-EFFLUENT.md; tenant migration 0200): Farm › More › **Effluent**. Setup (owners and
  admins): systems (travelling irrigator, pods or K-line, slurry tanker or
  spreader, fixed sprinklers or rain gun), each a machine in Safety's
  equipment register with a starting checklist from DairyNZ's staff guides,
  so checks, faults, out of use and release follow Safety's rules; ponds and
  sumps with capacity, gauge marks and warning levels; effluent blocks and
  no-apply zones with buffers on the map; and the consent conditions,
  optionally started from an Otago Regional Council or Environment
  Southland template that fills in what the council's pages say, links
  them, and says "check against your own consent". Kept in the safety
  history (versions, nothing deleted, corrections marked), but not in the
  WorkSafe pack. Tohyee never says a farm complies and never sends anything
  to a council. Not yet reviewed by the owner.
  The **daily log** (farm staff and above, phone first, offline through the
  queue): runs started, shifted and stopped with pod or irrigator positions
  and times, photos with their time and place, the ponding and runoff check,
  weather and soil; depth as entered beside depth worked out from the
  system's settings; last moved on the map; pond readings with percent
  full, storage and days left and high or low warnings; days not applied
  and why; and counts against the consent's entered limits in neutral words.
  **Checks, faults and servicing**: Safety's pre-start checks on each
  system, faults reported with "don't use it" (out of use until released in
  Safety), servicing, repairs and Effluent WoF with the next ones worked
  out. **Incidents** with photos and actions for named people (Safety's
  actions), the consent's council contact as a prompt and "council told"
  recorded by a person; closed once the actions are checked. **Reminders**
  on Today and Effluent due on the farm calendar. Never sends anything to a
  council; no phone notifications yet.
  **Council pack**: a zip for a date range (summary against the entered
  limits, a map of applied areas, every record with its history, photos with
  their times and place, and a verify script), downloaded, never sent; the
  weekly copy can include effluent records if chosen; tanker or spreader
  runs can come from a tractor mode job (new Effluent operation).

- **Farm members on the map** (tenant migration 0207; not yet reviewed by the owner): on Farm › Map, **People on the
  map** lists who has chosen to share their location with that farm and
  draws them as initials avatars with an accuracy circle (no profile photos
  in Tohyee yet). **Share my location…** shows a short privacy notice, then
  shares for 1-12 hours (4 by default) until a time it states. Only while
  Tohyee is open on the phone (no background or locked-screen sharing).
  Every farm page shows a Sharing banner with **Stop sharing**. Markers
  updated in the last 5 minutes are solid ("Updated 2 min ago"); older ones
  are grey and dashed ("Last known 12 min ago (not live)"), and everything
  is "not live" for someone offline; a fix over 100 m out is drawn as an
  area, and one over 2 km isn't kept. Only members who work on that farm
  see it, enforced on the server; other farms and
  organisations are not found. Only the latest position is kept, deleted
  when sharing stops or ends and never kept beyond 24 hours; it isn't in
  backups, exports, Analytics or the offline pack. An AI app connected by
  someone who works on the farm can look up who's sharing and their latest
  position (`farm_people_locations`; the owner's decision), and the notice
  says so. Sharing started under the earlier notice, which said AI tools
  couldn't, was ended (migration 0346), and a page still showing an older
  notice can't start sharing until it's reloaded. Starting and
  stopping are in the audit trail, positions aren't.

- **Farm security cameras** (tenant migration 0212; built for the Reolink Go PT Plus but **not tried with a camera**; not yet reviewed by the owner; docs/FARM-SECURITY.md): Farm › More ›
  **Security**. Owners and admins add cameras to a farm (name, model,
  place on the farm map, the camera clock's time zone, notes) and make each
  one an upload login (shown once, kept as a hash). Cameras upload photos
  and clips by FTPS to Tohyee's own upload-only receiver, off until the
  server sets `TOHYEE_CAMERA_FTP_PORT` and a certificate; files are type
  checked, size limited, kept once per camera and stored on disk (not in
  the database or its backups). Each file is an event with the camera's
  time and when Tohyee got it. Events show as photo and clip tiles per farm
  or all farms, filtered by camera, kind, dates and kept, each marked
  **Photo only** or **Clip saved**; clips play in the page. Each camera's
  last upload is shown, with "No uploads from … since Tuesday" when quiet.
  Keep (incident, with a note), download and delete (asks first, audited),
  and per-farm retention with an hourly clean-up that skips kept events.
  Who sees cameras is chosen on People and roles (see, download, delete);
  owners and admins have all of it; farm assignments apply; every route
  and media address checks. The page always says cameras record staff and
  visitors. Not built: fetching clips from the camera's SD card, AI tags,
  live view, backing up the media folder. 4G cameras can't upload through
  remote access, so they use a camera post box (below) or, with a public
  address at home, direct uploads.

- **Camera post box** (tenant migration 0213; not tried on a real server or camera; not yet reviewed by the owner; docs/FARM-SECURITY.md): Farm › Security › **Post box** (owners
  and admins) walks through renting a small Ubuntu server, pasting a
  one-command install, and pasting its pairing code, each step with why,
  then shows what to type into the Reolink app per camera. Cameras upload
  by FTPS to the post box (Tohyee's own upload-only receiver, image
  `ghcr.io/willy-nz/tohyee-postbox`); each file is sealed to Tohyee's key
  on arrival. Every minute Tohyee calls out over HTTPS (certificate
  pinned, token kept encrypted), pushes the camera logins as hashes,
  downloads and ingests new files like direct uploads, and only then has
  the post box delete them. Status: connected, last collected, files
  waiting, disk space, errors (a changed certificate stops it loudly).
  Pairing and unpairing are audited.

- **Paddock photos and covers from photos** (tenant migration 0209): a cover reading on the Log, each paddock on a
  farm walk, and a new **Paddock photo** button (also **Add photo** on a
  paddock's card) take photos of the paddock. Each is a compressed copy with
  the phone's time and, if asked, where the phone was, kept through the
  device's queue like safety photos, so it waits without a signal and is
  kept once however often it's sent. A photo taken with a reading is linked
  to it whichever reaches Tohyee first. Every paddock card has a **Photo
  diary**: its photos by the day taken, beside that day's readings, each
  marked Measured or Estimate. Photos are seen and added like cover
  readings (farm staff and bookkeepers add, viewers look, on their own
  farms); a bookkeeper can remove one (hidden and kept).
  The person's **own AI** (an AI key or connected app) can list photos
  waiting for an estimate (`list_pasture_photos_awaiting_estimate`), look
  at one (`get_pasture_photo`, the image, up to 3.5 MB), and with **Make
  drafts** propose a cover in kg DM/ha with how sure it is and why
  (`propose_pasture_cover_estimate`). The AI isn't given where the phone
  was or any reading. A proposal is shown as **AI estimate from a photo,
  not measured** on Pasture and feed › **Covers from photos** until a
  person accepts it as a reading, changes it first, keeps it beside the
  photo's own reading for comparison, or declines it; each decision is kept
  with who and when, and is made once. An accepted one is a reading by the
  method "AI estimate from a photo, not measured", counted as an estimate.
  Tohyee itself calls no AI and sends photos nowhere; with no AI connected
  the card says how to connect one, and covers are entered by hand.
  **Photo estimates beside other readings** shows, per farm and by method
  (plate meter, satellite, imports...), how far the AI's own figures were
  from other readings of the same paddock within 0-7 days (2 by default)
  over the last year: the average, the range and the count, in neutral
  words. It never adjusts an estimate. There's no Pasture.io connection
  yet: its readings can come in through the reading import.
- **Shorter help text with an (i) for more**.
  Long help paragraphs on about 70 screens and panels (settings and email
  setup, banking, invoices and bills, inventory, tax and payroll, farm,
  analytics, CRM, my mail and the AI page) now show a short line, with a
  small (i) button beside it that opens the rest. It opens by tap, click,
  Enter or Space, closes with Escape or a tap elsewhere, stays on screen on
  a phone, and printing shows the full text. Warnings, things that can't be
  undone and who-can-see-this notices still show in full.

## Not built yet, on purpose

These only arrive as working features. A screen that just records a status
someone types in (for example "backup completed") without doing the work
isn't acceptable, because people would trust it:

- switching people over to a restored copy (restores make a new
  organisation; moving people or retiring the original is done by hand)
- update runs and recovery incidents
- export jobs and downloads
- job executions
- AI suggestions
- import staging (other than bank statements and the one-file-at-a-time
  import checks, which save nothing), and importing transactions from before
  a conversion date
- automatic statement files from zipped files, Tohyee's own email addresses
  (there's no relay), checking a file's account number, or moving or
  deleting files after reading them
- bank feeds from providers other than Akahu, SimpleFIN, Stripe, PayPal and
  Wise, Akahu feeds for foreign-currency accounts (Akahu's transactions
  don't say their currency),
  an adjustment when splitting one posted transaction across several
  statement lines, and old Excel (.xls) files
- on foreign-currency documents (MC11): the reverse charge on imported
  services, supplier overpayments, payments through a bank account in a third currency (as
  ERP software, MC30), chargeable expenses on foreign-currency projects and
  projects in currencies without cents (MC70), approving repeating ones
  automatically without a rate from the exchange rates list, and sales on the
  payments GST basis; automatic exchange rates from anywhere but the ECB
  (an RBNZ or IRD set comes in as an uploaded file); also paying NZD
  documents from a foreign-currency statement line, standard-rated GST on
  foreign-currency spend and receive money, adjustments on foreign-currency
  lines, and transfers between two foreign-currency accounts
- GST: deferred-payment supplies of $225,000 or more on the payments basis
  (section 19D), checking payments-basis eligibility, and bad debt write-offs
- amending a filed GST return, imported goods (Customs GST), GST rates other
  than 15%, recording the GST payment or refund to IRD, and filing to IRD
  electronically
- an import or reverse-charge tax code (imported services under the
  reverse charge, EX16-EX25), and a default purchase tax code on expense
  claims (their suppliers aren't contacts), cash coding and bank rules
- sales platforms: Stripe sales (Square left out by the owner),
  WooCommerce product and customer sync and surcharges, Shopify chargeback holds, customers' addresses and companies,
  stock levels, and anything written back to the store
- stock "recomputation" (transfers between locations are built; editing or
  voiding a transfer, and transfers in transit, aren't)
- on sales orders (SO1-SO12, stage 1): reserving stock (committed
  quantities), deliveries and moving cost of sales to delivery (orders from won CRM opportunities, and from Shopify, SPC11, are built), line discounts, editing an
  approved order, closing single lines or reopening a closed order, credit
  notes giving quantities back, and printing or emailing orders

## Next, in rough order

- Reports (from the 4 Nov 2026 review): cash basis for the profit and loss
  and balance sheet, and management report packs (several reports, a cover
  and commentary as one PDF), as is common has. Not built yet.



0. Income tax, next stages: Wilfred's review of the worked examples
   (ITX1-ITX66) and the "paid towards" rule for a late-filed return (ITX6).

1. Supplier overpayments and prepayments (once the owner has decided how GST works
   on them).
2. Backdated stock movements with proper re-costing.
3. Stock depth: bins, lots and serial
   numbers, variants, assemblies, stock takes (the item list, locations and
   kits are built).
4. NZ payroll: IRD's employee details file, and
   the Employment Leave Act 2026 from 6 Aug 2028 once MBIE's guidance is
   out (employee records, IRD rates and calculations, pay items, pay runs,
   paying wages and IRD, bank files, payslips, the payday filing file,
   timesheets, payroll reports, Holidays Act leave and posting the leave
   liability are built).
5. The rest of foreign-currency documents (MC11): sales on the payments
   basis, and chargeable expenses on foreign-currency projects.
   Foreign-currency bank accounts, invoices, bills, credit notes, payments,
   overpayments, refunds, batch payments, quotes, repeating documents,
   purchase orders, stock, projects, CRM opportunities, standard-rated GST
   on documents and the exchange rates list are built (MC1-MC29,
   MC46-MC53, MC61-MC70, MC71-MC83), with
   rounding on its own account and revaluation per open document
   (MC31-MC43); a bank account in a third currency stays refused, as in
   ERP software (MC30).

## Guardrails

- Accounting behaviour follows `docs/ACCOUNTING-EXAMPLES.md`. New behaviour
  needs a worked example with numbers and a test before it ships.
- AI output, when it arrives, is suggestion-only and never posts on its own.
- Don't add screens or APIs that only record statuses a person types in.
