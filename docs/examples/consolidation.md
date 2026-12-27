# Worked examples: Consolidation

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

## Consolidation

Item 6, part 2. It works as group consolidations commonly do:
one profit and loss and balance sheet for a group of organisations on the
same Tohyee server. The organisations can be in **different currencies and
have different year ends**. Everything is converted into the group's
currency and intercompany amounts are eliminated.

The owner's answers (5 Oct 2026):

- Only organisations on the same server, with eliminations.
- Only people who are members of every organisation in it can see it.
- Organisations with different year ends and currencies can still be
  consolidated, so one report covers the whole group across all countries,
  as is common.

A consolidation posts nothing in any organisation's books. Its exchange
rates and elimination adjustments live only in the consolidation.

How it works (proposed):

- **The group:**
  - A consolidation group has a name, a **parent organisation** and the other
    organisations in it.
  - It's made by someone who is an admin or owner of every organisation in
    it.
  - It's seen by anyone who is a member (viewer or above) of every one.
    Someone who stops being a member of one stops seeing it.
- **The group's currency and year:**
  - The group reports in the parent's base currency, with the parent's year
    end.
  - Members with another year end are fine. Every report is worked out from
    each member's ledger by date, so "this year" and "current year earnings"
    always mean the group's year, whatever the member's own year end. (This
    is how ERP software lines subsidiaries' periods up to the parent's calendar.)
- **Daily rates come in from the European Central Bank** (ERP software's Currency Exchange Rate Integration does the same with its own providers). An admin turns this on for an organisation. Each working day
  Tohyee reads the ECB's euro reference rates and adds a rate for each
  foreign currency the organisation uses to its exchange rates list (MC48),
  with the source "European Central Bank".
  - Rates against the organisation's base currency are worked out through
    the euro: NZD per AUD = (NZD per EUR) / (AUD per EUR), rounded to 6
    decimal places.
  - A rate someone typed for a date is never replaced.
  - The ECB publishes about 30 currencies, once each working day, and says
    its rates are for information. A currency it doesn't publish is typed in
    as today.
- **Consolidation exchange rates** (ERP software's consolidated exchange rates)
  are worked out by Tohyee, for each member currency and month, from the
  parent's exchange rates list (group currency per 1 unit of the member's
  currency):
  - **Current:** the rate in effect on the last day of the month.
  - **Average:** the member's profit and loss amounts in the month, each
    times the rate on its date, divided by their total (ERP software's weighted
    average).
  - **Historical:** the same, using the member's equity amounts (capital,
    drawings).
  - A month with no amounts of a kind needs no rate of that kind.
  - An admin can change a month's rates, with a reason. A changed rate isn't
    worked out again, and the history keeps both.
  - A report that needs a rate the list doesn't have is refused, and the
    refusal lists the dates.
- **Budget exchange rates** (ERP software's budget exchange rates table): one rate per member currency per month, typed in or imported.
  Budgets hold only profit and loss accounts, so one rate a month is enough.
  These rates convert each member's budget for the **consolidated budget vs
  actual**. Actuals use the consolidation rates.
- **Translation** (as is common and IAS 21: current, average and historical
  rates by account class):
  - **Profit and loss:** each month at that month's average rate.
  - **Assets and liabilities:** at the current rate of the report date's
    month.
  - **Equity** (capital, drawings): each month's postings at that month's
    historical rate.
  - **Earnings:** the sum of the translated profit and loss.
  - The difference left over is the **foreign currency translation reserve**,
    on its own line in equity.
- **Accounts:** they're matched by code across the organisations and shown
  with the parent's name for the code. This is the nearest Tohyee can get to
  ERP software's one shared chart. Each report has a column per organisation (in
  the group currency), an eliminations column and the consolidated total. A
  member's column can also be shown in its own currency.
