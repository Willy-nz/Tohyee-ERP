# Worked examples: Payroll: employees, rates and pay runs

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

Tests for some of these examples (the rest are named beside each example):

- `tests/integration/payroll-employees.test.ts` (PE1, PE2)
- `tests/integration/payroll-allocation.test.ts` (PE3, PE5-PE13)
- `tests/integration/payroll-pay-runs.test.ts` (PRUN1-PRUN11, not yet
  approved)
- `tests/unit/payroll-rates.test.ts`,
  `tests/unit/payroll-calculations.test.ts`,
  `tests/unit/payroll-ird-tables.test.ts`: IRD's payroll rates and
  calculations (PR1-PR16)
- `tests/unit/payroll-allocation.test.ts`: the payroll % split (PE3-PE5)
- `tests/unit/payroll-pay-calculation.test.ts`: one employee's pay in a pay
  run (PRUN1-PRUN4, PRUN8)

## NZ payroll — employee records (examples not yet approved by the owner)

This first stage follows the usual employee payroll record for keeping payroll details on the employee, and other accounting software's NZ employee setup for salary or hourly pay details. This stage stores employee details only; it does not calculate or post payroll.

| ID | Employee details | Result |
| --- | --- | --- |
| PE1 | Add Aroha Ngata, starting 1 April 2026, fortnightly salary of NZD 70,000.00 a year, tax code M, student loan, and her IRD and bank details. Record the current KiwiSaver status and the employee and employer rates supplied for her. | Her payroll profile is saved; the IRD number and bank account are encrypted in the organisation database. No tax or net-pay amount is calculated and no journal is posted. |
| PE2 | Set Aroha's finish date to 30 September 2026, then archive her. | Her profile remains in the database and audit trail, is hidden from the active list and can be restored; it is never deleted. |

