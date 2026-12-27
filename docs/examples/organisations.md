# Worked examples: Organisations, modules and logins

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

"Turning Accounting and Tax off" is part of "Issues #180-, 8 Oct 2026", whose
introduction (when the owner approved it, and with what answers) is in
[gst.md](gst.md).

## Not-for-profit (examples not yet approved by the owner)

The first tranche reuses Advanced reporting's tracking categories/custom
segments for funds, and its budget and custom-report features. Set up a custom
segment called **Fund**, with values grouped under **Unrestricted**,
**Restricted** or **Endowment**; make it required if every income and expense
line must be assigned. Tag the income/expense lines with the named fund value.
This follows the usual custom segments for NFP financials
and other accounting software's tracking categories:
both use transaction classifications to analyse financial activity; Tohyee
uses its existing tracking tags rather than a duplicate fund dimension. Turn
on Advanced reporting as well as Not-for-profit to create and use these tags.
Fund labels are for analysis: they do not change a journal, GST treatment or
the recognition policy for a grant.

- **NFP1** In June 2026, the Community workshops fund (a value under
  Restricted) earns **1,000.00** in workshop fees and incurs **400.00** in
  printing costs. Post Dr 1000 Cash 1,000.00 / Cr 4000 Workshop fees 1,000.00
  (Fund: Community workshops), then Dr 6010 Printing 400.00 (Fund: Community
  workshops) / Cr 1000 Cash 400.00. The profit and loss split by Fund shows
  revenue **1,000.00**, expenses **400.00** and net profit **600.00** for
  Restricted. The $600 is this period's tagged activity, not a claim about the
  fund's closing equity balance. A budget can be assigned to the fund value
  and compared with its tagged actuals (BU5-BU7).

### Not supported yet (refused rather than guessed)

- **Fund equity balances carried forward by fund**: the existing balance sheet
  calculates total retained and current-year earnings; income/expense tags do
  not allocate untagged assets or liabilities. Do not treat a fund's tagged
  period surplus as its equity balance. The owner needs to decide how opening
  balances and shared assets/liabilities are allocated, and whether the
  year-end schedule is calculated or posted.
