# Worked examples: Payroll: Holidays Act leave

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

## Holidays Act leave (examples not yet approved by the owner)

**What gets built.** Tohyee builds this for the **Holidays Act 2003** as one
dated rule-set that ends at each employee's first pay period starting on or
after **6 Aug 2028**, when the **Employment Leave Act 2026** takes over, and
stores **hours on every leave entry** (as well as days or weeks, the rate
used and its inputs) so balances can move to the new law. The new law can't
be followed early
([MBIE, Holidays Act reform: Employment Leave Act](https://www.mbie.govt.nz/business-and-employment/employment-and-skills/employment-legislation-reviews/holidays-act-reform-employment-leave-act)).
The questions these examples raised were decided on 1 Oct 2026:

Stage P7 of NZ payroll planned these; **stage P8 built them on 2 Oct
2026** (branch `claude/payroll-p8-leave`, tenant migration 0070), because
The owner said to go ahead and build leave on these examples and
before approving them. They are still **not approved by the owner**. The questions building raised were decided on 2
Oct 2026 ("Decided (leave build)" at the end of this
section), which added examples HL43-HL54. Where building showed an example
was wrong or unclear, the text is corrected with a note saying so.

Tests: `tests/unit/payroll-leave.test.ts` (the pure calculations: HL1-HL8, HL10-HL16, HL20-HL27, HL30-HL33, HL42),
`tests/unit/payroll-leave-opening.test.ts` and
`tests/integration/payroll-leave-opening.test.ts` (opening balances,
HL43-HL48, and HL52's liability figures),
`tests/integration/payroll-leave-requests.test.ts` (leave requests,
HL49-HL51), `tests/unit/payroll-leave-liability.test.ts` and
`tests/integration/payroll-leave-liability.test.ts` (posting the
liability, HL52-HL56) and
`tests/integration/payroll-leave.test.ts` (the database flows, with the
examples' own figures where Tohyee's records can hold them: Ben's usual
pay, public holidays, Labour Day worked, sick leave, alternative holidays,
holiday pay on finishing; Aroha's holidays, cash-up, bereavement, family
violence leave and balances; Eru's holidays in advance and leaving; Fiona (HL25, HL32);
Cara's ADP and the decision for her; unpaid leave; records, payslips, the
liability report, the EI file and the API).

**Which law.** On 1 Oct 2026 the **Holidays Act 2003** is in force. Section
numbers below (s16, s21 and so on) are that Act's, from the official
consolidation **as at 20 December 2023**
([legislation.govt.nz, Holidays Act 2003](https://www.legislation.govt.nz/act/public/2003/0129/latest/DLM236387.html)).
A search on 1 Oct 2026 found no later version.

**Due to change.** The **Employment Leave Act 2026** (2026 No 48, Royal
assent 6 August 2026) replaces the Holidays Act 2003 from **6 August 2028**
(for each employee, from the start of their first pay period starting on or
after that date). Under it leave is counted in hours and builds up from the
start of employment, instead of the 12-month and 6-month waits below.
Sources: [MBIE, Holidays Act reform: Employment Leave Act](https://www.mbie.govt.nz/business-and-employment/employment-and-skills/employment-legislation-reviews/holidays-act-reform-employment-leave-act),
[Employment NZ, Employment Leave Act 2026](https://www.employment.govt.nz/news-and-updates/employment-leave-act-2026)
and [the Act](https://www.legislation.govt.nz/act/public/2026/48/en/latest/)
(found 1 Oct 2026). Nothing here covers the new Act, and no example uses a
date on or after 6 Aug 2028. Anything P8 builds for the 2003 Act will stop
applying then.

**How the sources were read (please check them).** The computer these
were written on couldn't open legislation.govt.nz, employment.govt.nz,
mbie.govt.nz, other accounting software's help or ERP software's help directly, so:

- the Act's wording was read on 1 Oct 2026 from a copy of the 20 December
  2023 consolidation (the `jonnonz1/nz-statute-book` repository on GitHub,
  `acts/public/2003/holidays-act-2003.md`). Every rule below comes from a
  section of the Act, except where an example says it follows Employment NZ
  guidance or a numbered decision in ;
- Employment NZ and MBIE pages were found and summarised through a web
  search on 1 Oct 2026, so their exact wording wasn't seen. Links are given;
  where guidance seems to go further than the Act, the example names the
  decision that settles it;
- other accounting software's help articles were read on 1 Oct 2026 from undated copies (a public copy of the help pages),
  each giving its other accounting software's help address. other accounting software may have changed them since.

Please open the linked pages before approving.

**other ERP and accounting software** (The owner's rule: following common practice where it has an answer, otherwise other accounting software). ERP software's help covers general time-off plans
(accrual per period or per hour worked, in hours or days, with carryover
limits: Time-Off Management Setup,
Time-Off Rules)
but says nothing about the Holidays Act's pay rates; NZ payroll on ERP software
comes from another company's add-on, not ERP software's help. So **other accounting software Payroll
NZ** is followed where the Act leaves room. other accounting software's help articles used
(read 1 Oct 2026 as above):

- How annual leave rates are calculated
  and Calculate an employee's four week average ordinary weekly pay
- How holiday pay and annual leave works
- Cash up an employee's annual leave
- Delete an employee or end their employment
  (final pay)
- Process employee sick leave
  and Leave for employees working irregular hours explained
- Pay an employee for working a public holiday
- Track leave in days

Employment NZ pages used (found 1 Oct 2026 as above):
[Annual holidays](https://www.employment.govt.nz/leave-and-holidays/annual-holidays),
[Managing annual holidays](https://www.employment.govt.nz/leave-and-holidays/annual-holidays/managing-annual-holidays),
[Sick leave](https://www.employment.govt.nz/leave-and-holidays/sick-leave),
[Public holidays rights for employees](https://www.employment.govt.nz/leave-and-holidays/public-holidays/public-holidays-rights-for-employees),
[Factors to use to decide whether a day is an otherwise working day](https://www.employment.govt.nz/assets/uploads/documents/leave-and-holidays/Factors-to-use-to-decide-whether-a-day-is-an-otherwise-working-day.pdf),
[Alternative holidays](https://www.employment.govt.nz/leave-and-holidays/public-holidays/alternative-holidays),
[Relevant daily pay vs average daily pay](https://www.employment.govt.nz/assets/uploads/documents/pay-and-hours/Relevant-daily-pay-vs-average-daily-pay.pdf),
[Final pay](https://www.employment.govt.nz/pay-and-hours/pay-and-wages/final-pay),
[Holidays Act guidance tools: termination pay](https://www.employment.govt.nz/assets/uploads/documents/pay-and-hours/Holiday-Act-Guidance-tools-Termination-Pay.pdf)
and [Deductions and premiums](https://www.employment.govt.nz/pay-and-hours/pay-and-wages/deductions).

**The people in the examples.** Everyone is paid weekly, for pay periods
Monday to Sunday.

| Who | Pay | Usual week | Started |
| --- | --- | --- | --- |
| Aroha | Salary 62,400.00 a year (1,200.00 a week); a bonus of 2,600.00 each December that her agreement binds the employer to pay if targets are met | Mon-Fri, 8 hours a day | Tue 1 Apr 2025 |
| Ben | 28.00 an hour, **30.00 from Mon 15 Jun 2026**; 5 hours' overtime at time and a half every Thursday (rostered); shift allowance 10.00 for each shift worked | Mon-Fri, 8 hours a day, plus the Thursday overtime | Mon 3 Mar 2025; last day Fri 18 Dec 2026 |
| Cara | Permanent, hours and days vary week to week (not casual) | Varies | 2024 |
| Dan | 25.00 an hour, **32.00 for the 4 weeks before his leave** | Mon-Fri, 8 hours a day | 2025 |
| Eru | 25.00 an hour (1,000.00 a week) | Mon-Fri, 8 hours a day | Mon 6 Apr 2026; last day Fri 26 Feb 2027 |
| Fiona | 27.00 an hour, part-time | Tue, Wed, Thu, 6 hours a day | 2025 |
| George | Casual, as needed; often works Saturdays | Varies | 2026 |

**Rounding.** Rates are kept exact; each payment is rounded to cents once
(R3). other accounting software also keeps rates unrounded (its example shows an
average weekly earnings figure of $843.137255). A payment already rounded
and paid (for example holiday pay) counts in later gross earnings at the
amount paid.

### The pay rates

- **HL1 Ordinary weekly pay (OWP), salary** (s8(1)). Aroha's OWP is her
  pay for an ordinary working week: **1,200.00**. Her December bonus isn't a
  regular part of her pay, so it's left out (s8(1)(c)(i)); so is employer
  KiwiSaver (s8(1)(c)(v)).
- **HL2 OWP with regular overtime and an allowance** (s8(1)(b)). Ben's
  overtime is rostered every week, so it's a regular part of his pay
  (s8(1)(b)(ii)). From 15 Jun 2026: 40 × 30.00 = 1,200.00, overtime 5 × 45.00
  = 225.00, shift allowance 5 × 10.00 = 50.00: OWP **1,475.00**. If his
  overtime were occasional it would be left out (s8(1)(c)(ii)) and his OWP
  would be 1,250.00. other accounting software counts "regular allowances" and "regular overtime"
  in OWP and takes them from the employee's pay template. Tohyee does the
  same: each pay item on Ben's usual pay is marked regular or not, and the
  person running pay can change it in a pay run.
- **HL3 OWP by the four-week formula** (s8(2)). Where OWP can't be worked
  out under s8(1) (Cara's hours vary), OWP = (a − b) ÷ 4: a is gross
  earnings for the 4 calendar weeks before the end of the last pay period
  before the calculation, and b is the irregular incentive payments,
  irregular overtime and one-off payments in them (s8(1)(c)(i)-(iii)).
  Cara's last 4 weeks: gross 3,600.00, of which a one-off payment 200.00
  and irregular overtime 120.00. OWP = (3,600.00 − 320.00) ÷ 4 =
  **820.00**. other accounting software's four-week page uses this when "weekly days and hours
  vary significantly". Tohyee always works this figure out and shows it,
  for Aroha and Ben too, but uses it only where OWP can't be worked out
  under s8(1), as for Cara.
- **HL3a A pay period longer than 4 weeks** (added 21 Dec 2026 from a
  payroll review; the Act's own words). For a monthly pay period, a is the
  gross earnings of that whole pay period (s8(2)(a)(ii)) and the divisor
  is still 4: the Act says "c is 4" and gives no other divisor, and the
  employment regulator's guidance says to divide by 4. July's pay of
  6,200.00 gives OWP = 6,200.00 ÷ 4 = **1,550.00**. Dividing by the weeks
  in July (31 ÷ 7) would give 1,400.00, less than the Act's figure, so
  Tohyee doesn't.
- **HL4 Average weekly earnings (AWE), with a pay rise, overtime, an
  allowance and a bonus** (s5 "average weekly earnings", s14). AWE is 1/52
  of gross earnings for the 12 months. Tohyee uses the **12 calendar
  months ending at the end of the last pay period** (the Act's wording), not the last 52 weeks of pay periods. For Ben's last day
  that pay period ends Sun 13 Dec 2026, so the 12 months are **Sun 14 Dec
  2025 to Sun 13 Dec 2026**: the 52 pay periods from Mon 15 Dec 2025, plus
  Sun 14 Dec 2025, the last day of the pay period before them. Pay for a
  pay period only partly inside the 12 months counts for the hours worked
  on the days inside them; Ben doesn't work Sundays, so that day adds
  nothing. (Counting the whole 8-14 Dec 2025 pay period would catch a 53rd
  week and overstate his AWE.)

  | Gross earnings (s14) | Amount |
  | --- | --- |
  | Ordinary time, 26 weeks at 28.00 (including paid holidays and leave in those weeks, s14(a)(iii)) | 29,120.00 |
  | Ordinary time, 26 weeks at 30.00 (likewise) | 31,200.00 |
  | Overtime, 26 × 5 hours at 42.00 (s14(a)(v)) | 5,460.00 |
  | Overtime, 26 × 5 hours at 45.00 | 5,850.00 |
  | Shift allowance, 245 shifts at 10.00 (s14(a)(ii)) | 2,450.00 |
  | Bonus his agreement binds the employer to pay (s14(a)(iv)) | 3,000.00 |
  | **Total** | **77,080.00** |

  Left out: a 120.00 reimbursement for tools he bought (actual costs,
  s14(c)(i)), employer KiwiSaver (s14(c)(iii)) and a 100.00 Christmas
  voucher the employer didn't have to give (discretionary, s14(b)(i)).
  AWE = 77,080.00 ÷ 52 = **1,482.3077** (1,482.31). It mixes both pay
  rates; OWP uses only the rate on the day (HL5).
- **HL5 A pay rise just before leave: OWP wins.** Dan's 12 calendar months
  (52 pay periods plus a Sunday he didn't work, as in HL4): 48 weeks at
  1,000.00 and 4 at 1,280.00 = 53,120.00, so AWE = 53,120.00 ÷ 52 =
  **1,021.54**. His OWP at
  the start of his leave is 40 × 32.00 = **1,280.00**. A week's annual
  holiday is paid at the greater (s21(2)(b)): **1,280.00**. After a pay cut
  it works the other way and AWE protects the employee.
- **HL6 Relevant daily pay (RDP)** (s9). What the employee would have been
  paid had they worked that day, including overtime and incentive payments
  they'd have had that day (s9(1)(b)), not employer KiwiSaver (s9(1)(c)).
  For a public holiday it doesn't include the extra half (s9(3)).
  - Ben, a Wednesday: 8 × 30.00 + 10.00 = **250.00**.
  - Ben, a Thursday: 8 × 30.00 + 5 × 45.00 + 10.00 = **475.00**.
  - Ben, a Saturday: not a working day, so no RDP.
  - Aroha, any weekday: 1,200.00 ÷ 5 = **240.00**.
- **HL7 Average daily pay (ADP)** (s9A). The employer may use ADP instead
  of RDP if RDP can't practicably be worked out, or the employee's daily pay
  varies within the pay period (s9A(1)). ADP = gross earnings for the 52
  calendar weeks before the end of the last pay period ÷ the number of whole
  or part days worked or on paid holidays or leave in them (s9A(2)). Cara:
  41,600.00 ÷ 208 days = **200.00**. Days she didn't work and wasn't paid
  for aren't counted, even inside a leave booking (LTF6). Unlike AWE, ADP keeps the 52 calendar weeks, because
  s9A(2) says so. Like AWE, ADP is slow to reflect a pay rise. other accounting software lets you
  switch between RDP and ADP on the payslip to compare them. In Tohyee RDP
  or ADP is **set per employee**, with the reason for ADP recorded (Cara:
  "daily pay varies within the pay period"), and can be changed in a pay
  run. ADP is offered only for the two reasons in s9A(1).
- **HL8 Units.** Annual holidays are an entitlement in **weeks** (s16);
  sick, bereavement and alternative holidays are in **days** (s65, s70,
  s56). The employer and employee agree what genuinely makes up a working
  week (s17): Aroha's is 5 days of 8 hours, Fiona's 3 days of 6 hours. other accounting software
  keeps every balance in **hours** ("Leave can only be accrued and displayed
  in hours", Track leave in days). Tohyee keeps the Act's units and stores
  the **hours on every leave entry**, worked out from the agreed week, and
  shows days and hours alongside. Aroha's 4 weeks is 20 days
  or 160 hours; Fiona's is 12 days or 72 hours.

### Annual holidays

- **HL10 Entitlement** (s16). After each completed 12 months of continuous
  employment, at least 4 weeks' paid annual holidays (s16(1)).
  - Aroha started Tue 1 Apr 2025, completed 12 months at the end of Tue 31
    Mar 2026, and is entitled to **4 weeks on Wed 1 Apr 2026**, then 4 more
    each 1 April. For Fiona, 4 weeks is 12 of her working days (s17).
  - An entitlement doesn't lapse: it stays until it's taken or paid out
    (s16(4)), and the employer must let it be taken within 12 months of it
    arising (s18(1)), so balances can build up past 4 weeks.
  - Unpaid leave of 1 week or less counts towards the 12 months
    (s16(2)(a)(vi)); longer unpaid leave doesn't, unless agreed
    (s16(2)(b)). Had Aroha taken unpaid leave from Mon 2 to Sun 22 Feb 2026
    (3 weeks), that single period is longer than 1 week, so none of it
    counts: her anniversary moves by the whole 21 days, from Wed 1 Apr to
    **Wed 22 Apr 2026** (following the Act's wording). Her AWE
    divisor stays 52. (Superseded 26 Nov 2026 by TXF10: the anniversary
    now moves only by the part over one week, to Wed 15 Apr 2026. Leave
    recorded before then keeps the whole-period move until a person
    reviews it, TXF11.)
  - If they agree, in writing, to count the whole 3 weeks, Tohyee records
    the agreement, the anniversary stays **Wed 1 Apr 2026** and her AWE
    divisor drops from 52 to **50** (the weeks over 1 week, s16(3)). Without
    a recorded agreement the divisor isn't cut. other accounting software's example lowers the
    divisor for unpaid weeks without mentioning an agreement; Tohyee doesn't
    follow it there.
- **HL11 Taking annual holidays** (s21). Aroha takes Mon 13 to Fri 17 Jul
  2026 (1 week). Paid at the greater of OWP at the start of the holiday
  (1,200.00) and AWE for the 12 calendar months to the end of the last pay
  period before it (Sun 13 Jul 2025 to Sun 12 Jul 2026; the Sunday at the start adds nothing; ÷ 52 = 1,250.00): **1,250.00**. (Corrected 2 Oct
  2026 while building: the example had Mon 6 to Fri 10 Jul 2026, but Fri
  10 Jul 2026 is Matariki, a public holiday that would have been paid as
  one, not as an annual holiday (s 40(1); HL13). Moved a week later so the
  figures here and in HL12, HL13 and HL42 stand.) It's paid before
  the holiday unless they agree it's paid in the usual pay (s27(1)). Balance
  4 → **3 weeks** (the entry stores 40 hours). other accounting software likewise works the rate out for the period the leave is
  taken in, not the one it's paid in.
- **HL12 Cashing up** (s28A-s28F). On Mon 10 Aug 2026 Aroha asks in
  writing to be paid out 1 week; her employer agrees in writing (s28A(2),
  (3)). Both are attached to the cash-up, and Tohyee records the amount,
  the portion (1 week, 40 hours) and the date; it won't save a cash-up
  without them. Paid at the s21(2) rate (s28B(1)(a)): OWP
  1,200.00; AWE for Sun 10 Aug 2025 to Sun 9 Aug 2026 = (51 ×
  1,200.00 + 1,250.00 holiday pay from HL11 + 2,600.00 bonus) ÷ 52 =
  65,050.00 ÷ 52 = **1,250.96**. Paid **1,250.96** as soon as practicable
  (s28B(1)(b)). Balance 3 → **2 weeks**.
  - Refused: a second week cashed up in the same entitlement year (1 Apr
    2026 to 31 Mar 2027; at most 1 week a year, s28A(2)(b)); cashing up when
    the organisation has a policy not to (s28E); cashing up annual holidays
    taken in advance (not yet an entitlement, s28A(1)). Tohyee never starts
    a cash-up itself: the employee asks (s28C, s28D).
  - Part of a week can be cashed up: 3 days (24 of her 40 hours) = 0.6 week
    = 0.6 × 65,050.00 ÷ 52 = **750.58**, and the rest of the week later in
    the same year. Tohyee keeps the total cashed up in the entitlement year
    and refuses anything over 1 week.
  - The cash-up isn't gross earnings (s14(c)(iv)), so it doesn't raise
    later AWE, ADP or 8% figures: Aroha's AWE in HL13 is 65,050.00 ÷ 52, not
    66,300.96 ÷ 52. other accounting software: "Cashed up annual leave payments aren't included
    in the employee's gross earnings and won't accrue holiday pay."
- **HL13 Public holidays during annual holidays** (s40(1)). Aroha books Mon
  22 Mar to Fri 2 Apr 2027. Her anniversary day is **Wellington's, Mon 25
  Jan 2027** (Employment NZ), outside these dates. (Clarified
  2 Oct 2026 while building: Otago's, Mon 22 Mar 2027, or Southland's, Tue
  30 Mar 2027, would add a public holiday inside them.) Across two pay periods each pays its days at the rate worked out
  for the holiday's start: 4 days (32 hours, 0.8 week) and Good Friday in
  the first, Easter Monday and 4 days in the second, **1,000.77** each. Good Friday (26 Mar) and Easter Monday (29 Mar)
  are public holidays, not annual holidays: each is paid at her RDP, 240.00,
  so **480.00**. The other **8 days** are annual holidays: 64 hours ÷ her
  usual 40 a week = **1.6 weeks**, paid at the greater of OWP 1,200.00
  and AWE for Sun 22 Mar 2026 to Sun 21 Mar 2027 (the cash-up is left out) ÷ 52 = 1,250.96: 1.6 × 65,050.00 ÷ 52 =
  **2,001.54**. Balance 2 → 0.4 weeks, then **4.4 weeks** on Thu 1 Apr 2027
  when her next 4 weeks arise.
  - **Part weeks are valued by hours**: the weekly rate ÷ usual
    weekly hours × that day's hours, and the same share of a week comes off
    the balance. Aroha's days are all 8 hours, so it's the same as counting
    days. Ben's aren't: his usual week is 45 hours (8 a day plus 5 hours'
    overtime on Thursday). Had he taken single days at the weekly rate in
    HL16 (AWE 77,080.00 ÷ 52, more than his OWP 1,475.00), a Thursday (13
    hours) would be 77,080.00 × 13 ÷ (52 × 45) = **428.22** and 13 ÷ 45 =
    **0.2889 week** off his balance; a Wednesday (8 hours) 77,080.00 × 8 ÷
    (52 × 45) = **263.52** and **0.1778 week**. Four Wednesday-type days and
    a Thursday make the whole week: 4 × 263.5214 + 428.2222 = 1,482.3077.
    Counting days instead (÷ 5) would pay 296.46 for each.
- **HL14 Annual holidays in advance** (s20, s22). Eru's employer lets him
  take Mon 15 to Fri 19 Feb 2027 before his first anniversary (Tue 6 Apr
  2027). Paid at the greater of OWP (1,000.00) and AWE over the time he's
  worked, with the divisor cut to the whole or part weeks worked (s22(2)(b)(ii)(B),
  s22(3)): Mon 6 Apr 2026 to Sun 14 Feb 2027 is **45 weeks**, gross
  45 × 1,000.00 + 1,500.00 occasional overtime in December 2026 =
  46,500.00, so AWE = 46,500.00 ÷ 45 = **1,033.33**. Paid **1,033.33**.
  His balance shows **−1 week** (taken in advance); had he stayed, he'd have
  3 weeks left on 6 Apr 2027. The Act only says "an agreed portion", so
  Tohyee sets **no hard limit**. It warns when leave in
  advance goes above what's been earned since the anniversary (or start):
  Mon 6 Apr 2026 to Mon 15 Feb 2027 is 315 days, and 315 ÷ 365 × 4 weeks =
  **3.45 weeks**, so 1 week gives no warning. Whenever leave is taken in
  advance, Tohyee prompts for the written agreement that lets the employer
  recover it if he leaves (HL15). other accounting software shows a cautious "available to take
  in advance" estimate on the same basis, rounded down to whole days.
- **HL15 Leaving before 12 months** (s23). Eru leaves on Fri 26 Feb 2027.
  He's paid **8% of his gross earnings since he started**, less holiday pay
  for annual holidays taken in advance (s23(2)). Gross earnings: 46,500.00
  + 1,033.33 (the week in advance is holiday pay, so it counts,
  s14(a)(iii)) + 1,000.00 (22-26 Feb) = 48,533.33. 8% = 3,882.67, less
  1,033.33 = **2,849.34**, paid in his final pay (s27(2)). He has no
  untaken entitlement, so there are no s40(3) public holidays to add.
  - If the leave taken in advance had been worth more than the 8%, Tohyee
    takes the difference off his final pay **only with his written consent
    attached**; without it the deduction is refused (Wages Protection Act
    1983 s 5(1), checked 1 Oct 2026; Employment NZ, Deductions and premiums;
   ). other accounting software takes it off the final pay without asking; Tohyee
    doesn't follow it there. (Corrected 2 Oct 2026 while building: Tohyee
    doesn't make that deduction yet, even with consent, because how the
    recovered holiday pay is taxed (less gross pay, or an after-tax
    deduction) has no worked example: the final pay pays no holiday pay
    and a note gives the amount over the 8% and says it can be deducted
    only with written consent; refused rather than guessed,
    question 3, now: still refused.)
- **HL16 Leaving after an entitlement has arisen** (s24, s25, s26, s40(3)).
  Ben leaves on Fri 18 Dec 2026. His last entitlement arose Tue 3 Mar 2026
  (4 weeks) and he's taken 2 weeks of it.
  1. **Untaken entitlement** (s24): 2 weeks (90 hours, stored with
     the entry) at the greater of OWP on his last day (1,475.00, HL2) and AWE
     for the 12 calendar months to the end of the last pay period before it
     (Sun 14 Dec 2025 to Sun 13 Dec 2026, HL4: 1,482.3077): 2 × 77,080.00 ÷
     52 = **2,964.62**.
  2. **Public holidays in that untaken time** (s40(3)): had Ben taken his
     10 days straight after leaving, from Mon 21 Dec 2026, they'd have run
     to Thu 7 Jan 2027, skipping Christmas Day (Fri 25 Dec), Boxing Day
     (Sat 26 Dec, his holiday is Mon 28 Dec, s45(1)(b)), New Year's Day (Fri
     1 Jan) and 2 January (Sat, his holiday is Mon 4 Jan). All four would
     have been working days for him, so each is paid at the RDP for that
     holiday's weekday (a Friday or a Monday) at his last pay rate, 8 ×
     30.00 + 10.00 = 250.00 (ADP instead if he were set to ADP under): 4 × 250.00 = **1,000.00**. other accounting software's final pay page
     says the same.
  3. **8% since his last anniversary** (s25): gross earnings from 3 Mar to
     18 Dec 2026 were 62,180.00 (wages, overtime, allowances and the holiday
     pay for the 2 weeks he took). The untaken entitlement in 1 is added
     (s26(a)), and so is the pay for the public holidays in 2, because
     gross earnings include "the payment for the public holiday"
     (Employment NZ guidance): 62,180.00 + 2,964.62 +
     1,000.00 = 66,144.62; 8% = 5,291.5696 = **5,291.57**. (Leaving the
     public holidays out would have given 5,211.57.)
  4. His alternative holiday was taken on 12 Nov (HL33), and sick leave
     isn't paid out (s67), so nothing else.

  Holiday pay in his final pay: 2,964.62 + 1,000.00 + 5,291.57 =
  **9,256.19** (s27(2)). other accounting software's final pay pays the annual leave balance
  plus its running 8% "holiday pay" since the last anniversary.

### Sick leave and bereavement leave

- **HL20 When it starts** (s63, s65). After 6 months' current continuous
  employment (s63(1)(a)), 10 days' sick leave for each 12 months from then
  (s63(2)(a), s65(2)). Aroha (started Tue 1 Apr 2025) completed 6 months at
  the end of Tue 30 Sep 2025: **10 days on Wed 1 Oct 2025**, 10 more on Thu
  1 Oct 2026, and so on. Bereavement leave starts on the same day (s63).
  Before then, only if they agree to leave in advance; sick leave taken in
  advance comes off the next entitlement (s63(3)). other accounting software adds sick leave
  "annually after 6 months" at the pay run that includes the date.
- **HL21 Employees without 6 months' continuous employment** (s63(1)(b)).
  Built for employees marked casual, from approved timesheets.
  George, a casual, is entitled if over 6 months he worked an average of at
  least 10 hours a week, and at least 1 hour in every week or at least 40
  hours in every month. 312 hours over 26 weeks (12 a week on average) with
  some work every week: entitled from the end of those 6 months
  (s63(2)(b)). With one week of no work, the weekly test fails and the
  monthly test decides. The Act doesn't define "month"; Tohyee uses
  calendar months, so George needs at least 40 hours in each
  calendar month of the 6 months.
- **HL22 Carrying sick leave over** (s66). Aroha used 3 days in the year to
  30 Sep 2026, so 7 carry over: **17 days** on 1 Oct 2026. If she uses none
  by 30 Sep 2027, up to 10 carry over to a maximum of 20 (s66(2)): **20
  days** on 1 Oct 2027, and 7 lapse. Unused sick leave isn't paid out when
  employment ends (s67).
- **HL23 Paying sick leave** (s71, s72). Ben is sick Wed 4 and Thu 5 Nov
  2026: RDP 250.00 + 475.00 = **725.00** (s71(1)), paid in that week's pay
  (s72(1)); **2 days** come off his balance. A sick Saturday isn't a working
  day for him: no pay, nothing off the balance. If he's away 3 or more
  consecutive calendar days the employer may ask for proof (s68(1)) and may
  hold the pay until it's given (s72(2)).
  - **Part of a day**. Had Ben gone home sick at noon on Wed
    18 Nov 2026 after 4 of his 8 hours, **1 whole day** comes off his
    balance by default (the Act counts days; the entry stores 8 hours) and
    his pay for the day is still his RDP, 250.00: 4 hours worked (120.00)
    and the shift allowance (10.00) as usual, plus 4 hours' sick leave
    (120.00). Only where an agreement for part days is recorded for him
    does **0.5 day** (4 hours) come off instead, with the same pay.
- **HL24 Sick leave at ADP** (s9A). Cara's daily pay varies within the pay
  period, so she's set to ADP, with that reason recorded:
  **200.00** a day (HL7). other accounting software's example
  for an employee with uneven days: Moana's 10-hour Thursday on sick leave
  is paid as 10 hours (her RDP for that day), not as her 7-hour "standard"
  day.
- **HL25 Sick leave and annual holidays** (s36, s38, s39). Sick during
  annual holidays: those days can be sick leave if the employer agrees
  (s36). Sick before booked annual holidays: the employer must let those
  days be sick leave (s38). Sick leave used up: the employer can't make the
  employee use annual holidays, but may agree if the employee asks (s39).
- **HL26 Bereavement leave** (s69, s70, s71). Aroha's grandmother dies; she
  takes Mon 9 to Wed 11 Nov 2026: **3 days** (s69(2)(a)(v), s70(1)(a)) at
  RDP 240.00 = **720.00**. It doesn't come off her sick leave, and there's
  no yearly balance: each bereavement has its own days, and two at the same
  time give 3 days each (s70(2)). A miscarriage or still-birth is also 3
  days (s69(2)(c), (d)). For anyone else's death it's **1 day**, if the
  employer accepts the employee has suffered a bereavement (s69(2)(b), with
  the factors in s69(3)). Bereavement during annual holidays must be
  allowed instead of annual holidays (s37). Not paid out when employment
  ends.
- **HL27 Family violence leave** (s72A-s72J). Built with sick
  leave, as its own balance: 10 days for each 12 months from the same date
  as sick leave (HL20; Aroha's arose on Thu 1 Oct 2026), paid like sick
  leave at RDP or ADP (s72I), and not carried over (s72H). Aroha takes Tue
  1 and Wed 2 Dec 2026: **2 days** at RDP 240.00 = **480.00**, and her
  family violence balance goes 10 → **8 days** (16 hours stored); her sick
  leave balance doesn't change. Its records are kept private: only people
  with payroll access see them.

### Public holidays and alternative holidays

- **HL30 Otherwise a working day** (s12, s49). A public holiday is paid only
  if it would otherwise have been a working day for the employee. Labour
  Day, Mon 26 Oct 2026:
  - Aroha (Mon-Fri) doesn't work it: paid her RDP, **240.00** (s49).
  - Fiona (Tue-Thu) doesn't work Mondays: **no pay**.
  - Cara (varies): if it's not clear, employer and employee consider her
    agreement, work patterns, rosters, whether she works only when work is
    available, what both reasonably expected, and whether she'd have worked
    but for the holiday (s12(2), (3)); any time she'd otherwise have worked
    makes it a working day (s12(4)); a Labour Inspector decides if they
    can't agree (s13). Employment NZ's factors sheet says to weigh these
    together, not apply a formula. Tohyee can't decide this on its own: it
    suggests from Cara's recent weeks (for example, she worked 3 of the
    last 4 Mondays) and the person running pay confirms or changes it, and
    the decision is recorded with the holiday. Tohyee
    suggests "yes" from 2 of the last 4; until the decision
    is recorded the pay run can't be approved. other accounting software assigns
    each employee a "holiday group" and adds public holidays in pay periods
    automatically.
- **HL31 Which day is the holiday** (s44, s45, s45A). For an employee who
  doesn't work weekends (Aroha), 2026-27: Christmas Day **Fri 25 Dec**;
  Boxing Day falls on Sat 26 Dec, so **Mon 28 Dec** (s45(1)(b)); New Year's
  Day **Fri 1 Jan**; 2 January is a Saturday, so **Mon 4 Jan**; Waitangi Day
  is Sat 6 Feb, so **Mon 8 Feb** (s45A(1)(b)); Good Friday **26 Mar**;
  Easter Monday **29 Mar**; ANZAC Day is Sun 25 Apr, so **Mon 26 Apr**; the
  Sovereign's birthday **Mon 7 Jun 2027** (the first Monday in June,
  s44(1)(i)). For George, who would otherwise
  work Saturday 26 Dec, Boxing Day stays **Sat 26 Dec** (s45(1)(a)). Two
  holidays on the same day count as one (s44(4)). Matariki's date comes from
  Schedule 1 of Te Kāhui o Matariki Public Holiday Act 2022 and anniversary
  days from local observance (s44(1)(ia), (k)). (Added 2 Oct 2026 while
  building: Tohyee has Employment NZ's dates for 2025-2027, Matariki
  included (Fri 25 Jun 2027 in this list); s 45 moves a
  holiday that falls on a Saturday to the Monday and on a Sunday to the
  Tuesday, so Christmas 2027 (Saturday) is Mon 27 Dec and Boxing Day
  (Sunday) Tue 28 Dec. 2028 isn't published yet; it's added when it is,
 .)
  Public holiday dates are kept as dated data with their source, like the
  IRD rates in P2. Anniversary day is set per employee, defaulting from the
  organisation's; if not agreed, it's the one for the province where they
  usually work. other accounting software "Mondayises the holiday for you".
- **HL32 Working on a public holiday** (s50, s56). Ben works his usual 8
  hours on Labour Day, Mon 26 Oct 2026, an otherwise working day. His RDP
  for the time worked is 8 × 30.00 + 10.00 = 250.00. He's paid the greater
  of (a) that plus half again, **375.00**, or (b) that, 250.00 (s50(1)):
  **375.00**, and gets an **alternative holiday** (s56).
  - If his agreement paid double time on public holidays (an identifiable
    penal rate of 30.00 an hour): (a) still leaves the penal rate out, 250.00
    × 1.5 = 375.00 (s50(1)(a), (2)); (b) is his RDP for the time with it,
    8 × 60.00 + 10.00 = 490.00. Paid **490.00**.
  - Fiona works 6 hours on Labour Day, not otherwise a working day for her:
    6 × 27.00 × 1.5 = **243.00** (s48(1)(b), s50) and **no** alternative
    holiday (s56(1)(a)).
  - Ben works only 4 of his 8 hours: (4 × 30.00 + 10.00) × 1.5 = **195.00**,
    and still a whole alternative holiday (s57(1)(c)). Nothing is added
    automatically for the 4 hours he didn't work; where his
    agreement gives more, the person running pay can type the extra in.
  - Ben is rostered on Labour Day but is sick: the day stays a public
    holiday, paid at RDP **250.00** (s49), not time and a half, no
    alternative holiday, and no sick leave used (s61A).
  - Pay for a public holiday goes in the pay for the period it falls in
    (s55). other accounting software adds a "time and a half" pay item and an alternative holiday
    accrual by hand.
- **HL33 Alternative holidays** (s56, s57, s60, s61). Ben's alternative
  holiday arose on Mon 26 Oct 2026 (the record keeps that date,
  s81(2)(k)). It's a whole working day off, on a day that would otherwise be
  a working day and isn't a public holiday (s57(1)); if they can't agree
  when, the employer sets it with 14 days' notice (s57(2), (3)).
  - He takes it on **Thu 12 Nov 2026**: paid his RDP for that day, **475.00**
    (s60(1)), including his regular Thursday overtime. On a Wednesday it
    would have been 250.00.
  - Had it still been untaken when he left on Fri 18 Dec 2026, it would be
    paid at his RDP for his last day (a Friday), **250.00**, in his final
    pay (s60(2)(b)). The final 8% is on it too (LTF4).
  - Exchanging it for money (s61): only if Ben asks, only once 12 months
    have passed since it arose (from 26 Oct 2027), and only if the employer
    agrees, for "the amount agreed" (s61(3)). The Act gives no formula, so
    Tohyee defaults the amount to his RDP (or ADP) for the
    exchange date, which can be changed to the amount agreed, and the
    agreement is recorded. Had he stayed and exchanged it on
    Wed 27 Oct 2027 at his current rates, the default would be his
    Wednesday RDP, 8 × 30.00 + 10.00 = **250.00**.
  - Alternative holidays are counted in **days**, with that day's hours
    stored: taking it on Thu 12 Nov uses **1 day** (13 hours
    stored); on a Wednesday it would be 1 day (8 hours). other accounting software keeps them in
    hours, adding the "standard number of hours for a day" (8 for Ben),
    which would leave him 5 hours short on a Thursday.

### Holiday and leave records

- **HL40 What the record must hold** (s81(2)). For each employee, kept in
  writing or so it can easily be printed (s81(3)), for at least **6 years**
  after each entry (s81(4)), and shown or copied when the employee, their
  representative, their union or a Labour Inspector asks (s82). Where
  Tohyee would get each item:

  | s81(2) | Item | From |
  | --- | --- | --- |
  | (a), (b) | Name; date employment started | Employee record (P1) |
  | (c) | Hours worked each day in a pay period and the pay for them (or the agreed usual hours, s81(3A)) | Pay runs (P3) |
  | (d), (e) | Current annual holiday entitlement; date last entitled | Leave balances (P8) |
  | (f) | Current sick leave entitlement | Leave balances (P8) |
  | (g), (h) | Dates of annual holidays, sick, bereavement and family violence leave taken, and the pay for them | Leave taken (P8) and pay runs |
  | (ha), (hb) | How much annual holiday was cashed up each entitlement year, with dates and amounts | Cash-ups (P8) |
  | (i), (j) | Dates of public holidays worked, the pay for them and the hours worked | Pay runs |
  | (ja) | Public holidays transferred (s44A, s44B) | Not supported yet |
  | (k) | Date each alternative holiday arose | Leave balances (P8) |
  | (l) | Dates of, and pay for, public and alternative holidays not worked but paid | Pay runs |
  | (m) | Cash value of board or lodgings | Not supported yet |
  | (n) | Payments in exchange for alternative holidays (s61(3)) | P8 |
  | (o), (p) | Date employment ended; holiday pay on termination | Employee record (P1); final pay (P8) |

  Posted pay and leave are never edited (corrections are new entries), and
  employees are archived, never deleted, so the 6 years are kept. If the
  record isn't kept, the Employment Relations Authority may accept the
  employee's statements as proved (s83), so it has to be complete.
- **HL41 Ben's record** after the examples above (a printable page per
  employee, with a CSV export):

  | Date | Entry | Amount |
  | --- | --- | --- |
  | 3 Mar 2025 | Employment started | |
  | 3 Mar 2026 | Entitled to 4 weeks' annual holidays | |
  | 26 Oct 2026 | Worked Labour Day, 8 hours; alternative holiday arose | 375.00 |
  | 4-5 Nov 2026 | Sick leave, 2 days | 725.00 |
  | 12 Nov 2026 | Alternative holiday taken | 475.00 |
  | 18 Dec 2026 | Employment ended; holiday pay on termination (2 weeks untaken, 4 public holidays, 8%) | 9,256.19 |

  (His 2 weeks' annual holidays earlier in 2026 and his sick leave
  entitlement would also be listed.)
- **HL42 Balances shown for Aroha** on Thu 1 Apr 2027: annual holidays
  **4.4 weeks** (22 days of her week; last entitled 1 Apr 2027; 1 week
  cashed up in the year to 31 Mar 2027); sick leave **17 days** less any
  taken since 1 Oct 2026; family violence leave **8 days** (HL27); no
  bereavement balance. As is common, Tohyee also shows a running "holiday pay"
  amount, 8% of gross earnings since the last anniversary: what she'd be
  owed for the part year if she left. On 1 Apr 2027 hers starts again from
  **0.00**. For Ben on his last day, before his final pay, it was 8% ×
  62,180.00 = **4,974.40** (HL16, step 3, before the untaken entitlement
  and public holidays are added). These are shown on a leave liability
  report; posting leave liability to the ledger waits for its own approved
  worked example.

### Opening balances, leave requests and posting the liability (added 2 Oct 2026, not yet approved by the owner)

Written on 2 Oct 2026 for (the leave build's
questions 1, 2 and 10). Like the examples above they're **not approved by
The owner**.

**Hemi** joins the people above: 30.00 an hour, Monday to Friday, 8 hours a
day (OWP 1,200.00, RDP 240.00 a day), paid weekly for pay periods Monday to
Sunday, set to RDP, anniversary day Otago's, with annual holidays paid in
the pay for the period they're taken (s 27(1)(a)); started **Mon 4 Mar
2024**. His
employer moves payroll to Tohyee from the pay period starting **Mon 5 Oct
2026**.

- **HL43 Entering opening balances**. Someone with payroll
  access enters Hemi's opening balances **as at Sun 4 Oct 2026** (the last
  day before Tohyee's first pay period for him), with where they came from
  ("Previous payroll's leave and earnings reports at 4 Oct 2026") and those
  reports attached (both required):
  - annual holidays **2.5 weeks** (100 hours of his 40-hour week); last
    entitled **Wed 4 Mar 2026**; **0.5 week** already cashed up in that
    entitlement year (June 2026); nothing taken in advance;
  - sick leave **14 days**; family violence leave **10 days**;
  - one untaken alternative holiday that arose on **Mon 27 Oct 2025** (he
    worked Labour Day);
  - his earnings for the 12 months, one row per weekly pay period of the
    previous payroll, **Mon 6 Oct 2025 to Sun 4 Oct 2026** (52 rows, no
    gaps, ending on the opening date): 1,200.00 and 5 days each, except
    27 Oct-2 Nov 2025, **1,320.00** (Labour Day worked at time and a half),
    and 15-21 Dec 2025, **2,200.00** (a 1,000.00 bonus his agreement binds
    the employer to pay, entered as irregular). The June cash-up isn't
    gross earnings (s 14(c)(iv)), so it isn't in the rows. Total
    **63,520.00**, 260 days.

  Shown on Mon 5 Oct 2026: annual holidays 2.5 weeks, last entitled 4 Mar
  2026, next 4 Mar 2027, 0.5 week cashed up this entitlement year (so at
  most 0.5 week more until Wed 3 Mar 2027, s 28A(2)(b)); sick leave 14
  days, last entitled Fri 4 Sep 2026 (6 months after the start and each 12
  months, s 63(2)(a)); family violence leave 10 days; 1 alternative
  holiday. The running 8% since 4 Mar 2026 (HL42): Wed 4 to Sun 8 Mar is
  part of the 2-8 Mar row, 24 of its 40 usual hours, so 1,200.00 × 24 ÷ 40
  = 720.00, plus the 30 rows from 9 Mar, 36,000.00: 36,720.00 × 8% =
  **2,937.60**. Hemi isn't refused any more. Had Tohyee already paid him for 21 Sep-4 Oct 2026 with P3's
  typed "Holiday pay", the opening balances at 4 Oct would cover those pay
  runs and his rows would end on Sun 20 Sep 2026, the day before them.
- **HL44 Annual holidays after opening balances.** Tohyee's first pay run
  for Hemi, 5-11 Oct 2026, pays 1,200.00 and is approved. He takes **Mon 12
  to Fri 16 Oct 2026** (1 week, 40 hours). OWP 1,200.00; AWE for Sun 12 Oct
  2025 to Sun 11 Oct 2026: the opening rows from 13 Oct 2025
  (51 rows, 62,320.00; the 6-12 Oct 2025 row has only its Sunday inside,
  which he doesn't work, so it adds nothing) and Tohyee's 5-11 Oct
  (1,200.00) = 63,520.00 ÷ 52 = **1,221.54**, more than OWP: paid
  **1,221.54**. Balance 2.5 → **1.5 weeks**.
- **HL45 Sick leave after opening balances.** Hemi is sick Wed 21 Oct
  2026: RDP **240.00**; sick leave 14 → **13 days**. If he used no more,
  on Sat 4 Sep 2027 at most 10 would carry over: **20 days**, and 3 lapse
  (s 66(2)).
- **HL46 An alternative holiday from the opening balances.** He takes it
  on Thu 22 Oct 2026: RDP **240.00**, 1 day (8 hours); it uses the one that
  arose on 27 Oct 2025 and none are left. (Had he kept it,
  he could have asked to exchange it from Tue 27 Oct 2026, s 61(2)(a).)
- **HL47 Leaving after opening balances.** Hemi's last day is **Fri 30 Oct
  2026**. His final pay, 26 Oct-1 Nov 2026, pays Labour Day (Mon 26 Oct,
  not worked, RDP 240.00, s 49) and Tue-Fri worked (960.00): 1,200.00.
  Holiday pay on finishing:
  1. **Untaken entitlement** (s 24): 1.5 weeks at the greater of OWP on his
     last day (1,200.00) and AWE for Sun 26 Oct 2025 to Sun 25 Oct 2026:
     the 49 opening rows from 27 Oct 2025 (59,920.00) and Tohyee's
     1,200.00 + 1,221.54 + 1,200.00 = 63,541.54 ÷ 52 = 1,221.95: 1.5 ×
     63,541.54 ÷ 52 = **1,832.93**.
  2. **Public holidays in that time** (s 40(3)): 60 hours from Mon 2 Nov
     2026 run to Wed 11 Nov; none falls in them for Otago: **0.00**.
  3. **8% since his last anniversary** (s 25, s 26): Wed 4 Mar to Fri 30
     Oct 2026: 720.00 + 36,000.00 from the opening rows (HL43), Tohyee's
     3,621.54 for 5-25 Oct and the final pay's 1,200.00 = 41,541.54, plus
     the untaken entitlement 1,832.93 = 43,374.47; 8% = **3,469.96**.
  4. No alternative holidays left (HL46); sick leave isn't paid out (s 67).

  Holiday pay on finishing **5,302.89**, each part a line as in HL16.
- **HL48 Refused rather than guessed (opening balances).**
  - Opening balances as at **Wed 7 Oct 2026**, inside the pay period 5-11
    Oct: the pay run for that period refuses Hemi's leave until they're as
    at the end of a pay period (Sun 4 or Sun 11 Oct).
  - Earnings rows with a gap (no row for 12-18 Jan 2026), rows that
    overlap each other, a row after the opening date, or a row covering a
    pay period Tohyee has already approved for him: not saved.
  - A negative annual balance without the holiday pay paid in advance, or
    that amount with a balance that isn't negative: not saved. Nor a
    positive annual balance before 12 months' employment, or positive sick
    or family violence days before 6 months (there's no entitlement yet;
    only leave taken in advance, a negative balance, s 63(3)).
  - Opening balances for an employee set to casual (s 63(1)(b)'s hours test
    needs approved timesheets for the 6 months): not saved.
  - Replacing the opening balances after an approved pay run has paid Hemi
    leave (HL44's PAYRUN): refused until that pay run is voided.
  - P3's typed "Holiday pay" on a pay run for a period ending after the
    opening date: leave stays refused for him (Tohyee doesn't know what it
    was for).
  - Rows only from Mon 5 Jan 2026: HL44's AWE needs pay from Sun 12 Oct
    2025, so the holiday is refused, naming that date.
  - Someone set to ADP whose 52 calendar weeks start part way through an
    opening row (rows by month, say): refused, as the days worked in part
    of a row aren't known; enter the rows by pay period.

**Leave requests**. Aroha (HL1) has a login linked to her
employee record and no payroll access; her reports-to manager, Wiremu,
has a bookkeeper login and no payroll access.

- **HL49 Asking for leave and approving it.** On Mon 1 Feb 2027 Aroha asks
  for annual holidays **Mon 1 to Fri 5 Mar 2027**. Tohyee shows her the
  days (5) and hours (40) from her usual week and her annual holiday
  balance in weeks and hours, never an amount of money. Wiremu sees the
  request with her name, the dates, the type and the hours, approves it,
  and Tohyee books the leave as him (LEAVE-n, linked to the request): the
  pay run for 1-7 Mar 2027 pays it at the s 21(2) rate, as in HL11.
- **HL50 Changing, withdrawing and rejecting.** Before it's decided, Aroha
  changes the request to Mon 1 to Wed 3 Mar (24 hours) or withdraws it. A
  rejection needs a reason, which she sees; a rejected request stays as it
  was (she asks again if she wants to).
- **HL51 Refused (leave requests).**
  - Wiremu approving a request of his own, or anyone approving who isn't
    the employee's timesheet approver, their reports-to manager's login or
    someone with payroll access.
  - A request for days that aren't working days for her, or that the
    booking would refuse (another booking on the same days, a
    bereavement over its days): the approval is refused with the
    booking's reason, and the request stays waiting.
  - Changing or withdrawing a request once it's decided; cancelling an
    approved request is cancelling its booking, by someone with payroll
    access, and never once an approved pay run has paid it.
  - Family violence leave is asked for and shown to the approver as
    "Special leave".
  - Someone whose leave Tohyee doesn't keep (no usual week, or without opening balances): the request can't be made.

**Posting the leave liability** (designed as the acceptance tests for the build, **built on 2 Oct 2026** with, which added HL55 and HL56). The organisation has a "Leave expense" account
(6220) and an "Employee entitlements" current liability account (2260),
chosen under Payroll › Pay items; Hemi's cost allocation is 100% to the
Workshop Department. Postings are LEAVELIAB-1, -2 and so on, made under
Payroll › Leave › Liability by someone with payroll access and the
bookkeeper role.

- **HL52 The first posting.** After HL44's first pay run (period ending
  Sun 11 Oct 2026), the liability report at Sun 11 Oct 2026 shows Hemi's
  annual holidays 2.5 weeks × 1,221.54 (AWE 63,520.00 ÷ 52) = **3,053.85**,
  the running 8% since 4 Mar 2026 to 11 Oct, (36,720.00 + 1,200.00) × 8% =
  **3,033.60**, and 1 alternative holiday at OWP 1,200.00 ÷ 5 = **240.00**:
  **6,327.45**. Nothing was posted before, so the journal dated 11 Oct
  2026 is Dr Leave expense 6,327.45 (Workshop) / Cr Employee entitlements
  6,327.45 (Workshop), described "Leave liability at 11 Oct 2026", never
  naming Hemi.
- **HL53 Finished, final pay not yet paid** (rewritten for).
  Hemi's last day is Fri 30 Oct 2026 and his final pay (26 Oct-1 Nov) is
  approved with pay date Wed 4 Nov. At Sat 31 Oct he has finished but isn't
  paid yet, so he stays in the report at the holiday pay on finishing on
  that final pay: untaken annual holidays 1.5 weeks × 1,221.95 = 1,832.93
  (s 24) and 8% of gross earnings since 4 Mar 2026, 3,469.96 (s 25):
  **5,302.89**. Hemi isn't enrolled in KiwiSaver, so there's no employer
  KiwiSaver on it. With LEAVELIAB-2 voided (HL55), LEAVELIAB-3 at 31 Oct
  measures from LEAVELIAB-1: 5,302.89 − 6,327.45 = −1,024.56, so Dr
  Employee entitlements 1,024.56 / Cr Leave expense 1,024.56 (Workshop).
  Bereavement and family violence leave are never in it; sick leave only
  as assessed (HL62), and Hemi has no assessment here.
- **HL54 Refused or undone (posting).** A posting dated before the last
  one; a posting while any employee's row in the report has a problem
  (it names them); a posting without the two accounts set. A posting is
  never edited: voiding it posts the reversing journal, and the next
  posting measures from the last one not voided. (Built: also a posting in a locked period; voiding a posting that a later one measured from, "Void it first"; a void date before the posting's date; and correcting its journal in the ledger.)
- **HL55 A posting after leave is taken, then voided**. After the pay run for 12-18 Oct 2026 (HL44's week of annual
  holidays, 1,221.54 to wages), the report at Sun 18 Oct 2026 shows Hemi's
  annual holidays 1.5 weeks at AWE for Sun 19 Oct 2025 to Sun 18 Oct 2026:
  the opening rows from 20 Oct 2025 (50 rows, 61,120.00; the 13-19 Oct
  2025 row has only its Sunday inside) and Tohyee's 1,200.00 + 1,221.54 =
  63,541.54 ÷ 52 = 1,221.95, so 1.5 × 63,541.54 ÷ 52 = **1,832.93**; the
  running 8% since 4 Mar 2026, (36,720.00 + 1,200.00 + 1,221.54) × 8% =
  39,141.54 × 8% = **3,131.32**; and the alternative holiday (taken 22
  Oct) still **240.00**: **5,204.25**. The posting LEAVELIAB-2 measures
  from LEAVELIAB-1 (HL52): 5,204.25 − 6,327.45 = −1,123.20, so Dr Employee
  entitlements 1,123.20 / Cr Leave expense 1,123.20 (Workshop). Posting
  again at 18 Oct is refused: "Nothing to post". LEAVELIAB-2 is then
  voided on 18 Oct (VOID-LEAVELIAB-2, the exact reversal); voiding
  LEAVELIAB-1 first is refused, because LEAVELIAB-2 measured from it. With
  LEAVELIAB-2 voided, HL53's posting at 31 Oct (LEAVELIAB-3) measures from
  LEAVELIAB-1 (and HL57's brings the account to 0.00).
- **HL56 The accounts**. An admin with payroll access sets
  them under Payroll › Pay items. Refused: Employee entitlements (2260) as
  the leave expense ("isn't an expense account"), Term loan (2800, a
  non-current liability) or Wages payable (2240, a control account) as
  the employee entitlements account, and a bookkeeper changing them.
  While LEAVELIAB-1 has left 6,327.45 in 2260, changing the employee
  entitlements account to 2270 is refused; after LEAVELIAB-4 (HL57) brings
  it to 0.00 it's allowed. The leave expense account can change at any time (to
  6200 and back): it only moves where later changes go.

- **HL57 The final pay is paid**. At Wed 4 Nov 2026, the
  final pay's pay date, Hemi drops out of the report (the final pay's
  journal of 4 Nov has the holiday pay as wages). LEAVELIAB-4 at 4 Nov:
  0.00 − 5,302.89, Dr Employee entitlements 5,302.89 / Cr Leave expense
  5,302.89 (Workshop). The Employee entitlements account is then 0.00:
  6,327.45 − 1,123.20 + 1,123.20 − 1,024.56 − 5,302.89. Mere (HL54), who
  finished on 12 Oct and was never paid by a pay run in Tohyee, isn't in
  the report at either date.

The next examples use another organisation, with the same two accounts and
an Office Department. **Tama** starts Mon 28 Sep 2026: hourly at 30.50 for 8
hours Monday to Friday (OWP 1,220.00), paid weekly in Tohyee from his first
week (so Tohyee keeps his leave from the start, with no opening balances),
100% to Office, enrolled in KiwiSaver at 3.5% employee and 3.5% employer,
ESCT 17.5%. His first two weeks (28 Sep-4 Oct, paid 7 Oct; 5-11 Oct, paid
14 Oct) are approved pay runs of 1,220.00 each.

- **HL58 Finished, no final pay approved**. Tama's last day
  is Fri 16 Oct 2026; the pay run for 12-18 Oct is still a draft. The
  report at Sun 18 Oct has his row with the problem "Tama Liability
  finished on 16 Oct 2026 and their final pay isn't approved yet. Approve
  the pay run that includes 16 Oct 2026 (their final pay) first.", and
  posting at 18 Oct is refused naming him.
- **HL59 Employer KiwiSaver on the leave**. The report at Sun
  11 Oct shows Tama's running 8% (1,220.00 + 1,220.00) × 8% = **195.20** (no
  annual holidays yet, no alternative holidays) and employer KiwiSaver
  195.20 × 3.5% = 6.832, truncated to **6.83**. LEAVELIAB-1 at 11 Oct: Dr
  Leave expense 195.20 / Cr Employee entitlements 195.20 ("Leave expense"
  and "Employee entitlements"), and Dr Leave expense 6.83 / Cr Employee
  entitlements 6.83 (both "Employer KiwiSaver on leave"), all tagged
  Office. The posting keeps 195.20 and 6.83 for Office; its total and
  change are 202.03.
- **HL60 KiwiSaver on holiday pay on finishing**. The
  final pay for 12-18 Oct (pay date Wed 21 Oct) is approved: usual pay to
  his last day 1,220.00, and holiday pay on finishing 8% of 3 × 1,220.00 =
  **292.80** (s 23: less than a year, so no untaken entitlement; Labour Day
  is after his last day). At Sun 18 Oct the report has Tama at 292.80 and
  KiwiSaver 292.80 × 3.5% = 10.248, truncated to **10.24** (rounding would
  give 10.25). LEAVELIAB-2 at 18 Oct measures from LEAVELIAB-1: leave
  292.80 − 195.20 = 97.60 and KiwiSaver 10.24 − 6.83 = 3.41, so Dr Leave
  expense 97.60 / Cr Employee entitlements 97.60 and Dr Leave expense 3.41
  / Cr Employee entitlements 3.41 (Employer KiwiSaver on leave), Office;
  the posting's change is 101.01. At Wed 21 Oct he's paid and drops out:
  LEAVELIAB-3, Dr Employee entitlements 292.80 / Cr Leave expense 292.80
  and Dr Employee entitlements 10.24 / Cr Leave expense 10.24, change
  −303.04; the account is then 0.00.
- **HL61 The month-end reminder**. Before any posting, on
  Thu 15 Oct 2026 there's no reminder (the latest month end is 30 Sep, and
  no approved pay run's period end or pay date is on or before it); on Sun
  1 Nov 2026 a bookkeeper with payroll access sees "Post the leave
  liability at 31 Oct 2026: pay runs have been approved since nothing was
  posted". Once LEAVELIAB-3 is posted at 21 Oct, on Sun 1 Nov there's none
  (no approved pay run's period end or pay date is after 21 Oct). A
  bookkeeper without payroll access, and a viewer, never see it.

- **HL62 Expected sick leave** (not yet reviewed). NZ IAS 19 and PBE IPSAS 39 paras
  16-17 measure sick leave carried over at the additional amount expected
  to be paid because of it: the days people are expected to take beyond
  their new entitlements, not every unused day. Hemi (HL43, 14 days' sick
  leave, OWP 1,200.00 over 5 days) after his first pay run (HL44):
  - With no assessment, the report at Sun 11 Oct 2026 is HL52's
    **6,327.45**, with no sick leave in it.
  - Refused: 14.5 days ("Hemi has 14 days' sick leave at 11 Oct 2026, so
    at most that many can be expected to be used from it"); days without a
    reason; a negative number; anyone without payroll access.
  - The owner records 2 days from Mon 5 Oct 2026, "Took 12 days in each of the
    last two years". At 11 Oct: 2 days × 1,200.00 ÷ 5 = **480.00**, so
    Hemi's total is **6,807.45**, and LEAVELIAB-1 at 11 Oct is Dr Leave
    expense 6,807.45 / Cr Employee entitlements 6,807.45. The report at 4
    Oct doesn't include it. The CSV has "Expected sick days" and "Expected
    sick leave value" columns.
  - She then records 14 days from Mon 12 Oct ("Surgery booked for
    November"). Hemi takes a sick day on Wed 14 Oct (paid in the 12-18 Oct
    pay run), so at Sun 18 Oct he has 13 days and only 13 are counted:
    **3,120.00**. Recording 0 days from Mon 19 Oct takes it out from then;
    the reports at earlier dates still show what was assessed for them.
  - Tohyee doesn't estimate the days. The value is a usual day's pay as for
    alternative holidays, and employer KiwiSaver applies to
    it as to the rest. Assessments are never edited.

### Not supported yet (refused rather than guessed)

- Anything under the **Employment Leave Act 2026** (from 6 Aug 2028).
- Closedown periods (s29-s35).
- Transferring public holidays (s44A-s44C), and the record of it
  (s81(2)(ja)).
- Being on call on a public holiday (s59).
- Paying 8% with each pay (s28) for fixed-term employees under 12 months or
  very irregular work.
- Board or lodgings (s10), home and community support travel payments
  (s10A).
- ACC weekly compensation and first week compensation alongside sick leave
  (s71(2)-(4)); parental leave and volunteers leave in the 12 months
  (s16(2)).
- More than the minimums (for example a fifth week), and special rates in
  employment agreements (s8(3), s9(2)).
- Labour Inspector determinations (s11, s13, s17(2), s28F, s54), and
  re-employment within a month (s85).
- Posting a leave liability to the ledger: **built on 2 Oct 2026**
  (HL52-HL61). Sick leave carried over is in only
  as assessed (HL62).

### Decided (Holidays Act leave)

The owner asked Claude to research these questions and make the calls (1 Oct
2026). The examples themselves still need the owner's approval.

- **7** Build for the 2003 Act now, as a dated rule-set ending at each
  employee's first pay period starting on or after 6 Aug 2028.
- **8** Entitlements in the Act's units (weeks, days), with hours stored on
  every entry (HL8).
- **9** Part weeks with unequal days valued by hours (HL13).
- **10** AWE over the 12 calendar months ending at the end of the last pay
  period (HL4, HL11-HL13, HL16).
- **11** "Regular" items marked on the usual pay, changeable in a pay run
  (HL2).
- **12** The four-week OWP always worked out and shown, used only when OWP
  can't be worked out (HL3).
- **13** RDP or ADP set per employee, with the reason for ADP recorded (HL7,
  HL24).
- **14** Unpaid leave of more than a week (a single period) moves the
  anniversary by its whole length unless a written agreement to count it
  is recorded, which cuts the AWE divisor instead (HL10). (Corrected 2 Oct 2026 while building: this summary still had the earlier call, "only by the part beyond one week", which replaced on 1 Oct 2026.) (Superseded 26 Nov 2026: the owner chose Employment NZ's guidance, so the anniversary moves only by the part over one week; see TXF10 and TXF11.)
- **15** No hard limit on holidays in advance; a warning above what's been
  earned, and a prompt for the written agreement (HL14).
- **16** Advance leave worth more than the 8% is deducted only with written
  consent attached (HL15).
- **17** The 8% on leaving includes the s40(3) public holidays (HL16).
- **18** Those holidays paid at each holiday's weekday RDP at the last pay
  rate, or ADP (HL16).
- **19** Part-day sick leave takes a whole day unless a part-day agreement
  is recorded (HL23).
- **20** "Month" in the hours test means calendar month (HL21).
- **21** Otherwise a working day: Tohyee suggests, the person running pay
  confirms, and it's recorded (HL30).
- **22** Public holiday dates as dated data; anniversary day per employee,
  defaulting from the organisation (HL31).
- **23** Working part of a public holiday: time and a half for the time
  worked and an alternative holiday, nothing automatic for the rest (HL32).
- **24** Exchanging an alternative holiday defaults to RDP (or ADP) on the
  exchange date, editable, with the agreement recorded (HL33).
- **25** Alternative holidays counted in days, with that day's hours stored
  (HL33).
- **26** Exact rates; each payment rounded once to cents.
- **27** Family violence leave included with sick leave, records kept
  private (HL27).
- **28** Leave liability and the running 8% shown as a report; posting to
  the ledger waits for its own example (HL42). (Since 2 Oct 2026 posted:, HL52-HL56.)
- **29** Cash-ups need the written request and answer attached, and the
  one-week limit is enforced (HL12).

### Built, and refused rather than guessed (leave build)

Each refusal says "Not supported yet (refused rather than guessed)" and
what it is. As well as the list above:

- leave for anyone whose first sick or annual entitlement arose before
  Tohyee's first pay run for them, or who was paid P3's typed holiday pay,
  and any calculation needing earnings from before Tohyee, **unless they
  have opening balances** (since 2 Oct 2026, HL43-HL48, built); their holiday pay on finishing stays typed;
- with opening balances: casual employees, an opening date inside a pay
  period, gaps or overlaps in the earnings rows, typed holiday pay after
  the opening date, ADP over a row only partly inside the 52 weeks, and
  leave needing earnings from before the first row (HL48);
- deducting advance holiday pay worth more than the 8% (HL15);
- back pay for a pay period with leave or holiday pay in it;
- paying annual holidays before they're taken, without the s 27(1)(a)
  agreement;
- leave settings that change part way through a pay period;
- relevant daily pay for a public holiday for someone whose hours vary
  (use ADP), and the s 40(3) public holidays for someone whose hours vary;
- public holidays in years Tohyee has no dates for (2028 on);
- employees booking their own leave: **built on 2 Oct 2026
  as leave requests** (HL49-HL51), approved by their
  approver or payroll access;
- posting the leave liability to the ledger: designed (HL52-HL54) and **built on 2 Oct 2026** (HL52-HL56).

### Decided (leave build)

The owner asked Claude to "look up what you need to and make the calls
yourself" (2 Oct 2026). What was
asked is kept under each.

1. **Opening balances: yes, built** (examples HL43-HL48).
   Asked: "Tohyee keeps leave only from its own pay runs, so anyone
   employed before an organisation started payroll in Tohyee is refused
  . Most organisations will need opening balances (annual
   weeks and the date last entitled, sick days, alternative holidays) and
   the earlier 12 months' gross earnings and days worked. Shall we write
   worked examples for them next?"
2. **Employees' own leave requests: yes, like P9's timesheets** (examples HL49-HL51). Asked: "Employees' own leave requests (like
   P9's timesheets: hours only, approved by a manager)? left
   them out."
3. **Advance holiday pay over the 8%: still refused**, because IRD's tax
   treatment of the recovery couldn't be confirmed. Asked:
   "Advance holiday pay over the 8% on leaving (HL15): with written
   consent, take it off gross pay (as is common) or as an after-tax deduction?"
4. **Back pay over periods with leave: still refused**; the law doesn't
   say whether a backdated rise changes holiday pay already paid
  . Asked: "Back pay over periods with leave (XP question
   5): pay the leave difference at the new rate, or keep refusing?"
5. **Paying annual holidays before they're taken: not built**; the s 27(1)
   agreement is recorded instead. Asked: "Paying annual
   holidays before they're taken (s 27(1)): needed, or will every employee
   agree to be paid in the usual pay?"
6. **"Otherwise a working day" from 2 of the last 4 weeks: kept as a
   suggestion only**, with Employment NZ's other factors shown beside it
  . Asked: "Suggesting 'otherwise a working day' from 2 of
   the last 4 weeks: right?"
7. **Hours beyond the usual day on a public holiday: as built**. Asked: "Hours worked on a public holiday beyond the usual day at
   the ordinary rate, time and a half: right?"
8. **The usual pay from the usual week: as built**. Asked:
   "The usual pay from the usual week replaces P3's Ordinary time for
   people with a fixed week, and gives leavers their usual hours to the
   finish date. Agreed?"
9. **Redundancy isn't gross earnings: as built**. Asked:
   "Redundancy isn't gross earnings for holiday pay, following Employment
   NZ's view. Agreed?"
10. **Posting the liability: yes, designed, built next** (examples HL52-HL54; built 2 Oct 2026 with and HL55-HL56). Asked: "The liability report values alternative
    holidays at a usual day's OWP; posting the liability
    still waits for its own example. Want posting next?"
11. **The anniversary day must be chosen: as built**.
    Asked: "Anniversary day must be chosen for the organisation (or the
    employee) before public holidays are paid. Fine?"
12. **2028's public holidays: not added until Employment NZ publishes
    them**. Asked: "2028's public holidays aren't published
    yet; they'll need adding before pay periods in 2028 (the Holidays Act
    runs to 6 Aug 2028)."
13. **Aroha's anniversary day is Wellington's** (Mon 25 Jan 2027; HL13 says so). Asked: "Aroha's anniversary day in HL13: which
    region? Otago's (Mon 22 Mar 2027) falls in her booking."
14. **Cash-ups at the rate on the date agreed: as built**.
    Asked: "Cash-ups at the rate on the date agreed (HL12),
    not the date paid: right?"

### Questions for the owner (posting the leave liability), decided

The owner asked for open questions to be decided by law, then ERP software, then
other accounting software. What was asked is kept
under each.

1. **Sick leave carried over: kept out** (PBE IPSAS 39 para 17). Corrected on 19 Oct 2026: it's in where assessed (HL62). Asked: "Add a typed estimate per organisation, or keep it out?"
2. **Finished, final pay not yet paid: kept in the report until the final
   pay's pay date** (HL53, HL57, HL58). Asked: "Keep finished
   employees in the report until their final pay is approved, or accept
   the cut-off?"
3. **Employer KiwiSaver on the leave: added** (HL59, HL60).
   Asked: "The employer KiwiSaver contribution that will be paid on the
   leave isn't in the liability. Add it?"
4. **Month-end reminder: yes, on the home page** (HL61).
   Asked: "Should Tohyee remind (or offer) a posting at each month end or
   on Period close?"

## Leave and timesheets in pay runs (LTF1-LTF10; built by Claude 27 Dec 2026, following common practice, not yet reviewed)

These settle how leave, timesheets and pay lines fit together. Employment NZ's
pages were read on 27 Dec 2026 through a summarising fetch tool, so check them.
Approved pay runs are never worked out again. Everyone is on **30.00** an hour,
8 hours Monday to Friday, unless it says otherwise. Labour Day is Mon 26 Oct 2026.

Tested in `tests/integration/payroll-leave-timesheet-fixes.test.ts`,
`tests/unit/payroll-leave-days-paid.test.ts` and `tests/unit/payroll-leave.test.ts`.

- **LTF1 Unpaid leave comes off the pay.** Mia has parental leave from Mon 12 to
  Wed 21 Oct 2026. The week of 12 Oct pays **0.00**; the week of 19 Oct pays
  Thursday and Friday, 16 × 30.00 = **480.00**. A pay run of nothing can be
  approved (later leave needs it) and has no journal.
  - *Public holidays inside it.* A holiday is paid only if it would otherwise
    have been a working day. Employment NZ says that's not so in parental leave,
    and normally not in planned unpaid time off, so Tohyee doesn't pay it and
    says so. Sal (salary 62,400.00) has other unpaid leave from Mon 26 Oct:
    **0.00**. For unpaid sick, bereavement, family violence, volunteers and ACC
    leave it depends on the case, so the pay run waits for a recorded decision:
    yes pays the day (**240.00**), no pays nothing. A decision settles parental
    and other leave too.
    ([Employment NZ](https://www.employment.govt.nz/leave-and-holidays/public-holidays/public-holiday-falls-within-leave-period))
  - *Hours that vary, or typed by hand.* Tohyee can't tell what to take off, so
    the pay run can't be approved until someone saves the pay after the leave
    was recorded, or approved timesheets give the hours.
  - *Clashes* are refused: timesheet hours or booked leave on an unpaid day.
  - Unpaid leave is whole days. For part of a day, the timesheet has the hours.
- **LTF2 Agreed extras stay with timesheets.** Ben's usual week has 5 hours'
  overtime at time and a half on Thursday and a 10.00 shift allowance each day:
  1,200.00 + 225.00 + 50.00 = **1,475.00**, and the same with his approved
  timesheet of 8, 8, 8, 13 and 8 hours.
  - With 8, 8, 8, 10 and 0 hours: 32 ordinary **960.00**, 2 overtime **90.00**
    and 4 allowances **40.00**. A day's hours fill its ordinary hours first.
  - With 4 more hours on Saturday, Tohyee can't tell whether they're overtime or
    earn an allowance. The pay run waits until someone enters the pay by hand.
    So do more hours than usual on any day when the usual week has overtime.
    Without agreed extras they're ordinary time (TS8).
- **LTF3 A holiday worked is paid once.** Cas's hours vary. His timesheet has
  six 8-hour days, Labour Day among them, otherwise a working day. Ordinary time
  is the other 40 hours, **1,200.00**; Labour Day is 8 × 30.00 × 1.5 =
  **360.00**; total **1,560.00**, and an alternative holiday arises.
  - Not worked, with four 8-hour days: **960.00** and the holiday at average
    daily pay, **240.00**.
  - If only one week of a fortnight has a timesheet, the starting 80 hours may
    or may not have the holiday in them. The pay run waits, as in LTF1.
  - A timesheet with 8 hours and a holiday record with 4 are refused until
    they agree.
  - Corrected after the draft was made to Tuesday to Sunday, 48 hours, and
    Labour Day not worked: Ordinary time follows it, **1,440.00**. While the
    timesheet is reopened, the pay run waits.
- **LTF4 The final 8% is on untaken alternative holidays.** Ted works 5 weeks
  from Mon 5 Oct 2026, and 8 hours on Labour Day. Gross earnings are 5 ×
  1,200.00 + 120.00 = 6,120.00. His untaken alternative holiday is paid
  **240.00**, so the 8% is (6,120.00 + 240.00) × 8% = **508.80** (s 23), not
  489.60. After an entitlement it's the same (s 25): HL16 with HL33's 250.00
  untaken is (66,144.62 + 250.00) × 8% = **5,311.57**, and the total 9,526.19.
  Both of [Employment NZ's final pay examples](https://www.employment.govt.nz/pay-and-hours/pay-and-wages/final-pay)
  include them.
  - The last pay counts once. Uma works 3 weeks to Sun 25 Oct: 3,600.00 × 8% =
    **288.00**. If someone types 20 hours for her last week, 3,000.00 × 8% =
    **240.00**.
- **LTF5 A week with no work is known, or refused.** Average daily pay needs the
  days worked. Ivy's hours vary, with 24 agreed a week. She works 3 days
  (720.00), then takes the whole agreed week as annual holidays (720.00). Those
  bookings explain the week with no timesheet: 1,440.00 ÷ 6 = **240.00**.
  - Kit has a week with nothing recorded. It's refused, never taken as no work.
    Someone submits a timesheet with **no hours**, saying so, and it's approved:
    720.00 ÷ 3 = **240.00**. An approved week like that gives an hourly employee
    0 hours. It doesn't change how costs are split (TS6).
- **LTF6 Only the leave's own days count.** Leave on Fri 20 and Mon 23 Nov 2026
  is **2** days, not 4. Jo works 10 days for 2,400.00 and is paid 432.00 for the
  2 days (in advance, 2 of 5 days at 2,160.00 ÷ 2 a week): 2,832.00 ÷ **12** =
  **236.00**. The days are kept with the pay when it's made. Older pays use the
  booking's own days, or the usual week's.
- **LTF7 A month adds up to the salary.** A monthly salary of 62,400.00 is
  **5,200.00** a month. A day's leave or a public holiday is still paid at
  62,400.00 ÷ 52 ÷ 5 = **240.00** (s 9), and comes off the ordinary pay at the
  same 240.00. February 2026 with Waitangi Day and a sick day: 4,720.00 + 240.00
  + 240.00 = **5,200.00**. The other months do the same.
  - A month isn't always the salary. A holiday worked for 8 hours pays 360.00
    for the day, so October is **5,320.00**. Average daily pay, and annual
    holidays at average weekly earnings, can add to it as well.
  - Unpaid days come off by the month's share: 1 of November's 21 days leaves
    5,200.00 × 20 ÷ 21 = **4,952.38**, and a whole month leaves **0.00**.
  - Weekly, fortnightly and four-weekly pay is unchanged: it already adds up.
- **LTF8 Leave is never paid at 0.00.** Noa's hours vary, and she books annual
  holidays in her first pay period. There's no earlier pay to work a week's pay
  out from, so the pay run is refused until she has a usual week or the booking
  is cancelled. Cash-ups and average daily pay are the same.
- **LTF9 Payday file hours for a salary are 0 throughout.** IRD's file takes 0
  when hours aren't held. A 2,400.00 fortnight with Labour Day files **0**, not
  the holiday's 8.00 alone. An hourly employee's 72 hours and 8 of holiday file
  **80.00**.
- **LTF10 A split week counts leave hours too** (following common practice, not
  yet reviewed). Rua works 8 hours on Mon and Tue and takes 8 hours of annual
  holidays on Wed, Thu and Fri: 480.00 + 720.00 = 1,200.00. Where the 12 months
  start on the Wednesday, 24 of the 40 hours are inside them: **720.00**. The
  other 16 are **480.00**. A paid public holiday counts the same way, as an
  average day of the agreed week (40 ÷ 5 = 8) when hours vary. A part day
  of leave counts the hours off, beside the hours worked.
