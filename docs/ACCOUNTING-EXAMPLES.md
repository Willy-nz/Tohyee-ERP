# Accounting worked examples

These are the acceptance examples for posting and stock behaviour. Each one
has real numbers and a matching automated test, so "approved" means "a test
proves it". The examples are in one file per area in [examples/](examples/),
so changes to different areas don't clash. This page is only the index: no
example goes here.

## Finding an example

Every example has an ID, such as W3. Code, tests and other docs that say
"W3 in `docs/ACCOUNTING-EXAMPLES.md`" mean the example of that ID in the
area files. From the repository's root:

```sh
grep -rnw W3 docs/examples   # the example, and others that mention it
grep -rnw W3 tests           # its tests: test names start with the IDs they cover
```

Some IDs were used twice for different things: ST1 is both a stock example
and a Stripe bank feed one. Check that the title fits. "Above" and "below" in
an example can mean a section that's now in another area's file; its ID or
title finds it.

Tests in `tests/unit` cover the pure maths; those in `tests/integration` run
against a real PostgreSQL database.

## Adding or changing an example

1. Put it in the file for its area, in the section it belongs to, or in a new
   `##` section at the end.
2. Give it the next free number, or a new prefix that no file uses yet.
   `tests/unit/docs-index.test.ts` fails if two files define the same ID.
3. Use real numbers, and name the test that proves it beside the example.
   Mark it "following common practice, not yet reviewed" unless the owner
   approved it.
4. A new area gets its own file and a row below. Split a file before it
   passes about 2,500 lines.

## The areas

