# Worked examples: Bills, supplier payments and expense claims

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

Tests for some of these examples (the rest are named beside each example):

- `tests/unit/invoice-amounts.test.ts` (I1-I6 and B1-B4, pure invoice and bill
  maths; CP1, CP2 and CP4 paid status; CN2, CN10 credit note maths and
  CN2-CN4, CN6-CN8 credit and paid status)
- `tests/integration/multi-payments.test.ts` (MP1-MP10, SMP1-SMP6)
- `tests/integration/bills.test.ts` (B1-B9, SPT1, SPT2, SPT5, D1, D2 for
  bills)
- `tests/integration/supplier-payments.test.ts` (SP1-SP8)
- `tests/integration/repeating-bills.test.ts` (RB1-RB12, SPT3)
- `tests/integration/expense-claims.test.ts` (EC1-EC12)
- `tests/integration/expense-mileage.test.ts` (MI1-MI7)
- `tests/integration/bills-inbox.test.ts` (BI1-BI7, DU1-DU5)
- `tests/unit/repeating-bill-rules.test.ts`: the repeating bill numbers and
  due dates (RB1-RB3, RB11, RB12)

## Bills

A bill is an invoice from a supplier. Bills work like sales invoices the
other way round: the same amounts modes (tax exclusive, tax inclusive or no
tax), the same line maths and the same per-line GST rounding, from the same
code (`src/lib/invoices/amounts.ts`, see "Sales invoices").

- The supplier must be an active contact marked as a supplier. The
  supplier's invoice number is required to approve a bill, and a supplier
  can't have two bills that aren't voided with the same number, ignoring
  case and spaces. A **draft** can be saved without it (B9, decided 1 Oct
  2026 following common practice, where a vendor bill's Reference No. is optional),
  to be typed when the supplier's real invoice arrives; approved and voided
  bills always have one (the database refuses otherwise).
- The due date is typed, or, for a new bill sent without one, comes from
  the supplier's payment terms (SPT1-SPT5); either way a draft's due date
  can be changed.
- Line accounts are active, base-currency accounts of type expense or direct
  costs, or asset accounts, but not bank, accounts receivable, accounts
  payable or GST. The inventory account (1400) takes only stock item lines,
  and stock item lines only go there (ST1). Tax codes come from the same list
  as invoices.
- Drafts post nothing. Approving posts one journal dated the bill date: Dr
  each line's account for its net amount, Dr GST (2100) for the GST, Cr
  accounts payable (2000) for the total. There's no GST line when the GST is
  0.00. Its reference is the supplier's invoice number.
- An approved bill can't be edited, and its journal can't be corrected in the
  ledger. It can be voided once, which posts the exact reversal.

| ID | Bill | Result |
| --- | --- | --- |
| B1 | Exclusive: 1 x 200.00 at 15% to 6010 | Net **200.00**, GST **30.00**, total **230.00**. Journal: Dr 6010 200.00 / Dr 2100 30.00 / Cr 2000 230.00 |
| B2 | Inclusive: 1 x 46.00 at 15% to 6040 | GST = 46.00 x 3/23 = **6.00**; net **40.00**; total **46.00** |
| B3 | Exclusive: three lines of 1 x 3.33 at 15% | GST **0.50** a line, GST **1.50**, total **11.49** (same as I3) |
| B4 | Exclusive: 100.00 at standard 15% + 20.00 exempt | GST **15.00**, total **135.00** |

- **B5** A second bill (not voided) from the same supplier with supplier
  invoice number "inv 42" when "INV42" exists is refused; after the first one
  is voided it's allowed. The same number from a different supplier is fine.
- **B6** Voiding B1 on a later date in an open period posts the exact
  reversal on that date (Dr 2000 230.00 / Cr 6010 200.00 / Cr 2100 30.00).
  The bill shows as voided, and a second void is refused.
- **B7** Approving a bill dated in a locked period is refused; the draft stays
  a draft.
- **B8** Retrying an approval with the same idempotency key returns the same
  journal. Drafts post nothing. A contact that is only a customer, or is
  archived, can't be the supplier.
- **B9** (example not yet approved by the owner) Two draft bills from Waiting
  Supplies saved without a supplier's invoice number (1 x 200.00 + GST =
  **230.00** each) are fine: no number, no clash. Approving one is refused
  ("Add the supplier's invoice number before approving: this draft bill from
  Waiting Supplies doesn't have one yet.") and posts nothing; the database
  refuses an approved bill without a number too. Once **WS-8841** is typed
  on it, approving posts B1's journal (Dr 6010 200.00 / Dr 2100 30.00 /
  Cr 2000 230.00) with reference WS-8841. Typing "ws-8841 " on the other
  draft is then refused (B5), and a draft's number can be cleared again.

### Not supported yet (refused rather than guessed)

- **Paying bills other than one at a time**: supplier payments (see
  "Supplier payments" below) pay one bill each, from a base-currency bank
  account, and have their own list of what isn't supported yet.
- **Negative or zero lines** (e.g. discounts): the same rules as invoices.
  Credit from a supplier is a supplier credit note (SCN1-SCN12).
