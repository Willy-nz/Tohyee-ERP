# Worked examples: Bringing in existing books

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

Tests for some of these examples (the rest are named beside each example):

- `tests/integration/history-import.test.ts` (IM22-IM28, not yet approved)
- `tests/integration/import.test.ts` (IM1-IM16)
- `tests/unit/import-fields.test.ts`: the import column matching (IM2-IM5,
  IM16)

## Bringing in existing books (examples not yet approved by the owner)

Accountants bring an organisation's existing books into Tohyee instead of
starting from nothing (Accounting > Settings > **Import and export**, admins
and owners). It follows the usual import assistant, as the owner asked: for each
file, upload a CSV or Excel (.xlsx) file, map its columns to fields (matched
from the headings, and remembered per organisation for next time), check it
(every row, with each problem named by row), then import it in one
transaction. **If any row is refused, nothing in that file is imported.**
There are two presets: Tohyee's own columns (what the exports write), and
"From another accounting system (Xero-style export)", which knows the
headings of other accounting software's standard exports (`*ContactName`, `InvoiceAmountDue`, ...).
The preset is labelled neutrally; no other product is named on screen.

The steps, in order: 1 chart of accounts, 2 contacts, 3 products and
services, 4 opening balances (trial balance and stock) and 5 open invoices
and bills, posted together as at the **conversion date**, then 6 a final
check and the period lock. Tests: `tests/integration/import.test.ts`
(IM1-IM21), `tests/unit/import-fields.test.ts` (column matching) and
`tests/unit/opening-gst.test.ts` (GST in open documents).

**Running a step again.** Accounts and products and services are matched by
code, contacts by name (ignoring case). A match is updated from the columns
that have something in them (a blank cell changes nothing); anything else is
added; nothing is ever deleted or archived. Opening balances (steps 4 and 5)
are brought in **once**: a second import is refused, and a retry of the
same request returns the first (IM14). Mistakes found later are corrected
with a journal after the conversion date (or after reopening the period on
Period close), or by
voiding an opening invoice or bill.

**How opening balances post (IM6).** The trial balance is posted as one
journal dated the conversion date, origin "Opening balances", which can't be
corrected like a manual journal. Accounts receivable, accounts payable and
inventory aren't posted from the trial balance, because the open invoices,
open bills and stock on hand make them up: their trial balance lines go to
**3900 Opening balance** instead, an equity account (30 Sep 2026: equity and named like the usual "Opening Balance" account; other accounting software calls its equivalent "Historical Adjustment", and importing either name maps to it). Each open
invoice then posts Dr accounts receivable / Cr 3900, each open bill Dr 3900 /
Cr accounts payable, and the stock Dr inventory / Cr 3900, all dated the
conversion date. So 3900 ends at 0.00, and accounts receivable, accounts
payable and inventory equal their sub-ledgers without being counted twice.
(other accounting software's conversion balances do the same with invoices entered before the
conversion date and its Historical Adjustment account; ERP software posts to its
Opening Balance equity account.) This means:

- The trial balance must balance, and accounts receivable must equal the
  open invoices, accounts payable the open bills and inventory the stock
  values, to the cent. Otherwise nothing is posted and the difference is
  shown (IM8, IM9).
- Nothing may already be posted on or before the conversion date, and the
  conversion date must be in an open period.