- **Intercompany** (ERP software's intercompany accounts, with "Eliminate
  Intercompany Transactions" ticked):
  - In each organisation, an admin marks the accounts that hold amounts with
    another group member, naming that member.
  - What members owe each other in accounts receivable and payable is found
    from the contact each organisation links to the other organisation.
  - All of these are eliminated.
  - If the two sides don't agree, both are still eliminated. The difference
    shows on its own line, "Intercompany differences (check these)", with a
    warning, so the balance sheet still balances and nothing is hidden
    (question 1). This includes differences from exchange rates.
- **Elimination adjustments** (bookkeepers of every organisation): lines by
  account code and organisation, with a date and a description. For example,
  the investment in a subsidiary against its share capital. They're in the
  group currency and post nothing in any organisation.
- **Ownership:** only wholly owned members are supported, so there's no
  minority interest. Standard ERP software doesn't work minority interest out
  either; it's done there with journals or an add-on (question 2).

Setup:

- **Kowhai Holdings Ltd** (the parent): NZD, 31 March year end.
- **Kowhai Retail Ltd**: NZD, 31 March year end.
- **Kowhai Pty Ltd**: AUD, **30 June** year end.
- All three are on the same server.
- The owner is the owner of all three. Mere is a bookkeeper of Retail only.
- Holdings and Retail:
  - Holdings lent Retail 10,000.00 (Holdings 1150 Loan to Kowhai Retail;
    Retail 2150 Loan from Kowhai Holdings).
  - Holdings invested 4,000.00 in Retail's shares (Holdings 1160 Investment
    in Kowhai Retail; Retail 3000 Owner funds introduced 4,000.00).
  - Holdings invoices Retail a management fee of 1,000.00 + GST each month
    (Holdings 4150 Management fees; Retail 6250 Management fees).
  - October's fee, 1,150.00, is unpaid. Holdings' contact "Kowhai Retail
    Ltd" and Retail's contact "Kowhai Holdings Ltd" are linked to each
    other's organisation.
- Kowhai Pty Ltd started on 1 Sep 2026, when AUD 9,000.00 of capital was
  paid in (3000). In October it sold AUD 5,000.00 (4000) and spent
  AUD 3,000.00 (6200), all through its bank.
- Holdings' exchange rates list (from the ECB) has, in NZD per AUD,
  1.1000 for every day in September, 1.1200 for 1-30 October and 1.1500 on
  31 October.

- **CO1** the owner makes "Kowhai group" with Holdings as the parent, so it
  reports in NZD with a 31 March year end.
  - Kowhai Pty Ltd joins although its currency (AUD) and year end
    (30 June) differ.
  - Mere can't see the group, because she isn't a member of Holdings. A
    viewer of all three can.
  - Someone who isn't an admin of Kowhai Pty Ltd can't add it.
- **CO2** Holdings marks 1150 and 4150 as intercompany with Retail. Retail
  marks 2150 and 6250 as intercompany with Holdings.
- **CO3** Consolidation rates for AUD:
  - September: current 1.1000; historical 1.1000 (the capital paid in on
    1 Sep); no average, because there was no profit or loss.
  - October: current **1.1500** (31 Oct); average **1.1200**, which is
    (5,000.00 x 1.1200 + 3,000.00 x 1.1200) / 8,000.00. Had the sales been on
    a day at 1.1100 and the wages on a day at 1.1400, the average would have
    been (5,000.00 x 1.1100 + 3,000.00 x 1.1400) / 8,000.00 = **1.121250**.

  Kowhai Pty Ltd's October profit and loss, translated at 1.1200:
  - Sales AUD 5,000.00 = **5,600.00**.
  - Wages AUD 3,000.00 = **3,360.00**.
  - Net profit AUD 2,000.00 = **2,240.00**.
  - If Holdings' list had no AUD rate on or before 10 Oct, the report would
    be refused: "Holdings' exchange rates list has no AUD rate for 10 Oct
    2026."
- **CO4** Consolidated profit and loss, October 2026 (NZD):

  | Account | Holdings | Retail | Pty (NZD) | Eliminations | Consolidated |
  | --- | ---: | ---: | ---: | ---: | ---: |
  | 4000 Sales | | 20,000.00 | 5,600.00 | | 25,600.00 |
  | 4150 Management fees | 1,000.00 | | | -1,000.00 | 0.00 |
  | 5000 Cost of goods sold | | 8,000.00 | | | 8,000.00 |
  | 6010 Accounting fees | 200.00 | | | | 200.00 |
  | 6200 Wages and salaries | | 6,000.00 | 3,360.00 | | 9,360.00 |
  | 6250 Management fees | | 1,000.00 | | -1,000.00 | 0.00 |
  | **Net profit** | **800.00** | **5,000.00** | **2,240.00** | **0.00** | **8,040.00** |

