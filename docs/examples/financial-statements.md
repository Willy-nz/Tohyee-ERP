# Worked examples: Financial statements and performance reports

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

Tests for some of these examples (the rest are named beside each example):

- `tests/integration/financial-statements-pdf.test.ts` (FS1, FS2, not yet
  approved)
- `tests/integration/performance-reports.test.ts` (NPR1-NPR11, not yet
  approved)

## Tier 3 and Tier 4 performance reports (NPR1-NPR10 chosen by Claude on 15 Oct 2026 when the owner said to use judgement, not yet reviewed)

Tested in `tests/integration/performance-reports.test.ts`. From XRB's
*Reporting Requirements for Tier 3 Not-for-Profit Entities* and *Tier 4
Not-for-Profit Entities* (periods beginning on or after 1 April 2024) and
Charities Services' Tier 4 (NFP) template, read 15 Oct 2026. Tohyee doesn't
decide an entity's tier (XRB's thresholds and rules decide that); the
organisation chooses its format, and the report says which standard it
follows. Nothing posts.

- **What's in each report:**
  - Tier 3 (accrual): entity information; statement of service
    performance; statements of financial performance, financial position
    and cash flows; accounting policies and notes.
  - Tier 4 (cash): entity information; statement of service performance;
    statement of cash received and cash paid; basis of preparation and GST;
    notes, including significant assets and liabilities.
  - Every statement has last year beside this year.
- **Categories:** each account is put in one of XRB's minimum categories
  (Tier 3 paragraphs A60, A89, A108, A154, A175). Tier 4 uses the same
  choices with the template's wording. Until someone chooses, Tohyee
  suggests one from the account type (revenue: Other revenue; expenses:
  Other expenses; bank and credit cards: Cash; accounts receivable and other
  current assets: Debtors and prepayments; inventory: Inventory; fixed
  assets: Property, plant and equipment; other non-current assets: Other
  assets; payroll payables: Employee costs payable; other current
  liabilities: Creditors and accrued expenses; non-current liabilities:
  Loans; equity: Accumulated surpluses or deficits), and the screen counts
  the accounts still on a suggestion.
- **Cash:** cash is the accounts in Cash or Bank overdraft, so a credit card
  counts as cash and spending on it is shown by what it was spent on. Each
  movement in cash is put in the category of what it was for:
  - the other side of the entry (a grant received straight into the bank
    is General grants);
  - for a customer or supplier payment, the lines of the invoice or bill it
    paid, in proportion;
  - for a payroll payable, employee costs;
  - for property, plant and equipment, investments, loans and capital, the
    "other activities" lines;
  - a balance sheet account can be given an operating category for its
    cash (subscriptions received in advance, to Membership fees);
  - anything else, Other cash received or Other payments.
- **GST:** amounts exclude GST. When the organisation is registered, GST
  collected and paid and GST paid to or refunded by IRD are one line, Net
  GST received or (paid).
- **Service performance:** entity information (legal name, type, registration
  number, purpose, structure, main sources of cash and resources, reliance
  on volunteers) and, for each year, the key activities with their
  measures, this year and last.

Setup: Harbourview Bowling Club Incorporated, a registered charity, not
registered for GST, year ending 31 March. Categories chosen: 4010
Subscriptions (Membership fees and subscriptions), 4020 Bar sales (Revenue
from commercial activities), 4030 Gaming trust grants (General grants),
4040 Donations (Donations, koha, bequests and other general fundraising
activities), 4200 Interest (Interest, dividends and other investment
revenue), 5200 Bar purchases (Expenses related to commercial activities),
6200 Greenkeeper wages (Employee remuneration and other related expenses),
6400 Green maintenance (Other expenses related to service delivery), 2450
Subscriptions in advance (Deferred revenue, its cash as Membership fees).
6110 Power and 6300 Depreciation are left on the suggestion, Other
expenses. 1 Apr 2025 to 31 Mar 2026:

