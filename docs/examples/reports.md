# Worked examples: Reports

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

Tests for some of these examples (the rest are named beside each example):

- `tests/integration/ledger.test.ts` (R2, R4, R5, L1-L4, C1-C5, C7, D1, D2,
  P1-P3)
- `tests/integration/balance-sheet-subtotals.test.ts` (P4, not yet approved)
- `tests/integration/financial-statements.test.ts` (SCE1, SCE2, SCF1-SCF4, not
  yet approved)
- `tests/integration/custom-reports.test.ts` (CR1-CR10)
- `tests/integration/reports-ledger.test.ts` (AGP1-AGP3, ATX1-ATX5, JR1-JR3)
- `tests/unit/ageing.test.ts`: the pure ageing maths (AGP1, CST1)

## Reports

The financial year ends on the last day of a month chosen in Settings
(default: 31 March, NZ's standard balance date). There are no year-end closing
journals; the balance sheet works profit out when it runs (see "Year end and
period close", YE1-YE4).

- **P1** The trial balance always balances; totals of debits = credits.
  It's ERP software's trial balance (decided 1 Oct 2026, following common practice; see
  "Trial balance" under "Year end and period close", TB1-TB4): balance sheet
  accounts show every posting to the date, income and expense accounts only
  this financial year's, and earlier years' profit is in retained earnings.
- **P2** Balance sheet: assets = liabilities + equity + earnings from previous
  years + current year earnings (retained earnings is the retained earnings
  account plus earnings from previous years). With a 31 March year end, a balance sheet at
  31 Dec 2026 counts profit from 1 Apr 2026 as current year earnings. Sales of
  7.00 on 20 Jan and 5.00 on 10 Feb 2026 belong to the year that ended
  31 Mar 2026, so they show as **12.00** of earnings from previous years. With
  a December year end the same sheet shows **0.00** from previous years.
- **P3** Profit and loss: net profit = income - cost of sales + other
  income - expenses. Without a start date it covers the financial year to
  date, and then equals the balance sheet's current year earnings.
- **P4** Balance sheet current and non-current subtotals (not yet approved). Bank, current asset, inventory, credit card and current
  liability accounts are current; fixed asset, non-current asset and
  non-current liability accounts are non-current. Owner puts 5,000.00 into
  the bank (3000), buys a computer for 2,000.00 (1620), borrows 1,500.00 on a
  term loan (2800), and pays 200.00 of accounting fees (6010) on the credit
  card (2400). At the end of the month: current assets **4,500.00**,
  non-current assets **2,000.00**, total assets **6,500.00**; current
  liabilities **200.00**, non-current liabilities **1,500.00**, total
  liabilities **1,700.00**; net assets **4,800.00**, equal to total equity
  (5,000.00 introduced less the 200.00 loss). Only the layout changes: the
  totals are the same as before.
- **P5** Fixed assets at book value. A
  fixed asset type's accumulated depreciation account is added into its asset
  account's line on the balance sheet, so there's no accumulated depreciation
  line. Owner puts 5,000.00 into the bank (3000) and buys a computer for
  2,000.00 (1620; the Computers type's accumulated depreciation account is
  1630), and 400.00 of depreciation is posted (6300 / 1630). At the end of the
  month the fixed assets section has one line, 1620 **1,600.00**; total assets
  **4,600.00**, equal to total equity (5,000.00 less the 400.00 loss). An
  accumulated depreciation account whose asset account has nothing posted keeps
  its own line. Cost and depreciation are in the fixed asset register and the
  annual statements' depreciation schedule. The trial balance and ledger keep
  both accounts.

### Statement of changes in equity and statement of cash flows

Chosen by Claude on 14 Oct 2026 when the owner said to go with its judgement
; not yet reviewed. Both use one set of books. The financial year runs
1 Apr 2026 to 31 Mar 2027, starting from nothing, with no GST:

| # | Date | What happened | Debit | Credit | Amount |
|---|---|---|---|---|---|
| 1 | 1 Apr | Owner puts money in | 1000 Bank | 3000 Owner funds introduced | 5,000.00 |
| 2 | 5 Apr | Term loan drawn | 1000 Bank | 2800 Term loan | 1,500.00 |
| 3 | 10 Apr | Computer bought | 1620 Computer equipment | 1000 Bank | 2,000.00 |
| 4 | 1 Jun | Sales invoiced | 1100 Accounts receivable | 4000 Sales | 3,000.00 |
| 5 | 1 Jul | Customers pay part | 1000 Bank | 1100 Accounts receivable | 2,200.00 |
| 6 | 1 Aug | Expense bills | 6010 Accounting fees | 2000 Accounts payable | 1,350.00 |
| 7 | 1 Sep | Bills paid in part | 2000 Accounts payable | 1000 Bank | 1,050.00 |
| 8 | 31 Mar | Depreciation | 6300 Depreciation | 1630 Accumulated depreciation | 400.00 |
| 9 | 1 Oct | Owner drawings | 3100 Owner drawings | 1000 Bank | 300.00 |

Net profit is 3,000.00 - 1,350.00 - 400.00 = 1,250.00; the bank ends on
5,350.00.

- **SCE1** Statement of changes in equity, one column, for the year: equity
  at 1 Apr 2026 **0.00**; net profit **1,250.00**; then each equity
  account's movement under its own name: Owner funds introduced
  **5,000.00**, Owner drawings **(300.00)**; equity at 31 Mar 2027
  **5,950.00**, the balance sheet's total equity that day.
- **SCE2** Opening equity is the balance sheet's total equity the day
  before the period starts. For the year from 1 Apr 2027 with nothing more
  posted: opening **5,950.00**, profit 0.00, closing **5,950.00**.
- **SCF1** Statement of cash flows, indirect method. Cash is the bank
  accounts (a term deposit set up as a bank account counts as cash).
  Operating: net profit **1,250.00**, add back depreciation **400.00**,
  Accounts receivable **(800.00)**, Accounts payable **300.00**; net cash
  from operating **1,150.00**. Investing: Computer equipment
  **(2,000.00)**. Financing: Term loan **1,500.00**, Owner funds introduced
  **5,000.00**, Owner drawings **(300.00)**; net **6,200.00**. Net increase
  **5,350.00**; cash at the start **0.00**, at the end **5,350.00**.
  - Movements in current assets and liabilities are operating; this
    includes GST, credit cards, payroll liabilities and stock.
  - Interest paid and received stay in operating. NZ IFRS 18 moves interest
    paid to financing for periods from 1 Jan 2027, but special purpose
    reports for small businesses aren't bound by it.
  - Fixed and non-current assets are investing. Non-current liabilities and
    equity, including retained earnings posted to directly, are financing.
    A loan's current portion kept in a current liability account counts as
    operating.
- **SCF2** Depreciation is added back however it was posted, whether by a
  depreciation run or a hand journal with no bank line. Its accumulated
  depreciation isn't shown as investing. SCF1's numbers are the same either
  way.
- **SCF3** Selling the computer on 31 Mar 2027 for 1,800.00 cash: Dr Bank
  1,800.00, Dr 1630 400.00, Cr 1620 2,000.00, Cr 7030 gain 200.00. Net
  profit **1,450.00**. Operating takes the gain back out, **(200.00)**, and
  is still **1,150.00**. Investing: Computer equipment **(2,000.00)** and
  proceeds from disposals **1,800.00**, net **(200.00)**. The bank ends on
  **7,150.00**.
- **SCF4** A livestock revaluation (Dr livestock on hand 1,000.00, Cr
  change in livestock value 1,000.00) raises profit by 1,000.00 and is
  taken back out as non-cash. No cash moves: operating, investing and
  financing are as in SCF1. Unrealised exchange on foreign-currency bank
  accounts shows as the effect of exchange rates on cash. Opening-balance
  journals count as cash at the start.

### Custom reports

A custom report is a copy of a standard report (profit and loss or balance
sheet) that can be changed: its title, its columns, its rows, and extra
tables and notes (decided with the owner, 29 Sep 2026). It posts nothing and
changes no figures in the ledger; its numbers come from the same account
totals as the standard reports, worked out when it's opened.

- **Columns** are whole calendar periods ending on a month end: 1 to 12
  months, quarters (3 months) or years (12 months), newest first. Profit and
  loss columns cover each period; balance sheet columns are as at each
  period's last day. Options: a **difference** column (the first column less
  the second) with a **%** column (difference / the second column's amount,
  as a percentage rounded to 1 decimal place, halves away from zero; blank
  when the second column is 0.00), and for profit and loss only a **year to
  date** column (from the start of the financial year that the first
  column's period ends in). A profit and loss can also have a budget
  column and an actual less budget column (see "Budgets", BU7).
- **Rows** belong to a table. A **group** lists accounts, chosen by account
  type or by account code, each in its natural direction as on the standard
  reports (income as credits, costs as debits), with a total; it can show
  its accounts or just its total. A **formula** row adds and subtracts other
  rows of the same table (groups, formulas, earnings lines). A **heading**
  is just text. The balance sheet's **earnings** rows (previous years and
  current year) are worked out as on the balance sheet (P2). Rows can be
  renamed, moved up and down, added and deleted.
- A report can have several **tables** and **notes** (text blocks), in any
  order.
- Nothing is hidden: accounts with a balance that aren't in any group are
  listed under "Not in this report", and an account in more than one group
  is flagged, so a report that no longer adds up to the ledger says so.
- **Published** means a frozen copy: publishing keeps the figures, rows and
  columns as they were at that moment, and a published report never changes
  (the database refuses). The draft stays editable. Drafts and published
  reports can be archived and brought back; only drafts can be deleted.

Setup: the starting chart, a 31 March year end, and these journals (Dr / Cr,
all through 1000 Business bank account):

| Date | Journal |
| --- | --- |
| 1 Mar 2026 | Dr 1000 5,000.00 / Cr 3000 Owner funds introduced |
| 20 Mar 2026 | Dr 1000 500.00 / Cr 4000 Sales |
| 10 Apr 2026 | Dr 1000 1,000.00 / Cr 4000 Sales |
| 15 Apr 2026 | Dr 6010 Accounting fees 100.00 / Cr 1000 |
| 12 May 2026 | Dr 1000 1,500.00 / Cr 4000 Sales |
| 13 May 2026 | Dr 5000 Cost of goods sold 400.00 / Cr 1000 |
| 8 Jun 2026 | Dr 1000 1,200.00 / Cr 4000 Sales |
| 9 Jun 2026 | Dr 5000 300.00 / Cr 1000 |
| 20 Jun 2026 | Dr 6010 250.00 / Cr 1000 |
| 30 Jun 2026 | Dr 1000 20.00 / Cr 4200 Interest income |

- **CR1** A new custom report from **Profit and loss**, one month ending
  30 Jun 2026, has the rows Revenue (group: revenue accounts), Cost of sales
  (direct costs), Gross profit (formula: Revenue - Cost of sales), Other
  income, Expenses (expenses and depreciation) and Net profit (formula:
  Gross profit + Other income - Expenses). June: Revenue **1,200.00** (4000),
  Cost of sales **300.00** (5000), Gross profit **900.00**, Other income
  **20.00** (4200), Expenses **250.00** (6010), Net profit **670.00**, the
  same as the standard profit and loss for 1-30 Jun 2026.
- **CR2** Three monthly columns ending 30 Jun 2026, with difference, % and
  year to date (1 Apr - 30 Jun 2026):

  | Row | Jun 2026 | May 2026 | Apr 2026 | Difference | % | Year to date |
  | --- | ---: | ---: | ---: | ---: | ---: | ---: |
  | Revenue | 1,200.00 | 1,500.00 | 1,000.00 | -300.00 | -20.0 | 3,700.00 |
  | Cost of sales | 300.00 | 400.00 | 0.00 | -100.00 | -25.0 | 700.00 |
  | Gross profit | 900.00 | 1,100.00 | 1,000.00 | -200.00 | -18.2 | 3,000.00 |
  | Other income | 20.00 | 0.00 | 0.00 | 20.00 | (blank) | 20.00 |
  | Expenses | 250.00 | 0.00 | 100.00 | 250.00 | (blank) | 350.00 |
  | Net profit | 670.00 | 1,100.00 | 900.00 | -430.00 | -39.1 | 2,670.00 |

  The year to date equals the three months added up, and the March sale
  (last financial year) isn't in it.
- **CR3** Two quarterly columns ending 30 Jun 2026: Apr-Jun 2026 net profit
  **2,670.00**, Jan-Mar 2026 **500.00**, difference **2,170.00**, **434.0**%.
- **CR4** Changing rows (June, as CR1): renaming Revenue to "Sales" and
  showing its total only, and moving Expenses above Gross profit, change no
  figures. A new formula row "Trading result" = Gross profit - Expenses is
  **650.00**. A new group "Accounting fees" with account 6010 only is
  **250.00**, and 6010 is then flagged as in two groups. Deleting Other
  income is refused while Net profit uses it; after Net profit is deleted it
  works, and 4200 Interest income (**20.00** in June) is listed under "Not
  in this report".
- **CR5** A second table "Cash" with one group of account 1000 (as at the
  end of each column's period on a balance sheet; for profit and loss the
  movement in the period, so June: 1,200.00 + 20.00 - 300.00 - 250.00 =
  **670.00**) and a note "Figures are unaudited." sit after the first
  table, in that order; moving the note up puts it first.
- **CR6** A new custom report from **Balance sheet**, two monthly columns
  ending 30 Jun 2026, with difference and %: Assets **8,170.00** / **7,500.00**
  (1000), Liabilities **0.00** / **0.00**, Net assets (formula: Assets -
  Liabilities) **8,170.00** / **7,500.00**, Equity accounts **5,000.00** (3000),
  Earnings from previous years **500.00** / **500.00**, Current year
  earnings **2,670.00** / **2,000.00**, Total equity (formula) **8,170.00** /
  **7,500.00**; Net assets difference **670.00**, **8.9**%. The same as the
  standard balance sheet at 30 Jun and 31 May 2026. A year to date column is
  refused on a balance sheet.
- **CR7** Publishing CR2 keeps a frozen copy. After another sale of 100.00
  on 15 Jun 2026 (Dr 1000 / Cr 4000), the draft shows June Revenue
  **1,300.00** and Net profit **770.00**; the published copy still shows
  **1,200.00** and **670.00**. Changing or deleting a published report is
  refused, also by the database; archiving it and bringing it back works.
  A draft can be deleted.
- **CR8** Refused, and nothing is saved: a period end that isn't a month end
  (15 Jun 2026); 0 or 13 columns; a % column without a difference column; a
  difference column with only one period; a formula that uses itself, or two
  formulas that use each other; a formula using a row of another table; an
  unknown account code; an empty title, or one over 200 characters; a note
  over 5,000 characters; more than 20 tables and notes, or 100 rows in a
  table.
- **CR9** A custom report's figures for a column always equal the standard
  report for the same dates (P&L for its period; balance sheet at its last
  day), whatever the rows, as long as nothing is "Not in this report" or in
  two groups.
- **CR10** Viewers can open drafts and published reports; only bookkeepers
  and admins can create, change, publish, archive and delete them. Opening a
  report posts nothing.

### Transaction-style custom reports

The owner's direction (3 Oct 2026): as is common for the look (pick columns, reorder
them, Save as custom, draft or published), and as is common for custom
fields, which belong to a contact, a document or a line. Anything more
advanced (items by category, say) is done in Analytics, which has every
invoice line.