- **CO5** Kowhai Pty Ltd's balance sheet at 31 Oct 2026, translated:
  - Bank AUD 11,000.00 at the month-end rate 1.1500 = **12,650.00**.
  - Capital AUD 9,000.00 at September's historical rate 1.1000 (the month
    it was paid in) = **9,900.00**.
  - Current year earnings 2,240.00 (CO3; no profit or loss in September).
  - Foreign currency translation reserve 12,650.00 - 9,900.00 - 2,240.00 =
    **510.00**.
  - Its own year started on 1 July, but in the group, "current year" means
    the group's year, from 1 April 2026.
- **CO6** Consolidated balance sheet at 31 Oct 2026, before adjustments:
  - Holdings: 1000 bank 4,800.00, 1100 receivable 1,150.00 (all from
    Retail), 1150 loan 10,000.00 and 1160 investment 4,000.00, totalling
    19,950.00; GST 150.00, 3000 19,000.00 and current year earnings 800.00.
  - Retail: bank 17,000.00 and 1410 goods for resale 3,000.00 (bought
    outside the stock records; 1400 only moves with stock items), totalling
    20,000.00; 2000 payable 1,150.00 (all to Holdings), 2100 GST -150.00
    (claimable on Holdings' fee, on the GST liability account), 2150 loan
    10,000.00, 3000 4,000.00 and current year earnings 5,000.00. (Corrected 5 Oct 2026 when built: as first written,
    Retail's bank was 17,150.00 with no GST, which doesn't follow from the
    setup; the totals were the same.)
  - Kowhai Pty Ltd as in CO5.
  - Eliminated: the loan (10,000.00 on each side) and what's owed (1,150.00
    on each side). Both organisations' GST (Holdings owes 150.00, Retail can
    claim 150.00) is on 2100, so it nets to 0.00.
  - Consolidated assets: bank **34,450.00**, goods for resale **3,000.00**
    and investment **4,000.00**, totalling **41,450.00**.
  - Consolidated liabilities and equity: GST **0.00**, 3000 **32,900.00**,
    current year earnings **8,040.00** and foreign currency translation
    reserve **510.00**, totalling **41,450.00**.