- Open invoices and bills are one row each: the number, contact, date, due
  date, **amount still owed including GST**, and the **GST in it** (30 Sep 2026: as is common, where outstanding invoices at the conversion are the original invoices with their GST). They keep their
  date, due date and number (not Tohyee's INV sequence, IM10) and are marked
  as opening balances. Approving one never counts in a GST
  return, since it was issued before the conversion, and voiding one counts
  only when its supply was cancelled (IM29); on the bases where GST
  counts when paid (the payments basis, and purchases on the hybrid basis),
  a payment or credit after the conversion counts its share of the GST,
  exactly like any invoice or bill paid on that basis (the same proportional
  rule, G11). On the invoice basis the GST was returned before the
  conversion, so it's never returned again (IM11, IM13, IM18, IM19). They
  never count in sales by salesperson. They can be paid, credited and
  voided like any other invoice or bill (IM12); voiding one reverses it to
  3900, where the accountant clears it with a journal.
- The GST is given as a GST column (the GST in what's still owed; or, with
  the invoice's total, the whole invoice's GST, from which the GST in what's
  owed is worked out in proportion), or a GST code (with GST: 3/23 of what's
  owed), IM20. Where GST counts when paid, every row needs one (0.00 if
  there's none); elsewhere it's optional.
- The GST line of the trial balance is posted to 2100 as a balance only:
  journals never count in a GST return. **It includes the GST in the open
  invoices and bills**, as is common's GST account does (other accounting software puts unpaid GST on
  outstanding invoices in the GST account at the conversion) and as
  Tohyee's own does for every invoice (GST goes to 2100 when an invoice is
  approved, on every basis; the GST return decides when it's reported). So
  the open invoices' and bills' journals post no GST (Dr accounts receivable
  / Cr 3900 of the amount including GST, as before), and the check shows how
  2100 splits (IM17): on the payments basis, 2100 = what the GST returns up
  to the conversion left to pay + GST in the open invoices (not yet
  returned) - GST in the open bills (not yet claimed).
- Stock is a quantity and a value per item (and per location once stock is
  kept by location). It comes in as a receipt at that value exactly (3
  worth 10.00 is 10.00, not 3 x 3.33), dated the conversion date.
- Bank accounts take their balance from the trial balance. That opening
  line is the bank's balance at the conversion date, so the bank
  reconciliation report and matching leave it out (IM15); statement lines
  from before the conversion date aren't expected.
- Foreign-currency accounts, unused credit notes and overpayments (a
  negative amount owed) aren't supported in opening balances yet (refused).

The main example: **Tui Traders Ltd**, starting chart of accounts, GST on
the invoice basis, customers Koru Ltd and Harbour Cafe, supplier Kauri
Supplies, stock items MUG and VASE, converting at **31 March 2026**.

Trial balance at 31 Mar 2026 (columns Account code, Account, Debit, Credit;
a last row "Total" with no code is left out):

| Account | Debit | Credit |
| --- | ---: | ---: |
| 1000 Business bank account | 12,450.00 | |
| 1100 Accounts receivable | 1,725.00 | |
| 1400 Inventory | 810.00 | |
| 1600 Office equipment | 3,000.00 | |
| 2000 Accounts payable | | 460.00 |
| 2100 GST | | 1,380.00 |
| 3000 Owner funds introduced | | 10,000.00 |
| 3200 Retained earnings | | 6,145.00 |
| **Total** | **17,985.00** | **17,985.00** |

Open invoices: **INV-0107** Koru Ltd, 15/03/2026, due 20/04/2026,
**1,150.00**; **INV-0112** Harbour Cafe, 28/03/2026, due 20/04/2026,
**575.00**. Open bill: **K-311** Kauri Supplies, 20/03/2026, due
20/04/2026, **460.00**. Stock: MUG 40 worth **800.00**; VASE 3 worth
**10.00**.

- **IM1** The starting chart of accounts has **3900 Opening balance**
  (equity, "Used by Tohyee"); an organisation without one gets it at 3900,
  or the next free code up to 3999, the first time opening balances are
  posted. It's the account the three sub-ledger lines clear through, and is
  0.00 once they're posted (IM7). It can't have a balance of its own in the
  imported trial balance.
- **IM2** Chart of accounts, Xero-style file:

  ```
  *Code,*Name,*Type,*Tax Code,Description
  200,Sales,Revenue,15% GST on Income,
  610,Accounts Receivable,Current Asset,No GST,
  6000,Advertising,Overhead,GST on Expenses,
  7500,Donations,Expense,No GST,Gifts to charities
  ```

  Check: 200 **added** (Revenue, GST code GST); 610 is Tohyee's accounts
  receivable account, so **1100 is re-coded 610** and keeps its role (and
  its type); 6000 **updated** (renamed Advertising, usual GST code GST); 7500
  **added** (Expense, NONE, with its description). Importing it: 2 added, 2
  updated. Importing the same file again: 4 unchanged. Types are read from
  Tohyee's names and the other system's (Overhead is Expense, Sales is
  Revenue, Prepayment is Current asset, and so on); tax codes from their
  code or label, or names like "15% GST on Income" (GST), "Zero Rated"
  (ZERO), "Exempt Expenses" (EXEMPT) and "No GST" (NONE); "GST on Imports"
  is refused.
- **IM3** Refusals: `1000,Business bank account,Current asset` (1000 is the
  bank account Tohyee uses, so its type stays Bank), `8000,Sundry income,`
  (a new account needs a type) and `8100,Rent received,Other income`. The
  check names row 2 and row 3; importing is refused and **8100 isn't added
  either**. The same code twice in one file is refused on the later row.
- **IM4** Contacts, Xero-style file with no customer or supplier columns,
  "mark new contacts as" customer and supplier:

  ```
  *ContactName,EmailAddress,POAddressLine1,POCity,POPostalCode,TaxNumber
  Koru Ltd,accounts@koru.co.nz,1 Queen Street,Auckland,1010,123-456-789
  Harbour Cafe,,,,,
  ```

  Koru Ltd is added as a customer and supplier with billing address "1 Queen
  Street / Auckland / 1010" (one line each) and GST number 123456789.
  Importing `KORU LTD,hello@koru.co.nz` later updates Koru Ltd's email and
  leaves everything else. With Tohyee's columns, "Payment terms" is matched
  to the organisation's terms by name ("20th of the following month") and a
  custom field column (Advanced reporting) to its field; a list field's
  option by its name. A row with an email of "not-an-email" refuses the
  whole file.
- **IM5** Products and services, Xero-style file: `MUG` with
  InventoryAssetAccount 1400 becomes a **stock** item (purchase account
  1400); `DELIVERY` with only a sale price of 12.50 and sales account 4000
  becomes a **service**; `BOX` with a purchase price becomes **non-stock**.
  "15% GST on Income" and "15% GST on Expenses" are GST. Quantities in the
  file are ignored: stock on hand comes with the opening balances.
- **IM6** Posting Tui Traders' opening balances makes, all dated 31 Mar
  2026:
  - the opening journal (reference OPENING, origin "Opening balances"):
    Dr 1000 **12,450.00**, Dr 3900 **1,725.00** (1100, held by the open
    invoices), Dr 3900 **810.00** (1400, held by the opening stock), Dr 1600
    **3,000.00** / Cr 3900 **460.00** (2000, held by the open bills), Cr
    2100 **1,380.00**, Cr 3000 **10,000.00**, Cr 3200 **6,145.00**; total
    **17,985.00**;
  - INV-0107: Dr 1100 **1,150.00** / Cr 3900 1,150.00; INV-0112: Dr 1100
    **575.00** / Cr 3900 575.00 (each approved, one line "Owed at
    2026-03-31 (opening balance)" of 1,150.00 or 575.00, no GST);
  - K-311: Dr 3900 **460.00** / Cr 2000 460.00;
  - stock receipts: MUG 40 at **800.00** (unit cost 20.00) and VASE 3 at
    **10.00** (not 9.99), each Dr 1400 / Cr 3900.
- **IM7** The trial balance at 31 Mar 2026 is exactly the imported one: 1000
  12,450.00 Dr, 1100 1,725.00 Dr, 1400 810.00 Dr, 1600 3,000.00 Dr, 2000
  460.00 Cr, 2100 1,380.00 Cr, 3000 10,000.00 Cr, 3200 6,145.00 Cr, and 3900
  **0.00**. The final check shows each account's imported and Tohyee
  balance side by side, all matching; locking up to 31 Mar 2026 (the
  ordinary period lock) then refuses anything dated on or before it.
  Aged receivables at 31 Mar 2026: Koru Ltd 1,150.00 and Harbour Cafe
  575.00 (current, due 20 Apr), total **1,725.00** = 1100. Aged payables:
  Kauri Supplies **460.00** = 2000. Stock on hand: MUG 40 worth 800.00,
  VASE 3 worth 10.00, total **810.00** = 1400.
- **IM8** INV-0112 at **500.00** instead: refused, "Accounts receivable
  (1100) is 1,725.00 in the trial balance, but the open invoices add up to
  1,650.00: a difference of 75.00". Nothing is posted.
  The same for accounts payable against the open bills, and inventory
  against the stock values.
- **IM9** 3200 at **6,110.00** instead: refused, "debits 17,985.00, credits
  17,950.00, a difference of 35.00". Nothing is posted.
- **IM10** Numbers: INV-0107 and INV-0112 keep their numbers. If an opening
  invoice is numbered **INV-0001**, the first invoice approved in Tohyee is
  **INV-0002** (the counter passes over numbers opening invoices have). An
  opening invoice with a number already in Tohyee is refused.
- **IM11** GST: the first return after the conversion, 1 Apr - 31 May 2026
  (invoice basis), with a new invoice I1 (100.00 + GST 15.00) dated 10 Apr
  and INV-0107 paid in full on 20 Apr: Box 5 **115.00**, Box 8 **15.00**,
  and only I1 is in its lines. A return for 1 Feb - 31 Mar 2026 in Tohyee
  has no lines either (the opening invoices and bill are left out, and the
  opening journal never counts). 2100 at 31 May: 1,380.00 + 15.00 =
  **1,395.00** Cr. Opening invoices are left out of sales by salesperson.
  The same with the GST columns of IM17 (INV-0107 carrying 150.00 of GST):
  on the invoice basis that GST was returned before the conversion, so
  paying INV-0107 still counts nothing. Voiding one brought in by mistake
  counts nothing either (IM29).
- **IM29** Voiding (27 Dec 2026, following common practice, not yet
  reviewed). Invoice basis, IM17's GST columns. Voiding K-311 (460.00, GST
  60.00) or INV-0107 on 15 Apr asks why. **Entered by mistake**: no GST
  changes. **Supply cancelled**: the GST returned in the old system is
  corrected on the void date: K-311 gives Box 11 **-460.00**, Box 12
  **-60.00**; INV-0107 gives Box 5 **-1,150.00**, Box 8 **-150.00**. The API
  and the AI are refused until they say which. Where GST counts when paid,
  an unpaid one's GST was never returned, so neither answer changes any. One
  brought in without its GST is voided without asking, and "supply cancelled"
  is refused with a pointer to an adjustment, since Tohyee doesn't know the
  GST. The journal is the same either way.
- **IM12** Paying later: INV-0107 paid 1,150.00 on 20 Apr 2026 from 1000
  posts Dr 1000 / Cr 1100 1,150.00 and the invoice is paid; K-311 paid
  460.00 on 22 Apr posts Dr 2000 / Cr 1000. Aged receivables at 30 Apr:
  Harbour Cafe **575.00** (10 days overdue). Koru Ltd's activity statement
  for April starts with a balance of **1,150.00** (INV-0107) and ends at
  0.00 after the payment.
- **IM13** GST basis: on the **payments basis**, the IM6 files (no GST
  column) are refused row by row: "Invoice INV-0107 needs its GST: this
  organisation accounts for GST on sales when they're paid (the payments
  basis), so the GST in what's still owed is returned when it's paid. Map a
  GST column (0.00 if there's none) or a GST code." (and the same for
  INV-0112 and bill K-311). With IM17's GST columns they're accepted. On the
  **hybrid basis** only the bill needs its GST (sales count when approved,
  so the invoices' GST was returned before the conversion); on the
  **invoice basis** neither does.
- **IM14** Once only: a second opening balances import is refused ("already
  brought in as at 2026-03-31"); retrying the first with the same key and
  files returns it (nothing new). Something already posted on or before
  the conversion date refuses the import.
- **IM15** Bank reconciliation: a statement for 1000 with one line, 2 Apr
  2026, -46.00, running balance **12,404.00**, reconciled to a spend money
  of 46.00 on 2 Apr. The report as at 30 Apr: Tohyee **12,404.00**, nothing
  in Tohyee that isn't on the statement (the opening line isn't an item),
  statement balance 12,404.00, fully explained. The opening line is never
  offered as a match for a statement line.
- **IM16** Export: the chart of accounts, contacts, and products and
  services download as CSV with Tohyee's column headings (for example
  `Code,Name,Type,GST code,Description`), and importing an exported file
  back changes nothing (every row unchanged).

