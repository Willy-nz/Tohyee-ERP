# Worked examples: Income tax

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

## Income tax stage 1: taxable income, tax, provisional tax and terminal tax (ITX1-ITX10; from IRD's published rules, read by Claude 16 Oct 2026, not yet reviewed by an accountant)

Tax is law, so these examples are **not** "as is common practice": they were written
from IRD's own pages (listed below) and need the owner or Wilfred to check them
before anyone relies on the figures. The screen says so until they're
reviewed. Tested in `tests/unit/income-tax-rules.test.ts` and
`tests/integration/income-tax.test.ts`. Nothing here posts to the books,
files a return, makes a payment or chooses a provisional tax option.

Sources (read 16 Oct 2026 through a summarising fetch tool, so check the
pages): IRD "Tax rates for individuals"; "Work out provisional tax using the
standard option"; "Provisional tax options - Standard option"; "Payment dates
for provisional tax"; "Interest on provisional tax"; IR289 *Provisional tax*
(April 2025); IR328 tax calendar 2026-27; "7 February" campaign page;
"Entertainment expenses".

- **ITX1 What's covered.** A **company** (28%) or an **individual sole
  trader** (individual rates), for income years **2025 onwards** (with a 31
  March balance date, the 2025 income year is 1 April 2024 to 31 March
  2025; other balance dates: ITX41-ITX43). Anything else (trusts, partnerships, LTCs,
  Māori authorities, earlier years) says it isn't supported yet rather than
  guessing. Individuals' ACC earners' levy, independent earner tax credit,
  Working for Families and student loans aren't worked out. Only **owners and
  admins** see or change income tax, because a sole trader's other income is
  personal.
- **ITX2 Tax treatment of an account.** Every income and expense account
  counts in full unless set otherwise: **Not deductible** (an expense added
  back in full, e.g. fines, income tax itself, private spending), **Entertainment,
  50% deductible** (half added back; IRD: entertainment with a "significant
  private element" is 50% deductible), **Business use %** (the private part
  of an expense added back: 80% business use adds back 20%), or **Not
  taxable** (income taken off, e.g. capital gains). The capital gains on
  disposal of fixed assets account (7040) starts as Not taxable; all can be
  changed, from an income year on (ITX75). Only profit and loss accounts take a treatment. Changes are in the
  history. GST on the non-deductible half of entertainment isn't adjusted
  here.
- **ITX3 Taxable income (company).** Kererū Joinery Ltd, 2026 income year.
  Profit and loss: Sales 480,000.00; Capital gains on disposal 3,000.00 (Not
  taxable); Purchases 180,000.00; Wages 150,000.00; Entertainment 2,400.00
  (50%); Fines 350.00 (Not deductible); Motor vehicle 9,000.00 (80% business
  use); Depreciation 12,000.00; Other expenses 60,000.00. Net profit
  **69,250.00**. Adjustments: entertainment +1,200.00; fines +350.00; motor
  vehicle private use +1,800.00; capital gain -3,000.00; a typed adjustment
  "Holiday pay accrued but not paid within 63 days" +4,000.00. Taxable income
  before losses **73,600.00**. Losses brought forward (typed) 10,000.00, all
  used (the screen reminds that a company can use them only if shareholder
  continuity holds). Taxable income **63,600.00**. Tax at 28% **17,808.00**.
  Tax credits (typed: RWT on interest) 140.00. **Residual income tax (RIT)
  17,668.00**. Book depreciation is used as tax depreciation for now, and the
  screen says so.
- **ITX4 Individual rates.** Mere Tane, sole trader. Business taxable income
  70,000.00 plus typed other income (interest) 1,000.00 = **71,000.00**.
  2026 income year (from 1 April 2025: 10.5% to 15,600; 17.5% to 53,500; 30%
  to 78,100; 33% to 180,000; 39% over): 1,638.00 + 6,632.50 + 5,250.00 =
  **13,520.50**; less RWT 330.00 = RIT **13,190.50**. The same income in the
  2025 income year (IRD's rates for 1 April 2024 to 31 March 2025: 10.5% to
  14,000; 12.82% to 15,600; 17.5% to 48,000; 21.64% to 53,500; 30% to 70,000;
  30.99% to 78,100; 33% to 180,000; 39% over): 1,470.00 + 205.12 + 5,670.00
  + 1,190.20 + 4,950.00 + 309.90 = **13,795.22**. Tax is worked out exactly
  and rounded once to the cent, half up. A loss gives no tax; it's carried
  forward with any losses brought forward that weren't used.
- **ITX5 Standard provisional tax, last year's return filed on time.**
  Kererū's 2026 RIT 17,668.00 is typed from IRD's assessment, and the 2026
  return was filed on 20 June 2026. For the 2027 income year: 17,668.00 + 5%
  = **18,551.40**, in three instalments of **6,183.80** due **28 Aug 2026,
  15 Jan 2027, 7 May 2027**. Amounts that don't divide evenly are rounded
  half up to the cent, and the last instalment is what's left, so they add
  up exactly. RIT of 5,000.00 or less last year means no provisional tax (see
  ITX8).
- **ITX6 Last year's return filed late, with an extension of time.** As ITX5 (for a taxpayer with a tax agent's extension of time; without one, see ITX67), but 2025 RIT was 12,000.00
  and the 2026 return was filed on 10 Oct 2026 (after the first instalment,
  before the second). Instalment 1: 12,000.00 + 10% = 13,200.00 ÷ 3 =
  **4,400.00**. Instalment 2: 18,551.40 x 2 ÷ 3 = 12,367.60, less what was
  paid towards the year before 15 Jan 2027 (4,400.00 paid on 28 Aug) =
  **7,967.60**. Instalment 3: 18,551.40 - 4,400.00 - 7,967.60 = **6,183.80**.
  Filed after the second instalment: instalments 1 and 2 are 4,400.00 each,
  and the third is 18,551.40 less what was paid before 7 May. Not filed yet:
  the instalments based on two years ago are shown, and the third uses
  Tohyee's own figure for last year's RIT, marked as an estimate. "Paid
  for" the earlier instalments is what's allocated to them (confirmed by IRD,
  or by a person with evidence; ITX6A-ITX6H), with no cap at what they were
  worked out at: 6,000.00 towards instalment 1 makes instalment 2
  12,367.60 - 6,000.00 = **6,367.60** (changed 20 Oct 2026, as delegated, not
  yet reviewed by an accountant; it was capped at 4,400.00, giving 7,967.60).
  A payment's date doesn't decide which instalment it's for: 7,967.60 paid on
  14 Jan and directed to instalment 2 isn't counted against instalment 1.
  An earlier instalment that's due and unpaid is caught up in the next one:
  with only 4,400.00 paid, instalment 3 is 14,151.40. That 14,151.40 is instalment 3's own 6,183.80 plus the 7,967.60 caught up; the year's provisional tax stays 18,551.40 (it was once added up from what's due, 26,519.00, which counted the shortfall twice and understated end-of-year tax; found in a review on). Interest (ITX46) uses each instalment's own share. Filed after the second instalment, instalment 2 also catches up an unpaid instalment 1. Before the earlier
  instalments are due, they're assumed paid as worked out, and the
  instalment says that's a forecast assumption, not a payment. IRD's "minus
  the amount paid for the first payment" is applied without a cap (Codex,
  delegated by owner, 20 Oct 2026).
- **ITX7 Six-monthly GST filers** pay two instalments, **28 Oct and 7 May**:
  18,551.40 ÷ 2 = **9,275.70** each. If last year's return wasn't filed by
  28 Oct, Tohyee says it can't work out the two-instalment schedule yet
  (IRD's table is for three instalments).
- **ITX8 Not a provisional taxpayer.** Last year's RIT 4,800.00 (5,000.00 or
  less): no instalments; this year's tax is all due as end-of-year tax. The
  screen notes voluntary payments can reduce interest. If last year's RIT
  isn't known yet, Tohyee says so rather than guessing.
- **ITX9 Forecast and end-of-year tax.** On 16 Oct 2026, Kererū's 2027
  income year: actuals to 30 Sep 2026 (the last whole month) net profit
  50,000.00 (including entertainment 1,000.00), plus the overall budget for
  Oct 2026 to Mar 2027, 70,000.00 (including entertainment 1,200.00) =
  forecast profit **120,000.00**; entertainment adds back 1,100.00; forecast
  taxable income **121,100.00**; tax **33,908.00**; forecast RIT 33,908.00.
  Less the standard instalments of 18,551.40 = expected **end-of-year tax
  15,356.60**, due **7 Feb 2028** (7 Apr 2028 with a tax agent's extension of
  time). Treatments apply to budget amounts the same way. With no budget for
  the rest of the year, the forecast is actuals only and says so. Because the
  forecast RIT is under 60,000.00, interest runs only from the day after the
  end-of-year tax date (IRD); interest isn't worked out.
- **ITX9a What the end-of-year figure assumes** (built by Claude 21 Dec
  2026, following common practice, not yet reviewed). The 15,356.60 in ITX9
  takes the year's 18,551.40 of instalments off whether or not they've been
  paid. While less than that is recorded as paid, the Overview says so under
  the figures: "This assumes 18,551.40 of provisional tax is paid for the
  year. 0.00 is recorded as paid so far." The arithmetic doesn't change. A
  farm with RIT 43,309.28 and instalments of 120,170.15, none paid, still
  shows an expected refund of 76,860.87, now with that line beside it. Once
  the instalments are all recorded as paid, the line goes.
- **ITX9b Overdue instalments.** On 16 Oct 2026 nothing is recorded against
  instalment 1 (28 Aug 2026, 6,183.80). It's overdue: its on-time date
  (ITX10) has passed and some of what was needed by then isn't recorded as
  paid. "Next payment to IRD" shows it first, marked Overdue, above the next
  date, and it's on the needs-attention list: "Provisional tax instalment 1
  was due on 28 Aug 2026, and 6,183.80 of what was needed by then isn't
  recorded as paid." On 28 Aug 2026 itself it isn't overdue. A payment that
  covers it clears it.
- **ITX9c Part-year figures.** The same year before any budget is entered:
  actuals to 30 Sep 2026 and nothing budgeted from 1 Oct 2026 to 31 Mar
  2027. Taxable income, RIT and the end-of-year figure are then six months'
  figures, not the year's. The Overview says so above them ("These figures
  are actuals to 30 Sep 2026 only. Nothing is budgeted from 1 Oct 2026 to
  31 Mar 2027, so they aren't the whole year's.") and lists it under needs
  attention, as well as in the forecast notes. With any budget amount for
  those months, or once the year has ended, it isn't shown.
- **ITX77 Next year's provisional tax while this year is unfinished** (built
  by Claude 27 Dec 2026, following common practice, not yet reviewed). On 27
  Dec 2026 a company earning 10,000.00 a month opens the 2028 income year.
  Its "last year", 2027, still has four months to go. **With nothing
  budgeted** the RIT is on actuals to 30 Nov 2026: 80,000.00 x 28% =
  22,400.00, so the instalments total **23,520.00**, labelled Part-year with
  the dates covered and a note that the whole year's could be higher.
  **With the overall budget** at 10,000.00 a month for December to March:
  120,000.00 x 28% = 33,600.00, instalments **35,280.00**, labelled Forecast,
  not an assessment. The budget is used the same way as in ITX9. If the
  part-year RIT is 5,000.00 or less, Tohyee says it can't tell yet, not that
  none is due. Once 2027 has ended it's Tohyee's estimate from the books, as
  before, until IRD's figure is typed. Tested in
  `tests/integration/income-tax-years.test.ts`.
