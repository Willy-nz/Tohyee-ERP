# Worked examples: Spreading: prepayments and accruals

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

## Spreading: prepayments, income in advance and accruals on one worksheet (SW1-SW30; planned with the owner 23 Nov 2026, built by Claude; the rules SW1-SW25 were summarised to the owner, who accepted them on 24 Nov 2026; SW26-SW30 are not yet reviewed)

Income or a cost often belongs to other months than the one it was billed
or paid in. The Spreading worksheet replaces the spreadsheet kept for that.
There are four kinds, each with one balance sheet account:

| | Billed or paid first | Earned or used first |
|---|---|---|
| Costs | **Paid in advance** (1200 Prepayments) | **Not billed yet** (Accrued expenses) |
| Income | **Income in advance** | **Not invoiced yet** (Accrued income) |

The owner decided (23 Nov 2026): four separate journals a month, one for
each kind; spread evenly by month unless told otherwise; nothing posts by
itself, a person presses Post after a preview; GST stays with the bill or
invoice and only the amount that went to the account is spread; one month
at a time, in order; a locked month is refused, never moved; and "when it's
done" is a way to release beside the dated ones.

An item is added in one of two ways. On the worksheet, with the bill or
invoice coded to the kind's balance sheet account by the person (SW1-SW14).
Or with "Spread this" on an approved bill or invoice line that was coded to
its expense or income account as usual (SW15-SW17).

Made-up setup: GST registered, invoice basis. Accrued income (a current
asset), Income in advance and Accrued expenses (current liabilities) are
added when Spreading is turned on.

- **SW1 Paid in advance, evenly by month.** An insurance bill dated 1 Jul
  2026, 1,200.00 + GST 180.00, is coded to 1200: Dr 1200 **1,200.00** / Dr
  2100 **180.00** / Cr 2000 **1,380.00**. The item: 1,200.00 to 6080
  Insurance, covering 1 Jul 2026 to 30 Jun 2027. July's Paid in advance
  journal, dated 31 Jul 2026: Dr 6080 **100.00** / Cr 1200 **100.00**. The
  same each month to June 2027, when 1200 holds nothing for it.
- **SW2 Rounding.** 1,000.00 over the same twelve months: **83.33** for
  eleven months (916.63) and **83.37** in the last, 1,000.00 exactly.
- **SW3 Part months.** Covering 15 Jul 2026 to 14 Jul 2027. By month: twelve
  equal amounts, in July 2026 to June 2027 (a month counts once it's begun,
  counting from the first day; one more day, to 15 Jul 2027, begins a
  thirteenth). By days: each calendar month takes its days out of 365, so
  1,200.00 gives July 2026 (17 days) **55.89**, a 31-day month **101.92**,
  a 30-day month **98.63**, February **92.05**, and July 2027 (14 days) the
  **46.02** left.
- **SW4 Income in advance.** An invoice dated 1 Oct 2026 for a year's
  subscription, 2,400.00 + GST 360.00, is coded to Income in advance: Dr
  1100 **2,760.00** / Cr Income in advance **2,400.00** / Cr 2100
  **360.00**. The item: 2,400.00 to 4000, 1 Oct 2026 to 30 Sep 2027. Each
  month's Income in advance journal: Dr Income in advance **200.00** / Cr
  4000 **200.00**.
- **SW5 All in one month.** A 500.00 deposit invoiced in January for an
  event on 14 Mar 2027 sits in Income in advance, and March's journal
  releases all **500.00**.
- **SW6 Not billed yet.** Rates estimated at 900.00 for 1 Jul to 30 Sep
  2026. Each of those months' Not billed yet journal: Dr Rates **300.00** /
  Cr Accrued expenses **300.00**. The bill arrives dated 5 Oct 2026, 920.00
  + GST 138.00, and is coded to Accrued expenses: Dr Accrued expenses
  **920.00** / Dr 2100 **138.00** / Cr 2000 **1,058.00**. The item is marked
  billed at 920.00 in October, and October's journal carries the
  difference: Dr Rates **20.00** / Cr Accrued expenses **20.00**. Accrued
  expenses holds nothing for it (900.00 - 920.00 + 20.00), Rates has had
  920.00, and no GST was claimed before the bill. Had the bill been 880.00
  the difference runs the other way: Dr Accrued expenses **20.00** / Cr
  Rates **20.00**.