An account transactions, aged receivables or payables, sales by salesperson
or journal report can be saved as a custom report with its own title,
filters and ordered columns; the standard report is unchanged. Extra columns
only add information: they never change an amount or a total, and saving or
publishing posts nothing. Contact columns (email, addresses, phone, group,
contact fields) and document fields are offered on every one of these
reports. Line fields and tracking are only offered where each row is one
ledger line (account transactions and the journal report), so a cell never
mixes several lines' values. Sales post one ledger line per account and
tracking (TC3), so on account transactions an invoice's sales line shows its
tracking but not an invoice line's own field.

Setup: the custom-report journals above (CR1-CR10), advanced features on,
salesperson Aroha. Koru Ltd is a customer with email
`accounts@koru.example.nz`, billing address `1 Kauri Road, Dunedin`, group
`Trade`, contact field **Region** `Otago` and default salesperson Aroha.
Invoice INV-REPORT-1 for Koru Ltd, 20 May 2026, **100.00 + GST 15.00**, has
document field **Channel** `Web`; its one line (4000) has line field
**Project** `Fit-out` and Location `Dunedin`.

- **CR11** Account transactions for 4000, 1 April-31 May 2026, saved with
  Date, Source, email, address, group, Region, Channel, Project, Location,
  Credit and Balance: credits **1,000.00**, **1,500.00** and **100.00**,
  total credits **2,600.00**, the same as the standard report. The invoice's
  row shows `accounts@koru.example.nz`, `1 Kauri Road, Dunedin`, `Trade`,
  `Otago`, `Web` and `Dunedin`, with Project blank; the manual journals'
  rows have blank contact and Location cells.