- **CO7** the owner adds the elimination adjustment "Investment in Retail" at 31
  Oct 2026: Dr Retail 3000 4,000.00 / Cr Holdings 1160 4,000.00.
  - The consolidated balance sheet is now assets **37,450.00** = 3000
    **28,900.00** + earnings **8,040.00** + reserve **510.00**.
  - Refused: an adjustment that doesn't balance; an account code an
    organisation doesn't have; an adjustment by Mere, who isn't a bookkeeper
    of Holdings (to her the group doesn't exist).
  - Nothing is posted in any organisation.
- **CO8** Different year ends: the consolidated profit and loss for the
  group's year to date, 1 Apr-31 Oct 2026, includes Kowhai Pty Ltd's
  September and October (each at its own month's average rate), although
  Pty's own year started on 1 July. A report for 1 Jul 2026-30 Jun 2027 can
  be run too: any dates work, and only the "year" totals follow the
  parent's year.
- **CO9** Differences: if Retail had recorded the loan as 9,950.00, with
  50.00 put elsewhere, both sides are still eliminated. "Intercompany
  differences (check these)" shows **50.00**, with "Holdings 1150 10,000.00
  and Retail 2150 9,950.00 don't agree". It's an asset line when the difference is a debit
  (as here) and a liability line when it's a credit, so the totals are
  41,500.00 on both sides.
- **CO10** The connected AI can read a consolidation (question 3):
  `list_consolidations` and `consolidated_report` show the groups whose
  every organisation the key's owner can see, as they'd see them. It can't
  change groups, rates or adjustments.
- **CO11** Consolidated budget vs actual, October 2026: Kowhai Pty Ltd's
  overall budget for 4000 Sales is AUD 4,500.00 and its October budget rate
  is **1.1000**, so its budget is **4,950.00**. Its actual is 5,600.00 (CO3).
  With Retail's 4000 budget of 18,000.00, the group's 4000 budget is
  **22,950.00** against an actual of **25,600.00**.
- **CO12** Profit on stock still in the group (not yet reviewed). On 25 Oct 2026 Holdings buys
  goods for 1,000.00 and sells them to Retail for 1,500.00, paid. Retail
  still has them (1410) on 31 Oct. 4000, 5000 and 1410 aren't intercompany
  accounts, so nothing is eliminated automatically: consolidated net profit
  for October is **8,540.00**, goods for resale **4,500.00** and both sides
  of the balance sheet **41,950.00**. The owner adds the adjustment "Sale to
  Retail and the profit in its stock" at 31 Oct: Dr Holdings 4000 1,500.00 /
  Cr Holdings 5000 1,000.00 / Cr Retail 1410 500.00. Consolidated net profit
  is now **8,040.00** (current year earnings too), goods for resale
  **4,000.00** and both sides **41,450.00**: the group's profit and net
  assets drop by the 500.00 not yet made outside the group. Tohyee doesn't
  work out unrealised profit itself; the adjustment is typed.
- **CO13** A member leaves the group (Codex, delegated by owner; not yet reviewed). other accounting software has no groups and
  ERP software's handling of a subsidiary that's sold is part of its own
  acquisition and disposal setup, so Tohyee refuses rather than guessing. Kowhai Pty Ltd sells its business and leaves the group after
  30 Sep 2026: The owner sets its last day to 30 Sep. The consolidated balance
  sheet at **30 Sep 2026** still has three columns (Holdings, Pty, Retail);
  at **31 Oct 2026** it has two (Holdings, Retail), and none of Pty's
  balances are in it. October's profit and loss (1 Oct to 31 Oct) is Holdings
  and Retail only. A profit and loss for **1 Apr to 31 Oct 2026** is refused:
  "Kowhai Pty Ltd left the group after 2026-09-30. Tohyee doesn't split an
  organisation's results at the day it joined or left, so choose dates on
  one side of that." The same happens for a member that joins part-way. A
  balance sheet the owner saved at 31 Oct before setting the date keeps all three
  organisations and its figures as they were. Groups with no dates are
  unchanged. Tohyee doesn't do acquisition or disposal accounting (gain on
  sale, pre-acquisition equity); those need their own example.
- **CO14** The group's CRM pipeline in one currency (not yet reviewed). Open opportunities: Holdings NZD 2,400.00 and Retail NZD
  1,000.00 (both at 10%), Pty AUD 1,250.50 (10%). The workspace shows
  **NZD 3,400.00** (weighted 340.00) and **AUD 1,250.50** (weighted 125.05)
  on separate lines. Choosing "Also translated into NZD" at 31 Oct 2026, with
  the parent's AUD rate 1.15 that day: 1,250.50 × 1.15 = 1,438.075, rounded
  to **1,438.08**, plus 3,400.00 = **NZD 4,838.08**, labelled with the rate
  and its date. It isn't posted or used in any report.
- **CO15** Three currencies, and charts that don't match (24 Nov 2026; the
  owner asked Claude to look for bugs; following common practice, not yet
  reviewed). A New Zealand parent (NZD) with a US office (USD) and a UK
  office (GBP). The parent's list has USD 1.65 from 1 Apr 2026 and 1.70 on
  31 Oct, and GBP 2.10 from 1 Sep and 2.20 on 31 Oct.
  - **A code that's a different kind of account.** 6900 is Staff training
    (an expense, 700.00) in New Zealand and Deposits paid (an asset, USD
    1,500.00) in the US. Each kind is its own line: October's profit and
    loss has 6900 Staff training **700.00**, and the balance sheet at 31
    Oct has 6900 Deposits paid **2,550.00** (1,500.00 at 1.70). Both sides
    of the balance sheet agree, in every column. A notice names the code
    and says to give them different codes. (Before this, the US asset was
    left off the balance sheet and it was out by 2,550.00.)
  - **The same code, the same kind, different names.** 6910 is Advertising
    in New Zealand (300.00) and Rent in the UK (GBP 1,200.00 at October's
    2.10 = 2,520.00). They add up on one line, **2,820.00**, under the
    first name, and a notice says so. Tohyee doesn't map one chart of
    accounts onto another: organisations in a group need matching codes.
  - **Rates that aren't there.** The US office's books begin on 1 Jul 2024,
    before the parent's first USD rate. The balance sheet is refused once
    for the currency: "…has no USD rate for 1 Jul 2024, or for 1 later date
    in the US office's books up to 15 Aug 2024. One USD rate dated 1 Jul
    2024 or earlier covers them all." ECB rates only reach back about 90
    days, so an older office needs one typed rate. The Rates tab shows no
    current rate for a month the list doesn't cover, never 1.000000. A rate
    from a set stops at the end of its period, as everywhere else.
  - **A loan between currencies.** New Zealand lent NZD 10,000.00; the US
    office holds USD 6,000.00, which is 10,200.00 at 1.70. Both sides are
    eliminated and the **200.00** shows as an intercompany difference
    (CO9), with a note that the books are in different currencies so it
    can be the rate moving.
  - **Budget vs actual ends in net profit.** With October's sales 28,500.00
    against a budget of 21,200.00 (NZ 10,000.00 and USD 7,000.00 at a
    budget rate of 1.60) and costs 3,520.00 against 500.00, the last row
    is Net profit: actual **24,980.00**, budget **20,700.00**, variance
    **4,280.00**. Only income and cost accounts are in it.