| Area | File | IDs start with |
| --- | --- | --- |
| AI connections | [examples/ai.md](examples/ai.md) | AIF, AIW, CEL, SWS, AIA, AIH, AGT |
| Analytics | [examples/analytics.md](examples/analytics.md) | AB, BM, MD, FS, RL, CF, TI, QC, PIC, PBG, DTX, APS |
| Analytics: Google, Meta and TikTok data | [examples/analytics-sources.md](examples/analytics-sources.md) | GA, GSC, GMC, GBP, GADS, META, TTK |
| Approval workflows | [examples/approvals.md](examples/approvals.md) | AW |
| Bank feeds and statement files | [examples/bank-feeds.md](examples/bank-feeds.md) | BK, BF, SF, ST, PP, WI, SEC |
| Bank reconciliation | [examples/bank.md](examples/bank.md) | BK, AIB, BB, BCP, RC, BR, FXB, MU, BKF, LATE |
| Bills, supplier payments and expense claims | [examples/bills.md](examples/bills.md) | B, DT, SPT, SP, SMP, RB, EC, BI, DU, MI |
| Bringing in existing books | [examples/import.md](examples/import.md) | IM |
| Budgets and cash flow | [examples/budgets-and-cash-flow.md](examples/budgets-and-cash-flow.md) | BU, CF |
| Chat | [examples/chat.md](examples/chat.md) | FCH, TCH |
| Consolidation | [examples/consolidation.md](examples/consolidation.md) | CO, FX, AC |
| Credit notes | [examples/credit-notes.md](examples/credit-notes.md) | CN, SCN |
| CRM | [examples/crm.md](examples/crm.md) | CH, MOD, CRM, MAIL, RPL, CRMF, CRT, CRMS, SM, CAI |
| Customer payments, overpayments and paying online | [examples/customer-payments.md](examples/customer-payments.md) | CP, MP, OP, PN, PPN, GC |
| Customers, salespeople and statements | [examples/customers.md](examples/customers.md) | SR, RC, CST |
| Exports and tax codes | [examples/exports-and-tax-codes.md](examples/exports-and-tax-codes.md) | EX, SD, TAO |
| Farming: farm dairy assessments and visits | [examples/farm-dairies.md](examples/farm-dairies.md) | DA, DV |
| Farming: general | [examples/farming.md](examples/farming.md) | FB, FK, FR, FMA, FA, CSR, FT, FUEL, TL, OPF |
| Farming: maps, water and virtual fencing | [examples/farm-maps-and-water.md](examples/farm-maps-and-water.md) | MA, AIM, FRN, OFC, LZ, FW, VF |
| Farming: mobs, animals and treatments | [examples/farm-animals.md](examples/farm-animals.md) | MOB, TRT, MED, BR, AN, BCS, LS, OPF, HT |
| Farming: pasture, rain and weather | [examples/farm-pasture-and-weather.md](examples/farm-pasture-and-weather.md) | MCV, FW, PF, RF, WX |
| Farming: the farm calendar | [examples/farm-calendar.md](examples/farm-calendar.md) | FC |
| Financial statements and performance reports | [examples/financial-statements.md](examples/financial-statements.md) | NPR, FS, RN, CFL |
| Fixed assets | [examples/fixed-assets.md](examples/fixed-assets.md) | FA |
| GST | [examples/gst.md](examples/gst.md) | G, LG, GP, SHG, GA, NR, GSR |
| Home | [examples/home.md](examples/home.md) | H, FH, HD, SD, CON |
| Income tax | [examples/income-tax.md](examples/income-tax.md) | ITX, TXF, NZT |
| Income tax for trusts | [examples/income-tax-trusts.md](examples/income-tax-trusts.md) | TRU |
| IRD documents and account files | [examples/ird-documents.md](examples/ird-documents.md) | ITX, ITX-IMP |
| Ledger: journals, rounding, locked periods and corrections | [examples/ledger.md](examples/ledger.md) | R, L, C, RCD, MJD, D, VJ, VP, JL, MSL, AJV, AJC |
| Livestock and its tax values | [examples/livestock.md](examples/livestock.md) | LV, RAT |
| Marketing | [examples/marketing.md](examples/marketing.md) | MKT |
| Multi-currency and exchange rates | [examples/multi-currency.md](examples/multi-currency.md) | F, MC, FX |
| My mail | [examples/private-mail.md](examples/private-mail.md) | PM |
| Notes, files and history | [examples/records.md](examples/records.md) | NF |
| Organisations, modules and logins | [examples/organisations.md](examples/organisations.md) | NFP, MOD, ENT |
| Payroll: employees, rates and pay runs | [examples/payroll.md](examples/payroll.md) | PE, PR, PRUN, PREP, XP, PAO, EMI |
| Payroll: Holidays Act leave | [examples/payroll-leave.md](examples/payroll-leave.md) | HL, LTF |
| Payroll: paying, bank files, payslips and payday filing | [examples/payroll-payments.md](examples/payroll-payments.md) | PPAY, PBF, PSLIP, PF |
| Payroll: timesheets, rosters and workforce budgets | [examples/payroll-time.md](examples/payroll-time.md) | TS, WB, RS |
| Products, services and line discounts | [examples/items.md](examples/items.md) | IT, DS |
| Projects, jobs and visits | [examples/projects.md](examples/projects.md) | PJ, JV |
| Quotes, sales orders and purchase orders | [examples/quotes-and-orders.md](examples/quotes-and-orders.md) | QT, SO, PO |
| R&D Tax Incentive | [examples/rd.md](examples/rd.md) | RD |
| Reports | [examples/reports.md](examples/reports.md) | P, SCE, SCF, CR, LE, RND, RX, AGP, ATX, GL, CRS, JR |
| Sales invoices | [examples/invoices.md](examples/invoices.md) | I, ZN, RI, RP, PD, LATE |
| Sales platform payouts and the bank | [examples/sales-platform-payouts.md](examples/sales-platform-payouts.md) | SPR, SPC, GS |
| Sales platforms (Shopify, WooCommerce) | [examples/sales-platforms.md](examples/sales-platforms.md) | SPC, SSD, GC, WC, SPD, SHP, SPF |
| Server: updates, backups and remote access | [examples/server.md](examples/server.md) | UPD, BKL, BKS |
| Shared calendar | [examples/shared-calendar.md](examples/shared-calendar.md) | SC |
| Spreading: prepayments and accruals | [examples/spreading.md](examples/spreading.md) | SW |
| Stock | [examples/stock.md](examples/stock.md) | W, LDC, ST, TR |
| Tracking categories and custom fields | [examples/tracking-and-custom-fields.md](examples/tracking-and-custom-fields.md) | TC, CS, CF |
| Work photos | [examples/work-photos.md](examples/work-photos.md) | WPH |
| Workshop | [examples/workshop.md](examples/workshop.md) | WK, WKS, WKB, WKD, WKR, WKL, WKN, WKE, WKF, WKI, WKC |
| Year end and period close | [examples/year-end.md](examples/year-end.md) | TB, YE, PC, BC |
