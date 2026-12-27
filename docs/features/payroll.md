# Features: Payroll: employees, rates and pay runs

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Payroll employee records** (PE1-PE12; examples not yet approved by the owner):
  employee details, pay frequency, tax code, student loan and KiwiSaver
  settings (including a temporary rate reduction approved by IRD, with its
  dates, PR13b); IRD numbers and bank accounts are encrypted. Employees are
  archived, never deleted. Job title, reports-to, pay groups (each with a pay
  frequency) and employee groups. **Pay rate history**: salary or hourly rate
  from a date, kept for ever; the current rate is the one in effect today.
  **Cost allocation**: where each employee's pay is charged, split by % across
  Department, Class, Location, a project and an R&D activity from the R&D
  register, totalling exactly 100.00%, from a date, keeping the history;
  the employee list shows each person's primary department. Splitting an amount
  shares out the cents so the parts always add back to the whole. **Payroll
  access**: only members an admin has given it to (bookkeeper or higher) can
  see or change any of this; the first owner has it to start with. Pay runs,
  paying wages and IRD, bank files, payslips, the payday filing file,
  timesheets, payroll reports and Holidays Act leave are below.
- **NZ payroll rates and calculations** (payroll stage P2, PR1-PR16, not yet approved by the owner): IRD's payroll figures for pay dates 1 April 2025 to 31
  March 2027, from IRD's Payroll Calculations and Business Rules
  Specification (2025-26 and 2026-27 editions), as dated data in
  `src/lib/payroll/rates/`, and pure functions for one pay's PAYE (tax codes
  M, ME, SB, S, SH, ST, SA, ND, NSW, CAE, EDW and their SL versions,
  including the ACC earners' levy and the independent earner tax credit),
  student loan deductions, KiwiSaver employee and employer contributions,
  the ESCT rate and ESCT. Weekly, fortnightly, four-weekly and monthly pays.
  The tests use IRD's own examples (the specification, IR335, KS4) and 976
  rows of IRD's PAYE deduction tables IR340 and IR341, which match exactly.
  Refused rather than guessed: STC and WT tax codes, other pay frequencies,
  pay dates outside those two years, ESCT threshold amounts between IRD's
  bands. There's no screen of their own; pay runs (below) use them.
