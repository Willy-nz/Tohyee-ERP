# Worked examples: Livestock and its tax values

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

Tests for some of these examples (the rest are named beside each example):

- `tests/integration/livestock-rations.test.ts` (RAT1-RAT4, not yet approved)

## Livestock, stage 1: rules and first examples (LV1-LV12 approved by the owner)

Drafted 11 Oct 2026. Nothing here is built. These are the examples  asks
for before any livestock code, with real 2025-26 IRD rates, for the owner to check,
correct and approve.

### What was checked, and what wasn't

Checked on IRD's site on 11 Oct 2026:
- [NAMV 2026](https://www.taxtechnical.ird.govt.nz/determinations/livestock/average-market-value/namv-2026)
  (made 26 May 2026, for livestock on hand at the end of the 2025-26 income
  year). Dairy cattle used below: rising one-year heifers **1,326.00**, rising
  two-year heifers **2,598.00**, mixed-age cows **2,824.00**.
- [NSC 2026](https://www.taxtechnical.ird.govt.nz/determinations/livestock/standard-costs/nsc-2026)
  (signed 23 Feb 2026, 2025-26 income year). Dairy cattle: purchased bobby
  calves **282.50**, rising 1 year **788.90**, rising 2 year **535.50**.
- [NSC 2025](https://www.taxtechnical.ird.govt.nz/determinations/livestock/standard-costs/nsc-2025)
  (2024-25): dairy rising 1 year **709.60**, rising 2 year **489.00**.
- IRD's 2011 herd scheme issues paper, [chapter 2](https://taxpolicy.ird.govt.nz/publications/2011/2011-ip-herd-scheme-elections/chapter-2):
  under the herd scheme, opening stock is revalued to this year's values and
  that change is non-taxable; changes in numbers are taxable. Under NSC, both
  are taxable.

Not checked:
- **IRD OS 25/02** (the operational statement  starts from) couldn't be
  opened from here. Election rules, high-priced livestock, entering and
  leaving the herd scheme, male breeding stock and associated persons are
  all unchecked. Until they are, Tohyee refuses them (see "Not supported in
  the first release").
- The 2025 NAMV figures (only the PDF has them). The opening values below
  are last year's workpaper figures, made up for the example.
- How NSC groups dairy cattle. The NSC 2026 explanatory note says the
  rising 1 year cost applies to each year's farm-bred stock, and the rising
  2 year cost is added to opening young stock that moves into the mature
  group by year end. Mature stock keep their historic costs, by FIFO or
  averaging. LV4 reads that as: the mature group is everything rising two
  and older. **the owner to confirm.**

### The farm

Kōwhai Dairies Ltd (made up), GST registered on the invoice basis, balance date
**31 May**, so 1 Jun 2025 to 31 May 2026 is the 2025-26
income year. Dairy cattle only. Proposed accounts (question 3):

| Code | Name | Type |
| --- | --- | --- |
| 1500 | Livestock on hand | non-current asset |
| 4300 | Livestock sales | revenue |
| 5200 | Livestock purchases | direct costs |
| 5210 | Livestock: change in value | direct costs |
| 7060 | Herd scheme revaluation (non-taxable) | other income (question 2) |

The same year's movements are used in LV1, LV4 and LV6:
- 80 heifer calves born and kept (rising one-year heifers at 31 May 2026).
- 60 mixed-age cull cows sold for **66,000.00** plus GST.
- 10 mixed-age cows bought for **24,000.00** plus GST.
- 5 mixed-age cows died.
- On 31 May 2026, the opening rising one-years become rising two-years, and
  the opening rising two-years become mixed-age cows.

### Head count (stage 2: no postings)

- **LV1** Head count reconciliation, 2025-26:

  | Class | Opening | Births | Bought | Sold | Died | Ageing | Closing |
  | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
  | Mixed-age cows | 300 | | 10 | (60) | (5) | +70 | **315** |
  | Rising two-year heifers | 70 | | | | | -70 +75 | **75** |
  | Rising one-year heifers | 75 | 80 | | | | -75 | **80** |
  | **Total** | **445** | **80** | **10** | **(60)** | **(5)** | **0** | **470** |

  Ageing nets to 0 across the herd. Ageing is run once a year, previewed
  first; running it again for the same year is refused.
- **LV2** A count that doesn't add up isn't fixed silently. If the farmer
  counts 312 mixed-age cows at 31 May against 315 expected, Tohyee shows
  "3 not explained" and won't value the year until a movement explains them
  (for example, 3 more deaths, or "missing").
- **LV3** Stock on the farm that belongs to someone else (50 grazing
  heifers owned by a neighbour) are recorded as "held for others". They're
  shown on the farm's head count but not counted in LV1 or valued. Kōwhai's
  own heifers grazing off the farm are counted and valued.

### Killed for rations (RAT1-RAT4 chosen by Claude on 14 Oct 2026, not yet reviewed; changed by the owner)

Inland Revenue's IR3F lists the market value of produce used for private or
domestic purposes as income, and rations provided for employees as a
deduction. The owner, 20 Oct 2026: "Home kill the accountant just does a jnl
adjustment like 500 bucks", and, asked to choose, "One yearly adjustment"
rather than assessing each animal. So homekill for the owner is counted in
the herd one animal at a time, and valued once a year by the accountant.
Tested in `tests/integration/livestock-rations.test.ts` and
`tests/unit/rations-rules.test.ts`. Not yet reviewed by an accountant.

- **RAT1** On 10 Mar 2026 the owner kills 1 mixed-age cow for the house.
  It's recorded as rations for the owner: a head count only. Nothing is
  posted and no value is entered (a value is refused: "the accountant enters
  one homekill adjustment for the year"). This replaces posting Dr drawings,
  Cr rations income for each animal (RAT9 covers what was posted that way).
- **RAT2** On 12 Mar 2026, 2 mixed-age cows are killed for staff rations.
  Nothing is posted and no value is entered: the lower closing stock is the
  cost, the same as stock used in the business. Unchanged; GST on staff
  rations hasn't been looked at.
- **RAT3** Voiding a homekill movement puts the cow back in the head count
  and posts nothing. A rations movement can't take a class below zero.
- **RAT4** Rations have their own column in the LV1 head count: mixed-age
  cows, 300 opening less 3 rations, close at **297**. Closing = opening +
  born + bought - sold - died - rations - missing + found ± class changes ±
  ageing. In the statement of cash flows, the yearly adjustment is income
  with no cash, so it's taken back out (SCF4).
- **RAT5 One adjustment a year.** For the year ended 31 May 2026, the
  homekill card shows **1** head killed for the owner and **2** for staff,
  for information only. The accountant enters **500.00**, with its basis
  (required), no GST. On the balance date (or a date they choose in the
  year), Tohyee posts Dr 3100 Owner drawings (or the owner's current account
  set as the drawings account) **500.00**, Cr 7070 Livestock rations
  **500.00**. The cash flow statement shows profit 500.00 and "Owner's
  rations (no cash)" -500.00. A second adjustment for the same year is
  refused. Bookkeepers and above.
- **RAT6 With GST, excluding GST.** On a GST-registered date the accountant
  can say GST applies, and whether the amount includes it. 1,100.00
  excluding GST on 30 Apr 2026: Dr 3100 **1,265.00**, Cr 7070
  **1,100.00**, Cr GST **165.00**. The GST return for March-April 2026
  counts it on 30 Apr 2026 as a sale, HOMEKILL-2026-05-31: **1,265.00** in
  Box 5, GST **165.00**.
- **RAT7 Including GST.** 1,100.00 including GST: Dr 3100 **1,100.00**, Cr
  7070 **956.52**, Cr GST **143.48** (1,100.00 x 3/23, rounded to the cent).
- **RAT8 A different amount.** The year's adjustment is voided with a
  reason ("Accountant revised it"), its journal reversed on its own date (Dr
  7070 500.00, Cr 3100 500.00 on 31 May 2026), and a new one entered. Voided
  after its GST return is filed (RAT6), the filed return keeps it and the
  next return takes it back off as a late claim (-1,265.00, GST -165.00;
  LG1-LG7).
- **RAT9 Rations posted one at a time before 20 Oct 2026.** They aren't
  rewritten. The homekill card shows how much rations income was already
  posted that year that way (900.00 for an old 1 Feb 2026 cow) so the
  accountant leaves it out of the yearly amount, and voiding one of those
  movements still reverses its journal.
- **RAT10 Not GST-registered.** After registration ends on 15 May 2026, an
  adjustment dated 15 Jun 2026 can't have GST ("wasn't GST-registered"),
  and posts without it.

### Herd scheme

- **LV4** Herd scheme year end, 2025-26. Last year's workpaper (made up):

  | Class | Head | Last year's value per head | Opening |
  | --- | ---: | ---: | ---: |
  | Mixed-age cows | 300 | 2,500.00 | 750,000.00 |
  | Rising two-year heifers | 70 | 2,200.00 | 154,000.00 |
  | Rising one-year heifers | 75 | 1,150.00 | 86,250.00 |
  | **Total** | **445** | | **990,250.00** |

  Opening revalued at 2026 NAMV (opening head, opening classes): 300 x
  2,824.00 + 70 x 2,598.00 + 75 x 1,326.00 = 847,200.00 + 181,860.00 +
  99,450.00 = **1,128,510.00**. Herd scheme revaluation (non-taxable):
  1,128,510.00 - 990,250.00 = **138,260.00**.

  Closing at 2026 NAMV: 315 x 2,824.00 + 75 x 2,598.00 + 80 x 1,326.00 =
  889,560.00 + 194,850.00 + 106,080.00 = **1,190,490.00**.

  Livestock trading statement:

  | | |
  | ---: | ---: |
  | Sales | 66,000.00 |
  | less purchases | (24,000.00) |
  | plus closing value | 1,190,490.00 |
  | less opening value, revalued | (1,128,510.00) |
  | **Taxable livestock profit** | **103,980.00** |
  | Herd scheme revaluation (non-taxable, shown separately) | 138,260.00 |

  Value bridge: last year's closing **990,250.00** (exactly as reported) +
  revaluation 138,260.00 = opening revalued 1,128,510.00 + change in value
  61,980.00 = closing **1,190,490.00**.

  Year-end journal, approved by an accountant (dated 31 May 2026): Dr 1500
  **200,240.00**, Cr 7060 **138,260.00**, Cr 5210 **61,980.00**. No GST.
- **LV5** Rates only. 100 mixed-age cows, nothing bought, sold, born or
  died. Last year's value 2,500.00; this year's NAMV 2,824.00. Revaluation
  **32,400.00** (non-taxable), taxable livestock profit **0.00**. Journal:
  Dr 1500 32,400.00, Cr 7060 32,400.00.

### National standard cost (NSC)

- **LV6** The same farm and year under NSC, averaging the mature group
  (question 5). Last year's workpaper (made up): rising one-year heifers 75
  at 709.60 (2025 NSC) = **53,220.00**; mature group (rising two and older)
  370 head, **440,300.00** (1,190.00 average). Opening **493,520.00**.

  Closing:
  - Rising one-year heifers born this year: 80 x 788.90 = **63,112.00**.
  - Mature group:
    - Survivors: 370 - 60 sold - 5 died = 305 x 1,190.00 = 362,950.00.
    - Intake from last year's rising one-years: 75 x (709.60 + 535.50) =
      75 x 1,245.10 = 93,382.50.
    - Bought: 10 cows at cost, 24,000.00.
    - Total 390 head, **480,332.50** (average 1,231.62, carried to next
      year).
  - Closing **543,444.50**.

  Taxable livestock profit: 66,000.00 - 24,000.00 + 543,444.50 - 493,520.00
  = **91,924.50**. There's no non-taxable part under NSC.

  Journal: Dr 1500 **49,924.50**, Cr 5210 **49,924.50**.

### Sales and purchases come from documents, once

- **LV7** The 60 cull cows are sold through an agent. The account sale says:
  gross 66,000.00 + GST 9,900.00 = 75,900.00, less commission 3,300.00 +
  GST 495.00, less freight 600.00 + GST 90.00, net **71,415.00** paid in.
  It's entered once as an ordinary sales document with its deductions: Cr
  4300 66,000.00, Cr 2100 9,900.00; Dr 6230 Stock agent commission 3,300.00,
  Dr 6060 600.00, Dr 2100 585.00; Dr bank 71,415.00. Its line for the 60
  cows is linked to the "sold 60 mixed-age cows" movement. Importing the
  same account sale again, or making the movement again, is refused.
  Question 4 asks how account sales are entered.
- **LV8** Deaths, births and ageing post nothing at the time. Their effect
  is in the year-end change in value.
- **LV9** Re-running and changes. Approving LV4 twice posts once. If a
  movement in the year changes after the valuation is approved, the
  valuation is marked out of date. A replacement is posted as a reversing
  journal and a new one, never by editing. A locked period refuses it.

### Beef and sheep (added 11 Oct 2026, after question 1)

Tussock Station Ltd (made up), sheep and beef, balance date 30 June, so
1 Jul 2025 to 30 Jun 2026 is the 2025-26 income year. Same accounts as
Kōwhai. Rates: 2026 NAMV and NSC (above), beef and sheep rows checked
twice against IRD's pages on 11 Oct 2026. Breeding bulls and rams are left
out: the male breeding stock rules aren't checked.

- **LV10** Beef herd scheme. Last year's workpaper (made up):
  - Mixed-age cows: 100 at 2,000.00 = 200,000.00.
  - Rising one-year heifers: 30 at 1,100.00 = 33,000.00.
  - Rising one-year steers: 30 at 1,300.00 = 39,000.00.
  - Opening **272,000.00**, 160 head.

  The year:
  - 85 calves born. 42 heifers and 43 steers are rising one-year at 30 June.
  - The 30 opening steers are sold, and so are 10 of the opening heifers
    and 10 cull cows. Sales total **87,000.00** plus GST.
  - 2 cows died.
  - The 20 heifers left become rising two-year heifers.

  Head count: 160 + 85 born - 50 sold - 2 died = **193** (88 cows, 20
  rising two-year heifers, 42 rising one-year heifers, 43 rising one-year
  steers).

  Opening revalued: 100 x 2,376.00 + 30 x 1,319.00 + 30 x 1,619.00 =
  **325,740.00**. Revaluation (non-taxable) **53,740.00**.

  Closing: 88 x 2,376.00 + 20 x 1,959.00 + 42 x 1,319.00 + 43 x 1,619.00 =
  209,088.00 + 39,180.00 + 55,398.00 + 69,617.00 = **373,283.00**.

  Taxable livestock profit: 87,000.00 + 373,283.00 - 325,740.00 =
  **134,543.00**.

  Journal: Dr 1500 **101,283.00**, Cr 7060 (or the reserve, LV12) 53,740.00,
  Cr 5210 47,543.00.
- **LV11** Sheep NSC, averaging. Last year's workpaper (made up):
  - Ewe hoggets: 300 at 43.30 (2025 rising 1 year NSC) = 12,990.00.
  - Mature group: 1,000 ewes, 75,000.00 (75.00 average).
  - Opening **87,990.00**, 1,300 head.

  The year:
  - 1,520 lambs born. 1,200 are sold as lambs for 180,000.00, and 320 are
    kept as ewe hoggets.
  - 250 cull ewes are sold for 30,000.00. Sales total **210,000.00**.
  - 40 ewes died.

  Head count: 1,300 + 1,520 - 1,450 - 40 = **1,330**.

  Closing:
  - Ewe hoggets: 320 x 41.40 = **13,248.00**.
  - Mature group:
    - Survivors: 710 x 75.00 = 53,250.00.
    - Intake: 300 x (43.30 + 29.80) = 300 x 73.10 = 21,930.00.
    - Total 1,010 head, **75,180.00** (average 74.44).
  - Closing **88,428.00**.

  Taxable livestock profit: 210,000.00 + 88,428.00 - 87,990.00 =
  **210,438.00**.

  Journal: Dr 1500 **438.00**, Cr 5210 **438.00**. Lambs born and sold in
  the same year have no closing value. Their sale is income through LV7's
  documents.

### Where the herd scheme revaluation goes (question 2: each farm chooses)

- **LV12** A setting per organisation, chosen when livestock is turned on:
  - **Profit and loss:** LV4 as drafted. Cr 7060 Herd scheme revaluation
    (non-taxable), shown below the livestock trading profit.
  - **Equity reserve:** LV4's journal becomes Dr 1500 200,240.00, Cr 3300
    Herd scheme revaluation reserve **138,260.00**, Cr 5210 61,980.00. The
    statement of changes in equity shows the reserve: opening + 138,260.00
    = closing. The trading statement still shows the 138,260.00 as a
    separate non-taxable line, so the tax workpaper is the same either way.

  Proposed (not decided): changing the setting applies from the next year
  not yet approved. Approved years are never re-posted.

  Since 19 Oct 2026 (LV28): the equity reserve is only for special
  purpose reporting; under general purpose reporting it's profit and loss.

### Built (stage 2, head counts): how LV1-LV3 came out

`tests/integration/livestock-head-counts.test.ts`.

- **Ageing (LV1):**
  - **When:** ageing happens at the **start** of each income year (1 June for
    Kōwhai), not on 31 May. Each class's head at the end of the year before
    moves to the next class, so during the year the classes already say
    what each animal will be at balance date. A sale of the older heifers
    in the year is then a sale of rising two-year heifers, and a calf born
    this season goes into rising one-year.
  - **Worked out, not run:** that's how "it can't run twice" is kept, and a
    late entry in an earlier year flows through. The preview shows the
    year's ageing.
  - **Same figures:** LV1's table comes out the same: 300/70/75 opening;
    315/75/80 closing; ageing +70, -70 +75, -75.
- **Mixed-age ewes** (rising three and four) are one NAMV class, so how
  many turn rising five is said for each year. Until it's said, the head
  count lists them under "needs a split".
- **LV2:** counts are entered for the year end by class, after ageing. The
  difference shows as "not explained" until a movement (for example,
  missing) explains it. The refusal to value comes with stage 3.
- **LV3:** stock held for others has its own movements (arrived, left), by
  whose it is. It's never in the farm's totals. Own stock can be moved
  between locations, and the head by location (by kind) is shown.
- **LV7, in part:** a sale or purchase links an approved invoice or bill
  line, once per class. The account sale document comes later.
- **Refused:**
  - Births into anything but the youngest classes.
  - Any change that takes a class below zero on any date.
  - Changes on or before the lock date.

### Built (stage 3, the valuation): how LV4-LV12 came out

`tests/integration/livestock-valuation.test.ts`.

- **LV4, LV5, LV6, LV10 and LV11** come out to the cent. The journal for
  each kind is: livestock on hand (closing less last year's closing), the
  herd scheme revaluation, and the change in value. Tussock's beef and
  sheep go in one journal.
- **Rates:**
  - IRD's 2026 NAMV and NSC for dairy, beef and sheep come with Tohyee,
    with their source. Other years are added by an admin, with where they
    came from.
  - A year's rates can't change once a valuation using them is approved.
- **Income year:** taken from the balance date. April to September (a late
  balance date) belongs to the income year ending the 31 March before;
  October to March belongs to the next. So Kōwhai's 31 May 2026 and
  Tussock's 30 June 2026 are both 2026, as the examples assume.
  Confirmed against IRD's examples in SPS 08/04 (the year to 30 November
  2006 is the 2006-07 income year; the year to 31 January 2008 is
  2007-08), and the owner said to go with it. R&D now
  numbers years the same way.
- **Elections:** recorded per kind from an income year, with a note and
  files attached.
  - Mixing methods within a kind isn't possible. Changing method from one
    approved year to the next is refused.
- **Approval** (admins, the accountant) is refused while any of these is
  true:
  - A count isn't explained (LV2).
  - Mixed-age ewes are waiting for their split.
  - An election or rate is missing.
  - A sale or purchase has no amount. A linked invoice or bill line's net
    amount counts as the amount.
  - Something unsupported is on hand.
  - Last year's valuation isn't approved.
  - The livestock account's balance at the year end isn't the opening
    value. That's LV4's value bridge: the books must carry last year's
    closing exactly.
- **LV9:**
  - Approving twice posts once.
  - Once a year is approved, its movements, opening, rates and elections
    can't change. They are refused, rather than marking the valuation out
    of date as LV9 says. Kept as built: an approved
    year has posted its journal, so a change must go through **Replace**,
    which reverses it with a reason.
  - **Replace** reverses the journal, with a reason. The year can then
    change and be approved again.
- **LV6 and LV11 (NSC):**
  - The mature group's value is shared across its classes by head, with
    any rounding on the last class, so next year opens with it.
  - Under NSC, these are refused:
    - Bought young stock.
    - Found stock.
    - Class changes between young and mature stock.
    - More mature stock leaving than was on hand at the start.
    - Steers and bulls rising two and older.
- **LV12:** the setting applies to the next approval. The tax workings are
  the same either way.
- **Not built yet:** LV7's agent account sale as its own document. A
  sale's amount comes from the movement or its linked invoice line.

### Not supported in the first release (refused with a reason)

High-priced livestock; self-assessed cost; market or replacement value;
mixed methods within one class; male breeding stock rules; associated-person
transfers; starting or leaving a scheme; Chatham Islands; species other than
dairy cattle, beef cattle and sheep (question 1); FIFO for NSC; monthly
management valuations; budgets
and forecasts.

### Questions for the owner

1. **First release:** dairy cattle only (herd scheme and NSC), or dairy,
   beef and sheep together? **Answered: dairy, beef and sheep** (LV10,
   LV11).
2. **Herd scheme revaluation (LV4):** where should the non-taxable
   revaluation go? Either:
   - **(a)** profit and loss, as its own non-taxable line below trading
     (the draft), or
   - **(b)** an equity reserve. Does it depend on the reporting basis
     (special-purpose tax-basis statements vs. GAAP)?

   **Answered: each farm chooses** (LV12). Qualified on 19 Oct 2026: only under special purpose
   reporting; under general purpose reporting it's profit and loss (LV28).
3. **Accounts:** are the proposed codes and names right? Should livestock be
   a current or non-current asset? **Answered: non-current asset** (1500
   Livestock on hand is a non-current asset). Codes and names not
   discussed; the draft stands. Qualified on 19 Oct 2026: each class is current or non-current (LV27).
4. **Agent account sales (LV7):** one sales document with deductions (the
   draft), or an invoice to the agent plus a bill from them? **Answered:
   one document with deductions.**
5. **NSC mature group:** averaging or FIFO, or let each farm choose?
   **Answered: averaging; and yes, the mature group is rising two and
   older** (LV6, LV11).
6. **Opening position:** a new farm in Tohyee brings last year's closing by
   class and value from its previous workpaper (LV4 and LV6 start this
   way). Is that enough, or do we need the NSC cost layers too?
   **Answered: class, head and value from last year's workpaper** (no
   older NSC cost layers, since the mature group is averaged).
7. **Elections:** record each farm's method by class, with the year
   elected and the evidence (a file), without Tohyee filing anything. Agree?
   **Answered: yes.**

## Livestock, next: account sales, beef steers under NSC, management valuations (LV13-LV20 approved by the owner)

Drafted 11 Oct 2026, after LV1-LV12 were built. These
are the next pieces the owner asked to keep building. Nothing here is built.

### Agent account sales (LV7, built as its own document)

Kōwhai sells 60 cull stock through PGG Wrightson on 10 Mar 2026. The
account sale reads:

| Line | Head | Amount | GST |
| --- | ---: | ---: | ---: |
| Mixed-age cows at 1,100.00 | 50 | 55,000.00 | 8,250.00 |
| Rising two-year heifers at 1,100.00 | 10 | 11,000.00 | 1,650.00 |
| less commission | | (3,300.00) | (495.00) |
| less freight | | (600.00) | (90.00) |
| **Net** | | **62,100.00** | **9,315.00** |

Net to the farmer: 62,100.00 + 9,315.00 = **71,415.00** (as LV7).

- **LV13** Entering it posts one journal, dated 10 Mar 2026:
  - Debits: 1100 (owed by PGG Wrightson) **71,415.00**; 6230 Stock agent
    commission **3,300.00**; 6060 Freight **600.00**; 2100 GST **585.00**.
  - Credits: 4300 Livestock sales **66,000.00**; 2100 GST **9,900.00**.

  It also makes two sale movements: 50 mixed-age cows (55,000.00) and 10
  rising two-year heifers (11,000.00). The agent's payment of 71,415.00
  is then matched to it like an invoice payment.
- **LV14** GST return for March 2026 (invoice basis): Box 5 includes
  **75,900.00** of sales (incl. GST) and Box 11 includes **4,485.00** of
  purchases (3,795.00 + 690.00), as two documents would.
- **LV15** The same account sale (same agent and reference) entered or
  imported again is refused, so the head and GST aren't counted twice.
- **LV16** Voiding it reverses the journal and voids its movements, unless
  the year's valuation is approved (LV9).

### Beef steers and bulls under NSC

IRD's NSC 2026 has a **rising 3-year male non-breeding** cost (251.00) as
well as rising 1 (443.40) and rising 2 (251.00). The built rule (mature =
rising two and older) doesn't fit beef males, so they're refused today.

- **LV17** Draft rule: non-breeding beef males add NSC each year until
  rising three, then join the mature group. Tussock under NSC, 2025-26:
  - Opening rising one-year steers: 30 at 455.90 (2025 NSC) = 13,677.00.
    At the start of the year they become rising two-year steers, valued
    at 30 x (455.90 + 251.00) = **21,207.00** at 30 June 2026.
  - Opening rising two-year steers: 20, last year's value 14,000.00. They
    become rising three-year steers, valued at 14,000.00 + 20 x 251.00 =
    **19,020.00**. Next year they join the mature group at that value.

### Monthly management valuations (stage 5)

Management values per head are the farm's own assumptions, separate from
tax values. Kōwhai uses one value per class for the whole year: mixed-age
cows 2,700.00, rising two-year heifers 2,400.00, rising one-year heifers
1,200.00.

- **LV18** Stock on hand at 31 Aug 2025:
  - 370 cows (300 + 70 aged in) x 2,700.00 = 999,000.00.
  - 75 rising two-year heifers x 2,400.00 = 180,000.00.
  - 80 calves born 15 Aug x 1,200.00 = 96,000.00.
  - Total **1,275,000.00**.
- **LV19** At 30 Nov 2025, after buying 10 cows on 1 Nov: **1,302,000.00**.
  The change of 27,000.00 is all quantity (10 x 2,700.00). The report
  splits each month's change into quantity and price.
- **LV20** Management values never change tax values, elections or an
  approved valuation. Whether they post anything is question 4.

### Questions for the owner

1. **LV13:** does the agent owe the net (1100 receivable, then the
   payment), or does it go straight to the bank when it arrives?
2. **LV13-LV14:** is the agent's account sale the farmer's tax invoice
   for GST (a buyer-created tax invoice), so Tohyee issues no invoice of
   its own?
3. **LV17:** is the draft rule for beef steers and bulls right? Do they
   join the mature group after rising three?
4. **LV18-LV20:** should monthly management valuations be a report only
   to start with, or post an interim journal each month (reversed the next
   month and at year end) so the monthly profit and loss includes them?

Answered (11 Oct 2026):
1. The agent owes the net: a receivable, matched when the payment arrives.
2. Yes, the agent's account sale is the farmer's tax invoice; Tohyee
   issues none of its own.
3. Yes, the beef rule is right as drafted.
4. Report only to start with.

### Built: how LV13-LV20 came out

Tests: `tests/integration/livestock-account-sales.test.ts`,
`livestock-valuation.test.ts` (LV17) and `livestock-management.test.ts`.
.

- **LV13:** the account sale is kept as four linked documents rather than
  one journal, so Tohyee's existing GST return, payments and aged
  receivables work with it unchanged:
  - an approved invoice to the agent for the stock (account 4300, its
    reference "Account sale AS-48213");
  - an approved bill from the agent for the deductions (its number is the
    account sale's);
  - a contra through a clearing account, 1090 Stock agent contra, which is
    always back to zero: a payment of the bill's total on the invoice, and
    the same on the bill.

  The net is the same as LV13's journal: Dr 1100 71,415.00, 6230
  3,300.00, 6060 600.00, 2100 585.00; Cr 4300 66,000.00, 2100 9,900.00.
  The agent then owes 71,415.00 on the invoice. The agent is marked as a
  customer and a supplier.
  - **Numbering:** the invoice takes Tohyee's next invoice number, as
    every invoice does. The agent's account sale number is in its
    reference. Kept as built (13 Oct 2026: "go with what you think"): Tohyee's number keeps the invoice list unbroken, and the
    agent's number in the reference is what matches their document.
- **LV14:** in March 2026, Box 5 includes 75,900.00 and Box 11 includes
  4,485.00, as tested.
- **LV15:** the same agent and number (ignoring case) is refused while
  the first is active.
- **LV16:** voiding is refused while the agent has paid any of the net.
  Otherwise the movements, the contra, the bill and the invoice are each
  voided (reversed), and the number can be entered again.
- **LV17** comes out as drafted (21,207.00 and 19,020.00). Rising
  three-year beef males are in the mature group, which is averaged, so
  the next year shares the group's value by head. IRD's 2026 rising 3-year
  male cost (251.00) is seeded. Dairy steers and bulls under NSC are still
  refused (IRD has no dairy rising 3-year cost).
- **LV18-LV19** come out as drafted:
  - Values per head are set by class from a month.
  - The report gives each month end's head and value, with the change split
    into head (at last month's values) and price.
  - Ageing in June shows as head.
  - The opening is valued at the year's first values.
- **LV20:** the valuation ignores management values; nothing posts.

## Livestock stage 4: deer, goats, pigs and the remaining herd scheme rules (LV21-LV26 approved by the owner 12 Oct 2026)

Drafted 12 Oct 2026. IRD **OS 25/02** (31 March 2025, the 47-page PDF) was
read this time, through a summarising tool rather than line by line. The
paragraph numbers below are from that summary. The points that change what
Tohyee does:

- **Male breeding stock (para 40):** where any livestock of a type are in
  the herd scheme, all its male breeding stock must be in it too. Tohyee
  refuses breeding bulls, rams and stags today; under the herd scheme they
  are simply valued at their NAMV.
- **Purchased young stock under NSC (paras 26-27):** these are at their
  cost. The young stock's closing value blends the farm-bred cost with
  the purchases. Tohyee refuses them today.
- **Herd value ratio (paras 45-52):** a farm may value a whole type at
  0.9, 1.0, 1.1, 1.2 or 1.3 times NAMV. A ratio of 0.3 is available to
  Chatham Islands sheep and beef farmers only. Notice is needed: in the
  first year of the herd scheme, or two years ahead after that.
- **Mixed methods within a type (paras 30 and 40):** a type can be partly
  NSC with its male breeding stock in the herd scheme. An increase in a
  class can use another method (paras 42-44). Tohyee elects one method per
  kind.
- **High-priced livestock (paras 68-71):** an animal that cost at least
  500.00 and at least five times its class's NAMV (in the year bought or
  the year before) is at cost, less a depreciation rate the Commissioner
  sets. It reverts at NAMV once written down or no longer breeding.
- **Pigs (paras 20, 25, 27):** pigs mature at the first balance date after
  birth. NSC has weaner (to 10 weeks) and growing (10-17 weeks) costs, and
  suckling pigs are nil.

Rates used: the 2026 NAMV and NSC already in Tohyee (deer, goats and pigs
were read from IRD's determinations on 11 Oct 2026).

### New kinds

- **LV21** Tohyee adds deer (red, wapiti and elk), deer (other breeds),
  goats (Angora), goats (cashmere or cashgora), goats (dairy) and pigs,
  each with IRD's NAMV classes. Deer and goats age once a year like
  cattle and sheep:
  - rising one-year hinds → rising two-year hinds → mixed-age hinds;
  - rising one-year stags → rising two-year and older stags;
  - rising one-year does → mixed-age does (does over one year for dairy
    goats).

  Pigs don't age once a year: their classes are by age in weeks, so they
  move class by class changes. Suckling pigs aren't counted.

### Deer under the herd scheme, with breeding stags

- **LV22** Tussock's red deer, year to 30 June 2026. Last year's workpaper
  (made up): 200 mixed-age hinds 110,000.00, 60 rising one-year hinds
  16,800.00, 60 rising one-year stags 21,000.00, 4 breeding stags 12,000.00.
  Opening **159,800.00**.
  - At the start of the year, the 60 hinds become rising two-year and the
    60 stags rising two-year and older.
  - 85 hind fawns and 85 stag fawns are born.
  - The 60 older stags are sold for 42,000.00, and 20 cull hinds for
    8,000.00. 5 hinds die.

  Closing at 2026 NAMV:
  - 175 mixed-age hinds x 612.00 = 107,100.00
  - 60 rising two-year hinds x 525.00 = 31,500.00
  - 85 rising one-year hinds x 295.00 = 25,075.00
  - 85 rising one-year stags x 383.00 = 32,555.00
  - 4 breeding stags x 3,370.00 = 13,480.00
  - Total **209,710.00**

  Opening revalued: 200 x 612.00 + 60 x 295.00 + 60 x 383.00 + 4 x
  3,370.00 = **176,560.00**. Revaluation (non-taxable) **16,760.00**.
  Taxable livestock profit: 50,000.00 + 209,710.00 - 176,560.00 =
  **83,150.00**. Journal: Dr 1500 **49,910.00**, Cr 7060 **16,760.00**,
  Cr 5210 **33,150.00**.

### Purchased young stock under NSC

- **LV23** Tussock's sheep under NSC (as OS 25/02 example 1, with 2026
  rates): 1,250 farm-bred ewe lambs kept, plus 500 ewe hoggets bought for
  **30,000.00**. Closing ewe hoggets: 1,250 x 41.40 + 30,000.00 =
  **81,750.00** for 1,750 head (46.71 average). Next year they join the
  mature group at that value plus the rising two-year NSC. A bought young
  animal sold in the year comes out at the average.

### Herd value ratio

- **LV24** Kōwhai (LV4's year), with a herd value ratio of **1.1** for
  dairy cattle from 2026, elected with notice. Values per head: mixed-age
  cows 2,824.00 x 1.1 = 3,106.40; rising two-year heifers 2,857.80; rising
  one-year heifers 1,458.60.
  - Opening revalued: **1,241,361.00**, so the revaluation is
    **251,111.00**.
  - Closing: **1,309,539.00**; change in value **68,178.00**.
  - Taxable livestock profit: 66,000.00 - 24,000.00 + 68,178.00 =
    **110,178.00**.
  - Journal: Dr 1500 **319,289.00**, Cr 7060 **251,111.00**, Cr 5210
    **68,178.00**.

  The ratio is recorded with the election and its evidence (the valuer's
  valuation at 30 April).

### Still refused after stage 4 (with a reason)

- An increase in a class valued by another method (paras 42-44).
- Associated-person transfers and the base number (OS example 2). The
  herd scheme rule for associated purchases is built (LV31). Valuing an
  increase above the base number by another method is still refused: OS
  25/02 doesn't say which method, or how the increase carries forward.
- Long-term bailments.
- Pigs under NSC. (Pigs under the herd scheme: LV30.)
- Dairy steers and bulls under NSC. Still refused: the 1993 NSC
  determination (clause 5) needs an NSC for rising two-year male
  non-breeding dairy cattle, and IRD's yearly NSC determinations don't
  publish one (checked NSC 2023-2026, 13 Nov 2026).
- ~~Purchased bobby calves.~~ Built: LV29.

### Questions for the owner

1. **Mixed methods:** should a kind be allowed to be NSC with its male
   breeding stock in the herd scheme (as OS 25/02 allows), or stay one
   method per kind for now?
2. **Pigs:** herd scheme only for now, with class changes by age entered
   by hand?
3. **High-priced livestock:** IRD sets the depreciation rate, and Tohyee
   doesn't have IRD's rates. Should the accountant type the rate and its
   source on each animal, or leave high-priced livestock out until the
   rates are found?
4. **Herd value ratio:** include the Chatham Islands 0.3 ratio, or leave
   it out?

Answered (12 Oct 2026):
1. Yes, allow a kind under NSC with its male breeding stock in the herd
   scheme (LV26).
2. Leave pigs out for now.
3. High-priced livestock: the accountant types IRD's depreciation rate
   and its source on each animal (LV25).
4. Include the Chatham Islands 0.3 ratio, for sheep and beef only.

LV21-LV24 are approved as written, with pigs left out of LV21.

### Drafted after the answers

- **LV25** High-priced livestock. Tussock buys a beef breeding bull on 1
  Aug 2025 for **30,000.00**.
  - **Qualifies:** at least 500.00, and at least five times the breeding
    bull NAMV. The 2026 NAMV is 5,008.00, so the threshold is 25,040.00.
    The 2025 NAMV isn't in Tohyee: the accountant confirms it, or types
    it in.
  - **Rate:** the accountant records the animal with IRD's depreciation
    rate (say **25%** straight line) and its source.
  - **Values:** at cost in the year bought, then less 25% of cost each
    year after, as OS 25/02 example 6 (2,200.00 → 1,650.00 → 1,100.00 →
    550.00):
    - 30 June 2026: **30,000.00**
    - 30 June 2027: **22,500.00**
    - 30 June 2028: **15,000.00**
  - **Reverting:** once its value is at or below its class's NAMV, or it
    stops breeding, it reverts to the herd scheme at NAMV.
  - **Head counts and journal:** it's counted in breeding bulls, but kept
    out of their herd scheme value. Its fall in value is part of the
    taxable change in value: 2026-27's journal includes Cr 1500 7,500.00
    and Dr 5210 7,500.00.
- **LV26** Mixed methods. Tussock's sheep are under NSC (LV11), with its
  10 breeding rams in the herd scheme (elected with the NSC election).
  - Last year's value: 4,000.00.
  - Opening revalued: 10 x 431.00 = **4,310.00**, a revaluation of
    **310.00** (non-taxable). Closing is the same, 4,310.00.
  - Journal adds: Dr 1500 310.00, Cr 7060 310.00.
  - Without that part of the election, rams under NSC are refused, as
    now.

### Built: how LV21-LV26 came out

Tests: `tests/integration/livestock-stage-4.test.ts`, plus the updated
refusal test in `livestock-valuation.test.ts`..

- **LV21:**
  - Deer (red/wapiti/elk and other breeds) and goats (Angora,
    cashmere/cashgora and dairy) are added with IRD's NAMV classes. Their
    2026 NAMV and NSC are seeded (checked twice).
  - NSC rates are by IRD's kinds: both deer kinds use deer's, and Angora
    and cashmere goats use meat and fibre's.
  - Pigs are left out.
- **LV22** comes out as drafted (closing 209,710.00, revaluation
  16,760.00, taxable 83,150.00, journal 49,910.00 / 16,760.00 / 33,150.00).
  Breeding stags, bulls, rams and bucks under the herd scheme are at NAMV.
- **LV23:**
  - Farm-bred rising one-year stock is at NSC, and bought stock at cost:
    1,250 x 41.40 + 30,000.00 = 81,750.00.
  - Any that left in the year come out at the average.
  - The bought stock needs its amount.
- **LV24** comes out as drafted. The NAMV is multiplied by the ratio and
  rounded to the cent per head (3,106.40, 2,857.80, 1,458.60).
  - The ratio is part of the election: 0.9-1.3, or 0.3 for sheep and beef
    only.
  - A ratio is refused on an NSC election.
- **LV25:**
  - **Recording:** cost, IRD's rate and its source, and last year's NAMV
    when Tohyee doesn't have it. The high-priced test is checked when it's
    recorded.
  - **Values:** the bull is at cost (30,000.00) at 30 June 2026, apart
    from its class, then 22,500.00 at 30 June 2027 (Cr 1500 7,500.00, Dr
    5210 7,500.00).
  - **Leaving:** sold or died (with the movement), or stopped breeding
    (it reverts to its class at NAMV).
  - **Reverting:** an animal at or below its class's NAMV (with any
    ratio) at a year end reverts.
  - **Not supported:** high-priced animals in classes not in the herd
    scheme. (Those bought before livestock's first year: LV25B.)
- **LV26** comes out as drafted. With the NSC election's "male breeding
  stock in the herd scheme", the rams are revalued from 4,000.00 to
  4,310.00 (310.00 non-taxable). Without it, they're refused.

## Livestock and the reporting basis (LV27, LV28, not yet reviewed)

 pointed out that a blanket non-current classification and a free
choice of where the revaluation goes don't fit every reporting basis. The owner
answered "Choose per class" (item 2) and "Tie it to reporting basis" (item
3). The tax workings (herd scheme, NSC, the trading statement and the
workpaper) don't change.

- **LV27 Current or non-current, per class** (NZ IAS 1 para 66: assets held for sale in the normal operating cycle are current). In
  Livestock settings each class is current (held for sale) or
  non-current; unless chosen, non-current, as before. Making a class
  current the first time makes **1490 Livestock on hand (current)** (a
  current asset). Kōwhai Dairies (LV4) sells its rising one-year heifers
  each year, so it makes that class current before approving the 31 May
  2026 valuation. The journal is LV4's (Dr 1500 200,240.00, Cr 7060
  138,260.00, Cr 5210 61,980.00) plus Dr **1490 106,080.00** / Cr **1500
  106,080.00**, "Livestock held for sale (current)": the rising one-year
  heifers' closing value. After it, 1500 is **1,084,410.00** and 1490
  **106,080.00**, together LV4's 1,190,490.00.
  - Each later valuation moves the current classes' closing value less
    what 1490 already holds (back to 1500 if it fell). High-priced animals
    go with their class.
  - Changing a class applies from the next valuation approved; approved
    years aren't re-posted. If Kōwhai makes the heifers non-current again
    and replaces the 2026 valuation (LV9), the replacement has LV4's three
    lines and nothing goes to 1490.
  - The ledger check (LV4) is across 1500 and 1490 together. 1490 has to
    be a current asset account, and 1500 can't be one.
- **LV28 The reporting basis**. A livestock setting:
  **special purpose** (tax basis; the default) or **general purpose** (NZ
  IFRS or PBE Standards).
  - **Special purpose:** where the herd scheme revaluation goes is the
    farm's choice (LV12), stated as its policy in the draft financial
    statements' livestock note: "The herd scheme revaluation of opening
    stock is taken to the herd scheme revaluation reserve in equity" (or
    "is shown in profit and loss as a separate, non-taxable item"), and
    "All livestock is shown as a non-current asset" (or, with current
    classes, that stock held for sale is current and stock kept
    non-current).
  - **General purpose:** NZ IAS 41 para 26 puts changes in the value of
    biological assets through profit or loss, so the reserve is refused
    ("Under general purpose reporting (NZ IFRS or PBE Standards) changes in
    livestock values go through profit or loss (NZ IAS 41 para 26), so the
    herd scheme revaluation can't go to a reserve. Choose profit and
    loss."), both when choosing the basis with the reserve set and when
    choosing the reserve. Choosing general purpose on the screen sets
    profit and loss with it.
  - The herd scheme and NSC values are tax values, not NZ IAS 41's fair
    value less costs to sell. Under general purpose the valuation says so
    (a notice, not a problem): the accountant adjusts for the difference.
    Tohyee doesn't work out fair value. Kōwhai's 2026 valuation can still
    be approved, with LV4's journal.

Test: `tests/integration/livestock-reporting.test.ts`.

## Livestock: a high-priced animal bought before the first year (LV25B; built by Claude 13 Nov 2026 from IRD OS 25/02 paras 68-71, the details are Claude's, not yet reviewed)

, . Made-up farm: livestock starts 1 July 2025 (30 June
balance date). The farm bought the bull Te Mana on 1 Aug 2023 for
**30,000.00**; the accountant's IRD rate is 25% straight line.

- **Openings:** mature cows 100 head, 200,000.00; breeding bulls **1 head,
  0.00** (the bull's head is counted in its class; his value isn't). The
  opening journal is 200,000.00 + 22,500.00 = **222,500.00**.
- **Recording:** Te Mana is recorded with his cost, rate and its source.
  The high-priced test isn't run again, because he was tested on an
  earlier return, and last year's NAMV isn't asked for.
- **Opening value:** cost in 2023-24 (30,000.00 at 30 June 2024), less 25%
  of cost for 2024-25: **22,500.00** at 30 June 2025.
- **2025-26:** closing **15,000.00**, apart from his class. The cows'
  revaluation to NAMV (2,376.00 a head) is **37,600.00**, not taxable;
  the taxable change is the bull's **-7,500.00**. Closing value
  237,600.00 + 15,000.00 = **252,600.00**.
- **Refused:** a bull bought in 2020-21 (worth nothing by 30 June 2025 at
  25%, so already back in his class); a typed NAMV for one carried in; and
  adding one once any year is approved, because it changes the first
  year's opening.

## Livestock: purchased bobby calves under NSC (LV29; built by Claude 13 Nov 2026 from IRD's NSC determinations, the details are Claude's, not yet reviewed)

, . The formula is clause 3 of the National Standard Costs
for Livestock Determination 1993 (TIB Vol 5 No 2 appendix): rising one-year
stock is valued at ((a + b - c) x d) + e + (f x g), shared over a + b, where
f is the bobby calves bought in the year and g is IRD's NSC for acquired
bobby calves. Clause 2: bobby calves are bred from a dairy dam, bought for
rearing, not weaned off milk when bought, and not bought at foot with the
dam. The NSC 2026 determination sets g at **282.50** (listed under dairy
cattle; clause 3 applies it to beef or dairy cattle).

Made-up farm: Kōwhai, as LV6 (dairy, NSC, 31 May balance date), and on 1
Sep 2025 it buys **20 bobby heifer calves for 2,400.00**, marked "Bobby
calves" on the purchase.

- **Rising one-year heifers:** 80 farm-bred x 788.90 = 63,112.00, plus the
  bought calves' cost 2,400.00, plus 20 x 282.50 = 5,650.00: **71,162.00**
  for 100 head.
- **Totals:** closing value **551,494.50** (LV6's 543,444.50 + 8,050.00);
  change in value 57,974.50; taxable profit **97,574.50**, LV6's plus the
  bobby calves' NSC of 5,650.00 (their cost is both a purchase and in
  closing stock).
- **Refused:** "Bobby calves" on a sale, on anything but beef or dairy
  cattle, or into a class that isn't rising one-year; and the valuation, if
  the year has no bobby calf NSC.
- **Deaths:** since 13 Nov 2026 Tohyee follows clause 3 exactly (LV32).

## Livestock: pigs under the herd scheme (LV30; built by Claude 13 Nov 2026 from IRD's NAMV 2026 and OS 25/02, the details are Claude's, not yet reviewed)

, . The classes are NAMV 2026's, with its figures:
breeding sows less than one year **314.00**, over one year **395.00**,
breeding boars **423.00**, weaners less than 10 weeks (not sucklings)
**149.00**, growing pigs 10 to 17 weeks **287.00**, over 17 weeks **369.00**.
Sucklings are valued at nil (OS 25/02 para 25), so piglets are recorded when
weaned. The classes go by weeks of age, so nothing ages at balance date:
pigs move class with a class change.

Made-up farm: 30 June balance date, livestock from 1 July 2025, opening 20
sows over one year at **7,600.00** (380.00 each).

- **Movements:** 150 weaned (births into weaners), 5 weaners die, 100
  weaners move to growing pigs 10-17 weeks, 60 of those sold for 18,000.00.
- **Closing:** weaners 45 x 149.00 = 6,705.00; growing pigs 40 x 287.00 =
  11,480.00; sows 20 x 395.00 = 7,900.00. Total **26,085.00**.
- **Herd scheme:** the opening sows are revalued from 7,600.00 to 7,900.00:
  **300.00**, not taxable. Change in value 18,185.00; taxable profit
  18,185.00 + sales 18,000.00 = **36,185.00**.
- **Refused:** births into any class but weaners; an NSC election for pigs
  (pigs' NSC has its own formulas, not built).
- **Stock units:** the stock-unit table has no pig rows, so pigs default
  to 0. A farm can set its own.

## Livestock: bought from an associated person (LV31; built by Claude 13 Nov 2026 from OS 25/02 paras 54-58 and s EC 4B, the details are Claude's, not yet reviewed)

, . Made-up farm: dairy, 31 May balance date, 300 mixed-age
cows at the start. On 1 Oct 2025 the farmer buys 60 cows from their father
for 150,000.00, outside the ordinary course of the father's business. The
father valued them under the herd scheme, and no exception applies.

- **Recording:** the purchase is marked "From an associated person who used
  the herd scheme". Only a purchase can be.
- **Under NSC:** the valuation is refused. The 60 cows must stay in the herd
  scheme (s EC 4B), so the herd scheme has to be elected for dairy cattle.
- **Under the herd scheme:** valued as usual: 360 cows x 2,824.00 =
  **1,016,640.00**.
- **Not built:** OS 25/02's base number (Example 2: 350 + 60 = 410 against
  450) lets the increase above it be valued another way, but doesn't say
  which method or how it carries forward. Tohyee values the whole class
  under the herd scheme. Long-term bailments aren't built either: a bailor
  must use the herd scheme (para 100), but OS 25/02 doesn't say how the
  bailee accounts.

## Livestock: rising one-year stock under NSC by IRD's formula (LV32; changed by Claude 13 Nov 2026 at the owner's word "follow the IRD", the details are Claude's, not yet reviewed)

. Until now Tohyee valued rising one-year stock under NSC as
farm-bred at NSC plus bought at cost, and took any that left out at the
average (LV23). Clause 3 of the 1993 NSC determination instead averages
((a + b - c) x d) + e + (f x g) over a + b, where a is on hand, b sold, c
bought, d the NSC, e what the bought cost, and f x g the bobby calf NSC.
If a + b - c is negative, the average is (e + f x g) / c. So those that die
carry no NSC. The two ways agree unless a class has both bought stock and
deaths. Dairy calves sold as bobby calves are left out of b, and the sale
can be marked "Bobby calves".

Made-up farm: Kōwhai, as LV6. In the year it also buys 20 rising one-year
heifers for 2,400.00; 5 die and 10 are sold. 30 bull calves are born and
all 30 sold as bobby calves.

- **Heifers:** a 85, b 10, c 20. (85 + 10 - 20) x 788.90 + 2,400.00 =
  61,567.50, over 95, for 85 head: **55,086.71**. (LV23's way gave
  65,512.00 x 85 / 100 = 55,685.20.)
- **Bull calves:** none left, and the bobby calf sale isn't in b: nothing.
- LV6, LV11, LV23 and LV29 come out the same as before: none has bought
  stock and deaths together.