- **IM17** A **payments-basis** conversion: Tui Traders as above, but on
  the payments basis, with the GST in each open document:

  ```
  Invoice number,Customer,Invoice date,Due date,Amount due,GST
  INV-0107,Koru Ltd,15/03/2026,20/04/2026,1150.00,150.00
  INV-0112,Harbour Cafe,28/03/2026,20/04/2026,575.00,75.00
  ```

  and bill K-311 460.00 with GST **60.00**. Everything posts exactly as in
  IM6 (the journals don't post GST again): INV-0107 is one line "Owed at
  2026-03-31 (opening balance)", GST code GST, 1,150.00 including GST
  **150.00** (subtotal 1,000.00), and its journal is Dr 1100 1,150.00 / Cr
  3900 1,150.00. The trial balance at 31 Mar is exactly IM7's (2100
  1,380.00 Cr, 3900 0.00). The check shows how 2100 splits:

  | GST (2100) at 31 Mar 2026, payments basis | |
  | --- | ---: |
  | GST account in the trial balance (owed to IRD) | 1,380.00 |
  | GST in the open invoices (not yet returned) | 225.00 |
  | GST in the open bills (not yet claimed) | 60.00 |
  | **Owed from GST returns up to 31 Mar** (1,380.00 - 225.00 + 60.00) | **1,215.00** |

  So the old system's GST account (as is common's, and Tohyee's own) already
  holds the 225.00 still to be returned and the 60.00 still to be claimed;
  the 1,215.00 should be what the returns up to 31 Mar left to pay. The
  Feb-Mar 2026 return in Tohyee has no lines.
