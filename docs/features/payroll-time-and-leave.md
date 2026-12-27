# Features: Payroll: timesheets, rosters, workforce budgets and leave

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Rosters** (Payroll, Rosters; RS1-RS4 approved by the owner, tenant migration 0130), like rostering software: **areas** (such as the shop) each with
  a weekly budget, and each week's **shifts** with an unpaid break, costed as
  hours at the employee's hourly rate plus employer KiwiSaver (salaried
  shifts show hours, not cost). **Unavailability** (a weekday every week, or
  dates) is added by the employee under My shifts or by payroll; rostering
  someone then needs a reason. Shifts in booked leave are flagged "on leave"
  and not counted. **Publishing** keeps a copy that employees with a linked
  login see under **My shifts**; later changes are listed until published
  again. **Emailing staff**: publishing can email each
  employee their own shifts for the week, and a later publish emails only
  those whose shifts changed, including anyone taken off. Emails are plain
  text, have no pay figures, and go out through the organisation's own
  email. Anyone not emailed (no address, or email not set up) is listed.
  The weekly budget is typed on the area, not taken from the monthly
  workforce budget. Needs payroll access. Posts
  nothing. **Copy last week** (RS9, following common practice, not yet
  reviewed) copies the week before's shifts a week on at the same local
  times, leaving out and listing anyone unavailable, finished or already
  rostered then.
- **Clocking in** (Payroll, Clock-ins; RS5-RS8 approved by the owner, tenant migration 0131): a **shared device** at the shop is set up by
  someone with payroll access and keeps a key in a cookie; `/clock` on it
  lets staff (login or not) tap their name, type a **PIN** (4-8 digits,
  hashed; five wrong tries lock that person for 15 minutes) and clock in or
  out or start and end a break. Exact minutes, no location. Clocking out puts
  the time on the person's **timesheet** as other work, marked "from
  clock-in"; a submitted or approved week is left alone and the time waits
  under **Needs attention**. A shift not clocked out by midnight needs a
  manager to enter the out time, with a reason, before it reaches the
  timesheet or the person can clock in again. The roster week shows rostered
  against clocked hours and the difference at their rate.
- **Timesheets** (payroll stage P9, TS1-TS11, not yet approved by the owner; tenant migration 0067). Payroll › Timesheets: one
  timesheet per employee per week (Monday to Sunday unless the organisation starts its weeks on another day, TS12) of hours per day, to 2
  decimal places, by R&D activity, Department, project, any combination, or
  "other work" (spread by the default allocation); "Fill from project time"
  suggests rows from the employee's project time. Every entry is stamped by
  the database with who and when, a change replaces the entry (the old one is
  kept) and clearing a cell removes it; entries made more than 14 days after
  the work are flagged "entered late". Employees linked to their login fill
  in and submit their own (viewers can; timesheets show hours, never pay);
  their timesheet approver (bookkeeper or higher), or the login of their
  reports-to manager, or anyone with payroll access approves or rejects with
  a reason, never their own; approval locks the timesheet and only payroll
  access can reopen it, never once an approved pay run used it. Pay runs
  approved afterwards split each employee's costs by the approved hours for
  the days covered and the default allocation for the rest (largest
  remainder, as PE3), keep the shares and the timesheets used, and give an
  hourly employee whose whole period is covered their timesheet hours as
  Ordinary time, with the overtime and allowances agreed in their usual week
  (LTF2; hours that don't match it wait for a person). A week nothing was worked
  in can be submitted and approved with no hours (LTF5); PAYE and the rest are calculated as before. The R&D claim
  counts timesheet shares as time records (the 100% rule stays for the
  allocation's share) and notes timesheets approved after their pay run. Not
  built: leave and overtime from timesheets (since P8 hours on a public
  holiday count as hours worked on it), reallocating a posted pay to a
  late timesheet, copying timesheet hours into project time.
- **Workforce budgets** (payroll stage P11, WB1-WB7, not yet approved by the owner; tenant migration 0068). Payroll › Workforce
  budget, for people with payroll access (bookkeeper or higher): wages by
  **employee** or **position** (to be hired) and month over 1-24 months,
  salary × FTE ÷ 12 or hourly rate × hours × 52 ÷ 12, whole months from a
  start to an optional end month, **pay rises from a month**, employer
  KiwiSaver at the line's rate (truncated as pay runs do; ESCT adds no
  cost). An employee line copies their pay and KiwiSaver rate when added
  and is split by their cost allocation on the 1st of each month; a
  position has its own % split by Department and project. Each line's
  month is rounded once to the cent and split with the allocation rule, so
  Departments add up. A workforce budget **feeds** chosen budgets (each
  budget fed by at most one): it writes the Ordinary time and KiwiSaver
  employer accounts for all its months, only the shares tagged with a
  Department, Class or Location budget's value, and those amounts are
  read-only on the budget (the database refuses other changes); they're
  rewritten on every save and on **Update budgets**, and the screen says
  when they're out of date (an allocation changed). Taking a budget off
  leaves its amounts as typed amounts. **Budget vs actual for wages** by
  month and Department against P10's labour cost by pay date. Audit events
  without amounts or names. Not built: part months, more than one person
  per position line, overtime, holiday pay and other on-costs, a future
  KiwiSaver minimum rate, following later pay rate changes automatically.
- **Holidays Act leave** (payroll stage P8, HL1-HL42, not yet approved by the owner; tenant migration 0070; bookkeeper role and payroll access). Built for the Holidays Act 2003 until each
  employee's first pay period starting on or after 6 Aug 2028 (refused
  after that: the Employment Leave Act 2026 comes later). Each employee's
  **usual week** (hours each day, regular overtime and allowances, or hours
  that vary with the agreed week), RDP or ADP with the reason, the
  agreement to pay annual holidays in the usual pay, a part-day sick leave
  agreement, casual or not, and their anniversary day, dated. Drafts get
  the usual pay from the usual week and Tohyee's **leave lines**: annual
  holidays at the greater of ordinary weekly pay and average weekly
  earnings over 12 calendar months (in advance at AWE since the start
  before 12 months, with a warning), sick, bereavement and family
  violence leave ("Special leave") and alternative holidays at relevant or
  average daily pay, public holidays not worked at RDP or ADP and worked
  at time and a half with an alternative holiday, part days, agreed
  **cash-ups** (written request and answer attached, at most 1 week a
  year, an extra pay) and **exchanged alternative holidays**; a final pay
  gets **holiday pay owed on finishing** (untaken weeks, the public
  holidays they'd have covered, the 8%, untaken alternative holidays, which
  the 8% is on too, LTF4). **Unpaid leave** comes off the usual pay; a public
  holiday inside it isn't paid in parental leave or time off, and otherwise
  waits for a decision (LTF1). For hours that vary or were typed by hand, the
  pay run waits until someone checks and saves the pay (tenant migration 0348).
  Monthly salaries with leave or holidays add back to the salary (LTF7).
  Every entry keeps its hours, units and the rate's inputs; balances count
  approved pay runs (voiding gives leave back); approving works leave out
  again and stops if it changed. **Public holidays** 2025-2027 as dated
  data with Employment NZ as the source, moved off weekends per employee;
  for hours that vary Tohyee suggests whether a holiday would otherwise
  have been a working day and the person running pay records it. Unpaid
  leave moves the anniversary unless a written agreement to count it is
  attached. Payroll › Leave: balances, bookings, public holidays and
  decisions, cash-ups, the **leave liability report** by Department with
  the running 8% (posted to the ledger since 2 Oct 2026, below), settings; each employee's
  printable **holiday and leave record** (s 81) with CSV. Refused rather
  than guessed: deducting advance holiday pay over the 8% (IRD's tax treatment not confirmed), back pay over leave, paying holidays before they're taken, and the
  section's own list (closedowns, transfers, being on call, pay-as-you-go
  8%, board, ACC, more than the minimums).