- **CR12** Aged receivables as at 31 May 2026, saved with Region before
  Contact, then Channel, Current and Total: Koru Ltd **115.00** current,
  Region `Otago`, its invoice Channel `Web`; total **115.00**. Project and
  Location can't be added ("That report column isn't available.").
- **CR13** Sales by salesperson for May 2026 saved with Region and Channel:
  Aroha **1** invoice, sales **100.00**, credit notes **0.00**, net
  **100.00**, and the same total; the invoice shows `Otago` and `Web`.
  Project and Location can't be added.
- **CR14** A journal on 25 May 2026, Dr 6010 **50.00** (Project `Fit-out`,
  Location `Dunedin`) / Cr 1000 **50.00**. The journal report for that day
  saved with Project and Location shows `Fit-out` and `Dunedin` on the debit
  line and blanks on the credit line, and equals the standard journal
  report.
- **CR15** The CR12 report with Contact, email and Total, saved and then
  published (no journal is posted). After Koru's email changes to
  `ap@koru.example.nz`, a viewer opening the draft sees the new email and
  the published report still shows `accounts@koru.example.nz`; both total
  **115.00**.

### Editing a report's layout as is common (CR16-CR20)

following common practice, not yet reviewed (The owner's 4 Nov 2026 request for editing as is common's), except where it says it differs. "Edit
layout" on the standard profit and loss or balance sheet starts a draft
from the standard report's own rows and labels (Trading income, Cost of
sales, Gross profit, Other income, Operating expenses, Net profit). Setup:
the custom-report journals above, plus on 25 Jun 2026 Dr 6120 Motor vehicle
expenses **80.00** / Cr 1000, so June's net profit is **590.00**.

- **CR16** Grouping accounts. In the June layout, choosing 6120 under
  Operating expenses and "Group" as **Vehicle costs** adds a group of 6120
  after Operating expenses, leaves 6120 out of Operating expenses (which
  still takes any new expense account), and adds Vehicle costs wherever a
  formula used Operating expenses, with the same sign. Operating expenses
  **250.00**, Vehicle costs **80.00**, Net profit still **590.00**; nothing
  is counted twice or left out. Ungrouping is deleting the new group and
  taking 6120 off the left-out list.
- **CR17** × ÷ and % of. Three monthly columns ending 30 Jun 2026 (Jun,
  May, Apr), with the CR1 journals only (June net profit **670.00**):
  Gross margin % = Gross profit **% of** Trading income: **75.0%**,
  **73.3%** (1,100.00 / 1,500.00 = 73.333...), **100.0%**; Net margin % =
  Net profit % of Trading income: **55.8%** (55.833...), **73.3%**,
  **90.0%**. Expenses incl. GST = Operating expenses **×** 1.15: **287.50**,
  **0.00**, **115.00**. Cost per dollar of sales = Cost of sales **÷**
  Trading income: **0.25**, **0.27** (0.2666...), **0.00**. Other income ÷
  160 in June: 20.00 / 160 = 0.125 = **0.13** (halves away from zero).
  **Dividing by 0.00 is blank**, never an error: Cost of sales % of Other
  income is **1500.0%** in June and blank in May and April (other income
  0.00); a sum using a blank is blank. All in decimal maths: × and ÷ keep
  6 places and show 2 (money to the cent), a % shows 1. A % row can't be
  used by another formula (refused: "it's a %"), since adding a % to money
  mixes units. A difference column of a % row is in points (Jun less May
  1.7) and its % change is blank.
