# Features: Income tax

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Income tax, stage 1** (examples ITX1-ITX10, tenant migration 0150), from IRD's published rules and **not yet reviewed by an
  accountant** (the screen says so): for a company or a sole trader with a
  31 March balance date, from the 2025 income year. Tax › Income tax
  (owners and admins), a workspace of pages since :
  Overview (next payment, what needs doing, due dates), Forecast, Tax
  calculation, Payments, Returns and Tax settings, keeping the income year
  between them, with "Forecast incomplete" instead of $0.00 when the year has
  no inputs at all. Taxable income comes from the books, with each income or
  expense account counting in full, not deductible, entertainment 50%,
  business use % or not taxable, plus typed adjustments, losses brought
  forward, other income and tax credits; actuals to the last whole month
  then the overall budget, so the current year is a forecast; tax at the
  company rate or individual rates; standard provisional tax (5% and 10%
  uplifts, a return filed late, six-monthly GST filers' two instalments);
  expected end-of-year tax; and due dates moved to the next business day.
  The Overview says what the end-of-year figure assumes is paid, shows
  overdue instalments first, and says when the figures are part-year
  because nothing is budgeted for the rest of the year (ITX9a-ITX9c). Next
  year's provisional tax, while this year is unfinished, uses actuals and
  the overall budget and is labelled a forecast, or part of a year when
  nothing is budgeted (ITX77).
  IRD's figures and payments to IRD are typed in and labelled. Nothing
  posts, files, pays or chooses a provisional tax option.
- **Provisional tax payments and where they go** (examples ITX6A-ITX6H, tenant migration 0170; Codex, delegated by owner; not yet reviewed by an accountant). On the
  Income tax › Payments page, each payment to IRD has its bank date and IRD's effective
  date, and is allocated to an instalment or the end-of-year tax as
  confirmed by IRD (naming an IRD document), allocated with evidence, or a
  forecast assumption. Unallocated payments are awaiting reconciliation and
  count against no instalment. The provisional tax table shows each
  instalment's amount, what's paid towards it (and how much late), and the
  cash still needed by its date, with credits carried forward and never a
  negative demand. An excess towards instalment 1 reduces instalment 2 (no
  cap). Reallocating needs a reason and keeps the old allocation. A payment
  from the books whose journal was reversed counts for nothing. Nothing is
  paid or filed.
- **Tax depreciation and Investment Boost** (examples ITX11-ITX18, tenant migration 0151; from IRD's pages, not yet reviewed): on the Income tax page, each fixed asset gets tax details
  (diminishing value, straight line, low-value write-off up to 1,000.00 or
  not depreciable; the IRD rate typed from IRD's rate finder; tax cost;
  business use %; first available date; opening ATV for older assets) and
  Investment Boost (20% for new assets first available from 22 May 2025,
  then depreciation on the remaining 80%). Each year shows opening ATV,
  boost, depreciation, depreciation recovered or loss on sale (none in the
  year of sale) and closing ATV. In taxable income, those assets' book
  depreciation and book gains and losses come out and the tax figures go
  in; assets without tax details keep book depreciation and are listed.
- **Income tax settings by year, and the figures as filed** (ITX75, ITX76,
  tenant migrations 0356 and 0357): changing an account's treatment or an
  asset's business use % applies from the income year on screen and leaves
  earlier years alone. A sale uses the percentages the depreciation was
  claimed at. When a return's filing date and assessed RIT are typed, Tohyee
  keeps a copy of the year's figures that never changes, and the Returns
  page shows it beside today's.
- **IR10 financial statements summary** (examples ITX19-ITX24, tenant migration 0152; from IRD's IR10 and IR10G, not yet reviewed): for a finished income year, the Income tax page fills all 60
  IR10 boxes from the books, the taxable income workpaper and the fixed
  asset register (purchases worked out from direct costs and stock, bank
  overdrafts as current loans, tax depreciation including Investment Boost,
  additions, disposals, drawings, dividends and current accounts), checks
  that box 27 matches the profit and loss and that 43 - 50 = 51, and
  downloads as CSV. Each account's box has a default by type (and for the
  starting chart) and can be changed. Nothing is filed.
- **Imputation credit account** (examples ITX25-ITX29, tenant migration 0153; from IRD's IR274, not yet reviewed):
  for companies, the Income tax page keeps the ICA for each 1 April to 31
  March year: income tax paid (from the payments typed there), typed
  dividends paid (credits at most 28/72, a different ratio from the year's
  first dividend flagged), dividends received, RWT, refunds and other
  entries, with a running balance. A debit balance at 31 March shows
  further income tax and the 10% penalty due 20 June. A typed opening
  balance replaces every entry before its date, and the page lists what it
  left out (ITX70).
- **IRD documents read by the connected AI** (examples ITX30-ITX35, tenant migration 0154): owners and admins
  upload IRD files (assessments, statements, letters from myIR) on the
  Income tax page. The organisation's own AI, when its key's owner is an
  owner or admin, can list and read them and the typed figures
  (`list_ird_documents`, `read_ird_document`, `get_income_tax_figures`) and
  propose figures (`propose_ird_figures`: assessed RIT and filing date,
  losses, credits, other income, payments). A person checks each proposal
  beside the current figures and the document, and accepts or declines it;
  payments already typed aren't added twice. Tohyee calls no AI and never
  touches myIR.
- **Importing IRD account files** (examples ITX-IMP1 to ITX-IMP12, tenant migration 0179; Codex, delegated by owner, as delegated, not yet reviewed): on the Income
  tax page, owners and admins bring in a CSV or Excel file of an IRD
  account's transactions, saying whether it was downloaded from myIR or is
  another spreadsheet. They pick the columns (no IRD layout is assumed),
  say what each value in the type and instalment columns means, and see
  every row with any problem before importing; mappings can be saved and
  are chosen again for a file with the same headings. The file is kept as
  an IRD document, optionally linked to a PDF. Each row waits for a person
  to accept or decline it. An accepted payment is added (or linked to the
  same payment already in Tohyee) and allocated only when the row says
  which instalment (confirmed by IRD for a myIR file, with evidence for
  another spreadsheet); otherwise it's awaiting reconciliation. An
  assessment becomes the assessed RIT only when the person says so, with
  the filing date. Interest, penalties, credits and refunds are recorded
  and totalled for the year. No IRD connection, filing or payments.
- **IRD payments from the books** (examples ITX36-ITX40, tenant migration 0155): owners and admins choose the
  accounts income tax payments are coded to; payments to them from a bank
  or credit card (not voided or reversed) are listed with a suggested income
  year from the date and counted with one click, linked to their journal
  line so they can't count twice (a matching typed payment is linked
  instead). Money in on those accounts is listed as possible refunds.
- **Income tax for other balance dates** (examples ITX41-ITX43): income years follow IRD's early/late balance
  date rule (SPS 24/01), and provisional tax dates follow the Income Tax Act
  2007 schedule 3 part A for every balance date month. End-of-year tax for
  April to September balance dates is due in February (April with a tax
  agent) of the calendar year after the balance date. When the month is
  January, it's due on the 15th (ITX43).
- **Use-of-money interest estimate** (examples ITX44-ITX48): the Income tax page estimates interest so far and if
  everything's paid on its due date, at IRD's dated rates, simple and daily,
  with the $60,000 rules for the standard option and nothing on $100 or
  less. Overpayment interest isn't worked out.
- **Provisional tax options** (examples TXF14-TXF18, 26 Nov 2026, not yet reviewed): each income year can use the
  standard option (the default), the estimation option (estimates with their dates; instalments under s RC 10), the
  ratio option (IRD's ratio × GST Box 5 for each two months, six instalments, 31 March balance dates only, with the
  eligibility checks Tohyee can make), or AIM through other software (no instalments or interest worked out). The
  interest estimate and the AI's `get_income_tax_figures` follow the option. Not built: the ratio's asset-sale
  election, stopping the ratio partway through a year, and next year's option on the IR4 and IR3.
- **More trust kinds** (TXF12, TXF13): lines trusts (energy consumer trusts) at 33% and legacy superannuation funds at
  28%.
- **Unpaid leave and the anniversary** (TXF10, TXF11): leave of more than a week that doesn't count moves the
  anniversary only by the days over one week. Leave recorded before 26 Nov 2026 keeps the whole-period move, with a
  note on the employee, until a person chooses "Use the current rule".
- **IR4 imputation return boxes** (ITX49): a company's imputation credit
  account fills boxes 41-45 of the IR4's annual imputation return.
- **IR4 income and tax boxes** (ITX50-ITX53): once a
  company's income year ends, the Income tax page fills IR4 boxes 20B-30L
  (taxable income, tax, credits, provisional tax paid, refund or tax to pay)
  from the workpaper, using the form's own arithmetic. Boxes Tohyee has no
  figures for are 0.00 with a note. Next year's provisional tax (box 33)
  shows the standard option (ITX62); the disclosures and shareholder
  details aren't filled.
- **IR3 income boxes and tax worksheet** (ITX54-ITX57): once
  a sole trader's income year ends, the Income tax page fills IR3 boxes
  24-32 and the IR3 guide's tax calculation worksheet (the refund or tax to
  pay) from the workpaper, and next year's provisional tax (box 39) on the
  standard option. IETC, PIE income, the ACC earners' levy, Working for
  Families and student loans aren't worked out.
- **Imputation credits and overseas tax** (ITX58-ITX61): each
  income year takes imputation credits received and overseas tax paid apart
  from the refundable tax credits, in the IR4 and IR3's order. A company's
  excess imputation credits become a loss carried forward; an individual's
  carry forward as credits. When credits are typed, a person says whether
  income already includes them; if only the cash dividend is in, they're
  added to income on their own line, and until someone answers the page
  warns and doesn't show a loss carried forward (ITX72, ITX73). RWT on
  interest or dividends recorded after tax can be added the same way (ITX74).
- **Imputation credits brought forward** (ITX65): a sole
  trader types last year's excess imputation credits from IRD's letter
  (IR3 box 34); Tohyee says if its own figure for last year differs.
- **Residential rentals** (ITX78-ITX82, tenant migration 0359; from IRD's
  guides, not yet reviewed): add a rental property on the Tax calculation
  page and say which accounts, or shares of them, are its own. Its losses are
  ring-fenced, in a portfolio or on their own, and carried forward to later
  rental income. Handles a sale (released, moved or kept), the 2025 interest
  limit and exemptions, and fills IR3 question 22, IR4 question 19 or IR6
  question 15. Refuses property outside the rules, saying why. Not worked out:
  mixed-use holiday homes, bright-line profit itself, and losses on land sales.
- **Dividends received** (ITX83-ITX85, tenant migration 0360): a list for the
  year, filled from what the books show, works out the credits to add, RWT and
  the most each dividend can carry. Without a list, a typed total of credits
  is settled when the books prove how it was entered, and asked about if not.
- **Whole dollars on the returns and IR10** (ITX66): taxable
  income (IR4 30A, IR3 worksheet 1), next year's provisional tax and every
  IR10 box drop their cents, and the tax is worked out on whole dollars.