- **IM18** The first GST return after it, 1 Apr - 31 May 2026, payments
  basis. I1 (Harbour Cafe, 100.00 + GST 15.00) approved 10 Apr and not
  paid; INV-0107 paid in full, **1,150.00** on 20 Apr; INV-0112 part paid,
  **230.00** on 25 May; K-311 paid in full, **460.00** on 22 Apr. Counted:
  INV-0107 1,150.00 (GST 150.00); INV-0112 230.00, its share of 575.00 (GST
  230.00 x 75.00 / 575.00 = **30.00**); K-311 460.00 (GST 60.00). I1 isn't
  counted (not paid). Box 5 **1,380.00**, Box 6 **0.00**, Box 7
  **1,380.00**, Box 8 = 1,380.00 x 3/23 = **180.00**, Box 11 **460.00**,
  Box 12 **60.00**, Box 15 **120.00** (to pay). GST on transactions: sales
  180.00, purchases 60.00. 2100 at 31 May: 1,380.00 + I1's 15.00 =
  **1,395.00** Cr = 1,215.00 (returns to 31 Mar) + 120.00 (this return) +
  60.00 not yet returned (INV-0112's 345.00 still owed has 45.00 of GST, and
  I1 15.00). INV-0112's other 345.00 paid on 10 Jun counts in Jun-Jul: Box 5
  **345.00**, Box 8 **45.00**.