- **NZ payroll pay items and pay runs** (payroll stage P3, PRUN1-PRUN11, not yet approved by the owner; everything needs payroll access and the bookkeeper role, reading too). **Pay items** (Payroll › Pay items): ordinary time,
  overtime (a multiple of the hourly rate), allowances (taxable or not),
  holiday pay typed as an amount, reimbursements, after-tax deductions (e.g.
  union fees) and the employer's KiwiSaver contribution, each with its own
  account and its tax treatment (taxable items are subject to PAYE, the ACC
  earners' levy and student loan together; whether it counts for KiwiSaver).
  Every organisation starts with a set mapped to its chart (wages 6200,
  employer KiwiSaver 6210, and new liability accounts PAYE payable 2200,
  KiwiSaver payable, ESCT payable, Student loan payable, Wages payable and
  Payroll deductions payable at the next free codes); admins add more and
  archive them. **Pay runs** (Payroll › Pay runs): a draft for a pay group,
  period and pay date with a line per employee working in the period, from
  their pay rate (salary per period, or hours for hourly staff); add or change
  earnings and deductions per person. Each person's gross, PAYE, student
  loan, KiwiSaver, deductions, net pay, employer KiwiSaver, ESCT and employer
  cost, and the run's totals, are worked out with IRD's rates for the pay
  date; anyone whose pay can't be worked out is shown with the reason, and the
  run can't be approved until it's fixed. **Approve** posts one journal dated
  the pay date: each earnings and employer KiwiSaver item to its account,
  split by each person's cost allocation on the pay date (cents exact), with
  PAYE, student loan, KiwiSaver (employee plus employer net of ESCT), ESCT,
  deductions and net wages credited to their liability accounts. Journal
  lines show totals by account and tracking, never a person; the per-person
  split is kept separately for people with payroll access. Locked and closed
  periods are respected, and an organisation can require someone other than
  the preparer to approve (someone who changed a draft's employee's tax
  code, student loan, KiwiSaver, ESCT, bank account or pay rate counts as
  preparing it, PRUN7b). Approved pay runs can't be changed, only voided
  with a reversing journal. Refused rather than guessed: child
  support, payroll giving, negative amounts, pay rate changes inside a
  period, tax codes and KiwiSaver rates IRD's rates don't support, and
  employer contributions other than KiwiSaver. (Extra pays, back pay and
  final pays came in P12, and leave in P8, below.)
- **Paying wages and IRD** (payroll stage P4, PPAY1-PPAY12, not yet approved by the owner; bookkeeper role and payroll access). **Wages** (on an approved pay
  run, "Wages paid"): record the net pay leaving a bank or credit card
  account in NZD, dated on or after the pay date, as one payment for the
  pay run or one per employee (so each bank line matches), in full or in
  part, never more than what's unpaid. Each posts Dr Wages payable / Cr the
  bank (WAGES-n), its lines saying "Net pay", never whose; it shows as a
  match suggestion on the bank statement like any payment. Voiding posts the
  exact reversal. **IRD** (Payroll › IRD payments): per IRD period (monthly,
  or twice a month, set under Payroll › Pay items), what the approved pay
  runs paid in it owe for PAYE (incl. the ACC earners' levy), student loan,
  KiwiSaver and ESCT, what's been paid and what's owing, with IRD's due date
  (20th of the next month; twice a month: 20th and 5th, 16-31 December by
  15 January; a weekend shows the Monday IRD accepts). Pay any part of each
  liability up to what's owing (IRD-n: Dr each liability, Cr the bank), and
  void payments. Undo in order: a pay run can't be voided while it has wage
  payments or its IRD period has IRD payments, and a payment matched on the
  bank statement must be unreconciled first. Locked periods apply. Not built:
  public holidays in due dates, IRD penalties and interest, child support.
- **Bank files for paying wages** (payroll stage P5, PBF1-PBF7, not yet approved by the owner; bookkeeper role and payroll access). On an approved pay
  run, "Make bank file" writes a direct credit file of each employee's
  unpaid net pay, from a bank account set up under Settings › Bank files
  (admins enter its account number and bank): ANZ domestic extended, ASB
  FastNet MT9 or BNZ IB4B (one statement line or one per employee), each to
  the bank's published specification, with the hash total. Employees' bank
  accounts are checked (bank-branch-account-suffix) first. Making a file
  posts nothing; record the payment under Wages paid after uploading it.
  Westpac and Kiwibank are refused (no published file specification), as is
  ASB's CSV format. The file pays the bank account kept when the pay run
  was approved, with a warning if the employee's account has changed since
  (PBF8).
- **Payslips** (payroll stage P5, PSLIP1-PSLIP6, not yet approved by the owner; bookkeeper role and payroll access). For each employee on an approved pay
  run: employer, employee and start date, pay period and pay date, tax
  code, earnings with hours and rates, gross, PAYE (incl. ACC earners'
  levy), student loan, KiwiSaver, other deductions, net pay, the bank
  account masked to its last 3 digits, employer KiwiSaver and ESCT, and the
  year to date for the tax year. Print, download as a PDF, or email to the
  employee (one or everyone with an email address) from the organisation's
  email account; the email's text and the audit log have no figures. Since
  P8, leave balances at the end of the period (annual holidays, sick
  leave, alternative holidays; never family violence leave). Not shown:
  hours each day. No employee self-service portal.
- **Payday filing file** (payroll stage P6, PF1-PF9, not yet approved by the owner; bookkeeper role and payroll access). On an approved
  pay run, "Payday filing" makes IRD's employment information file (the
  2026-27 file upload specification's HEI2 header and a DEI line per
  employee: IRD number, name, tax code, start date if in the period, pay
  period, pay cycle, hours paid, taxable gross earnings, PAYE, student loan,
  KiwiSaver deductions, net employer contributions and ESCT) to upload in
  myIR, and shows its due date: 2 working days after the pay date, as the
  tax law counts working days (PF6). Employees starting in the period are
  listed so their details can be given in myIR. An IRD number that doesn't
  pass IRD's check digit is warned about on the card; the file is still
  made (PF11). The employer's IRD number
  and payroll contact are set by admins under Payroll › Pay items. Making
  the file posts nothing and records only an audit event with its SHA-256;
  there's no "filed" tick. Not built: the employee details file, EI
  amendments, filing straight to IRD's gateway, and fields for things
  Tohyee doesn't pay yet (child support, ESS: always 0). Since P12 the
  lump sum indicator, the finish date of a final pay and redundancy (not
  liable for the ACC earners' levy) are filled in. No file has been
  through myIR's checker yet.
- **Payroll reports** (payroll stage P10, PREP1-PREP8, not yet approved by the owner; no migration). Payroll › Reports, for people with
  payroll access (bookkeeper or higher) only, read-only, by pay date, from
  approved pay runs' stored figures and the shares each used (allocation or
  timesheets), never recalculated: **labour cost** by Department, project,
  R&D activity, pay item or employee with a column per pay item, filtered by
  any of those together (reimbursements on their own line); the **payroll
  summary** (each pay run gross to net, employer KiwiSaver and ESCT, totals
  by pay item); the **reconciliation to the ledger** (each payroll account's
  payroll figure against its ledger movement, with every other journal that
  explains the difference: voided pay runs and payments, manual journals,
  other documents); **headcount and FTE** at a date and by month (usual
  hours ÷ a standard week (saved per organisation, 40.00 unless changed, or typed for one report); usual hours from the employee's
  usual week where they have leave settings, else the pay rate's, and
  salaries without a usual week count 1, marked assumed (PREP9); by Department from the allocation; starters, leavers and who was
  paid); **employee earnings history**; and **PAYE, KiwiSaver and student
  loan** by month, tied to each pay run's employment information file (made
  or not, from the audit log) and IRD payments. Voided pay runs are listed,
  not counted. Each exports as CSV, recorded in the audit log without
  figures or names. (Leave reports are under Payroll › Leave since P8; wage budgets are P11, below.) Not built:
  reports by pay period, a view for people without payroll access.
