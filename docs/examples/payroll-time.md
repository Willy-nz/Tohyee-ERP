# Worked examples: Payroll: timesheets, rosters and workforce budgets

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

"Rosters and clocking in inside Payroll" is part of "The remaining add-on
stages, 8 Oct 2026", whose introduction (when the owner approved it, and the
set-up) is in [projects.md](projects.md).

Tests for some of these examples (the rest are named beside each example):

- `tests/integration/payroll-timesheets.test.ts` (TS1-TS11, not yet approved)
- `tests/unit/payroll-timesheets.test.ts`: timesheet weeks, weights, splits
  and lateness (TS2, TS3, TS5-TS8)

## Timesheets (examples not yet approved by the owner)

Stage P9 of payroll, built by Claude on 2 Oct 2026; the owner hasn't
approved these. A **timesheet** is one employee's hours for one week
(Monday to Sunday), by day, against an **R&D activity**, a **Department**,
a **project**, a combination of those, or "**other work**" (spread by the
employee's default cost allocation). Each entry is stamped by the database
with who entered it and when, and changing it keeps the old entry. Someone
**approves** it; approval locks it, and from then on pay runs approved
afterwards split the employee's pay by its hours for the days it covers
instead of by their default allocation, and the R&D claim takes the
employee's R&D share from it (it's the contemporaneous record IR1240
p 100 asks for). Timesheets show **hours only, never pay**.

Sources (law first):

- **Holidays Act 2003 s 81(2)(c)**: the holiday and leave record must show
  "the number of hours worked each day in a pay period and the pay for
  those hours" (`docs/sources/holidays-act-2003.md`, read 1 Oct 2026).
  Employment NZ's
  [Record-keeping](https://www.employment.govt.nz/starting-employment/rights-and-responsibilities/record-keeping)
  page (last modified 6 Nov 2025, read 2 Oct 2026) says wage and time
  records must show "the days the employee worked and the number of hours
  worked on those days", kept "for 6 years (even if the employee has
  left)", and employees can see their records. The Employment Relations
  Act 2000 s 130 itself couldn't be read (legislation.govt.nz blocks our
  tools), so it's cited through Employment NZ.
- **IR1240 p 100** (April 2026, `docs/sources/ir1240-pages-49-on.md`):
  records "should be kept on a contemporaneous or timely basis"; time
  "regularly estimated and reported … for example on a weekly or
  fortnightly basis"; "If the expenditure on eligible activities is
  apportioned, the basis for apportionment must be reasonable and be
  supported by an audit trail." IR1240 p 64: only the share of pay for
  time on R&D counts.
- **ERP software** Approving or Rejecting a Time Transaction
  (read 2 Oct 2026): with no time approver, the supervisor approves; statuses Open, Pending Approval,
  Approved, Rejected; approvers can't change entries. ERP software's Weekly Timesheets
  capture a week of time at a time.
- **other accounting software** Payroll timesheets
  (read 2 Oct 2026): employees fill in and submit timesheets;
  approved timesheets go into the next pay run

Tests: `tests/unit/payroll-timesheets.test.ts` (the pure week, weights,
split and lateness rules: TS2, TS3, TS5-TS8) and
`tests/integration/payroll-timesheets.test.ts` (TS1-TS11, against
PostgreSQL and the API routes).

**The example company** is Kea Sensors Ltd from the R&D examples (RD28):
advanced features on, a Department "Operations", R&D activities **C1**
(core) and **S1** (supporting C1), both with a general approval covering
2026-27, and a project **Taieri soil survey** for its customer Taieri
Growers Ltd. Pay group "Fortnightly salaries", period **6-19 Jul 2026**,
pay date **22 Jul 2026**:

| Employee | Pay | Default cost allocation from 1 Apr 2026 |
| --- | --- | --- |
| Hana Rewi | salary 62,400.00 (2,400.00 a fortnight), KiwiSaver employer 3.5% (84.00) | 100% C1 |
| Ben Tait | salary 52,000.00 (2,000.00 a fortnight), not in KiwiSaver | 60% C1, 40% Operations |

Members: **the owner** (owner, payroll access), **Sam** (bookkeeper, no payroll
access), **Ana** (admin, no payroll access), **Ben** (viewer; Ben Tait's
own login) and **Vic** (viewer).

### Setting up, entering and history

- **TS1 Who enters and who approves.** the owner (payroll access) links the
  employee Ben Tait to Ben's login and makes **Sam** Ben's **timesheet
  approver** (Payroll › Timesheets › People). Ben (a viewer) can then open
  and fill in **his own** timesheets, and only his; Sam can open Ben's
  timesheets and approve or reject them, but can't change their hours;
  The owner can open, fill in and approve anyone's. Refused: linking a login
  that's already linked to another employee ("Ben is already linked to
  Hana Rewi"), someone who isn't a member, an approver below bookkeeper
  ("A timesheet approver needs the bookkeeper role or higher"), and Sam
  or Ben making either change (payroll access only, 403). With no approver
  set, the member linked to the employee's **reports-to** manager (P1b)
  approves, as is common's supervisor does; people with payroll access
  always can.