- **IM19** The same on the **hybrid basis**: the opening invoices' GST was
  returned before the conversion (sales count when approved), so paying
  INV-0107 and INV-0112 counts nothing; I1 counts when approved and K-311
  when paid. Apr-May: Box 5 **115.00**, Box 8 **15.00**, Box 11 **460.00**,
  Box 12 **60.00**, Box 15 **-45.00** (a refund). 2100 splits as 1,380.00 +
  60.00 (not yet claimed) = **1,440.00** owed from the returns up to 31 Mar.
- **IM20** Ways to give the GST (payments basis):
  - a **GST code** without an amount: INV-0112 575.00 with "15% GST on
    Income" (or GST) has GST 575.00 x 3/23 = **75.00**; with ZERO it has
    0.00 (counted in Box 6 when paid);
  - another system's export with the **whole invoice's** total and GST
    (`Total`, `TaxTotal`) and what's still owed (`InvoiceAmountDue`), a row
    per invoice line: INV-0112 total 805.00, GST 105.00, owed 575.00 has
    575.00 x 105.00 / 805.00 = **75.00** in what's owed (the rows for its
    other lines are the same invoice, left out);
  - **less than 3/23** of what's owed: K-311 460.00 with GST 30.00 becomes
    two lines, **230.00** with GST (30.00 x 23 / 3, GST 30.00) and
    **230.00** with no GST (out of scope). Paying it in full counts Box 11
    **230.00**, Box 12 **30.00**, and the 2100 split shows 30.00 not yet
    claimed (1,185.00 from the returns);
  - up to **0.05** from 3/23 is taken as line-by-line rounding: 460.00 with
    GST 60.04 is one line with GST 60.04;
  - refused: GST 70.00 on 460.00 ("The GST (70.00) is more than GST at 15%
    on what's owed would be (60.00)."), GST with a code that has none ("The
    GST is 60.00 but the GST code ZERO has no GST."), negative GST, and a
    total less than what's owed.
- **IM21** The conversion account for organisations that had the old one:
  migration 0036 changes **2990 Conversion clearing** (current liability)
  to **3900 Historical adjustment** (equity; the next free code up to 3999
  if 3900 is taken; the name only if it was still "Conversion clearing"),
  and migration 0038 then renames it **Opening balance** if it still has
  that starting name
  when nothing is posted to it. If something is (opening balances already
  brought in), it's left as it is, because an account's class can't change
  once it has postings; it's still used and still 0.00. Organisations with
  no conversion account get 3900 Opening balance. Importing a chart
  of accounts with `840,Historical Adjustment,Current Liability` (other accounting software's)
  re-codes 3900 to 840, named Historical Adjustment, and it **stays Equity**
  ("it stays Equity, not Current liability") rather than refusing the file.

### History: a general ledger as journals (IM22-IM28; as is common's journal import does, added 15 Oct 2026, not yet reviewed)

Asked for on 15 Oct 2026 so a year of a farm's MYOB books can be
checked against its set of accounts. The owner chose one journal per
transaction, kept out of the journal list. Tested in
`tests/integration/history-import.test.ts`. Setup: the default chart plus
6400 Feed (expense); opening balances brought in as at **31 May 2025**.

- **IM22** A general ledger file, one row per line: date, ID#, account,
  memo, debit, credit. Rows with the same **date and ID#** are one journal:

  | Date | ID# | Account | Memo | Debit | Credit |
  |---|---|---|---|---|---|
  | 05/06/2025 | CD000101 | 6400 | Farm Source feed | 1,000.00 | |
  | 05/06/2025 | CD000101 | 2100 | Farm Source feed | 150.00 | |
  | 05/06/2025 | CD000101 | 1000 | Farm Source feed | | 1,150.00 |
  | 20/06/2025 | CR000050 | 1000 | Milk payment | 23,000.00 | |
  | 20/06/2025 | CR000050 | 4000 | Milk payment | | 20,000.00 |
  | 20/06/2025 | CR000050 | 2100 | Milk payment | | 3,000.00 |
  | 30/06/2025 | GJ000007 | 6300 | Depreciation June | 500.00 | |
  | 30/06/2025 | GJ000007 | 1650 | Depreciation June | | 500.00 |

  The check shows **3 journals, 8 lines, 5 Jun to 30 Jun 2025**, debits and
  credits **24,650.00** each, and posts nothing. Importing posts 3 journals,
  each dated as in the file, with the ID# as its reference and the first
  memo as its description, marked "Imported history". At 30 Jun 2025 bank
  has moved **+21,850.00**, GST **-2,850.00** (a credit), feed **1,000.00**.
  Two columns can make the ID# (MYOB's Src and ID#, joined as "CD 000101"),
  so a cheque and a receipt with the same number on the same day stay two
  journals.
- **IM23** The journal list leaves imported history out unless "Imported
  history" is chosen; reports, account transactions and drilling in all
  include it. A single Amount column (debits positive, credits negative)
  works instead of Debit and Credit.
- **IM24** MYOB's general ledger (detail) layout: the account is a heading
  row ("6400 Feed", no date or amount) and the lines under it take it; rows
  with no date (beginning balance, totals, net activity) are skipped and
  counted. A transaction shows under each of its accounts; its rows are
  put together by date and ID# wherever they are in the file. The IM22
  file laid out that way gives the same 3 journals.
- **IM25** Nothing is posted unless every journal balances: if CR000050's
  GST row were **2,999.00**, the whole file is refused, naming the rows of
  CR000050 and the **1.00** it's out by. Unknown account codes are refused
  (bring in the chart of accounts first), and so are dates in a locked
  period or on or before the conversion date (they're in the opening
  balances already).
- **IM26** The same journal twice: importing the file again, or another
  file with a row for **CD000101 on 5 Jun 2025**, is refused for those
  journals ("already imported"), so overlapping files can't double up.
  Retrying the same request returns the first result.
- **IM27** No GST codes: the lines post straight to the accounts named, so
  the GST account moves but GST returns don't count imported history (it
  was filed from the old system). Lines on accounts receivable, accounts
  payable and inventory post as they are; open invoices, bills and stock
  records don't change, so the period close checks show the difference.
- **IM28** Not built: undoing an import (correct with journals),
  foreign-currency lines, tracking categories and contacts on lines.

### Not supported yet (refused rather than guessed)

- Opening balances on **foreign-currency accounts**.
- **Unused credit notes, overpayments and prepayments** at the conversion
  date (a negative amount owed).
- Open invoices and bills **brought in line by line** with their original
  accounts: each is one line (two when its GST is less than 3/23) on 3900,
  with the GST in what's still owed. Box 6 counts a zero-rated part only
  when its row has the ZERO code; the rest of a split document is treated as
  having no GST.
- A **GST account kept elsewhere** in the old system (GST on unpaid invoices
  in a separate account): add it to the GST line of the trial balance.
- **Unpresented payments and deposits** at the conversion date: the bank
  account's opening balance is taken as what the bank's statement said.
- Several **conversion dates** (for example bringing in history month by
  month), and importing **transactions** as invoices and bills (a general
  ledger after the conversion date comes in as journals, IM22-IM28).
- Contacts' **people**, customer groups, price levels and credit limits,
  items' units, price level prices, suppliers and kits, and payment terms
  from another system's day-and-term columns. Suppliers' payment terms
  (SPT1) aren't imported yet: the "Payment terms" column sets a customer's.

### Questions for the owner (bringing in existing books), decided

The questions asked, and their answers, are kept below.

Decided with the owner (30 Sep 2026): open invoices and bills carry their GST, as
in other accounting software (IM13, IM17-IM20), and the conversion account is equity (IM1, IM21).
Also decided, following common practice: the trial balance's GST line is taken as
already including the GST in the open invoices and bills (ERP software
migrations load open invoices and bills without tax, against an equity
opening balance account, so the tax balance comes only from the trial
balance), and the conversion account is named "Opening balance" (ERP software's
name), code 3900 (ERP software doesn't fix a number).

- **Rounding allowance**: GST within 0.05 of 3/23 of what's owed is one
  standard-rated line; more than 0.05 less is split in two (IM20). Is 0.05
  right?
- **Bank balances**: should the bank account's opening balance be the
  ledger balance (as built) with unpresented items entered as opening
  transactions, as is common?
- Is matching another system's "Accounts Receivable" (and Accounts Payable,
  GST, Inventory, Retained Earnings) to Tohyee's own account by name, and
  re-coding Tohyee's account to the other system's code, what you want?
- Should contacts without customer or supplier columns default to both
  (the screen's default for the other-system preset)?
