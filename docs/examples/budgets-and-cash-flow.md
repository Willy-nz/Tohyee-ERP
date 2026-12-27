# Worked examples: Budgets and cash flow

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

Tests for some of these examples (the rest are named beside each example):

- `tests/integration/budgets.test.ts` (BU1-BU8)

## Budgets (examples not yet approved by the owner)

Written overnight from common practice for budget manager; the owner hasn't approved them yet.
Every organisation has an **overall budget**, which can't be archived, and
can add **named budgets**, each optionally for **one tracking value** (a
Department, or a not-for-profit's grant or segment as a custom segment). A
budget holds an **amount per profit and loss account per month**, in the
account's natural direction (income as credits, costs as debits, so both are
typed as positive amounts), with at most the currency's decimal places.
Budgets **post nothing** and never change a ledger figure.

- Amounts are typed, or **quick filled** for chosen accounts over chosen
  months: the **same amount each month**, optionally changing by a % each
  month (worked out exactly and rounded once per month, so rounding never
  compounds, like the usual "adjust by % each month"), or **last year's
  actuals** for the same months (filtered to the budget's tracking value
  when it has one), optionally changed by a % (each month rounded once,
  halves away from zero). A quick fill replaces those months' amounts.
- Only **profit and loss accounts** (revenue, other income, direct costs,
  expenses, depreciation) take budget amounts; the database refuses others.
- Budgets are **archived**, never deleted (the database refuses deleting a
  budget or an amount; an amount is set to 0.00 instead). An archived budget
  can't change until it's brought back. Names are unique among budgets that
  aren't archived, ignoring case. A budget's tracking value never changes.
- Every change of amounts is in the history with the amounts before and
  after, and who changed them. Budgets are saved against the version that was
  loaded, so two people can't overwrite each other's changes.
- **Budget vs actual** (Reporting): for whole months, each profit and loss
  account's actual (from the ledger, like the profit and loss, and only lines
  tagged with the budget's value or one under it when it has one), budget,
  **variance** (actual less budget) and **variance %** (variance / budget,
  1 decimal place, halves away from zero, blank when the budget is 0.00),
  with section totals, gross profit and net profit. A positive variance on a
  cost means it's **over** budget.
- **Budget column in custom reports** : a profit and loss custom
  report can show a chosen budget for its first period, and an **actual less
  budget** column. A published copy keeps the budget figures as they were.

Setup: the starting chart, a 31 March year end, Advanced reporting on,
Department values Retail and Wholesale, and these journals (through 1000;
the 4000 lines tagged as shown, everything else untagged):

| Date | Journal |
| --- | --- |
| 1 Apr, 1 May, 1 Jun 2025 | Dr 6150 Rent 500.00 / Cr 1000 (each) |
| 10 Apr 2025 | Dr 1000 1,000.00 / Cr 4000 700.00 (Retail) / Cr 4000 300.00 (Wholesale) |
| 12 May 2025 | Dr 1000 1,200.00 / Cr 4000 1,200.00 (Retail) |
| 9 Jun 2025 | Dr 1000 800.00 / Cr 4000 800.00 (Wholesale) |
| 1 Apr, 1 May, 1 Jun 2026 | Dr 6150 500.00 / Cr 1000 (each) |
| 10 Apr 2026 | Dr 1000 1,100.00 / Cr 4000 800.00 (Retail) / Cr 4000 300.00 (Wholesale) |
| 12 May 2026 | Dr 1000 1,000.00 / Cr 4000 1,000.00 (Retail) |
| 8 Jun 2026 | Dr 1000 1,300.00 / Cr 4000 1,000.00 (Retail) / Cr 4000 300.00 (Wholesale) |
| 20 Jun 2026 | Dr 6010 Accounting fees 250.00 / Cr 1000 |

- **BU1** A new organisation has one budget, **Overall budget**, which
  can't be archived (the database refuses too). A named budget "Retail
  plan" for Department: Retail is added; a second "retail plan" is refused
  while the first isn't archived. With Advanced reporting off a budget can't
  have a tracking value, and an archived value can't be chosen. Archiving
  Retail plan moves it to the archived list; while archived its amounts
  can't change; bringing it back works. The database refuses deleting a
  budget and changing its tracking value. No journals are posted.