- **TS2 A week.** On Fri **10 Jul 2026** Ben fills in the week starting
  **Mon 6 Jul 2026**, and on Fri **17 Jul** the week starting **Mon 13
  Jul**:

  | Row | Mon | Tue | Wed | Thu | Fri | Week |
  | --- | ---: | ---: | ---: | ---: | ---: | ---: |
  | 6-12 Jul: C1 | 8.00 | 8.00 | 4.00 | | | 20.00 |
  | 6-12 Jul: Department Operations | | | 4.00 | 8.00 | 8.00 | 20.00 |
  | 13-19 Jul: C1 | 8.00 | 8.00 | | | | 16.00 |
  | 13-19 Jul: Department Operations | | | 8.00 | 4.00 | | 12.00 |
  | 13-19 Jul: project Taieri soil survey | | | | 4.00 | 8.00 | 12.00 |

  Each week totals **40.00** hours; the fortnight **80.00** (C1 36.00,
  Operations 32.00, Taieri soil survey 12.00). Every entry stores its
  date, row, hours, who entered it and **when, set by the database** (an
  "enteredAt" in the request is ignored). The 8.00 h for Mon 6 Jul,
  entered 10 Jul, is "entered 4 days after the work". Hours are decimals
  to 2 places (7.5 h is 7.50; 7 h 20 min is entered as 7.33). If Ben is
  linked to a member who records project time (PJ3), "Fill from project
  time" suggests rows from that week's project time (minutes ÷ 60, to 2
  places): suggestions only, saved and stamped like any entry.
- **TS3 Changing an entry keeps the old one; late entries are flagged.**
  On **11 Jul** Ben changes Wed 8 Jul C1 from 4.00 to **3.50** and adds
  **0.50** to Operations. The 4.00 entry isn't changed: it's marked
  "replaced" (by Ben, 11 Jul) and a new 3.50 entry is stamped 11 Jul. The
  timesheet's history shows "C1, Wed 8 Jul: 4.00 h entered 10 Jul 2026 by
  Ben; changed to 3.50 h on 11 Jul 2026 by Ben". Clearing a cell marks its
  entry "removed"; nothing is ever deleted (the database refuses). Had Ben
  entered Mon 13 Jul's 8.00 h on **Wed 5 Aug 2026**, it's "entered **23
  days** after the work" (18 days left in July + 5), more than 14, so it's
  flagged **entered late**; it still counts. (The rest of
  these examples use TS2's hours as first entered.)

### Submitting and approving

- **TS4 Submit, approve, reject, reopen.** Ben **submits** the week of 6
  Jul: it can't be changed now (by anyone), and Sam sees it under "To
  approve". Ben can't approve his own ("Someone else approves your
  timesheet."), and neither can Vic or Ana (403: they can't see it). Sam
  **rejects** it with the reason "Wednesday's Operations hours look
  short": it's a draft again, Ben corrects it and submits again. Sam
  **approves** it: its entries are locked (the database refuses new,
  changed or removed entries on a submitted or approved timesheet) and
  pay runs approved from now on use it. Only someone with payroll access
  can **reopen** an approved timesheet (with a reason, back to draft),
  and not once a pay run that isn't voided has used it (TS9). Submitting
  an empty week is refused ("There are no hours to submit."). Every step
  is in the timesheet's history and the audit log, with who and when.
  Approving posts nothing.

### What pay runs do with approved timesheets

When a pay run is **approved**, each employee's costs are split by the
**approved timesheets covering days in the pay period** instead of their
default allocation, for those days only:

- A day is **covered** when it's in the pay period and in the week of a
  timesheet that's approved when the pay run is approved (and the
  timesheet has hours in the period). Of a period of **P** days, **c** are
  covered; **H** is the covered hours, **hₜ** those on each row and **h₀**
  those on "other work".
- Each timesheet row gets the weight **c × hₜ × 100**; each line of the
  default allocation in effect on the pay date gets **((P − c) × H + c ×
  h₀) × its %**. The weights add up to **P × H × 100**. With no covered
  hours (H = 0) the whole pay is split by the allocation, as before.
- Each pay item's amount is split in proportion to the weights with PE3's
  rule: cut to cents, leftover cents to the largest part cut off, the
  earlier share first on a tie. Timesheet rows come first, ordered by R&D
  activity code, then Department, then project; then the allocation's
  lines in their order. Journal lines are still totalled by pay item,
  account and tracking (never by employee), and a row's Department is its
  tracking tag (a row with only an R&D activity or a project has none, as
  an allocation line with only those has none).
