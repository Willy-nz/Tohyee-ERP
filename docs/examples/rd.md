# Worked examples: R&D Tax Incentive

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

## R&D Tax Incentive (examples not yet approved by the owner)

Stage R1 of the RDTI plan in : what Tohyee should
**record** and **report** for New Zealand's Research and Development Tax
Incentive, written so the owner can approve it before anything is built (R2: the
activity register and tagging; R3: the claim report). **Nothing in this
section was built in R1.** Stage R2 (the register, approvals, tagging and
asset usage) is now built and tested: RD1-RD3, RD8, RD9, RD11-RD13 and
RD21-RD23 in `tests/integration/rd.test.ts` (and RD21-RD22's flag on screen in
`tests/unit/rd-screens.test.ts`), RD7's hook (an allocation line naming an
activity) there too. Stage R3 (the claim report) is built on its branch:
RD3's credit rule, RD4, RD7, RD10, RD16-RD20 and RD23-RD27, plus the new
examples RD28-RD42 at the end of this section, which say how R3 does payroll
without timesheets, overhead rules, the overseas limit across categories,
feedstock and commercial production, deadlines and exports. Timesheets came
with payroll P9 (TS1-TS11 in "Timesheets" below; RD5's split on P3's
figures is TS7); RD6's spreading of leave and RD22's reallocation still
aren't built; grants (RD15) are
tagged ineligible as in R2; feedstock values (RD14) aren't supported yet.
The examples are still waiting for the owner. Every rule below cites
where it comes from. The rule for each of them: never overstate a claim.

What Tohyee will and won't do:

- It **records** R&D activities, which costs and hours belong to them, and
  who entered each record and when, and it **adds up** the figures the
  supplementary return asks for.
- It **doesn't decide** whether work is R&D. IRD decides that when it
  approves activities (IR1240 p 19, p 108), and Tohyee never says an
  activity "qualifies".
- It **doesn't file** anything with IRD: the general approval application
  and the supplementary return are filed in myIR (IR1240 p 103-104).

### Sources (all read 1 October 2026)

- IRD, **Research and Development Tax Incentive: Guidance, IR1240, April
  2026** (141 pages, "What's new December 2025"):
  <https://www.ird.govt.nz/-/media/project/ir/home/documents/forms-and-guides/ir1200---ir1299/ir1240/ir1240.pdf>.
  The link in the task described an April 2025 version; on 1 Oct 2026 the
  same address serves the April 2026 version, which is the one cited
  throughout as "IR1240 p N" (the page number printed on the page).
- IRD, **Research and development supplementary return guide, IR1060,
  November 2022**:
  <https://www.ird.govt.nz/-/media/project/ir/home/documents/forms-and-guides/ir1000---ir1099/ir1060/ir1060-2022.pdf>.
- IRD web pages under <https://www.ird.govt.nz/research-and-development>:
  "Research and development tax incentive" (updated 9 Apr 2026), "R&D tax
  incentive due dates"
  (`.../tax-incentive/research-and-development-tax-incentive-due-dates`,
  updated 1 Apr 2026), "Claiming the R&D tax incentive"
  (`.../tax-incentive/claiming`, updated 13 Apr 2026), "R&D supplementary
  return" (`.../claiming/supplementary-return`, updated 30 Apr 2021) and
  "About R&D tax incentive credits" (updated 9 Apr 2026).
- **Income Tax Act 2007**, subpart LY (sections LY 1-LY 9) and section DI 5,
  consolidation as at 7 May 2026; **Tax Administration Act 1994**, sections
  33E, 68CB and 68CC, consolidation as at 1 May 2026. legislation.govt.nz
  returned an empty response (HTTP 202) to every request from the agent's
  sandbox on 1 Oct 2026, so the Acts were read from the GitHub mirror
  [jonnonz1/nz-statute-book](https://github.com/jonnonz1/nz-statute-book),
  which is **not** an official copy. Its Schedule 21B is empty, so Schedule
  21B clauses are cited through IR1240. Check the cited sections on
  legislation.govt.nz before R2 is built.
- The amending Acts named under "What changed in 2025 and 2026" below, from
  the same mirror.

Short forms: "LY 4(1)" is a section of the Income Tax Act 2007; "TAA 68CB" a
section of the Tax Administration Act 1994; "Sch 21B A cl 2" and "Sch 21B B
cl 11" are clauses of Part A (eligible) and Part B (ineligible) of Schedule
21B of the Income Tax Act 2007.

### What changed in 2025 and 2026, and which income years it applies to

- **General approval due date.** For a 31 March balance date it moved from
  the 7th day of the 2nd month after the income year (**7 May**) to the
  last day of the 3rd month (**30 June**) (TAA 68CB(2B), as amended by the
  Taxation (Annual Rates for 2024–25, Emergency Response, and Remedial
  Measures) Act 2025 s 173, in force 1 April 2025 under its s 2(34)). IRD's
  due dates page shows "Before 1 April 2025: 7 May / From 1 April 2025: 30
  June", and IR1240 p 19 and p 119 use 30 June (p 119's example for the
  2024-25 year: "prior to 30 June 2025"). So 30 June applies to the
  **2024-25 income year and later**; earlier years are closed and Tohyee
  doesn't need the old date.
- **Restructured, same deadlines.** The Taxation (Annual Rates for 2025–26,
  Compliance Simplification, and Remedial Measures) Act 2026 s 196 rewrote
  parts of TAA 68CB from 1 April 2026; the deadlines used below are the same
  before and after.
- **Investment boost (DI 5).** The Taxation (Budget Measures) Act 2025 s 15
  (in force 22 May 2025, s 2(2)) changed Sch 21B A cl 1 to "depreciation
  loss and amounts deductible under section DI 5", so the new 20% investment
  deduction on assets available for use from 22 May 2025 can be eligible
  R&D expenditure to the extent the asset is used for R&D, from the
  **2025-26 income year** for 31 March balance dates. IR1240 April 2026 doesn't
  mention DI 5 anywhere. Tohyee doesn't calculate DI 5: the deduction is
  entered per asset with its tax depreciation and counts as depreciation
  (RD11, not yet checked against the Act on legislation.govt.nz).
- Nothing found changes the 15% rate, the $50,000 minimum, the $120 million
  maximum or the 10% overseas limit; they're as in LY 4 and LY 7 (consolidation
  as at 7 May 2026) and IR1240 April 2026. IRD's "Research and development tax
  incentive" page (9 Apr 2026) says the same.

### The example company

**Kea Sensors Ltd**: a company, GST registered, 31 March balance date. The
examples are for its **2026-27 income year** (1 Apr 2026 - 31 Mar 2027)
unless they say otherwise. Its R&D project is "Low-power soil sensor", run
by two employees, **Hana** and **Ben**. The owner is the owner, Sam the
bookkeeper. All amounts are NZD, excluding GST.

### The R&D activity register

An **R&D activity** is a record in its own register (not a tracking
category value, because it needs links, approvals and a place). It has:

- a **project**: IRD's grouping of related core and supporting activities,
  which is the level the supplementary return asks for expenditure (IR1240
  p 104, p 109);
- a **name** and the **descriptions IRD asks for** in the general approval
  application: purpose and uncertainty, why it couldn't be resolved from
  publicly available knowledge, the systematic approach, and for supporting
  activities why they were required for the core activity (IR1240 p 104);
- its **type**: **core** (an activity using a systematic approach to
  resolve scientific or technological uncertainty, performed in New
  Zealand; LY 2(1); IR1240 p 11) or **supporting** (only or main purpose of
  supporting a core activity, and required for and integral to it; LY 2(3);
  IR1240 p 12, p 37-39). A supporting activity is **linked to the core
  activity or activities** it supports (one supporting activity may support several);
- **where it's performed**: New Zealand, or overseas. Only supporting
  activities can be overseas, and an overseas supporting activity is its
  own activity linked to a core activity (LY 2(1)(c); IR1240 p 12,
  p 69-70);