The rates in PE1 are copied from the employee's current instructions; see [IRD's KiwiSaver employer guidance](https://www.ird.govt.nz/kiwisaver/kiwisaver-employers). This example does not prescribe KiwiSaver rates or calculate deductions. Entering an employee is not authority to run payroll.

### Not supported yet (refused rather than guessed)

- Pay calculations, approval and journal posting; payment to employees or Inland Revenue; and payslips. The current sources to verify before building calculations are [IRD's 2026 IR340 PAYE tables](https://www.ird.govt.nz/-/media/project/ir/home/documents/forms-and-guides/ir300---ir399/ir340/ir340-apr-2026.pdf), [Payroll Calculations and Business Rules](https://www.ird.govt.nz/employing-staff/payroll-calculations-and-business-rules), and [Employer's guide IR335](https://www.ird.govt.nz/forms-guides).
- Payday filing exports. Use IRD's [file upload service](https://www.ird.govt.nz/digital-service-providers/services-catalogue/returns-and-information/payday-filing/payday-filing-through-file-upload-services) and its [2026–27 file upload specification](https://www.ird.govt.nz/-/media/project/ir/home/documents/digital-service-providers/iir-file-upload-specification/payday-filing-file-upload-specification-2026-2027.pdf); the exact required records and output layout have not yet been verified against the specification.
- Holidays Act leave calculations. Annual leave, sick leave, public holidays, alternative days, ordinary weekly pay and average weekly earnings need the owner-approved worked examples and decisions first.
- Questions for the owner: which pay frequencies and KiwiSaver status values are needed in practice; which payroll bank account and payable/expense accounts to use; and how payroll corrections should fit the period-close workflow.

## NZ payroll — cost allocation, pay rates, job details and payroll access (examples not yet approved by the owner)

Stage P1b. Each employee gets a default **cost allocation** (where their pay
is charged, split by %), a **pay rate history**, job details, and payroll
data is only open to people an admin has given **payroll access**. Nothing
here posts to the ledger or calculates pay; pay runs (P3) will use the
allocation and rate in effect on each date.

Sources followed (ERP software first, then common NZ payroll software where ERP software has no
answer). The agent sandbox couldn't open the other products' help sites, so
these were found by web search and not read in full; check them before
approving:

- Splitting pay by % across Department, Class and Location: ERP software's
  Labor Expense Allocation and
  Classifying Individual Paycheck Lines
  (paycheck lines take the employee's Department, Class and Location by
  default). ERP software's percentage allocation schedules
  (Creating Expense Allocation Schedules)
  require the percentages to total 100%. Neither page says how leftover
  cents are shared out; the largest-remainder rule below is ours.
- Effective-dated changes kept as history: ERP software's
  Effective Dating for Employee Information
  (an effective date and a reason, with a change log) and
  Compensation Tracking; other accounting software's
  pay and work pattern effective date.
- Job title and supervisor (reports-to): ERP software's
  Human Resources information on the employee record.
- Pay frequency and employee groups: ERP software's
  Including an Employee in Payroll (pay
  frequency on the employee) and Creating a Payroll Batch
  (run per pay frequency); other accounting software's pay frequencies
  and employee groups for payroll tracking.
- Payroll access separate from accounting roles: ERP software's
  Advanced Employee Permissions (an
  "Employee Compensation" permission apart from the rest of the employee
  record) and other accounting software's user role access to payroll
  (only payroll admins and advisers see employee pay and bank details).

Tests: `tests/unit/payroll-allocation.test.ts` (PE3, PE4, PE5),
`tests/unit/payroll-access-screen.test.ts` (PE10's message) and
`tests/integration/payroll-allocation.test.ts` (PE3, PE5-PE13).

### Cost allocation

An allocation has an **effective-from date** and one or more lines. Each line
has a percentage (more than 0, at most 2 decimal places) and any of a
Department, Class and Location value (the tracking categories), a project
and an R&D activity from the RDTI register (stage R2: an active activity in
the register; an unknown or archived one is refused). A line needs at least
one of the Department, Class, Location, project or R&D activity. The
allocation only records where pay is charged: for the R&D claim (stage R3), a
default split counts as R&D only when the employee's allocation is 100% R&D,
and otherwise needs a time record (RD7). Two lines can't
have exactly the same Department, Class, Location, project and R&D activity.
The lines must total exactly **100.00%**. Saving a new allocation never
changes an earlier one: the allocation in effect on a date is the one with
the latest effective-from date on or before it (if two were saved for the
same date, the later one saved). The database refuses an allocation that
doesn't total 100.00% and refuses changing or deleting a saved one.

**Splitting an amount** by the allocation: each line's exact share (amount ×
% ÷ 100) is cut to whole cents (towards zero). The cents left over (fewer
than the number of lines) go one each to the lines with the largest part
cut off; when two lines tie, the earlier line gets the cent. So the parts
always add back to exactly the amount. A negative amount is split as if it
were positive and each part made negative, so a reversal mirrors the
original exactly.

| ID | Allocation and amount | Result |
| --- | --- | --- |
| PE3 | Aroha Ngata from 1 April 2026: 60% Department Sales, Location Wellington; 40% Department Operations, Location Auckland. Split **$1,234.57**. | Exact shares 740.742 and 493.828. Cut to cents: 740.74 + 493.82 = 1,234.56, so 1 cent is left. The 40% line had the larger part cut off (0.008 against 0.002), so it gets the cent: **Sales 740.74, Operations 493.83**, total 1,234.57. Split **−$1,234.57** (a reversal): **−740.74 and −493.83**. |
| PE4 | Rounding cents: 33.33% / 33.33% / 33.34% of **$10.00**; 50% / 50% of **$0.01**; 33.33% / 33.33% / 33.34% of **$100.00**. | 3.333, 3.333, 3.334 cut to 3.33 each (9.99); the third line had the most cut off: **3.33, 3.33, 3.34**. Half a cent each ties, so the first line gets it: **0.01 and 0.00** (rounding each half up would give 0.02). 33.33, 33.33, 33.34 are exact: **33.33, 33.33, 33.34**, nothing left over. |
| PE5 | Lines of 60% and 30% (90%); lines of 60% and 50% (110%); a line of 0%; a line of 33.333%; a 100% line with no Department, Class, Location or project; two 50% lines both Department Sales. | All refused: "The allocation lines total 90.00%. They must total exactly 100.00%." (and 110.00%); a 0% line, a third decimal place, an empty line ("Line 1 needs a Department, Class, Location, project or R&D activity"), an R&D activity not in the register ("Line 1: that R&D activity wasn't found") or archived ("Line 1: C1 is archived") and a repeated line ("Line 2 is the same as line 1") are refused too. Nothing is saved. |
| PE6 | Aroha is 100% Department Sales from 1 April 2026. On 20 September 2026 she moves to Operations from **15 September 2026** (mid-month): a new allocation, 100% Operations, effective 15 September 2026. | The allocation in effect on 1 May and 14 September 2026 is still **100% Sales**; on 15 September 2026 and later it's **100% Operations**. Both stay in her history, oldest first. Her primary department in the employee list (the department of the biggest line in effect today) is Operations. How a pay period that spans the move is charged is a P3 question (below). |

### Pay rate history

| ID | Rate changes | Result |
| --- | --- | --- |
| PE7 | Aroha starts on 1 April 2026 on a salary of **$70,000.00** a year (PE1), which becomes her first pay rate, effective 1 April 2026. On 20 September 2026 she's given **$74,000.00** a year from 1 October 2026, with the reason "Annual review". On 15 December 2026 she moves to **$38.50 an hour for 37.5 hours a week** from 1 January 2027. | Her rate on 20 September and 30 September 2026 is $70,000.00; on 1 October 2026, $74,000.00; on 1 January 2027, $38.50 an hour, 37.5 hours a week. Her current rate is the one in effect today. All three stay in her history. Saving another rate for 1 October 2026 (to correct a typo) replaces the earlier one from that date; both stay in the history. A rate before her start date, a zero rate, or a salary with an hourly rate is refused. The audit log records that a rate was added and from when, never the amount. |

### Job details, pay groups and employee groups

| ID | Details | Result |
| --- | --- | --- |
| PE8 | Pay groups "Weekly wages" (weekly) and "Monthly salaries" (monthly); employee groups "Wellington office" and "Field staff". Aroha (fortnightly) is given the job title "Payroll officer", reports to Mere Tane, and joins employee group "Wellington office". She's then put in pay group "Monthly salaries". | Job title, reports-to and employee group are saved. "Monthly salaries" is **refused** because her pay frequency is fortnightly ("Aroha is paid fortnightly but Monthly salaries is monthly"). Changing her to monthly in the same save puts her in it. An employee can't report to themselves or to someone who (directly or further up) reports to them. A pay group's frequency can't change while employees are in it. Groups are archived, never deleted. |

### Payroll access

Payroll access is a separate permission, not a role: an admin (or owner)
gives it to, or takes it from, named members of the organisation. Without
it, nobody (admins and owners included) can see or change employees' pay,
allocations, rate history, IRD numbers or bank accounts, and later pay runs
and payroll reports. Having it also needs the bookkeeper role or higher.
It's kept in the organisation's own database against the person's user ID,
and every grant and removal goes in the organisation's audit log with who
did it and when.

| ID | What happens | Result |
| --- | --- | --- |
| PE9 | the owner creates the organisation (or it's upgraded to this version); she's its first owner. Mere is an admin, Ben a bookkeeper. | **the owner has payroll access** from the start, recorded in the audit log as given by "system". Mere and Ben don't, even though Mere is an admin. |
| PE10 | Ben (bookkeeper, no payroll access) opens Payroll › Employees, and tries the employee, pay rate, allocation and group APIs. | He sees "You need payroll access to see payroll. Ask an admin to give it to you in Settings › Payroll access." and no data; every payroll API answers 403 with that message, for reading and changing. |
| PE11 | Mere (admin) opens Settings › Payroll access and gives it to herself, then to Ben. Later she removes Ben's. Ben tries to give himself access. A viewer is given access. | Mere and then Ben can see payroll once given it; the audit log shows "payroll access given" to each, by Mere, with the time. After removal Ben is refused again (PE10), and the audit log shows it. Ben can't give access (admins only, 403). Giving it to a viewer is refused ("needs the bookkeeper role or higher"). Removing access from the last member who has it (and the bookkeeper role or higher to use it) is refused, so there's always someone. |
| PE12 | Ben, who has payroll access, is removed from the organisation and added again later. | When he's added again **he has no payroll access** until an admin gives it to him again; the removal is in the audit log. |
| PE13 | Ben, who has payroll access, is moved from bookkeeper to viewer and later back to bookkeeper; separately, he is removed from the organisation. | Moving him below bookkeeper or removing him **takes his payroll access away at once**, with the reason in the audit log, so moving him back doesn't bring it back; an admin has to give it again. Trying to make a change you're not allowed to (an admin removing an owner) changes nothing, including payroll access. |

No IRD number, bank account or pay amount is ever written into an audit
event: allocation events record the effective date and the percentages,
rate events the effective date and pay basis.

### Not supported yet (refused rather than guessed)

- Choosing an R&D activity on the allocation screen: the API accepts one
  (RDTI stage R2), but the screen doesn't offer it yet.
- Allocations by pay item (e.g. overtime to a different department) and
  timesheets overriding the default split: stages P3 and P9.
- Changing or deleting a saved allocation or pay rate: save a new one with
  the same effective date instead.

### Questions for the owner (allocation, pay rates and payroll access), decided

The questions asked, and their answers, are kept below.

- A pay period that spans an allocation change (PE6, a monthly pay with a
  move on 15 September): charge the whole pay by the allocation in effect on
  the period's end date, its pay date, or split it by days in each part?
- Once pay runs exist, should an allocation or rate dated before the last
  posted pay run be refused, or treated as back pay (P12)?
- One employee group per employee (as built, like the usual employee group), or
  several groups each?
- Should a pay group set the employee's pay frequency (and later their pay
  calendar), rather than having to match it as built?
- Should removing the last person with payroll access be allowed if an
  owner does it (it's refused as built)?
- Should a viewer with payroll access be able to read payroll (refused as
  built: payroll needs bookkeeper as well)?
- Leftover cents in a split go to the lines with the largest part cut off,
  the earlier line first on a tie (PE3, PE4). Is that right, or should they
  always go to the biggest line, or the last line?
- Should a line be allowed with no Department, Class, Location or project
  (refused as built, PE5)?
- When someone with payroll access is moved down to viewer, should their
  access be removed then (as built it stays, unused, until an admin removes
  it or they're moved back up)?

If you change behaviour, change the example, the test and the code together.
If a scenario isn't covered here, stop and ask for a decision before coding it.

All amounts are NZD with 2 decimal places unless stated.

## NZ payroll: IRD rates and calculations (examples not yet approved by the owner)

Stage P2 of payroll. The owner hasn't approved these. They cover IRD's
rates and the calculations for **one ordinary pay**; there are no pay runs,
journals or payslips yet. Every figure comes from IRD's **Payroll
Calculations & Business Rules Specification** ("the spec") for the pay
date's tax year, read on 1 Oct 2026 (the 2025-26 edition, version 1.0 of 1
April 2025, and the 2026-27 edition, version 1.0 of 24 March 2026). The
documents' names, editions, URLs and SHA-256 hashes are in
`src/lib/payroll/rates/2025-26.ts` and `2026-27.ts`. The examples are
IRD's own wherever IRD gives one: from the spec, the PAYE deduction tables
**IR340** (weekly and fortnightly) and **IR341** (four-weekly and monthly),
April 2025 and April 2026 editions, the **IR335** Employer's guide
(September 2026) and the **KS4** KiwiSaver employer guide (April 2026).
Page numbers are the printed ones. "Truncate" means drop the digits, as
IRD's rules say: never round.

Tests: `tests/unit/payroll-rates.test.ts` (PR1, and checks on the data
files), `tests/unit/payroll-calculations.test.ts` (PR2-PR15) and
`tests/unit/payroll-ird-tables.test.ts` (PR16).

- **PR1 Rates by pay date.** Each edition covers pay dates 1 April to 31
  March: a pay dated 31 Mar 2026 uses 2025-26 rates and one dated 1 Apr 2026
  uses 2026-27 rates. Each value in a file also has its own date range, so a
  rate IRD changes part way through a year is a second entry. Pay dates
  before 1 Apr 2025 or after 31 Mar 2027 are refused ("Not supported yet
  (refused rather than guessed): Tohyee has no IRD payroll rates for pay
  dates on 2027-04-01"), never carried forward.
  Rates in the files (spec section 2 and 5):

  | | 2025-26 | 2026-27 |
  | --- | --- | --- |
  | Income tax (from 31 July 2024, both) | 10.5% to $15,600; 17.5% to $53,500 (less $1,092.00); 30% to $78,100 (less $7,779.50); 33% to $180,000 (less $10,122.50); 39% above (less $20,922.50) | same |
  | ACC earners' levy | 1.67%, maximum liable earnings $152,790, maximum levy $2,551.59 | 1.75%, $156,641, $2,741.22 |
  | IETC (ME codes) | $520 from $24,000; reduces by 13c a dollar above $66,000; none from $70,000 | same |
  | Secondary codes SB, S, SH, ST, SA | 10.5%, 17.5%, 30%, 33%, 39% plus the levy (12.17%, 19.17%, 31.67%, 34.67%, 40.67%) | plus the levy (12.25%, 19.25%, 31.75%, 34.75%, 40.75%) |
  | ND, NSW, CAE and EDW | 45%, 10.5%, 17.5%, 17.5% plus the levy (46.67%, 12.17%, 19.17%) | plus the levy (46.75%, 12.25%, 19.25%) |
  | Student loan | 12% over $24,128 a year: $464 a week, $928 a fortnight, $1,856 four-weekly, $2,010.66 a month | same |
  | KiwiSaver employee rates | 3% (default), 4%, 6%, 8%, 10% | 3.5% (default), 4%, 6%, 8%, 10%; 3% with a temporary rate reduction |
  | KiwiSaver employer minimum | 3% | 3.5% (3% allowed with a temporary rate reduction) |
  | ESCT (from 1 April 2025, both) | 10.5% to $18,720; 17.5% to $64,200; 30% to $93,720; 33% to $216,000; 39% above | same |

- **PR2 M and M SL (spec 5.2).** IRD's ESS example 4 (2026-27 spec page 42;
  2025-26 spec page 37): tax code M SL, four-weekly salary $3,500.00.
  Annual income $3,500 x 13 = $45,500 (cents dropped). Tax $45,500 x 17.5% -
  $1,092 = $6,870.50; ACC levy $45,500 x 1.75% = $796.25; total $7,666.75; a
  week $7,666.75 / 52 = $147.4375, truncated **$147.43**; four-weekly
  $147.43 x 52 / 13 = **$589.72 PAYE**, as IRD shows. With the 2025-26
  levy (1.67%, $759.85) the same pay is $146.73 a week and **$586.92**, as
  the 2025-26 spec shows. M SL's PAYE is the same as M's.
- **PR3 More M pays from IRD.** Weekly, 2025-26: $500.03 is **$74.85** and
  $515.03 is **$77.72** (spec 5.20.2: the RD 68 example, 2025-26 page 83);
  $600.00 is **$94.02** (KS4 page 11). Weekly, 2026-27: $600.00 is **$94.50**
  (IR340 April 2026 page 20); $880.00 is **$148.40** (IR335 page 28, Lani).
  Fortnightly, 2026-27: $2,000.00 is **$343.00** (IR340 page 128).
- **PR4 ACC earners' levy.** The annual levy is annual income x the rate,
  not rounded, below the maximum liable earnings, and the maximum levy from
  it (spec 5.2 step 4): 2026-27, $45,500 is **796.25**, $156,640 is
  **2741.2** and $156,641 or more is **2741.22**; 2025-26, $45,500 is
  **759.85** and $26,001 is **434.2167**. Annual income must be whole
  dollars. IRD's rules include the levy in PAYE and never split a pay's PAYE
  into tax and levy, so neither does Tohyee. Above the maximum: IR341 April
  2026 page 103, four-weekly $15,504.00 on M: annual $201,552, tax
  $57,682.78 + levy $2,741.22 = $60,424.00, $1,162.00 a week, **$4,648.00**
  four-weekly, as IRD's example shows.
- **PR5 ME (spec 5.3).** As M, less the IETC. Weekly, 2026-27: $600.00 is
  annual $31,200, IETC $520: ($4,368.00 + $546.00 - $520) / 52 =
  **$84.50** (IR340 page 20). $1,280.00 is annual $66,560, IETC $520 - $560
  x 13% = $447.20: **$248.19** against M's $256.79 (IR340 page 37). From
  $70,000 a year ME is the same as M ($3,013.00 a week: **$852.34** both,
  IR340 page 81).
- **PR6 Secondary codes (spec 5.6).** Pay truncated to whole dollars x (the
  code's rate + the levy), truncated to cents; no annualising. IR340 April
  2026 page 213, weekly $457.00: SB **55.98**, S **87.97**, SH **145.09**, ST
  **158.80**, SA **186.22**. IR341 April 2026 page 286: four-weekly
  $15,504.00 on SA is $15,504 x 40.75% = **$6,317.88**. Each SL code's PAYE
  is the same as its code without SL.
- **PR7 ND (spec 5.8).** 46.75% of whole dollars in 2026-27: IR335 page 13,
  Brad's $860 week is **$402.05**. In 2025-26 (46.67%) the same pay is
  **$401.36**.
- **PR8 NSW (spec 5.5).** 10.5% plus the levy, on whole dollars: Mike's
  $960.00 in 2026-27 is $100.80 tax + $16.80 levy = **$117.60** (2026-27 spec
  page 26); his $800.00 in 2025-26 is $84.00 + $13.36 = **$97.36** (2025-26
  spec page 20).
- **PR9 CAE and EDW (spec 5.7).** 17.5% plus the levy, on whole dollars:
  $457.89 is $457 x 19.25% = **$87.97** in 2026-27 and $457 x 19.17% =
  **$87.60** in 2025-26.
- **PR10 Student loan on main income (spec 5.4).** Pay truncated to whole
  dollars; nothing at or below the pay period threshold; otherwise 12% of
  the excess, truncated to cents. Four-weekly $3,500.00: ($3,500 - $1,856) x
  12% = **$197.28** (ESS example 4, both years). Weekly $464.00 is **0.00**,
  $464.99 is **0.00** (cents dropped) and $465.00 is **0.12** (IR340 April
  2026 page 17). Monthly $2,600.00: ($2,600 - $2,010.66) x 12% = $70.7208,
  **$70.72** (IR341 April 2026 page 116). Four-weekly $15,504.00:
  **$1,637.76** (IR341 page 103).
- **PR11 Student loan on secondary income (spec 5.6).** 12% of whole
  dollars, no threshold: weekly $457.00 on S SL is **$54.84** (IR340 page
  213); four-weekly $15,504.00 on SA SL is **$1,860.48** (IR341 page 286).
  Codes without SL (M, ME, SB-SA, ND, NSW, CAE, EDW) deduct **0.00**.
- **PR12 KiwiSaver employee deductions.** Gross (with its cents) x the rate,
  truncated to cents: 4% of $500.03 is $20.00012, **$20.00** (spec 5.20.2);
  3.5% of $3,500.00 is **$122.50** (ESS example 4); 3.5% of $600.00 is
  **$21.00** (KS4 page 11); 3.5% of $465.00 is $16.275, **$16.27** (IR340
  page 17). Only IRD's rates are accepted: 3.5% is refused for a pay dated
  in 2025-26; in 2026-27, 3% is refused unless the employee has a temporary
  rate reduction (then only 3% is accepted).
- **PR13 KiwiSaver employer contributions.** Gross x the rate, truncated to
  cents: 3% of $500.03 is $15.0009, **$15.00** (spec 5.20.2, 2025-26); 3.5% of
  $2,600.00 is **$91.00** (KS4 page 12); 10% of $800.00 is **$80.00** (IR335
  page 28). Below the minimum is refused: 3% for a pay dated 1 Apr 2026 or
  later, unless the employee has a temporary rate reduction (KS4 page 16:
  the employer can then reduce to 3%). Higher (voluntary) rates are allowed.
- **PR14 ESCT rate.** The ESCT rate threshold amount (last year's salary or
  wages plus gross employer contributions, or the employer's estimate) is an
  input; Tohyee doesn't estimate it. $54,216.00 is **17.5%** (spec 5.21.1);
  $14,425.88 is **10.5%**, $23,577.43 and $38,625.00 are **17.5%** (spec
  5.21.2); $48,300 is **17.5%** and $72,450 is **30%** (IR335 page 27).
  $18,720.00 is 10.5% and $18,721.00 is 17.5%; $18,720.50 falls between two
  of IRD's bands and is refused. $216,001 is 39%.
- **PR15 ESCT on a contribution (spec 5.21.3).** The contribution truncated
  to whole dollars x the ESCT rate, truncated to cents; the net contribution
  is the contribution with its cents less the ESCT. $122.50 at 17.5%: $122 x
  17.5% = **$21.35**, net **$101.15** (ESS example 4, 2026-27); $105.00 at
  17.5%: **$18.37**, net **$86.63** (2025-26). $79.04 at 17.5%: $79 x 17.5% =
  $13.825, **$13.82**, and $39.52: **$6.82** (spec 5.21.4). $24.00 at 17.5%:
  **$4.20**, net **$19.80** (spec 5.21.5). $91.00 at 17.5%: **$15.92**, net
  **$75.08**, and $91.17: **$15.92**, net **$75.25** (IR341 April 2026 pages
  116-117).
- **PR16 IRD's PAYE tables.** 976 rows of IR340 and IR341 (April 2025 and
  April 2026; every 97th row of each table, its last row and the rows either
  side of each tax, levy, IETC and student loan threshold) are in
  `tests/fixtures/ird-paye-tables.json` with their page numbers. For each
  row Tohyee's M, ME and SL (or SB-SA and SL), KiwiSaver at every rate, and
  net employer contribution and ESCT at every ESCT rate match IRD's figures
  exactly.
- **PR13b A temporary rate reduction approved by IRD**. Under Payroll › Employees, Hemi's KiwiSaver has
  "Temporary rate reduction approved by IRD", from **1 Apr 2026** to **31
  Mar 2027** (the dates on IRD's approval). His pay dated 15 May 2026,
  gross $1,000.00, takes **$30.00** at 3% and the employer contributes
  **$30.00** at 3% (PR12, PR13). Approving keeps the reduction with his
  pay, like his bank account (PSLIP7). A pay dated after 31 Mar 2027 at 3%
  is refused, as for anyone without one. Pays dated before 1 Apr 2026 don't
  need it (3% was the rate then). Who set it, and when, is in the audit
  history; setting it counts as changing payroll details (PRUN7b).

### Not supported yet (refused rather than guessed)

- Pay dates outside 1 Apr 2025 to 31 Mar 2027 (no edition covers them).
- Tax codes STC (tailored tax codes, which need the IR23 certificate's
  rate) and WT (schedular payments); student loan special deduction rates
  (SDR), Commissioner (SLCIR) and voluntary (SLBOR) deductions.
- Pay frequencies other than weekly, fortnightly, four-weekly and monthly.
- Gross pay, contributions or threshold amounts below zero.
- ESCT rate threshold amounts between two bands (e.g. $18,720.50).

Not built in this stage (not refusals: there's no function for them yet):
extra pays (bonuses, lump sums, back pay, pay on leaving), employee share
schemes, employer contributions taxed as salary (RD 68), estimating the
ESCT rate threshold amount, which employees must have employer
contributions (under 16 or over 65, savings suspensions, complying funds),
payroll giving, child support. Pay runs, journals, payslips and payday
filing are later stages.

### Decided (NZ payroll rates)



- **Out-of-date IRD examples.** The 2026-27 spec's RD 68 example (page 88)
  and KS4 (April 2026, page 11) still show 2025-26 figures; the tests use
  them for 2025-26 only.
- **ESCT rounding** follows the spec (5.20.6, 5.21.3) and IR341: the
  contribution in whole dollars, truncated ($15.92, net $75.08), not KS4's or
  IR335's rounded worked examples.
- **The 3.5% employer minimum** applies to every pay dated 1 April 2026 or
  later, even if most of its period was in March. The spec also says "first
  full pay", but IRD's KiwiSaver changes page settles it: "all pay days from
  1 April ... even if your pay period covers before and after 1 April".
- **Every rate is picked by the pay date**, PAYE included (IR340 Aug 2024
  applied new rates to pay "paid on or after 31 July 2024").
- **ESCT threshold amounts between bands** (e.g. $18,720.50) stay refused;
  IRD's bands are whole dollars, so enter a whole-dollar estimate.
- **4% from 1 April 2028** (spec 2.3) will come with the edition that covers
  it.

## NZ payroll — pay runs (examples not yet approved by the owner)

Stage P3 of payroll. The owner hasn't approved these. A **pay run** pays
one pay group for one pay period: a draft gets a line per employee from
their pay rate, people running pay add earnings and deductions, Tohyee
calculates PAYE, student loan, KiwiSaver and ESCT with the P2 functions
(rates by pay date), and **approving** posts **one journal**
dated the pay date, with each employee's costs split by their cost
allocation on the pay date. Approved pay runs are never changed; voiding
posts the exact reversal. Paying wages and IRD (P4), payslips (P5),
payday filing (P6), leave (P8), timesheets (P9) and payroll reports (P10)
are later stages.

Sources, law first: IRD's **Payroll Calculations & Business Rules
Specification 2026-27** ("the spec", the edition in
`src/lib/payroll/rates/2026-27.ts`) for what each kind of pay is subject
to: PAYE is on taxable earnings, including all taxable allowances, and not
on non-taxable allowances or reimbursements (spec 5.7, 5.11: "Exclude
non-taxable amounts"); IRD's PAYE includes the ACC earners' levy and the
student loan deduction is on the same pay (5.2, 5.4); KiwiSaver deductions
and employer contributions are on gross salary or wages, which includes
overtime and "any other remuneration" but not reimbursements or
accommodation allowances (4.5.1); ESCT is on the employer's contribution
(5.20-5.21). The figures in PRUN3 are the spec's own (Employee Share
Scheme example 4, page 42, the pay before the ESS amount). Then
ERP software for how pay items and pay runs post: each payroll item has its own
expense or liability account and committing a payroll batch posts gross
wages to expense, withholdings and employer contributions to liabilities and
net pay as owed to employees
(Creating Payroll Items,
Payroll Item Types,
Viewing Payroll Batches);
paycheck lines take each employee's Department, Class and Location
(PE3-PE6). Where ERP software (a US payroll) has no NZ answer, common NZ payroll software:
earnings rates, deductions and reimbursements as pay items
(Add a custom pay item,
About deductions),
and draft, approve and post a pay run
(Process a pay run and pay employees).
The agent sandbox couldn't open the other products' help sites, so those
pages were found by web search and not read in full; check them before
approving.

Tests: `tests/unit/payroll-pay-calculation.test.ts` (the pure per-employee
calculation, PRUN1-PRUN4, PRUN8) and
`tests/integration/payroll-pay-runs.test.ts` (PRUN1-PRUN11, against
PostgreSQL and the API routes).

### Pay items (set-up)

Each pay item has a category, a kind, its account, and its tax treatment.
The kinds and their treatment follow the spec; admins pick a kind, a name and
an account, and (for allowances) whether it's taxable and whether it counts
for KiwiSaver. Taxable means subject to PAYE, the ACC earners' levy and the
student loan deduction together (IRD's PAYE includes the levy, and the
student loan deduction is on all PAYE income); there's no kind that is only
some of those.

| Pay item (starting set) | Category | Kind | Account | PAYE, ACC levy, student loan | KiwiSaver | ESCT |
| --- | --- | --- | --- | --- | --- | --- |
| Ordinary time | Earnings | Ordinary time (hours x rate, or the salary for the period) | 6200 Wages and salaries | Yes | Yes | — |
| Overtime | Earnings | Overtime, hours x hourly rate x 1.5 | 6200 Wages and salaries | Yes | Yes | — |
| Allowance (taxable) | Earnings | Allowance, an amount | 6200 Wages and salaries | Yes | Yes | — |
| Holiday pay | Earnings | Holiday pay, an amount typed for now (stage P8 calculates it) | 6200 Wages and salaries | Yes | Yes | — |
| Reimbursement | Earnings | Reimbursement of actual costs, an amount | 6070 General expenses | No | No | — |
| Union fees | Deduction | After-tax deduction, an amount | 2250 Payroll deductions payable | — | — | — |
| KiwiSaver employer contribution | Employer contribution | KiwiSaver employer contribution, calculated | 6210 KiwiSaver employer contributions | No (ESCT instead) | — | Yes |

New organisations also get these liability accounts, and existing ones get
them at the code shown or the next free code after it: **2200 PAYE
payable** (marked as the PAYE account, including the ACC earners' levy),
**2210 KiwiSaver payable** (employee deductions and employer contributions
net of ESCT), **2220 ESCT payable**, **2230 Student loan payable**, **2240
Wages payable** (net pay owed to employees until it's paid, P4) and **2250
Payroll deductions payable**.

- **PRUN10 Pay items.** Every organisation starts with the set above. Mere
  (an admin with payroll access) adds "Tool allowance", an allowance,
  taxable, counting for KiwiSaver, to 6200; and "Meal allowance
  (non-taxable)", an allowance that isn't taxable, to 6200 (an allowance
  that isn't taxable doesn't count for KiwiSaver either). Ben (a bookkeeper
  with payroll access) can see pay items but can't add or change them
  (admins only). Earnings and employer contributions go to expense or
  direct costs accounts; deductions to liability accounts. Names are unique.
  Ordinary time and the KiwiSaver employer contribution can't be archived or
  changed except their name and account; other items can be archived, which
  keeps them on earlier pay runs. Refused (see PRUN8): leave, child
  support, payroll giving, employer contributions other than KiwiSaver, a
  reimbursement that is taxed, and a taxable item that isn't subject to the
  ACC earners' levy or student loan (other than Redundancy, P12). Extra
  pays, back pay and final pays came in P12 (XP1-XP14).

### Drafts

- **PRUN11 A draft.** Ben creates a pay run for pay group "Fortnightly
  salaries" for the period **28 Sep 2026 to 11 Oct 2026**, pay date **14 Oct
  2026**. The period is the group's frequency long (7, 14 or 28 days; a
  monthly period is a calendar month starting on the 1st). The draft has a
  line per employee in the group who isn't archived, started on or before
  11 Oct 2026 and hadn't finished before 28 Sep 2026: an employee on a
  salary gets Ordinary time of their annual salary divided by 52, 26, 13 or
  12, rounded half up to the cent (70,000.00 / 26 = 2,692.3077 → **2,692.31**);
  an hourly employee gets Ordinary time of their ordinary hours a week x 1,
  2 or 4 weeks at their hourly rate (a monthly hourly employee starts at 0
  hours to fill in). Hours x rate is rounded half up to the cent. The rate
  is the one in effect for the period (PE7). A second pay run for the same
  group and period start is refused unless the first was voided. A draft
  calculates from the employee's current details every time it's opened, so
  a fixed tax code or KiwiSaver rate shows straight away; approving keeps a
  copy of what it was calculated from. Drafts can be deleted, and an
  employee can be left out of a draft.

### Worked pay runs

- **PRUN1 Fortnightly salaries, split 60/40.** Pay group "Fortnightly
  salaries", period 28 Sep to 11 Oct 2026, pay date 14 Oct 2026 (2026-27
  rates).

  | | Hemi Walker | Kiri Tane | Total |
  | --- | --- | --- | --- |
  | Pay | $70,000.00 a year | $52,000.00 a year | |
  | Tax code, KiwiSaver | M; enrolled, 3.5% employee, 3.5% employer, ESCT 30% | M; not enrolled | |
  | Cost allocation on 14 Oct 2026 | 60% Sales, 40% Operations | 100% Sales | |
  | Ordinary time (gross) | 2,692.31 | 2,000.00 | 4,692.31 |
  | PAYE (incl. ACC earners' levy) | 555.58 | 343.00 | 898.58 |
  | Student loan | 0.00 | 0.00 | 0.00 |
  | KiwiSaver employee (3.5%) | 94.23 | 0.00 | 94.23 |
  | After-tax deductions | 0.00 | 0.00 | 0.00 |
  | **Net pay** | **2,042.50** | **1,657.00** | **3,699.50** |
  | KiwiSaver employer (3.5%, gross) | 94.23 | 0.00 | 94.23 |
  | ESCT (30% of $94) | 28.20 | 0.00 | 28.20 |
  | KiwiSaver employer, net of ESCT | 66.03 | 0.00 | 66.03 |
  | **Employer cost** (gross + employer KiwiSaver) | **2,786.54** | **2,000.00** | **4,786.54** |

  Hemi's ESCT rate is 30% because his ESCT rate threshold amount is
  $70,000 + 3.5% = $72,450 (spec 5.21.1, the 30% band is $64,201 to
  $93,720). Kiri's PAYE is IR340's fortnightly row for $2,000. Hemi's costs
  are split 60/40 with the largest-remainder rule (PE3): ordinary time
  2,692.31 → **1,615.39** Sales and **1,076.92** Operations; KiwiSaver
  employer 94.23 → **56.54** Sales and **37.69** Operations.

  Approving posts one journal, PAYRUN-1, dated 14 Oct 2026, origin
  "payroll", description "Pay run PAYRUN-1: Fortnightly salaries, 28 Sep
  2026 to 11 Oct 2026". Lines are by pay item, account and tracking, never
  by employee:

  | Account | Description | Department | Debit | Credit |
  | --- | --- | --- | --- | --- |
  | 6200 Wages and salaries | Ordinary time | Sales | 3,615.39 | |
  | 6200 Wages and salaries | Ordinary time | Operations | 1,076.92 | |
  | 6210 KiwiSaver employer contributions | KiwiSaver employer contribution | Sales | 56.54 | |
  | 6210 KiwiSaver employer contributions | KiwiSaver employer contribution | Operations | 37.69 | |
  | 2200 PAYE payable | PAYE | | | 898.58 |
  | 2210 KiwiSaver payable | KiwiSaver | | | 160.26 |
  | 2220 ESCT payable | ESCT | | | 28.20 |
  | 2240 Wages payable | Net pay | | | 3,699.50 |
  | **Total** | | | **4,786.54** | **4,786.54** |

  KiwiSaver payable is the employee's 94.23 plus the employer's 66.03 net.
  Tohyee also keeps, for people with payroll access only, each employee's
  share of each debit line (Hemi's 1,615.39, Kiri's 2,000.00 and so on), so
  the split can be checked and later reports can use it.

- **PRUN2 Hourly, overtime, an allowance, a deduction and a
  reimbursement.** Sione Fifita is paid weekly in pay group "Weekly wages":
  $22.50 an hour, 32 ordinary hours a week, tax code M, KiwiSaver 4%
  employee and 3.5% employer, ESCT 17.5% (threshold about $37,440 +
  3.5%), union fees, allocation 100% Operations on project "Cafe rebrand".
  Period 5 Oct to 11 Oct 2026, pay date 14 Oct 2026.

  | Pay item | Hours x rate | Amount |
  | --- | --- | --- |
  | Ordinary time | 32 x 22.50 | 720.00 |
  | Overtime | 4 x 33.75 (22.50 x 1.5) | 135.00 |
  | Tool allowance (taxable, counts for KiwiSaver) | | 25.00 |
  | Reimbursement (fuel receipt, not taxable) | | 42.60 |
  | **Gross** | | **922.60** |
  | Taxable earnings (and KiwiSaver earnings) | | 880.00 |
  | PAYE (IR335's weekly $880.00 example, Lani) | | 148.40 |
  | KiwiSaver employee (4% of 880.00) | | 35.20 |
  | Union fees | | 8.50 |
  | **Net pay** (922.60 − 148.40 − 35.20 − 8.50) | | **730.50** |
  | KiwiSaver employer (3.5% of 880.00) | | 30.80 |
  | ESCT (17.5% of $30) | | 5.25 |
  | KiwiSaver employer net | | 25.55 |
  | **Employer cost** (922.60 + 30.80) | | **953.40** |

  Journal PAYRUN-2, 14 Oct 2026: Dr 6200 "Ordinary time (project Cafe
  rebrand)" 720.00, Dr 6200 "Overtime (project Cafe rebrand)" 135.00, Dr
  6200 "Tool allowance (project Cafe rebrand)" 25.00, Dr 6070
  "Reimbursement (project Cafe rebrand)" 42.60, Dr 6210 "KiwiSaver employer
  contribution (project Cafe rebrand)" 30.80, all tagged Operations; Cr 2200
  PAYE 148.40, Cr 2210 KiwiSaver 60.75 (35.20 + 25.55), Cr 2220 ESCT 5.25,
  Cr 2250 "Union fees" 8.50, Cr 2240 Net pay 730.50; total **953.40**.
  Journal lines have no project column, so the project is in the line's
  description and on the payroll posting kept with the pay run.
  **Rounding:** 3.3 hours of overtime is 3.3 x 33.75 = 111.375 →
  **111.38** (half up, once, on hours x rate).

- **PRUN3 Student loan and KiwiSaver 3.5% employer with ESCT (IRD's
  figures).** Aroha Ngata, four-weekly, $3,500.00 a period ($45,500.00 a
  year), tax code M SL, KiwiSaver 3.5% and 3.5% employer, ESCT 17.5%,
  allocation 100% Sales. Pay group "Four-weekly", period 14 Sep to 11 Oct
  2026, pay date 14 Oct 2026. The spec's ESS example 4 (page 42) has the
  same pay before its share-scheme amount: PAYE **589.72**, student loan
  **197.28**, KiwiSaver employee **122.50**, employer gross 122.50, ESCT
  **21.35**, employer net **101.15**. Net pay 3,500.00 − 589.72 − 197.28 −
  122.50 = **2,590.50**; employer cost **3,622.50**. Journal: Dr 6200
  Ordinary time Sales 3,500.00, Dr 6210 Sales 122.50; Cr 2200 PAYE 589.72,
  Cr 2230 Student loan 197.28, Cr 2210 KiwiSaver 223.65 (122.50 + 101.15),
  Cr 2220 ESCT 21.35, Cr 2240 Net pay 2,590.50; total 3,622.50. If Aroha's
  student loan box is ticked but her tax code is M (or the other way
  round), the pay run refuses to calculate her: "Aroha Ngata has a student
  loan but tax code M has no SL. Fix their tax code or student loan under
  Employees." (IRD's student loan deduction follows the tax code, 5.4.)

- **PRUN4 Pay date 1 April 2026, across the KiwiSaver change.**
  Hemi (as PRUN1, but set up in March with KiwiSaver **3%** employee and **3%**
  employer, the 2025-26 defaults), pay group "Fortnightly salaries", period
  **19 Mar to 1 Apr 2026**. With pay date **1 Apr 2026** the 2026-27 rates
  apply to the whole pay, even though most of the period is in March: the
  draft shows Hemi's problem "3% isn't a KiwiSaver employee rate on
  2026-04-01: use 3.5%, 4%, 6%, 8%, 10%." and approving is refused. (The
  3% employer rate is also refused: "The compulsory KiwiSaver employer
  contribution on 2026-04-01 is at least 3.5%.") Tohyee doesn't move him to
  3.5% by itself. With the pay date moved to **31 Mar
  2026** (2025-26 rates) the same pay calculates: PAYE **553.44**, KiwiSaver
  employee 3% **80.76**, employer 3% **80.76**, ESCT 30% **24.00** (of $80;
  threshold $70,000 + 3% = $72,100), employer net **56.76**, net pay
  **2,058.11**. After Hemi's rates are updated to 3.5%/3.5%, pay date 1 Apr
  2026 gives PRUN1's figures for Hemi: PAYE 555.58, KiwiSaver 94.23 and
  94.23, ESCT 28.20, net pay 2,042.50.

### Approving, locks and voiding

- **PRUN5 Approving in a locked period is refused.** The lock date is 31 Oct
  2026 and a draft pay run has pay date 28 Oct 2026. Approving is refused
  with "2026-10-28 is in a locked period (locked up to 2026-10-31). Use a
  later date, or ask an owner or admin to reopen the period on Period
  close."; the pay run stays a draft and no journal is posted.

- **PRUN6 Void.** PRUN1's pay run is voided on **20 Oct 2026**: Tohyee posts
  journal VOID-PAYRUN-1 dated 20 Oct 2026, the exact reversal of PAYRUN-1
  (every line, tag and description, debit and credit swapped, total
  4,786.54), marked as PAYRUN-1's reversal, and the pay run becomes Voided.
  A void date before the pay date is refused ("The void date can't be before
  the pay date (2026-10-14)."), and so is a void date in a locked period.
  Approved and voided pay runs can't be edited, deleted or approved again
  ("PAYRUN-1 is approved, so it can't be changed. Void it and run the pay
  again."); the database refuses it too. After the void, a new pay run for
  the same group and period can be created. The journals can't be corrected
  from the ledger ("posted by a pay run … void the pay run").

- **PRUN7 Approver must be different (optional).** Under Payroll › Pay
  items, an admin can turn on "The person who approves a pay run must be
  different from whoever prepared it". With it on, Ben (who created or
  changed the draft) is refused: "You prepared this pay run, so someone else
  has to approve it." the owner, who didn't touch it, can approve. With it off
  (the default), Ben can approve his own pay run. Who prepared and approved
  is taken from the signed-in user, never from the request.
- **PRUN7b Changing an employee counts as preparing**. With PRUN7's setting on, Ana prepares PAYRUN-7, which
  includes Hemi. While it's a draft, Ben changes Hemi's bank account (or
  his tax code, student loan, KiwiSaver rates or reduction, ESCT rate or a
  pay rate): what PAYRUN-7 pays now depends on Ben's change, so Ben is
  counted as preparing it. Ben approving PAYRUN-7 is refused: "You changed
  Hemi Walker's payroll details while PAYRUN-7 was a draft, so someone else
  has to approve it." Ana is refused as before; the owner, who touched neither,
  approves. Changes to someone not on the draft, or made before the draft
  was created, don't count. With the setting off, nothing changes.

### Refused and access

- **PRUN8 Refused rather than guessed.** Each of these is refused with "Not
  supported yet (refused rather than guessed)" and what it is:
  - pay items for leave (Holidays Act, stage P8; holiday pay is a typed
    amount for now), child support, payroll giving, and employer
    contributions other than KiwiSaver (extra pays, back pay and final pays
    came in P12, XP1-XP14);
  - someone on a salary who **starts after the period starts** or (since
    P12) **finishes before it ends** (part of a period); a **pay rate that
    changes inside the period**; a monthly
    period that doesn't start on the 1st. A finish date or pay rate change
    inside the period entered after the draft was made shows as that
    employee's problem on the draft, so it can't be approved. Someone
    moved to another pay group isn't paid twice: a pay run for days they're
    already paid for on another pay run (not voided) is refused ("Moe Mover
    is already paid for 2026-10-05 to 2026-10-11 on PAYRUN-7. Take them off
    one of the pay runs (or void it).");
  - calculating an employee whose tax code the rates don't support (STC,
    WT; from P2), whose student loan box disagrees with their tax code, or
    whose employer KiwiSaver contribution has no ESCT rate set;
  - negative amounts (corrections and back pay), and approving a pay run
    where anyone's net pay would be below zero.
  The draft shows each employee's problem; approving is refused until
  they're fixed.

- **PRUN9 Payroll access and what others see.** Everything about
  pay items and pay runs (reading them too) needs payroll access and at
  least the bookkeeper role; Ben without payroll access gets "You need
  payroll access to see payroll…" (403). Pay run journals show only totals
  by account and tracking: line descriptions are pay item names (and a
  project), never employee names, and the per-employee split is only on the
  pay run. Audit events (pay run created, changed, approved, voided; pay
  item added or changed) never contain IRD numbers, bank accounts or pay
  amounts, and the "journal posted" audit event for a pay run leaves out its
  total.

### Questions for the owner (pay runs), decided

The questions asked, and their answers, are kept below.

1. **KiwiSaver 3% → 3.5% on 1 April 2026.** Tohyee refuses a pay dated on or
   after 1 April at 3% (PRUN4) rather than moving people to 3.5% itself.
   Should it offer to update them?
2. **Pay rate changes inside a period** are refused (PRUN8); should Tohyee
   pro-rate by days, by working days or by hours?
3. **Allocation date.** Costs are split by the allocation on the **pay
   date**, as the task says, not the period end. Agreed?
4. **Salary per period** is annual / 52, 26, 13 or 12 rounded half up; hours
   x rate rounded half up. IRD truncates PAYE and contributions but says
   nothing about the pay itself. Agreed?
5. **Separate IRD liability accounts** (PAYE, KiwiSaver, ESCT, student loan),
   or one "PAYE and deductions payable" as some NZ charts have?
6. **Projects** go in the journal line's description (journal lines have no
   project field) and on the payroll postings. Enough until project costing
   reads payroll?
7. **Monthly hourly employees** start at 0 hours. Should it be weekly hours x
   52 / 12?
8. **Approver rule** covers whoever created or changed the draft. Should it
   also apply to admins and owners?
9. **One journal line per pay item** (e.g. Ordinary time and Overtime both on
   6200 are separate lines). Or one line per account?
10. **Monthly periods** must be calendar months. Do any clients pay monthly
    on other days (e.g. the 15th to the 14th)?
11. **Pay date before the period ends** (paying in advance) is allowed; a
    pay date before the period starts is refused. Agreed?
12. **Leaving someone out of a draft** can't be undone on that draft (delete
    the draft and start again). Is a way to add someone back needed?
13. **Splitting one pay item differently** from the employee's allocation
    (e.g. overtime always to one department) isn't built. Needed before
    timesheets (P9)?

## Payroll reports (examples not yet approved by the owner)

Stage P10 of payroll, built by Claude on 2 Oct 2026; the owner hasn't
approved these. **Payroll › Reports** has six reports, all read-only (they
post nothing and change nothing), all for people with **payroll access**
(and the bookkeeper role or higher): labour cost, the payroll summary, the
reconciliation to the ledger, headcount and FTE, each employee's earnings
history, and the PAYE, KiwiSaver and student loan summary. Every figure
comes from **approved pay runs' stored figures** (what approving kept:
each employee's totals, lines and postings) and the **shares each pay run
used** to split its costs (the default allocation, P3, or approved
timesheets, P9); nothing is recalculated from today's rates, allocations
or timesheets. Dates are **pay dates**. Each report can be
exported as CSV; an export is recorded in the audit log without any
figures.

Sources: there's no law on payroll reports beyond keeping the records
(Holidays Act s 81, the wage and time record, the payday filing rules);
IRD's rules decide the PAYE, KiwiSaver and student loan figures (PF1-PF4) and IRD periods by pay date (PPAY4). Then **ERP software**: a summary of pay by pay item for a date range, grouped by type
(Payroll Summary Report);
the Payroll Summary by Employee report earnings, deductions and contributions per employee, gross to net and grouping by department
(Payroll Summary by Employee);
the Payroll Liability report shows the unpaid liability per pay item and leaving out what's been paid
(Payroll Liability Report);
the Payroll Journal report the journal for each pay
(Payroll Journal Report);
all read 2 Oct 2026. ERP software has no headcount or FTE report in that list
(Payroll Reports and Workbooks).
**other accounting software** Payroll NZ has a "Payroll Activity Summary" and a "Payroll
Employee Summary" report, but other accounting software's help pages
(Payroll Activity Summary report)
load with script and couldn't be read by our tools on 2 Oct 2026, so
nothing here rests on what they say (**unverified**).

Tests: `tests/unit/payroll-reports.test.ts` (the pure rules: FTE, months,
grouping and CSV) and `tests/integration/payroll-reports.test.ts`
(PREP1-PREP8, against PostgreSQL and the API routes).

**The example company** is Harbour Cafe Ltd from the pay run examples:
advanced features on, Departments **Sales** and **Operations**, the project
**Cafe rebrand**, the "Tool allowance" pay item (PRUN10), payday filing set
up as in PF1, paying IRD monthly, bank account **1000**. Allocations: Hemi
Walker 60% Sales, 40% Operations; Kiri Tane 100% Sales; Sione Fifita 100%
Operations on Cafe rebrand; Aroha Ngata 100% Sales. In **October 2026**:

| Pay run | Pay group | Pay date | What it is | Status |
| --- | --- | --- | --- | --- |
| PAYRUN-1 | Fortnightly salaries | 14 Oct 2026 | PRUN1 (Hemi and Kiri) | approved, its EI file made on 14 Oct (PF1), then **voided on 20 Oct 2026** (PRUN6) |
| PAYRUN-2 | Weekly wages | 14 Oct 2026 | PRUN2 (Sione) | approved, EI file made |
| PAYRUN-3 | Four-weekly | 14 Oct 2026 | PRUN3 (Aroha) | approved, EI file made |
| PAYRUN-4 | Fortnightly salaries | 14 Oct 2026 | PRUN1 run again after the void: the same figures | approved 20 Oct, **no EI file made yet** |

Wages paid (P4): **WAGES-1** PAYRUN-2's 730.50 on 14 Oct, **WAGES-2**
PAYRUN-3's 2,590.50 on 14 Oct, **WAGES-3** PAYRUN-4's 3,699.50 on 21 Oct.
IRD paid for October on **20 Nov 2026** (**IRD-1**, 2,333.44: PAYE
1,636.70, student loan 197.28, KiwiSaver 444.66, ESCT 54.80). One manual
journal, **ACCRUAL-OCT** on 31 Oct 2026: Dr 6200 Wages and salaries 500.00,
Cr 2240 Wages payable 500.00 ("Wages accrued 26-31 Oct").

### Labour cost

Labour cost is what approved pay runs **charged** (their postings: each
employee's share of each debit line of the pay run's journal), for
earnings and the employer KiwiSaver contribution (gross, ESCT included, as
posted), **not reimbursements**, which are shown on their own line
. Grouped by Department, project, R&D activity, pay item or
employee, with a column for each pay item, and filtered by any of
Department, project, R&D activity, employee and pay item together. The
Department, project and R&D activity are those of the share each posting
came from.

- **PREP1 Labour cost by Department, October 2026.** 1-31 Oct 2026, by
  Department. PAYRUN-1 is voided, so it's left out (PAYRUN-4 has the same
  figures); the screen lists it under "Voided pay runs, not counted".

  | Department | Ordinary time | Overtime | Tool allowance | KiwiSaver employer contribution | Labour cost |
  | --- | ---: | ---: | ---: | ---: | ---: |
  | Operations | 1,796.92 | 135.00 | 25.00 | 68.49 | **2,025.41** |
  | Sales | 7,115.39 | | | 179.04 | **7,294.43** |
  | **Total** | **8,912.31** | **135.00** | **25.00** | **247.53** | **9,319.84** |

  Sales: ordinary time Hemi 1,615.39 (60%) + Kiri 2,000.00 + Aroha
  3,500.00 = 7,115.39; employer KiwiSaver Hemi 56.54 + Aroha 122.50 =
  179.04. Operations: Hemi 1,076.92 (40%) + Sione 720.00 = 1,796.92;
  Sione's overtime 135.00 and tool allowance 25.00; employer KiwiSaver Hemi
  37.69 + Sione 30.80 = 68.49. **Reimbursements (not labour cost): 42.60**
  (Sione's fuel, Operations). Labour cost plus reimbursements, 9,362.44, is
  the three pay runs' employer cost (4,786.54 + 953.40 + 3,622.50) and
  their journals' debits.
  - **By project**: Cafe rebrand **910.80** (720.00 + 135.00 + 25.00 +
    30.80), No project **8,409.04**; total 9,319.84.
  - **By pay item**: Ordinary time 8,912.31, Overtime 135.00, Tool
    allowance 25.00, KiwiSaver employer contribution 247.53.
  - **By employee**: Aroha Ngata 3,622.50, Hemi Walker 2,786.54, Kiri Tane
    2,000.00, Sione Fifita 910.80.
  - **Filters together**: Department Operations and pay item Ordinary time
    gives **1,796.92**; employee Hemi Walker by Department gives Operations
    **1,114.61** (1,076.92 + 37.69), Sales **1,671.93** (1,615.39 +
    56.54), total 2,786.54; Department Sales and project Cafe rebrand gives
    nothing ("No labour cost matches").
  - Groups are in name order with "No Department" (or "No project", "No
    R&D activity") last; pay item columns are in the pay items' order and
    only those with an amount are shown.

- **PREP2 Labour cost by R&D activity, from timesheet shares (TS5).** Kea
  Sensors Ltd (the timesheet examples): pay run for 6-19 Jul 2026, pay date
  22 Jul 2026, with both of Ben Tait's weeks approved first (TS5). Hana
  Rewi's pay was split by her allocation (100% C1); Ben's by his
  timesheets, not his 60/40 allocation. 1-31 Jul 2026, by R&D activity:

  | R&D activity | Ordinary time | KiwiSaver employer contribution | Labour cost |
  | --- | ---: | ---: | ---: |
  | C1 Prototype and field-test a low-power soil-moisture sensor | 3,300.00 | 84.00 | **3,384.00** |
  | No R&D activity | 1,100.00 | | **1,100.00** |
  | **Total** | **4,400.00** | **84.00** | **4,484.00** |

  C1 is Hana's 2,400.00 + 84.00 and Ben's 900.00 (36 of his 80 timesheet
  hours); "No R&D activity" is Ben's Operations 800.00 and Taieri soil
  survey 300.00. By Department: Operations **800.00**, No Department
  **3,684.00**. By project: Taieri soil survey **300.00**, No project
  **4,184.00**. Filtered to C1 and Ben Tait: **900.00**. Had Ben's
  timesheets been approved after the pay run (TS9), the report would still
  show what was posted (his allocation's 1,200.00 to C1): it reads the
  shares the pay run kept, never today's timesheets or allocation. These
  are what was charged, not the R&D claim: the claim (Tax › R&D claim
  report) rounds each R&D share down and applies's 100% rule
  (TS5-TS7).

  Pay runs approved before timesheets (P9) kept no shares: their
  Department is the posting's Department tag and their project the
  posting's project, and their R&D activity shows as "Not recorded (pay
  run approved before timesheets)".

### Payroll summary

- **PREP3 Payroll summary, October 2026.** Each approved pay run paid
  1-31 Oct 2026 with its stored totals, gross to net and the employer's
  costs, then the totals, then the totals by pay item:

  | | PAYRUN-2 | PAYRUN-3 | PAYRUN-4 | **Total** |
  | --- | ---: | ---: | ---: | ---: |
  | Pay group | Weekly wages | Four-weekly | Fortnightly salaries | |
  | Employees | 1 | 1 | 2 | 4 |
  | Gross | 922.60 | 3,500.00 | 4,692.31 | **9,114.91** |
  | of which taxable | 880.00 | 3,500.00 | 4,692.31 | **9,072.31** |
  | of which not taxable | 42.60 | 0.00 | 0.00 | **42.60** |
  | PAYE (incl. ACC earners' levy) | 148.40 | 589.72 | 898.58 | **1,636.70** |
  | Student loan | 0.00 | 197.28 | 0.00 | **197.28** |
  | KiwiSaver employee | 35.20 | 122.50 | 94.23 | **251.93** |
  | Other deductions | 8.50 | 0.00 | 0.00 | **8.50** |
  | **Net pay** | 730.50 | 2,590.50 | 3,699.50 | **7,020.50** |
  | KiwiSaver employer (gross) | 30.80 | 122.50 | 94.23 | **247.53** |
  | ESCT | 5.25 | 21.35 | 28.20 | **54.80** |
  | KiwiSaver employer, net of ESCT | 25.55 | 101.15 | 66.03 | **192.73** |
  | **Employer cost** | 953.40 | 3,622.50 | 4,786.54 | **9,362.44** |

  Gross less PAYE, student loan, KiwiSaver and deductions is net pay
  (9,114.91 − 1,636.70 − 197.28 − 251.93 − 8.50 = 7,020.50); employer
  cost is gross plus the employer KiwiSaver contribution (9,114.91 +
  247.53). By pay item: Ordinary time **8,912.31** (32.00 hours, Sione's;
  salaries are amounts), Overtime **135.00** (4.00 hours), Tool allowance
  **25.00**, Reimbursement **42.60**, Union fees (deduction) **8.50**,
  KiwiSaver employer contribution **247.53**. "Voided pay runs, not
  counted": PAYRUN-1, pay date 14 Oct 2026, voided 20 Oct 2026. With the
  employee filter Sione Fifita, only his figures (PAYRUN-2's column) are
  counted. The other filters (Department, project, R&D activity) don't
  apply: PAYE and net pay aren't split by Department.

### Reconciliation to the ledger

- **PREP4 Payroll against the ledger, October 2026.** For each payroll
  account (each pay item's account, the accounts approved pay runs
  posted to, and the PAYE, student loan, KiwiSaver, ESCT and wages
  payable accounts), the **payroll figure** for 1-31 Oct 2026 against the
  account's **ledger movement** in the same dates, the difference, and
  every journal that explains it. Expense accounts are
  debits less credits; liability accounts credits less debits. The payroll
  figure is: for expense accounts, the postings of approved pay runs paid
  in the dates; for IRD liabilities, what those pay runs credited less IRD
  payments dated in the dates; for wages payable, their net pay less wage
  payments dated in the dates; for deduction accounts, the deductions.

  | Account | Payroll | Ledger | Difference | Explained by |
  | --- | ---: | ---: | ---: | --- |
  | 6070 General expenses | 42.60 | 42.60 | 0.00 | |
  | 6200 Wages and salaries | 9,072.31 | 9,572.31 | **500.00** | PAYRUN-1 (voided pay run) 4,692.31; VOID-PAYRUN-1 (voided pay run) −4,692.31; Manual journal ACCRUAL-OCT 500.00 |
  | 6210 KiwiSaver employer contributions | 247.53 | 247.53 | 0.00 | PAYRUN-1 94.23; VOID-PAYRUN-1 −94.23 |
  | 2200 PAYE payable | 1,636.70 | 1,636.70 | 0.00 | PAYRUN-1 898.58; VOID-PAYRUN-1 −898.58 |
  | 2210 KiwiSaver payable | 444.66 | 444.66 | 0.00 | PAYRUN-1 160.26; VOID-PAYRUN-1 −160.26 |
  | 2220 ESCT payable | 54.80 | 54.80 | 0.00 | PAYRUN-1 28.20; VOID-PAYRUN-1 −28.20 |
  | 2230 Student loan payable | 197.28 | 197.28 | 0.00 | |
  | 2240 Wages payable | 0.00 | 500.00 | **500.00** | PAYRUN-1 3,699.50; VOID-PAYRUN-1 −3,699.50; Manual journal ACCRUAL-OCT 500.00 |
  | 2250 Payroll deductions payable | 8.50 | 8.50 | 0.00 | |

  Wages payable's payroll figure is net pay 7,020.50 less WAGES-1, WAGES-2
  and WAGES-3 (7,020.50) = 0.00. KiwiSaver payable's 444.66 is the
  employees' 251.93 plus the employer's 192.73 net. **Not explained: 0.00
  on every account.** The journals from the counted pay runs (PAYRUN-2,
  -3, -4) and payments (WAGES-1 to -3) aren't listed: they are the payroll
  figure. A journal on a payroll account from anything else is listed with
  its date, reference, where it came from and its amount on that account:
  a voided pay run or payment (both its journals, which cancel when both
  fall in the dates), a manual journal, or another document (a bill coded
  to 6070, say, which shows that 6070 is also used outside payroll). If a
  difference isn't covered by those journals (for example a deduction pay
  item whose account was changed after pay runs used the old one), the
  rest is shown as **not explained**, with that reason as a hint.
  For **1 Oct to 30 Nov 2026**, IRD-1 (20 Nov) counts too: PAYE's payroll
  figure is 1,636.70 − 1,636.70 = 0.00 and so is its ledger movement, and
  likewise student loan, KiwiSaver and ESCT.

### Headcount and FTE

FTE is an employee's usual weekly hours ÷ the **standard week** (40.00
hours unless another is entered on the report), to 4 decimal places,
rounded half up, at most 1.0000. Employees on a salary have no usual hours
in Tohyee, so they count as **1.0000, marked "assumed (salary)"**
. Who's employed on a date is from their start and finish
dates; their usual hours from the pay rate in effect on that date (PE7);
their Department from the allocation in effect on that date: FTE is split
by its percentages, and headcount goes to the Department with the biggest
share (the first line if two are equal), as on the employee list.

- **PREP5 Headcount and FTE.** Sione Fifita's finish date is set to **15
  Nov 2026**, and **Tama Rangi** (hourly, **20.00** hours a week, 100%
  Operations, Weekly wages) starts on **2 Nov 2026**.

  **At 14 Oct 2026** (standard week 40.00):

  | Employee | Pay | Usual hours | FTE | Department |
  | --- | --- | ---: | ---: | --- |
  | Aroha Ngata | salary | | 1.0000 (assumed) | Sales |
  | Hemi Walker | salary | | 1.0000 (assumed) | Sales 60%, Operations 40% |
  | Kiri Tane | salary | | 1.0000 (assumed) | Sales |
  | Sione Fifita | hourly | 32.00 | 0.8000 | Operations |
  | **Total** | | | **3.8000**, headcount **4** | |

  By Department: Sales headcount **3**, FTE **2.6000** (Hemi 0.6000 +
  Kiri 1.0000 + Aroha 1.0000); Operations headcount **1**, FTE **1.2000**
  (Hemi 0.4000 + Sione 0.8000). With a standard week of **37.50**, Sione is
  32 ÷ 37.5 = 0.85333… → **0.8533** and the total **3.8533**. Someone on
  45.00 hours counts **1.0000**.

  **By month, October to November 2026** (each month's figures at its last
  day):

  | Month | Headcount | FTE | Started | Finished | Paid in the month |
  | --- | ---: | ---: | ---: | ---: | ---: |
  | Oct 2026 | 4 | 3.8000 | 0 | 0 | 4 |
  | Nov 2026 | 4 | 3.5000 | 1 (Tama Rangi) | 1 (Sione Fifita) | 0 |

  November: Hemi, Kiri and Aroha 1.0000 each and Tama 20 ÷ 40 = 0.5000;
  Sione finished on 15 Nov. "Paid in the month" counts the employees on
  approved pay runs paid in it (none in November here). An archived
  employee with no finish date is still counted and is flagged "archived
  but no finish date" so it can be fixed.

### Employee earnings history

- **PREP6 Earnings history, October 2026.** For each employee (or one,
  with the employee filter), each approved pay run paid in the dates: pay
  date, pay run, period, each pay item line as stored (hours × rate or an
  amount), then gross, taxable, PAYE, student loan, KiwiSaver, deductions,
  net pay, employer KiwiSaver, ESCT and employer cost, and the employee's
  totals. Names are as kept on each pay run. **Sione Fifita**:

  | Pay date | Pay run | Period | Pay item | Hours | Rate | Amount |
  | --- | --- | --- | --- | ---: | ---: | ---: |
  | 14 Oct 2026 | PAYRUN-2 | 5-11 Oct 2026 | Ordinary time | 32.00 | 22.50 | 720.00 |
  | | | | Overtime | 4.00 | 33.75 | 135.00 |
  | | | | Tool allowance | | | 25.00 |
  | | | | Reimbursement (Fuel receipt) | | | 42.60 |
  | | | | Union fees (deduction) | | | 8.50 |

  Gross 922.60, taxable 880.00, PAYE 148.40, student loan 0.00, KiwiSaver
  35.20, deductions 8.50, **net pay 730.50**, employer KiwiSaver 30.80,
  ESCT 5.25, **employer cost 953.40**. **Hemi Walker**: PAYRUN-4 only
  (14 Oct 2026, Ordinary time 2,692.31; gross 2,692.31, PAYE 555.58,
  KiwiSaver 94.23, net pay 2,042.50, employer KiwiSaver 94.23, ESCT 28.20,
  employer cost 2,786.54); PAYRUN-1 is listed as voided, not counted. With
  the pay item filter Overtime, only Sione's overtime line is shown and his
  totals are unchanged (they're the pay run's stored totals).

### PAYE, KiwiSaver and student loan

- **PREP7 By month, tied to the payday filing files and IRD payments.**
  For each month (by pay date), what approved pay runs deducted and owe IRD,
  which is what each pay run's employment information file says (: the same stored figures), and what was paid to IRD for the IRD
  periods in that month. October 2026, paying IRD monthly:

  | | Deducted (EI files) | Paid to IRD (IRD-1, 20 Nov) | Owing |
  | --- | ---: | ---: | ---: |
  | Taxable gross earnings | 9,072.31 | | |
  | PAYE (incl. ACC earners' levy) | 1,636.70 | 1,636.70 | 0.00 |
  | Student loan | 197.28 | 197.28 | 0.00 |
  | KiwiSaver employee deductions | 251.93 | | |
  | KiwiSaver employer, net of ESCT | 192.73 | | |
  | KiwiSaver together | 444.66 | 444.66 | 0.00 |
  | ESCT | 54.80 | 54.80 | 0.00 |
  | **Total deducted** | **2,333.44** | **2,333.44** | **0.00** |

  2,333.44 is PF4's total for 14 Oct 2026 and PPAY4's shape. IRD pays
  KiwiSaver as one liability, so it's compared together. The month lists
  each pay run's file: PAYRUN-2 and PAYRUN-3 "file made", **PAYRUN-4 "no
  employment information file made in Tohyee"**, and **PAYRUN-1 "voided
  after its file was made: amend the employment information in myIR"**
  (from the audit log's "payroll_payday_filing.made" events; Tohyee doesn't know what was uploaded). Before IRD-1, October owes
  2,333.44 and the due date 20 Nov 2026 is shown. November 2026 has nothing
  deducted or paid. For a twice-monthly payer, a month's paid figure is the
  IRD payments for both of its halves.

### Access, exports and refusals

- **PREP8 Access, exports and what's refused.** Every report and export
  needs the bookkeeper role and payroll access: Noah (bookkeeper, no
  payroll access) and Vic (viewer) get "You need payroll access to see
  payroll…" (403); Mere (admin with payroll access) can. People without
  payroll access see payroll only in the ledger, as totals by pay item,
  account and Department. Exporting a report gives a CSV file
  (`payroll-labour-cost-2026-10-01-to-2026-10-31.csv` for PREP1; one row
  per line shown, amounts as plain numbers) and records one audit event,
  "payroll_report.exported", with the report, the dates, the filters'
  record ids, the number of rows and the file's SHA-256, **never an amount
  or a name**. Running or exporting a report posts nothing. Refused with a
  reason: a start date after the end date ("The start date must be on or
  before the end date."); a range over 5 years ("Choose 5 years or less.");
  a standard week of 0, over 168 hours or with more than 2 decimals; an
  unknown report, Department, project, R&D activity, employee or pay item.

### Not built yet (refused rather than guessed)

- **Leave reports** (balances, liability by Department): stage P8.
- **Budgets for wages** (workforce budgets): stage P11.
- Reports **by pay period** (accruing pay to the period it was earned in)
  rather than by pay date.
- **Hours** by Department or activity from timesheets on the labour cost
  report (the timesheets screen has them).
- A view of department totals for people without payroll access beyond
  the profit and loss.
- Recording that an employment information file was **uploaded** or
  accepted by IRD.

- **PREP9 Saved standard week and salaried usual hours**. From PREP5's people at 14 Oct 2026: Kiri Tane (salary) gets leave
  settings with a fixed usual week of 7.5 hours Monday to Thursday,
  **30.00** hours; she now counts 30 ÷ 40 = **0.7500**, not assumed, and the
  total is 3.8000 − 1.0000 + 0.7500 = **3.5500**. An admin saves a
  standard week of **37.50** (Payroll › Pay items › Weeks); the report with
  no week typed then uses it: Kiri 30 ÷ 37.5 = **0.8000**, Sione 32 ÷ 37.5
  = **0.8533**, Aroha and Hemi 1.0000 assumed, total **3.6533**. A week typed
  on the report (40) is still used for that report.

### Questions for the owner (payroll reports), decided

The questions asked, and their answers, are kept below.

1. **Standard week.** FTE uses 40.00 hours a week unless another is typed
   on the report. Should each organisation save its own (and could it
   differ by pay group)?
2. **Salaried staff's hours.** Salaried employees count as 1.0000 FTE
   ("assumed") because Tohyee doesn't record their usual hours. Add usual
   hours to salaried employees' pay rates so part-time salaries count
   properly?
3. **FTE over 1.** Someone on 45 hours counts 1.0000, not 1.1250. OK?
4. **Reimbursements** are left out of labour cost (shown on their own
   line). Agreed?
5. **Pay date or pay period?** Every report is by pay date (as IRD and the
   ledger are). Do you want labour cost by the period worked as well?
6. **Pay runs approved before timesheets** show "R&D activity not
   recorded" here; the R&D claim works their R&D share out from the
   allocation they used. Should labour cost do the same?
7. **Exports** record who exported what and when, without figures. Should
   exports also need a second permission?

## Extra pays, back pay and final pays (examples not yet approved by the owner)

Stage P12 of payroll, built by Claude on 2 Oct 2026; the owner hasn't
approved these. Bonuses and other lump sums, back pay and the extra pays on
an employee's last pay are taxed under IRD's **extra pay** rules instead of
the ordinary PAYE calculation, and reported in the pay they're paid in. Holiday pay owed on finishing was **not calculated** until leave
(P8) was built (XP12); since P8 (2 Oct 2026) Tohyee works it out for
employees whose leave it keeps (HL15, HL16), and it stays
typed, as XP12 shows, only for employees whose leave it doesn't keep.

Sources, law first (all read 2 Oct 2026 through Claude's web fetch tool,
which returns IRD's PDFs through a summarising model, so wording below is
ours and each figure was asked for separately; check the PDFs before
approving):

- IRD's **Payroll Calculations & Business Rules Specification 2026-27**
  ("the spec", the edition in `src/lib/payroll/rates/2026-27.ts`), section
  **5.11 Extra pay (lump sum)** (5.11.1 primary income, 5.11.2 secondary
  income, 5.11.3 lowest rate flag, from page 43) and **5.12 Taxation when
  employment ends**; section **4.5.1** for what counts for KiwiSaver
  ("bonuses, commissions, gratuities, overtime payments, and any other
  remuneration"; not "Redundancy payments").
  - 5.11.1 step 2 (student loan): "Calculate pay for pay period, including
    normal pay and extra pay. Include lump sum payments which are paid as
    annual or special bonuses, retiring or redundancy payments, gratuities
    or back pay. Exclude non-taxable amounts", then the usual threshold,
    truncating to whole dollars and the deduction to cents.
  - Step 3.1: "the value of the PAYE income payments made in the four weeks
    prior to, and inclusive of the day on which the extra pay is paid",
    not including "any other amounts of extra pay"; four weekly pays, two
    fortnightly pays or one four-weekly pay × 13, one monthly pay × 12,
    "other circumstances" all payments in the four weeks × 13. Step 3.2:
    "Drop cents from the grossed-up amount". Steps 3.3-3.11: the rate from
    the grossed-up amount: up to $15,600 10.5%; $15,601-$53,500 17.5%;
    $53,501-$78,100 30%; $78,101-$180,000 33%; over $180,000 39% (the
    income tax brackets). The extra pay × the rate, "Do not round".
  - Step 4 (ACC earners' levy, 1.75%, maximum liable earnings $156,641):
    4.1 redundancy, retirement allowance or ESS: $0.00; 4.2 grossed-up
    amount not over $156,641: extra pay × 1.75%; 4.3 annualised income
    not over $156,641 and grossed-up over it: ($156,641 − annualised) ×
    1.75%; 4.4 annualised over $156,641: $0.00.
  - Step 5: "5.1 Add ACC Earners' Levy and tax deducted. Do not round this
    figure. 5.2 Truncate amount to whole cents."
  - 5.11.2: the same with the code's **low threshold amount** added to the
    annualised income: SB $0, S $15,601, SH $53,501, ST $78,101,
    SA $180,001.
  - 5.11.3: if "the lowest rate of tax was used in the calculation of the
    tax on an extra pay amount", enter "1" on the electronic return (the
    employment information file's field 14, `docs/sources/ird-payday-filing-file-spec.md`).
  - 5.12: "if the extra pay includes an amount that arises from the ending
    of the employee's employment", the tax is on the extra pay plus "the
    annualised value of the PAYE income payments for the last 2 pay periods
    before the PAYE income payment for the extra pay", the "two most recent
    paid pay periods", payments made out of cycle not included: weekly
    × 26, fortnightly × 13, four-weekly × 6.5, monthly × 6; then the same
    rate, levy and truncation steps.
- IRD's **Employer's guide IR335** (September 2026, pages 37-42): extra
  pays include "annual bonuses, special bonuses, retiring payments,
  redundancy payments, back pay, holiday pay paid in addition to the
  regular pay for the pay period, exit inducement payments, gratuities,
  payments for accepting restrictive covenants, employee share scheme
  benefits"; "Overtime or any regular payments are not lump sum payments";
  "Unless the lump sum payment is for redundancy, deduct and pay employee
  KiwiSaver deductions, net employer contributions and ESCT as usual"; and
  an employee "may ask you to tax their lump sum payment at a higher rate".
- IRD's pages
  [Lump sum payments](https://www.ird.govt.nz/employing-staff/payday-filing/non-standard-filing-of-employment-information/lump-sum-payments)
  (last updated 27 Jan 2026: back pay, including backpaid holiday pay, is
  a lump sum, reported in the period it's paid),
  [Calculate PAYE for a lump sum payment](https://www.ird.govt.nz/employing-staff/payday-filing/non-standard-filing-of-employment-information/lump-sum-payments/calculate-paye-for-a-lump-sum-payment)
  (18 May 2026: "CAE/EDW: use the lump sum method"; "NSW, ND and
  tailored tax codes: use the usual rate") and
  [... at end of employment](https://www.ird.govt.nz/employing-staff/payday-filing/non-standard-filing-of-employment-information/lump-sum-payments/calculate-paye-for-a-lump-sum-payment-end-of-employment)
  (20 Apr 2026: "you must calculate other lump sum payments together with
  the lump sum paid when an employee ends employment").
- ERP software has no New Zealand payroll, so it has no answer here. other accounting software
  Payroll NZ's help pages load by script and couldn't be read
  (**unverified**).

Tests: `tests/unit/payroll-extra-pays.test.ts` (IRD's examples, XP1-XP7,
and the pure per-employee calculation) and
`tests/integration/payroll-extra-pays.test.ts` (XP8-XP14, against
PostgreSQL and the API routes).

### Pay items (set-up)

Admins with payroll access add these kinds under Payroll › Pay items, each
with its own account:

| Kind | Taxed as | PAYE | ACC levy | Student loan | KiwiSaver, ESCT | Where |
| --- | --- | --- | --- | --- | --- | --- |
| Extra pay (bonus, gratuity, lump sum) | Extra pay (5.11) | Yes | Yes | Yes | Yes | Any pay that isn't a final pay with a termination item |
| Back pay | Extra pay (5.11) | Yes | Yes | Yes | Yes | Typed, or worked out from pay rate history (XP10) |
| Holiday pay on finishing (worked out outside Tohyee) | End of employment (5.12) | Yes | Yes | Yes | Yes | Only on a final pay (XP12) |
| Redundancy | End of employment (5.12) | Yes | No (step 4.1) | Yes (step 2) | No (4.5.1) | Only on a final pay (XP13) |

A regular bonus or commission (paid every pay) isn't an extra pay (IR335):
it's an allowance.

### IRD's own examples (pure calculation)

The calculation's input is the extra pay, the part of it liable for the
ACC levy, the annualised income (before the low threshold) and the tax
code; its output is the tax on the extra pay (levy included), the rate and
whether the lowest rate was used. All on pay dates in 2026-27.

- **XP1 Bonus, levy partly over the maximum (spec 5.11.1 example 1).**
  Tax code M. Last four weeks $10,000.00, bonus $30,000.56. Annualised
  $10,000.00 × 13 = $130,000.00; grossed-up $160,000.56 → $160,000 → 33%.
  Tax $30,000.56 × 33% = $9,900.1848. Levy: annualised $130,000 is under
  $156,641 and grossed-up over it, so ($156,641 − $130,000) × 1.75% =
  $466.2175. **Total $10,366.40** (step 5: $10,366.4023 truncated once).
  **Conflict found:** IRD's printed example truncates each part and adds
  them, "$9,900.18" + "$466.21" "= $10,366.39", one cent less than its own
  steps 5.1-5.2. Tohyee follows the steps; question 1.
- **XP2 Bonus at 39%, no levy (example 2).** Last four weeks $15,000.00,
  bonus $15,000.00: annualised $195,000 is over $156,641, so no levy;
  grossed-up $210,000 → 39%. **Total $5,850.00.**
- **XP3 Signing bonus with no pay before it (example 3).** No PAYE income
  payments in the four weeks: annualised $0; bonus $10,000.00 →
  grossed-up $10,000 → 10.5% = $1,050.00; levy $10,000 × 1.75% =
  $175.00. **Total $1,225.00**, net $8,775.00, **lowest rate used**
  (EI field 14 = 1, XP9).
- **XP4 Secondary code SH (5.11.2 example 1).** Last four weeks $500.00,
  bonus $1,000.00. $500 × 13 = $6,500 + SH's low threshold $53,501 =
  $60,001; grossed-up $61,001 → 30% = $300.00; levy $17.50 (grossed-up
  under $156,641). **Total $317.50.**
- **XP5 Secondary code ST, levy partly over the maximum (5.11.2
  example 2).** Two fortnightly pays $2,300 + $2,395 = $4,695 × 13 =
  $61,035 + $78,101 = $139,136; bonus $40,000.00; grossed-up $179,136 →
  33% = $13,200.00; levy ($156,641 − $139,136) = $17,505 × 1.75% =
  $306.3375. **Total $13,506.33** (the spec prints $13,506.33; the two
  ways of truncating agree here).
- **XP6 End of employment (5.12 examples and IR335 page 40).**
  - Connor, weekly, redundancy $1,000.00, last two paid weeks $550 and
    $650: ($1,200) × 26 = $31,200; grossed-up $32,200 → 17.5% = $175.00;
    redundancy has no levy. **Total $175.00.**
  - Kelvin, weekly, $2,000.00 on leaving; the weeks ended 5 May $600 and
    12 May $500 are his two most recent *paid* periods (19 May was unpaid
    leave, $0, and 26 May is the final pay itself): $1,100 × 26 =
    $28,600; grossed-up $30,600 → 17.5% = $350.00 + levy $35.00.
    **Total $385.00.**
  - Tama (IR335), weekly, $400.00 on leaving, last two pays $1,000 +
    $1,000 × 26 = $52,000; grossed-up $52,400 → 17.5% + 1.75% =
    **$77.00.**
- **XP7 The rest of the pay (IR335 pages 40 and 42, and the codes).**
  - Heidi (IR335 page 40): last four weeks $6,150 × 13 = $79,950 + bonus
    $1,000 = $80,950 → 33% + 1.75%: **$347.50.**
  - Rama (IR335 page 42), fortnightly, M SL: pay $1,700.00 + taxable
    allowance $100.00 + lump sum $10,100.00. **Student loan on the pay for
    the period, extra pay included**: $11,900 − $928 = $10,972 × 12% =
    **$1,316.64**. (IR335 doesn't print Rama's tax; with his two
    fortnights at $1,800.00 the extra pay's tax is $3,600 × 13 = $46,800
    + $10,100 = $56,900 → 30% = $3,030.00 + levy $176.75 = $3,206.75, and
    the ordinary PAYE on $1,800.00 is $304.50, so PAYE is $3,511.25.)
  - **ND**: the usual flat rate, not the extra pay method (IRD's lump sum
    page): a $1,000.00 bonus at 45% + 1.75% = **$467.50**, lowest rate
    not flagged. **NSW** likewise at 10.5% + 1.75%.
  - **ME** is primary income (5.11.1 step 1 names ME SL) and gets no
    independent earner tax credit on the extra pay: Heidi on ME also pays
    $347.50.

### Extra pays and back pay in a pay run

Weekly wages, periods Monday to Sunday, paid the Wednesday after: week 1
5-11 Oct 2026 paid 14 Oct, week 2 12-18 Oct paid 21 Oct, week 3 19-25 Oct
paid 28 Oct, week 4 26 Oct-1 Nov paid 4 Nov. Weeks 1-3 are approved
before week 4 is made. Accounts: every pay item to 6200 Wages and salaries.
Mere (admin, payroll access) adds "Bonus" (Extra pay), "Back pay" (Back
pay), "Holiday pay on finishing" and "Redundancy".

- **XP8 A bonus in a normal pay (Heidi).** Heidi is salaried at $79,950
  a year ($1,537.50 a week), tax code M, KiwiSaver 3.5% / 3.5%, ESCT 30%.
  Weeks 1-3: $1,537.50 each, PAYE $339.61. Week 4: ordinary time
  $1,537.50 and a Bonus line $1,000.00. The four weeks to and including
  4 Nov hold four weekly pays (14, 21 and 28 Oct and this one): $6,150.00
  × 13 = $79,950.00 (the bonus isn't in it).
  | | Amount |
  | --- | --- |
  | Gross | $2,537.50 |
  | PAYE: ordinary pay $339.61 + extra pay $347.50 (33%) | $687.11 |
  | KiwiSaver employee, 3.5% of $2,537.50 | $88.81 |
  | Net pay | $1,761.58 |
  | KiwiSaver employer $88.81, ESCT ($88 × 30%) $26.40, net $62.41 | |
  The pay run shows "Extra pay $1,000.00 taxed at 33% (IRD's extra pay
  rules, four weeks' pay annualised: $79,950.00)". The journal debits
  Ordinary time and Bonus on separate lines (6200), as any pay item; P10's
  labour cost and payroll summary show Bonus as its own pay item.
- **XP9 Signing bonus in a first pay (Sam).** Sam starts 26 Oct, hourly.
  Week 4's draft has his ordinary time; Ben replaces it with one Bonus line
  $10,000.00 ("Signing bonus"). No PAYE income payments in the four weeks
  (his pay run has no ordinary pay): PAYE $1,225.00 (XP3), net
  $8,775.00. **EI file: field 14 (lump sum indicator) is 1** for Sam and 0
  for everyone else; his gross earnings include the bonus.
- **XP10 Back pay from a pay rate change (Rāwiri).** Rāwiri is hourly,
  $30.00 for 40 hours, tax code M. Weeks 1-3 paid $1,200.00 each (PAYE
  $231.39). After week 3 is approved, his new rate of $32.00 from 12 Oct
  (week 2) is added under Employees. Week 4's draft pays $32.00 × 40 =
  $1,280.00. **Add back pay** (pay item Back pay, the $32.00 rate):
  Tohyee finds the approved pay periods the rate covers that were paid at
  less (weeks 2 and 3, not week 1), and adds a line for each:
  - "Back pay for PAYRUN-2 (12 Oct to 18 Oct 2026): 40.00 h at $32.00
    instead of $30.00" $80.00;
  - the same for PAYRUN-3 (19-25 Oct) $80.00.
  Back pay is an extra pay (IR335), so: four weeks $1,200 × 3 + $1,280 =
  $4,880 × 13 = $63,440 + $160 = $63,600 → 30%: $48.00 + levy $2.80 =
  $50.80. PAYE $256.79 + $50.80 = **$307.59**; net **$1,132.41**.
  Adding back pay again on the same draft, or on a later draft once week 4
  is approved, is refused ("Not supported yet (refused rather than
  guessed): a second back pay for PAYRUN-2: Rāwiri Backpay already has back
  pay for it on PAYRUN-4."). Editing the employee's other lines keeps the back pay lines;
  "Remove back pay" takes them off. Back pay is worked out for **Ordinary
  time** (hours × the new rate, or the new salary for the period) and
  **Overtime paid at the old rate × its multiplier**; allowances aren't
  changed by a pay rate.
- **XP11 What back pay refuses.** "Not supported yet (refused rather than
  guessed)": a pay period with **holiday pay** in it (holiday pay on back
  pay needs leave, P8); a rate that starts **part-way through** a paid
  period; a rate **lower** than what was paid; a **change of basis**
  (hourly to salary); overtime at a typed rate; a period that already had
  back pay. A rate that starts on or after this draft's period owes no back
  pay ("No back pay is owed for that pay rate").
- **XP11b A salary period that wasn't paid in full** (5 Oct 2026: refuse rather than pro-rate). Mere's salary is $52,000.00 a year, weekly: $1,000.00
  a week. Week 2 paid her ordinary time as a typed amount, **$600.00**
  (two unpaid days). A new salary of $57,200.00 ($1,100.00 a week) is
  backdated to week 1. Back pay for week 2 would be $1,100.00 − $600.00 =
  $500.00, paying the unpaid days at the new rate, so it's refused instead:
  "Not supported yet (refused rather than guessed): back pay for PAYRUN-2:
  Mere Salary's ordinary pay that week was $600.00, not their full salary of
  $1,000.00. Work out its back pay and add it as an amount." (Tohyee uses
  the full name and "their", as its other messages do.) Weeks paid in full
  get their back pay as in XP10 ($100.00 each).

### Final pays

- **XP12 Holiday pay on finishing, worked out outside Tohyee (Tama).**
  Tama is hourly, $25.00 for 40 hours, tax code M; his finish date is
  1 Nov (week 4's last day). Drafts now include people finishing in the
  period (P3 refused them). Weeks 1-3: $1,000.00 each. Week 4: ordinary
  time $1,000.00 and "Holiday pay on finishing" $400.00, typed. The screen
  and payslip say **"Final pay: employment finishes on 1 Nov 2026.
  Tohyee doesn't keep Tama Finishing's leave, so holiday pay owed on
  finishing isn't calculated by Tohyee; work it out outside Tohyee and add
  it as Holiday pay on finishing."** (Changed 2 Oct 2026 by P8: the note
  said Tohyee didn't calculate it "until leave (P8) is built". Tama has no
  usual week in Tohyee, so his leave isn't kept.) Because the extra pay arises from his employment ending,
  the end-of-employment rule applies: his last two paid periods before
  this one (weeks 2 and 3) $2,000 × 26 = $52,000 + $400 → 19.25%:
  **$77.00** (XP6). PAYE $171.50 + $77.00 = $248.50; net $1,151.50.
  **EI file: field 6 (finish date) is 20261101.** Tohyee doesn't stop the
  pay run being approved without holiday pay (that would need a typed "handled" tick, which Tohyee doesn't add).
- **XP13 Redundancy (Connor).** Connor is hourly, $25.00, KiwiSaver
  3.5% / 3.5%, ESCT 17.5%; weeks 1-3 paid 22, 22 and 26 hours ($550,
  $550, $650). He finishes on Wednesday 28 Oct, so week 4's draft gives
  him **0 hours** with "Final pay: enter the hours worked to 28 Oct 2026"
  (a salaried employee finishing before the period ends is refused, as a
  part period). Ben enters 10 hours ($250.00) and Redundancy $1,000.00.
  Last two paid periods: $550 + $650 (XP6) → $175.00, no levy.
  | | Amount |
  | --- | --- |
  | Gross | $1,250.00 |
  | PAYE: ordinary $30.62 + extra pay $175.00 (17.5%) | $205.62 |
  | KiwiSaver employee, 3.5% of $250.00 (not the redundancy) | $8.75 |
  | Net pay | $1,035.63 |
  | KiwiSaver employer $8.75, ESCT $1.40, net $7.35 | |
  EI field 6 is 20261028. Redundancy isn't an R&D employee cost
  (IR1240's list has no redundancy), unlike Bonus, Back pay and Holiday
  pay on finishing.
- **XP14 Kelvin's unpaid week.** Kelvin, hourly $25.00: week 1 24 hours
  ($600), week 2 20 hours ($500), week 3 his ordinary time is set to
  $0.00 (unpaid leave); final pay week 4 (finishing 1 Nov) 22 hours
  ($550.00) and Holiday pay on finishing $2,000.00. The last two **paid**
  periods are weeks 2 and 1: $1,100 × 26 = $28,600 → $385.00 (XP6). PAYE
  $84.87 + $385.00 = $469.87.
- **XP15 Other circumstances** (spec 2026-27 5.11.1 step 3.1: "In other circumstances, add all PAYE income payments made to the employee in the four weeks prior and multiply by 13"). Nia New, hourly
  $25.00, weekly, tax code M, starts Mon 19 Oct 2026: week 1 (19-25 Oct)
  40 hours, $1,000.00; week 2 (26 Oct-1 Nov, paid Wed 4 Nov) 40 hours,
  $1,000.00 and a Bonus of $500.00. The four weeks to 4 Nov hold two weekly
  pays, not four, so it's "other circumstances": ($1,000.00 + $1,000.00) ×
  13 = **$26,000.00**; plus the bonus, $26,500, taxed at 17.5% plus the ACC
  earners' levy 1.75%: $500.00 × 19.25% = **$96.25**. With only **one** pay
  period paid (a first week's pay with a bonus) it's still refused: note 4
  says that pay "is the amount to be annualised" but not how.

### Not supported yet (refused rather than guessed)

Each is refused with "Not supported yet (refused rather than guessed)" and
what it is; on a draft it's that employee's problem, so the pay run can't
be approved until it's fixed:

- an extra pay when only one pay period was paid in the four weeks
  (weekly or fortnightly; note 4 doesn't say how it's annualised), or
  pays of another frequency (two or more pays of the right frequency
  that aren't the usual pattern are "other circumstances", XP15);
- an end-of-employment extra pay with fewer than two paid periods before
  the final pay, or one of them at another frequency;
- an extra pay or back pay on a final pay without holiday pay on finishing
  or redundancy (whether it "arises from the ending" decides the method);
  holiday pay on finishing or redundancy on a pay that isn't the
  employee's final pay;
- extra pays for CAE and EDW codes (IRD says use the lump sum method but
  not with which threshold), STC (already refused), redundancy for ND and
  NSW (their flat rate includes the levy);
- redundancy with other extra pays when the ACC levy's maximum falls inside
  them (which part uses the room under the maximum isn't said);
- a higher rate the employee asks for (IR335 allows it; not built);
- a separate pay run just for an extra pay (one pay run per pay group and period), and anything paid after the final pay;
- holiday pay on back pay (still refused after P8); back pay
  cases in XP11. (Calculating holiday pay owed on finishing came in P8.)

### Questions for the owner (extra pays, back pay and final pays), decided

The questions asked, and their answers, are kept below.

1. **One cent in IRD's example (XP1).** IRD's steps add the tax and the
   levy and truncate once ($10,366.40); its printed example truncates each
   ($10,366.39). Tohyee follows the steps. Ask IRD, or follow the example?
2. **Short four-week windows.** A weekly employee with only two pays in
   the four weeks is refused. Should Tohyee use IRD's "other
   circumstances" rule (all payments × 13), or annualise the pays it has?
3. **Extra pays on a final pay** without a termination item are refused.
   Is a bonus paid in someone's last pay usually "arising from the ending"
   (end-of-employment rule), or should the person running pay choose?
4. **Holiday pay on finishing** is typed and labelled "worked out outside
   Tohyee" until P8. Is that enough, or should final pays wait for P8?
   (Since P8 Tohyee works it out where it keeps the leave; typed only where it doesn't)
5. **Back pay for holiday pay periods** is refused until P8. Would you
   rather it paid back pay on the ordinary time and flagged the holiday
   pay? (Still refused after P8; the leave question was decided on 2 Oct 2026, because the law doesn't say whether a backdated rise changes holiday pay already paid. Paying only the ordinary time would leave that unanswered, so it stays refused too.)
6. **Hourly leavers start at 0 hours** when they finish before the period
   ends (starters still get the full period's hours, as P3 did). Agreed?
7. **Separate extra-pay pay runs** (a bonus paid on a different day) aren't
   possible. Needed?
8. **A higher rate on request** (IR335): add a per-employee elected rate?

## Payroll as an add-on (PAO1-PAO9; 18 Nov 2026; following common practice, not yet reviewed)

Tested in `tests/integration/payroll-add-on.test.ts`,
`tests/integration/accounting-module.test.ts`, `tests/unit/navigation.test.ts`
and `tests/unit/app-switcher.test.ts`. A made-up organisation pays Mere
Tipene $52,000 a year, fortnightly, KiwiSaver 3.5% and 3.5%, ESCT 17.5%.

- **PAO1 A module of its own.** Payroll has its own switch under Modules.
  It counts as an app that's on: with Accounting, CRM and Analytics off,
  Payroll on is enough; with all four off, the change is refused ("Keep at
  least one of Accounting, Payroll, CRM or Analytics on."). With Payroll
  off, every payroll action is refused ("Payroll is off for this
  organisation.") and its records are kept. Existing organisations keep
  what they had: Payroll on where Accounting is on.
- **PAO2 Where it shows.** With Accounting on, payroll is Accounting's
  Payroll menu, as before. With Accounting off and Payroll on, it's its own
  app in the app switcher, with Pay, People and reports, and Settings menus
  (bank file settings and payroll access included).
- **PAO3 A pay run without the books.** With Accounting off, the pay run
  for 28 Sep to 11 Oct 2026, paid 14 Oct, works out as always: gross
  **$2,000.00**, PAYE, KiwiSaver employee **$70.00**, employer KiwiSaver and
  ESCT. Approving it posts no journal and doesn't check the lock date. It's
  marked **Not in the books**. Its payslips and payday filing details are
  there as usual.
- **PAO4 Turning Accounting on later.** Pay runs approved while it was off
  stay history: they never post. What was owing when the books start
  (wages, PAYE, KiwiSaver) comes in through the opening balances, the usual
  way to start a set of books. Pay runs approved after it's on post as
  always.
- **PAO5 Voiding.** A pay run approved without the books voids without a
  journal, whether Accounting is on or off by then. One in the books needs
  Accounting on, because voiding reverses its journal.
- **PAO6 No paid status.** With Accounting off there's no bank feed to show
  wages or IRD were paid, so neither is recorded: recording a wage or IRD
  payment, or a leave liability posting, is refused ("Accounting is off").
  IRD payments shows what each period's pay runs make due and when.
- **PAO7 Costs kept for reports.** Without the books, a pay item needs no
  account. Each employee's costs are still kept by pay item, department,
  project and R&D activity, with the item's account if it has one, so the
  labour cost, summary, earnings, headcount and IRD reports work.
- **PAO8 Reconciliation needs the books.** The reconciliation to the
  ledger is refused while Accounting is off and isn't offered in Payroll ›
  Reports. With it on, it leaves out pay runs approved without the books.
- **PAO9 New organisations.** Payroll starts on with Accounting, and can be
  chosen on its own when an organisation is created.

## Employees from a file (EMI1-EMI8; 18 Nov 2026; following common practice, not yet reviewed)

Tested in `tests/integration/payroll-employee-import.test.ts`. A made-up HR
system export has the headings Employee #, First Name, Last Name, Work Email,
Hire Date, Termination Date, Job Title, Department, Pay rate, Pay type, Paid
per, Pay Schedule, IRD Number and Standard Hours.

- **EMI1 Preview first.** Payroll › Employees › Bring in employees from a
  file reads a CSV or Excel (.xlsx) file, up to 5 MB and 2,000 rows. A
  preview saves nothing; Bring in saves.
- **EMI2 Columns by heading.** Columns are matched by their headings (Hire
  Date to Start date, Pay Schedule to Pay frequency, Standard Hours to Hours
  per week and so on), and each match can be changed. A column Tohyee
  doesn't use (Employee #, Department) is left out.
- **EMI3 Dates.** Read day first (1/04/2025 is 1 April 2025) unless month
  first or year first is chosen.
- **EMI4 What the file hasn't got.** Tax code, KiwiSaver status and rates,
  student loan and pay frequency can each be chosen once for every row
  without one. Nothing is assumed: with none chosen, the row is refused
  ("KiwiSaver status is missing. Add a column for it, or choose one for
  everyone without it."). The IRD number has to be in the file.
- **EMI5 Pay frequency** from the words HR systems use: Weekly; Fortnightly,
  Every other week or Bi-weekly is fortnightly; Four-weekly; Monthly. Twice
  a month is refused (not a pay frequency Tohyee has).
- **EMI6 Pay.** "$62,000.00 NZD", Salary, per Year is a salary of
  **$62,000.00**. "28.50 NZD", Hourly, per Hour, 32 standard hours is
  **$28.50** an hour for **32** hours a week. An hourly row without hours is
  refused.
- **EMI7 Already here.** A row with the email of an employee already in
  Tohyee, or the same name and start date, is skipped. Bringing in the same
  file twice adds nobody.
- **EMI8 All or nothing.** Every row goes through the same rules as typing
  an employee in. If any row is refused (an IRD number that isn't valid,
  "Twice a month"), every problem is listed and nothing is saved.