- **ITX10 Due dates and working days.** Each date shows the due date and the
  date it's on time by: IRD's calendar says "If a due date falls on a
  weekend or public holiday you can file or pay on the next business day".
  7 Feb 2027 is a Sunday and Waitangi Day (Saturday 6 Feb) is observed on
  Monday 8 Feb, so the 2026 end-of-year tax is on time by **Tuesday 9 Feb
  2027**. 28 Aug 2027 (a Saturday) is on time by Monday 30 Aug 2027.
  National public holidays come from Tohyee's holiday list (2025-2027 at the
  moment); regional anniversary days and years not on the list aren't
  checked, and the screen says so. End-of-year tax for a year is due 7 Feb
  after the year ends (7 Apr with a tax agent's extension of time, which is
  a setting).

**Typed IRD figures.** For each income year, owners and admins type what
IRD has: the assessed RIT, the date the return was filed, losses brought
forward, tax credits (PAYE, RWT and other refundable credits; imputation credits and overseas tax are typed apart, ITX58), an individual's other
income, and payments made to IRD towards that year (date and amount). Each
is labelled "typed from IRD" with who typed it and when; Tohyee's own
figures are labelled "Tohyee estimate". Payments are typed, not picked from
the bank, in this stage.

## Income tax stage 2: tax depreciation and Investment Boost (ITX11-ITX18; from IRD's published rules, read by Claude 16 Oct 2026, not yet reviewed by an accountant)

Tax is law, so like ITX1-ITX10 these come from IRD's pages, not other accounting software, and
stay "not yet reviewed" until the owner or Wilfred checks them. Tested in
`tests/unit/tax-depreciation.test.ts` and
`tests/integration/tax-depreciation.test.ts`. Nothing posts: the book
register keeps posting book depreciation; this is the tax side only.

Sources (read 16 Oct 2026 through a summarising fetch tool, so check the
pages): IRD "Work out diminishing value depreciation"; "Work out
straight-line depreciation"; "Claiming depreciation"; IR260 *Depreciation*
(April 2024); "New assets - Investment Boost"; "What you can claim with
Investment Boost"; "Investment Boost benefits"; "Investment Boost
examples"; "Claiming Investment Boost" (news, 2025).