- its **approval**: the kind (general approval, or criteria and
  methodologies approval for significant performers, TAA 68CB and 68CC;
  IR1240 p 19, p 108, p 113), the reference IRD gives, the date of IRD's
  letter, the **income years** it covers (general approval can cover the
  activities for up to 3 years, TAA 68CB(2); IR1240 p 108), and the letter
  attached as a file. The letter is **required**: approval details can't be
  saved without it.

- **RD1** Register core activity **C1** "Prototype and field-test a
  low-power soil-moisture sensor": project "Low-power soil sensor", core,
  performed in New Zealand. Registering an activity posts nothing and
  changes no amount. Hana can tag time to C1 from the day it's registered,
  with a warning while no approval is entered (RD3).
- **RD2** Register supporting activity **S1** "Literature and patent search
  for low-power sensing" (New Zealand), linked to C1, and **S2** "Sensor
  calibration at Calibra Labs, Australia" (overseas), linked to C1.
  Refused: a **core** activity performed overseas ("Core R&D must be
  performed in New Zealand"; LY 2(1)(c)); a supporting activity with **no
  core activity**; a supporting activity linked to **another supporting
  activity**. S1 could also be linked to a second core activity C2 if the
  search served both; each cost line is still tagged to one
  activity, so S1's costs are counted once.
- **RD3** Approval: on 20 May 2027 the owner enters "General approval", IRD's
  reference, the letter dated 18 May 2027, years **2026-27 to 2028-29**, and
  attaches the letter, for C1, S1 and S2. Without the letter attached the
  approval isn't saved. The register shows the reference as
  "entered by the owner on 20 May 2027 from IRD's letter; not checked with IRD"
  (Tohyee can't check it). Tagging costs to C1, S1 and S2 before then is
  allowed, with the warning "no approval entered for 2026-27" on each tag
 . The claim report gives credit only for activities with an
  approval covering the year: until one covering 2026-27 is entered, it
  lists C1, S1 and S2 as "no approval entered for 2026-27" and their costs
  earn no credit; after 30 June 2027 (the deadline, RD24) it adds
  "claimable only if general approval was applied for by 30 June 2027"
  (TAA 68CB(2B); IR1240 p 19: without that, "you will not be able to claim
  R&D tax credits for that year").
- **RD4** Supporting work in another year: S1's search started in
  **March 2026** (the 2025-26 year, before C1's work began in April), and 600.00 of Hana's
  pay was tagged to S1 then. Supporting activity done in the income year
  before a core activity can be claimed in the core activity's year
  (LY 5(1)(ab)(i); IR1240 p 118-119) if the general approval covers it
  (TAA 68CB(2)). So the 2025-26 report shows the 600.00 as "supporting
  activity before its core activity: claim with 2026-27", and the 2026-27
  report includes it. If no core activity happens, it can't be claimed: a
  year with only supporting activities claims nothing (IR1240 p 38).
  Supporting work done in the year **after** the core activity's year is
  claimed in the core activity's year by varying the approval (LY
  5(1)(ab)(ii); TAA 68CB(7B); IR1240 p 119), see RD24.
- Changing an activity's descriptions, type or place keeps the old version
  in its history (who, when). A **material change** to an approved activity
  needs a variation from IRD (TAA 68CB(3B), (7); IR1240 p 109-112), so
  Tohyee shows "changed since approval was entered" on the activity and in
  the claim report, and the supplementary return's "no material change"
  declaration (RD27) can't be prefilled as "no change".

### Tagging costs to activities

A **tag** links a posted cost line to an activity, with a **share** (a % or
hours), a **category** (below) and, when it's not eligible, an **ineligible
reason** (next part). Like tracking categories, tags **never change an
amount, an account or a GST box** and post nothing; posted journals stay as
they are.

- **The amount is always excluding GST.** The R&D figure is the line's
  amount as posted to its expense (or asset) account; the GST posted to the
  GST account is never part of it (LY 1(6) applies the GST rule in DB 2;
  IR1240 p 75: "the amount of your GST input credit claimed must be deducted").
  When an organisation isn't GST registered, or a line has no GST, the
  whole amount is the cost (IR1240 p 75 only removes GST "if you are GST
  registered").
- **Categories** are the supplementary return's (IR1240 p 104; IR1060):
  **employee related costs**, **materials, consumables and overheads**,
  **R&D tax depreciation**, **contract expenditure**, and **approved
  research provider** (kept separate and counted once). The types of
  eligible expenditure are in Sch 21B A cl 1-3 (IR1240 p 15, p 62-64).
- **Flags** the return asks about (IR1240 p 105): **overseas**,
  **commercial production**, **internal software development** and
  **feedstock**.
- **Expenditure counts when it's incurred**: when Kea is definitively
  committed to it and it can be reliably estimated (IR1240 p 15). Tohyee
  uses the posting date of the bill, expense claim, pay run or depreciation.
- **Apportionment** must use an appropriate, documented method with an
  audit trail (IR1240 p 15, p 63, p 100, p 102). IR1240 p 15 lists time %,
  floor area, days or units of usage, volume, unit sales, dollar value and
  activity-based costing.
- Per-employee figures (RD5-RD7) are payroll details, so only people with
  payroll access  see them; everyone else sees employee
  related costs per activity as totals.

**Employee costs** (Sch 21B A cl 3; IR1240 p 63-64). Eligible pay includes
salary and wages including allowances, bonuses, employee share schemes,
recruitment and relocation, overtime, holiday pay, long-service pay and
superannuation contributions (IR1240 p 63), but only the share for time on
R&D (IR1240 p 64). Unpaid time can't be claimed (IR1240 p 64). Only the
costs IRD lists count: **ACC levies, FBT and other employer
costs are left out** and are never tagged as employee related costs. Tohyee's
pay runs (P3) post each employee's cost split by their default allocation
(P1b) unless timesheets (P9) cover the hours; R&D uses the **posted pay run's
tags**, never a payroll calculation of its own.

- **RD5** Timesheet split. Hana's fortnightly pay run to 12 Jul 2026 posts
  gross salary **2,400.00** and employer KiwiSaver contribution **72.00**
  (as the pay run posts them): cost **2,472.00**. Her approved timesheet has
  80 hours: **48 h C1**, **4 h S1**, **28 h** other work.
  - C1: 2,472.00 × 48 / 80 = **1,483.20**
  - S1: 2,472.00 × 4 / 80 = **123.60**
  - not R&D: 2,472.00 − 1,483.20 − 123.60 = **865.20**

  Each R&D share is rounded **down** to the cent and the remainder goes to
  non-R&D, so the parts add up to the pay and R&D is never overstated
 . Here the shares are exact. Had the same pay covered 77 hours
  (48 h C1, 4 h S1, 25 h other):
  - C1: 2,472.00 × 48 / 77 = 1,540.987… → **1,540.98**
  - S1: 2,472.00 × 4 / 77 = 128.415… → **128.41**
  - not R&D: 2,472.00 − 1,540.98 − 128.41 = **802.61**

  An ACC levy invoice paid for Hana isn't part of the 2,472.00 and isn't
  tagged. Across the year's 26 pays her timesheets give
  **C1 36,500.00** and **S1 1,300.00**.
- **RD6** Leave and training (IR1240 p 64, Zach). Ben's cost for the year
  is **39,000.00**: 23 weeks on C1, 2 weeks on a project management course
  for all his work, 4 weeks annual leave and 23 weeks other work. Time that
  relates to both R&D and other work is taken out first: R&D share 23 / 46
  = 50%; then 50% of the course (1 week) and leave (2 weeks) count, so
  (23 + 1 + 2) / 52 = 26 / 52 = 50% and **C1 gets 39,000.00 × 50% =
  19,500.00**. Tohyee spreads leave and training over the year this way, not
  per pay: worked per pay, leave in a fortnight with no R&D
  would count nothing and the answer would depend on when the leave was
  taken.
- **RD7** No timesheet (a variation; in Kea's totals every pay has a
  timesheet). If Hana's 1 Mar 2027 pay has no timesheet, P3 splits it by her
  default allocation (say 60% C1, set by the owner on 1 Apr 2026): C1 2,472.00 ×
  60% = 1,483.20. A default split counts only when it's **100% R&D**
 , so the report lists the 1,483.20 under "default split, no
  time record" and leaves it **out of the total**; the owner can see it but it
  earns no credit. An employee on R&D full time whose default allocation is
  100% C1 does count without a timesheet (IR1240 p 100 accepts monthly
  records for staff on R&D full time).

**Goods and services, including overheads** (Sch 21B A cl 2; IR1240 p 63).

- **RD8** Bill from Sensor Parts Ltd, 20 Jul 2026: "Capacitive sensor
  components for prototypes" **4,000.00 + GST 600.00 = 4,600.00**, to an
  expense account. Tagged 100% C1, materials, consumables and overheads:
  **4,000.00** counts; the 600.00 GST never does. If Kea weren't GST
  registered the line would post 4,600.00 and 4,600.00 would count.
  Tohyee deducts the GST it actually posted for the line (rounded per line, as on
  invoices and bills); IR1240 p 75's example deducts 1,304.34 from 10,000.00 where Tohyee
  would post 1,304.35, so its figure would be 8,695.65 rather than
  IRD's 8,695.66.

  Goods not used by the end of the year aren't eligible for that year
  (IR1240 p 63). Had **1,000.00** of these components still
  been unused on 31 Mar 2027 (Hana marks the tag "not used by year end",
  stamped with who and when), only 4,000.00 − 1,000.00 = 3,000.00 would
  count for 2026-27, and the report would list the 1,000.00 to be tagged in
  the year they're used. (Not in Kea's totals: all were used.)
- **RD9** Expense claim: Hana's receipt of 5 Aug 2026 from Garden Centre
  (GST number 111-222-333, needed over $200, EC13), "Potting mix and pots
  for soil trials", **230.00 including GST** with the GST tax code:
  posts 200.00 to expense and 30.00 GST. Tagged C1: **200.00** counts.
  (Not part of the example: the claim's journal can't be corrected in the
  ledger (EC12; since  the API refuses it too). Voiding the claim makes
  the receipt's tag stop counting, listed as voided or reversed, so the
  200.00 is never counted twice.)
- **RD10** Overheads by floor area (IR1240 p 15, p 63). Rent is **4,000.00
  + GST** a month for 200 m²; the lab is 30 m² and used only for R&D. Tohyee
  has one overhead rule, **"% of an account"**, and its **basis is
  required**, chosen from IR1240 p 15's list (time, floor area, usage,
  volume, unit sales, dollar value, activity-based costing), with the
  calculation attached. The owner sets the rule on the rent
  account: **15% to C1 from 1 Apr 2026, basis floor area, 30 m² of 200 m²**,
  with the floor plan attached. A rule with no basis or no attachment isn't
  saved. Each rent line dated in the period gets the tag: 4,000.00 × 15% =
  **600.00 a month**, 600.00 × 12 = **7,200.00 for the year**. The rule shows
  who set it and when; changing it starts a new period and keeps the old
  one (RD23).

So C1's materials, consumables and overheads are 4,000.00 + 200.00 +
7,200.00 = **11,400.00**.

**Depreciation** (Sch 21B A cl 1; IR1240 p 62).

- **RD11** Oscilloscope **FA-0007**, bought on a bill on 1 Apr 2026 for
  **6,000.00 + GST**. The bill line is **capital** and isn't eligible (Sch
  21B B cl 2; IR1240 p 76): it can only be tagged C1 as "ineligible:
  acquiring depreciable property". R&D uses **tax depreciation, entered per
  asset for the year**, never the book depreciation Tohyee's fixed assets
  post (Tohyee has no IRD rates, see the fixed asset examples).
  Its 2026-27 book depreciation of **1,500.00** (the rate Kea typed for the
  asset type) is ignored. For FA-0007's 2026-27 year Kea enters, from its
  tax workings:
  - Investment Boost (DI 5): 20% × 6,000.00 = **1,200.00**, which counts as
    depreciation (checked against schedule 21B part A cl 1 on 1 Oct 2026);
  - tax depreciation: **1,200.00** (say 25% diminishing value on the
    6,000.00 − 1,200.00 = 4,800.00 left after the boost; Tohyee doesn't
    check the rate);
  - total 1,200.00 + 1,200.00 = **2,400.00**, stamped with who entered it
    and when.

  Kea keeps a **usage log**: 300 hours on C1 and 600 hours on other work;
  idle time doesn't count (IR1240 p 62: share of use, not availability). C1
  gets 2,400.00 × 300 / (300 + 600) = 2,400.00 × 300 / 900 = **800.00**,
  category R&D tax depreciation. (Using book depreciation would have given
  1,500.00 × 300 / 900 = 500.00.)

**Contracts** (LY 6; IR1240 p 68-69).

- **RD12** NZ contractor: Soil Lab NZ Ltd (not associated) analyses C1's
  field samples, bill **3,100.00 + GST**. Eligible contract expenditure is
  the contract amount less the contractor's own ineligible expenditure (LY
  6; IR1240 p 68-69). Soil Lab's statement (attached) says none of its
  costs are ineligible, so **3,100.00** counts. Had it said 400.00 of its
  costs were ineligible, 2,700.00 would count. For an associated contractor
  the lesser of what's paid and the contractor's costs counts (IR1240
  p 69).