- **BU2** Typing the overall budget's amounts: 4000 Apr 2026 **1,000.00**,
  May **1,000.00**, Jun **1,200.00**; 6150 **500.00** for each of Apr-Jun
  2026; 6010 Jun 2026 **200.00**. The grid for 12 months from Apr 2026 shows
  4000's total **3,200.00** and a total for Apr of **1,500.00**. The history
  shows each amount changed from 0.00. Refused, with nothing saved: account
  1000 (not a profit and loss account; the database refuses too), 10.005
  (three decimal places), a month "2026-13", the same account and month
  twice, and a save against an older version. The database refuses deleting
  an amount.
- **BU3** Quick fill, same amount: 6150 at **500.00** for 12 months from
  Apr 2026 makes every month 500.00 (total **6,000.00**). With **+2%** each
  month the first six months are **500.00, 510.00, 520.20, 530.60, 541.22,
  552.04** (500.00 x 1.02^n, each rounded once).
- **BU4** Quick fill, last year's actuals, Apr-Jun 2026 on the overall
  budget: 4000 becomes **1,000.00, 1,200.00, 800.00**; with **+10%**,
  **1,100.00, 1,320.00, 880.00**; 6150 with **-5%**, **475.00** each month.
  On Retail plan (Department: Retail) 4000 becomes **700.00, 1,200.00,
  0.00**, only last year's Retail lines.
- **BU5** Budget vs actual, the overall budget (BU2), Apr-Jun 2026:

  | Row | Actual | Budget | Variance | % |
  | --- | ---: | ---: | ---: | ---: |
  | 4000 Sales | 3,400.00 | 3,200.00 | 200.00 | 6.3 |
  | Gross profit | 3,400.00 | 3,200.00 | 200.00 | 6.3 |
  | 6010 Accounting fees | 250.00 | 200.00 | 50.00 | 25.0 |
  | 6150 Rent | 1,500.00 | 1,500.00 | 0.00 | 0.0 |
  | Expenses | 1,750.00 | 1,700.00 | 50.00 | 2.9 |
  | Net profit | 1,650.00 | 1,500.00 | 150.00 | 10.0 |

  For June alone: Sales **1,300.00 / 1,200.00 / 100.00 / 8.3**, Expenses
  **750.00 / 700.00 / 50.00 / 7.1**, Net profit **550.00 / 500.00 / 50.00 /
  10.0**. An account with actuals and no budget shows a blank %. A 'from'
  month after the 'to' month is refused.
- **BU6** Budget vs actual for Retail plan with 4000 at **900.00** for each
  of Apr-Jun 2026: actual **2,800.00** (Retail lines only: 800.00 + 1,000.00
  + 1,000.00), budget **2,700.00**, variance **100.00**, **3.7**%. Rent and
  fees aren't tagged Retail, so they aren't in it; net profit **2,800.00 /
  2,700.00 / 100.00 / 3.7**.
- **BU7** A custom profit and loss (CR1) for June 2026 with a budget column
  (the overall budget, BU2) and actual less budget: Revenue **1,300.00 |
  1,200.00 | 100.00**, Expenses **750.00 | 700.00 | 50.00**, Net profit
  **550.00 | 500.00 | 50.00**. With one quarterly column (Apr-Jun 2026) the
  budget column is the three months: Revenue budget **3,200.00**, Net profit
  **1,650.00 | 1,500.00 | 150.00**. Publishing keeps the figures: after June's
  4000 budget changes to 1,250.00 the draft's Revenue budget is **1,250.00**
  and the published copy's still **1,200.00**. Refused: a budget column on a
  balance sheet, an actual less budget column without a budget column, and a
  budget that doesn't exist.
- **BU8** Viewers can list and open budgets and budget vs actual; only
  bookkeepers and admins can add, change, fill and archive them. Across
  BU1-BU8 budgets post no journals.