- **SW7 Not invoiced yet.** 1,500.00 of work done in November 2026,
  invoiced in December. November's Not invoiced yet journal: Dr Accrued
  income **1,500.00** / Cr 4000 **1,500.00**. The December invoice,
  1,500.00 + GST 225.00, is coded to Accrued income: Dr 1100 **1,725.00** /
  Cr Accrued income **1,500.00** / Cr 2100 **225.00**. Marked invoiced at
  1,500.00: there's no difference, so nothing more posts for it.
- **SW8 Ending early.** SW1's insurance is cancelled at the end of February
  2027 with March to June (400.00) left. Ended early into March: March's
  journal releases **400.00** and the item is finished. The eight months
  already posted don't change.
- **SW9 Not GST registered.** The same bill as SW1 with no GST to claim puts
  1,380.00 on 1200, so 1,380.00 is spread: **115.00** a month.
- **SW10 Locked month.** With the books locked to 31 Jul 2026, July's
  journals can't be posted: the preview says so and nothing is posted. The
  amount isn't moved to another month.
- **SW11 Ties out.** After SW1's July to September the worksheet shows
  **900.00** left and 1200 holds 900.00: "Matches". A manual journal of Dr
  1200 50.00 makes it "Out by 50.00".
- **SW12 When it's done.** 3,000.00 invoiced in advance for a job with no
  end date sits in Income in advance and is in no month's journal. Marked
  done in February 2027, February's journal releases all **3,000.00**.
- **SW13 Your own amounts.** 1,000.00 as 250.00 in October, 150.00 in
  November and 600.00 in December. Amounts that add up to 850.00 are
  refused: "Your amounts add up to 850.00, not 1000.00."
- **SW14 One month at a time, and undoing.** A kind's months post in order:
  August can't be posted before July. A month with nothing in it for a kind
  posts no journal and still counts as done. The latest month posted for a
  kind can be undone: the exact reversal on the same date (which must be
  open), without touching the other three kinds. Each journal's reference
  is the kind and the month, e.g. SPREAD-PAID-2026-07.
- **SW15 "Spread this" on a bill line.** The insurance bill of SW1 is coded
  to 6080 Insurance as any bill is, and approved: Dr 6080 **1,200.00** / Dr
  2100 **180.00** / Cr 2000 **1,380.00**. "Spread this" on the line, 1 Jul
  2026 to 30 Jun 2027, posts one journal on the bill's date that moves the
  line's amount without GST: Dr 1200 **1,200.00** / Cr 6080 **1,200.00**,
  and puts the item on the worksheet, 1,200.00 to 6080. From there it runs
  as SW1. The GST on the bill isn't touched. The whole line is spread; a
  line that's partly this month's cost is entered as two lines. Tracking on
  the line is on the move and on each month's journal. A bill dated in a
  locked period is refused, and so is a bill in a foreign currency for now.
- **SW16 "Spread this" on an invoice line.** The subscription invoice of
  SW4 is coded to 4000 and approved: Dr 1100 **2,760.00** / Cr 4000
  **2,400.00** / Cr 2100 **360.00**. "Spread this", 1 Oct 2026 to 30 Sep
  2027, posts on the invoice's date: Dr 4000 **2,400.00** / Cr Income in
  advance **2,400.00**. From there it runs as SW4.
- **SW17 Taking it back.** Before any of its months have posted, removing
  the item reverses the move on the same date, and 6080 (or 4000) holds the
  amount again as if it had never been spread. Once a month has posted,
  those months are undone first, or the item is ended early. A bill or
  invoice with a line on the worksheet can't be voided: the item is removed
  first.
- **SW18 A month that's already posted.** SW1's insurance is added in
  November, after Paid in advance has been posted to October. Its July to
  October shares (400.00) can't go into posted months, and those months
  aren't reopened: they're caught up in the next month to post. November's
  journal carries **500.00** for it (400.00 + 100.00) and December on
  carry 100.00. The same goes for any item, however it was added. (The
  owner chose catching up over refusing on 24 Nov 2026.)
