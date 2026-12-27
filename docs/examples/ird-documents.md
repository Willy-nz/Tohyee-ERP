# Worked examples: IRD documents and account files

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

## Income tax stage 5: IRD documents read by the connected AI, checked by a person (ITX30-ITX35; chosen by Claude 16 Oct 2026 following the bills inbox, not yet reviewed)

The owner asked (16 Oct 2026) for a way to get IRD's figures in "manually or with
AI and human checks", and never by collecting myIR passwords or reading
myIR pages. Like the bills inbox, Tohyee calls no AI:
the organisation's own connected AI reads the files through Tohyee's tools
and can only **propose** figures; a person accepts or declines each
proposal. Tested in `tests/integration/ird-documents.test.ts`.

- **ITX30 IRD documents.** Owners and admins upload IRD files (PDF, JPG,
  PNG or HEIC, up to 10 MB) on the Income tax page, optionally with the
  income year and a note: assessments, statements of account, provisional
  tax letters, myIR downloads. Each shows who uploaded it and when, and can
  be opened. Removing one needs a reason; the file is gone and the history
  keeps who, when and why. Nothing changes any figure.
- **ITX31 What the AI sees.** Income tax is for owners and admins only, so
  the AI tools for it work only when the AI key's owner is an owner or
  admin now: `list_ird_documents`, `read_ird_document` (the file, to read)
  and `get_income_tax_figures` (what's typed for an income year, and the
  payments). A key whose owner is a bookkeeper gets "only owners and
  admins", whatever its level.
- **ITX32 The AI proposes.** With a key at "Make drafts" or above,
  `propose_ird_figures` saves a proposal for an income year, optionally
  from one IRD document: any of assessed RIT with the date the return was
  filed (both or neither), losses brought forward, tax credits, an
  individual's other income, and payments to IRD (date and amount), with
  the AI's note on where in the document it found them. Values are checked
  as if typed (e.g. a payment of 0 is refused). It changes nothing.
- **ITX33 A person checks.** The Income tax page lists proposals waiting to
  be checked, each beside the current figures and the document. Accepting
  saves the proposed figures as if the person typed them (other figures
  stay as they were) and adds the payments, marking each "from an IRD
  document, proposed by AI key '<name>', accepted by <person>". A proposed
  payment already typed (same income year, date and amount) is shown as
  such and isn't added twice. Declining needs a reason. A proposal is
  accepted or declined once; the history keeps both.