- **CR18** Default layout. The Edit layout draft, set as the default for
  the profit and loss, makes Reports show it with the toolbar's options:
  1-30 Jun 2026 gives the same Net profit **670.00** as the standard
  report; renamed Trading income to "Sales", Reports shows "Sales";
  compared with 1 previous month the columns are Jun 2026 and May 2026
  (**670.00** / **1,100.00**). There's one default per report; "Save as"
  keeps a named copy (a second draft), and setting that one replaces the
  first as default. **On purpose**, every version is kept as a
  draft. A published report can't be the default (it's frozen); archiving
  or deleting the default draft brings the standard layout back.
- **CR19** Hiding a row, page breaks and notes. Hiding Gross profit leaves
  it out of the report but Net profit, which uses it, is still **670.00**.
  A row can carry a note (up to 500 characters) shown under it, and a page
  break after it (printing and PDF start a new page). None of these changes
  a figure.
- **CR20** Favourites. Each person stars reports, standard or custom, to
  list them first in the report picker; another person's stars aren't
  shown. Starring something that isn't a report is refused.

- **CR21** Moving an account to another group (following common practice, not yet reviewed). The CR16 setup, in the standard June layout
  (Cost of sales **300.00**, Gross profit **900.00**, Operating expenses
  **330.00**, Net profit **590.00**). Dragging 6120 Motor vehicle expenses
  from Operating expenses onto Cost of sales (or ticking it and choosing
  **Move to** Cost of sales) gives Cost of sales **380.00** (5000 and
  6120), Gross profit **820.00**, Operating expenses **250.00** and Net
  profit still **590.00**: no formula changes, the two groups' totals move
  by the account's amount. Cost of sales still takes every direct costs
  account, and 6120 as well; Operating expenses still takes every new
  expense account, and leaves 6120 out. Nothing is counted twice or left
  out. Moving it back puts every figure back. A group of chosen accounts
  can't be emptied this way (move or delete the group instead). A layout
  where one group both leaves an account out and takes it is refused.
  An account moved into a group by account type that runs the other way
  counts against it and shows as a minus: 6120 moved into Trading income
  gives Trading income **1,120.00** (4000 **1,200.00**, 6120 **-80.00**),
  Gross profit **820.00**, Operating expenses **250.00**, Net profit still
  **590.00**. The same goes for a liability moved into an asset group. A
  group of chosen accounts adds its accounts up as before (CR5).
- **CR22** Edit layout's first save (following common practice, not yet reviewed; screen behaviour, checked by hand). **Edit layout** on a
  report with no layout of its own starts a draft; its first **Update
  layout** also makes it that report's default layout, so Reports shows the
  change straight away, and says so with how to go back. Versions are still kept and "Save as" still makes a
  named copy that isn't the default. A draft started any other way (Custom,
  Save as) only becomes the default with "Set as default layout".

- **CR24** Edit layout keeps the dates on screen (details following common practice, not yet reviewed). The
  profit and loss is shown for **1 Apr 2025 to 31 Mar 2026** and Edit
  layout is chosen: the new draft shows the **year** ending 31 Mar 2026
  (one column), not March alone, so its net profit is the year's. Shown
  with **Compare 1 year**, the draft has two year columns (to 31 Mar 2026
  and 31 Mar 2025); with year to date ticked, it keeps year to date. A
  quarter (1 Jan to 31 Mar 2026) gives a quarter column, a month a month
  column. Dates the editor can't show, such as **1 Apr 2025 to 15 Mar
  2026** (not a month end), **1 Apr to 31 Jul 2025** (4 months), or a
  quarter compared by month, start nothing and say why, so the person can
  choose whole periods. A balance sheet as at 31 Mar 2026 compared with 2
  earlier quarters starts with three quarter-end columns. The annual
  statements start the year with the prior year beside it. Nothing posts.

- **CR25** Save as draft and Publish from a report (details following common practice, not yet reviewed). On
  the profit and loss for **1 Apr 2025 to 31 Mar 2026**, **Publish** asks
  for a title, starting "Profit and loss, year ended 31 March 2026", and
  shows "For the year ended 31 March 2026" before anything is saved; it
  makes a draft and a published, frozen copy of the year (not March) in
  one step, and says it's in Reports › Published. **Save as draft** does
  the same without publishing, into Reports › Drafts, and doesn't open the
  editor. The report's own layout, comparison and tracking filter go with
  it; a report split into columns by a tracking category, or dates the
  editor can't show (CR24), is refused with the reason. The other standard
  reports (trial balance, aged payables, account transactions, journal
  report, budget vs actual, stock on hand, bank reconciliation and the
  rest) have the same two actions in place of "Save as custom report".
  Pressing Publish twice with the same request publishes once. The AI's
  draft tool takes the periods (a year, not a month) and says which dates
  they cover, and publish_custom_report publishes at Make and post.
  Nothing posts.