- Opening balances: bank **12,000.00**, mower (1700) **8,000.00**,
  accumulated surpluses (3200) **20,000.00**.
- Subscriptions invoiced 1 Apr: **6,000.00**; **5,700.00** received in the
  year. Bar sales banked **9,500.00**. Gaming trust grant **5,000.00**.
  Donations **750.00**. Interest **120.00**. Next year's subscriptions
  received early **450.00** (to 2450).
- Bar purchases billed **4,200.00**, **3,900.00** paid. Wages paid
  **6,000.00**. Green maintenance paid **3,800.00**. Power paid
  **1,450.00**. Depreciation **1,000.00**. A roller bought for **2,500.00**
  (1700).

- **NPR1** Tier 3 statement of financial performance: revenue Donations
  **750.00**, General grants **5,000.00**, Membership fees and subscriptions
  **6,000.00**, Revenue from commercial activities **9,500.00**, Interest
  **120.00**, total **21,370.00**; expenses Employee remuneration
  **6,000.00**, Expenses related to commercial activities **4,200.00**, Other
  expenses related to service delivery **3,800.00**, Other expenses
  **2,450.00**, total **16,450.00**; surplus **4,920.00**. Categories with
  nothing in either year aren't shown.
- **NPR2** Tier 3 statement of financial position at 31 Mar 2026: Cash and
  short-term deposits **15,870.00**, Debtors and prepayments **300.00**
  (current); Property, plant and equipment **9,500.00** (non-current);
  total assets **25,670.00**. Creditors and accrued expenses **300.00**,
  Deferred revenue **450.00**; total liabilities **750.00**. Net assets
  **24,920.00** = Accumulated surpluses **24,920.00**.
- **NPR3** Tier 3 statement of cash flows: received Donations **750.00**,
  General grants **5,000.00**, Membership fees **6,150.00** (5,700.00 +
  450.00), Gross sales from commercial activities **9,500.00**, Interest
  **120.00**; paid Employee remuneration **6,000.00**, Payments related to
  commercial activities **3,900.00**, Other payments related to service
  delivery **3,800.00**, Other payments **1,450.00**; net cash from
  operating activities **6,370.00**. Payments to acquire property, plant
  and equipment **(2,500.00)**. Net increase **3,870.00**; opening cash
  **12,000.00**; closing **15,870.00**, the same as cash in NPR2.
- **NPR4** Tier 4 statement of cash received and cash paid, the same year:
  opening balance **12,000.00**; cash received from operating activities
  Donations, koha, bequests and other fundraising **750.00**, General
  grants received **5,000.00**, Membership fees and subscriptions
  **6,150.00**, Sale of goods or services **9,500.00**, Interest or
  dividends received **120.00**, total **21,520.00**; cash paid Employee
  remuneration **6,000.00**, Costs related to sale of goods or services
  **3,900.00**, Other costs related to delivery of entity objectives
  **3,800.00**, Other cash paid **1,450.00**, total **15,150.00**; surplus
  from operating activities **6,370.00**; Purchase of other assets
  **2,500.00**; increase in cash **3,870.00**; closing balance
  **15,870.00**, represented by 1000 Bank **15,870.00**.
- **NPR5** Tier 4 notes list significant assets and liabilities from the
  books as drafts to check: accounts receivable **300.00** and 1700
  Equipment **9,500.00**; accounts payable **300.00** and subscriptions in
  advance **450.00**.
- **NPR6** A customer payment is put in the categories of the invoice it
  paid: a 1,000.00 payment on an invoice of 600.00 subscriptions and
  400.00 bar sales is **600.00** Membership fees and **400.00** commercial
  sales. A payment of half that invoice is **300.00** and **200.00**.
- **NPR7** A credit card counts as cash: 200.00 of green maintenance put on
  the card is **200.00** Other payments related to service delivery, and
  paying the card from the bank moves nothing between categories.