- **ITX34 Example.** Kererū's 2026 assessment PDF is uploaded. The AI
  reads it and proposes: assessed RIT 17,668.00, return filed 20 Jun 2026,
  and a payment of 6,183.80 on 28 Aug 2026 towards 2027 ("Statement of
  account, page 2"). The owner accepts: the 2026 figures show 17,668.00 filed
  20 Jun 2026, so the 2027 instalments become 6,183.80 each (ITX5), and the
  2027 payment is added. A second proposal with a payment of 6,183.80 on 28
  Aug 2026 for 2027 again shows it as already typed; accepting adds nothing
  for it.
- **ITX35 If the figures changed meanwhile.** Accepting uses the year's
  figures as they are then: if someone typed figures after the proposal
  was made, the screen shows the current figures beside the proposal, so
  the person decides with both in view.

## Income tax: importing IRD account files (ITX-IMP1 to ITX-IMP12; Codex, delegated by owner, 20 October 2026; as delegated, not yet reviewed)

Issue  chose "imports and reviewable forecasts first": structured
CSV or Excel through a mapping and preview, PDFs kept as sources, and any
figure from them reviewed by a person before it counts. There's no live
IRD connection, and nothing is filed or paid.. Tested in
`tests/unit/ird-imports.test.ts` and `tests/integration/ird-imports.test.ts`
with made-up files.

**What IRD lets a customer download (read 21 Oct 2026).** IRD's pages
describe the myIR income summary as two "exportable PDFs" (Proof of income
and Income details) for chosen dates
([Understanding your income summary in myIR](https://www.ird.govt.nz/income-tax/income-tax-for-individuals/understanding-your-income-summary-in-myir)),
tax agents' reports that "Export" to Excel
([Unfiled returns report](https://www.ird.govt.nz/roles/tax-agents/unfiled-returns-report),
[Client list reports](https://www.ird.govt.nz/roles/tax-agents/client-list-reports)),
and a "Transaction summary report" chosen by time period that lists
assessments, penalties and payments
([Check your payments in myIR](https://www.ird.govt.nz/child-support/managing-payments/paying-parent/check-your-payments-in-myir),
for child support). An account's transactions are listed in myIR under the
tax type's "Returns and transactions", period by period. No IRD page found
gives the columns of a downloaded account transaction list, or says every
account can be downloaded as CSV or Excel. So Tohyee assumes no column
names and no layout: the person maps each column, says what each value in
the type column means, and sees every row before anything is saved. The
example files below are made up.

The example: Kererū Joinery Ltd, a company with a 31 March balance date,
2027 income year. The 2026 return was filed on 20 Jun 2026 with RIT
17,668.00, so each 2027 instalment is **6,183.80** (28 Aug 2026, 15 Jan
2027, 7 May 2027; ITX5). File A (made up):

```
Kererū Joinery Ltd income tax (made-up file)
Date,Transaction,Period,Debit,Credit,Instalment
01/04/2026,Balance brought forward,31/03/2027,,,
28/08/2026,Payment,31/03/2027,,"6,183.80",Instalment 1
15/01/2027,Payment,31/03/2027,,"6,183.80",
20/01/2027,Interest,31/03/2027,12.40,,
25/01/2027,Interest,31/03/2027,,12.40,
02/02/2027,Late payment penalty,31/03/2027,50.00,,
```

- **ITX-IMP1 The file and where it's from.** Owners and admins choose a
  CSV or Excel (.xlsx) file up to 10 MB (5,000 rows), and say where it's
  from: **downloaded from myIR** (IRD's own file) or **another
  spreadsheet** (typed up from myIR, or from an accountant). Optionally it
  links to a PDF already under IRD documents (e.g. the statement it came
  with). A PDF can't be imported here; it's added as an IRD document
  (ITX30). On import the file itself is kept as an IRD document, the source
  of every figure from it, and can be opened later. The same file (same
  bytes) can't be imported twice: Tohyee says when it was.
- **ITX-IMP2 Mapping, with a preview.** Tohyee guesses the headings row
  (the first of the first 20 rows that's all text: row 2 in file A; the
  person can change it) and the person picks the columns: Date (needed),
  Amount with which way round it is, or Debit and/or Credit; and
  optionally Type, Period or income year, Instalment, Effective date,
  Description and Reference. Each column can be used once. Every row is
  shown with what it would become and any problem ("Date "31/02/2027"
  isn't a date Tohyee can read", "Say what "Refund" rows are"). The import
  is refused while any row has a problem. A row with no amount (the
  balance brought forward) is left out and shown as such.
- **ITX-IMP3 Saved mappings.** The mapping can be saved with a name ("myIR
  income tax account"). Next time a file has the same headings, that
  mapping is chosen for it (headings compared ignoring case and spaces).
  Saving again under the same name replaces it; a saved mapping can be
  deleted.
- **ITX-IMP4 What each row is.** The different values in the Type column
  are listed with how many rows have each, and the person says what each
  is: payment, assessment, credit (transfer or adjustment), interest,
  penalty, refund, other (recorded only), or **skip**. Tohyee suggests from
  plain words ("Late payment penalty" → penalty), shown as suggestions. In
  file A: Payment → payment, Interest → interest, Late payment penalty →
  penalty, Balance brought forward → skip. Without a Type column the person
  says what every row is (e.g. a list of payments only). The Instalment
  column's values are mapped the same way to instalment 1, 2 or 3, the
  end-of-year tax, or "doesn't say"; only "Instalment 1", "Installment 1"
  and "P1" (and 2, 3) are suggested. A blank says nothing.
- **ITX-IMP5 Year, dates and signs.** The income year comes from the
  Period column (2027, or a date such as 31/03/2027: the income year it's
  in for the balance date) or, without one, is chosen for the whole file.
  Dates are read day first unless the person says otherwise; .xlsx dates
  stored as numbers work. Debit and Credit columns say the direction; a
  single Amount column needs the person to say whether a positive amount is
  owed (a debit) or paid (a credit): in "Amount" files "6,183.80" with
  "positive is a credit" is a payment and "-12.40" is a debit of 12.40.
  Amounts are read as text into exact decimals (never floats), up to 2
  places; "(12.40)", "12.40 DR" and "$6,183.80" work.
- **ITX-IMP6 Nothing counts until a person accepts it.** Imported rows are
  proposed figures, waiting for a person, like the figures an AI proposes
  from an IRD document (ITX33). Each can be accepted or declined (with a
  reason), once; several can be accepted together. An AI key can't accept
  or decline. Until accepted, nothing in the income tax calculation
  changes and no figure is shown as IRD's.
- **ITX-IMP7 A payment that says its instalment.** Accepting file A's row
  3 (28 Aug 2026, 6,183.80, "Instalment 1") adds a 2027 payment of
  6,183.80 on 28 Aug 2026 ("From IRD's file kereru.csv, row 3; accepted by
  <person>") and allocates it to instalment 1 as **confirmed by IRD**,
  naming the imported file as the IRD document (ITX6A). Instalment 1 needs
  **nil** more. From "another spreadsheet", the same row is allocated **by
  us with evidence** (the file, row and its words), never confirmed by IRD.
  With an Effective date column, that date is IRD's effective date and the
  payment's date; without one, the file's date is used for both the
  payment and lateness, and IRD's effective date stays blank (ITX6C).
- **ITX-IMP8 A payment that doesn't say, and one already in Tohyee.**
  Accepting row 4 (15 Jan 2027, 6,183.80, no instalment) adds the payment
  **awaiting reconciliation**: it counts towards the year's total paid but
  against no instalment, so instalment 2 still needs **6,183.80** (12,367.60
  less 6,183.80 allocated). If a 6,183.80 payment for 2027 is already in
  Tohyee (typed, or counted from the books) paid on IRD's date or up to 7
  days before it (13 Jan 2027 from the bank), the row is shown "Wilfred link to
  the payment of 6,183.80 on 13 Jan 2027" and accepting links it instead
  of adding another: the year's paid total stays **12,367.60**, not
  18,551.40. Its IRD effective date is filled in when the file has one and
  the payment hasn't. The person can accept it as a new payment instead. A
  payment that's already allocated keeps its allocation; the row says what
  the file says, to change by hand if the file is right. A payment row that
  is a debit (a reversed or dishonoured payment) is recorded only.
- **ITX-IMP9 An assessment.** A 2026 file's row "20/06/2026, Assessment,
  31/03/2026, debit 17,668.00" can be accepted **as the 2026 assessed RIT**
  only when the person says so and gives the date the return was filed (20
  Jun 2026): the 2026 figures then show 17,668.00 filed 20 Jun 2026, and
  the 2027 instalments are 6,183.80 each (ITX5). An existing assessed RIT is
  replaced, and the outcome says what it was. Accepted without that, an
  assessment is recorded only. An assessment that's a credit (a reduction)
  can't be the assessed RIT.
- **ITX-IMP10 Recorded only, declined and duplicates.** Interest,
  penalties, credits, refunds and other rows accepted are recorded as IRD's
  figures for the year and change nothing else: file A's interest is
  12.40 charged and 12.40 credited, **0.00** net; the penalty is **50.00**.
  Declining needs a reason. A row that looks the same as one already
  accepted from another file (same kind, income year, date, direction and
  amount, e.g. an overlapping download) is shown as such and can't be
  accepted again; decline it.
- **ITX-IMP11 IRD's figures for the year.** For the chosen income year, the
  accepted rows are totalled by kind (debits, credits, net), and the page
  says how many came from IRD's own files and how many from other
  spreadsheets. Only accepted rows from a file the person said was from
  myIR are called IRD's figures; waiting rows never are.
- **ITX-IMP12 Who.** Importing, mapping, accepting and declining are for
  owners and admins, as the rest of income tax; each is in the audit log
  with who and when. Removing the source file (ITX30) keeps the rows and
  what they did.

Not built: a live IRD connection (gateway services need IRD's approval; 360 item 3 says it's a parallel workstream), reading figures out of PDFs
here (the connected AI does that, ITX30-ITX35), and credits IRD transfers
in from other years or tax types as payments.