- **ITX11 An asset's tax details.** Owners and admins give a fixed asset
  from the register its tax details: **method** (diminishing value,
  straight line, low-value write-off, or not depreciable, e.g. land or a
  residential building; a commercial or industrial building is straight
  line at IRD's 0% rate, so it can get Investment Boost, TXF2), the **IRD rate** typed from IRD's rate finder
  (Tohyee has no list of IRD rates), the **tax cost** (the book cost unless
  changed), the **business use %** (100 unless changed), the date it was
  **first available for use**, and whether it's **new** (or new to NZ) for
  Investment Boost. An asset with tax history from before Tohyee gets its
  **adjusted tax value (ATV)** at the start of an income year instead. An
  asset without tax details keeps its book depreciation in the tax
  workpaper, and the screen lists it.
- **ITX12 Diminishing value, part year, private use** (IRD's example). An
  espresso machine costing 10,000.00 at 30% DV, first used 20 May 2024 (the
  2025 income year): 10,000.00 x 30% x 11 ÷ 12 = **2,750.00** (part months
  count as whole months, so May counts). ATV **7,250.00**. Next year 7,250.00
  x 30% = **2,175.00**, ATV 5,075.00. At 70% business use the deduction is
  2,750.00 x 70% = **1,925.00**; the ATV still goes down by the full
  2,750.00. Each year's depreciation is rounded half
  up to the cent (IRD's pages don't say).
- **ITX13 Straight line until it's used up** (IRD's example). A computer
  costing 1,200.00 at 21% SL, first used in April 2024: **252.00** a year for
  the 2025 to 2028 income years, then **192.00** in 2029, leaving ATV 0.00.
- **ITX14 Investment Boost, straight line, and a sale** (IRD's "Investment
  Boost benefits" example). A new asset costing 100,000.00 at 20% SL, first
  available on 1 April 2026: Investment Boost 20% = **20,000.00**, then
  depreciation on the remaining 80,000.00: 80,000.00 x 20% = 16,000.00, so
  **36,000.00** in the 2027 income year and **16,000.00** a year after.
  Sold for 40,000.00 in the 2030 income year: no depreciation in the year
  of sale (IR260: "You cannot claim a deduction for depreciation in the year
  you dispose of an asset, except in the case of buildings"); ATV
  100,000.00 - 36,000.00 - 16,000.00 - 16,000.00 = 32,000.00, so
  **depreciation recovered 8,000.00** is taxable. Investment Boost needs the
  asset to be new (or new to NZ) and first available for use on or after
  **22 May 2025**; Tohyee refuses it otherwise, and for low-value and not
  depreciable assets.
- **ITX15 Investment Boost, diminishing value, part year.** A new deep
  fryer costing 2,500.00 at 25% DV (rate as typed), first available on 23
  May 2025 (the 2026 income year, 11 months): Investment Boost **500.00**;
  depreciation 2,000.00 x 25% x 11 ÷ 12 = **458.33**; ATV **1,541.67**.
- **ITX16 Mixed use with Investment Boost** (IRD's taxi example, with our
  rate and month). A new car costing 45,000.00, 50% business use, first
  available on 1 March 2026, 30% DV: Investment Boost 9,000.00, of which
  **4,500.00** is claimed (IRD: "half of the Investment Boost amount");
  depreciation 36,000.00 x 30% x 1 ÷ 12 = 900.00, of which **450.00** is
  claimed. ATV 35,100.00 (down by the full amounts, as in ITX12).
- **ITX17 Low-value assets and a loss on sale.** A laptop costing 950.00
  (excluding GST when registered), first used 10 July 2025: written off in
  full, **950.00**, in the 2026 income year; Tohyee refuses a low-value
  write-off over 1,000.00 or for an asset bought before 17 March 2021, and
  reminds that assets bought together from one supplier at the same rate
  don't count. Sold later for 300.00: **300.00** is depreciation recovered.
  A loss: IR260's car with ATV 7,864.00 (typed as the ATV at the start of
  the year), 85% business use, sold for 6,000.00: loss 1,864.00 x 85% =
  **1,584.40** deductible (IR260 shows "$1,584"). Sale price above cost: the
  part above cost isn't taxable; depreciation recovered is at most cost less
  ATV. Recovered and loss amounts are also scaled by business use (our
  reading). Proceeds come from the register's disposal (excluding GST). For an
  asset brought in with its ATV from before Tohyee, "cost less ATV" is
  taken to be what was claimed, which assumes the same business-use
  percentage in the earlier years; if it changed, check the recovered amount.
  When the percentage changes between years in Tohyee, see ITX75.
- **ITX18 In the taxable income workpaper.** For assets with tax details,
  the book figures the ledger shows for the year come out and the tax
  figures go in, as separate lines: book depreciation added back (as the
  depreciation account counts for tax), book gains and losses on disposal
  reversed (as their accounts count, so a capital gain already treated as
  not taxable isn't taken off twice), then tax depreciation, Investment
  Boost, depreciation recovered and losses on sale. Kererū's 100,000.00
  asset from ITX14 with 20,000.00 of book depreciation in the 2027 income
  year: +20,000.00 book depreciation, -20,000.00 Investment Boost,
  -16,000.00 tax depreciation: taxable income 16,000.00 lower than with book
  depreciation.

- **ITX75 Treatments and business use belong to a year** (built by Claude 27
  Dec 2026, following common practice, not yet reviewed). A 40,000.00 van
  first used on 1 April 2025, 30% diminishing value, is 80% business in the
  2026 income year: 12,000.00 x 80% = **9,600.00**. The 2027 log book says
  60%, changed on the 2027 page: 28,000.00 x 30% = 8,400.00 x 60% =
  **5,040.00**, and 2026 stays 9,600.00 (it used to become 7,200.00). A year
  without its own setting uses the year before's. Account treatments (ITX2)
  work the same way: 1,000.00 of vehicle costs at 80% adds back 200.00 in
  2026, and at 60% adds back 400.00 in 2027. Settings from before 27 Dec 2026
  cover every year until one is changed, so nothing moved on upgrade. There's
  one percentage a year: if use changed partway through, type the year's
  average. **On a sale,** the part that counts is what was claimed ÷ all the
  depreciation (Income Tax Act 2007 ss EE 49 and EE 50, read 27 Dec 2026).
  Sold in the 2028 income year at ATV 19,600.00, with 14,640.00 claimed of
  20,400.00: for 25,000.00, 5,400.00 x 14,640 ÷ 20,400 = **3,875.29**
  recovered; for 16,000.00, 3,600.00 the same way = **2,583.53** loss. With
  one percentage throughout, that's the percentage itself, as in ITX17. For
  an asset brought in with its ATV, earlier claims are taken to be at the
  first percentage. The tax method, rate and cost are still one setting for
  the asset.
- **ITX76 The figures as filed** (built by Claude 27 Dec 2026, following
  common practice, not yet reviewed). When a year's assessed RIT and filing
  date are typed, Tohyee keeps a copy of its accounts, treatments, assets,
  workpaper and return boxes. The van's 2026 copy says 80% and 9,600.00. If
  2026 is later corrected to 50%, the page shows today's figures beside the
  copy and says they differ; the copy never changes. A new assessment (RIT
  1,100.00 instead of 1,000.00) adds a second copy. A year marked filed
  before 27 Dec 2026 has no copy, and the page says so; saving its figures
  again keeps one of the figures as they are then.

## Income tax stage 3: the IR10 financial statements summary (ITX19-ITX24; from IRD's IR10 form and IR10G guide, read by Claude 16 Oct 2026, not yet reviewed by an accountant)

From IRD's *Financial statements summary IR10* (March 2026) and *IR10 guide
IR10G* (June 2026), read through a summarising fetch tool, so check them.
Tested in `tests/unit/ir10.test.ts` and `tests/integration/ir10.test.ts`.
Tohyee fills the boxes for a finished income year from the books, the
income tax workpaper and the fixed asset register; it doesn't file it.
Figures are GST-exclusive (the books are). Each box drops its cents (ITX66), so a total box can differ by a dollar or two from
adding up the boxes above it; the checks use the figures with cents.

- **ITX19 Which box an account goes in.** Owners and admins choose an
  IR10 box for each account, from the boxes its type allows: revenue and
  other income 2, 7, 8, 9 or 10; expenses and depreciation 12 to 24; current
  and non-current assets 30 to 42; liabilities 44 to 47 or 49. Direct costs
  always go to cost of goods sold, bank accounts to 31 (or 46 when
  overdrawn), and equity to 51. Defaults: revenue 2, other income 10,
  expenses 24, depreciation 13, accounts receivable 30, inventory and other
  current assets 32, fixed assets 38, other non-current assets 42, accounts
  payable 45, other current liabilities and credit cards 47, non-current
  liabilities 49, and Tohyee's starting chart where the account still has
  its starting code and name (4200 Interest income 7; 6080 Insurance 14;
  6090 Interest expense 15; 6010 Accounting fees and 6100 Legal fees 16;
  6150 Rent 18; 6160 Repairs and maintenance 19; 6200 Wages and salaries 22;
  1640 Motor vehicles and 1650 its accumulated depreciation 33; 2800 Term
  loan 49). An accumulated depreciation account follows its fixed asset
  type's asset account unless set. Equity and liability accounts can also
  be marked as **drawings** (box 57), **dividends paid** (56) or an
  **owner or shareholder current account** (58); 3100 Owner drawings starts
  as drawings.
- **ITX20 Profit and loss boxes.** A company's 2026 income year: sales
  200,000.00 (box 2); interest 500.00 (7); stock 10,000.00 at the start and
  15,000.00 at the end (boxes 3 and 5, from inventory accounts); direct
  costs 85,000.00, so purchases (box 4) = 85,000.00 + 15,000.00 - 10,000.00
  = **90,000.00** (the guide: "add closing stock to it and deduct opening
  stock"); gross profit (6) **115,000.00**; total income (11) **115,500.00**;
  depreciation 4,500.00 (13), insurance 2,000.00 (14), wages 40,000.00 (22),
  other 4,000.00 (24), total expenses (25) **50,500.00**; exceptional items
  (26) are left blank (not separated out; type them into myIR if they're
  over 5% of turnover); net profit before tax (27) **65,000.00**, which must
  equal the profit and loss.
- **ITX21 Tax adjustments.** Box 29 is taxable profit before losses brought
  forward and, for individuals, before other income: entertainment +500.00,
  book depreciation added back +4,500.00, Investment Boost -6,000.00, tax
  depreciation -5,400.00, so box 29 **58,600.00** and box 28 (29 - 27)
  **-6,400.00**. Box 28 is blank when it's nil.
- **ITX22 Balance sheet boxes** at 31 March 2026: accounts receivable
  30,000.00 (30); bank 79,500.00 (31); stock 15,000.00 (32); van 30,000.00
  less 4,500.00 accumulated depreciation, **25,500.00** (33); total assets
  (43) **150,000.00**; term loan 30,000.00 (49); total liabilities (50)
  30,000.00; owners' equity (51) **120,000.00** (owner funds 60,000.00, less
  drawings 5,000.00, plus profit 65,000.00). Tohyee checks 43 - 50 = 51.
- **ITX23 Other information.** Tax depreciation (52) is the tax depreciation
  and Investment Boost claimed on assets with tax details, plus the book
  depreciation of anything else (the guide: "Also include Investment Boost
  claimed in this box"): 6,000.00 + 5,400.00 = **11,400.00**. Untaxed
  realised gains (53): income on accounts marked Not taxable. Additions (54):
  the cost of register assets bought in the year, **30,000.00**. Disposals
  (55): proceeds of register disposals in the year. Dividends paid (56) and
  drawings (57): the net debits in the year on accounts marked so, less
  year-end clearing journals (ITX69), drawings **5,000.00**. Current accounts (58): their closing balances added together,
  credit (owed to the owners) positive.
  Tax-deductible loss on disposal (59): from tax depreciation. Investment
  Boost assets (60): the cost of assets whose Investment Boost is claimed
  this year, less any private-use share, **30,000.00**.
- **ITX69 Drawings cleared at the year end** (from a review the owner passed on; not yet reviewed). The accountant closes
  drawings into owner's equity on 31 Mar 2026: Dr 3000 5,000.00 / Cr 3100
  5,000.00. Box 57 is still **5,000.00**: a journal that credits a drawings
  or dividends paid account and debits only equity or current accounts is
  a clearing journal, and it (and its reversal) is left out of boxes 56 and
  57. Owner's equity (51) is unchanged at 120,000.00. A drawing paid back
  (Dr bank 1,000.00 / Cr 3100) still counts: box 57 **4,000.00**.
- **ITX24 When it's shown.** Only for an income year that has ended, and
  only figures Tohyee can work out: box 1 (more than one line of business)
  is typed for the year. Assets outside the fixed asset register aren't in
  boxes 54, 55 or 60, and the screen says so.

## Income tax stage 4: the imputation credit account (ITX25-ITX29; from IRD's IR274, read by Claude 16 Oct 2026, not yet reviewed by an accountant)

From IRD's *Imputation: a guide for New Zealand companies* IR274 (April
2024), read through a summarising fetch tool, so check it. Tested in
`tests/unit/ica.test.ts` and `tests/integration/ica.test.ts`. Nothing posts
to the books and nothing is filed.

- **ITX25 Who and when.** Only companies keep an imputation credit account
  (ICA) here. The ICA year is 1 April to 31 March whatever the balance date
  (IR274), so the 2026 ICA year is 1 April 2025 to 31 March 2026. Every
  entry is dated the day it happened, not the year it relates to: income
  tax paid on 7 February 2026 for the 2025 income year is a 2026 ICA
  credit.
- **ITX26 Credits and debits.** Credits: income tax paid (every payment to
  IRD typed on the Income tax page, on its date, so it isn't typed twice),
  imputation credits on dividends received, RWT deducted from interest and
  dividends received, and other credits. Debits: imputation credits
  attached to dividends paid, income tax refunds received, and other debits
  (for example the shareholder continuity debit when more than 34% of the
  shares change hands, which Tohyee doesn't work out). An opening balance
  can be typed for the first year (credit positive, debit negative). Kererū
  Joinery's 2026 ICA year: opening 5,000.00; provisional tax paid 28 Aug
  2025 +6,183.80; dividend received 31 Oct 2025 with 280.00 of credits
  +280.00; dividend paid 15 Dec 2025 -2,800.00; refund received 10 Jan 2026
  -500.00; end-of-year tax paid 7 Feb 2026 +2,000.00; RWT on interest 31 Mar
  2026 +140.00. Closing balance **10,303.80** credit.
- **ITX27 Dividends paid and the maximum ratio.** Credits attached to a
  dividend can be at most 28/72 of the cash dividend (IR274: "Maximum ratio
  is 28:72"): a 7,200.00 dividend can carry at most **2,800.00**, which is
  the default; more is refused. The first dividend in an ICA year is the
  benchmark: a later dividend with a different ratio is flagged (IR274: it
  needs an IR407 ratio change declaration before it's paid, or an
  allocation debit arises), but not refused.
- **ITX28 A debit balance at 31 March.** Another company: opening 9,500.00
  credit; a 36,000.00 dividend on 1 Mar 2026 carrying 14,000.00 of credits
  (the maximum). Closing balance **-4,500.00**: further income tax
  **4,500.00** and imputation penalty tax of 10% **450.00** are due on **20
  June 2026** (a Saturday, so on time by Monday 22 June 2026). IR274 is
  inconsistent about whether the 10% is of the closing balance or of the
  further income tax; they're the same amount here. Paying further income
  tax isn't worked into the next year (type it as an other credit once
  paid, if that's how IRD treats it for you; check).
- **ITX29 What's typed.** Owners and admins type dividends paid (date, cash
  amount, credits attached), dividends received (date, credits), RWT
  deducted, refunds, other credits and debits, and an opening balance. Each
  shows who typed it; a typed entry can be removed, and the history keeps
  it.

- **ITX70 An opening balance replaces what's before it** (built by Claude 27
  Dec 2026, following common practice, not yet reviewed). Income tax of
  6,000.00 was paid on 28 Aug 2024 and 6,000.00 on 15 Jan 2025, and an
  opening balance of 5,000.00 is typed at 1 Apr 2025. The opening balance is
  the balance at the **start** of its day, so it already includes everything
  before it: box 41 for the 2026 ICA year is **5,000.00**, not 17,000.00.
  Entries on the day itself count on top: 100.00 paid on 1 Apr 2025 makes
  5,100.00. With 7,000.00 paid on 28 Aug 2025 the year closes at
  **12,100.00**, which opens the 2027 ICA year. The two older payments are
  kept: the 2025 ICA year still shows them (closing 12,000.00), and later
  years list them as left out. An opening balance typed partway through a
  year leaves out that year's earlier entries the same way.

## Income tax stage 6: IRD payments picked from the books (ITX36-ITX40; chosen by Claude 16 Oct 2026, not yet reviewed)

The owner said "ok sounds good" to picking payments to IRD from the bank instead
of typing them. Tested in `tests/integration/tax-payments-from-books.test.ts`
and `tests/unit/income-tax-rules.test.ts`. Nothing posts.

- **ITX36 Which accounts.** Owners and admins choose the accounts payments
  to IRD for income tax are coded to (for example 2300 Income tax payable,
  or an "Income tax paid" account). Only balance sheet accounts can be
  chosen. Nothing is chosen at first, so nothing is picked up until someone
  chooses.
- **ITX37 What's offered.** Debits to those accounts in journals that also
  credit a bank or credit card account (money that left the bank), dated
  from 1 April 2024, that aren't counted yet. Voided or reversed ones, and
  opening balances, aren't offered. Kererū pays 6,183.80 from 1000
  Business bank account on 28 Aug 2026 coded to 2300: it's offered, dated
  28 Aug 2026, 6,183.80.
- **ITX38 Which income year.** Each one shows a suggested income year from
  its date (31 March balance date), which the person can change before
  counting it: paid **August to January**, that income year's instalments
  (28 Aug 2026 → 2027); **February or March**, end-of-year tax for the
  year before (7 Feb 2027 → 2026); **April**, end-of-year tax under a tax
  agent's extension, for the income year that ended a year earlier (7 Apr
  2027 → 2026, as IR328 lists 7 April 2026 for the 2025 year); **May**, the
  last instalment for the year just ended (7 May 2027 → 2027). June and
  July have no suggestion.
- **ITX39 Counting one.** Counting a payment makes the income tax payment
  for the chosen year, dated and for the amount in the books, linked to
  that journal line, so it can't be counted twice. If a payment for the
  same income year, date and amount was already typed, counting links that
  one instead of adding another. Removing the payment frees the line to be
  counted again. Counted payments feed provisional tax (ITX6), end-of-year
  tax (ITX9) and the imputation credit account (ITX26) like typed ones.
- **ITX40 Refunds.** Credits to those accounts from the bank (money in) are
  listed as possible refunds but not counted as payments; a company types a
  refund into its imputation credit account (ITX26).

## Income tax stage 7: other balance dates (ITX41-ITX43; from IRD SPS 24/01 and the Income Tax Act 2007 schedule 3, read by Claude 17 Oct 2026, not yet reviewed)

The owner said "ok keep going". Replaces ITX1's "31 March only". Tested in
`tests/unit/income-tax-rules.test.ts` (every row of schedule 3 part A) and
`tests/integration/income-tax.test.ts`.

- **ITX41 Which income year.** IRD's SPS 24/01 (para 9): a balance date
  from 1 April to 30 September is a **late balance date**, and its income
  year "will correspond to the tax year ending on the preceding 31 March";
  1 October to 30 March is an **early balance date**, corresponding to "the
  tax year ending on the following 31 March". So with a 31 May balance date
  the **2026 income year is 1 June 2025 to 31 May 2026**; with 31 October,
  the 2026 income year is 1 November 2024 to 31 October 2025. This is the
  same rule R&D already uses. The tax rates are the income year's (ITX4).
  The workpaper, tax depreciation (months to the balance date) and the IR10
  use those dates. The imputation credit account stays 1 April to 31 March
  (IR274).
- **ITX42 Provisional tax dates.** The 28th of the **5th, 9th and 13th
  months** after the balance date before the income year (two instalments:
  the 7th and 13th), except that 28 December is **15 January** and 28 April
  is **7 May**, as the Income Tax Act 2007 schedule 3 part A table lists for
  every balance date month. With 30 June, the 2027 income year (1 July 2026
  to 30 June 2027): **28 Nov 2026, 28 Mar 2027, 28 Jul 2027**. With 31
  March it's still 28 Aug, 15 Jan, 7 May (ITX5).
- **ITX43 End-of-year tax date.** Schedule 3's last two columns give the
  month: with 31 March, February and April (7 Feb, or 7 Apr with a tax
  agent's extension, ITX10); with an early balance date, the 11th and 13th
  months after it (31 October 2025: **7 Sep 2026**, or 7 Nov 2026). For
  **April to September** balance dates the columns also say February and
  April: in the calendar year after the balance date.
  31 May 2026: **7 Feb 2027**, or 7 Apr 2027; 30 June 2027: **7 Feb 2028**.
  When the month is January it's the **15th**, not the 7th (Income Tax Act
  2007 s RA 13(1)(b), read 27 Dec 2026; this example left it out before): 28
  February 2026 with no agent, **15 Jan 2027**; 31 December 2026 with an
  agent's extension, **15 Jan 2028**, a Saturday, so on time by Monday 17 Jan
  2028. Use-of-money interest starts the day after.
  Suggested income years for payments from the books (ITX38)
  are only for 31 March.

## Income tax stage 8: use-of-money interest (ITX44-ITX48; from IRD's pages, read by Claude 17 Oct 2026, not yet reviewed)

From IRD's "Interest on overpayments and underpayments (UOMI)" (rates
table), "Interest on provisional tax" (the $60,000 rules) and "Use of money
interest (UOMI) rate change - January 2026", read through a summarising
fetch tool, so check them. Tested in `tests/unit/uomi.test.ts` and
`tests/integration/income-tax.test.ts`. An estimate only: IRD works out the
interest it charges.

- **ITX44 Rates.** The rate charged on underpayments, by the date it
  started (IRD's table): 16 Jan 2026 **8.97%**; 8 May 2025 9.89%; 16 Jan
  2025 10.88%; 29 Aug 2023 10.91%; 9 May 2023 10.39%; 17 Jan 2023 9.21%; 30
  Aug 2022 7.96%; 10 May 2022 7.28%; 8 May 2020 7.00%; 29 Aug 2019 8.35%.
  Interest is simple and daily ("does not compound"): amount x rate x days ÷
  365, rounded once to the cent. Days run from
  the day after the due date to the day it's paid, as the owner confirmed on 17
  Oct 2026 (from "starts
  the day after the original due date" and "stops on the day the overdue
  balance ... is paid"). A due date on a weekend or holiday counts as the
  next business day (ITX10). No interest on $100 or less. Later rates
  aren't known, so the latest is used for future days, and the screen says
  so. Interest IRD pays on overpayments isn't worked out.
- **ITX45 RIT under 60,000.00.** Interest runs only from the day after the
  end-of-year tax date, on what's still unpaid. Kererū's 2026 RIT 17,668.00;
  instalments of 15,000.00 paid on time; 2,668.00 due 7 Feb 2027 (on time by
  9 Feb) but paid 9 Mar 2027: 28 days, 2,668.00 x 8.97% x 28 ÷ 365 =
  **18.36**. Paid by 9 Feb 2027: nil.
- **ITX46 RIT of 60,000.00 or more.** With the earlier instalments paid in
  full and on time, interest runs from the day after the last instalment on
  RIT less what was paid. Kererū's 2027 RIT turns out 90,000.00; the three
  standard instalments of 6,183.80 are paid on time; the rest, 71,448.60, is
  paid on the end-of-year date 7 Feb 2028: 276 days from 7 May 2027, 71,448.60
  x 8.97% x 276 ÷ 365 = **4,846.21**. An earlier instalment paid late or
  short has interest from the day after its own date on the smaller of (the
  instalment less what was paid) and (RIT ÷ the number of instalments less
  what was paid): instalment 1 of 6,183.80 paid 30 days late, 27 Sep 2026,
  is **45.59** (6,183.80 x 8.97% x 30 ÷ 365). Payments go to the earliest
  amount due first.
- **ITX47 What the screen shows.** For the year: interest so far to today
  on what's late, and what it'll be if the rest is paid on the end-of-year
  date, using IRD's RIT once typed and Tohyee's forecast before then.
- **ITX48 Not provisional.** Outside the new liability rules (NZT4), with last year's RIT 5,000.00 or less, there
  are no standard instalments, so interest runs from the day after the end-of-year
  date, as in ITX45.

## Income tax stage 9: the IR4's imputation return boxes (ITX49; from IRD's IR4 guide 2026, read by Claude 17 Oct 2026, not yet reviewed)

- **ITX49** A company's imputation credit account fills the IR4's annual
  imputation return (page 7) for the ICA year: 41 opening balance (with an
  opening balance typed in the year), 42A income tax paid, 42B RWT
  deducted (IRD's box is RWT on interest; RWT on dividends belongs in 42D,
  and the screen says so), 42C credits on dividends received, 42D other
  credits, 42E total credits, 43A refunds, 43B credits on dividends paid,
  43C other debits, 43D total debits, 44 closing balance (ticked credit or
  debit, as 41 is), 44B further income tax payable (a debit closing
  balance; nil for a credit one), 45 the 10% penalty on a debit closing
  balance (corrected 25 Nov 2026, TXF3).
  Kererū's 2026 ICA (ITX26): **41 5,000.00 credit; 42A 8,183.80; 42B 140.00; 42C
  280.00; 42E 8,603.80; 43A 500.00; 43B 2,800.00; 43D 3,300.00; 44
  10,303.80 credit; 44B nil**. The income boxes and
  tax calculation are ITX50-ITX53. Tested in `tests/unit/ica.test.ts`.

## Income tax stage 10: the IR4's income and tax calculation (ITX50-ITX53; from IRD's IR4 form for 2026, downloaded from ird.govt.nz and read by Claude 17 Oct 2026, not yet reviewed)

The form's own arithmetic, filled from the workpaper once the income year
has ended, for companies only. 20B is the workpaper's income before losses
(all the books' income after tax adjustments: the form wants interest,
dividends, overseas income, residential rental and property sales in boxes
13-21 instead, which doesn't change box 23); 23 = 20B; 24B donations 0; 25 =
23 - 24B; 26A losses brought forward; 26B losses used; 27 = 25 - 26B (the IR4
guide, IR4GU 2026, says so; read later the same day); 28 and
28A (group losses, subvention payments) 0; 29 = 27; 30A = 29; 30B 28% of
30A; 30C overseas tax 0; 30D = 30B - 30C, not below 0; 30E 0; 30F = 30D -
30E; 30G imputation credits 0; 30H = 30F - 30G, not below 0; 30I the tax
credits typed for the year (box 17A); 30IA RLWT 0; 30J = 30H - 30I - 30IA,
a debit when positive, a credit otherwise; 30K everything recorded as paid
towards the year; 30L = 30J (debit positive) - 30K, tax to pay when
positive, a refund otherwise. The form prints 30A in whole dollars, so the
cents are dropped and the tax is worked out on whole dollars (ITX66). The guide caps donations (24B) at box 23, and nil when 23 is a
loss; Tohyee has no donations figure yet.
Made-up figures:

- **ITX50** Income 100,000.00, credits 140.00, paid 20,000.00: **20B, 23,
  25, 27, 29, 30A 100,000.00; 30B-30H 28,000.00; 30I 140.00; 30J 27,860.00
  debit; 30K 20,000.00; 30L 7,860.00 tax to pay.**
- **ITX51** The same with 30,000.00 paid: **30L 2,140.00 refund.**
- **ITX52** Income 50,000.00, losses brought forward 80,000.00, credits
  140.00, nothing paid: **25 50,000.00; 26A 80,000.00; 26B 50,000.00; 27,
  29 and 30B 0.00; 30J 140.00 credit; 30L 140.00 refund.** (The workpaper's
  RIT is 0.00; the return refunds the credits.)
- **ITX53** A loss of 12,000.00 with 5,000.00 paid: **20B, 29 and 30A
  -12,000.00; 30B 0.00; 30J 0.00 credit; 30L 5,000.00 refund.**
- **ITX68** Cents (kept by the owner on 19 Oct 2026; IRD hasn't confirmed it). Income 100,000.99: **29 100,000.99; 30A
  100,000.00; 30B 28,000.00.** A loss of 12,000.75: **29 -12,000.75; 30A
  -12,000.00** (dropped towards zero); 30B 0.00.

Tested in `tests/unit/ir4.test.ts`, and against the workpaper in
`tests/integration/ir10.test.ts`.

- **ITX71** was a warning that rental losses weren't ring-fenced. ITX78-ITX82
  replace it.

## Income tax stage 11: the IR3's income boxes and tax worksheet (ITX54-ITX57; from IRD's IR3 form and IR3 guide for 2026, downloaded from ird.govt.nz and read by Claude 17 Oct 2026, not yet reviewed)

For a sole trader once the income year has ended. 24 self-employed net
income is the workpaper's income before losses less the other income typed
in Tohyee; that other income is shown on its own line (it's one figure, so
the person puts it in the box that fits: 11B, 13B, 14B, 23, 27...) and both
go into 28; 29 other expenses 0 (the business's are already in 24); 30 =
28 - 29; 31A losses brought forward; 31B losses used; 32 = 30 - 31B. Then
the guide's Question 36 worksheet: 1 = 32, or 0.00 if a loss; 2 tax on 1
(return box 36); 3 IETC 0 (not worked out); 4 = 2 - 3, not below 0; 5
overseas tax 0; 6 = 4 - 5, not below 0; 9 imputation credits 0; 10 = 6 -
9, not below 0; 11 overpaid PIE tax 0; 12 the tax credits typed for the
year (the box 21A subtotal); 13 = 11 + 12; 14 = 10 - 13, a debit when
positive (return box 36A); 15 everything recorded as paid towards the year;
16 = 14 (debit positive) - 15, tax to pay when positive, a refund otherwise
(return box 36B). The guide's 2026 rates table prints the 33% band's
threshold as $78,101 but its tax column ($15,650.50) only works from
$78,100; Tohyee uses 78,100 (as in ITX4), confirmed by the owner on 17 Oct 2026. Made-up figures:

- **ITX54** Business income 60,000.00, paid 5,000.00: **24, 28, 30, 32,
  worksheet 1 60,000.00; worksheet 2 10,220.50; 14 10,220.50 debit; 16
  5,220.50 tax to pay.**
- **ITX55** Business 40,000.00, other income 10,000.00, credits 1,050.00,
  nothing paid: **24 40,000.00; other 10,000.00; 28 50,000.00; worksheet 2
  7,658.00; 12 1,050.00; 14 and 16 6,608.00, tax to pay.**
- **ITX56** Business 20,000.00, losses brought forward 30,000.00, credits
  200.00: **31B 20,000.00; 32 and worksheet 2 0.00; 14 200.00 credit; 16
  200.00 refund.**
- **ITX57** A loss of 8,000.00 with 1,000.00 paid: **32 -8,000.00;
  worksheet 1 and 2 0.00; 14 0.00 credit; 16 1,000.00 refund.**

Tested in `tests/unit/ir3.test.ts`, and against the workpaper in
`tests/integration/income-tax.test.ts`.

## Income tax stage 12: imputation credits and overseas tax apart from refundable credits (ITX58-ITX61; from IRD's 2026 IR4 form and guide and IR3 guide, read by Claude 17 Oct 2026, not yet reviewed)

Three typed figures for the year instead of one: tax credits (RWT, PAYE and
other credits, refunded if more than the tax: IR4 box 17A, IR3 box 21A),
imputation credits on dividends received (box 14) and overseas tax paid
(IR4 18A, IR3 17A). The tax comes down in the forms' order: less overseas
tax, not below nil (IR4 30D, IR3 worksheet 6); less imputation credits, not
below nil (30H, worksheet 10); less the other credits, which can go below
nil and be refunded (30J, worksheet 14). Imputation credits more than what
they come off: for a company, the excess ÷ 0.28 is added to the loss
carried forward (IR4 guide, box 30G); for an individual, the excess carries
forward as credits for next year's box 34 (IR3 guide, excess imputation
credits worksheet). Overseas tax more than the tax just stops at nil;
Tohyee doesn't carry it anywhere and says to check. Made-up figures:

- **ITX58** A company with taxable income 100,000.00, overseas tax
  3,000.00, imputation credits 2,000.00 and RWT 140.00: **30B 28,000.00;
  30C 3,000.00; 30D 25,000.00; 30G 2,000.00; 30H 23,000.00; 30I 140.00; 30J
  and RIT 22,860.00 debit.** Leaving the two new figures out of a save keeps
  what's there. When a company's imputation credit account (31 March
  balance date) shows different credits on dividends received for the year
  from those typed, the page says so.
- **ITX59** A company with taxable income 10,000.00, imputation credits
  4,200.00 and RWT 140.00: **tax 2,800.00; excess 1,400.00; loss 5,000.00
  added to the loss carried forward; 30H 0.00; 30J 140.00 credit, refunded;
  RIT 0.00.** Rounding the loss to the cent confirmed by the owner,
  17 Oct 2026.
- **ITX60** A company with taxable income 10,000.00 and overseas tax
  3,500.00: **30D 0.00; RIT 0.00.** The unused overseas tax is lost.
- **ITX61** An individual with taxable income 60,000.00, overseas tax
  500.00, imputation credits 1,500.00 and RWT 1,050.00: **worksheet 4
  10,220.50; 5 500.00; 6 9,720.50; 7 and 9 1,500.00; 10 8,220.50; 12
  1,050.00; 14 7,170.50 debit.** With taxable income 5,000.00 and
  imputation credits 800.00: **tax 525.00; 275.00 of excess imputation
  credits carried forward, no loss.**

Tested in `tests/unit/tax-credits.test.ts`, `tests/integration/income-tax.test.ts`
and `tests/integration/ird-documents.test.ts`.

- **ITX72 Credits on dividends are income too** (built by Claude 27 Dec
  2026, following common practice, not yet reviewed; ITX58-ITX61 start from
  taxable income, so they don't change). A dividend is taxable with its
  imputation credits. Tohyee can't tell whether the books hold the cash or
  the full dividend, so when credits are typed for a year the person says.
  A company receives 7,200.00 with 2,800.00 of credits and nothing else.
  **Only the cash is in the books:** the credits are added on their own line,
  taxable income **10,000.00**, tax 2,800.00, less credits 2,800.00: RIT
  **0.00**, loss carried forward **0.00**. **The books already hold
  10,000.00:** nothing is added, and the result is the same. An individual
  with 207,200.00 of other income including the cash: RIT **58,177.50**, not
  57,085.50 (2,800.00 at 39% is 1,092.00). A trust: taxable 10,000.00, tax
  3,300.00, RIT **500.00**. Credits brought forward from last year (ITX65)
  are never added: 300.00 this year and 400.00 brought forward adds 300.00.
- **ITX73 Not answered.** Every year typed before 27 Dec 2026 starts this
  way, and nothing changes by itself. The company above still shows taxable
  income 7,200.00, with a warning on every page that the tax can be too low,
  and the loss carried forward (it would come to 2,800.00, which is false)
  shows "Not known yet". Typing a different amount of credits without an
  answer makes the year not answered again. The credits typed should be
  allowable ones: the page says the limit for each dividend isn't checked,
  unless the dividends are listed (ITX84). ITX85 answers for the person when
  the books prove it.
- **ITX74 RWT on interest or dividends recorded after tax.** A company's bank
  pays 1,000.00 of interest less 280.00 RWT, and 720.00 is in the books. With
  280.00 typed in tax credits and as "RWT not yet in income", taxable income
  is **1,000.00**, tax 280.00, and nothing is left to pay or refund. Without
  it, 78.40 would look refundable. It can't be more than the tax credits
  (PAYE isn't added). Left blank it counts as not answered, and a note says
  so.

Tested in `tests/unit/dividend-credits.test.ts` and
`tests/integration/income-tax-years.test.ts`.

## Income tax: residential rentals (ITX78-ITX82; built by Claude 27 Dec 2026 at the owner's request, from IRD's pages and guides, not yet reviewed)

Read 27 Dec 2026 through a summarising fetch tool, so check them: IRD's
"Residential rental property deductions" and its pages on the portfolio and
individual bases, selling a property and transferred excess deductions;
IR264 *Rental income* (2025 and 2026 editions); IR1226 worksheets; the 2026
IR3 guide (question 22), IR4 guide (question 19) and IR6 guide (question
15); "Changes to the interest limitation rules" and its exemptions page. The
Act's own words (subpart EL) couldn't be opened. Nothing posts, and an
organisation with no rental property sees only a small "Add a rental
property" button.

A person adds each property and says which accounts are its own, in full, by
a percentage, or by an amount for one year. The set-up applies from its
income year until it's changed, like ITX75. Amounts typed for one year aren't
reused: the next year asks. An account's treatment comes first, and a
register asset's tax depreciation is the property's cost once, instead of its
book depreciation.

- **ITX78 The loss is kept, then used.** 2026: rent 30,000.00, costs
  50,000.00, other income 100,000.00. Taxable income is **100,000.00**, not
  80,000.00, and **20,000.00** carries forward: boxes A 30,000.00, E
  50,000.00, G 30,000.00, H 0.00, I 20,000.00. 2027: rent 40,000.00, costs
  25,000.00: F 20,000.00, G 40,000.00, H **0.00**, I **5,000.00**. 2028, the
  same again: H **10,000.00**, I 0.00, so taxable income is 110,000.00. The
  2026 RIT for provisional tax is on 100,000.00. If 2026 was marked filed,
  2027 brings forward what the filed copy has (ITX76), and says so if today's
  books differ.
- **ITX79 Portfolio or on its own.** The portfolio is the default: IRD's
  example has 45,000.00 of income and 42,000.00 of deductions over two
  properties, so 3,000.00 is taxable though one of them lost 5,000.00. On its
  own: A and B make 5,000.00 together and C loses 3,000.00, so 5,000.00 is
  taxable and C's 3,000.00 waits for C. A property can join the portfolio in a
  later year and can't go back. Its own excess goes with it (our reading).
- **ITX80 A sale.** Property C, on its own, has 80,000.00 of excess
  deductions and a taxable sale with 60,000.00 of profit: 60,000.00 comes off
  the profit and **20,000.00** off other income (H -20,000.00). In the
  portfolio nothing is released until every property is sold and every sale
  was taxable: 20,000.00 of rent, 10,000.00 of taxable profit and 35,000.00 of
  deductions release 5,000.00; if one of the two sales wasn't taxable, none.
  A sale changes nothing in the years before it, and changing an earlier
  year's set-up keeps the sale. The person types the taxable profit.
  Bright-line profit goes in box B and
  profit under another land rule in C, with depreciation recovered. Losses on
  land sales aren't worked out.
- **ITX81 Moved to another property.** After a sale that isn't taxable, what's
  left moves to another rental the same year, or waits for the next one. A
  has 2,000.00 left; B takes it, adds 3,000.00 of its own and is sold in a
  taxable sale: **3,000.00** is released and the 2,000.00 waits again. Moved
  deductions can never come off other income.
- **ITX82 Interest in the 2025 income year.** Rent 30,000.00, costs 5,000.00,
  interest 20,000.00. From 1 April 2024 to 31 March 2025, 80% of the interest
  is deductible: 16,000.00, so **9,000.00** is taxable. With an exemption
  (new build, land business or development, social housing, outside New
  Zealand, build-to-rent, or another the person has checked), **5,000.00**.
  A deductible amount can be typed instead, for a part new build. From 1 April
  2025 all of it counts. With another balance date and days before 1 April
  2025, Tohyee asks for the deductible amount and counts none until it's
  typed. The limit applies before the ring-fence.

**Refused, saying why:** a main home, a holiday home also used privately (the
mixed-use rules aren't worked out), farmland, employee accommodation, mainly
business premises, land that's taxed whenever it's sold, and a company that
isn't a close company. Tested in `tests/unit/residential-rental.test.ts` and
`tests/integration/income-tax-rentals.test.ts`.

## Income tax: dividends received (ITX83-ITX85; built by Claude 27 Dec 2026 at the owner's request, following common practice, not yet reviewed)

- **ITX83 The dividends list.** For each dividend: date, company, cash
  received, imputation credits, RWT, and what income already holds. The full
  dividend is the three amounts together (IR4 guide 2026, question 14).
  7,200.00 with 2,800.00 of credits, cash in the books: 2,800.00 is added.
  720.00 with 280.00, already in at 1,000.00: nothing is added. 67.00 with
  28.00 and 5.00 RWT, not in the books: all 100.00 is added. The list's
  credits replace the year's typed total, and its RWT is added to the tax
  credits typed. Money on income accounts named as dividends, and the
  imputation credit account's dividends received, are offered as "Found in
  the books" for the person to check and add. Nothing is added by itself.
- **ITX84 The most each dividend can carry** is 28% of the full dividend.
  3,000.00 of credits on 7,200.00 cash: 28% of 10,200.00 is **2,856.00**, so a
  company claims 2,856.00 (IR4 guide), and all 3,000.00 is income. Anyone else
  is warned and the credits count as typed: we haven't confirmed the same
  step for the IR3 or IR6.
- **ITX85 Settled when the books prove it.** For a typed total with no answer
  (ITX73), Tohyee looks at the income accounts named as dividends. 7,200.00
  there and 2,800.00 of credits is exactly 28:72, so it's the cash, and the
  credits are added. 10,000.00 is exactly 28:100, so nothing is. The page says
  what it used, and the answer can be changed. 7,200.05, 6,700.00, an account
  not named as dividends or not counted in full, an "Imputation credits"
  income account, any other income typed for the year, or an adjustment that
  could already be the credits proves nothing, and Tohyee keeps asking.

Tested in `tests/unit/dividend-list.test.ts` and
`tests/integration/income-tax-rentals.test.ts`.

## Income tax stage 13: next year's provisional tax on the returns, and imputation credits brought forward (ITX62-ITX65; from IRD's 2026 IR4 guide (Question 33) and IR3 guide (Questions 34 and 39), read by Claude 17 Oct 2026, not yet reviewed)

IR4 boxes 33A and 33B, and IR3 boxes 39A and 39B: when the return's RIT
(IR4 30J, IR3 36A, as a debit) is more than 5,000.00, the standard option
"S" and the RIT plus 5% with the cents dropped, as the forms print whole
dollars (the instalments in ITX5 still work in cents);
otherwise none is required. The estimation and ratio options are the
person's choice. An individual types excess imputation credits brought
forward from IRD's letter (IR3 box 34, worksheet 8); they add to this
year's imputation credits (worksheet 9) and anything still over the tax
carries forward again. A company can't type them (its excess becomes a
loss, ITX59). When Tohyee's own workpaper for last year shows a different
excess, the page says so. Made-up figures:

- **ITX62** A company with RIT 22,860.00: **33A S; 33B 24,003.00 for 2027.**
  Kererū's 2026 RIT 17,668.00: **18,551.00.**
- **ITX63** RIT of exactly 5,000.00, or 2,660.00: **none required.**
  5,000.01: **5,250.00.**
- **ITX64** An individual with RIT 7,170.50: **39A S; 39B 7,529.00**
  (7,529.025 with the cents dropped).
- **ITX65** An individual with tax 525.00, imputation credits 300.00 and
  400.00 brought forward: **worksheet 7 300.00; 8 400.00; 9 700.00; 10
  0.00; 175.00 carried forward.**

Tested in `tests/unit/next-year-provisional.test.ts` and
`tests/integration/income-tax.test.ts`.

## Income tax: The owner's answers, 17 Oct 2026 (ITX66)

The owner answered the open questions on 17 Oct 2026. Confirmed as built:
ATV down by the full depreciation for part-private assets (ITX12, ITX16),
IR10 box 58's sign (ITX22), use-of-money interest ÷ 365 with the payment
day charged (ITX44), $78,100 for the 33% band (ITX54), rounding the
imputation loss to the cent (ITX59), unused overseas tax lost (ITX60).
Changed: whole dollars (ITX66) and the end-of-year date for April to
September balance dates (ITX43). What counts as "paid towards" earlier
instalments when last year's return is filed late (ITX6) was answered on 20
Oct 2026 under Wilfred's delegation (ITX6A-ITX6H).
The examples not named here are still not yet reviewed.

- **ITX66 Whole dollars.** The cents are dropped (not rounded) from IR4 box
  30A and IR3 worksheet box 1, and the tax is worked out on that: taxable
  income 63,600.75 gives **30A 63,600.00 and tax 17,808.00** (box 29 keeps
  63,600.75). Next year's provisional tax drops its cents too (ITX62-ITX64),
  and so does every IR10 box. Tested in `tests/unit/next-year-provisional.test.ts`
  and `tests/unit/income-tax-rules.test.ts`.

## Income tax: a review on (ITX6 follow-up, 18 Oct 2026)

A review comment on (17 Oct 2026) found that a late-filed return's schedule counted a caught-up shortfall twice in the year's total; fixed in ITX6. It also said IRD applies provisional tax payments to instalments as the taxpayer directs, so Tohyee's earliest-first, by-date rule was our reading; replaced on 20 Oct 2026 by allocations (ITX6A-ITX6H). And it said that without an extension of time to file, IRD's standard option page has last year's RIT plus 5% apply even when the return is filed after an instalment date. IRD's "Standard option" page (read 18 Oct 2026) says so; its "Work out provisional tax using the standard option" page doesn't mention extensions. Tohyee hasn't changed that yet: a question for the owner or Wilfred.

## Income tax: provisional tax payments and where they go (ITX6A-ITX6H; Codex, delegated by owner, 20 Oct 2026; as delegated, not yet reviewed by an accountant)

From the 20 Oct 2026 comment on, section 1. IRD's standard
option page subtracts "the amount paid for the first payment" without a cap,
and IRD applies provisional tax payments to instalments as the taxpayer
directs. Kererū, 2027 income year: last year's RIT 17,668.00 + 5% =
18,551.40; with the 2026 return filed late under an extension, instalment 1
is 4,400.00 and the cumulative target by instalment 2 is 12,367.60 (ITX6).
On time, each instalment is 6,183.80 (ITX5). Tested in
`tests/unit/income-tax-rules.test.ts` and
`tests/integration/income-tax-allocations.test.ts`.

Four things are kept apart: what each instalment is (the **scheduled
obligation**), what's been **paid** (a bank date, and IRD's effective date
once known), where each payment is **allocated**, and the **cash still
needed** by each date. An allocation is one of: **confirmed by IRD** (needs
the IRD document that shows it, ITX30), **allocated by us with evidence**
(the evidence is typed with it), or a **forecast assumption** (shown, never
counted as paid). A payment with none of the first two is **awaiting
reconciliation** and counts against no instalment. Cash still needed by an
instalment = its cumulative target less everything allocated to it and the
earlier instalments, never below nil. Nothing posts.

- **ITX6A Excess towards instalment 1.** Late-filed: 6,000.00 confirmed
  towards instalment 1 (worked out at 4,400.00). Instalment 2 is 12,367.60 -
  6,000.00 = **6,367.60** (not 7,967.60), and 6,367.60 is still needed by 15
  Jan 2027. With 6,367.60 paid towards instalment 2, instalment 3 is
  18,551.40 - 6,000.00 - 6,367.60 = **6,183.80**, the final balance. The
  year's total stays **18,551.40**. On time: 8,000.00 towards instalment 1
  leaves instalment 1 at 6,183.80 with a **1,816.20** credit carried
  forward, so **4,367.60** is still needed by instalment 2 (12,367.60 -
  8,000.00).
- **ITX6B Partial.** On time, 3,000.00 towards instalment 1: still needed
  **3,183.80** by 28 Aug, **9,367.60** by 15 Jan, **15,551.40** by 7 May.
  Late-filed: instalment 2 is 12,367.60 - 3,000.00 = **9,367.60**, its own
  7,967.60 plus 1,400.00 caught up.
- **ITX6C Late.** 6,183.80 towards instalment 1 with IRD's effective date 10
  Sep 2026 counts towards instalment 1 and is shown as **6,183.80 late**.
  Lateness uses IRD's effective date, not the bank date: left the bank 27 Aug,
  effective 31 Aug, is late. With no effective date typed, the bank date
  stands in, and the page says so. Interest (ITX44) uses the same dates and
  only confirmed or evidenced allocations.
- **ITX6D Same day.** Effective on 28 Aug 2026, the due date: on time. For the
  2028 year, 28 Aug 2027 is a Saturday, so effective Monday 30 Aug 2027 is on
  time (ITX10).
- **ITX6E Directed to instalment 2.** On time, 4,000.00 paid on 20 Aug 2026
  and directed to instalment 2: instalment 1 still needs **6,183.80**;
  **8,367.60** is still needed by instalment 2 (12,367.60 - 4,000.00). It
  isn't relabelled instalment 1. A 6,183.80 payment on 1 Dec 2026 with no
  allocation is **awaiting reconciliation**: its date doesn't make it either
  instalment's.
- **ITX6F Reversals.** A payment counted from the books (ITX39) whose
  journal is then reversed counts for nothing: instalment 3 goes back to
  needing **6,183.80**, the year's paid total drops by it, it leaves the
  imputation credit account, and it can't be allocated.
- **ITX6G Reallocating.** Moving 500.00 from instalment 3 to the end-of-year
  tax keeps the old allocation with the reason ("IRD moved it to the 2027
  end-of-year tax") and who changed it; instalment 3 needs 500.00 more again.
  Taking an allocation off (with a reason) puts it back to awaiting
  reconciliation. A forecast assumption of 6,183.80 towards instalment 1
  leaves 6,183.80 still needed, shown as nil "if the forecast holds".
- **ITX6H Each payment once.** A 6,000.00 payment can't be allocated for
  more than 6,000.00 ("Only 0.00 of this 6000.00 payment isn't allocated
  yet"). Split 6,183.80 to instalment 1 and 3,816.20 to instalment 2, a
  10,000.00 payment leaves **2,367.60** still needed by instalment 2. 20,000.00
  allocated across the three instalments leaves nothing needed and a
  **1,448.60** credit, never a negative demand. The year's total stays
  18,551.40 (the regression found on 17 Oct 2026, ITX6).

Not built: Tohyee doesn't pay or file anything, doesn't read
allocations from IRD documents by itself (a person allocates, choosing the
document), and doesn't record credits IRD transfers in from other tax types
or years as their own kind of payment.

## Income tax: the extension-of-time condition (ITX67; from IRD's "Standard option" page, read 18 Oct 2026)

- **ITX67 No extension of time.** IRD's "Standard option" page: with no
  extension of time to file, "your provisional tax will be your previous
  year's RIT plus 5%. This includes if you file your return after any of
  your provisional tax dates." Tohyee treats the tax agent's extension
  setting as the extension of time. Without it: Kererū's 2026 RIT
  17,668.00, its return filed 10 Oct 2026 (after the first instalment):
  **6,183.80** three times, total **18,551.40**, with a note saying why.
  Not filed yet: the same from Tohyee's estimate of last year's RIT, every
  instalment marked as an estimate. Six-monthly GST filers get their two
  instalments (9,275.70 each) instead of "can't work it out". With an
  extension, ITX6 is unchanged. Tested in `tests/unit/income-tax-rules.test.ts`.

## Tax and payroll fixes (TXF1-TXF9; 25 Nov 2026; following common practice, not yet reviewed)

Fixes from a review of the tax and payroll code. Each rule was checked
against IRD or legislation.govt.nz on 25 Nov 2026 (through a summarising
fetch tool, so check the pages). Made-up figures.

- **TXF1 An estate's year of death, with an early balance date.** The 33%
  rate for an estate covers the income year the person died in and the
  three after it (IRD, "Trustee tax rates":
  https://www.ird.govt.nz/income-tax/income-tax-for-businesses-and-organisations/trusts-and-estates/income/trustee-tax-rates).
  The year of death is numbered the way the rest of Tohyee numbers income
  years (SPS 24/01): with a 31 October balance date, a death on 15 May 2025
  falls in the year to 31 October 2025, the **2026** income year. So 33%
  runs from 2026 to **2029**. On trustee income of $50,000 in 2029 the tax
  is **$16,500.00**, not $19,500.00 at 39%. A death on 10 December 2025 is in
  the 2027 income year (33% to 2030). A 30 June balance date was already
  right: May 2025 is the 2025 income year, 33% to 2028. Tested in
  `tests/unit/trust-tax.test.ts`.
- **TXF2 Investment Boost on a new commercial or industrial building.**
  Inland Revenue's Investment Boost information sheet says new commercial
  and industrial buildings are eligible even though they get no
  depreciation, and IRD's "What you can claim with Investment Boost" lists
  them (residential rental buildings are left out):
  https://www.taxpolicy.ird.govt.nz/-/media/project/ir/tp/publications/2025/investment-boost-information-sheet.pdf ;
  https://www.ird.govt.nz/income-tax/income-tax-for-businesses-and-organisations/types-of-business-expenses/new-assets---investment-boost/what--you-can-claim-with-investment-boost .
  Such a building is set up as **straight line at IRD's 0% rate** (0% is
  now allowed). A new packing shed costing $500,000.00, first used 1
  September 2026: Investment Boost **$100,000.00** in the 2027 income year,
  depreciation $0.00, adjusted tax value **$400,000.00**. "Not depreciable"
  is for land and residential buildings: Investment Boost on it is refused,
  and the message says to use straight line at 0% for a commercial
  building. ITX11 is changed to match. Tested in
  `tests/integration/tax-depreciation.test.ts`.
- **TXF3 IR4 imputation boxes 42E to 44B.** On the 2026 IR4 (page 7) box 44
  is the closing balance at 31 March, ticked credit or debit; 44A is
  adjustments that reduce further income tax; 44B is further income tax
  payable, 44 less 44A
  (https://www.ird.govt.nz/-/media/project/ir/home/documents/forms-and-guides/ir1---ir99/ir4/ir4-2026.pdf).
  Tohyee now shows every amount as a positive figure, as the form does, with
  the tick for 41 and 44, plus the totals 42E and 43D. Kererū's 2026 ICA
  (ITX49): **41 5,000.00 credit; 42E 8,603.80; 43D 3,300.00; 44 10,303.80
  credit; 44B nil**. A closing debit of 4,500.00 gives **44 4,500.00 debit,
  44B 4,500.00, 45 450.00**. Tohyee doesn't work out 44A and says so: take
  any such adjustment off 44B yourself. Tested in `tests/unit/ica.test.ts`.
- **TXF4 Leave owed at balance date (the 63-day rule).** Income Tax Act
  2007 s EA 4(1)(b)(i) and (2): employment income that's deducted but not
  paid by the 63rd day after balance date is income that year (s CH 3) and
  deductible the next (s DB 51)
  (https://legislation.govt.nz/act/public/2007/97/en/latest/parts/DLM1514266/).
  Inland Revenue's 2016 issues paper (chapter 7) gives accrued holiday pay
  as the example
  (https://taxpolicy.ird.govt.nz/publications/2016/2016-ip-mts-better-business-tax/chapter-7).
  When the employee entitlements account (Payroll › Pay items) has a
  balance at balance date, the workpaper says so in a note and offers the
  adjustment; **nothing is added by itself**. Pukeko Orchard's account
  shows **$6,327.45** at 31 March 2026. $1,840.00 of it was paid out in
  leave by 2 June 2026, so the preparer types that and adds back
  **$4,487.45**. The 2027 workpaper then offers to deduct that $4,487.45 (s
  DB 51). Tohyee doesn't work out the leave paid in the 63 days from pay
  runs yet: the preparer types it. The account also holds the employer
  KiwiSaver on the leave; whether that part is caught isn't decided here.
  Tested in `tests/unit/leave-add-back.test.ts` and
  `tests/integration/tax-leave-add-back.test.ts`.
- **TXF5 Coding the fuel refund (FUEL11).** The advice to code the refund
  with GST at 15% shows only when the organisation is registered for GST at
  the end of the quarter, and says it's right for petrol GST was claimed
  on. Petrol added by hand (FUEL4) usually had no GST claimed, so the
  screen says to code that part with no GST. An organisation not
  registered is told to code the refund with no GST. The refund includes
  the GST on the excise (Fuel Excise Duty Refund Regulations, reg 5(1) and
  6(a): https://www.legislation.govt.nz/act/public/2012/1/en/latest/DLM276777).
  Tested in `tests/integration/fuel-refund.test.ts`.
- **TXF6 KiwiSaver employer contributions by age.** Employers don't have to
  contribute for employees under 16 or over 65 (IRD's payroll
  specification 2026-27, section 4.5.2), and IRD's employer page puts the
  compulsory contribution on employees "aged under 65"; 16 and 17 year olds
  get it from 1 April 2026 (specification 2.3)
  (https://www.ird.govt.nz/kiwisaver/kiwisaver-employers/kiwisaver-contributions-and-deductions/employer-contributions-to-kiwisaver-and-complying-funds).
  So for a member under 16 (under 18 before 1 April 2026) or 65 or over on
  the pay date, any employer rate is allowed, 0% included, and their own
  deductions carry on. A 67-year-old earning $1,000.00 at 0%: employer
  contribution **$0.00**. A 40-year-old still needs 3.5%. Without a date of
  birth the minimum applies. Tested in `tests/unit/payroll-calculations.test.ts`.
- **TXF7 Minor beneficiaries: Māori authority income.** IRD's "Beneficiary
  tax" page lists income from a Māori authority as one of the cases the
  minor beneficiary rule doesn't apply to
  (https://www.ird.govt.nz/income-tax/income-tax-for-businesses-and-organisations/trusts-and-estates/income/distributions/beneficiary-tax).
  A beneficiary's income for the year can be ticked "All of it comes from a
  Māori authority distribution". Nikau (10) gets $3,000.00 that's all from
  one: it's taxed to Nikau, not by the trustee at 39%. Tohyee can't split a
  beneficiary's income between Māori authority and other income yet. Tested
  in `tests/unit/trust-tax.test.ts` and `tests/integration/trust-tax.test.ts`.
- **TXF8 Income tax rates for later years.** IRD's individual rates have
  applied from 1 April 2025, and Tohyee has checked them up to the 2027
  income year (1 April 2026 to 31 March 2027)
  (https://ird.govt.nz/income-tax/income-tax-for-individuals/tax-codes-and-tax-rates-for-individuals/tax-rates-for-individuals).
  A later year still uses them, with a note asking to check IRD's rates for
  that year. Tested in `tests/unit/income-tax-rules.test.ts`.
- **TXF9 An entered clock-out time.** The out time a manager enters (RS8) is
  compared with the clock-in as a moment in time, not as text, so it works
  whatever the database's time zone is. Clocked in at 11:00 on 3 October
  2026: 12:00 is accepted (1.00 hour) and 10:00 is refused, with the
  database in UTC or in New Zealand time. Tested in
  `tests/integration/payroll-rosters.test.ts`.

## Tax and payroll decisions: unpaid leave, lines and legacy superannuation trusts, provisional tax options (TXF10-TXF18; 26 Nov 2026; owner's decisions, details following common practice, not yet reviewed)

The owner decided the behaviour; the details follow the pages cited, read on
26 Nov 2026 through a summarising fetch tool (so check the pages). Made-up
figures and names.

- **TXF10 Unpaid leave of more than a week moves the anniversary only by the
  part over one week.** Employment NZ says the anniversary moves "by the
  length of the (continuous) period of leave without pay in excess of one
  week", and that each continuous period is looked at on its own: two
  separate weeks don't move it
  (https://www.employment.govt.nz/leave-and-holidays/leave-without-pay ;
  https://employment.govt.nz/assets/uploads/documents/leave-and-holidays/holiday-act-guidance-tool-leave-without-pay.pdf ;
  Holidays Act 2003 s 16: https://legislation.govt.nz/act/public/2003/129/en/latest/).
  This replaces HL10's whole-period move.
  - Aroha started Tue 1 Apr 2025 and takes unpaid leave Mon 2 to Sun 22 Feb
    2026 (21 days). 7 days count; the other **14** move her anniversary
    from Wed 1 Apr to **Wed 15 Apr 2026** (then 15 Apr each year).
  - Rangi started Sat 1 Feb 2025 and takes unpaid leave Mon 3 to Tue 18 Nov
    2025 (16 days). His anniversary moves by 9 days, to **Tue 10 Feb 2026**
    (Employment NZ's own example moves an anniversary from 1 to 10 February
    for the same length of leave).
  - Two separate unpaid weeks (Mon 2 to Sun 8 Feb and Mon 2 to Sun 8 Mar
    2026) each count in full: the anniversary stays 1 Apr.
  - Unchanged: statutory unpaid leave always counts, and with a written
    agreement to count the leave the anniversary stays and the AWE divisor
    is cut by the weeks over one (HL10, s 16(3)).
  Tested in `tests/unit/payroll-leave.test.ts` (HL10's test now expects 15
  Apr 2026; HL43's opening-balance test now expects 18 Mar 2027 instead of
  25 Mar 2027) and `tests/integration/payroll-leave.test.ts` (Cara's 21
  days in January 2027 now move her anniversary from 4 May to **18 May
  2027**, not 25 May).
- **TXF11 Leave recorded under the earlier rule.** Tohyee works anniversaries
  out from the unpaid leave records; it doesn't store the dates. Unpaid
  leave recorded before this change keeps moving the anniversary by its
  whole length, so nothing already worked out changes by itself. The
  employee's leave page shows a plain note on each such record: "Recorded
  under Tohyee's earlier rule, so it moves the anniversary by all 21 days.
  Employment NZ's guidance moves it only by the 14 days over one week."
  A person checks it (with the employee, and against any holiday pay
  already worked out on the later date) and chooses **Use the current
  rule**. That's recorded in the audit log with who did it; draft pay runs
  from the leave's start are worked out again; approved pay runs aren't
  changed. Cara's leave of 4 to 24 Jan 2027, recorded before the change,
  gives an anniversary of 25 May 2027 with the note; after Use the current
  rule, **18 May 2027**. New records always use the current rule. Tested in
  `tests/integration/payroll-leave.test.ts`.
- **TXF12 Lines trusts (energy consumer trusts) at 33%.** Income Tax Act 2007
  schedule 1 part A clause 6B gives a basic rate of 0.33 to the trustee of
  "a lines trust", from 1 April 2024 (the 2025 income year onwards)
  (https://legislation.govt.nz/act/public/2007/97/en/latest/parts/DLM1523173/).
  Section YA 1 defines a lines trust as one that was allocated or vested
  shares in an energy company under the Energy Companies Act 1992 (or
  under the Southland Electricity Act 1993 provisions) and still holds
  them or still has the same class of beneficiaries
  (https://www.legislation.govt.nz/act/public/2007/97/en/latest/parts/DLM1520573/).
  IRD's trustee tax rates page and the IR6 guide (Q27B) call them energy
  consumer trusts, at 33%
  (https://www.ird.govt.nz/income-tax/income-tax-for-businesses-and-organisations/trusts-and-estates/income/trustee-tax-rates ;
  https://www.ird.govt.nz/-/media/project/ir/home/documents/forms-and-guides/ir1---ir99/ir6g/ir6g-2026.pdf).
  A new trust kind, "Lines trust (energy consumer trust)". Trustee income
  of $50,000.00 in the 2027 income year: tax **$16,500.00** (not $19,500.00
  at 39%). Excess imputation credits of $330.00 become a loss of
  **$1,000.00** ($330 ÷ 0.33, IR6 guide Q27G). The IR6 has no box or tick
  for the kind: the rate shows only in the tax worked out (as for an
  estate). The minor beneficiary rule still applies, as for a family trust
  (no exclusion for lines trusts was checked).
- **TXF13 Legacy superannuation funds at 28%.** Schedule 1 part A clause 6(d)
  gives 0.28 to the trustee of "a legacy superannuation fund", inserted
  from 1 April 2024. Section YA 1: a scheme that used to be a widely-held
  superannuation fund and is a restricted workplace savings scheme (or a
  scheme treated as registered under the National Provident Fund
  Restructuring Act 1990, s 59A(1)(b)). The IR6 guide (Q27B, Q27G) uses
  28% for "a legacy superannuation fund trust". A new trust kind, "Legacy
  superannuation fund". Trustee income $50,000.00: tax **$14,000.00**;
  excess imputation credits of $280.00: loss **$1,000.00**. It's 28%
  whatever the income: Tohyee doesn't apply the $10,000 test to it (whether
  the 33% rule for a trust with $10,000 or less could apply instead wasn't
  checked). The screen says IRD's registered superannuation funds page
  says registered funds file an IR44, which Tohyee doesn't produce
  (https://ird.govt.nz/income-tax/income-tax-for-businesses-and-organisations/income-tax-for-registered-superannuation-funds),
  so this kind is for a fund that files an IR6. Tested (TXF12, TXF13) in
  `tests/unit/trust-tax.test.ts` and `tests/integration/trust-tax.test.ts`.
- **TXF14 A provisional tax option for each income year.** Standard until a
  person chooses another: estimation, ratio, or AIM (through other
  software). The choice is per income year: IRD moves AIM users back to
  standard at the start of each year unless they choose AIM again
  (https://www.ird.govt.nz/income-tax/provisional-tax/provisional-tax-options/accounting-income-method-aim).
  Choosing here doesn't tell IRD; the screen says so. The instalments, due
  dates, end-of-year tax, interest estimate and the AI's figures all follow
  the option. Tested in `tests/integration/provisional-options.test.ts`.
- **TXF15 Estimation option.** Anyone liable for provisional tax can estimate
  their residual income tax (RIT), and estimate again, on or before an
  instalment date, up to the last one (Income Tax Act 2007 s RC 7;
  https://www.ird.govt.nz/income-tax/provisional-tax/provisional-tax-options/estimation-option).
  The estimate must be fair and reasonable (s RC 7(4)); Tohyee says so but
  can't judge it. Each instalment is (the estimate × the instalment's number
  ÷ the number of instalments) less the provisional tax for the earlier
  instalments (s RC 10, https://legislation.govt.nz/act/public/2007/97/en/latest/parts/DLM1519723/):
  3 instalments, or 2 for a six-monthly GST filer, on the standard dates.
  An instalment before the first estimate keeps its standard amount.
  - Harakeke Ltd, 31 March balance date, 2027 income year. Estimate
    $30,000.00 typed on 1 Aug 2026: instalment 1 (Fri 28 Aug 2026)
    **$10,000.00**. Estimate again on 10 Jan 2027, $60,000.00: instalment 2
    (Fri 15 Jan 2027) 60,000 × 2 ÷ 3 − 10,000 = **$30,000.00**; instalment 3
    (Fri 7 May 2027) 60,000 − 40,000 = **$20,000.00**.
  - An estimate after the last instalment date (7 May 2027) is refused.
  - **Interest:** IRD charges interest on the difference between what was
    paid and the year's actual RIT spread equally over the instalments, from
    the day after each instalment date, even when the estimate was paid in
    full and on time; there's no $60,000 rule
    (https://www.ird.govt.nz/income-tax/provisional-tax/interest-on-provisional-tax,
    its "Mary" example). Harakeke's RIT turns out $57,000.00, so $19,000.00
    is required by each date. Paid $10,000 on 28 Aug, $30,000 on 15 Jan and
    $20,000 on 7 May: $9,000.00 unpaid from 29 Aug 2026 to 15 Jan 2027 (140
    days at 8.97%): **$309.65**. After that more than the share is paid, so
    nothing more; interest IRD pays on the overpaid part isn't worked out
    (as before).
  Tested in `tests/unit/provisional-options.test.ts`.
- **TXF16 Ratio option.** Who can use it (s RC 16, RC 17;
  https://www.ird.govt.nz/income-tax/provisional-tax/provisional-tax-options/ratio-option):
  last year's RIT more than $5,000 and no more than $150,000; registered
  for GST throughout last year and part of the year before (NZT5); filing GST monthly or two-monthly;
  not a partnership; a ratio between 0% and 100%. It's chosen with IRD
  before the income year starts (s RC 15), and IRD tells the taxpayer the
  ratio: last year's RIT ÷ last year's total taxable supplies, GST
  included (s RC 8(2), RC 8(8)). Tohyee takes the ratio IRD gave, typed.
  - Each instalment is the ratio × total taxable supplies for the two
    months before it (s RC 11): GST return Box 5 (sales including GST and
    zero-rated sales), from the filed return, or worked out from the books
    when it isn't filed yet. A monthly filer's two returns are added
    together. Six instalments; for a 31 March balance date 28 Jun, 28 Aug,
    28 Oct, 15 Jan, 28 Feb and 7 May
    (https://www.ird.govt.nz/income-tax/provisional-tax/paying-your-provisional-tax/payment-dates-for-provisional-tax),
    each for the two months ending the month before. Rounded to the cent.
  - Kōura Ltd's ratio is 8%. Box 5 for April and May 2026 is $13,000.00, so
    instalment 1 (Sun 28 Jun 2026, on time by Mon 29 Jun) is **$1,040.00**
    (IRD's own example has the same figures). An instalment whose two months
    haven't ended says "Not known yet".
  - Refused: a six-monthly GST filer; last year's RIT (IRD's figure) of
    $160,000.00 or $4,000.00; not registered for GST for all of last year; a
    ratio of 0% or 100%; a balance date other than 31 March (the dates are
    checked for 31 March only).
  - **Interest:** used correctly and paid on time, IRD charges no interest on
    the instalments; interest runs only on what's unpaid after the
    end-of-year tax date, and IRD pays none on an overpayment (IRD,
    "Interest on provisional tax"). Kōura's 2027 RIT of $30,000.00 with
    $26,000.00 paid in instalments: interest on $4,000.00 from Tue 8 Feb
    2028 (7 Feb 2028 is the end-of-year date) if it's still unpaid. The
    screen says that late or short ratio instalments can still bring
    penalties and interest, which Tohyee doesn't estimate.
  Tested in `tests/unit/provisional-options.test.ts` and
  `tests/integration/provisional-options.test.ts`.
- **TXF17 AIM, through other software.** AIM is for individuals and
  companies with turnover under $5 million, and needs AIM-capable
  accounting software (IRD's AIM page). Tohyee isn't AIM software, so it
  doesn't work out AIM instalments. Choosing "AIM, through other software"
  takes the standard instalments and the interest estimate away (they'd be
  wrong), and the screen says plainly: "Your AIM software works out these
  instalments; Tohyee doesn't." End-of-year tax is the RIT less what's been
  paid. For a trust the screen adds that IRD's AIM page describes AIM for
  individuals and companies.
- **TXF18 The AI's income tax figures.** `get_income_tax_figures` returns the
  year's provisional tax option (and the ratio or estimates) with the
  typed figures, so an AI doesn't assume the standard option. Tested in
  `tests/integration/provisional-options.test.ts`.

Not built (listed for the owner): the ratio option's election to leave out a
large asset sale (s RC 19), what happens when a two-month Box 5 is negative
(Tohyee shows nil with a note), stopping the ratio partway through the year
(interest from the stop date), ratio dates for balance dates other than 31
March, and next year's option on the IR4 (box 33A) and IR3.

## NZ tax review, 14 December 2026 (following common practice, not yet reviewed)

- **NZT1** A new $10,000 machine bought on 8 May 2025 and first available
  for use in NZ on 22 May qualifies for a $2,000 Investment Boost if elected.
  At 20% straight line, 11 months on $8,000 gives $1,466.67 depreciation.
  First available 21 May instead gives no Boost. See Income Tax Act DI 4
  and IRD Tax Information Bulletin Vol 37 No 7, August 2025.
- **NZT2** Monthly PAYE for May 2025 falls due on Matariki, 20 June.
  Payment on Monday 23 June is on time. For 16–31 March 2026 the fifth
  of April is Sunday and the sixth is Easter Monday, so pay by 7 April.
  Keep 15 January for the second half of December. Use the national
  calendar for payment dates, separate from employment information filing.
- **NZT3** A 10-year-old receiving $2,000 from a family trust with no
  exclusions gives $780 of minor-rule tax if NZ resident. For a beneficiary
  recorded as non-resident the minor rule gives $0. Check ordinary tax,
  source and any dual residence separately (Income Tax Act HC 35(3)).
- **NZT4** With prior RIT $0 and this year's RIT $60,000, a new business
  can incur interest before terminal tax. Without a standard schedule,
  activity history and start date, show no estimate. At $59,999 use the
  terminal date under the standard option. See IRD, Interest on provisional tax.
- **NZT5** For the 2027 March-balance ratio option a 1 April 2025 GST
  start misses the earlier year. A 31 March 2025 start meets the start
  test, but registration must continue into the election year. Exclude
  partnerships and unconfirmed GST settings. Confirm business history and
  the election with IRD (IRD, Ratio option).
- **NZT6** A March-balance business acquires an $800 desk on 1 August
  2024. If first available on 1 April 2025, it misses the acquisition-year
  test for an immediate low-value deduction (EE 38). Check combined cost
  for same-rate items acquired together from the same supplier.
- **NZT7** A commercial building costing $500,000 receives a $100,000
  Boost and no annual depreciation. An ordinary sale the next year at
  $350,000 does not give an automatic $50,000 tax loss (IR260). On a
  zero-rate asset hold the shortfall for review, as a rate alone cannot
  establish a building or an exception. A $430,000 sale still recovers
  $30,000. Manually adjust any independently verified deductible loss.
- **NZT8** $200 of GST-exclusive qualifying business entertainment with
  50% deductibility adds back $100. Where all $30 of GST was claimed
  and a debit adjustment applies, check $15 separately. The treatment
  does not post GST or decide fringe benefit tax.
- **NZT9** For a 31 March balance date, the general approval deadline
  was 7 May 2024. The change effective 1 April 2025 moved it to 30 June
  2025 for 2025 applications, including a following-year variation for
  2024. Review earlier special extensions separately (TAA 68CB).
