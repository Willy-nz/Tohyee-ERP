# Worked examples: Year end and period close

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

Tests for some of these examples (the rest are named beside each example):

- `tests/integration/period-close.test.ts` (YE1-YE4, TB1-TB4, PC1-PC12, GP3,
  GP5, GP6)

## Year end and period close (examples not yet approved by the owner)

Written from the usual documentation (The owner's standing rule: following common practice for design): "Year-End Closing" (ERP software closes the year automatically once
all of its periods are closed, and doesn't post net income to retained
earnings, "because doing so would zero the past income statements"),
"Period Close Checklist" (lock, check, then close, period by period) and
"Reopening a Closed Period" (a justification is required and saved, and any
later closed periods are reopened automatically). The owner hasn't approved these
yet. Tests: `tests/integration/period-close.test.ts` (YE1-YE4, TB1-TB4, PC1-PC12)
and `tests/unit/financial-year.test.ts` (the month and year dates).

**Retained earnings, without a closing journal.** Nothing is posted at a
year end. The balance sheet works profit out when it runs (P2):

- **Current year earnings**: income less expenses from the first day of the
  financial year the balance sheet date is in, to that date.
- **Retained earnings**: the retained earnings account's own balance (3200
  in the starting chart; whichever account is marked as retained earnings)
  plus all profit before the start of that financial year. It's one line;
  3200 isn't listed separately among the equity accounts.

So a year's profit moves from current year earnings into retained earnings
on the first day of the next financial year. The profit and loss is
unchanged (P3). Custom reports (CR6) keep their "Earnings from previous
years" row and 3200 in the equity accounts group; together they're the same
retained earnings.