- **NPR8** Registered for GST: a grant of 1,000.00 plus GST 150.00, green
  maintenance of 200.00 plus GST 30.00, and 50.00 paid to IRD show General
  grants **1,000.00**, Other payments related to service delivery
  **200.00** and Net GST received or (paid) **70.00**.
- **NPR9** The service performance statement shows the entity information
  and each activity's measures for both years: "Club days held" **52**
  (2025: **50**), "Members" **40** (2025: **37**), "Community open days"
  **4** (2025: **3**). Without any activities for the year, the PDF says
  the statement hasn't been written yet, so a draft can't pass for a
  finished report.
- **NPR10** Choosing Tier 3 or Tier 4 changes only what the PDF shows: the
  same books give the special purpose statements (FS1-FS3) when that's
  chosen. The report format and categories are recorded in the history.
- **NPR11** (added 15 Oct 2026, as is common keeps conversion balances out of
  the cash flows; not yet reviewed) Opening balances aren't cash received
  or paid. A journal entered as opening balances, or with a line on
  retained earnings or the opening balance (conversion clearing) account,
  isn't split into receipts and payments: the cash it moves shows on its
  own line, "Opening balances entered during the year". In the club's
  setup the 31 Mar 2025 journal (bank **12,000.00**, equipment
  **8,000.00**, retained earnings **20,000.00**) gives the 2025 column
  **12,000.00** on that line and no receipts, payments or equipment
  purchase; 2026 has none.

## Year-end financial statements (FS1-FS3 chosen by Claude on 14 Oct 2026 when the owner said to keep going, not yet reviewed)

Tested in `tests/integration/financial-statements-pdf.test.ts` and
`tests/unit/statement-amount.test.ts`. One PDF of special purpose
statements, with figures from the same functions as the report screens
(P1-P4, SCE1-SCF4). Nothing posts.

- **FS1** Contents, in order: a cover and the contents (pages since FS9,
  with the compilation report and depreciation schedule); statement of
  financial performance; statement of financial position (current and
  non-current subtotals, net assets); statement of changes in equity;
  statement of cash flows; notes. Every statement has this year and last
  year side by side, matched by account. An account used in only one year
  shows "-" in the other.
- **FS2** Notes start from drafts suited to the organisation: reporting
  entity, basis of preparation, changes in policies, GST (registered or
  not), and inventory, property plant and equipment, and livestock when
  they're used, then income tax and FS15's notes. Parts the preparer must fill in or confirm
  are in [square brackets]. Until notes are saved, the PDF marks them
  "DRAFT". Saved notes replace the drafts, and saving an empty list goes
  back to the drafts.
