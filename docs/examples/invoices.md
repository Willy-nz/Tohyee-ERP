# Worked examples: Sales invoices

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

Tests for some of these examples (the rest are named beside each example):

- `tests/unit/invoice-amounts.test.ts` (I1-I6 and B1-B4, pure invoice and bill
  maths; CP1, CP2 and CP4 paid status; CN2, CN10 credit note maths and
  CN2-CN4, CN6-CN8 credit and paid status)
- `tests/integration/invoices.test.ts` (I1-I9, D1, D2 for invoices)
- `tests/integration/repeating-invoices.test.ts` (RI1-RI10)
- `tests/integration/repeating-price-changes.test.ts` (RP1-RP8, not yet
  approved)
- `tests/integration/printed-documents.test.ts` (PD1-PD8)
- `tests/unit/repeating-schedule.test.ts`: the repeating dates (RI1, RI5, RI6)
- `tests/unit/tax-invoice.test.ts`: what a printed document is headed and
  shows (QT5, PD3-PD7)

## Sales invoices

An invoice's amounts are tax **exclusive** (GST is added on top), tax
**inclusive** (the prices already include GST) or **no tax**.

- Line amount = quantity x unit price (less the line's discount, DS1-DS6),
  rounded once to cents, half away from zero. Quantities and unit prices
  allow up to 4 decimal places.
- GST is worked out and rounded on each line, then added up. Exclusive:
  line amount x rate. Inclusive: line amount x rate / (1 + rate), which is
  3/23 at 15%, and the net is the line amount less its GST. Per-line rounding
  following common practice; the owner is still confirming it, so all invoice rounding
  lives in one place (`src/lib/invoices/amounts.ts`).
- Drafts post nothing. Approving posts one journal dated the invoice date:
  Dr accounts receivable (1100) for the total, Cr each revenue account for
  its net amount, Cr GST (2100) for the GST. There's no GST line when the GST
  is 0.00.
- Numbers `INV-0001`, `INV-0002`, ... are given on approval, with no gaps.
- Tax codes: every organisation starts with the standard NZ codes, like
  other accounting software: **GST** "GST (15%)" (standard, 0.15), **ZERO** "Zero rated"
  (zero rated, 0), **EXEMPT** "Exempt" (exempt, 0) and **NONE** "No GST"
  (out of scope, 0), all in effect from **1 Oct 2010** (when GST became
  15%). So a document dated 30 Sep 2010 with GST is refused ("isn't in
  effect"). Organisations made before this change that had no tax codes at
  all were given the same four (migration 0031); one that already had any
  codes was left alone (`tests/integration/provisioning.test.ts`). The
  examples in this document use these seeded codes.

| ID | Invoice | Result |
| --- | --- | --- |
| I1 | Exclusive: 2 x 50.00 at 15% | Net **100.00**, GST **15.00**, total **115.00**. Journal: Dr 1100 115.00 / Cr 4000 100.00 / Cr 2100 15.00 |
| I2 | Inclusive: 1 x 115.00 at 15% | Net **100.00**, GST **15.00**, total **115.00** |
| I3 | Exclusive: three lines of 1 x 3.33 at 15% | GST **0.50** a line (0.4995 rounds up), GST **1.50**, total **11.49** |
| I4 | Inclusive: 1 x 10.00 at 15% | GST = 10.00 x 3/23 = 1.3043 -> **1.30**; net **8.70** |
| I5 | Exclusive: 100.00 at standard 15% + 50.00 zero-rated, both to 4000 | GST **15.00**, total **165.00**; Cr 4000 **150.00** |
| I6 | No tax: 1 x 80.00 | Total **80.00**, no GST line. Journal: Dr 1100 80.00 / Cr 4000 80.00 |

- **I7** Voiding I1 on a later date in an open period posts the exact
  reversal on that date (Dr 4000 100.00 / Dr 2100 15.00 / Cr 1100 115.00).
  The invoice shows as voided, and a second void is refused.
- **I8** Approving an invoice dated in a locked period is refused; the draft
  stays a draft.
- **I9** Retrying an approval with the same idempotency key returns the same
  invoice number and journal. Drafts post nothing.

### Not supported yet (refused rather than guessed)

- **Negative or zero lines** (discounts, credits): quantities and unit prices
  must be more than zero, and a line that rounds to 0.00 is refused. Credit
  the customer with a sales credit note instead (CN1-CN12).
- **Correcting an approved invoice**: it can't be edited, and its journals
  can't be corrected in the ledger. Void it and raise a new one.
- **Foreign-currency invoices**: see "Multi-currency invoices and bills"
  (MC1-MC13, not yet approved by the owner) for what's built and what's still
  refused.

## Free and negative lines (ZN1-ZN8; as is common practice, chosen 15 Oct 2026 under the owner's "do what other accounting software or ERP software do", not yet reviewed)

Tested in `tests/integration/zero-negative-lines.test.ts`. other accounting software lets a
sales line have a $0 price (something given free) or a negative one (a
discount or credit line), as long as the invoice doesn't come to less than
zero. Tohyee now does the same on invoices, quotes, sales orders and
repeating invoices. A negative total is refused: that's a credit note.
Setup: GST 15%, tax exclusive, customer Koru Cafe.

- **ZN1** 1 x Grooming at **100.00** and 1 x Dog bowl at **0.00**: the
  invoice is **115.00** and shows the bowl at 0.00. The bowl adds nothing
  to the journal: Dr 1100 **115.00** / Cr 4000 **100.00** / Cr 2100
  **15.00**.
- **ZN2** 1 x Grooming at **100.00** and 1 x Loyalty discount at
  **-10.00**, both to 4000: subtotal **90.00**, GST **13.50**, total
  **103.50**; Dr 1100 **103.50** / Cr 4000 **90.00** / Cr 2100 **13.50**.
  With the discount coded to 4050 Discounts given instead: Dr 1100
  **103.50** / Dr 4050 **10.00** / Cr 4000 **100.00** / Cr 2100 **13.50**.
- **ZN3** A lone line at **-50.00** is refused ("The total can't be
  negative: for a refund or credit, use a credit note"), and so are lines
  that come to **0.00** in all.
- **ZN4** A quote with the ZN1 lines turns into an invoice with them.

Bills and purchase orders (ZN5-ZN8, added 15 Oct 2026 when the owner said "Yes add that"; following common practice, not yet reviewed). The same rules on the purchase
side: bills, purchase orders and repeating bills. Supplier Clutha Rural.

- **ZN5** 1 x Fencing wire at **500.00** (6160 Repairs and maintenance)
  and 1 x Delivery at **0.00**: the bill is **575.00** and shows the
  delivery at 0.00; Dr 6160 **500.00** / Dr 2100 **75.00** / Cr 2000
  **575.00**.
- **ZN6** 1 x Fencing wire at **500.00** and 1 x Trade-in of old wire at
  **-50.00**, both to 6160: subtotal **450.00**, GST **67.50**, total
  **517.50**; Dr 6160 **450.00** / Dr 2100 **67.50** / Cr 2000 **517.50**.
  With the trade-in coded to 6165 Rebates received (an expense account;
  bill lines can't go to revenue accounts) instead: Dr 6160 **500.00** /
  Dr 2100 **67.50** / Cr 6165 **50.00** / Cr 2000 **517.50** (a negative
  line on its own account is a credit there).
- **ZN7** A bill that comes to less than zero, or to **0.00**, is refused,
  as for invoices: a negative total is a supplier credit note. A stock
  item's line on a bill can't be free or negative either ("use a supplier
  credit note"), because it sets the stock's cost; a free stock item on a
  sale is fine (ZN1), since stock leaves at its cost.
- **ZN8** GST below zero. An invoice with 1 x Grooming at **100.00**
  (EXEMPT) and 1 x Discount at **-10.00** (GST): GST **-1.50**, total
  **88.50**; Dr 1100 **88.50** / Dr 4000 **10.00** / Dr 2100 **1.50** /
  Cr 4000 **100.00**, netted to Dr 1100 **88.50** / Dr 2100 **1.50** / Cr
  4000 **90.00**. The same lines on a bill to 6160: Dr 6160 **90.00** / Cr
  2100 **1.50** / Cr 2000 **88.50**. Before this, the negative GST total was
  refused by the database.

## Repeating invoices (examples not yet approved by the owner)

Written overnight from common practice for repeating invoices; the owner hasn't approved them
yet. A **template** holds a customer, invoice lines (as on an invoice), how
often (every N weeks or months), a start date, an optional end date, the due
date (the customer's payment terms, or N days after the invoice date) and
whether each invoice is **saved as a draft** or **approved**. Templates post
nothing.

- **Dates**: every N weeks is the start date plus 7 x N days each time.
  Every N months keeps the start date's day; a day the month doesn't have
  falls on the month's last day, and later months go back to the day (each
  date is worked out from the start date, not the date before).
- **The job** runs every hour on the server (and "Run now" on a template):
  for each active template it makes every scheduled date up to today that
  hasn't been made yet, oldest first. Each date gets one invoice dated that
  day, recorded in the template's history with a database key on (template,
  date), so running twice, or two runs at once, never makes two.
- **Approve automatically** approves each invoice as a person would: period
  locks, required tracking and custom fields and the credit limit apply. A
  refused approval leaves the draft and records why in the template's
  history. If the invoice can't be made at all (say the customer is
  archived), the template shows the error and tries that date again next
  run.
- **Pause** stops the job making invoices; **resume** carries on from the
  resume date (dates while it was paused aren't made). **End** is final.
  A template past its end date with every date made ends itself.

Setup (GST 15%): customer Koru Cafe; each template has one line, 1 x
Monthly retainer at **100.00** tax exclusive (GST) to 4000, so each invoice
is **115.00**.

- **RI1** Monthly from 31 Jan 2026 falls on **31 Jan, 28 Feb, 31 Mar,
  30 Apr, 31 May** 2026. Saving the template posts nothing and makes no
  invoice.
- **RI2** Saved as drafts, due 20 days after: the job run on 5 Mar 2026
  makes two draft invoices, dated **31 Jan** (due 20 Feb) and **28 Feb** (due
  20 Mar), in that order, each 115.00, and the history lists both. Nothing
  is posted. The next date is **31 Mar 2026**.
- **RI3** Running again on 5 Mar 2026 makes nothing more; running on 31 Mar
  makes just the 31 Mar invoice, even when two runs start at once. The
  hourly job runs each template in its own transaction: with a second
  template for Paw Walkers (since archived), the job run on 5 Mar makes
  Koru Cafe's two invoices and records "Paw Walkers is archived..." on the
  other template; running it again makes nothing more.
- **RI4** Approve automatically: the job run on 5 Mar 2026 makes and
  approves **INV-0001** (31 Jan) and **INV-0002** (28 Feb), each posting Dr
  1100 **115.00** / Cr 4000 **100.00** / Cr 2100 **15.00** on its own date.
- **RI5** Every 2 weeks from Monday 5 Jan 2026 ending 2 Feb 2026: **5 Jan,
  19 Jan, 2 Feb**. Run on 10 Feb it makes those three and the template
  ends itself.
- **RI6** Every 3 months from 31 Aug 2026: **31 Aug, 30 Nov** 2026, **28 Feb
  2027**, **31 May 2027**. Every month from 29 Jan 2028 (a leap year):
  **29 Jan, 29 Feb, 29 Mar**.
- **RI7** The RI2 template paused on 5 Mar: a run on 5 May makes nothing.
  Resumed on 10 May: the 31 Mar and 30 Apr dates are never made, and the
  next is **31 May 2026**. Ended: nothing more is made, and changing or
  resuming it is refused.
- **RI8** Changing the template's unit price to 120.00 on 5 Mar makes the
  31 Mar invoice **138.00**; the 31 Jan and 28 Feb invoices keep 115.00.
- **RI9** Approve automatically with the period locked to 31 Jan 2026: run on
  5 Mar, the 31 Jan invoice is **left as a draft** with "Left as a draft:
  2026-01-31 is in a locked period..." in the history, and 28 Feb is approved
  as **INV-0001**. With Advanced reporting, a credit limit of **150.00** set
  to block: the 31 Jan invoice is approved (115.00) and the 28 Feb one is
  left as a draft with the credit limit message. With Koru Cafe archived,
  nothing is made, the template shows "Koru Cafe is archived..." and the
  next run tries 31 Jan again.
- **RI10** Deleting the 31 Jan draft that RI2 made keeps the history line
  (shown as deleted), and later runs don't make 31 Jan again.

### Not supported yet (refused rather than guessed)

- Emailing each invoice (other accounting software's "approve for sending"): server email is only
  set up for security messages.
- Daily, yearly or "end of month" schedules (other accounting software has these); weeks and
  months cover them except daily.
- Placeholders in descriptions (other accounting software's [Month] [Year]).
- Approving foreign-currency invoices automatically (they're saved as
  drafts, MC26).

## Price changes on repeating invoices (examples not yet approved by the owner)

Written from bookkeepers' yearly price rise (changing many repeating
invoices at once).
The owner asked for the answers to be chosen for her (15 Oct 2026); these are
them, not yet approved. A **price change** raises or lowers the unit prices
on chosen repeating invoice templates in one go. It changes templates only:
nothing posts, and invoices already made keep their prices.

- **What changes:** the unit price as it's entered on the template line,
  so on a template whose amounts include GST the GST-inclusive price goes
  up, and on a tax-exclusive one the price before GST. The quantity, the
  line's discount percent, the account and the tax code stay.
- **How:** by a percentage (up or down, two decimals), or to a fixed price
  for one item on every chosen template. Without rounding the new price is
  rounded to the cent, halves up.
- **Minimum increase** (percentage rises only): a line that would go up by
  less is raised by the minimum instead.
- **Rounding** to the nearest 50c, $1, $5 or $10, halves up, after the
  minimum.
- **From a date:** invoices dated on or after it use the new prices. If no
  invoice before that date is still to be made, the templates change
  straight away; otherwise the change waits and is made just before the
  first invoice dated on or after it, so invoices still to be made for
  earlier dates keep the old price.
- **Preview first:** every line's old and new price, and each template's
  invoice total before and after, before anything is saved.
- **Changed since:** if a line's price was edited after the change was
  saved, that line is left alone and the change records why.
- **Undo:** a waiting change can be cancelled. A change already made can be
  undone, putting back the old price on lines still at the new one;
  invoices already made keep their prices.
- **Not changed:** the item's price in Products and services, repeating
  bills, ended templates. Paused templates are changed, as active ones.

Setup (GST 15%), customer Koru Cafe unless stated:

- **Retainer**, tax exclusive: 1 x Monthly retainer (item RET) at
  **100.00** to 4000. Invoice **115.00**. Monthly from 31 Jan 2026,
  drafts; the job run on 5 Mar 2026 has made 31 Jan and 28 Feb (RI2).
- **Walking** (Paw Walkers), tax inclusive: 1 x Dog walking at **115.00**.
  Invoice **115.00**.
- **Grooming**, tax exclusive: 2 x Shampoo at **45.00** with a **10%**
  discount. Invoice 81.00 + GST 12.15 = **93.15**.

- **RP1** Preview a **3%** rise on all three, from 5 Mar 2026: Retainer
  100.00 -> **103.00** (invoice 115.00 -> **118.45**); Walking 115.00 ->
  **118.45** including GST (invoice 115.00 -> **118.45**);
  Grooming 45.00 -> **46.35**, still 10% off (2 x 46.35 = 92.70 less 9.27 =
  83.43 + GST 12.51 = **95.94**). The preview saves nothing.
- **RP2** **4.5%** rounded to the nearest **$1**: 100.00 -> 104.50 ->
  **105.00**; 115.00 -> 120.175 -> **120.00**; 45.00 -> 47.025 -> **47.00**.
- **RP3** **3%** with a **5.00** minimum: 100.00 -> **105.00** (3.00 is
  under 5.00); 115.00 -> **120.00** (3.45 is under 5.00); 45.00 ->
  **50.00**.
- **RP4** Item RET to a fixed **110.00**: Retainer's line 100.00 ->
  **110.00** (invoice **126.50**); Walking and Grooming have no RET line
  and aren't changed.
- **RP5** 3% on Retainer saved on 5 Mar 2026:
  - From **31 Mar 2026** (the next invoice date): the template is 103.00
    straight away, and the 31 Mar invoice is **118.45**.
  - From **1 Apr 2026**: the template stays 100.00 and shows the change
    waiting. The job on 31 Mar makes **115.00**; on 30 Apr it makes the
    template 103.00 first, then **118.45**. Run only on 5 May, it makes 31
    Mar at 115.00 and 30 Apr at 118.45.
- **RP6** The 1 Apr change from RP5, after someone edits Retainer's price
  to **101.00** on 10 Mar: on 30 Apr the line is left at 101.00 (invoice
  **116.15**) and the change shows "changed to 101.00 after this price
  change was saved".
- **RP7** Undo:
  - The waiting 1 Apr change from RP5, cancelled on 10 Mar: 30 Apr is
    **115.00**.
  - The RP1 change made from 5 Mar, undone on 20 Mar: the three templates
    are back to 100.00, 115.00 and 45.00. With Retainer since edited to
    **101.00**, that line is left at 101.00 and the undo says so.
  - The 31 Mar invoice made at 118.45 before an undo stays **118.45**.
- **RP8** Ended templates aren't offered. Nothing in RP1-RP7 posts a
  journal; each change and undo is in the audit trail with who and when.

## Printed invoices, credit notes and quotes (examples not yet approved by the owner)

Written overnight from common practice for invoice PDFs and IRD's taxable supply
information rules (in force from 1 April 2023); the owner hasn't approved them
yet. Each invoice, credit note and quote has a print page with "Print or
save as PDF" (the browser's print, as for statements). It stores and posts
nothing, and anyone who can see the document can print it. Settings has
three new fields for it: the organisation's **postal address**, **GST
number** and **payment details** (e.g. the bank account to pay into).

What appears when:

| Document | Heading | GST number | GST shown |
| --- | --- | --- | --- |
| Approved invoice, organisation has a GST number, amounts have tax | **Tax invoice** | Yes | Exclusive: a GST line; inclusive: "Total includes GST of $x" |
| Approved invoice, no GST number in Settings, or no-tax amounts | **Invoice** | No | None (no-tax), or as above |
| Draft invoice | **Draft invoice** (no number) | No | As above |
| Voided invoice | **Voided invoice** | No | As above |
| Approved credit note (same rules) | **Credit note** | When a tax credit note | As above |
| Quote | **Quote** (**Draft quote** before finalising) | No (not a tax document) | As above |

Every printed document shows the organisation's name and address, the
customer's name and billing address, the date, each line's description,
quantity, unit price, GST rate and amount, the subtotal, GST and total.
Invoices add the due date, and once approved, what's been paid or credited,
the amount due and the payment details. Quotes add the expiry date and
terms. Over **$1,000** including GST, a tax invoice or credit note must
identify the buyer by more than their name. Tohyee prints the customer's
billing address for this; if the customer has none the screen says so (the
paper can still be printed). Whether an email address, phone number or NZBN
should be printed instead is a question for the owner. If an invoice charges GST
but Settings has no GST number, the screen warns that it isn't a tax
invoice.

Setup: the organisation "Glenmore" with postal address "PO Box 5, Dunedin",
GST number **123-456-789** and payment details "Pay into 12-3456-7890123-00
with your invoice number"; customer Koru Cafe with billing address "12
George St, Dunedin 9016"; customer Paw Walkers with no address; GST 15%.

- **PD1** INV-0001 (QT3's invoice, 316.25, approved): heading **Tax
  invoice**, number INV-0001, date 20 Jul 2026, due 20 Aug 2026, Glenmore,
  PO Box 5, GST number **123-456-789**, Koru Cafe and its address, the two
  lines, subtotal **275.00**, GST **41.25**, total **316.25**, paid
  **0.00**, amount due **316.25**, and the payment details.
- **PD2** After a payment of 100.00 on INV-0001: paid **100.00**, amount
  due **216.25**.
- **PD3** An approved tax-inclusive invoice to Koru Cafe for 1 x
  **1,150.00**: **Tax invoice**, total **1,150.00**, "Total includes GST of
  **150.00**", no separate GST line; over $1,000 so the buyer's address is
  required, and Koru Cafe has one, so no warning.
- **PD4** The same invoice to Paw Walkers, who has no address, email or
  phone: the screen warns that a tax invoice over $1,000 needs an
  identifier for the customer. With an email address
  (hello@pawwalkers.test) on the contact there's no warning and the email
  is printed under the name (phone, email, trading name, NZBN or website). At **1,000.00** exactly (1 x
  1,000.00 tax inclusive, GST 130.43) there's no warning.
- **PD5** A draft invoice prints **Draft invoice** with no number, no GST
  number and no payment details; a voided invoice prints **Voided invoice**.
- **PD6** With no GST number in Settings, INV-0001 prints **Invoice**, no
  GST number, and the screen warns it isn't a tax invoice. A no-tax invoice
  prints **Invoice** with no GST lines and no warning.
- **PD7** An approved credit note CN-0001 to Koru Cafe for 1 x 35.00
  exclusive: **Credit note**, GST number shown, subtotal 35.00, GST 5.25,
  total **40.25**, no due date and no payment details.
- **PD8** QU-0001: **Quote**, expiry 14 Aug 2026, terms, GST **41.25** and
  total **316.25**, no GST number and no payment details. A viewer can print
  it. Printing never posts a journal.
- **PD9** (27 Dec 2026, following common practice, not yet reviewed) CN-0001
  for 40.25, with 30.00 applied to INV-0001 and 10.25 to INV-0002, prints
  **For invoices INV-0001, INV-0002**. The invoice its goods were returned
  from is printed too. With no such invoice and no reference typed, the
  screen warns that nothing says which invoice or invoices it corrects; the
  paper doesn't, and nothing is blocked.

### Not supported yet (refused rather than guessed)

- Emailing documents, a logo and custom layouts (themes), and server-made
  PDF files: the browser's print makes the PDF.
- Printing several documents at once.
- Printing bills and supplier credit notes (they're the supplier's papers).

### Questions for the owner (quotes, repeating invoices and printed documents), decided

The questions asked, and their answers, are kept below.

- Tax invoices over $1,000: Tohyee treats the billing address as the
  buyer's identifier and warns when there isn't one. Should an email
  address, phone number or NZBN count instead (and be printed)?
- Should approved invoices keep the heading **Tax invoice** (as is common
  prints), or just **Invoice** with the GST number? The heading isn't
  relied on for anything else.
- Quotes have no "sent" status because nothing sends them. When emailing
  is built, should sending be what moves a quote on (as is common), and
  should finalising stay a separate step?
- Repeating invoices: should changing how often or the first date on a
  template that has already made invoices start the new schedule from
  today (as built), or ask?
- Should a repeating invoice run that's left as a draft (approval refused)
  notify someone, e.g. by email to the organisation's admins?

## Late payment fees and interest (LATE1-LATE12; 25 Nov 2026; following common practice, not yet reviewed)

Tested in `tests/unit/late-fee-rules.test.ts` and
`tests/integration/late-fees.test.ts`. New Zealand has no law that adds a
fee or interest to an overdue bill: a business can charge one only if its
terms of trade say so (and for consumers, credit and fair trading law
limit what's fair). So it's off until an admin turns it on, and the screen
says to check the terms first. GST: IRD treats a flat late payment fee the
same way as the sale it's on, shared in proportion when the sale was at
more than one rate (GST Act s 5(25) and (26)), and interest charged on an
overdue account as an exempt supply.

A made-up café supplier, GST registered, turns late fees on with a $25.00
fee (before GST), interest at 12% a year, 7 days' grace and a $20.00
minimum. Invoice INV-0040 to Hilltop Café is $1,150.00 (a $1,000.00 GST
sale, $150.00 GST), due 31 October 2026.

- **LATE1 Off until turned on.** Nothing is charged until an admin turns late
  fees on, sets a fee, an interest rate or both, and chooses the income
  accounts: the fee to a sales account (default Other revenue), the interest
  to an other income account (default Interest income).
- **LATE2 Grace.** On 7 November INV-0040 is 7 days late and isn't charged.
  From 8 November it can be.
- **LATE3 What's charged, and how.** On 30 November a person reviews what's
  due and makes the charges (or the monthly run does, LATE10). Hilltop
  gets a new invoice, INV-0051, dated 30 November, "Late payment on
  INV-0040", due on Hilltop's payment terms (on the day if it has none).
  INV-0040 itself isn't changed: an issued invoice stays as sent.
- **LATE4 The fee.** INV-0051 has a $25.00 late payment fee on INV-0040, with
  GST like the sale it's on: $25.00 + $3.75 GST, to Other revenue. The fee
  is charged once for each overdue invoice.
- **LATE5 GST follows the sale.** If the sale was zero-rated (an export), the
  fee is zero-rated; if it was exempt, exempt. An invoice with lines at more
  than one tax code has its fee split in the same shares as the lines'
  amounts before GST, to the cent, with any odd cent on the largest. An
  organisation that isn't registered for GST on the charge date charges
  no GST, and nor does a fee on a sale that had none.
- **LATE6 Interest.** Simple interest on what's still owing at the end of each
  day, from the day after the due date: $1,150.00 x 12% / 365 x 30 days
  (1-30 November) = $11.34, to Interest income, exempt from GST. Interest
  isn't charged on a late payment invoice itself, nor on the fee.
- **LATE7 Part payments.** Hilltop pays $650.00 on 10 November. Interest is
  $1,150.00 for 1-9 November (9 days) and $500.00 for 10-30 November (21
  days): ($10,350.00 + $10,500.00) x 12% / 365 = $6.85. A payment, a credit
  note or an overpayment used on the invoice counts from its date; one
  that's later voided or removed counts as never made from that date.
- **LATE8 Next time.** At the next charge, on 31 December, interest runs from 1
  December, on what's then still owing. No second fee. Only invoices with
  something still owing on the charge date are charged (LATE14).
- **LATE9 Not twice, not lost.** A late payment invoice kept as a draft
  still counts as charged. If it's deleted or voided, those days and that
  fee can be charged again.
- **LATE10 Monthly, if wanted.** An admin can have it run by itself on the 1st
  of each month (the first hour after midnight the server's on), charging
  up to that day. The invoices are drafts to check and approve, or approved
  straight away if the admin chose that. A run that can't charge an
  invoice (a locked period, say) says why and carries on with the rest.
- **LATE11 Who isn't charged.** An admin can list customers who are never
  charged (a key account, say). Invoices under the minimum, drafts, voided
  invoices and late payment invoices aren't charged.
- **LATE12 Other currencies.** An invoice in another currency is charged in
  that currency. The fee and the minimum are set in the organisation's own
  currency, so they're converted at the exchange rate for the charge date
  (the rate the late payment invoice itself uses), rounded half up to the
  currency's smallest unit. With USD at 0.6000 (NZD per USD), the $25.00
  fee is USD **41.67**. With JPY at 0.0105, it's JPY **2,381**, and the
  $20.00 minimum is JPY **1,905**, so a JPY 1,500 invoice isn't charged.
  Interest is a rate, so it's worked out on the invoice's own amounts. If
  there's no rate for the charge date, that invoice isn't charged and the
  screen says why; the rest are charged as usual. (Corrected 25 Nov 2026:
  before, the fee was charged as that many units of the other currency.)