### Not supported yet (refused rather than guessed)

- **Balance sheet budgets** (other accounting software has them): budgets hold profit and loss
  accounts only, and the database refuses others.
- A budget for **more than one tracking value** (other accounting software allows two
  categories): one value per budget.
- Importing and exporting budgets (other accounting software's CSV), and budget columns on the
  standard profit and loss (they're on custom reports and budget vs actual).
- A budget column for a period other than the custom report's first column,
  and a year to date budget column.

### Questions for the owner (budgets), decided

The questions asked, and their answers, are kept below.

- Variance is actual less budget for every row, so on costs a positive
  variance is over budget. Would you rather costs show budget less actual
  (so positive is always good), as some reports do?
- Should budgets also cover balance sheet accounts, as is common's do?
- Is one tracking value per budget enough for grants and segments, or do
  you need a budget for a combination (e.g. a Department and a Grant)?

## Cash flow forecast

Item 6 of the add-ons plan, part 1. It works like the usual Cash 360
(and other accounting software's short-term cash flow): what's expected to come into and go out of
the bank, worked out from what's already in the books. It **posts nothing**.
The only thing it stores is the forecast items a person adds.

How it works (proposed, following Cash 360):

- **Start:** the ledger balance of the chosen bank accounts today, in the
  business time zone. All bank accounts are chosen by default; credit cards
  can be added.
- **Periods:** days, weeks (Monday to Sunday) or months, counted from the
  period with today in it, for 3 months by default (Cash 360's default),
  up to 12. Each period shows money in, money out, the net and the closing
  balance. The lowest closing balance is pointed out, and so is the first
  period that closes below zero.
- **Money in:**
  - Approved sales invoices with something still due, after payments and
    credit, on their due date. Overdue ones go in the first period, marked
    overdue. Cash 360 also puts open invoices in by due date, and Tohyee
    doesn't predict late payment.
  - Repeating invoices due to be made, for their total, on the due date their
    template gives them.
  - Ticked: approved **sales orders**, for what's not yet invoiced, on their
    expected date (else their order date) plus the customer's payment terms.
- **Money out:**
  - Approved bills, in the same way as invoices.
  - Repeating bills.
  - Approved expense claims still to be paid. They have no due date, so they
    go in the first period.
  - Ticked: approved **purchase orders**, for what's not yet billed, on their
    delivery date (else their order date) plus the supplier's payment terms.
- **Account averages** (Cash 360's account categories): for chosen accounts
  (e.g. 6200 Wages), the average daily movement over the last 3 or 6 whole
  months. Each period gets that daily amount times its number of days,
  rounded per period. This is how wages get in without Tohyee guessing pay
  days. (Built: the GST account's movement nets GST collected against GST
  paid, so it doesn't measure GST payments; GST is a forecast item.)
- **Forecast items** (Cash 360's additional values; bookkeepers add them):
  money in or out, with a date and an amount, once or repeating every week
  or month until a date. For example, "GST payment".
- **Other currencies:** an amount due in another currency is converted at
  the latest rate on or before today: the exchange rates list's rate, or else
  the last rate used. Tohyee never guesses a rate. With no rate, the amount
  is left out and listed.
- **Drafts:** draft invoices and bills are left out unless "include drafts"
  is ticked, and then they're marked as drafts.
- **Drill-down and export:** every amount opens the documents it's made of.
  The forecast is exported like other reports (CSV, Excel, PDF).

Setup:

- Kowhai Ltd, NZD. Today is **Monday 5 Oct 2026**.
- Bank accounts: 1000 Business account **12,000.00** and 1010 Savings
  **5,000.00**, so the forecast starts at **17,000.00**.
- Weekly periods, 13 weeks: week 1 is 5-11 Oct, week 2 is 12-18 Oct, and so
  on to week 13, 28 Dec-3 Jan.
- The exchange rates list has a USD rate of 1.6500 NZD per USD from 1 Oct.

- **CF1** Money in from invoices:
  - INV-0101 Aroha Cafe, due 30 Sep, **2,300.00** still due: week 1,
    marked overdue.
  - INV-0102 Koru Ltd, due 15 Oct, **1,150.00**: week 2.
  - INV-0103 Pacific Co, USD 1,000.00 due 20 Oct: **1,650.00** at 1.6500,
    week 3.
  - INV-0104 Tui Ltd, total 2,000.00 with 500.00 paid, due 31 Oct:
    **1,500.00**, week 4.
  - A voided invoice and a paid one aren't in the forecast.
- **CF2** Money out from bills and claims:
  - K-301 Kauri, **460.00** due 9 Oct: week 1.
  - K-300 Kauri, **1,150.00** due 20 Oct: week 3.
  - Approved claim CLAIM-12, **345.00** unpaid: week 1.
- **CF3** Repeating documents:
  - A repeating invoice to Aroha Cafe, 575.00 a month from 1 Nov, due 20
    days after it's made: **575.00** on 21 Nov (week 7) and on 21 Dec
    (week 12).
  - A repeating bill for rent, 2,300.00 on the 1st of each month, due the
    same day: 1 Nov (week 4), 1 Dec (week 9) and 1 Jan 2027 (week 13).
  - A paused template isn't in the forecast. A template that ends on 30 Nov
    gives only 1 Nov.
- **CF4** Mere adds a forecast item "GST payment": money out, **3,200.00**
  on 28 Oct (week 4). The history says who added and changed it.
- **CF5** The forecast:

  | Week | In | Out | Closing |
  | --- | ---: | ---: | ---: |
  | 1 (5-11 Oct) | 2,300.00 | 805.00 | 18,495.00 |
  | 2 | 1,150.00 | 0.00 | 19,645.00 |
  | 3 | 1,650.00 | 1,150.00 | 20,145.00 |
  | 4 | 1,500.00 | 5,500.00 | 16,145.00 |
  | 5, 6 | 0.00 | 0.00 | 16,145.00 |
  | 7 | 575.00 | 0.00 | 16,720.00 |
  | 8 | 0.00 | 0.00 | 16,720.00 |
  | 9 | 0.00 | 2,300.00 | 14,420.00 |
  | 10, 11 | 0.00 | 0.00 | 14,420.00 |
  | 12 | 575.00 | 0.00 | 14,995.00 |
  | 13 (28 Dec-3 Jan) | 0.00 | 2,300.00 | **12,695.00** |

  Lowest closing balance: **12,695.00**, in week 13. Shown by month instead,
  the same amounts give October in 6,600.00 / out 5,155.00 (rent on 1 Nov is
  in November).
- **CF6** Account average for 6200 Wages over the last 3 months: July,
  August and September 2026 (92 days) total 36,800.00, which is **400.00 a
  day**. That's **2,800.00** out each week (12,400.00 in October by month).
  Week 13 now closes at 12,695.00 - 36,400.00 = **-23,705.00**. The first
  week below zero is week 6 (9-15 Nov), which closes at **-655.00**.
- **CF7** "Include sales orders and purchase orders" ticked:
  - SO-0004 to Koru Ltd, 2,300.00 with 1,150.00 already invoiced, expected
    1 Oct; Koru's terms are 20th of the next month. **1,150.00** comes in on
    20 Nov (week 7).
  - PO-0007 from Kauri, 920.00 with nothing billed, delivery 14 Oct, with
    supplier terms of 14 days. **920.00** goes out on 28 Oct (week 4).
  - Both are marked as from orders.
- **CF8** "Include drafts" ticked: a draft invoice to Koru for 400.00 due 8
  Oct adds 400.00 to week 1, marked as a draft. A USD invoice when there's
  no USD rate at all is left out and listed: "INV-0105 (USD 300.00): no USD
  exchange rate to convert it."
- **CF9** Viewers can see the forecast; only bookkeepers add forecast items
  and choose the accounts to average. The connected AI (any level) can read
  it with `cash_flow_forecast`.

Built (tenant migration 0101). Test:
`tests/integration/cash-flow-forecast.test.ts` (CF1-CF9).