- **FS15** (The owner, 11 Nov 2026: default wording "most NZ accountants" use;
  checked against the Tax Administration (Financial Statements) Order 2014
  on legislation.govt.nz, 11 Nov 2026; Claude's wording, not yet reviewed)
  The special purpose drafts cover the Order's minimum requirements. The
  basis note names the Order (a small company, not in a group and with
  income and expenditure each of $30,000 or less, is exempt; trusts follow
  the Domestic Trusts Order 2022), says the statements are accrual and
  double-entry, and that last year's figures are shown. The GST note says
  whether amounts include GST. New notes at the end: interest and dividends
  received shown grossed up for resident withholding tax and imputation
  credits; a reconciliation to taxable income; transactions with associated
  persons (interest on their loans, advances to them, their services,
  rents and leases, intangible property); and the movements in
  shareholders' equity and current accounts. The fixed asset schedule the
  Order asks for is FS12's depreciation schedule. The figures in the new
  notes are [square bracket] placeholders: Tohyee doesn't fill them in yet.
- **FS3** Amounts print as in printed statements: 1,234.56; negatives in
  brackets, (300.00); nothing as "-".

### Annual financial statements as a report (FS4-FS7; the details are Claude's calls, not yet reviewed)

Tested in `tests/integration/financial-statements-report.test.ts`. The
setup is FS1's: 31 March year end; 5,000.00 owner funds and 1,000.00 sales
in the year to 31 Mar 2026; 3,000.00 sales and 1,350.00 expense (6010) in
the year to 31 Mar 2027.

- **FS4** Reports › Report › **Annual financial statements** (in the
  Financial statements group, after Cash flows) shows the year's statements
  on screen: the same statements, lines and figures as the PDF, in the same
  order, with this year and last year side by side. The PDF is made from
  what's shown. For the year to 31 Mar 2027: sales **3,000.00** and
  **1,000.00**; net profit **1,650.00** and **1,000.00**.
- **FS5** With a default profit and loss layout (Edit layout, then Set as
  default layout), the statement of financial performance follows it: its
  headings, groups and formula rows, in its order and with its labels, for
  this year and last year. A group showing accounts lists them under its
  label, then "Total" and the label. One that doesn't is one line. Hidden
  rows are left out, and a text block prints as a paragraph. Example: a
  layout with group "Sales" (account 4000, accounts not shown), group "Costs"
  (account 6010, not shown) and formula "Result" = Sales − Costs gives
  Sales **3,000.00** / **1,000.00**, Costs **1,350.00** / **-**, Result
  **1,650.00** / **1,000.00**. A default balance sheet layout does the same
  for the statement of financial position. With no default layout, FS1's
  standard lines are used.
- **FS6** **Edit layout** beside each of the two statements opens the profit
  and loss or balance sheet layout (bookkeepers and up), as on those
  reports. Changing it changes the statements and the PDF.
- **FS7** The notes are edited in the report: saved notes show and print;
  drafts are marked "DRAFT" until saved (FS2). Viewers see them but can't
  edit. Nothing posts.
- **FS8** (11 Nov 2026: "Should be able to click a number and go to what makes it up even when not in edit mode.") In the statements of
  financial performance and position, each amount that comes from accounts
  is a link to Account transactions for those accounts over that column's
  year, as the layouts' own amounts are: an account's line for that account,
  a layout group's line or total for all of its accounts. Sales **3,000.00**
  opens account 4000 from 1 Apr 2026 to 31 Mar 2027; **1,000.00** beside it
  opens 4000 from 1 Apr 2025 to 31 Mar 2026. Totals made by adding other
  lines (net profit, a formula row), blanks and nil amounts aren't links.
  The changes in equity and cash flows statements aren't linked: their lines
  aren't accounts' amounts. Nothing posts.

### Reporting names (RN1-RN3, 12 Nov 2026: "we need to have reporting names as an option for each code"; the details are Claude's, not yet reviewed)

Tested in `tests/integration/reporting-names.test.ts`. Setup: Dr 1000 /
Cr 4000 Sales **300.00** on 1 Jun 2026.

- **RN1** Each account can have a **reporting name** (up to 200
  characters), set on Accounting › Chart of accounts (admins), or by a
  Full access AI with update_account. Blank uses the account's name. The
  account keeps its own name everywhere else.
- **RN2** The profit and loss, balance sheet, changes in equity, custom
  report layouts and the annual financial statements show the reporting
  name in place of the account's name: 4000 with reporting name "Jewellery
  sales" shows as **Jewellery sales 300.00**; 1000 "Cash at bank" on the
  balance sheet. Transaction lists, the general ledger and the chart of
  accounts keep the account's name (the chart shows "On reports: ..."
  under it).
- **RN3** On the annual statements, while editing, the statement pages say
  the lines come from the layout and keep **Edit layout** beside them.

### Annual financial statements as one document (FS9-FS13, 11 Nov 2026: "page 1 cover page 2 contents which are automaticcaly made from the rest page 3 some liabilty for the accountant discharge 4 Pand L and so on. Depn schedule last"; the wording and details are Claude's, not yet reviewed)