- **CO16** Chart mapping (25 Nov 2026; the owner asked for it; the rules
  are Claude's, following common practice, not yet reviewed). In a group,
  each account of a member other than the parent can be sent to one of the
  parent's accounts. It then adds up on that line whatever its own code.
  An account left alone goes by its own code, as before. Kept for the
  group, in the core database (migration 0030); nothing in any
  organisation's books changes.
  - A New Zealand parent has 6910 Advertising (300.00) and 6900 Staff
    training (700.00). Its US office (USD, at 1.70) has its own chart:
    6500 Marketing (USD 1,000.00), 7100 Office rent (USD 2,000.00) and
    6900 Deposits paid, an asset (USD 1,500.00).
  - **Before:** 6500 Marketing 1,700.00 and 7100 Office rent 3,400.00 are
    lines of their own, and 6900 clashes (CO15).
  - **Map** 6500 Marketing to 6910 Advertising, and 6900 Deposits paid to
    the parent's 1290 Deposits. **After:** 6910 Advertising is 300.00 +
    1,700.00 = **2,000.00**; the balance sheet has 1290 Deposits
    **2,550.00** and no 6900; there's no clash notice; net profit is
    unchanged and the balance sheet agrees. 7100 Office rent, not mapped,
    is still its own line.
  - **Same kind only.** An account goes to one of the same class (asset,
    liability, equity, revenue, expense): mapping 6500 Marketing to 1290
    Deposits is refused, because the class decides which report and which
    exchange rate an amount takes. Within a class it lands in the parent
    account's section (a US expense mapped to a parent direct cost shows
    under cost of sales).
  - **Budgets follow.** The US office's budget of USD 800.00 on 6500, at a
    budget rate of 1.50, is 1,200.00 against 6910 Advertising.
  - **A map that no longer fits** (the parent's account was removed, or is
    a different class now) is set aside: the account goes back to its own
    code, the reports say "Some chart mapping no longer fits (1 in the US
    office)", and the Chart mapping tab marks it to choose again.
  - **The screen** (the group's Chart mapping tab) lists a member's
    accounts with where each adds up. It opens on the ones to look at:
    accounts with no map and no account of the same code and class in the
    parent. "Match by name" proposes the parent's account with the same
    name and class when there's exactly one; nothing is saved until Save.
    Anyone who can see the group can read it; an admin or owner of every
    organisation changes it, as for the group's rates. Each save is in the
    audit history.
  - **Through an AI key.** `get_consolidation_chart_mapping` reads it
    (the accounts to look at, unless asked for all), and a Full access key
    whose owner is an admin of every organisation sets it with
    `set_consolidation_chart_mapping`, under the same rules.
- **CO17** Only the marked account is eliminated (21 Dec 2026; built by
  ChatGPT; following common practice, not yet reviewed). Reuses CO16, with
  the US office's 6500 Marketing (USD 1,000.00) and 7100 Office rent (USD
  2,000.00, paid to an outside landlord) both mapped to the parent's 6910
  Advertising.
  - At 1.70 the US column on 6910 is 5,100.00, and New Zealand's is 300.00.
    Only Marketing is marked as intercompany, so only **1,700.00** comes
    off: 6910 consolidates to **3,700.00**. (Before this, the whole
    5,100.00 came off, and again for each marked account on the line.)
  - Nothing in the parent answers it, so 1,700.00 shows as an intercompany
    difference (CO9): profit is -700.00 - 3,700.00 - 1,700.00 =
    **-6,100.00**, the same as the two organisations combined.
  - Marking both accounts takes off 5,100.00, once.
  - The balance sheet is the same: the US bank account (USD 15,500.00) and
    the deposit (USD 1,500.00) both on 1290 are 28,900.00, and only the
    marked deposit's 2,550.00 comes off, leaving **26,350.00**.
  - **The reconciliation** under each report lists every pair with its
    accounts, amounts, rates and difference, and for profit and loss how
    the members' profits become the group's. For CO12: 8,540.00 less
    1,500.00 of revenue plus 1,000.00 of cost is **8,040.00**.
  - **Reviewing a saved copy.** An admin or owner of every member, other
    than the person who saved it, approves or returns it once, with a note.
    A copy with warnings or differences (an exchange rate moving, say) is
    approved only when the reviewer ticks that they accept them and says why
    in the note; it then reads "Approved with warnings accepted" beside them.
    A copy with no reconciliation, a balance sheet that doesn't balance or
    profit that isn't explained can't be approved at all. Approval covers
    that copy only: nothing is posted or locked.