- **CR26** Putting accounts in order within a group (following common practice, not yet reviewed). In the
  CR16 setup's June layout, Operating expenses lists its accounts in code
  order. Dragging the last one to the top (or ticking it and choosing
  **Up** until it's first) lists it first; the rest keep their order.
  Every amount and total stays the same: Operating expenses **330.00**,
  Net profit **590.00**. The group remembers the order; an account added
  to it later goes after the ones put in order, in code order. Moving an
  account to another group takes it out of this group's order. Only the
  report's layout changes, not the chart of accounts.
- **CR23** Every account in the editor (following common practice, not yet reviewed). The editor lists each group's accounts that are in use
  even when they have nothing in the dates shown, greyed with no amount, so
  they can be moved or grouped too: in the CR16 setup for June, Operating
  expenses lists 6150 Rent (nothing in June) as well as 6010 and 6120, and
  its total is still **330.00**. They're never on the report itself, the
  Preview, a print or an export, and an account from the other statement
  (1000 on a profit and loss) is never listed.

### The layout editor (LE1-LE3, from a screenshot of the editor she's used to; Claude's details, not yet reviewed)

Tested in `tests/integration/custom-reports.test.ts` (LE3); LE1 and LE2 are
screen behaviour, checked by hand. Nothing posts.

- **LE1** A draft layout opens as an editor: one toolbar along the top with
  Text, Table, Section, Columns, Page break, then Up, Down and Delete, then
  Export (PDF, spreadsheet), and at the end Cancel and **Update layout**
  (which saves). The report is on the left; clicking a row, a table or a
  note, or a column heading, picks it, and its **Details** show on the
  right: a row's name, what it adds up, hide it, a new page after it, its
  note; a table's or note's page break; the columns. Up, Down and Delete
  act on what's picked. Text and Table add after what's picked; Section
  adds a heading after the picked row (in its table, or the first table).
  Cancel puts everything back to the last save.
- **LE2** The **Preview** tab beside Details shows the report as it prints,
  with the unsaved changes: hidden rows and empty groups left out.
- **LE3** Page break works on a row (as before) and now on a whole table or
  note too: printing and the PDF start a new page after it. On screen the
  editor shows a dashed "Page break" line. A page break must be true or
  left out; anything else is refused.

### Add column (LE4-LE9, 11 Nov 2026: "Add column menu: Date, Budget, Formula, Notes, Percentage, Variance"; Claude's details, not yet reviewed)

Tested in `tests/integration/custom-reports.test.ts`. The custom reports
setup (CR1): a profit and loss for June 2026 (one column, Jun 2026), with
a budget "Plan" holding 1,000.00 of sales (4000) in June. Nothing posts.

- **LE4** Columns › **Add column** offers Date, Budget, Formula, Notes,
  Percentage and Variance. Added columns come after the usual ones (the
  periods, difference, %, budget and year to date), in the order added,
  each with its own heading (or a default), up to 10. Each can use the
  columns before it. They're kept with the layout and print and export.
- **LE5** **Date**: any start and end date (a balance sheet: an as-at
  date). "May" (1-31 May 2026): revenue **1,500.00**, cost of sales
  **400.00**, net profit **1,100.00**. Its amounts open their transactions.
- **LE6** **Budget**: any budget for any dates (profit and loss only).
  "Plan" for June: revenue **1,000.00**, net profit **1,000.00**.
- **LE7** **Formula**: columns added and taken away. Jun 2026 + May:
  revenue **2,700.00**, expenses **250.00**, net profit **1,770.00**.
  **Notes**: text typed for each row (up to 200 characters), shown in the
  column: revenue "See note 2", the rest blank.
- **LE8** **Percentage**: a column as a % of one row in the same table,
  to one decimal place. Jun 2026 as a % of Revenue: revenue **100.0**, cost
  of sales **25.0**, gross profit **75.0**, other income **1.7**, expenses
  **20.8**, net profit **55.8**. Blank where the row is 0.00.
- **LE9** **Variance**: the first column less the second, with a heading;
  with "% of second" it's that difference as a % of the second column
  instead (blank when the second is 0.00). Jun 2026 less May: revenue
  **-300.00**, net profit **-430.00**; as % of second: revenue **-20.0**,
  net profit **-39.1**, other income blank. Jun 2026 less Plan: revenue
  **200.00**.

### Rounded figures (RND1-RND5, 15 Nov 2026: "Round stuff so it is not out by 1"; Claude's details, not yet reviewed)

A profit and loss or balance sheet layout can show its figures to the cent
(as before), or rounded to whole dollars, thousands or millions. other accounting software's
"hide decimals" rounds every figure by itself, so a total can be 1 or 2 away
from the lines above it; the owner doesn't want that. Here the lowest lines shown
are rounded (a half goes away from zero) and every total is added up from the
rounded lines, so every column adds. The cost is that a total can be a unit
or two away from the ledger's own total rounded by itself.

June 2026, 31 March year end. Journals on 10 June: owner funds 10,000.00 to
the bank; Sales 1,400.40 and Other revenue 1,400.40 banked; Advertising,
Accounting fees and Bank fees 300.40 each paid; Office equipment bought for
2,500.40; a Term loan of 1,500.50 banked.

- **RND1** Whole dollars, accounts listed. Sales 1,400 and Other revenue
  1,400, so Revenue is **2,800** (2,800.80 by itself would be 2,801). The
  three expenses are 300 each, so Expenses is **900** (901.20 by itself would
  be 901). Net profit is 2,800 - 900 = **1,900**.
- **RND2** A group shown as one line (its accounts not listed) is itself the
  lowest line, so it's rounded as one figure: Revenue as one line is
  **2,801**, and Net profit is then 2,801 - 900 = **1,901**.
- **RND3** Thousands: Sales 1 and Other revenue 1, so Revenue 2; each expense
  rounds to 0, so Expenses 0; Net profit **2**. Amounts are kept in dollars
  (2,000.00) and shown in the unit (2). A row that multiplies or divides
  money is a line of its own and is rounded; a % or a plain number isn't.
  Difference and variance columns are worked out from the rounded figures, so
  they add across too.
- **RND4** A rounded balance sheet still balances. To the cent: Bank
  10,899.70, Office equipment 2,500.40, Term loan 1,500.50, Owner funds
  10,000.00, current year earnings 1,899.60. In whole dollars: Bank 10,900 +
  Equipment 2,500 = assets 13,400; Term loan 1,501; Net assets **11,899**.
  Owner funds 10,000 plus earnings rounded by themselves (1,900) would give
  equity of 11,900, out by 1. So the **current year earnings line is the
  balancing figure**: it shows **1,899**, and Total equity is **11,899**. In
  thousands: Bank 11 + Equipment 3 = 14, loan 2, Net assets 12; funds 10, so
  earnings show 2 and Total equity 12. The earnings line can therefore differ
  by a unit or two from the rounded profit and loss's net profit. If the
  layout leaves a balance sheet account out or has one twice, or shows as one
  line a group whose accounts pull opposite ways, nothing is adjusted.
- **RND5** Rounding is "whole", "thousands" or "millions"; anything else is
  refused, and "none" means to the cent. Not rounded: transaction reports.
- **RND6** Cash flow and changes in equity layouts round the same way, and
  add up to the rounded cash (or equity) at each end. Same journals, June,
  whole dollars: Net profit 1,899.60 would be 1,900; Office equipment
  (2,500); Term loan 1,501 and Owner funds 10,000, so financing is 11,501.
  That adds to 10,901, but cash went from 0 to 10,899.70, which shows as
  10,900. So the **Net profit line is the balancing figure**: it shows
  **1,899**, operating activities 1,899, and the net change **10,900** =
  closing cash 10,900 less opening 0. A row that lists its lines is the
  sum of its rounded lines; one shown as a single figure is rounded once.
  Changes in equity in thousands: opening 0, Net profit 2, Owner funds 10,
  closing 12, with Net profit again taking any difference. If the exact
  statement doesn't reconcile, nothing is adjusted.
- **RND7** The year-end financial statements follow the default layouts,
  so a statement whose default layout is rounded prints in that layout's
  units, on screen and in the PDF, and says so under its heading. Same
  journals, profit and loss default layout in thousands, year ended 31
  March 2027: the heading reads "For the year ended 31 March 2027 · In NZD
  thousands"; Sales 1, Other revenue 1, Total Revenue 2, each expense and
  Total Expenses "-", Net profit 2. A statement with no rounded default
  layout prints to the cent as before, so one set can mix the two.

### Comparing periods, % of trading income and tracking filters (RX1-RX7)

following common practice, not yet reviewed (The owner's 4 Nov 2026 request for reports as is common's). The standard profit and loss and balance
sheet can show earlier periods beside the one chosen, a total and a year to
date, and a % of trading income; every financial report can be filtered by
a tracking value. Nothing is posted or stored; each column is the standard
report for its own dates (P3, CR9).

Setup: the custom-report journals above (CR1-CR10, 31 March year end).

- **RX1** Profit and loss for **1-30 Jun 2026** compared with **2 previous
  months**, newest first: columns Jun 2026, May 2026, Apr 2026 (oldest
  first, the default since RX7, shows the same columns the other way). Trading
  income 4000 **1,200.00 / 1,500.00 / 1,000.00**; cost of sales 5000
  **300.00 / 400.00 / blank**; gross profit **900.00 / 1,100.00 /
  1,000.00**; other income 4200 **20.00 / blank / blank**; operating
  expenses 6010 **250.00 / blank / 100.00**; net profit **670.00 /
  1,100.00 / 900.00**, the same as CR2. With **Total** the net profit total
  is **2,670.00**, the three columns added up. Compared with 1 previous
  quarter instead, the columns are 1 Apr-30 Jun 2026 (**2,670.00**) and
  1 Jan-31 Mar 2026 (**500.00**), as CR3. Compared with 1 previous year:
  1 Apr-30 Jun 2026 **2,670.00** and 1 Apr-30 Jun 2025 **0.00**.
- **RX2** Dates that aren't whole months move back by the period with the
  same days: **1-20 Jun 2026** with 1 previous month is compared with
  **1-20 May 2026**: net profit **650.00** (1,200.00 - 300.00 - 250.00) and
  **1,100.00** (1,500.00 - 400.00). A whole month stays a whole month: 1-31
  May with 1 previous month is compared with 1-30 Apr. **Year to date**
  for June with 1 previous month: Jun 2026 **670.00**, May 2026
  **1,100.00**, Year to date (1 Apr-30 Jun 2026) **2,670.00**; it doesn't
  include March's 500.00 sale (last financial year).
- **RX3** Balance sheet as at **30 Jun 2026** compared with **1 previous
  month**: columns 30 Jun 2026 and 31 May 2026; net assets **8,170.00 /
  7,500.00**, earnings from previous years **500.00 / 500.00**, current year
  earnings **2,670.00 / 2,000.00**, total equity **8,170.00 / 7,500.00**,
  as CR6. Total and year to date columns are refused on a balance sheet
  (each column is already a balance on a date). At most 11 earlier periods
  (12 columns, as custom reports).
- **RX4** **% of trading income** (each amount column gets a % column
  beside it): each line and total divided by that column's total trading
  income, times 100, to **1 decimal place**, halves away from zero, using
  decimal maths. June 2026: Sales **100.0%**, cost of sales **25.0%**,
  gross profit **75.0%**, interest income 20.00 / 1,200.00 = 1.666...
  = **1.7%**, accounting fees 250.00 / 1,200.00 = 20.833... = **20.8%**, net
  profit 670.00 / 1,200.00 = 55.833... = **55.8%**. A column with no trading
  income (e.g. **1-28 Feb 2026**) shows its % cells **blank**, never an
  error or 0.0%. A negative amount gives a negative % (a 60.00 credit on a
  cost of sales account is -5.0% of 1,200.00).
- **RX5** Tracking filter. A Location category with Otago and Canterbury.
  On **15 Jun 2026** a journal Dr 1000 **300.00** / Cr 4000 **300.00**, both
  lines tagged **Otago**. Filtered to Location: **Otago** (the value and
  everything under it, as TC8): the profit and loss for June shows Sales
  **300.00** and net profit **300.00**; the balance sheet at 30 Jun 2026
  shows 1000 **300.00**, current year earnings **300.00**, net assets and
  total equity **300.00** (balances); the trial balance shows 1000 Dr
  **300.00** and 4000 Cr **300.00**. Filtered to **Not set**: everything
  else, so the June profit and loss shows Sales **1,200.00** and net profit
  **670.00**, and the two filtered profits add up to the unfiltered
  **970.00**. A balance sheet filter only balances when both sides of each
  journal are tagged; when they aren't, the report says it doesn't balance
  rather than hiding it. A value from another category is refused.
- **RX6** Budget vs actual with a tracking filter. For a budget with no
  tracking value, filtering actuals to Otago shows the Otago actuals against
  the **whole** budget, and the report says so. For a budget set up for a
  tracking value, the filter is that value (a different one is refused):
  its actuals are already only that value's lines (BU6).
- **RX7** Oldest first (4 Nov 2026: "I want to be able to go oldest to newest month on the right"; other accounting software shows newest first and has no setting, so the default is the owner's choice). RX1's June with
  2 previous months, Total, Year to date and % of trading income: columns
  **Apr 2026, %, May 2026, %, Jun 2026, %, Total, %, Year to date, %**.
  Sales **1,000.00 / 1,500.00 / 1,200.00**, Total and Year to date
  **3,700.00**; net profit **900.00 (90.0%) / 1,100.00 (73.3%) / 670.00
  (55.8%)**, Total **2,670.00 (72.2%)**, Year to date **2,670.00
  (72.2%)**. Every figure and row is the same as newest first; only the
  period columns swap round. The balance sheet of RX3: **31 May 2026
  (7,500.00), 30 Jun 2026 (8,170.00)**. The report's period, heading and
  each amount's link (its column's dates) don't change.

## Aged payables (examples not yet approved by the owner)

Written overnight from common practice for aged payables and NZ practice, as the mirror of
aged receivables (RC9-RC11); the owner hasn't approved them yet. What the
organisation owes each supplier as at a date: each approved bill's amount
due (its total less supplier payments and supplier credit applied on or
before the date, not voided or removed by then), put in a bucket by days
past its **due date** (current, 1-30, 31-60, 61-90, over 90; a bill due on
the date is current), less supplier credit notes not yet applied or
refunded. Bills dated after the date, or voided on or before it, don't
count. Supplier overpayments and prepayments aren't built, so supplier
credit notes are the only credit. The total equals accounts payable (2000)
on the balance sheet at the date; the report shows the ledger balance
beside it and any difference. Viewers can see it. Suppliers have no parents,
so there's no roll-up.

Setup: GST 15%. Paw Supplies: bill PS-101, 200.00 + GST = **230.00**, dated
1 Mar 2026, due 31 Mar, with **30.00** paid on 10 Apr. Kiwi Freight: bill
KF-1, 300.00 + GST = **345.00**, dated 1 May, due 15 May; bill KF-2,
100.00 + GST = 115.00, dated 1 May, due 15 May, voided 10 May; supplier
credit note KF-CR1, 20.00 + GST = **23.00**, dated 1 Jun, not applied.
Rata Print: bill RP-1, 100.00 + GST = **115.00**, dated 20 Jun, due 20 Jul;
RP-2, 200.00 + GST = **230.00**, dated 21 Jul, due 20 Aug; RP-3 dated
5 Aug.

- **AGP1** As at **31 July 2026**: PS-101 **200.00** (122 days, over 90);
  KF-1 **345.00** (77 days, 61-90) and KF-CR1 credit **23.00**; RP-1
  **115.00** (11 days, 1-30); RP-2 **230.00** (current). KF-2 (voided) and
  RP-3 (dated later) don't count. Totals: current **230.00**, 1-30
  **115.00**, 31-60 **0.00**, 61-90 **345.00**, over 90 **200.00**, credit
  **23.00**, total **867.00**, the same as account 2000 on the balance sheet
  at 31 July 2026 (difference **0.00**). Rows by name: Kiwi Freight
  **322.00**, Paw Supplies **200.00**, Rata Print **345.00**; each opens to
  its bills and credit.
- **AGP2** As at **30 June 2026**: RP-1 is current (**115.00**), KF-1 is 46
  days overdue (31-60, **345.00**), PS-101 91 days (over 90, **200.00**),
  credit **23.00**, total **637.00** (= 2000 at 30 June).
- **AGP3** Later changes don't rewrite an earlier date: KF-CR1's 23.00
  applied to KF-1 on 5 Aug leaves Kiwi Freight at **322.00** as at 31 July
  (345.00 due, 23.00 credit) and at 5 Aug (**322.00** due, no credit).
  Voiding PS-101's payment on 10 Aug leaves Paw Supplies at **200.00** as
  at 31 July; as at 10 Aug it's **230.00**.

### Not supported yet (refused rather than guessed)

- Ageing by bill date instead of due date (other accounting software offers both; this uses the
  due date, like aged receivables).
- Supplier overpayments and prepayments (not built, waiting on the owner's GST decision), and parent suppliers.

## Account transactions (examples not yet approved by the owner)

Written overnight from common practice for account transactions report (general ledger
detail); the owner hasn't approved them yet. For one account, or every account,
and a date range: the **opening balance** (every posting before the start
date; for an income or expense account only those since the start of the
financial year, ATX6), each **posted journal line** in the range in date order (date, the
source with a link to it, description, contact, debit, credit and the
running balance), and the **closing balance**. Balances are debits less
credits, so a credit balance is negative (shown as "Cr" on screen). A
balance sheet account's closing balance is its trial balance line at the
end date; since the trial balance following common practice (TB1-TB4), an income or
expense account's trial balance line is its debits less credits from the
first day of the financial year, and retained earnings' is its closing
balance plus earlier years' profit (worked out, never posted, so never a
line here). In ATX1-ATX3 nothing was posted before the financial year, so
every closing balance is the trial balance line.
Voids and corrections are their own lines on their own dates; nothing is
netted off. Without a start date the range starts at the beginning of the
end date's financial year. With Advanced reporting's tracking on, a
**tracking filter** (a value and everything under it, like the custom
profit and loss, TC8) keeps only lines tagged with it, opening balance
included. With every account, accounts with no balance and no lines are left
out. Viewers can see it.

Setup (31 March year end, GST 15%): a manual journal OPEN on 15 Mar 2026,
Dr 1000 **5,000.00** / Cr 3000 **5,000.00**. INV-0001 to Koru Ltd, 100.00 +
GST = **115.00**, dated 10 Apr; paid **115.00** into 1000 on 20 Apr. Bill
PS-101 from Paw Supplies, 200.00 + GST = **230.00** to 6010, dated 25 Apr
(approved by a bookkeeper); paid **230.00** from 1000 on 15 May. INV-0002 to
Koru Ltd, 50.00 + GST = **57.50**, dated 30 Apr, voided 5 May.

- **ATX1** Account 1000, 1 Apr - 31 May 2026: opening **5,000.00**; 20 Apr
  "Payment on invoice INV-0001", Koru Ltd, debit **115.00**, balance
  **5,115.00**; 15 May "Payment of bill PS-101", Paw Supplies, credit
  **230.00**, balance **4,885.00**; closing **4,885.00**, debits **115.00**,
  credits **230.00**. The trial balance at 31 May has 1000 at a debit of
  4,885.00, and 5,000.00 + 115.00 - 230.00 = 4,885.00. Each line links to
  its invoice or bill.
- **ATX2** Account 4000, same range: opening **0.00**; 10 Apr "Invoice
  INV-0001" credit **100.00**, balance **-100.00**; 30 Apr "Invoice
  INV-0002" credit **50.00**, balance **-150.00**; 5 May "Void of invoice
  INV-0002" debit **50.00**, balance **-100.00**; closing **-100.00** (the
  trial balance's credit of 100.00).
- **ATX3** Every account, to 31 May with no start date (so from **1 Apr
  2026**): 1000 **4,885.00**, 1100 **0.00** (four lines), 2000 **0.00**,
  2100 **15.00** (Cr 15.00, Dr 30.00, Cr 7.50, Dr 7.50), 3000
  **-5,000.00** (opening only, no lines), 4000 **-100.00**, 6010
  **200.00**; nothing else is listed. Debits and credits in the range are
  both **805.00** (the six journals' totals), and every closing balance
  matches the trial balance at 31 May.
- **ATX4** Tracking (Advanced reporting on; Location Otago > Dunedin, and
  Canterbury): INV-0001 of 12 May has a line of 100.00 tagged Dunedin and a
  line of 40.00 tagged Canterbury, both to 4000. Account 4000 filtered to
  Location: **Otago**: one line, credit **100.00**, closing **-100.00**;
  filtered to Canterbury: credit **40.00**; unfiltered: both lines,
  closing **-140.00**. A value from another category is refused.
- **ATX5** Corrections: a manual journal "Fees" on 1 May, Dr 6010 **80.00** /
  Cr 1000 80.00, corrected on 10 May to 6100. Account 6010 for May: opening
  **200.00** (PS-101); 1 May "Manual journal Fees" debit **80.00**
  (**280.00**); 10 May "Reversal REV-Fees" credit **80.00** (**200.00**);
  closing **200.00**. Account 6100: 10 May "Replacement Fees" debit
  **80.00**. Each links to its journal.
- **ATX6** Income and expense accounts start each financial year at
  **0.00** (following common practice, not yet reviewed), the same rule as
  the trial balance (TB2): their opening balance is only this financial
  year's postings before the start date, not earlier years' profit, which
  is in retained earnings. With the custom-report journals (CR1-CR10; 20 Mar
  2026 sale of 500.00 in last year): account 4000 for **1-30 Apr 2026**:
  opening **0.00** (before: -500.00), 10 Apr credit **1,000.00**, closing
  **-1,000.00**; for **1-31 May 2026**: opening **-1,000.00** (April only),
  12 May credit **1,500.00**, closing **-2,500.00**, the trial balance's
  credit of 2,500.00 at 31 May. Balance sheet accounts are unchanged: 1000's
  opening on 1 May 2026 is every posting before it, **6,400.00**. A range
  that starts in one financial year and ends in the next (1 Mar-30 Apr
  2026) opens from the first year (20 Mar sale included) and runs on
  without restarting at 1 April; its closing balance is then not the trial
  balance's, and the report says so.
- **ATX7** What posted each line, and keeping one kind (following common
  practice, not yet reviewed). Every line carries the **kind of source**
  that posted it, in a word or two, apart from its number: Invoice, Credit
  note, Customer payment, Customer refund, Bill, Supplier credit note, Bill
  payment, Supplier refund, Bank transaction, Transfer, Expense claim,
  Fixed asset, Payroll, Manual journal, Correction, Stock movement, FX
  revaluation, Opening balances, Shopify sale, Spreading, Workshop job cost.
  A payment for one invoice and a payment for several are both a Customer
  payment; a void keeps its document's kind and its reference says "Void
  of". The Source column shows the kind and the Reference column the
  number. Account 1000, 1 Apr - 31 May 2026 (ATX1): 20 Apr **Customer
  payment** INV-0001; 15 May **Bill payment** PS-101. Account 4000 (ATX2):
  **Invoice** INV-0001, **Invoice** INV-0002, **Invoice** "Void of
  INV-0002". The report can keep the lines from chosen kinds only. Nothing
  else changes: the opening balance, each line's balance and the closing
  balance are still the account's own, counting the lines left out, and
  the debit and credit totals are of the lines shown. Account 1000 with
  only **Bill payment**: opening **5,000.00**; one line, 15 May PS-101
  credit **230.00**, balance **4,885.00** (not 4,770.00: the 115.00
  received on 20 Apr still counts); closing **4,885.00**; debits **0.00**,
  credits **230.00**. With every account listed, an account with no line
  of that kind is left out: only **Invoice** leaves out 1000. The filter
  offers the kinds that have a line in the accounts and dates asked for.

- **GL1** The **General ledger** report (Reports › General ledger; not yet reviewed) is Account transactions
  for every account that has an opening balance or a line in the range, in
  code order; an account with neither is left out. Each shows its opening
  balance (ATX6), lines and closing balance, and debits equal credits across
  the report. Example (31 March year end): 1,000.00 owner funds into the
  bank on 1 Apr 2026 and a 230.00 expense (6010) on 5 May 2026. For **1-31
  May 2026**: 1000 opening **1,000.00**, credit **230.00**, closing
  **770.00**; 3000 opening **(1,000.00)**, no lines, closing
  **(1,000.00)**; 6010 opening **0.00**, debit **230.00**, closing
  **230.00**; no other accounts; total debits and credits **230.00**.

- **CRS1** A custom report can start from every standard report (not yet reviewed). Trial balance, stock valuation, bank
  reconciliation and budget vs actual start as list reports of that
  report's own figures, so they always match it (changes in equity starts
  as a layout, CEL1-CEL5): with the
  journals 1,000.00 owner funds into the bank (1 Apr 2026) and a 230.00
  expense (6010, 5 May 2026), the trial balance custom report at 31 May
  2026 has 1000 debit **770.00**, 3000 credit **1,000.00**, 6010 debit
  **230.00**, totals **1,000.00** each. Started from Reports › Custom, the
  date is the end of this month and a bank reconciliation or budget vs
  actual uses the first bank account or the latest budget; Save as custom
  report on those reports keeps the account, budget and dates chosen.
  General ledger starts as Account transactions for all accounts, titled
  General ledger; Annual financial statements opens its report, whose
  statements follow the layouts.

### Not supported yet (refused rather than guessed)

- Filtering by contact or by source type, and exporting to CSV or Excel
  (the browser's print works).
- Foreign-currency amounts (journals are in the base currency).

## Journal report (examples not yet approved by the owner)

Written overnight from common practice for journal report; the owner hasn't approved it yet.
Every journal posted in a date range, oldest first (by date, then the order
they were posted), each with its lines (account, description, debit,
credit, tracking), where it came from (the document, payment, refund or
bank transaction, with a link, or the journal itself), and who posted it
and when. "Who" is the signed-in user stored on the journal when it's
posted, the same person as its `ledger.journal_posted` audit event; for a
document that's whoever approved, paid, voided or refunded it. Each journal
balances, so the report's debits equal its credits. At most 2,000 journals
are listed; the report says when there are more and asks for a shorter
range. Viewers can see it.

Setup: the account transactions setup (ATX).

- **JR1** 1 Apr - 31 May 2026: six journals, in order: 10 Apr "Invoice
  INV-0001" (Dr 1100 115.00 / Cr 4000 100.00 / Cr 2100 15.00); 20 Apr
  "Payment on invoice INV-0001" (Dr 1000 / Cr 1100 115.00); 25 Apr "Bill
  PS-101" (Dr 6010 200.00 / Dr 2100 30.00 / Cr 2000 230.00), posted by the
  **bookkeeper** who approved it; 30 Apr "Invoice INV-0002" (57.50); 5 May
  "Void of invoice INV-0002" (57.50 the other way); 15 May "Payment of bill
  PS-101" (230.00). Debits and credits both **805.00**. Each journal's
  "posted by" is the same user as its audit event.
- **JR2** From 1 Mar 2026 the OPEN journal (15 Mar, **5,000.00**, "Manual
  journal OPEN") comes first and the totals are **5,805.00**. 1-30 June has
  no journals (totals **0.00**). A start date after the end date is refused.
- **JR3** Corrections list the reversal and the replacement as their own
  journals (ATX5): 1 May "Manual journal Fees", 10 May "Reversal REV-Fees"
  and "Replacement Fees".