Tested in `tests/integration/financial-statements-report.test.ts` and
`tests/unit/depreciation-schedule.test.ts`. FS1's setup.

- **FS9** The statements are pages, in this order, each starting a new page
  in the PDF: 1 the cover; 2 the contents; 3 the compilation report; then
  the statements of financial performance, financial position, changes in
  equity and cash flows; the notes; and the depreciation schedule last, only
  when the year has fixed assets in it. The contents are made from the pages
  after them, each with the page it starts on: with no fixed assets,
  Compilation report 3, Statement of financial performance 4, financial
  position 5, changes in equity 6, cash flows 7, Notes 8 (when each fits on
  one page).
- **FS10** The cover's default words: the organisation's name; "Financial
  statements"; "For the year ended 31 March 2027"; and, at the foot,
  "Prepared with Tohyee". Each can be changed or cleared; a cleared line is
  left off.
- **FS11** The compilation report's default words follow the parts of the
  example report in the NZ compilation standard (CA ANZ's SES-2,
  Compilation of Financial Information), in Tohyee's own words: a title to
  "[the directors / owners / trustees]"; Scope and purpose of engagement;
  Responsibilities; No audit or review engagement undertaken; Disclaimer of
  liability; Independence; and a sign-off of "[Firm name]", "[Town], New
  Zealand", "[Date]". [Square brackets] are for the preparer. It can be left
  out, and the contents then don't list it. Not reviewed by an accountant.
- **FS12** The depreciation schedule comes from the fixed asset register as
  at the year end, grouped by asset type, with a total for each type and
  for all: each asset's rate, cost, book value at the start of the year
  (opening), additions, disposals, the year's depreciation and its book
  value at the end (closing). Opening + additions - disposals - depreciation
  = closing. Example: a computer bought 1 Apr 2025 for 2,000.00 at DV 50%,
  with 1,000.00 depreciation last year and 500.00 this year: opening
  **1,000.00**, depreciation **500.00**, closing **500.00**. A chair bought
  1 Jul 2026 for 600.00 at SL 10% with 45.00 depreciation: opening **0.00**,
  additions **600.00**, closing **555.00**. A desk with a book value of
  300.00 at the start of the year, disposed of on 30 Sep 2026 after 20.00
  depreciation: opening **300.00**, disposals **280.00**, depreciation
  **20.00**, closing **0.00**. Totals: opening 1,300.00, additions 600.00,
  disposals 280.00, depreciation 565.00, closing 1,055.00.