- **Extra pays, back pay and final pays** (payroll stage P12, XP1-XP14, not yet approved by the owner; tenant migration 0069).
  Admins add pay items of the kinds **Extra pay** (bonuses, gratuities,
  lump sums), **Back pay**, **Holiday pay on finishing** (worked out
  outside Tohyee) and **Redundancy**, each to its own account. In a pay
  run, extra pays are taxed under IRD's extra pay rules (payroll
  specification 2026-27 5.11, 5.12): the employee's regular pay in the four
  weeks to the pay date annualised (× 13, or × 12 for a monthly pay; none
  gives $0), plus the extra pay, picks the rate; the ACC earners' levy up to
  its maximum; one truncation to cents. Secondary codes add their low
  threshold; ND and NSW use their flat rate; ME gets no credit on extra
  pays. A final pay with holiday pay on finishing or redundancy uses the
  last 2 paid periods (× 26, 13, 6.5 or 6). Redundancy has no levy and no
  KiwiSaver; student loan is on the whole pay. Back pay: "Add back pay"
  picks a pay rate from the employee's history and adds a line for each
  approved pay period it covers that was paid at less (Ordinary time, and
  overtime at the old rate × its multiplier), never twice. Drafts include
  people finishing in the period (hourly leavers start at 0 hours to fill
  in, or since P8 their usual hours to the finish date); since P8 Tohyee
  works out holiday pay owed on finishing where it keeps the employee's
  leave, and the screen says so where it doesn't. The EI file has the lump sum indicator, the finish date and
  redundancy as not liable for the levy; payslips note extra pays and final
  pays; reports and journals show each new pay item; the R&D claim counts
  bonuses, back pay and holiday pay on finishing. Refused rather than
  guessed: short or mixed four-week windows, fewer than 2 paid periods on
  leaving, an extra pay on a final pay without a termination item,
  termination items on any other pay, CAE and EDW extra pays, redundancy
  for ND and NSW or where the levy's maximum falls inside mixed extra pays,
  a higher rate on request, separate extra-pay pay runs, holiday pay on
  back pay and periods with holiday pay, rates starting part-way through a
  paid period, lower rates, a change of basis, overtime at a typed rate,
  and a salary period that wasn't paid the full salary (XP11b).