- **Opening leave balances** (HL43-HL48, tenant migration 0071; payroll access). For someone employed before Tohyee's
  first pay run for them: on the employee's leave, their balances as at the
  end of a pay period (annual weeks and the last entitlement date, weeks
  cashed up that entitlement year, advance holiday pay, sick and family
  violence days, untaken alternative holidays with the dates they arose)
  and their earlier earnings one row per pay period (gross, the irregular
  part, days worked or on paid leave), with the source and the previous
  payroll's report attached, both required. Tohyee then treats them as its
  own records, so annual holidays, AWE, ADP, the running 8%, the liability
  report and holiday pay on finishing work for them; typed holiday pay up
  to the opening date is covered. Replaceable (the old one kept) until a
  pay run has paid them leave. Refused: casual employees, an opening date
  inside a pay period, gaps or overlaps in the rows, and leave whose
  window starts before the first row.
- **Employees' own leave requests** (HL49-HL51; Payroll › Leave requests, viewers and up, like Timesheets). An employee
  linked to their login asks for leave and sees their annual and sick
  balances in weeks and days; their timesheet approver, reports-to
  manager's login or payroll access approves, which books the leave as the
  approver (the next pay run pays it), or rejects it with a reason; the
  employee changes or withdraws it until then. Days and hours only, never
  pay; family violence leave shows as "Special leave" to approvers.
- **Posting the leave liability** (HL52-HL56, tenant migration 0072; payroll access and the bookkeeper role). Payroll › Leave › Liability: "Post leave liability" at a date
  makes one journal (LEAVELIAB-n) for the change since the last posting
  not voided: the liability report's total (annual holidays entitled to,
  the running 8%, untaken alternative holidays, any expected sick leave
  assessed; never bereavement or family violence leave) by Department, Dr leave expense / Cr employee
  entitlements, or the other way when it falls, tagged with the
  Department, never naming anyone. Leave paid in pay runs still goes to
  wages; the next posting takes the fall. The two accounts are payroll
  settings (Payroll › Pay items, admins); the entitlements account is
  locked while a posting has left a liability in it. Refused: a date
  before the last posting, a locked period, no accounts, a problem on any
  row of the report (named), nothing to post. Only the latest posting is
  voided, with the reversing journal; the ledger won't correct them.
  Audited without figures. Since (2 Oct 2026, HL53,
  HL57-HL61, tenant migration 0073): someone who has finished stays in the
  report until their final pay's pay date, at the holiday pay on finishing
  on it (a problem that blocks posting while the final pay isn't
  approved); the employer KiwiSaver on enrolled employees' leave (gross,
  truncated to cents) is posted as its own pair of lines, "Employer
  KiwiSaver on leave"; and the home page reminds bookkeepers with payroll
  access to post after each month end with approved pay runs. Sick leave
  carried over (HL62, tenant migration 0160): someone with
  payroll access can record the days an employee is expected to take
  beyond their new entitlements, from a date and with a reason (never more
  than their balance; 0 takes it out); they're valued at a usual day's pay
  and posted with the rest. Without one, it's not in (NZ IAS 19 and PBE
  IPSAS 39 paras 16-17). Tohyee doesn't estimate the days.