- The pay run keeps each employee's shares (source, hours, weight,
  Department, project, R&D activity) with its postings, for people with
  payroll access. **PAYE, KiwiSaver, student loan and ESCT don't change**:
  only where the cost is charged (and, for hourly staff, TS8's hours).

- **TS5 Fully covered.** Both of Ben's weeks are approved before the pay
  run is approved: P = 14, c = 14, H = 80.00. Ben's ordinary time
  **2,000.00** is split C1 2,000.00 × 36 / 80 = **900.00**, Operations
  2,000.00 × 32 / 80 = **800.00**, Taieri soil survey 2,000.00 × 12 / 80
  = **300.00**; his 60/40 allocation isn't used. Journal debits for Ben:
  6200 "Ordinary time" (no tag) **900.00**, 6200 "Ordinary time"
  Operations **800.00**, 6200 "Ordinary time (project Taieri soil survey)"
  (no tag) **300.00** (in the pay run's journal, Ben's untagged 900.00 and
  Hana's untagged ordinary time 2,400.00 are one line of **3,300.00**, since
  lines are totalled by pay item, account and tracking). Ben's shares: C1
  36.00 h (45.0000%), Operations
  32.00 h (40.0000%), Taieri soil survey 12.00 h (15.0000%), all from the
  timesheet. **R&D:** C1 gets 2,000.00 × 36 / 80 = **900.00**, counted as
  employee related costs (a timesheet is a time record, so's 100% rule doesn't apply); before timesheets the report listed 1,200.00
  as "default split, no time record" and counted nothing (RD29).
- **TS6 Partly covered.** Only the week of 6 Jul is approved when the pay
  run is approved (the week of 13 Jul is still submitted). P = 14, c = 7,
  H = 40.00 (C1 20.00, Operations 20.00), h₀ = 0. Weights: timesheet C1 7
  × 20 × 100 = **14,000**, timesheet Operations **14,000**, allocation C1
  (7 × 40 + 0) × 60 = **16,800**, allocation Operations (7 × 40) × 40 =
  **11,200**; total 14 × 40 × 100 = 56,000. Ordinary time 2,000.00:
  timesheet C1 **500.00**, timesheet Operations **500.00**, allocation C1
  **600.00**, allocation Operations **400.00**. Journal for Ben: 6200
  "Ordinary time" (no tag) **1,100.00** (500.00 + 600.00, same account and
  tracking; with Hana's 2,400.00 the journal line is **3,500.00**),
  Operations **900.00**. **R&D:** C1 500.00 from the timesheet
  counts; C1 600.00 from the 60% allocation is listed as "default split,
  no time record" and left out.
- **TS7 Cents and rounding (RD5 on P3's figures).** Hana's approved
  timesheets for the fortnight have **80.00** h: **C1 48.00**, **S1 4.00**,
  **Operations 28.00**. Her ordinary time 2,400.00 splits 1,440.00 /
  120.00 / 840.00 and employer KiwiSaver 84.00 splits 50.40 / 4.20 /
  29.40, cost **2,484.00**. R&D (each share rounded down): C1
  2,484.00 × 48 / 80 = **1,490.40**, S1 2,484.00 × 4 / 80 = **124.20**,
  not R&D 869.40; both count although her allocation is 100% C1 (the
  timesheet is used instead). Had the fortnight been **77.00** h (C1 48,
  S1 4, Operations 25):
  - journal split of 2,400.00: exact 1,496.1038…, 124.6753…, 779.2207…;
    cut to 1,496.10 + 124.67 + 779.22 = 2,399.99; the cent goes to S1
    (0.0053 cut off, the largest): **1,496.10, 124.68, 779.22**;
  - of 84.00: exact 52.3636…, 4.3636…, 27.2727…; cut to 52.36 + 4.36 +
    27.27 = 83.99; C1 and S1 tie (0.0036…), so the earlier, C1, gets the
    cent: **52.37, 4.36, 27.27**;
  - R&D, rounded down from the cost 2,484.00: C1 2,484.00 × 48 / 77 =
    1,548.4675… → **1,548.46**, S1 2,484.00 × 4 / 77 = 129.0389… →
    **129.03**, not R&D **806.51**. (The journal's C1 total is 1,496.10 +
    52.37 = 1,548.47; R&D uses the rounded-down share so it's never
    overstated, as in RD30.)
- **TS8 Hourly pay from timesheets.** Sione Fifita is paid weekly in pay
  group "Weekly wages", **22.50** an hour, 32 ordinary hours a week, tax
  code M, not in KiwiSaver, allocation 100% Operations. His approved
  timesheet for the week of 6 Jul has **36.50** h: Operations 7.50 a day
  Mon-Thu (30.00) and C1 **6.50** on Fri. A draft pay run for **6-12 Jul
  2026** (pay date 15 Jul) made **after** that approval gives him Ordinary
  time **36.50 × 22.50 = 821.25**, described "From approved timesheets",
  instead of 32 × 22.50 = 720.00; PAYE and the rest are calculated on
  821.25 as P3 always does. Approving splits the 821.25 Operations
  821.25 × 30 / 36.5 = **675.00**, C1 821.25 × 6.5 / 36.5 = **146.25**;
  R&D counts **146.25** to C1. Only an hourly employee whose **every day**
  of the period is covered gets their hours from timesheets. Sione has no
  agreed extras, so it's only Ordinary time (hours over 32 aren't made
  overtime: that depends on the employment agreement). Overtime and
  allowances already agreed in someone's usual week stay for the days they
  worked (LTF2; clarified 27 Dec 2026); a period not fully covered (the week of 13 Jul,
  not approved) gets 32 × 22.50 = **720.00** as in PRUN11. Hours are taken
  when the draft is made; a timesheet approved later still changes the
  split when the pay run is approved but not the hours (edit the draft's
  hours, or delete and start it again). Salaried pay never changes.

### Locks, late approval and access

- **TS9 Locks and timesheets approved after the pay run.** In TS6 the pay
  run (PAYRUN-1) used the week of 6 Jul. Reopening that timesheet is then
  refused ("PAYRUN-1 used this timesheet, so it can't be reopened. Void
  PAYRUN-1 first."), and the database refuses it too; after PAYRUN-1 is
  voided it can be reopened. The week of 13 Jul, approved **after**
  PAYRUN-1, isn't used by it: the posted pay keeps its split, and the claim report says "Ben Tait: the timesheet for the week of
  Monday 13 Jul 2026 was approved after PAYRUN-1, so its 16.00 R&D hours
  aren't used." (people without payroll access see "1
  timesheet was approved after its pay run, so its R&D hours aren't used
 ." with no name). That timesheet can
  still be reopened, since no pay run used it. A pay run approved later
  for the next period uses whichever of its days fall in that period.
  Reallocating a posted pay to a late timesheet (RD22) isn't built.
- **TS10 Access and privacy.** Timesheet screens and APIs show hours,
  rows, who and when, never pay rates or amounts; the split in money is
  only on the pay run (payroll access). Ben sees only his own; Sam only
  those he approves; the owner everyone's; Vic and Ana nobody's (403, "You can
  only see your own timesheets, the ones you approve, or everyone's with
  payroll access."). Who did each step comes from the signed-in user,
  never the request. Audit events record the employee, the week and the
  step, not hours.
- **TS11 Refused.** Each of these is refused and nothing is saved: hours
  of 0, 24.01, 7.333 or "abc"; a day whose rows total more than 24.00; a
  date outside the timesheet's week; a day before Ben's start date or
  after his finish date; a week that doesn't start on a Monday; an
  archived R&D activity, a closed project, a value that isn't a
  Department; two rows with the same R&D activity, Department and
  project; a timesheet for an archived employee; a second timesheet for
  the same employee and week (the first is returned); changing a
  submitted or approved timesheet; approving one that isn't submitted;
  saving over a newer version ("Ben's timesheet was changed by someone
  else. Reload it."). Leave on timesheets (P8) and overtime from
  timesheets are refused rather than guessed.

### Not supported yet (refused rather than guessed)

- **Leave** on timesheets (annual, sick, public holidays): stage P8. Until
  then a week of leave is a week with fewer hours (or none), and TS6's
  rule spreads the uncovered days by the allocation.
- **Overtime from timesheets**: hours over the ordinary hours aren't
  turned into overtime (it depends on the agreement); add overtime on the
  pay run.
- **Reallocating a posted pay** to a timesheet approved after it (RD22's
  "reallocation with history"): listed in the claim report, not built.
- Copying approved project hours into **project time** (to invoice them):
  "Fill from project time" goes the other way only.
- A start/stop timer, mobile clock-in, and timesheets for people who aren't
  employees (contractors).

- **TS12 Another first day of the week**. A new
  organisation sets its timesheet weeks to start on **Sunday** (Payroll ›
  Pay items › Weeks; admins). Its first timesheet for an employee is the
  week **Sun 4 Oct to Sat 10 Oct 2026**; a timesheet starting Mon 5 Oct is
  refused ("A timesheet week starts on a Sunday."), and opening the week of
  Wed 7 Oct shows the week starting Sun 4 Oct. Once it has a timesheet,
  changing the first day is refused ("Timesheets already start on a
  Sunday, so the first day of the week can't change"). Kea Sensors (TS1-TS9)
  keeps Monday, the default.

### Questions for the owner (timesheets), decided

The questions asked, and their answers, are kept below.

1. **Week start.** Timesheets run Monday to Sunday. Do any
   clients need another day, or timesheets per pay period as is common practice?
2. **Viewers fill in their own timesheets**, so staff who
   only enter time can be viewers. OK, or do you want a "time only" role
   (the projects question too)?
3. **Approvers can't change hours** (ERP software); they reject
   with a reason. other accounting software lets the approver correct and approve. Which?
4. **Part-covered pay periods** are split by calendar days covered (TS6).
   Would working days be better for monthly salaries?
5. **Hourly pay from timesheets** only when every day of the period is
   covered, Ordinary time only (TS8). Should hours over the ordinary hours
   become overtime, and should a timesheet approved after the draft update
   the draft's hours?
6. **Project hours**: should approved project hours also become project
   time entries (to invoice them and show them in profitability)?
7. **A late timesheet after the pay was posted** (TS9, RD22): build the
   reallocation of the posted pay's R&D share, or keep listing it?

## Workforce budgets (examples not yet approved by the owner)

Stage P11 of payroll, built by Claude on 2 Oct 2026; the owner hasn't
approved these. **Payroll › Workforce budget** budgets wages by **employee**
or by **position** (a job not filled yet, "to be hired")
and month, and **feeds** the wages and employer KiwiSaver amounts, split by
Department, into the existing budgets (BU1-BU8). Workforce budgets post
nothing.

Sources: ERP planning software says only financials are supported, with no workforce module
(ERP planning software,
read 2 Oct 2026), so these follow an ERP planning workforce module,
which ERP planning software is built on: a hiring requisition
has a a number of requisitions, an an FTE for each, a start and optional end dates for when its costs count, the job, a salary basis and rate and a
a merit month
(Adding Hiring Requisitions);
and "the data maps push data to the correct accounts" from Workforce to
Financials, mapped by entity
(Customizing the Mapping for Integration between Workforce and Financials),
both read 2 Oct 2026. **other accounting software**'s budget manager has no workforce or
headcount budgeting that we know of; other accounting software's help couldn't be read by our
tools (**unverified**).

Tests: `tests/unit/payroll-workforce-budget.test.ts` (the monthly maths,
WB1 and WB2's splits) and `tests/integration/payroll-workforce-budgets.test.ts`
(WB1-WB7 against PostgreSQL and the API routes).

**The rules**

- A workforce budget has a name, a first month and 1 to 24 months, and
  lines. A line is **an employee** or **a position** (a name such as
  "Barista (to be hired)"), from a start month to an optional end month,
  both whole months inside the workforce budget's months.
- Pay: **salary** (annual salary × FTE, FTE more than 0 and at most 1, 4
  decimals) or **hourly** (hourly rate × hours a week × 52 ÷ 12), with
  **pay rises from a month** (the new annual salary or hourly rate from that month on). An employee line starts with the employee's pay
  rate in effect on its first month's 1st day (their first rate if they
  haven't started), and their employer KiwiSaver rate if enrolled (0
  otherwise); after that the line is what's typed.
- **Employer KiwiSaver** = the month's wages × the line's employer rate,
  **truncated** to the cent as pay runs do. **ESCT is not
  extra cost**: it's deducted from the employer contribution and paid to IRD
  for the employee, so the contribution (gross, ESCT included) is the whole
  cost, as pay runs post it.
- **Rounding**: each line's wages for a month are worked
  out exactly and **rounded once, half up, to the cent**; KiwiSaver is
  then worked out from that rounded figure. Each of the two is then split
  by the line's percentages with `splitByPercentages` (PE3: parts cut to
  cents, the cents left over to the largest remainders), and every total
  adds those split parts, so Departments always add up to the whole.
- **Split**: an employee line by the employee's **cost
  allocation in effect on the 1st of each month** (PE6), all of it (Class,
  Location and project as well as Department); with no allocation yet, all
  to "No Department". A position line by its **own split**: lines of a %
  with a Department and optionally a project, totalling 100.00%.
- **Accounts**: wages to the **Ordinary time** pay item's
  account (6200 Wages and salaries in the starting chart) and employer
  KiwiSaver to the **KiwiSaver employer contribution** pay item's account
  (6210).
- **Feeding budgets**: a workforce budget feeds
  the budgets chosen on it; a budget is fed by at most one workforce
  budget. A budget for a Department, Class or Location value gets only the
  split parts tagged with that value or one under it; a budget with no
  tracking value gets everything. In each fed budget the workforce budget
  **owns** the wages and KiwiSaver accounts for every one of its months
  (zero included): those amounts are written by the workforce budget, marked
  "From workforce budget <name>" on the budget, and can't be typed or quick
  filled (the database refuses too). They're rewritten every time the
  workforce budget is saved and when someone with payroll access presses
  **Update budgets** (allocations change on their own, so the screen says
  when the fed amounts differ from today's figures). Each rewrite is in the
  budget's history like any other change. Taking a budget off the list
  leaves its amounts as they are, as ordinary typed amounts.
- **Access**: workforce budgets (per-employee lines, rates
  and figures) need payroll access and the bookkeeper role. What they feed
  is ordinary budget amounts by account, month and tracking value, which
  anyone who can see budgets sees.
  The workforce budget's own audit events have no amounts and no names.
- **Budget vs actual for wages**: per month and Department,
  the workforce budget's wages plus KiwiSaver against P10's **labour cost**
  (PREP1: approved pay runs' earnings and employer KiwiSaver, not
  reimbursements, by **pay date**), variance actual less budget.

**The example company** is Harbour Cafe Ltd (the pay run and payroll report
examples): advanced features on, Departments **Sales** and **Operations**,
the project **Cafe rebrand**. Employees: **Hemi Walker**, salary 70,000.00,
KiwiSaver enrolled at 3.5% employer, allocation 60% Sales / 40% Operations;
**Kiri Tane**, salary 52,000.00, not in KiwiSaver, 100% Sales; **Sione
Fifita**, hourly 22.50 for 32 hours a week, KiwiSaver 3.5% employer, 100%
Operations on Cafe rebrand. Budgets: **Overall budget**, **Sales plan**
(Department: Sales) and **Operations plan** (Department: Operations).

- **WB1 Lines and monthly figures.** Workforce budget **"Wages Oct 2026 -
  Mar 2027"**, 6 months from Oct 2026, feeding all three budgets:

  | Line | Pay | Months | Wages a month | Employer KiwiSaver a month |
  | --- | --- | --- | ---: | ---: |
  | Hemi Walker | salary 70,000.00, FTE 1; rise to 73,500.00 from Jan 2027 | Oct-Mar | Oct-Dec **5,833.33**; Jan-Mar **6,125.00** | Oct-Dec **204.16**; Jan-Mar **214.37** |
  | Kiri Tane | salary 52,000.00, FTE 1 | Oct-Mar | **4,333.33** | 0.00 (not in KiwiSaver) |
  | Sione Fifita | hourly 22.50 × 32 hours | Oct-Mar | **3,120.00** | **109.20** |
  | Barista (to be hired), position | hourly 24.00 × 25 hours, 3.5%, 50% Sales / 50% Operations | Jan-Mar | **2,600.00** | **91.00** |

  70,000.00 ÷ 12 = 5,833.333… → 5,833.33 (half up); 5,833.33 × 3.5% =
  204.16655 → **204.16** (truncated). 73,500.00 ÷ 12 = 6,125.00; × 3.5% =
  214.375 → **214.37**. 52,000.00 ÷ 12 = 4,333.33. 22.50 × 32 × 52 ÷ 12 =
  3,120.00; × 3.5% = 109.20. 24.00 × 25 × 52 ÷ 12 = 2,600.00; × 3.5% =
  91.00. Adding Hemi's line fills in salary 70,000.00 and 3.5% from his
  records. Totals: wages Oct-Dec **13,286.66** a month, Jan-Mar
  **16,178.33** a month, six months **88,394.97**; employer KiwiSaver
  Oct-Dec **313.36**, Jan-Mar **414.57**, six months **2,183.79**.
  Nothing is posted (no journals).

- **WB2 Split by Department and fed into the budgets.** Hemi's 5,833.33 by
  60/40: 3,499.998 and 2,333.332 cut to 3,499.99 and 2,333.33, the cent
  left goes to Sales (larger remainder): **3,500.00 / 2,333.33**. His
  204.16: 122.496 / 81.664 → **122.50 / 81.66**. January: 6,125.00 →
  **3,675.00 / 2,450.00**; 214.37: 128.622 / 85.748 → **128.62 / 85.75**.
  The Barista's 2,600.00 → 1,300.00 / 1,300.00 and 91.00 → 45.50 / 45.50.

  | Budget | Account | Oct, Nov, Dec 2026 (each) | Jan, Feb, Mar 2027 (each) |
  | --- | --- | ---: | ---: |
  | Sales plan | 6200 Wages and salaries | **7,833.33** (3,500.00 + 4,333.33) | **9,308.33** (3,675.00 + 4,333.33 + 1,300.00) |
  | Sales plan | 6210 KiwiSaver employer | **122.50** | **174.12** (128.62 + 45.50) |
  | Operations plan | 6200 | **5,453.33** (2,333.33 + 3,120.00) | **6,870.00** (2,450.00 + 3,120.00 + 1,300.00) |
  | Operations plan | 6210 | **190.86** (81.66 + 109.20) | **240.45** (85.75 + 109.20 + 45.50) |
  | Overall budget | 6200 | **13,286.66** | **16,178.33** |
  | Overall budget | 6210 | **313.36** | **414.57** |

  The Overall budget had 6200 Oct 2026 typed as **10,000.00** before; it
  becomes 13,286.66 and its history shows 10,000.00 → 13,286.66. Each of
  those cells shows "From workforce budget Wages Oct 2026 - Mar 2027" and
  is read-only. Typing 6200 Oct 2026 on Sales plan, or quick filling 6210
  for 12 months from Oct 2026, is refused ("comes from the workforce
  budget"), and the database refuses changing a fed amount outside the
  workforce budget. 6200 Sep 2026 and Apr 2027 (outside its months) and
  6150 Rent in any month can still be typed.

- **WB3 Changes rewrite the fed amounts.** The Barista's start moves to
  Feb 2027 and the workforce budget is saved: January becomes Overall
  6200 **13,578.33**, 6210 **323.57**; Sales plan 6200 **8,008.33**, 6210
  **128.62**; Operations plan 6200 **5,570.00**, 6210 **194.95**
  (February and March unchanged). Then Kiri gets a new allocation, 100%
  Operations from 1 Feb 2027: the screen says the fed budgets are **out of
  date** (today's figures differ) without changing them; **Update
  budgets** moves Kiri's 4,333.33 for Feb and Mar from Sales plan to
  Operations plan: Sales plan 6200 Feb **4,975.00** (3,675.00 + 1,300.00),
  Operations plan 6200 Feb **11,203.33** (2,450.00 + 3,120.00 + 1,300.00
  + 4,333.33); the Overall budget doesn't change. After that it says
  they're up to date.

- **WB4 Taking a budget off.** Operations plan is taken off the list: its
  6200 and 6210 amounts stay as they were (Oct **5,453.33**) and can be
  typed again; the others keep being fed. Refused: adding a budget that
  another workforce budget feeds, an archived budget, and a budget for a
  custom segment value (payroll doesn't tag custom segments).

- **WB5 Budget vs actual for wages, October 2026.** One approved pay run
  for Hemi and Kiri, fortnightly, pay date 14 Oct 2026 (PRUN1's figures:
  Hemi 2,692.31 wages and 94.23 KiwiSaver split 60/40, Kiri 2,000.00):

  | Department | Budget (wages + KiwiSaver) | Actual (labour cost, PREP1) | Variance |
  | --- | ---: | ---: | ---: |
  | Operations | 5,644.19 (5,453.33 + 190.86) | 1,114.61 | **-4,529.58** |
  | Sales | 7,955.83 (7,833.33 + 122.50) | 3,671.93 (1,671.93 + 2,000.00) | **-4,283.90** |
  | **Total** | **13,600.02** | **4,786.54** | **-8,813.48** |

  November 2026 shows the same budget with actual 0.00. Labour cost counts
  every earnings pay item (overtime and allowances too), so a variance can
  come from pay the workforce budget doesn't plan.

- **WB6 Access.** Ben (bookkeeper, payroll access) can do all of WB1-WB5.
  Noah (bookkeeper, no payroll access) and Ana (admin, no payroll access)
  get 403 from every workforce budget call and don't see the screen's
  figures; Noah and Vic (viewer) see Sales plan's 6200 Oct **7,833.33**
  marked "From workforce budget" on the budget and in budget vs actual,
  with no names. The audit events `payroll_workforce_budget.*` have no
  amounts and no names; the budgets' own `budget.amounts_changed` events
  have the account totals as for any budget change.

- **WB7 Refused, with nothing saved.** A line ending before it starts or
  outside the workforce budget's months; a pay rise in a month outside the
  line or not after its start month; a salary FTE of 0 or 1.5; an hourly
  line without hours; a KiwiSaver rate over 100; a position's split not
  totalling 100.00%; the same employee twice; an archived employee; more
  than 24 months; a save against an older version (someone else changed
  it); a budget fed by another workforce budget.

### Not supported yet (refused rather than guessed)

- Part months (a start or finish on the 15th counts the whole month), more
  than one person per position line, overtime, allowances, holiday pay, ACC
  levies and other on-costs, and any employer KiwiSaver minimum rate after
  the rates Tohyee holds (2026-27): the rate is what's typed on the line.

### Questions for the owner (workforce budgets), decided

The questions asked, and their answers, are kept below.

1. **Part months**: should a line starting on 15 Jan count half of
   January (by days), rather than the whole month?
2. **Pay rate changes**: an employee line keeps the pay it started with
   plus the rises typed on it. Should a later pay rate on the employee's
   record (P1b) flow into the workforce budget automatically?
3. **KiwiSaver 4%**: the employer minimum is legislated to go up on
   1 Apr 2028, but Tohyee only holds IRD's rates to 2026-27, so the rate on
   each line is what's used. Add a planned rate change, or type it as a
   rise?
4. **On-costs**: budget holiday pay accrual, ACC levies or overtime too?
5. **Positions**: one line per person, or a "number of people" as ERP planning software's
   requisitions have?
6. **Actuals by pay date**: compare by month of pay date (as P10), or by
   the period worked?

### Rosters and clocking in inside Payroll (stage 9, rostering software)

Setup: Glenmore' shop, Saturdays 9:00-17:00. Employees Aroha (hourly,
25.00/hour) and Tama (hourly, 24.00/hour). Workforce budget for the shop:
800.00 a week (WB).

- **RS1** A roster: week starting Mon 19 Oct 2026, shift Sat 24 Oct
  9:00-17:00 with a 30-minute unpaid break, Aroha. Roster cost = 7.5 h x
  25.00 = **187.50**, plus the employer's KiwiSaver at 3% = **5.63**, so
  **193.13** against the 800.00 budget. Nothing is posted.
- **RS2** Unavailability: Tama has marked Saturdays unavailable. Rostering
  him on Sat 24 Oct warns "Tama is unavailable"; it can still be saved with
  a reason.
- **RS3** Leave: Aroha has approved annual leave 22-26 Oct. Her Sat shift
  warns "Aroha is on leave" and isn't counted as worked.
- **RS4** Publishing: the roster is published; each employee with a login
  sees their shifts. Changes after publishing are listed as changes.
- **RS5** Clock in: Aroha clocks in at 8:57 and out at 17:06 on the shop's
  device, with a 30-minute break. Clocked time is 7 h 39 m.
- **RS6** Into the timesheet: the clocked time fills Aroha's timesheet for
  the week (TS) as 7.65 hours on Sat 24 Oct, marked "from clock-in", for
  her approver to approve as any timesheet. Rounding: none (question 2).
- **RS7** Roster against actual: the week shows rostered 7.5 h, clocked
  7.65 h, difference 0.15 h (3.75 at 25.00), and cost against the workforce
  budget once the pay run is approved.
- **RS8** A missed clock-out: Tama clocks in at 9:00 and never clocks out.
  At midnight the shift is "Needs attention"; nothing goes to his timesheet
  until a manager enters the out time.
- **RS8a** (added 21 Dec 2026 from a payroll review; following common
  practice, not yet reviewed) Outside the job's dates. Tama's first day is
  5 Jan 2026: clocking in on 4 Jan is refused with "That person can't
  clock in here.", the same words as for someone who can't clock in at
  all. With a last day of 2 Oct 2026 he clocks in and out on 2 Oct, and is
  refused on 3 Oct. Only clocking in is checked, so a shift under way on
  the last day can be finished. Nothing is recorded for a refused try.
- **RS9** (added 15 Oct 2026; as rostering software and other accounting software's "copy last week" do,
  not yet reviewed) Copy last week: the week of 19 Oct has Aroha Sat 24
  and Sun 25 Oct 9:00-17:00 and Tama Sat 24 Oct (rostered anyway). Next
  week Aroha already works Sun 1 Nov 10:00-14:00. Copying into the week of
  26 Oct adds Aroha's Sat 31 Oct shift only, and lists Tama ("unavailable
  that day": an unavailable day needs a fresh reason) and Aroha's Sunday
  ("already has a shift then"). Copying again adds nothing. Times stay the
  same on the clock across daylight saving: 9:00 Sat 3 Apr 2027 (+13:00)
  copies to 9:00 Sat 10 Apr 2027 (+12:00). Shifts in leave are copied and
  warned about as in RS3. Nothing posts.

Questions for the owner:
1. Location when clocking in: none, the device's location recorded, or
   clock-in only allowed near the shop?
2. Rounding clocked time (to the nearest 5 or 15 minutes, or none)?
3. Should roster costs include holiday pay and ACC levies, or just wages
   and KiwiSaver as drafted?
4. Do employees without a Tohyee login need to clock in (a shared device
   with a PIN)?

Answered (8 Oct 2026, the suggestions): 1, no location recorded (a shared
device at the shop); 2, no rounding: exact minutes, with paid hours settled
at timesheet approval (rounding that cuts paid time may breach employment
law; not checked, so not offered); 3-4 not discussed yet.

Answered (12 Oct 2026): 3-4 **no preference**, so the drafts stand:
3. Roster costs are wages and the employer's KiwiSaver.
4. Employees clock in with a PIN on the shop's shared device, login or
   not.

#### Built: how RS1-RS4 came out

Tests: `tests/integration/payroll-rosters.test.ts`.. Payroll >
Rosters needs payroll access, because it shows pay; Payroll > My shifts is
for anyone whose login is linked to their employee record.

- **The weekly budget (14 Oct 2026: keep typing it):** RS1 says the shop has
  "800.00 a week (WB)", but workforce budgets (WB1-WB7) are monthly, by
  account and Department. Rather than guess a monthly-to-weekly split, an
  **area** (such as "Shop") has its own weekly roster budget, typed on the
  area. If it should come from the workforce budget instead, say how a
  month becomes a week.
- **RS1:** Aroha, Sat 24 Oct 9:00-17:00 with a 30-minute unpaid break:
  7.50 h x 25.00 = **187.50**, KiwiSaver 3% = **5.63** (rounded half up,
  as RS1 shows; a pay run works the real contribution out by IRD's rules),
  **193.13**, with **606.87** of the 800.00 left. Employer KiwiSaver counts
  only while the employee is enrolled. Salaried employees' shifts show hours
  but aren't costed (their pay doesn't change with the roster). Nothing is
  posted.
- **RS2:** unavailability is a weekday every week or a date range, added by
  the employee (My shifts) or someone with payroll access. Rostering Tama
  on a Saturday is refused with "Tama is unavailable. Give a reason to
  roster them anyway."; with a reason it's saved and the warning shows the
  reason.
- **RS3:** a shift in booked leave (approved requests and leave recorded
  directly) shows "Aroha is on leave" and isn't counted in the hours or
  cost. The kind of leave isn't shown.
- **RS4:** publishing keeps a copy of the week's shifts; that's what
  employees see under My shifts. Later changes are listed ("Changed since
  published") and employees keep seeing the published times until
  **Publish changes**.
- **RS4, emailing staff** (added 14 Oct 2026): with "Email
  staff their shifts" ticked, publishing emails Aroha:
  - Subject: "Your shifts: Shop, week starting Monday, 19 October 2026".
  - Body: her own shifts in the business time zone, for example
    "Saturday, 24 October, 9:00am to 5:00pm (30 min unpaid break)", and,
    since she has a login, a pointer to My shifts. No pay figures.
  - On "Publish changes", only people whose shifts changed are emailed
    ("Your shifts have changed"). Someone taken off is told "You no longer
    have any shifts at Shop in the week starting ...".
  - Anyone with no email address, or with the organisation's email not set
    up, is listed as not emailed. Sent by the email job, with retries, like
    approval emails.

#### Built: how RS5-RS8 came out

Tests: the same file, `tests/integration/payroll-rosters.test.ts`.. Payroll > Clock-ins needs payroll access; the device page is `/clock`.

- **RS5:** someone with payroll access sets up the shop's device under
  Payroll > Clock-ins ("Set up this device", on the device itself). It keeps
  a secret in a cookie that only the clock-in page reads; no one is signed
  in on it, and it can only show who's in and clock people in and out.
  Each employee gets a 4-8 digit PIN (kept as a hash). Aroha taps her name,
  types her PIN, clocks in at 8:57, takes a 30-minute break (Start break /
  End break) and clocks out at 17:06: **7 h 39 m**. No location is
  recorded. Five wrong PINs lock that employee for 15 minutes; setting a new
  PIN unlocks it. A device can be stopped.
- **RS6:** clocking out puts **7.65** hours on Aroha's timesheet for Sat 24
  Oct as "other work", marked **From clock-in**, entered by the device.
  Exact minutes, no rounding (459 min = 7.65 h; other totals are rounded
  half up to 2 places). A second shift that day adds to that cell. If the
  week's timesheet is already submitted or approved, the time waits under
  "Needs attention" with the reason, and "Try the timesheet again" works
  once it's back to draft.
- **RS7:** the roster week shows **rostered 7.50, clocked 7.65,
  difference 0.15 h (3.75 at 25.00)** for each person on it. Clocked time
  counts every area. **Not done:** cost against the workforce budget once
  the pay run is approved. That's the existing budget vs actual report
  (WB5), which isn't joined to rosters yet.
- **RS8:** Tama clocks in at 9:00 and doesn't clock out. After midnight
  it's under "Needs attention"; the device shows him as out and won't clock
  him in again until a manager enters the out time, with a reason (and the
  break). Only then does the time go to his timesheet.