- **RD13** Overseas: Calibra Labs Pty Ltd, Australia, bill
  **AUD 8,100.00**, no GST, posted at the bill's rate (1 NZD = 0.90 AUD) as
  **9,000.00**. Tagged S2, contract expenditure, overseas: foreign R&D
  expenditure, limited in RD18. Goods bought overseas and used in New
  Zealand aren't foreign (IR1240 p 70, p 96); payments for work done in New
  Zealand by a non-resident are foreign R&D expenditure (LY 7(1); IR1240
  p 70), so contacts and employees need a "non-resident" flag. Foreign
  currency is counted at the **bill's rate**, and realised exchange gains
  and losses are left out: Kea pays the bill on 15 Aug 2026 at
  1 NZD = 0.88 AUD, so the payment is AUD 8,100.00 ÷ 0.88 = 9,204.545… =
  **9,204.55** and the realised exchange loss is 9,204.55 − 9,000.00 =
  **204.55**. The loss isn't tagged; S2 stays at **9,000.00**.

### Eligible and ineligible expenditure

A cost line tagged to an activity is either **eligible** in one of the
categories above or **ineligible** with a reason. Ineligible tags are kept
because IR1060's evaluation section asks for "ineligible expenditure on R&D",
and so the owner can see what was left out. The reasons are Schedule 21B Part B
(IR1240 p 16, p 74-84) plus the rules in LY 5:

| Reason | Source | Kea example or how Tohyee handles it |
| --- | --- | --- |
| GST input tax | LY 1(6); IR1240 p 75 | Never in the amount (RD8). |
| Someone else's eligible expenditure | LY 5(3); IR1240 p 74 | A cost recharged to Kea that another claimant claims. |
| Over the $120 million maximum | Sch 21B B cl 1; LY 4(3); IR1240 p 72-73, p 76 | RD16. |
| Under the $50,000 minimum (not an approved research provider) | Sch 21B B cl 24; LY 4(1); IR1240 p 72, p 76 | RD17-RD19. |
| Acquiring depreciable property | Sch 21B B cl 2; IR1240 p 76 | Oscilloscope 6,000.00 (RD11). IR1240 p 76: depreciable property costing more than $1,000. |
| Cost of depreciable tangible property (except prototypes used solely for R&D) | Sch 21B B cl 3; IR1240 p 76-77 | |
| Depreciation where the cost was already eligible; pooled property; loss on sale below adjusted tax value | Sch 21B B cl 4-6; IR1240 p 77-78 | |
| Associates: depreciation, profit margins, leases above market | Sch 21B B cl 7-9; IR1240 p 78 | |
| Mining | Sch 21B B cl 3B; IR1240 p 79 | |
| Acquiring land (rent is eligible) | Sch 21B B cl 10; IR1240 p 79 | Kea's rent is eligible (RD10). |
| Interest and financing | Sch 21B B cl 11-12; IR1240 p 79 | Interest on Kea's bank loan for the project, **1,200.00**. |
| Working out the entitlement | Sch 21B B cl 13; IR1240 p 79 | Accountant's fee to prepare the claim, **1,800.00 + GST**. |
| Corporate governance | Sch 21B B cl 13B; IR1240 p 79 | Board meeting costs. |
| Intangible property other than software (e.g. royalties) | Sch 21B B cl 14; IR1240 p 80 | A patent licence fee. |
| Bespoke software; internal software development over $25 million | Sch 21B B cl 15-16; IR1240 p 80, p 85 | |
| Above market value; gifts; ineligible technology | Sch 21B B cl 17-19; IR1240 p 80-82 | Vouchers given to trial participants can be eligible (IR1240 p 82). |
| Commercialisation | Sch 21B B cl 20; IR1240 p 79 | After C1 ends, a trade show stand to sell the sensor. |
| Decommissioning; remediating land | Sch 21B B cl 20B-20C; IR1240 p 80 | |
| Government and local authority grants (including co-funding) | Sch 21B B cl 21; IR1240 p 82-84 | RD15. |
| Feedstock, to the extent of the output's value | Sch 21B B cl 22; IR1240 p 81-82 | RD14. |
| Expenditure that gets a foreign R&D tax credit | Sch 21B B cl 23; IR1240 p 84 | |
| Overseas expenditure over the 10% limit | LY 7; IR1240 p 69-71 | 866.67 of S2 (RD16). |
| In commercial production, other than employee and additional costs | LY 5(1)(c); IR1240 p 64-68 | Not supported yet (Tohyee can't judge "additional"). |
| Goods not used, or services not performed, by the end of the year | IR1240 p 63 | Ineligible for that year; listed to be tagged in the year they're used (RD8). |
| Unpaid time | IR1240 p 64 | Not a cost in Tohyee, so never tagged. |
| Realised exchange gains and losses | | Not tagged; foreign lines count at the bill's rate (RD13). |

ACC levies, FBT and other employer costs IRD doesn't list aren't tagged at
all, so they aren't in this list either.

So Kea's ineligible amounts tagged to C1 in 2026-27 are 6,000.00 +
1,200.00 + 1,800.00 = **9,000.00**, plus 866.67 of S2 over the overseas
limit.

- **RD14** Feedstock (a different year, not in Kea's totals). Inputs
  transformed in a trial batch cost **2,500.00** (components 2,000.00 and
  the trial's electricity 500.00); the 20 trial sensors are sold to Harbour Farms on an
  invoice for **1,000.00 + GST**. Eligible feedstock inputs are reduced by
  the output's value: 2,500.00 − 1,000.00 = **1,500.00**; staff and
  depreciation aren't feedstock inputs and aren't reduced (IR1240
  p 81-82). Unsold output is valued at its market value at the end of the
  income year (IR1240 p 81), which Tohyee can't work out: the report asks for it (with who
  entered it and when) and shows the worksheet IR1240 p 102 asks for.
- **RD15** Grant (a different year): a 10,000.00 government grant pays
  for part of Ben's R&D salary. Expenditure funded by the grant is
  ineligible (Sch 21B B cl 21; IR1240 p 82-84), so of Ben's 19,500.00,
  **9,500.00** counts. Co-funding and own spending the grant agreement
  requires are ineligible too (IR1240 p 82-83). When the grant contract
  doesn't say what the grant pays for, the claimant can choose to apply it
  to ineligible expenditure (IR1240 p 84, L Co); Tohyee records
  which costs the grant was applied to (a tag "grant-funded", with the
  grant contract attached) and doesn't decide that for you.

### Limits and the credit

- The credit is **15%** of total eligible R&D expenditure: LY 4(2)
  "0.15 × total eligible R&D expenditure"; IR1240 p 3, p 13. It's **rounded
  down to the cent**.
- **Maximum**: total eligible expenditure is capped at **$120 million** (or a
  higher amount IRD approves) (LY 4(3); IR1240 p 72-73).
- **Minimum**: eligible expenditure must be **$50,000 or more** for the
  year, unless it's on an approved research provider, which counts
  whatever the amount (LY 4(1)(a)-(b); IR1240 p 72, p 76, p 89). Exactly
  50,000.00 qualifies (RD19), and the minimum is tested **after** the
  overseas limit (RD18).
- **Overseas limit**: foreign R&D expenditure counts only up to 10% of
  total eligible R&D expenditure, i.e. at most 0.1 × NZ eligible ÷ 0.9 (LY
  7(5)-(6); IR1240 p 71, SA Co), **rounded down to the cent**.
- Only activities with an **approval covering the year** earn credit (RD3).
- Expenditure on approved research providers isn't subject to the
  refundability cap (IR1240 p 89); refundability is out of scope here.

- **RD16** Kea's 2026-27 year:

  | Activity | Employee related | Materials, consumables and overheads | Depreciation | Contract | Total |
  | --- | --- | --- | --- | --- | --- |
  | C1 core, NZ | 56,000.00 (Hana 36,500.00, Ben 19,500.00) | 11,400.00 | 800.00 | 3,100.00 | 71,300.00 |
  | S1 supporting, NZ | 1,900.00 (Hana: 1,300.00 + 600.00 from 2025-26, RD4) | | | | 1,900.00 |
  | **NZ eligible** | 57,900.00 | 11,400.00 | 800.00 | 3,100.00 | **73,200.00** |
  | S2 supporting, overseas | | | | 9,000.00 spent, **8,133.33** counts | 8,133.33 |
  | **Total eligible** | 57,900.00 | 11,400.00 | 800.00 | 11,233.33 | **81,333.33** |

  C1: 56,000.00 + 11,400.00 + 800.00 + 3,100.00 = 71,300.00. NZ eligible:
  71,300.00 + 1,900.00 = 73,200.00.

  Overseas limit: 0.1 × 73,200.00 ÷ 0.9 = 8,133.333… → rounded down to the
  cent, **8,133.33**, so 9,000.00 − 8,133.33 = **866.67** of
  S2 doesn't count. Total eligible: 73,200.00 + 8,133.33 = **81,333.33**.
  Check: 10% of 81,333.33 is 8,133.333, and 8,133.33 is not more than that.
  S2 is all contract expenditure, so the whole 866.67 comes off contract;
  had S2 spent in more than one category, the 866.67 would come off each in
  proportion to what it spent there.

  The minimum is tested on the total **after** the overseas limit (RD18): 81,333.33 is at least 50,000.00 and under 120,000,000.00.
  C1, S1 and S2 have an approval covering 2026-27 (RD3).
  **Credit: 0.15 × 81,333.33 = 12,199.9995 → rounded down to the cent,
  12,199.99**.
- **RD17** Approved research provider (2027-28, a different year, like
  IR1240 p 72 "Hannah"): Kea's own eligible expenditure is **10,000.00**
  and it pays an approved research provider **20,000.00** (after the
  provider's own ineligible costs, LY 6). Total 30,000.00 is under
  50,000.00, so only the provider's **20,000.00** counts: credit **3,000.00**.
  The return must then name the provider and give its IRD number (IR1060).
- **RD18** Overseas limit before the minimum: NZ eligible **44,100.00**
  and foreign **6,000.00**. Limit 0.1 × 44,100.00 ÷ 0.9 = **4,900.00**, so
  total eligible is 44,100.00 + 4,900.00 = **49,000.00**: under 50,000.00,
  **no credit**. Counting the foreign spend in full would give 44,100.00 +
  6,000.00 = 50,100.00, over the minimum. Tohyee uses 49,000.00: LY 4(1)(a)
  tests "eligible expenditure", and IR1240 p 14 says the excess over the
  limit isn't eligible. The report shows "under the $50,000
  minimum after the overseas limit".
- **RD19** Exactly 50,000.00 **qualifies**: LY 4(1)(a) and
  IR1240 p 13 say "$50,000 or more" and IRD's web page "at least", even
  though IR1240 p 17 says "more than" and p 72 "must exceed". Credit 0.15 ×
  50,000.00 = **7,500.00**. 49,999.99 doesn't qualify.
- **RD20** Rounding, always **down to the cent** so a claim is never
  overstated:
  - credit: total eligible **50,000.05** gives 0.15 × 50,000.05 =
    7,500.0075 → **7,500.00**;
  - overseas limit: NZ eligible **50,000.00** gives 0.1 × 50,000.00 ÷ 0.9 =
    5,555.555… → **5,555.55** (IR1240 p 71's SA Co shows its limit in whole
    dollars, 55,556, rounded up; Tohyee's figure is never more than the
    limit). Check: 10%
    of 50,000.00 + 5,555.55 = 55,555.55 is 5,555.555, and 5,555.55 is not
    more than that.

What Tohyee can't see: an organisation and its **associates** share the
$120 million maximum (IR1240 p 72-73), and each
organisation in Tohyee is its own database, so the report only shows a
reminder to check this, never a combined figure. When a year's eligible
expenditure passes $2 million the report notes that the significant
performer (criteria and methodologies) route exists (TAA 68CC; IR1240 p 19,
p 113); Tohyee doesn't support it.

### Contemporaneous records

IR1240 wants records made **at the time** of the R&D, not backdated or
created at the end of the year or project; their credibility is better if
they show the author and the date of creation (IR1240 p 19, p 97, p 100).
There's no fixed frequency: the test is whether it gives confidence the
record is reliable, and weekly or fortnightly estimates, or monthly records
for staff on R&D full time, can do (IR1240 p 100). Usage of materials and
equipment should be recorded at the time, and apportionment needs an audit
trail (IR1240 p 100). Records are kept for 7 years after the end of the tax
year (IR1240 p 17, p 101).

So every R&D record (activity, time entry, timesheet approval, tag, usage
log entry, apportionment rule, approval details) stores:

- **who**: the signed-in user, never a name from the request;
- **when entered**: the server's time when it's saved, which nobody can type
  or change;
- **the date of the work** it describes, which the person enters;
- for edits and removals, **history**: the old and new values, who and when.
  A removed record stays in history and drops out of the totals.

The claim report shows how long after the work each record was entered and
marks records changed after they were first entered. Records entered **more
than 14 days** after the work are flagged. Late or changed
records aren't refused (IR1240 sets no fixed rule) but are listed
separately with their hours and cost so the owner can decide whether to claim
them.

- **RD21** On time: Hana enters 6 h on C1 for Wed 1 Jul 2026 on Fri 3 Jul
  2026 at 09:14. The report shows "entered 2 days after the work"; 2 is not
  more than 14, so it isn't flagged.
- **RD22** Late (a variation; in Kea's totals every pay has a timesheet):
  on 16 Mar 2027 Hana enters 40 h on C1 for the week of 10-14 Aug 2026. The
  report shows "entered **214 days** after the work (14 Aug 2026)" (17 days
  left in August + 30 + 31 + 30 + 31 + 31 + 28 + 16 = 214), over 14 days, so
  it's flagged. The pay for that fortnight was posted in August with the
  default split (60% C1), so the R&D figures use the **posted pay run's
  tags**: the 60% split is listed under "default split, no
  time record" and left out of the total (RD7). The timesheet is listed
  under "entered late": 40 h × 30.90 an hour (2,472.00 ÷ 80) =
  **1,236.00**, not in the total. It counts only if someone with payroll
  access reallocates the posted pay's tags, which is a change with history
  (who, when, old and new split); the reallocated line still shows "entered
  late".
- **RD23** Changed: on 20 Jul 2026 Hana changes her 1 Jul entry from 6 h to
  7 h. History: "6 h, entered 3 Jul 2026 09:14 by Hana; changed to 7 h on 20
  Jul 2026 by Hana". The report uses 7 h and marks it "changed 17 days after
  entry". The owner changing the rent rule of RD10 from 15% to 20% on 25 Mar
  2027 with effect from 1 Apr 2026 is shown the same way: the report gives
  both figures (7,200.00 and 9,600.00), who changed it and when, and marks
  the rule "changed after the period it covers".

Files attached to R&D records (approval letters, statements, floor plans,
depreciation workings) are part of these records and are **kept for 7 years
after the end of the income year**: for 2026-27, until 31 Mar
2034. A file can be **replaced**, with the old one kept in history (who
replaced it and when), but **not deleted**.

### Deadlines for a 31 March balance date

Reminders Tohyee shows owners and admins for Kea's **2026-27** year (no-agent
dates, RD24):

| Reminder | Due | Source |
| --- | --- | --- |
| Criteria and methodologies approval (significant performers only) | 30 Sep 2026 for 2026-27 (passed); 30 Sep 2027 for 2027-28 | TAA 68CC(3); IR1240 p 19, p 113; IRD due dates page |
| Approval to exceed the $120 million maximum | 7 May 2027 | IR1240 p 73 |
| **General approval** application, including supporting activity in the year before | **Wed 30 Jun 2027** | TAA 68CB(2B); IR1240 p 19, p 108, p 119; IRD due dates page |
| Variation for a material change to an approved activity | Wed 30 Jun 2027 | TAA 68CB(7); IR1240 p 111 |
| Income tax return, without a tax agent's extension | Wed 7 Jul 2027 | IR1060 |
| **R&D supplementary return**: 30 days after the income tax return's due date | **Fri 6 Aug 2027** | TAA 33E; IR1240 p 9, p 103; IR1060; IRD due dates page |
| Variation to add supporting activity done in the following year (2027-28) | Fri 30 Jun 2028 | TAA 68CB(7B); IR1240 p 119 |
| Latest the income tax return can be filed for the credit to count: 1 year after its due date | Fri 7 Jul 2028 | LY 3(2)(a); IR1240 p 103 |

- **RD24** These dates are worked from the balance date: the last day of
  the 3rd month after the year (general approval), 30 days after the income
  tax return's due date (supplementary return) and the last day of the 15th
  month (following-year supporting activity variation). For a **30
  September** balance date general approval is due **15 January** (IR1240
  p 19). With a **tax agent's extension of time** the supplementary return
  is due 30 days after the extended due date (IR1240 p 103: return due 31
  Mar 2026 → supplementary return 30 Apr 2026, and the income tax return
  filed by 31 Mar 2027). Tohyee shows **only the no-agent dates**, with the
  note "If you have a tax agent or an extension of time, your income tax
  return, R&D supplementary return and last filing date are later; check
  with your agent". Late applications and returns can't be
  accepted and the claim is declined (IR1240 p 104; IRD due dates page);
  a due date on a weekend or public holiday moves to the next working day
  (IRD due dates page). Both returns must be filed electronically (IR1240
  p 104).
- **RD25** The reminders say what's due and link to myIR; they don't record
  that anything was filed. A reminder stops when its date has passed or, for
  general approval, when approval details covering the year are entered
  (RD3). Reminders show **from 60 days before** each date, to **owners and
  admins**: general approval due Wed 30 Jun 2027 shows from
  Sat 1 May 2027 (30 Jun − 60 days); the supplementary return due Fri 6 Aug
  2027 shows from Mon 7 Jun 2027.

### The claim report (what R3 must produce)

The supplementary return asks for these (IR1240 p 103-105; IR1060; IRD
"R&D supplementary return" page), **per project**:

- expenditure by category: materials, consumables and overheads; R&D tax
  depreciation; employee related costs; contract expenditure; approved
  research provider (separately, counted once);
- the % of eligible expenditure on **core** activities (supporting is the
  rest);
- how much relates to **overseas** R&D, **internal software development**,
  **feedstock** (and how far it exceeds the output's market value) and
  **commercial production**;
- the declaration that core and supporting activities haven't materially
  changed since approval, or what changed;
- for joint ventures and partnerships the parties, their IRD numbers and
  shares, and whether an associated person also claims (IR1240 p 72-73,
  p 105);

and for the return as a whole: the approved research providers' names and
IRD numbers when the total is under $50,000; whether a refund is wanted and
the labour-related taxes for the refundability cap (PAYE, ESCT and FBT;
IR1060); the evaluation questions (including the previous year's R&D
expenditure and ineligible expenditure on R&D, which aren't part of the
claim); and the credit for the income tax return's R&D tax credit field
(IR1240 p 103).

- **RD26** Kea's 2026-27 report, project "Low-power soil sensor":

  | Figure | Amount |
  | --- | --- |
  | Materials, consumables and overheads | 11,400.00 |
  | R&D tax depreciation (including Investment Boost) | 800.00 |
  | Employee related costs | 57,900.00 |
  | Contract expenditure (NZ 3,100.00 + overseas 8,133.33) | 11,233.33 |
  | of which overseas (9,000.00 spent, 866.67 over the limit) | 8,133.33 |
  | Approved research provider | 0.00 |
  | **Total eligible R&D expenditure** | **81,333.33** |
  | Core activities' share: 71,300.00 / 81,333.33 | 87.66% |
  | Of which internal software development, feedstock, commercial production | 0.00 each |
  | Of which supporting activity from 2025-26 (RD4) | 600.00 |
  | Ineligible expenditure tagged to R&D | 9,000.00 (and 866.67 over the overseas limit) |
  | Listed, not counted: default split, no time record; entered late; not used by year end | 0.00 each |
  | **R&D tax credit** | **12,199.99** |

  Check: 11,400.00 + 800.00 + 57,900.00 + 11,233.33 + 0.00 = 81,333.33.
  The overseas amount stays in the category it was spent in, with an "of
  which overseas" line. Core %: 71,300.00 ÷ 81,333.33 × 100 =
  87.6639…% → to two decimals, rounded down, **87.66%**;
  supporting is the rest, 1,900.00 + 8,133.33 = 10,033.33. Labour-related
  taxes come from payroll (P10) once it's built; Tohyee has no FBT, so the
  report leaves that for the return.
- **RD27** Every figure drills down to the lines and records behind it (who
  tagged what, when), with the apportionment rules and their bases, the
  hours per employee per activity with the hourly cost, exchange rates for
  foreign lines and the feedstock worksheet, which is the worksheet
  "reconciling" the claim that IR1240 p 101-102 lists. The report
  reconciles to the ledger: tagged amounts add up to the posted lines. The
  "no material change" declaration isn't prefilled when an activity changed
  after its approval was entered (RD3). Exporting the report saves the file
  in the organisation with who exported it and when, so later changes to
  the year's records show as differences from the last export; Tohyee has
  no "filed" status for anyone to type.

### How other ERP and accounting software do it

Neither documents a New Zealand RDTI feature that the agent could find on 1
Oct 2026. The sandbox couldn't open their help sites, so this is from search results only:

- **other accounting software**: other accounting software's help tracking payroll costs describes
  tracking categories on payroll through employee groups and timesheet
  categories; project tracking in other accounting software tracks time and costs per project. R&D would be
  a tracking category or a project.
- **ERP software**: no help topic on R&D tax credits found; third-party
  consultants describe the US credit (Form 6765) using projects, classes and
  custom segments.

Tohyee's proposal is closest to ERP software's custom segments (CS1) and other accounting software's
tracking: a tag on cost lines. The activity is its own register because it
needs core and supporting links, places, approvals and record stamps that a
category value can't hold.

### Not supported yet (refused rather than guessed)

- Deciding whether an activity is R&D, or whether a cost is "additional"
  in commercial production (LY 5(1)(c)): the report lists commercial
  production tags for the owner.
- Refundability (the labour-related tax cap and the refund), carrying
  credits forward and shareholder continuity, credit ordering, imputation
  credits and provisional tax (IR1240 p 19-20).
- Significant performers: criteria and methodologies approval and R&D
  certificates (TAA 68CC; IR1240 p 113).
- Joint ventures, partnerships, look-through companies and consolidated
  groups (IR1240 p 105-106); associates' combined figures.
- Ineligible entities (LY 3(2): e.g. Crown research institutes, tertiary
  education organisations, Callaghan Innovation Growth Grant recipients,
  R&D contractors): the organisation decides whether it can claim.
- The internal software development $25 million cap (Sch 21B B cl 16).
- Feedstock market values and the year-end valuation of unsold output.
- Calculating tax depreciation or Investment Boost (DI 5): they're entered
  per asset for the year (RD11).
- A tax agent's extended due dates: only the no-agent dates are shown, with
  a note (RD24).
- GST adjustments for a change of use (IR1240 p 75, James).
- Approved research provider status, the R&D loss tax credit, and levy
  bodies.
- Filing in myIR; payroll calculations.

### Decided (R&D Tax Incentive)

 The examples above follow
them; the owner hasn't approved the examples yet.

- **Exactly $50,000.00 qualifies** (RD19).
- **The minimum is tested after the 10% overseas limit** (RD18; 31).
- **Overseas limit and credit rounded down to the cent** (RD16, RD20; 32).
- **Tax depreciation, entered per asset for the year and split by its usage
  log; Investment Boost counts as depreciation**; never book depreciation
  (RD11; 33, checked against schedule 21B part A cl 1 on 1 Oct 2026).
- **A default % split counts only when it's 100% R&D**; any other is listed
  as "default split, no time record" and left out (RD7; 34).
- **Leave and training are spread over the year** (RD6; 35).
- **Employee costs are only those IRD lists**; ACC levies, FBT and other
  employer costs are left out (RD5; 36).
- **Only the posted pay run's tags count**; a late timesheet is listed as
  "entered late" and changing it is a reallocation with history (RD22; 37).
- **Records entered more than 14 days after the work are flagged** (RD21,
  RD22; 38).
- **One supporting activity may support several core activities**; each
  cost line is tagged to one activity (RD2; 39).
- **Approval reference stored with the letter attached (required), marked
  "not checked with IRD"** (RD3; 40).
- **Goods not used by year end are ineligible for that year** and listed to
  tag in the year they're used (RD8; 41).
- **Foreign currency at the bill's rate; realised exchange gains and losses
  left out** (RD13; 42).
- **Overseas spending stays in its category with an "of which overseas"
  line**; a limit reduction is spread in proportion (RD16, RD26; 43).
- **Core % to two decimals, rounded down** (RD26; 44).
- **Files on R&D records kept 7 years after the year**; replaceable with
  history, not deletable (45).
- **One "% of an account" overhead rule with a required basis** from IR1240
  p 15's list and the calculation attached (RD10; 46).
- **Tagging allowed without an approval, with a warning**; credit only for
  activities with an approval covering the year (RD3; 47).
- **Deadline reminders from 60 days before, to owners and admins** (RD25;
  48).
- **Only the no-agent due dates, with a note** about agents and extensions
  (RD24; 49).
- **Payroll split: each R&D share rounded down to the cent, the remainder to
  non-R&D** (RD5; 50).

### Stage R3: the claim report (examples RD28-RD42)

What stage R3 builds, in the order the report works it out (Tax › R&D claim
report). It's **read-only**: it posts nothing and changes no amount, and it
never says an activity "qualifies". Extra sources read for R3:

- IRD, "R&D tax incentive due dates"
  (<https://www.ird.govt.nz/research-and-development/tax-incentive/research-and-development-tax-incentive-due-dates>,
  last updated 1 Apr 2026, read 1 Oct 2026): general approval "due no later
  than the last day of the 3rd month following the end of the 1st income
  year" (31 March balance date: 30 June; 30 September: 15 January);
  criteria and methodologies "due the last day of the 6th month before the
  end of the 1st income year" (31 March: 30 September the year before);
  supplementary return "due within 30 days after your income tax return due
  date" (31 March: 6 August; 30 September: 14 February); "If a due date falls
  on a weekend or public holiday, it will be considered on time if we
  receive your application on the next business day."
- IRD, "Eligible expenditure"
  (<https://www.ird.govt.nz/research-and-development/tax-incentive/eligibility/eligible-expenditure>,
  last updated 28 Apr 2021, read 1 Oct 2026): employee costs are "salaries and
  wages, bonuses, employee share schemes, employee recruitment and relation
  costs, overtime, holiday and long-service pay, superannuation
  contributions"; in commercial production "the amount you can claim is
  limited to expenditure in relation to your employee's contribution to the
  R&D" and expenditure "you can show is additional"; "Expenditure incurred
  with an approved research provider is not subject to the minimum
  threshold."
- IR1240 p 63-64 and LY 5(1)(c), LY 7 as saved in
  `docs/sources/ir1240-pages-49-on.md` and
  `docs/sources/income-tax-act-ly-and-esct.md` (read 1 Oct 2026).

The examples use Kea Sensors Ltd's 2026-27 year again, with a payroll:
**Hana Rewi** (salary 62,400.00, fortnightly, KiwiSaver with a 3.5%
employer contribution), **Ben Tait** (salary 52,000.00, fortnightly, not in
KiwiSaver) and **Mere Ngata** (salary 70,000.00, fortnightly, not in
KiwiSaver). The owner has payroll access; Sam the bookkeeper and Vic the viewer
don't.

**Payroll without timesheets** (RD5-RD7, RD22). Pay runs (P3) post each employee's pay split by their cost
allocation and keep the per-employee split; timesheets (P9) aren't built, so
R3 works from **the allocation the pay run used**, never from a payroll
calculation of its own. An employee's R&D share counts only
when the allocation is **100% R&D**; otherwise it's listed as
"default split, no time record" and left out. (Since payroll P9, pay runs
keep the shares they split pay by, approved timesheets count for the days
they cover (TS5-TS9), and the screen says "Pay counts from approved
timesheets for the days they cover; for other days, only when the
employee's cost allocation is 100% R&D." RD28-RD32 are pays with no
timesheet, so they're unchanged.)

- **RD28** Full-time R&D, from the allocation. Hana's allocation from 1 Apr
  2026 is 100% C1. Kea's fortnightly pay run for 6-19 Jul 2026, paid 22 Jul
  2026, posts her ordinary time **2,400.00** (62,400.00 ÷ 26), employer
  KiwiSaver **84.00** (3.5% of 2,400.00, before ESCT, as the pay run posts
  it) and a **50.00** reimbursement for soil test kits she bought. Her R&D
  cost is 2,400.00 + 84.00 = **2,484.00**, all C1, employee related costs
  (100% of 2,484.00, rounded down to the cent). The 50.00
  reimbursement isn't pay, so it isn't an employee cost (IR1240 p 63's list) and isn't counted; it's a goods cost, which a pay run line
  can't be tagged as yet. ACC levies aren't in a pay run at all.
- **RD29** Part-time on R&D, no time record (RD7 as built). Ben's allocation
  from 1 Apr 2026 is **60% C1** and **40% Operations** (a department, not
  R&D). The same pay run posts his ordinary time **2,000.00** (52,000.00 ÷
  26). His C1 share 2,000.00 × 60% = **1,200.00** is listed under "default
  split, no time record" and **left out** of the total.
- **RD30** 100% R&D across two activities. Mere's allocation from 1 Apr 2026
  is **70% C1** and **30% S1**. The pay run posts her ordinary time
  **2,692.31** (70,000.00 ÷ 26 = 2,692.307… rounded by the pay run). Each R&D
  share is rounded down:
  - C1: 2,692.31 × 70% = 1,884.617 → **1,884.61**
  - S1: 2,692.31 × 30% = 807.693 → **807.69**
  - not R&D: 2,692.31 − 1,884.61 − 807.69 = **0.01**

  Both count: the allocation is 100% R&D. (The pay run's own journal split,
  which shares cents out so the lines add up, gives 1,884.62 and 807.69; R&D
  uses the rounded-down shares so it's never overstated.)
- **RD31** A later allocation doesn't change a posted pay. On a later day
  The owner adds an allocation for Hana effective from **1 Apr 2026** of 50% C1
  and 50% Operations (backdated). The 22 Jul pay was approved before it was
  entered, so it keeps the allocation it was posted with: Hana's 2,484.00
  still counts. Pay runs approved after the new allocation
  was entered use it.
- **RD32** Late records. A pay counts from the allocation it used; that
  allocation was **entered** (the server's date it was saved) some days
  after the pay period ended. When that's more than 14 days, the pay is
  flagged "entered late" like a tag: an allocation entered on
  1 Oct 2026 for the period ending 19 Jul 2026 is "entered 74 days after the
  pay period" (12 days left in July + 31 + 30 + 1 = 74) and flagged; it still
  counts, and the report lists it so the owner can decide. An
  allocation entered before the period ended is "entered before the pay
  period ended" and never flagged.
- **RD33** Payroll access (P1b). The owner (payroll access) sees each
  pay: "Hana Rewi, PAYRUN-1 paid 22 Jul 2026: 2,484.00 to C1". Sam and Vic
  see C1's **employee related costs as one total** (2,484.00 + 1,884.61 =
  4,368.61 from payroll) and S1's (807.69), and the "default split, no
  time record" **total** (1,200.00), but no employee's name or pay. The CSV
  export follows the same rule: per-employee rows only for people with
  payroll access. A department total that's one person's pay is accepted
 , and so is an activity total.

**Overhead rules** (RD10, RD23). Set under the claim
report, by bookkeepers and above. A rule is "**% of an account** to an
activity, from a date (to a date)", with a **basis** from IR1240 p 15's list
and a **description of the calculation** (e.g. "lab 30 m² of 200 m²"), and
the **workings attached**: without the basis, the description or the file it
isn't saved. It's applied **when the report runs** to every posted line on
the account dated in the rule's period (bills, expense claims, spend money and
manual journals, excluding GST, as tags are), rounded down per line. It posts
nothing and adds no tag.

- **RD34** Rent. Kea's rent account (6150) has bills from Harbour Property
  Ltd dated **1 Apr**, **1 May** and **1 Jun 2026**, each **4,000.00 + GST
  600.00**. The owner sets "15% of 6150 Rent to C1 from 1 Apr 2026, basis floor
  area, lab 30 m² of 200 m²" with the floor plan attached. Each line gives
  4,000.00 × 15% = **600.00**; 600.00 × 3 = **1,800.00** to C1, materials,
  consumables and overheads. (RD10's full year is 7,200.00; the tests use
  three months.) Refused:
  - no basis, no description, or no file ("Attach the workings that show
    how the % was worked out (IR1240 p 15, p 102).");
  - a second rule on 6150 that would take the account over 100% on any day
    (e.g. 90% to S1 from 1 May 2026: 15% + 90% = 105%);
  - a second rule for C1 on 6150 overlapping the first;
  - an account that isn't an expense account, or a book depreciation account
   .

  A rent bill dated **1 Jul 2026** that Sam has **tagged** by hand (20% to
  S1: **800.00**) keeps its tag: the rule skips lines with their own tag and
  lists them as "has its own tag", so a line is never counted twice
 . The 1 Jul line counts 800.00 to S1, not 600.00 to C1.
- **RD35** Changing a rule (RD23 as built). The owner changes the rule to **20%**
  with effect from the **same date, 1 Apr 2026**, attaching new workings.
  Tohyee keeps the 15% rule (marked "replaced", with who and when) and adds
  the 20% one linked to it. C1 now gets 4,000.00 × 20% = 800.00 a line,
  **2,400.00** for the three bills, and the report shows "**previously
  1,800.00** under the rule entered by the owner on …; changed after the period
  it covers began". Changed with effect from a **later** date (say 20% from
  1 Jun 2026), the 15% rule ends on 31 May 2026 and stays in force before
  then: 600.00 + 600.00 + 800.00 = **2,000.00**. Ending a rule sets its last
  day; nothing is deleted. Each rule is stamped with who entered it and when,
  and a rule entered more than 14 days after the start of its period is
  flagged "entered late".

**The overseas limit across categories** (RD16).

- **RD36** Had S2 (overseas) spent **5,000.00** on contract expenditure and
  **4,000.00** on materials (9,000.00 in all), with NZ eligible 73,200.00,
  the limit is still 0.1 × 73,200.00 ÷ 0.9 → **8,133.33**. It's shared
  between the two in proportion to what was spent, each rounded down to the
  cent, and the cents left over go to the largest remainder (the earlier
  category first on a tie), so the parts add up to the limit exactly
 :
  - contract: 5,000.00 × 8,133.33 ÷ 9,000.00 = 4,518.5166… → 4,518.51
  - materials: 4,000.00 × 8,133.33 ÷ 9,000.00 = 3,614.8133… → 3,614.81
  - 4,518.51 + 3,614.81 = 8,133.32, so the 0.01 left goes to contract
    (remainder 0.0066… is larger than 0.0033…): **4,518.52** and
    **3,614.81**, total 8,133.33.

  Over the limit: contract 5,000.00 − 4,518.52 = **481.48**, materials
  4,000.00 − 3,614.81 = **385.19**, together 866.67 as in RD16.

**Supporting activities and the core activity's year** (RD4; LY 5(1)(ab);
IR1240 p 38, p 118-119).

- **RD37** RD4 as built. S1 supports C1 only, and C1's first income year is
  2026-27. S1's 600.00 tagged on **15 Mar 2026** (2025-26) shows in the
  **2025-26** report as "supporting activity before its core activity: claim
  with 2026-27" (not counted there), and the **2026-27** report counts it
  with S1's employee related costs and shows "of which supporting activity
  from 2025-26: 600.00". Only the year immediately before counts.
- **RD38** No core activity in the year. Supporting activity **S3** "Sensor
  housing materials survey" supports core activity **C2**, which has no
  approval for 2026-27; S3 itself is in an approval. S3's **450.00** tagged
  in 2026-27 is listed as "supporting activity: none of the core activities
  it supports has an approval for 2026-27" and **not counted** (IR1240 p 38: a year with only supporting activity claims nothing).

**Feedstock and commercial production** (RD14; LY 5(1)(c); Sch 21B B cl 22;
).

- **RD39** A tag flagged **feedstock** (trial-batch components **2,500.00**,
  materials) is listed as "feedstock: the output's value isn't recorded, so
  it isn't counted" and **left out**: eligible feedstock is only the part
  over the output's value (IR1240 p 81-82) and Tohyee can't record that yet.
  A tag flagged **commercial production** on materials (**1,000.00**) is
  listed and left out: in commercial production only an employee's
  contribution, or costs shown to be additional, count (LY 5(1)(c); IRD's
  eligible expenditure page), and Tohyee can't judge "additional". A
  commercial production tag on **employee related costs** (**500.00**)
  counts, and shows as "of which commercial production: 500.00".

**The claim** (RD16-RD20, RD26). The report
works it out in this order, from the counted amounts of activities with an
approval covering the year:

1. NZ eligible: everything counted that isn't overseas;
2. the overseas limit (RD16, RD20) and its spread (RD36);
3. total eligible = NZ + overseas within the limit;
4. the minimum (RD18, RD19): $50,000.00 or more → the total is claimed;
   under it, only approved research provider expenditure is (RD17);
5. the maximum: at most $120,000,000.00 is claimed (LY 4(3));
6. the credit: 15% of what's claimed, rounded down to the cent (RD20);
7. per project, the return's figures (RD26), with the core share rounded
   down to two decimals.

- **RD40** The maximum (a different, made-up organisation). NZ eligible
  **130,000,000.00**: claimed **120,000,000.00**, credit 0.15 ×
  120,000,000.00 = **18,000,000.00**, and the report shows "**10,000,000.00
  over the $120 million maximum**; an organisation and its associates share
  the maximum (IR1240 p 72-73); approval to exceed it is due 7 May". The
  figures by category stay as spent; the return's total is
  the claimed amount.

**Deadlines** (RD24, RD25). Worked out for a **31
March balance date** only; any other balance date shows "Tohyee works these
dates out only for a 31 March balance date; see IRD's due dates page" and
no dates.

- **RD41** For **2027-28** (1 Apr 2027 - 31 Mar 2028): general approval
  **Fri 30 Jun 2028**; income tax return Fri 7 Jul 2028; the supplementary
  return is due 30 days after the return's due date, **Sun 6 Aug 2028**,
  shown as "Sun 6 Aug 2028 (on time if received Mon 7 Aug 2028)"; approval
  to exceed the maximum Sun 7 May 2028 (on time Mon 8 May 2028); criteria
  and methodologies Thu 30 Sep 2027; following-year supporting variation Sat
  30 Jun 2029 (Mon 2 Jul 2029); last filing date for the credit Sat 7 Jul
  2029 (Mon 9 Jul 2029). Weekends and known national holidays move to the next business day (NZT2). Each date is worked from the date before
  it's moved (6 Aug is 30 days after 7 Jul whatever day 7 Jul is). All the
  dates are listed on the claim report for everyone who can see it.

  **Reminders** (RD25) are shown to owners and admins on the home page and
  the claim report, for **general approval** (until approval details
  covering the year are entered), the **supplementary return**, and the
  **variation for a material change** (only while an activity with costs in
  the year shows "changed since approval was entered"), each from 60 days
  before its date until the date (as moved) has passed, and only for an
  organisation with R&D activities. For **2026-27**: on **30 Apr 2027** none
  show; on **1 May 2027** "General approval for 2026-27 due Wednesday 30 Jun
  2027" shows; once an approval covering 2026-27 is entered it stops; on **7 Jun
  2027** "R&D supplementary return for 2026-27 due Friday 6 Aug 2027" shows; on
  **7 Aug 2027** it has passed and stops. The other dates (criteria and
  methodologies, approval to exceed the maximum, the following-year
  variation, the income tax return and the last filing date) are in the
  list but not reminded about.

**Exporting** (RD27).

- **RD42** the owner exports the 2026-27 report as CSV. Tohyee records the export
  (who, when, the income year and the report's summary figures: by project
  and category, the total, the overseas limit and the credit, but **no
  employee's pay**) in the R&D history, and the CSV downloads. Sam then tags
  another bill line 1,000.00 to C1. The report shows "Exported by the owner on …;
  changed since: Materials, consumables and overheads (Low-power soil
  sensor) X → X + 1,000.00, Total eligible …, R&D tax credit …". There's no
  "filed" status. The CSV has one row per figure (section, project,
  activity, category, amount) and the drill-down lines; rows naming an
  employee only for someone with payroll access.

Who sees what: the claim report, like tagged costs, is for **viewers and
above**; per-employee pay only with payroll access (RD33);
reminders only for owners and admins. Overhead rules are set
by bookkeepers and above.

Not built in R3 (refused rather than guessed): timesheets (built since in
payroll P9: TS5-TS9 replace the "100% R&D only" rule where timesheets
exist), RD6's spreading of leave and RD22's reallocation to a late
timesheet;
reimbursements in a pay run as goods costs; feedstock output values (RD14);
deciding "additional" costs in commercial production; supporting activity in
the year after the core activity's year (LY 5(1)(ab)(ii), by variation);
non-resident employees' pay as foreign expenditure (an allocation to an
overseas activity is overseas; nothing else is); refundability and the
labour-related taxes; the previous year's figures for the evaluation
questions; deadlines for balance dates other than 31 March; public holidays
in due dates; associates' combined maximum.

### Questions for the owner (claim report), decided

The questions asked, and their answers, are kept below.

1. **Part-time R&D staff until timesheets exist.** Now an employee whose
   allocation isn't 100% R&D earns no credit at all, so for
   Kea's Ben the report lists 1,200.00 and claims nothing. Is that what you
   want until timesheets (P9) are built, or should payroll P9 come before
   anyone relies on the report?
2. **Reimbursements in a pay run** (RD28) aren't counted anywhere. Should a
   later stage let them be tagged as materials, like an expense claim's
   receipts?
3. **Feedstock** (RD39): should a later stage record the output's value at
   year end (who entered it and when) so the part over it can be claimed?
4. **Exports** (RD42) keep the summary figures, not the CSV file itself, so
   no employee's pay ends up in a file every viewer can open. Do you want the
   file kept too, visible only to people with payroll access?