- **FX1** Holdings (NZD) turns on ECB rates. The ECB's rates for 5 Oct 2026
  are, per EUR, NZD 1.9000 and AUD 1.7000, so Holdings' list gets AUD
  **1.117647** on 5 Oct, from "European Central Bank". A rate the owner typed for
  5 Oct stays, and the ECB one isn't added. Weekends and ECB holidays get
  no rate; the rate before them applies (MC48). Kowhai Pty Ltd (AUD) gets
  NZD 1.7000 / 1.9000 = **0.894737** for 5 Oct. If the ECB can't be reached,
  the next run tries again, and the settings show when the last rates came
  in.

Built (core migration 0007, tenant migrations 0102 and 0361).
Test: `tests/integration/consolidation.test.ts` (CO1-CO12, CO15-CO17, FX1);
`tests/unit/consolidation-workpaper.test.ts` and
`tests/unit/consolidation-review.test.ts` (CO17);
`tests/integration/group-workspace.test.ts` and
`tests/unit/group-workspace.test.ts` (CO13, CO14; the tests use the
same dates and numbers with a made-up Harakeke group). AI
commentary is item 6 part 3.

**AI commentary** (item 6): the plan says "AI commentary as a suggestion
only". ERP software 2025.1 writes explanations of variances and trends next to
its reports with its own built-in AI. Tohyee has no built-in AI, only the
connected one. Proposed: the connected AI can save a
commentary on a forecast or consolidated report. It's shown as "Suggested by
The owner's AI key Claude, not checked" until a person edits or accepts it, and
it can be removed (question 5).

- **AC1 (the forecast):** the owner's AI key Claude (draft level) reads the
  forecast and suggests "Cash dips in week 6 when GST is paid." for
  "Weeks from 5 Oct 2026 to 3 Jan 2027". It shows as **Suggested by the owner's
  AI key Claude, not checked**. Vic (viewer) can read it but not accept or
  add one. Mere (bookkeeper) edits it to "Cash dips in week 6 when GST of
  4,200.00 is paid." and accepts it: it then shows who suggested it and
  that Mere checked it. Mere's own commentary is accepted when written. A
  removed one disappears from the report but is kept with who removed it.
  A read-only key can't suggest one.
- **AC2 (a group):** the same key suggests "Management fees eliminate." on
  the group's October profit and loss. Vic (viewer of every member) reads
  it but can't accept or add; Mere, who isn't in every member, can't see the
  group at all. The owner accepts it as it is and writes her own on the balance
  sheet. The amounts in the reports never change.

Built (core migration 0008, tenant migration 0103). Test:
`tests/integration/report-commentary.test.ts` (AC1, AC2).

**Questions for the owner (cash flow forecast and consolidation), decided**
(5 Oct 2026: show differences, wholly owned only, AI commentary as a suggestion, forecast like Cash 360, the AI can read groups, rates from the ECB with budget rates typed, and the examples approved):
1. **Intercompany amounts that don't agree:** show the difference on its
   own line (proposed), or refuse to show the report until they agree? (We
   couldn't find what ERP software does here.)
2. **Members not wholly owned:** not supported for now (proposed), as in
   standard ERP software?
3. **The connected AI and consolidations:** the owner: a key can read the groups
   its owner can see.
4. **Consolidation rates:** the owner: rates come in (from the ECB), and the
   consolidation, current and historical rates are worked out from them, as
   in ERP software, with budget exchange rates typed per month.
5. **AI commentary:** saved as a labelled suggestion that a person accepts,
   edits or removes (proposed)?