- **SW19 "Spread this" on a bank line.** Spend money on 1 Jul 2026, 690.00
  including GST to 6080: Dr 6080 **600.00** / Dr 2100 **90.00** / Cr the
  bank **690.00**. "Spread this" on the line works as on a bill (SW15): Dr
  1200 **600.00** / Cr 6080 **600.00** on the transaction's date. Receive
  money works as an invoice does (SW16). The transaction stays reconciled;
  it can't be voided or recoded while its line is on the worksheet.
- **SW20 The bill for an accrual.** SW6's rates bill is coded to 6470 Rates
  as any bill is, and approved: Dr 6470 **920.00** / Dr 2100 **138.00** / Cr
  2000 **1,058.00**. On the bill, "It's the bill for" Rates posts one
  journal on the bill's date: Dr Accrued expenses **920.00** / Cr 6470
  **920.00**, and marks the item billed at 920.00 in the bill's month
  (October; or the next month to post, if October has posted). October's
  journal carries the difference as in SW6: Dr 6470 **20.00** / Cr Accrued
  expenses **20.00**. Rates has had 920.00 and Accrued expenses holds
  nothing for it. An invoice for accrued income works the same way round,
  and so do spend money and receive money.
- **SW21 Undoing "bill arrived".** Until the difference has posted, marking
  an accrual as billed or invoiced can be undone: the months that were
  dropped come back (caught up as in SW18 if they've since been passed), and
  a move made from a bill, invoice or bank line is reversed on its date.
- **SW22 Shop orders paid and not sent yet.** With Sales when sent on
  (SWS1-SWS15) and holding in the same Income in advance account, that
  account also holds orders paid and not yet sent. They aren't worksheet
  items and aren't spread: they release when they're sent. The Income in
  advance tab shows their total on one line that can't be changed, with a
  link to To send, and counts it when it checks the account: 2,400.00 on
  the worksheet and 350.00 of orders not sent against 2,750.00 in the
  account is "Matches". Held in a different account, the line is shown for
  information and isn't counted.
- **SW23 Books kept in other software.** An organisation that keeps its
  books elsewhere can use the worksheet on its own. It says so in the
  worksheet's settings. Nothing changes in how months are worked out and
  posted, in order, with undo. Each month's journal is downloaded as a CSV
  file (date, reference, description, account code and name, debit, credit)
  to enter in the other software: July's Paid in advance file for SW1 has
  two rows, 6080 debit **100.00** and 1200 credit **100.00**, dated 31 Jul
  2026. The worksheet doesn't check itself against this ledger, which only
  has the worksheet's own journals: it shows what it holds for each kind
  (900.00 after September) to compare with the account in the other
  software. Items can be brought in from a CSV file, one row an item, all
  of them or none; and the worksheet can be downloaded as one.
- **SW24 What's behind an "Out by".** After SW11's stray journal the Paid
  in advance tab is out by 50.00. "What's behind it" puts two lists side by
  side. Coded to 1200 from outside the worksheet: the insurance bill
  **1,200.00** and the stray journal **50.00**, 1,250.00. What the
  worksheet expects to find there: Farm insurance **1,200.00**. The 50.00
  with no partner is the difference. An item made with "Spread this" is on
  neither list, since it brought its own entry. A voided entry and its
  reversal are left off. For the two accruals the expected list is the
  bills or invoices marked as arrived by hand, which take their amount back
  out of the account.
- **SW25 Tracking and custom fields.** An item can carry what a journal
  line can: a value for each tracking category (Department: Farm) and the
  custom fields used on journal lines. They're chosen when the item is
  added, or with "Spread this" (which starts from the bill's or invoice's
  own tracking), and can be changed later for the months not yet posted.
  Each month's journal puts them on the item's income or expense line: Dr
  6080 **100.00** (Department: Farm) / Cr 1200 **100.00**. The balance
  sheet line has none, as on the move in SW15. The custom fields of the
  journal itself are filled in on Month end before posting. The rules for a
  manual journal apply: a tracking category that must be filled in on
  income and expense lines stops the month until the item has one, and the
  preview names the item. Months already posted keep what they were posted
  with.
- **SW26 Suggested: a line that says its period** (25 Nov 2026; the owner
  asked Claude to add what it thought best; following common practice, not
  yet reviewed). The worksheet shows a Suggested card of things Tohyee has
  noticed. Nothing is added until someone presses Add, and what's added is
  an ordinary item that can be changed or removed like any other. Approved
  bills, approved invoices and posted spend and receive money from the
  last four months are read, a line at a time, for words that say the line
  covers more than a month:
  - A written range: a bill of 10 Nov 2026 with the line "Farm insurance
    1 Dec 2026 to 30 Nov 2027", 2,400.00, is suggested as paid in advance
    from 1 Dec 2026 to 30 Nov 2027, twelve months. Add does "Spread this"
    (SW15) with those dates: 200.00 a month. Dates are read day first
    ("3/4/26" is 3 April). "Jul 2026 to Jun 2027" is the first of July to
    the last of June. A start with no year takes the end's year, or the
    year before when its month comes later ("1 July to 30 June 2027"
    starts 1 July 2026).
  - A length, counted from the document's own date: "Annual software
    licence" on 10 Nov 2026 is 10 Nov 2026 to 9 Nov 2027; "12 months
    hosting" on 15 Mar 2026 ends 14 Mar 2027; "Quarterly lease" on 12 Nov
    2026 ends 11 Feb 2027, three months. A written range wins over a
    length.
  - Nothing is suggested when the words don't say ("Diesel", "Monthly
    retainer"), when the period is a month or less, when it's backwards or
    isn't a real date, or when the line couldn't be spread anyway (not
    approved, foreign currency, not an income or expense account, already
    on the worksheet). The words that were read are shown beside the
    suggestion, because they can mislead: "Annual leave payout" reads as a
    year.
- **SW27 Suggested: a regular bill that hasn't come.** The month looked at
  is the one being closed: the month after the last one posted for costs
  not billed yet (never later than this month), or last month when none
  has been posted. A supplier is regular for an expense account when
  approved bills put something on it in each of the three months before.
  If nothing from them is on it in the month looked at, the average of
  those three months is suggested as not billed yet. Meridian billed power
  410.00 in August, 395.00 in September and 427.50 in October, and nothing
  dated in November: the suggestion is **410.83** for November. Add makes
  a one-month accrual for the supplier (SW6), and "bill arrived" settles
  it as usual (SW20). A supplier who missed one of the three months
  isn't regular. Once the November bill is approved, or an accrual for
  that supplier and account already covers November, nothing is
  suggested. Bills only; base currency only.
- **SW28 Not this one.** A bookkeeper can dismiss a suggestion and it
  doesn't come back. Only that is kept (the suggestion's key, who and
  when); nothing in the books changes, and the line can still be spread by
  hand. An accrual suggestion is for one month, so next month's is a new
  one. AI keys read the same suggestions (`get_spreading_suggestions`),
  add them with the ordinary tool, and can dismiss one.