**Trial balance** (decided 1 Oct 2026, following the usual Trial Balance
Report:
income and expense accounts show only this year's postings to the date, and retained earnings is the cumulative profit plus anything posted to it directly). As at a date:

- balance sheet accounts (assets, liabilities, equity) show every posting
  to the date, as before;
- income and expense accounts (revenue, other income, direct costs,
  expenses, depreciation) show only the postings from the first day of the
  financial year the date is in;
- the retained earnings account (3200) shows its own postings plus the
  profit of every earlier financial year: the same figure as the balance
  sheet's retained earnings (P2). It's shown even when 3200 has no
  postings of its own, and says how much of it is earlier years' profit.
  That part is worked out, not posted (ERP software: worked out for the report, not posted), so it isn't in
  3200's account transactions.

So the trial balance still balances, and it matches the balance sheet and
the profit and loss: its income and expense lines are the profit and loss
for the financial year to date. How the other reports tie to it:

- **Account transactions** (ATX) keep every posting, as is common's account
  registers do. A balance sheet account's closing balance is its trial
  balance line; an income or expense account's trial balance line is its
  debits less credits from the first day of the financial year (TB2);
  3200's is its closing balance plus earlier years' profit (TB3).
- **Custom reports**, **Home** and the **period close checks** don't use
  the trial balance: custom reports and budgets use the same account totals
  as the profit and loss and balance sheet (CR9), Home uses bank balances
  and the documents, and the period close checks use balance sheet accounts
  (bank, 1100, 2000, 1400, 3900) at the month end, which are unchanged.
- **Bringing in existing books** (IM7): the final check compares each
  account's balance at the conversion date (every posting to it) with the
  imported trial balance. Nothing can be posted before the conversion date,
  and the opening journal is dated the conversion date, so it's the only
  posting and falls in the financial year the conversion date is in. So an
  imported income or expense line (a conversion part way through a year,
  with the year's profit and loss so far) shows the same on the new trial
  balance at the conversion date as in the check, and the check still
  compares like with like. From the first day of the next financial year it
  moves into retained earnings, like any other year's profit.

Setup for TB1-TB4: the YE setup below (31 March year end; 10,000.00 capital
on 1 Apr 2025, sales 15,000.00 on 10 Jul 2025, fees 2,654.33 on 20 Feb 2026
and sales 1,000.00 on 15 Apr 2026). Tests: `tests/integration/period-close.test.ts`.

- **TB1** At 31 Mar 2026: 1000 **22,345.67** Dr, 3000 **10,000.00** Cr,
  4000 **15,000.00** Cr, 6010 **2,654.33** Dr; **25,000.00** each side. No
  retained earnings line (3200 has no postings and there's no earlier year).
- **TB2** At 1 Apr 2026: 1000 22,345.67 Dr, 3000 10,000.00 Cr, **3200
  Retained earnings 12,345.67 Cr** (all of it earlier years' profit, the same
  as the balance sheet), and no 4000 or 6010 line (nothing this year);
  22,345.67 each side. At 30 Apr 2026 (YE2): 1000 **23,345.67** Dr, 3000
  10,000.00 Cr, 3200 **12,345.67** Cr, 4000 **1,000.00** Cr; 23,345.67 each
  side. 4000's account transactions for 1-30 Apr 2026 open at **0.00**
  (the start of the financial year, ATX6; before 4 Nov 2026 they opened at
  15,000.00 Cr) and close at **1,000.00** Cr, its trial balance line.
- **TB3** After YE3's dividend (Dr 3200 500.00 / Cr 1000 on 20 Apr 2026), at
  30 Apr 2026: 1000 **22,845.67** Dr, 3000 10,000.00 Cr, 3200 **11,845.67**
  Cr (-500.00 posted + 12,345.67 earlier years), 4000 1,000.00 Cr;
  22,845.67 each side. 3200's account transactions close at 500.00 Dr.
- **TB4** With the year end changed to 30 June (YE4), at 30 Apr 2026 the
  year started 1 Jul 2025, so there's no earlier years' profit: 1000
  22,845.67 Dr, 3000 10,000.00 Cr, 3200 **500.00 Dr**, 4000 **16,000.00**
  Cr, 6010 **2,654.33** Dr; **26,000.00** each side.

**Periods.** Periods are calendar months; financial years end on the chosen
month (Settings). Accounting › Period close lists each financial year with
its months, newest first, from the first month with postings (or the lock
date, if earlier) to this month:
**Open**, **Closed**, or **Partly locked** (the import's lock at a
conversion date in the middle of a month). A financial year is **closed**
when its last month is.

**Closing a month** runs its checklist, then locks it: the lock date moves
to the month's last day, so nothing dated on or before it can be posted,
approved, voided or corrected (L1-L4; PostgreSQL refuses such journals too).
Months are closed **in order**: a month can't be closed while an earlier
month with postings is open (months without postings in between close with
it, and its checks cover everything from the day after the lock date).
Every check posts nothing and is worked out from the books each time; each
is **Pass**, **Needs attention** or **Not applicable**, with links to fix it:

| Check | Passes when |
| --- | --- |
| Bank accounts reconciled | For each bank and credit card account with anything on or before the month end: the bank reconciliation report at the month end (BK20) knows the statement balance, has no statement lines on or before it left unreconciled, and is fully explained. Payments not yet on the statement are fine |
| No drafts left in the period | No draft invoices, credit notes, bills or supplier credit notes, and no draft or submitted expense claims, dated from the day after the lock date to the month end |
| Depreciation run to the period end | With fixed assets registered by the month end: depreciation has been run to it, or a run to it would charge nothing (FA3) |
| Foreign-currency balances revalued | Every foreign-currency account with a balance at the month end is in an FX revaluation dated the month end (F1-F7) |
| Stock equals the inventory account | Stock on hand (all stock movements to the month end) equals 1400 at the month end |
| No stock below zero | No item (at any location) is below zero at the month end (ERP software's "Review negative inventory"; ST10) |
| Receivables equal accounts receivable | Aged receivables' total at the month end equals 1100 |
| Payables equal accounts payable | Aged payables' total at the month end equals 2000 (AGP1) |
| GST returns filed | Every GST period after the latest filed return that ends by the month end is filed: periods by the GST period setting (GP5), or without one the same length as the latest filed return (H4). With no return filed: needs attention if there's a GST number, otherwise not applicable |
| Opening balance account at 0.00 | 3900 Opening balance (IM1) is 0.00 at the month end |

Bookkeepers can close a month whose checks all pass (or don't apply). With
checks needing attention only an **owner or admin** can close it, after
ticking that they've reviewed them; the checks they accepted are recorded
in the audit log with the close. Closing a month that's already closed
changes nothing.

**Reopening** (owners and admins only) needs a reason. It moves the lock
date to the day before the month starts, so **every later closed month
reopens too**, as is common. The reason, who did it and the lock date before and after
are in the audit log and in the page's history. Reopening an open month
changes nothing.

**One lock, one screen.** Period close replaces the old lock date and unlock
window on Settings (Settings now just says what's closed and links here).
The unlock window is gone: on upgrade, an open unlock window becomes a
reopening from its first day (what reopening that month does now), recorded
in the audit log. The import's last step still locks up to the conversion
date. Moving the lock date earlier any other way also needs a reason (L3).

**Changing the financial year end** is refused while a financial year with
postings is closed (its retained earnings and current year earnings would
move); reopen it first.

Setup for YE1-YE4 and PC1: the starting chart, a 31 March year end, and
these journals:

| Date | Journal |
| --- | --- |
| 1 Apr 2025 | Dr 1000 10,000.00 / Cr 3000 Owner funds introduced 10,000.00 |
| 10 Jul 2025 | Dr 1000 15,000.00 / Cr 4000 Sales 15,000.00 |
| 20 Feb 2026 | Dr 6010 Accounting fees 2,654.33 / Cr 1000 2,654.33 |
| 15 Apr 2026 | Dr 1000 1,000.00 / Cr 4000 1,000.00 |

The year ending 31 Mar 2026 made a profit of 15,000.00 - 2,654.33 =
**12,345.67**.

- **YE1** Balance sheet at 31 Mar 2026: 1000 **22,345.67**; 3000
  **10,000.00**; Retained earnings **0.00**; Current year earnings
  (since 1 Apr 2025) **12,345.67**; total equity **22,345.67**. The profit
  and loss without a start date, to 31 Mar 2026, covers 1 Apr 2025 - 31 Mar
  2026 and shows net profit **12,345.67**.
- **YE2** At 1 Apr 2026: Retained earnings **12,345.67**, Current year
  earnings **0.00**, total equity 22,345.67. At 30 Apr 2026: Retained
  earnings **12,345.67**, Current year earnings **1,000.00**, 1000 and total
  equity **23,345.67**; the profit and loss to 30 Apr 2026 starts on 1 Apr
  2026 and shows **1,000.00**. No journal is posted at the year end (still
  4). The trial balance at 30 Apr 2026 is TB2's.
- **YE3** After a journal on 20 Apr 2026, Dr 3200 500.00 / Cr 1000 500.00
  (a dividend out of retained earnings): at 30 Apr 2026 Retained earnings
  is **11,845.67** (-500.00 + 12,345.67), 3200 isn't listed among the equity
  accounts (only 3000 10,000.00), Current year earnings 1,000.00, 1000 and
  total equity **22,845.67**.
- **YE4** With nothing closed, changing the year end to 30 June (after YE3):
  at 30 Apr 2026 the year started 1 Jul 2025, so Retained earnings is
  **-500.00** and Current year earnings **13,345.67** (15,000.00 - 2,654.33
  + 1,000.00); total equity still 22,845.67. Back to 31 March, then closing
  April 2025, July 2025, February 2026 and March 2026 (as the owner,
  accepting the bank check: there's no statement) closes the year ending
  31 Mar 2026. Changing the year end is then **refused** ("The financial
  year ending 31 Mar 2026 is closed"). After reopening March 2026 (reason
  "Balance date change") the lock is 28 Feb 2026, no year with postings is
  closed, and the change is allowed.
- **PC1** Periods on 10 May 2026 (before anything is closed): the year
  ending 31 Mar 2027 (May 2026, April 2026) and the year ending 31 Mar 2026
  (March 2026 back to April 2025), all Open; April 2025, July 2025, February
  2026 and April 2026 have postings. Only April 2025 can be closed (it's the
  next to close). After closing it (lock 30 Apr 2025), May, June and July
  2025 can be closed; closing March 2026 is **refused** ("Close July 2025
  first"). After closing July 2025, February 2026 and March 2026, the year
  ending 31 Mar 2026 is **Closed** (May and June 2025 are closed too) and
  April 2026 is next; the close of March 2026 is recorded as closing the
  financial year.

The rest start from a new organisation (starting chart, 31 March year end,
no GST number) with Koru Ltd (customer) and Paw Supplies (supplier), and
look at the checklist for June 2026. A check not mentioned passes or
doesn't apply.

- **PC2** Drafts: a draft invoice to Koru Ltd on 12 Jun 2026 (100.00 + GST
  = **115.00**), a draft bill from Paw Supplies on 20 Jun 2026 (200.00 +
  GST = **230.00**) and a draft invoice on 1 Jul 2026: "No drafts left in
  the period" needs attention, listing "Invoice, 12 Jun 2026: Koru Ltd,
  115.00" and "Bill, 20 Jun 2026: Paw Supplies, 230.00", each linking to
  it (the July draft isn't listed). A bookkeeper closing June is
  **refused**. After approving the invoice and deleting the bill it passes,
  and the bookkeeper closes June (lock 30 Jun 2026).
- **PC3** Bank: a journal on 1 Jun 2026, Dr 1000 1,000.00 / Cr 3000. With no
  statement: needs attention ("No statement balance is known at 30 Jun
  2026: no bank statement or feed covers that date, so Tohyee can't check
  this account against the bank. Import the statement to that date, or, if
  this account has no statements (cash, a loan or a clearing account), an
  owner or admin can accept this warning when closing."). It stays a
  warning, not a block (decided 1 Oct 2026, following common practice: its period
  close checklist, Closing Tasks and Their
  Dependencies,
  has no bank reconciliation task at all, so a missing statement never
  stops a close). After importing this statement and matching the 1 Jun line to the
  journal:

  ```
  Date,Amount,Payee,Particulars,Code,Reference,Balance
  01/06/2026,1000.00,J KERR,CAPITAL,,,1000.00
  28/06/2026,-12.00,MONTHLY FEE,,,,988.00
  02/07/2026,-50.00,Z ENERGY,,,,938.00
  ```

  it still needs attention: "1 statement line on or before 30 Jun 2026 not
  reconciled (-12.00)". After coding the fee as spend money (6010, No GST)
  it passes: the account is reconciled to 30 Jun 2026 (the 2 Jul line is
  later and doesn't count).
- **PC4** Depreciation: a journal on 1 Jun 2026, Dr 1600 1,200.00 / Cr 3000,
  and a desk registered as Office equipment (straight line 20%) bought
  1 Jun 2026 for 1,200.00: needs attention ("Depreciation of 20.00 to 30
  Jun 2026 hasn't been run (never run)"). After running depreciation to
  30 Jun 2026 it passes. With no fixed assets it doesn't apply.
- **PC5** FX: 1000 set to USD, and a journal on 1 Jun 2026, Dr 1000 1,600.00
  (USD 1,000.00 at 1.6) / Cr 3000: "Foreign-currency balances revalued"
  needs attention, listing 1000. After revaluing it on 30 Jun 2026 at
  1.6543 (F2: 1,654.30) it passes. (The bank check needs attention too:
  there's no statement.)
- **PC6** Stock: with negative stock on, a bill on 1 Jun 2026 for 2 Widgets
  @ 5.00 and an invoice on 10 Jun for 3 @ 12.00 (ST10): "No stock below
  zero" needs attention (WIDGET, -1 on hand) and "Stock equals the
  inventory account" passes (-5.00 each). After a bill on 20 Jun for 4 @
  6.00 both pass: stock **18.00** equals 1400.
- **PC7** Receivables and payables: the invoice of PC2 approved (115.00) and
  the bill approved (230.00): both pass. A manual journal on 15 Jun 2026,
  Dr 1100 50.00 / Cr 4000 50.00, makes receivables need attention
  ("Aged receivables 115.00 but 1100 Accounts receivable 165.00 at 30 Jun
  2026 (difference -50.00)"); a journal on 16 Jun reversing it makes it
  pass again.
- **PC8** GST: with a GST number set and no GST return filed, it needs
  attention; without a GST number it doesn't apply. With no GST period
  setting, after filing the return for 1 Apr - 31 May 2026 (two months),
  June passes ("Filed to 31 May 2026. No GST period setting, ...": the next
  return, June-July, ends after 30 Jun), and July needs attention: "1 Jun
  2026 to 31 Jul 2026" isn't filed. With a setting, see GP5.
- **PC9** Opening balance: a journal on 10 Jun 2026, Dr 6010 100.00 / Cr
  3900 100.00: needs attention ("3900 Opening balance is 100.00 Cr at 30
  Jun 2026"). After Dr 3900 100.00 / Cr 3000 100.00 on 11 Jun it passes.
- **PC10** Closing: with only a journal on 10 Jun 2026 (Dr 6010 50.00 / Cr
  3000 50.00) every check passes or doesn't apply, and a **bookkeeper**
  closes June: the lock date is 30 Jun 2026, the audit log has the close
  (no warnings accepted), and posting on 30 Jun is refused, by Tohyee and
  by PostgreSQL (a journal inserted directly). Closing June again changes
  nothing; a viewer can't close. With a draft invoice dated 5 Jul 2026 a
  bookkeeper can't close July; the owner can't without confirming; the owner
  confirming closes it (lock 31 Jul 2026) and the audit log lists "No drafts
  left in the period" as accepted.
- **PC11** In order: journals on 10 Jun and 10 Jul 2026 (Dr 6010 / Cr 3000):
  closing July is **refused** ("Close June 2026 first"); closing May 2026
  (no postings) works, then June, then July.
- **PC12** Reopening, after PC11 (closed to 31 Jul 2026): a bookkeeper
  can't reopen, and an admin can't without a reason. The owner reopening
  June with "Missing supplier bill" moves the lock to **31 May 2026**, so
  June and July are both open and 15 Jul 2026 posts again; the audit log
  has the reason. Reopening June again changes nothing. Reopening May moves
  the lock to 30 Apr 2026.
- **PC13** Credit that could be used (added 16 Oct 2026 when the owner said "Ok sure" to nudges for unused credit; chosen by Claude, not yet reviewed). A bill from Clutha Rural for **1,150.00** on 10 Jun 2026 and
  their supplier credit note CN-104 for **230.00** on 15 Jun 2026, neither
  used: June's check "Credit that could be used" is a **warning**, listing
  "Clutha Rural: 230.00 of credit (CN-104), with 1,150.00 due on bills".
  Applying CN-104 to the bill uses it up, so there's nothing to check. The same goes for customers:
  a credit note or an overpayment with credit left while that customer
  has an invoice with something due, both dated on or before the month
  end and in the same currency. Credit with nothing due to use it on
  passes, and the summary says how much there is ("1 credit of 75.00 with
  nothing due to use it on"). As with the other warnings, an owner or
  admin can close anyway. The Pay bills screen says the same when the
  chosen supplier has unused credit.

### Books check (following common practice, not yet reviewed)

Accounting > Books check is a person's month-end review: what an AI posted,
what it matched at the bank, the month's journals, what backs up each balance
sheet account, and what doesn't look like a usual month. It posts nothing. Bookkeepers and up.

- **BC1** Transactions: every entry with a document or the bank behind it,
  whoever posted it, dated in the month; and an AI's from any earlier month
  too, until a person has checked them. Each says who posted it. A voided entry
  is left out, and so is its void; but an AI's void of a
  **person's** entry is listed ("Undid an entry the AI didn't make").
- **BC2** Look closely or routine. Paw Supplies has bills of 100.00 + GST to
  6010 on 1 Mar and 1 Apr 2026, from a person, so May doesn't list them. The AI approves four more: 1 May 2026, 120.00
  + GST to 6010 (**routine**); 10 May, 130.00 + GST to 6020 ("First time Paw
  Supplies has gone to 6020 ..."); 20 May, 6,000.00 + GST to 6010 ("Much bigger
  than usual for Paw Supplies": 500.00 or more, and at least twice its biggest
  bill before); and 23 May, 6,000.00 + GST to 6010 again: both of those say
  "Might be a duplicate", as they are the same contact and amount 5 days apart
  or less. So 1 routine and 3 to look at. A contact's first entry is "Large amount" at 5,000.00 or more; its
  next, about the same, is routine. Payments of invoices and bills and transfers
  aren't judged on size, as the invoice or bill already was.
- **BC3** Bills of the same amount a week apart are not duplicates.
- **BC4** A person marks an entry checked and it leaves the list. Marking it as a
  query needs a note. Either can be undone, and each is in the audit log with who.
- **BC5** An AI can't check anything here, through an app, a key or an agent
  account, and a viewer can't either.
- **BC6** Balances Tohyee compares itself: with the period close checks (PC3,
  PC5, PC7, PC9), bank and credit card accounts, receivables, payables,
  inventory and the opening balance account; with the register, each fixed asset
  type's cost and accumulated depreciation; and BC12 and BC13. When they agree
  there is nothing to tick. When one doesn't, other than a bank account, a person
  can say why it's all right, as in BC7. A bank account never used isn't listed.
- **BC7** Every other balance sheet account with a balance is for a person to
  agree to something, saying what. With 3000 at 1,000.00 Cr on 31 May 2026,
  "Agreed to the bank deposit" makes it **Checked**. A journal dated 20 May for
  another 50.00 makes it 1,050.00 Cr and it says **Changed since checked**, with
  the 1,000.00. Ticking with an out-of-date balance is refused. If nothing is
  posted to 3000 in June, June says "No change since May 2026" and needs no new
  check; a June journal for 1.00 makes June's one to check.
- **BC8** Unusual for the month: an income or expense account that differs from
  the average of the three months before by 500.00 or more **and** by half or
  more of that average. With 6010 at 100.00, 200.00 and 300.00 in February to
  April (usual **200.00**) and 900.00 in May, it's listed at +700.00. 6020 at
  1,000.00 each month and 1,400.00 in May isn't (400.00). 6040 at 2,000.00 each
  month and 2,600.00 in May isn't either (600.00 is under half). When the books
  don't go back three months, nothing is worked out. When they go back a year,
  it also has to be unlike the same month last year by the same rule: with 850.00
  in 6010 in May 2025, May 2026's 900.00 is seasonal and isn't listed.
- **BC9** The period close checks that need attention are listed with their
  links. Books check doesn't stop a month being closed.
- **BC10** Journals: an AI's journals on or before the month end, and people's
  manual journals and corrections dated in the month. For May 2026: the AI's of
  10 Apr is listed and a person's of 11 Apr isn't; a person's of 12 May is.
  Looked at closely: Dr 1100 / Cr 4000 13.00 ("Straight to 1100 Accounts
  receivable, which Tohyee keeps itself"; the same for the bank, payables, GST,
  stock, payroll, opening balance and Spreading accounts); one with no
  description anywhere; and one posted more than 45 days after its date
  ("Backdated").
- **BC11** Bank matches: each bank line in the month matched to something in
  the books, beside it, and an AI's from earlier months too, as in BC1. A line of 5 May for 50.00 matched to an entry of 14 Apr says
  "21 days apart" (more than 10 is looked at); one of 4 May for 40.00 on the same
  day is routine. So is a line written "RIDGEVIEWVET DD 8841" for Ridgeview Vets
  Ltd, but "COUNTDOWN MOSGIEL" isn't ("The bank's name doesn't look like
  Ridgeview Vets Ltd"). A match with a difference written off is looked at too. A
  line coded as new spending or income is a transaction (BC1), not a match.
- **BC12** Prepayments, income in advance and the accruals against the Spreading
  worksheet. 1,200.00 of insurance in 1200 on 1 May 2026, spread over 12 months:
  before May is posted it says 1 item hasn't been posted up to this month;
  after, 1,100.00 Dr **agrees**. Another 80.00 coded to 1200 on 20 May that isn't
  on the worksheet: "Spreading worksheet 1,100.00, account 1,180.00 today: out by
  80.00". The worksheet knows what's held now, so the totals compared are today's.
- **BC13** PAYE, student loan, KiwiSaver, ESCT and wages payable against payroll:
  what approved pay runs credited up to the month end, less the payments. With
  WAGES-1 paid in full (PPAY1) and PAYRUN-2's 2,590.50 not paid, 2240 at
  2,590.50 Cr agrees. Only for someone with payroll access; for anyone else they
  are theirs to agree, as in BC7.

### Not supported yet (refused rather than guessed)

- Locking only sales or only purchases (ERP software's "Lock A/R" and "Lock
  A/P") before closing: a period is open or closed for everything.
- Closing several months with postings in one go: each is closed in turn.
- Changes that don't touch the ledger in a closed period (ERP software's "Allow
  non-G/L changes"): drafts dated in a closed period can still be edited,
  but not approved.

### Questions for the owner (year end and period close), decided

The questions asked, and their answers, are kept below.

- Should a bookkeeper be able to close a month when every check passes (as
  built), or only owners and admins, like the old lock date?

Decided (following common practice, 1 Oct 2026):

- **Trial balance**: ERP software's (TB1-TB4). Income and expense accounts show
  this financial year to date, and earlier years' profit is in retained
  earnings, the same figure as the balance sheet's. Account transactions
  keep every posting, as is common's account registers do.
- **No statement imported** for a bank account stays a warning that an
  owner or admin can accept when closing (PC3), with wording that says so;
  ERP software's close checklist has no bank reconciliation task.
- **GST check**: uses the GST period setting (GP1-GP6) when it's set, and
  the latest filed return's length only when it isn't.