- **Grants and conditional funding**: no grant register, condition tracking,
  deferred-income release or grant-specific recognition is provided. XRB
  distinguishes conditions from restrictions in [PBE IPSAS 23](https://www.xrb.govt.nz/standards/accounting-standards/not-for-profit-standards/standards-list/pbe-ipsas-23/).
  The predecessor [PBE SFR-A (NFP)](https://www.xrb.govt.nz/standards/accounting-standards/not-for-profit-standards/standards-list/pbe-sfr-a-nfp/)
  and [PBE SFR-C (NFP)](https://www.xrb.govt.nz/standards/accounting-standards/not-for-profit-standards/standards-list/pbe-sfr-c-nfp/)
  apply to earlier reporting periods;
  XRB's Tier 3 and Tier 4 requirements apply to periods beginning on or after
  1 April 2024. The current Tier 3 requirements include documented
  expectations, so the older condition/restriction rule alone is not enough
  to implement current grants. Confirm the entity's tier, period and grant
  terms against [XRB Tier 3](https://www.xrb.govt.nz/standards/accounting-standards/not-for-profit-standards/standards-list/reporting-requirements-for-tier-3-not-for-profit-entities/)
  and [Tier 4](https://www.xrb.govt.nz/standards/accounting-standards/not-for-profit-standards/standards-list/reporting-requirements-for-tier-4-not-for-profit-entities/)
  before adding grant recognition. Do not use an ordinary journal as a claim
  that a grant has been recognised correctly.
- **Donation tax-credit receipts**: Tohyee does not produce these. IRD's
  [receipt requirements](https://www.ird.govt.nz/roles/not-for-profits-and-charities/running-your-nfp/requirements-for-creating-donation-receipts)
  (reviewed 1 Oct 2026) confirm the donor's name, donation amount and date,
  that the payment is a donation, and the receiving organisation's name and
  IRD number. Confirm any other particulars and layout against the current
  IRD guidance before generating a receipt that donors could rely on.
- **Tier 3 and Tier 4 performance reports**: built; see "Tier 3 and Tier 4
  performance reports" below (NPR1-NPR11).
- **Incorporated societies**: no society-specific financial statements,
  filing dates or audit checks are implemented. Ask the owner which clients are
  societies, whether they are registered charities, and which reporting
  requirements apply; see [Incorporated Societies Act 2022, ss 102 and 108](https://www.legislation.govt.nz/act/public/2022/0012/latest/whole.html).

### Turning Accounting and Tax off

Today Accounting and Tax are always on; CRM, Analytics, Advanced reporting
and Not-for-profit can be switched. Several things are built on the books:
CRM companies are accounting contacts, an opportunity can become an
invoice, Shopify and WooCommerce orders post to the books, and Analytics
copies the ledger. Server setup (`/setup`) only makes the first server
admin; organisations are created later, so modules would be chosen when an
organisation is created, not at `/setup`.

Setup: a server admin creates two organisations: **Koru Leads** with only
CRM, and **Koru Numbers** with only Analytics.

- **MOD2** Koru Leads: the app switcher shows only CRM, signing in goes to
  `/crm`, and no Accounting menus show. Opening an Accounting address (say
  `/operations/invoices`) shows "Accounting is off for Koru Leads" with a
  link to its Modules settings. Those settings move to a page every app can
  reach, since `/operations/settings` belongs to Accounting.
- **MOD3** In Koru Leads, companies, people, opportunities and activities
  work as now. "Make an invoice" on an opportunity is hidden, and the API
  refuses it: "Accounting is off". Companies are still kept as contacts, so
  turning Accounting on later shows them as contacts.
- **MOD4** Koru Numbers: signing in goes to `/analytics`; CSV and Excel
  sources load as now; the books copy has no ledger, invoice or item tables.
- **MOD5** The last module can't be turned off: "Keep at least one of
  Accounting, CRM or Analytics on." Advanced reporting and Not-for-profit
  need Accounting, so turning Accounting off turns them off too, after a
  confirmation that lists them.
- **MOD6** Turning Accounting off in an organisation with posted journals
  keeps everything. Bank feeds, Shopify and WooCommerce syncs, repeating
  documents and payroll reminders pause while it's off. Turning it back on
  shows everything as it was, and feeds catch up from where they stopped.
- **MOD7** Existing organisations keep Accounting and Tax on, so nothing
  changes for them.

Answered by the owner, 8 Oct 2026: modules are chosen when an organisation is
created (and changed later), not at `/setup`; "Tax" is the GST registration
switch, not a separate module. Approved with the suggestions:
feeds pause while Accounting is off (MOD6) rather than refusing, and payroll
stays part of Accounting. As built:

- The Modules page is `/operations/modules`, opened from the account menu
  (top right) in every app, like the profile page. It, the profile and the
  members page still open with Accounting off; any other Accounting address
  shows "Accounting is off for Koru Leads", and `/operations` itself goes to
  the CRM (or Analytics).
- With one app on there's no app switcher at all (it only shows when
  there's somewhere to switch to).
- MOD4: with Accounting off the books copy has no contacts table either, so
  only the CRM's tables are copied (when the CRM is on).
- MOD6: paused while off: bank feeds (Akahu, SimpleFIN, Stripe, PayPal,
  Wise and statement files), Shopify and WooCommerce syncs (webhooks are
  accepted but left for the catch-up sync), repeating invoices and bills
  (missed dates are made once it's back on), the bills inbox, online
  payment checks and ECB rates. Accounting's top-bar notices are hidden.
  There is no payroll reminder job to pause.
- Only making an invoice or sales order from an opportunity is refused on
  the server (MOD3); other Accounting API calls aren't refused while it's
  off, only hidden from the screens.
- If the new organisation's database can't be created straight away, its
  modules keep their defaults and are set under Modules after the repair.

## Business structure (ENT1-ENT8; 20 Nov 2026; following common practice, not yet reviewed)

Tested in `tests/integration/business-structure.test.ts` and
`tests/unit/business-structure.test.ts`. Settings › Business structure holds
what kind of entity the organisation is and its IRD number. Words and
defaults only: nothing already posted changes.

- **ENT1 The types.** Sole trader, partnership, company, look-through company,
  trust, or incorporated society. Left blank until someone chooses; owners
  and admins choose it.
- **ENT2 IRD number.** 8 or 9 digits, kept as 9, and checked with Inland
  Revenue's published check digit (a mistyped number is refused: "That IRD
  number doesn't pass Inland Revenue's check. Check the digits."). It's
  optional.
- **ENT3 Income tax follows it.** A company's income tax workpaper is for a
  company, a sole trader's for an individual, a trust's for a trust (TRU1),
  and Income tax's own choice then follows Settings and can't be set against
  it. Tohyee doesn't work out income tax for partnerships, look-through
  companies or societies: the workpaper says so ("Tohyee's income tax is for
  companies, sole traders and trusts. A partnership's partners are taxed on
  their shares."), as each of those is taxed differently.
- **ENT4 Year-end notes.** The draft notes for special purpose statements say
  what the entity is (for example "a company registered under the Companies
  Act 1993"), and keep only the wording for that type: a company's notes
  keep the Tax Administration (Financial Statements) Order 2014 and
  associated persons; a trust's the Domestic Trusts Order 2022; a sole
  trader's, partnership's and look-through company's leave both out and ask
  the preparer to name the framework. Saved notes don't change.
- **ENT5 Equity note.** Named for the type: shareholders' equity and current
  accounts (company, look-through company), trust capital and beneficiaries'
  current accounts (trust), partners' capital and current accounts
  (partnership), owner's equity (sole trader), accumulated funds
  (incorporated society).
- **ENT6 Income tax note.** A company: tax on the year's taxable income. A
  look-through company: the company isn't taxed; its owners are taxed on
  their shares. A partnership: likewise for the partners. A sole trader:
  income tax is the owner's, not the business's, and paying it counts as
  drawings. A trust or society: left for the preparer to describe.
- **ENT7 Directory.** The printed directory page shows the entity type and
  the IRD number, and Settings › Directory names its people for the type
  (directors, trustees, partners, committee members).
- **ENT8 Payroll.** Payday filing's employer IRD number starts from the
  organisation's IRD number when it hasn't been set; it can still differ.