- **SW29 A new last day** (25 Nov 2026; from the plan's "Changes" step;
  following common practice, not yet reviewed). An item spread by month or
  by days can have its last day moved, earlier or later. Months already
  posted never change: what's left is spread again over the months still
  to come, the way it was spread before. A change like this is treated as
  a change from now on, not a correction of the past. SW1's insurance,
  1,200.00 at 100.00 a month, has July to September posted (300.00), so
  900.00 is left:
  - Cut short at 31 Dec 2026: October, November and December take
    **300.00** each.
  - Or run on to 30 Sep 2027: twelve months of **75.00**.
  - The amount doesn't change, so the worksheet still matches the ledger.
  - By days, each month still to come takes its days: 1,000.00 over 1 Jan
    to 10 Apr 2027 with January's 310.00 posted and the last day moved to
    31 Mar leaves 690.00 over February's 28 days and March's 31, **327.46**
    and **362.54**.
  - A last day inside the months already posted is refused ("October has
    posted, so the last day has to be after it"): end it early instead
    (SW8). Items with one month, your own amounts or "when it's done"
    have nothing to respread.
- **SW30 A new amount still to come.** On an accrual only, because an
  accrual is an estimate. SW6's rates, 900.00 over July to September, have
  July's 300.00 posted. The estimate rises: with **700.00** still to come,
  August and September are **350.00** each and the item is 1,000.00 in
  all. With the last day moved to 31 Oct as well and 750.00 to come,
  August to October are **250.00** each. Nothing still to come is refused:
  mark it as arrived instead. What's left of a cost paid in advance or
  income in advance can't be changed, because it's what was paid or
  invoiced and is already on the balance sheet. An AI key at Make and post
  can do both (`change_spreading_item`).