- **FS13** The words (cover, compilation report and each page's heading)
  are kept for each year end. Until saved they're the defaults and the
  statements are a draft. **Save as draft** keeps them and every page of the
  PDF says DRAFT at the top; **Save as final** keeps them without DRAFT.
  Another year end keeps its own. Bookkeepers and up save; viewers see.
  Renaming a page's heading renames it in the contents too. Nothing posts.
- **FS14** ("next page previous page", "All text should be editable like the bit that says made in tohyee") On screen
  the statements show one page at a time, in FS9's order, with Previous,
  Next, a list to jump to any page and "Page 4 of 8". The contents page's
  entries open their page. **Edit** (bookkeepers and up) turns every piece
  of wording on every page into a box to type in: the cover lines, each
  page's heading, the compilation report's title, sections (add or remove)
  and sign-off, with a tick box to leave the compilation report out. Then
  **Save as draft**, **Save as final** or **Cancel** (FS13). The page shows
  DRAFT or Final. The notes keep their own Save button. Amounts still click
  through (FS8) when not editing.
- **FS16** (14 Nov 2026: "You should be able to have more than 1 draft set of the end of year accounts. They should be in the drafts folder like the other reports"; she chose live figures) A year end can have any
  number of saved sets of words, each with a title. The figures are always
  live from the books; only the words and notes differ. **Save as draft** on
  a saved set changes it; on the defaults it starts "Financial statements
  2027"; **Save as a new draft** keeps the set as it was and saves the changes
  as "Copy of Financial statements 2027". A set with no title given takes the
  next free one ("Financial statements 2027 (2)"). Two sets for a year can't
  share a title. With no set chosen, the report shows the year's final set,
  else the most recently changed draft, else the defaults.
- **FS17** Draft sets are listed under Reports › Drafts beside custom report
  drafts ("Started from: Annual financial statements, year ended 31 Mar
  2027"), and final sets under Published, marked Final. Clicking one opens
  the statements at that year with that set; the report's Set list switches
  between a year's sets. A draft set can be deleted; a final set is saved as
  a draft first.
- **FS18** A set's notes: saving the notes while a set is open keeps them
  with that set, replacing the organisation's notes for it only; an empty
  list goes back to the organisation's. Save as a new draft copies the
  set's notes.
- **FS19** Only one set a year can be final. Saving a second as final is
  refused ("'Financial statements 2027' is already the final set for this
  year. Save this one as a draft, or save that one as a draft first."). The
  PDF (Download PDF) is the set on screen. Sets saved before this change
  become one set each, called "Financial statements 2027". Nothing posts.

### Cash flow layouts (CFL1-CFL5, group, move accounts between sections, reorder, hide and add notes; the details are Claude's calls, not yet reviewed)

Tested in `tests/integration/cash-flow-layouts.test.ts`. In the year to 31
Mar 2027 (no earlier activity): owner funds in **3,000.00** (bank),
sales **8,000.00** (bank), accounting fees **1,500.00** on the credit card,
a computer **2,000.00** (bank) and drawings **1,200.00** (bank). The
standard statement: operating (net profit **6,500.00**, credit card
**1,500.00**) **8,000.00**; investing (computer equipment **(2,000.00)**);
financing (owner funds **3,000.00**, drawings **(1,200.00)**) **1,800.00**;
net increase **7,800.00**; cash at the start **-**, at the end **7,800.00**.

- **CFL1** A layout is sections in order, each with headings and groups.
  A group holds lines (net profit, a non-cash adjustment such as
  depreciation, an account's movement, or disposal proceeds), shown as one
  line or with its lines under it, then the section's total. Example:
  "Trading" with "Profit for the year" (net profit) **6,500.00**, total
  **6,500.00**; "Buying equipment" with the computer **(2,000.00)**;
  "Funding" with "Owner contributions (net)" (owner funds and drawings)
  **1,800.00** and "Credit card" **1,500.00**, total **3,300.00**. The net
  increase is still **7,800.00** and cash at the end **7,800.00**.
- **CFL2** Nothing is lost: a line the layout doesn't place stays in its
  usual section (operating, investing or financing) on its own line, and a
  section the layout leaves out is added at the end with its usual name.
  A layout with only "Trading" holding net profit still shows the credit
  card in Trading, investing and financing as standard, and **7,800.00**.
- **CFL3** A line can be placed once. Placing it twice, or an account
  that doesn't exist, is refused when the layout is saved.
- **CFL4** A hidden group isn't shown but still counts in its section's
  total. A row's note shows under it; a text block prints where it is.
  The last lines (net increase, cash at the start and end) can be renamed
  but are always there and always add up.
- **CFL5** Set as default layout makes Reports › Cash flows and the annual
  financial statements' statement of cash flows use it, this year and last
  year, with Edit layout beside it.
- **CFL6** (following common practice, not yet reviewed) A line moves in
  one step. "Trade receivables" sits in the group Working capital under
  Operating activities; dragged onto the group Plant and equipment under
  Investing activities (or sent there with "Move to"), it leaves Working
  capital and shows under Investing. Its amount is the same; each
  section's total changes by it and the net change in cash doesn't. A
  layout started with Edit layout becomes the statement's layout on its
  first save, as the profit and loss does (CR22).

Tier 3 and Tier 4 not-for-profit formats: see NPR1-NPR11.