- **Correcting an approved bill**: it can't be edited, and its journal can't
  be corrected in the ledger. Void it and enter it again. A void can't be
  dated before the bill.
- **Foreign-currency bills**: bills are in the base currency only, and lines
  can't go to foreign-currency accounts.

### Supplier payment terms (examples not yet approved by the owner)

Decided 1 Oct 2026, following common practice: a vendor record has a Terms field,
and ERP software's Creating Terms of
Payment
says terms are applied "by setting default terms on customer and vendor
records" and used on "vendor bills and other transactions"; its Entering a
Vendor Bill
has a Terms field and an editable Due Date. So:

- A supplier has a default **supplier payment term**, from the same list as
  customers' terms (RC1, RC2: N days after the date, N days after the end
  of the month, or day N of the following month) with the same maths. It's
  its own field: a contact that's both a customer and a supplier can have
  different terms each way. Only suppliers can be given one; a newly chosen
  term must be active; a contact that stops being a supplier keeps it.
- A **new bill sent without a due date** takes it from the supplier's terms
  (on screen, the due date fills when the supplier or date is chosen, until
  it's typed over). With no terms, or archived ones, the due date is
  required. A draft's due date can always be changed.
- **Repeating bills** can be due "by the supplier's payment terms" (RB12),
  and **copy to bill** from a purchase order without a due date uses them
  (SPT4).
- Changing or archiving a term, or a supplier's term, never changes a saved
  bill.

#### Default terms (examples not yet approved by the owner)

- **DT1** Supplier No Terms Supplies has no payment terms and the
  organisation has no default: a bill dated 15 Jun 2026 sent without a due
  date is refused ("this supplier has no payment terms"), as before.
- **DT2** The organisation's default for bills is "20th of the following
  month" (and for invoices "7 days", which bills ignore): the same bill is
  due **20 Jul 2026**. A supplier with its own terms (7 days) still uses
  them: due **22 Jun 2026**. An archived term can't be made the default;
  clearing the defaults brings DT1 back. Invoices work the same way with
  the invoice default and the customer's terms. A draft's due date can
  still be changed.

Setup: the six starting payment terms; supplier Harbour Property Ltd;
Paw Supplies and Sales, a customer and a supplier. Tests:
`tests/integration/bills.test.ts` (SPT1, SPT2, SPT5, DT1, DT2),
`tests/integration/repeating-bills.test.ts` (SPT3, as RB12) and
`tests/integration/purchase-orders.test.ts` (SPT4).

- **SPT1** Harbour gets "20th of the following month". Paw Supplies and
  Sales has customer terms "7 days" and supplier terms "30 days". A contact
  that's only a customer can't be given supplier terms ("Only suppliers
  have supplier payment terms."), and an archived term can't be chosen.
- **SPT2** A bill from Harbour dated **15 Jun 2026** sent without a due date
  is due **20 Jul 2026**; dated **31 Dec 2026**, **20 Jan 2027**. One sent
  with a due date of 30 Jun 2026 keeps it, and a draft's due date can be
  changed to 1 Aug 2026. Paw Supplies and Sales' bill dated 15 Jun 2026 is
  due **15 Jul 2026** (its supplier terms, not its customer terms). A retry
  with the same key returns the same bill. A supplier with no terms: the due
  date is required.
- **SPT3** = RB12 (repeating bills due by the supplier's terms).
- **SPT4** Copying PO-0001 (PO3) to a bill dated **12 Jul 2026** without a
  due date is refused while Paw Supplies has no terms (nothing is made); with
  "30 days" it's due **11 Aug 2026** (total 287.50), and a retry returns the
  same bill.
- **SPT5** Harbour's terms changed to "7 days": the draft keeps 1 Aug 2026,
  and a new bill dated 15 Jun 2026 is due **22 Jun 2026**. With "7 days"
  archived, a new bill needs a due date typed.

## Supplier payments

A supplier payment is money paid against one approved bill. It's the mirror
of a customer payment. Recording it posts one journal dated the payment date:
Dr accounts payable (2000) / Cr the bank account the money came from. The bank
account must be an active, base-currency account of type bank. Amounts must be
more than zero, with at most 2 decimal places.

A bill's amount due is its total less its active (not voided) payments and
the active credit applied to it from supplier credit notes (SCN3). Its paid
status is **unpaid** (nothing paid), **part paid** or **paid** (nothing
due). Both are worked out every time; they're never stored or typed in.

- **SP1** Bill B1 (total 230.00). Pay 230.00 from 1000: the journal is
  Dr 2000 230.00 / Cr 1000 230.00, dated the payment date. Amount due
  **0.00**; status **paid**.
- **SP2** The same bill paid 100.00, then 130.00: amount due **130.00** and
  **part paid** after the first; **0.00** and **paid** after the second.
- **SP3** Paying 230.01 against a 230.00 bill is refused (no overpayments
  yet). Paying a draft or a voided bill is refused. A payment dated before the
  bill date is refused. Amounts must be more than zero with at most 2 decimal
  places: 0.00, -5.00 and 10.001 are refused.
- **SP4** Voiding the 130.00 payment from SP2 on a later date in an open
  period posts the exact reversal on that date (Dr 1000 130.00 /
  Cr 2000 130.00). Amount due goes back to **130.00**; status **part paid**. A
  second void is refused, and so is a void dated before the payment.
- **SP5** Voiding bill B1 while it has an active payment is refused ("void its
  payments first"). After its payments are voided, voiding the bill works.
- **SP6** A payment or a void dated in a locked period is refused, and nothing
  is posted.
- **SP7** Retrying a payment with the same idempotency key and content returns
  the same payment (201 then 200); the same key with a different amount is
  refused (409).
- **SP8** The bank account must be an active, base-currency account of type
  bank: paying from 2000, or from an archived bank account, is refused.

### Not supported yet (refused rather than guessed)

- **One payment for several bills**: see "Payments for several bills"
  below.
- **Overpayments and prepayments to suppliers**: a payment can't be more than
  the amount due, and it can't be dated before the bill date.
- **Foreign-currency bank accounts**: payments are made from bank accounts in
  the base currency only.
- **Batch payments and bank files** (e.g. ABA): each payment is recorded on
  its own, and no bank file is made.
- **Correcting a payment**: its journals can't be corrected in the ledger.
  Void the payment and record it again.

## Payments for several bills

The mirror of payments for several invoices (decided with the owner, 29 Sep
2026): one amount paid to a supplier for several of their bills posts **one
journal** dated the payment date, one debit line on accounts payable (2000)
for each bill and **one line on the bank account** for the whole amount. Each
bill's part is kept as a payment against that bill (SP1-SP8). The rules are
the same as for invoices, except that there are **no overpayments**: the
amounts for the bills must add up to exactly the amount paid, and none can be
more than its bill's amount due.

Setup: supplier Kiwi Supplies with bills B1 (total 230.00) and B4 (total
135.00), and supplier Rata Ltd with a no-tax bill of 60.00, all dated 10 May
2026. Payments are dated 15 May 2026 from 1000.

- **SMP1** 365.00 to Kiwi Supplies for B1 (230.00) and B4 (135.00): one
  journal, Dr 2000 **230.00** (B1) / Dr 2000 **135.00** (B4) / Cr 1000
  **365.00**. Both bills due **0.00**, **paid**.
- **SMP2** 330.00 for B1 (230.00) and B4 (100.00): B4 due **35.00**, **part
  paid**.
- **SMP3** Refused, and nothing is posted: 370.00 for B1 (230.00) and B4
  (135.00) (no supplier overpayments); amounts that don't add up to the
  amount paid; an amount more than a bill's amount due; Rata Ltd's bill with
  Kiwi's; the same bill twice; a draft or voided bill; no bills; dated before
  a bill's date; amounts 0.00, -1.00 and 1.001.
- **SMP4** Voiding SMP1 on 20 May posts one journal, Dr 1000 365.00 /
  Cr 2000 230.00 / Cr 2000 135.00; both bills due again. Voiding one bill's
  part on its own is refused, and so are a second void and one dated before
  15 May. Voiding B1 while SMP1 is active is refused.
- **SMP5** A GST return on the payments basis counts SMP1 like two separate
  payments of 230.00 and 135.00 on 15 May; a statement line of -365.00 on
  15 May matches its one bank journal line.
- **SMP6** Locked periods, retries with the same idempotency key (same or
  different content) and bank accounts work as in SP6-SP8.

## Repeating bills (examples not yet approved by the owner)

Written from common practice for repeating bills; the owner
hasn't approved them yet. The purchases twin of repeating invoices, made by
the same scheduler (`src/lib/repeating/runner.ts`), so the dates, the hourly
job, "Run now", catching up missed dates, pause, resume and end work exactly
as in RI1-RI10. A **template** holds a supplier, bill lines (the bill line
rules: B1-B4, items fill the supplier's price as in IT6, stock items as in
ST1), a **supplier invoice number pattern**, a **due date rule**, how often,
a start date, an optional end date, and whether each bill is **saved as a
draft** or **approved**. Templates post nothing; approved bills post as in
B1, and **nothing is ever paid automatically**.

- **Supplier invoice numbers**: an approved bill needs one, and a supplier
  can't have two bills that aren't voided with the same number (B5). So the
  template can hold a pattern: **{date}** becomes the bill date (2026-01-31),
  **{month}** its month (2026-01) and **{n}** the bill's number in the
  template's history (1, 2, 3...; history rows are never deleted, so it
  never repeats). A pattern needs {date} or {n}, or {month} on a monthly
  schedule; otherwise it's refused. If the supplier already has a bill with
  the number (perhaps the same bill entered by hand), the bill isn't made:
  the template shows the error and tries that date again next run. Or the
  pattern is **left empty** (RB11, decided 1 Oct 2026 following common practice,
  where a vendor bill's reference number is optional): each bill is then a
  **draft without a number**, to be completed when the supplier's real
  invoice arrives, so such a template can't approve automatically.
- **Due dates**: the supplier's payment terms (RB12, SPT3), or one of other accounting software's
  bill rules: N days after the bill date, N days after the end of the
  bill's month, or day N (1-31) of the following month (a day the month
  doesn't have becomes its last day).
- **Stock items** are allowed, as on any bill. Once locations are in use
  each stock line needs a Location, checked when the template is saved.
  Approving moves the stock in (ST1); if the approval is refused (e.g.
  stock has moved after that date), the bill is left as a draft with the
  reason, as for any refused approval.
- **Approve automatically** approves each bill as a person would: period
  locks, required tracking and custom fields and stock rules apply. A
  refused approval leaves the draft and records why in the history.

Setup (GST 15%): supplier Harbour Property Ltd; the template has one line,
1 x Office rent at **1,000.00** tax exclusive (GST) to 6150 Rent, supplier
invoice number **RENT-{month}**, monthly from **31 Jan 2026**, due the
**20th of the following month**, saved as drafts, so each bill is
**1,150.00**.

- **RB1** Saving the template posts nothing and makes no bill; its next
  bill is 31 Jan 2026, numbered **RENT-2026-01**. A pattern with no
  placeholder ("RENT"), {month} on a weekly schedule, due day 0 of the
  following month, and a contact that's only a customer are refused.
- **RB2** The job run on 5 Mar 2026 makes two draft bills: **31 Jan**,
  **RENT-2026-01**, due **20 Feb**; and **28 Feb**, **RENT-2026-02**, due
  **20 Mar**; each 1,000.00 + GST 150.00 = **1,150.00** to 6150. Nothing is
  posted. Each bill links back to the template and date; the next is
  **31 Mar 2026, RENT-2026-03**.
- **RB3** Pattern **Invoice {n}**, due **30 days after** the bill date:
  31 Jan is **Invoice 1** due **2 Mar 2026**, 28 Feb is **Invoice 2** due
  **30 Mar 2026**. Southern Cleaning, 1 x 46.00 tax inclusive to 6030,
  pattern **SC {date}**, due **7 days after the end of the bill month**:
  **SC 2026-01-31** due **7 Feb**, **SC 2026-02-28** due **7 Mar**, each
  **46.00** (GST 6.00, as B2).
- **RB4** Running again on 5 Mar makes nothing; two runs at once on 31 Mar
  make just RENT-2026-03. With a second template for Old Landlord (since
  archived), the hourly job run on 5 Mar makes Harbour's two bills and
  records "Old Landlord is archived..." on the other; running again makes
  nothing more.
- **RB5** Approve automatically: run on 5 Mar 2026, RENT-2026-01 and
  RENT-2026-02 are approved, each posting **Dr 6150 1,000.00 / Dr 2100
  150.00 / Cr 2000 1,150.00** on its own date (31 Jan, 28 Feb). Each is
  **unpaid** with **1,150.00** due; no supplier payment is recorded.
- **RB6** Changing the unit price to 1,050.00 on 5 Mar makes the 31 Mar
  bill **1,207.50** (1,050.00 + GST 157.50); the January and February bills
  keep 1,150.00.
- **RB7** Stock (Advanced features on, location Dunedin): Paw Supplies'
  price for WIDGET is 4.80. A template of 10 x WIDGET, pattern **PS-{n}**,
  monthly from 15 Jan 2026, due 20 days after, approved: without a Location
  it's refused ("WIDGET is a stock item, so it needs a Location"); at
  Dunedin the item fills 4.80 and 1400, so the line is **48.00**. Run on
  20 Feb 2026: **PS-1** (15 Jan, due 4 Feb) and **PS-2** (15 Feb, due
  7 Mar), each **Dr 1400 48.00 / Dr 2100 7.20 / Cr 2000 55.20**; WIDGET at
  Dunedin is **20** units worth **96.00**, equal to 1400.
- **RB8** Paused on 5 Mar: a run on 5 May makes nothing. Resumed on 10 May:
  the next is **31 May 2026, RENT-2026-05**; March and April are never
  made. Ended: nothing more is made, and changing or resuming it is refused.
  Every 2 weeks from 5 Jan 2026 to 2 Feb 2026 with pattern **W{n}**: run on
  10 Feb makes **W1, W2, W3** (5 Jan, 19 Jan, 2 Feb) and the template ends
  itself.
- **RB9** Approve automatically with the period locked to 31 Jan 2026: run
  on 5 Mar, RENT-2026-01 is **left as a draft** with "Left as a draft:
  2026-01-31 is in a locked period..." in the history, and RENT-2026-02 is
  approved. Separately, with a draft bill from Harbour numbered
  **rent-2026-01** typed by hand: the run makes nothing, and the template
  shows "2026-01-31: Harbour Property Ltd already has a bill with the
  invoice number rent-2026-01..." and stays at 31 Jan. Once that bill is
  deleted, the next run makes and approves both.
- **RB10** With pattern **R{n}**, deleting the 31 Jan draft (R1) keeps the
  history line (shown as deleted), 31 Jan isn't made again, and the 28 Feb
  bill is **R2**. A draft made by a template can be approved by hand like
  any other. A viewer can't run a template.
- **RB11** The template with the number pattern **left empty**: saved, its
  next bill has no number. Approving automatically is refused ("Bills
  without a supplier's invoice number are saved as drafts, so give a number
  pattern to approve them automatically, or save them as drafts."), also
  when changing it and by the database. Run on 5 Mar 2026 it makes two
  drafts **without a number**: 31 Jan due 20 Feb and 28 Feb due 20 Mar, each
  **1,150.00**; nothing is posted. Approving January's is refused until the
  number from Harbour's real invoice, **HP-10442**, is typed; then it posts
  Dr 6150 1,000.00 / Dr 2100 150.00 / Cr 2000 1,150.00 on 31 Jan 2026. Giving
  the template the pattern RENT-{month} afterwards makes the next one
  **RENT-2026-03**.
- **RB12** (SPT3) Due **by the supplier's payment terms**: refused while
  Harbour has none ("This supplier has no payment terms, so choose a number
  of days..."). With Harbour on "20th of the following month" the run on
  5 Mar 2026 makes RB2's two bills (due **20 Feb** and **20 Mar**). With
  Harbour's terms then taken away, the next run makes nothing and the
  template shows "Harbour Property Ltd no longer has payment terms...".

### Not supported yet (refused rather than guessed)

- Paying bills automatically (other accounting software doesn't either); approved bills wait in
  "Awaiting payment" like any other.
- Bills made from a purchase order, approving foreign-currency bills
  automatically (they're saved as drafts, MC27), and daily,
  yearly or "day N of the current month" rules.
- Placeholders in line descriptions (other accounting software's [Month] [Year]).

### Questions for the owner (repeating bills), decided

The questions asked, and their answers, are kept below.

- When the number is already taken by a bill entered by hand, the template
  stops at that date (it may be the same bill). Should it skip that date
  instead, or make the bill with a suffix?

Decided (following common practice, 1 Oct 2026):

- Supplier invoice numbers: patterns work as built, and a template can
  leave the pattern empty so its bills are drafts without a number, typed
  from the supplier's real invoice before approving (RB11, B9). An approved
  bill still needs a number that's unique for its supplier (B5), so the
  ledger and GST audit trail are unchanged. ERP software's Reference No. is
  optional (it only warns about a duplicate); Tohyee keeps the stricter
  rule for approved bills.
- Suppliers have payment terms (ERP software vendors have a Terms field), used
  by bills, repeating bills and copy to bill (SPT1-SPT5, RB12).

## Expense claims

Written overnight from common practice for (older) expense claims and Tohyee's own bill
and supplier payment rules (B1-B8, SP1-SP8); approved by the owner on 5 Oct 2026,
with the mileage examples (MI1-MI7).
A member (bookkeeper or above) enters the **receipts** they paid for
themselves: date, supplier's name, description, account, tax code and the
amount **including GST**, with optional tracking, and attaches photos or
PDFs of the receipts as files (NF7). The claim is theirs: who made it comes
from the sign-in, never the form.

- A **draft** can be changed or deleted by its claimant only. Receipts go to
  the accounts a bill line can use (B1), except the inventory account (stock
  comes in on bills) and expense claims payable. GST is worked out and
  rounded per receipt from the tax inclusive amount, as on bills (B2). A
  receipt with **no tax code** has no GST: that's how a receipt that isn't a
  valid GST receipt (or a supplier that isn't GST registered) is entered.
- **Submitting** sends it for approval; it then can't be changed (the
  database refuses) until it's approved or declined.
- **Declining** (bookkeeper or above) returns a submitted claim to its
  claimant as a draft, with a reason; it posts nothing.
- **Approving** (bookkeeper or above, but not your own claim unless you're an
  admin or owner) posts one journal on the **claim date** (typed, on or after
  the latest receipt): Dr each receipt's account for its amount excluding GST
  (one line per account and set of tags), Dr GST (2100) for the GST, Cr
  **Expense claims payable** (2010, a new system account; organisations that
  already had a 2010 get the next free code) for the total. Its reference is
  `CLAIM-` and the claim's id.
- **Paying** (in full or in part) posts Dr expense claims payable / Cr the
  bank account on the payment date, like a supplier payment (SP1); it can't
  be more than what's due or dated before the claim. A payment can be voided
  (the exact reversal). What's paid and due is worked out from the payments.
  The bank line matches a statement line in reconciliation like any payment.
- **Voiding** an approved claim with no active payments posts the exact
  reversal on the void date (the database refuses voiding one with active
  payments). Locked periods apply to approving, paying and voiding.
- The **GST return** counts claims like bills: on the invoice basis on the
  claim date (and back on the void date), on the payments and hybrid bases
  when they're paid, each receipt in proportion. Receipts with no tax code
  are left out of the boxes. Filed lines from claims have no contact; they
  show the claimant.
- Claim journals can't be corrected in the ledger; the claim is voided.

Setup: the starting chart, tax code GST (15%), members the owner (owner), Aroha
and Sam (bookkeepers) and a viewer. Sam's claim "June market trip":

| Receipt | Supplier | Account | Tax | Amount | GST | Net |
| --- | --- | --- | --- | ---: | ---: | ---: |
| 3 Jun 2026 | Z Energy, fuel | 6120 Motor vehicle expenses | GST | 69.00 | 9.00 | 60.00 |
| 5 Jun 2026 | Paper Plus, printer paper | 6140 Printing and stationery | GST | 23.00 | 3.00 | 20.00 |
| 6 Jun 2026 | Farmers market, parking | 6180 Travel - national | none | 8.00 | 0.00 | 8.00 |

- **EC1** The draft's total is **100.00**, GST **12.00**, excluding GST
  **88.00**, and posts nothing. Refused: receipts to 1400 (stock), 1000
  (bank), 2010 (expense claims payable) and 2100 (GST), an amount of 0.00 or
  1.001, an unknown tax code, no supplier name. Aroha can't change or delete
  Sam's draft; Sam can (without the parking, 92.00 / GST 12.00). A new
  organisation has 2010 Expense claims payable; an existing one whose 2010 is
  taken gets 2011.
- **EC2** A claim with no receipts can't be submitted. Once submitted it
  can't be changed or deleted (the database refuses changing its receipts
  or deleting it), and it's listed as awaiting approval. Nothing is posted.
- **EC3** Aroha approves it with claim date **10 Jun 2026**: journal
  `CLAIM-n` on 10 Jun, Dr 6120 **60.00** / Dr 6140 **20.00** / Dr 6180
  **8.00** / Dr 2100 **12.00** / Cr 2010 **100.00**. Due **100.00**,
  **unpaid**. Sam (a bookkeeper) can't approve his own claim; the owner (owner)
  can approve hers. A claim date of 5 Jun (before the 6 Jun receipt) is
  refused. A retry with the same key returns the same claim; the same key
  with another date is refused. The database refuses changing an approved
  claim.
  The journal's description is "Expense claim CLAIM-n from Sam" and its
  expense and 2010 lines say "Sam": the claimant's **name**, not their
  email (the email only if they can't be found); paying is "Payment of
  expense claim CLAIM-n to Sam". Journals posted before this was changed
  keep the email they were posted with (posted history isn't rewritten).
- **EC4** Paying **100.00** from 1000 on 15 Jun 2026 posts Dr 2010
  **100.00** / Cr 1000 **100.00**: due **0.00**, **paid**, 2010 back to
  **0.00**. A statement line of -100.00 on 15 Jun matches that bank line
  exactly and reconciles.
- **EC5** Paying **40.00** leaves **60.00** due (**part paid**, awaiting
  payment); 60.01 and a payment dated 9 Jun (before the claim date) are
  refused (the database refuses paying more than the total too); 60.00 more
  makes it **paid**, and a retry with the same key returns the same payment.
  Voiding the 60.00 payment on 20 Jun posts Dr 1000 **60.00** / Cr 2010
  **60.00**; due **60.00** again. A second void, and deleting a payment, are
  refused.
- **EC6** Declining needs a reason. Aroha declines it ("Parking isn't
  claimable"): it's a **draft** again showing the reason, who declined it
  and when. Sam removes the parking and resubmits (**92.00**); it can then
  be approved. Declining a draft or an approved claim is refused. The
  claim's history shows it was made, submitted, declined and approved.
- **EC7** Voiding the approved claim while it has an active payment is
  refused ("Void its payments first"); after the payment is voided, voiding
  on 30 Jun posts Dr 2010 **100.00** / Cr 6120 **60.00** / Cr 6140 **20.00**
  / Cr 6180 **8.00** / Cr 2100 **12.00**. A second void, a void dated before
  the claim date and paying a voided claim are refused.
- **EC8** With the period locked to 30 Jun, approving with claim date 10 Jun
  is refused and the claim stays submitted; approving on 1 Jul works; with
  the lock moved to 1 Jul, paying and voiding on 1 Jul are refused. Only the
  approval posted.
- **EC9** With Department required, submitting a claim whose receipt has
  no Department is refused ("Line 1 needs a Department"); a receipt tagged
  Retail posts its 6120 line tagged Retail, and the GST and 2010 lines
  untagged.
- **EC10** GST return for June 2026, invoice basis: the claim counts on 10
  Jun, Box 11 **92.00** (69.00 + 23.00; the parking has no tax code and is
  left out), Box 12 **12.00**; each line shows the supplier and description
  and the claimant; filed, its lines keep the claimant and no contact.
  Payments basis for July: nothing until it's paid; after **40.00** is paid
  on 15 Jul, Box 11 **36.80** and Box 12 **4.80** (40% of each receipt). A
  second claim approved and voided in June adds nothing.
- **EC11** A PDF of a receipt attached to the claim is listed with it.
  Viewers can list and open claims but can't make them (403); a claim made
  through the API belongs to whoever is signed in.
- **EC12** The approval and payment journals can't be corrected in the
  ledger (void the claim or the payment), and account transactions for 2010
  show them as "Expense claim CLAIM-n" and "Payment of expense claim
  CLAIM-n", linking to the claim.
- **EC13 The supplier's GST number over $200** (IRD: taxable supply information over $200 shows the seller's GST number). Sam's claim
  "Conference" has two receipts from **Noel Leeming** on 12 Jun 2026, a
  monitor **172.50** (GST 22.50) and a cable **34.50** (GST 4.50): together
  **207.00**, over $200, with GST claimed. Approving it is refused: "Noel
  Leeming's receipt of 12 Jun 2026 is over $200 with GST claimed, so the
  supplier's GST number from the receipt is needed (IRD's taxable supply
  information). Enter it on the receipt, or claim no GST." With the GST
  number **123-456-789** entered on either receipt (stored as 123456789) it's
  approved. A receipt of **200.00** exactly, or one with no tax code, needs
  no GST number. A GST number that isn't 8 or 9 digits is refused.

### Not supported yet (refused rather than guessed)

- **Viewers making their own claims** (other accounting software's "submit only" role): only
  bookkeepers and above can make claims, since viewers can't change
  anything today.
- **Mileage claims** (a rate per kilometre), **foreign-currency receipts**,
  and receipts on **stock items** (they come in on bills).
- **One payment for several claims** (a batch), and paying claims through a
  bank file.
- Checking what a valid GST receipt needs (IRD's taxable supply
  information: the supplier's GST number over $200, and so on): the claimant
  or approver chooses "No GST" when it isn't one.
- Changing an approved claim: void it (with no payments) and make a new
  one.

### Questions for the owner (expense claims), decided

The questions asked, and their answers, are kept below.

- Should staff who otherwise only view the books be able to make their own
  claims (a new "submit only" role, as is common's)?
- A bookkeeper can't approve their own claim, but an admin or owner can
  (so a one-person organisation still works). Is that right, or should
  nobody approve their own claim?
- Should Tohyee check the GST receipt rules (e.g. require the supplier's
  GST number on receipts over $200) before GST is claimed?
- Is 2010 "Expense claims payable" a good code, or would you rather claims
  go to accounts payable (2000) as is common's newer expenses do?
- Should the claim date default to the approval date (as built) or the
  latest receipt's date?

## Bills inbox, reading documents, duplicate bills and mileage

Item 3 of the add-ons plan (5 Oct 2026: reading receipts and bills is done by **the AI connected in Tohyee's AI section only**; nothing new is installed; without a connected AI, documents are stored and typed in by hand). Tohyee itself calls no AI: the
person's own AI connects to Tohyee and uses its tools, so a
document is only ever sent to an AI the organisation chose and connected.

### Bills inbox

- Each organisation has a **bills inbox**: supplier bills and receipts that
  have arrived but aren't bills yet. Files come in three ways: uploaded by
  hand (several at once), from a **mailbox folder or Gmail label** (the
  same connections as automatic statement files, BF7: the admin's own CRM
  mailbox or IMAP with an app password; PDF and image attachments are
  taken, other files ignored), or added by the connected AI. Files are the
  kinds a bill can have (NF7: PDF, JPG, PNG, HEIC), up to 10 MB each.
- An inbox item is a file with where it came from (uploaded by whom, or the
  email's sender, subject and date). It's **waiting** until a bill is made
  from it, or someone removes it with a reason (kept in the history, like a
  removed file, NF). Nothing is posted by the inbox itself.
- **Making a bill from an item** opens a new draft bill with the file
  attached (NF7) and the item marked as used by that bill. The supplier's
  defaults fill the lines as for any new bill (SD1-SD3). Typing it in by
  hand always works.
- **With a connected AI** (a key at the draft level or above),
  the AI can list the inbox, read an item's file, and **create a draft bill
  from an item**: supplier (an existing contact, or a new supplier it
  names), the supplier's invoice number, dates, lines, amounts and tax
  codes. It's a draft like any other: someone checks it against the file
  and approves it (or a post-level key's owner does). The
  draft records that the AI made it and from which item.
- Bookkeepers and above use the inbox; viewers see it.

Setup: Kauri Supplies (supplier, default purchase account 6010, GST); a
connected AI key at the draft level owned by the owner (admin).

- **BI1** the owner uploads `kauri-K-200.pdf` and `cafe.jpg`. The inbox shows two
  waiting items with who uploaded them and when. Nothing is posted.
- **BI2** A rule in the owner's mailbox files supplier emails into the label
  `Bills`, linked to the inbox. An email from accounts@kauri.co.nz with
  `K-201.pdf` and `logo.png` arrives: the check adds **both** (they're image
  and PDF files), each showing the sender and subject; a `.docx` attachment
  is ignored. Each message is read once (as BF7).
- **BI3** From the `kauri-K-200.pdf` item, a bookkeeper makes a bill: a new
  draft for Kauri Supplies with the file attached and one line on 6010 with
  GST (the supplier's defaults). They type invoice number K-200, 1 Oct
  2026, 200.00 + GST 30.00 = **230.00**, and approve it (B1-B3). The item
  shows "Made into bill K-200" and leaves the waiting list.
- **BI4** the owner's AI lists the inbox, reads `K-201.pdf` and calls
  `create_draft_bill_from_inbox_item` with Kauri Supplies, K-201, 3 Oct 2026,
  one line "Timber" 400.00 on 6010 with GST. Tohyee makes the draft (460.00)
  with the file attached, marked "drafted by AI key 'Claude'", and the item
  shows the draft. Nothing is posted until someone approves it.
- **BI5** With no AI connected, the same item is turned into a bill by hand
  (BI3); nothing tells the person to connect one.
- **BI6** `logo.png` isn't a bill: a bookkeeper removes it, reason "Email
  signature". It leaves the waiting list; the history keeps who removed it,
  when and why.
- **BI7** An AI key at the read level can list and read the inbox but not
  make drafts; a viewer can see the inbox but not change it.
- **BI8** (following common practice, not yet reviewed) The bills mailbox is
  an IMAP one. An email with `K-200.pdf` adds **1** item, as a Gmail one
  does (BI2). Before this an IMAP mailbox's PDFs and pictures weren't seen,
  and the email was marked read with nothing added. After the update (tenant
  migration 0350) each IMAP email that added nothing is read once more, so
  older bills can arrive in the inbox now; one whose file is already on a
  bill says so (DU1). An email that did add a file isn't read again.

### Duplicate bills

Today a supplier can't have two bills with the same invoice number (B5,
ignoring case and spaces). Tohyee also
**warns** about likely duplicates it can't be sure of, and asks before
approving one:

- **DU1** The same file arrives twice (the same contents, SHA-256, NF7): the
  second inbox item says "Same file as item 12, made into bill K-200".
- **DU2** A draft for Kauri Supplies of **230.00** dated 2 Oct, invoice
  number "K200A", is saved. It's a different number, so B5 doesn't stop it,
  but bill K-200 is the same supplier and total within 7 days: the draft
  shows "Possibly the same as K-200 (230.00, 1 Oct)". Approving it asks
  "Approve anyway?"; saying yes approves it, and the history says who
  approved it despite the warning.
- **DU3** A bill for a different supplier with invoice number K-200 and the
  same total 230.00 (perhaps the supplier was entered twice) is also warned
  about: "Another supplier has a bill K-200 for the same amount".
- **DU4** Same supplier, same total, 40 days apart (a monthly charge): no
  warning.
- **DU5** The connected AI is told about the warning when it creates a draft
  (the tool's answer includes it), and can't approve past it: approving
  anyway needs a person.

### Mileage on expense claims

An expense claim (EC1-EC12) can have **mileage lines**
as well as receipts, paid at the IRD kilometre rates.

- **Kilometre rates are a setting**, per income year (1 April - 31 March)
  and vehicle type, entered by an admin. IRD publishes them after the year
  ends; Tohyee starts with the rates IRD published for 2025-26 (OS 19/04,
  in force 4 June 2026): petrol **1.20** (tier 1) / **0.37** (tier 2),
  diesel 1.30 / 0.38, petrol hybrid 0.90 / 0.24, electric 1.22 / 0.23 per
  km. Tier 1 is for the first 14,000 km of a vehicle's travel in a year.
- A mileage line has a date, from, to, purpose, kilometres (one decimal
  place), the vehicle type and the account (default 6120 Motor vehicle
  expenses). Its amount is kilometres times the rate, rounded to the cent.
- **Which year's rates:** the line's income year's rates when an admin has
  entered them; otherwise the latest rates entered, and the line says so
  (question 2).
- **Tier 2:** once a claimant's mileage lines for one vehicle type in an
  income year pass **14,000 km**, the rest are at the tier 2 rate (question
  3). Tohyee can't know a vehicle's private travel, which IRD's threshold
  counts.
- **GST:** mileage lines have no GST (question 4).

Setup: the 2025-26 rates above; no 2026-27 rates entered (IRD hasn't
published them); Mere is a bookkeeper.

- **MI1** An admin sees the 2025-26 rates, can add 2026-27 rates when IRD
  publishes them, and can't change a year's rates once an approved claim
  used them (the claim keeps the rate it was approved at).
- **MI2** Mere adds a mileage line to a claim: 3 Oct 2026, Office to Koru
  Ltd and back, "Client meeting", **123.4 km**, petrol. There are no 2026-27
  rates, so it uses 2025-26's 1.20: **148.08**, and says "2025-26 rates
  (2026-27 not entered)". No GST.
- **MI3** Mere's petrol mileage lines in the 2026-27 year already total
  13,950 km; a new 120 km line is **50 km x 1.20 + 70 km x 0.37 = 85.90**,
  showing both parts.
- **MI4** 80 km in an electric car: 80 x 1.22 = **97.60**.
- **MI5** Approving the claim (EC) posts the mileage like a receipt: debit
  6120 with 148.08, credit expense claims payable; no GST.
- **MI6** If an admin enters 2026-27 rates later, claims already approved
  keep the 2025-26 rate; drafts are worked out again with the new rates.
- **MI7** Kilometres of 0, negative, or more than 2,000 on one line are
  refused ("Split long trips into days").

**Questions for the owner (bills inbox, duplicates and mileage), decided**:
1. Documents are read **only by the person's connected AI using Tohyee's
   tools**; Tohyee never sends a document to an AI itself.
2. When a year's kilometre rates aren't published, the **latest rates
   entered** are used and the line says so.
3. Tier 2 after **14,000 km of a claimant's mileage lines** per vehicle type
   per income year; an admin can override the tier on a line.
4. **No GST on mileage lines**, until the owner or her accountant say otherwise.
5. Duplicate warnings **warn and ask, never block**; the AI can't approve
   past one.
6. The expense claim examples EC1-EC12 are approved too.

Not supported yet: reading a document without a connected AI (no OCR is
built in), receipts in the inbox becoming expense claim receipts (bills
only for now), approval workflows (stage 5), supplier statements, and
mileage for vehicles owned by the organisation (that's fringe benefit tax,
not a reimbursement).
