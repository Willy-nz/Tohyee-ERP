# Worked examples: Quotes, sales orders and purchase orders

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

Tests for some of these examples (the rest are named beside each example):

- `tests/integration/quotes.test.ts` (QT1-QT8)
- `tests/integration/sales-orders.test.ts` (SO1-SO12)
- `tests/integration/purchase-orders.test.ts` (PO1-PO9, SPT4)
- `tests/unit/tax-invoice.test.ts`: what a printed document is headed and
  shows (QT5, PD3-PD7)

## Quotes (examples not yet approved by the owner)

Written overnight from common practice for quotes; the owner hasn't approved them yet. A quote
has the same lines as an invoice (items, units, price levels, tracking,
custom fields, tax exclusive, inclusive or no tax) and the same line maths
(I1-I6), plus an optional expiry date and terms. Quotes **post nothing**.

- A **draft** can be edited, copied and deleted.
- **Finalising** checks it again, gives it the next number (`QU-0001`,
  `QU-0002`, ...) from its own counter, with no gaps, and locks it: the
  database refuses changing a finalised quote or its lines, or deleting it.
- A finalised quote is then **accepted** or **declined**, once.
  **Accepting** is the step that makes the invoice: a draft invoice for the
  same customer carrying the quote's lines, amounts, custom fields and
  salesperson, dated the day chosen, due on the date given or else the
  customer's payment terms, with the quote's reference (or its number). The
  quote and invoice are linked both ways. **Declining** closes it.
- **Expired** isn't stored: a finalised quote past its expiry date shows as
  expired (and in its own list). It can still be accepted, as is common.
- There's no "sent" status: nothing sends quotes yet. Printing is
  "Print or save as PDF" (PD8).

Setup (GST 15%): customer Koru Cafe with payment terms "20th of the
following month" and billing address "12 George St, Dunedin 9016".

- **QT1** Draft quote to Koru Cafe dated 15 Jul 2026, expiring 14 Aug 2026,
  tax exclusive: 2 x Pendant pendant at **120.00** (GST) and 1 x Engraving
  at **35.00** (GST). Net **275.00**, GST **41.25**, total **316.25**. No
  journal is posted and it has no number.
- **QT2** Finalising QT1 makes it **QU-0001**; its lines and totals can't be
  changed (refused, and the database refuses too), and it can't be deleted.
  A second draft whose customer has since been archived is refused on
  finalising and stays a draft; the next quote finalised is **QU-0002** (no
  gap).
- **QT3** Accepting QU-0001 with invoice date 20 Jul 2026 makes a draft
  invoice to Koru Cafe dated **20 Jul 2026**, due **20 Aug 2026** (terms),
  reference **QU-0001**, with the same two lines and total **316.25**. The
  quote is accepted and points to the invoice; the invoice points back to
  QU-0001. Accepting again with the same key returns the same invoice.
  Approving that invoice posts INV-0001: Dr 1100 **316.25** / Cr 4000
  **275.00** / Cr 2100 **41.25**, the same as any invoice.
- **QT4** Declining QU-0002 closes it; accepting it is then refused ("already
  declined"), and so is declining QU-0001 once accepted.
- **QT5** Expired: a finalised quote expiring 31 Jul 2026 shows as expired on
  1 Aug 2026 but not on 31 Jul; accepted or declined quotes, drafts and
  quotes without an expiry date never do.
- **QT6** Copying QU-0001 (quote date 15 Jul, expiry 14 Aug, 30 days) to
  1 Sep 2026 makes a new draft dated **1 Sep 2026** expiring **1 Oct
  2026**, with the same customer, lines and total **316.25**, no number, and
  "copied from" QU-0001. A copy is checked like a new quote: once Koru Cafe
  is archived, copying QU-0001 again is refused.
- **QT7** The draft invoice made by accepting QU-0001 can't be deleted (so
  the quote keeps its invoice); it can be edited or approved and voided.
- **QT8** Refused: accepting or declining a draft, finalising twice, a quote
  with no lines, an expiry date before the quote date. A viewer can see and
  print quotes but not save them.

### Online acceptance by signing (QT9-QT11, following common practice, not yet reviewed)

Following the usual online quotes: the customer accepts (or declines) online,
the quote shows as accepted, and the invoice is made from it afterwards.
Tohyee's online acceptance is an electronic signature (docs/E-SIGNATURES.md). Same setup as QT1-QT8; the customer's
person is Aroha Ngata (aroha@koru-cafe.test, made up).

- **QT9** QU-0001 (total **316.25**) is sent to Aroha to accept. The
  request keeps the quote's PDF exactly as printed, and its SHA-256. Aroha
  opens the link, enters the code emailed to her, opens the PDF, ticks "I
  agree to sign electronically" and types her name. The quote becomes
  **accepted**, by aroha@koru-cafe.test (signed online), with **no
  invoice or sales order yet**. **No journal** is posted. The signed copy
  (the quote's pages, a signature page and a certificate) is kept with the
  request.
- **QT10** Making the invoice from it, dated 22 Jul 2026, makes a draft
  invoice to Koru Cafe dated **22 Jul 2026**, due **20 Aug 2026** (terms),
  reference **QU-0001**, total **316.25**, linked both ways; the same key
  again returns the same invoice, and a second invoice or a sales order is
  refused ("already accepted, and its invoice is made"). Approving it posts
  INV-0001: Dr 1100 **316.25** / Cr 4000 **275.00** / Cr 2100 **41.25**,
  as in QT3. Another quote accepted by signing can instead become a draft
  sales order (SO9).
- **QT11** Aroha declines on the link with the reason "We went with a
  different design.": the quote is **declined** and can't be accepted; the
  sender is emailed the reason. A quote out for signing that's accepted or
  declined in Tohyee voids its request ("The quote was accepted in
  Tohyee."), so the link stops working; a quote has one open request at a
  time.

### Not supported yet (refused rather than guessed)

- Quote templates or themes.
- Making a job from a quote (accepted quotes become invoices or sales
  orders).
- Accepting part of a quote, or invoicing a quote in stages (deposits,
  progress invoicing): accepting makes one invoice for the whole quote.
- Linking a quote to a CRM opportunity. A won opportunity still makes its
  own invoice (CRM5).
- (Foreign-currency quotes are built: MC25.)

## Sales orders (examples not yet approved by the owner)

Written from the usual sales orders, as the owner asked (ERP software where it has an
answer, otherwise other accounting software; other accounting software has no sales orders). The owner hasn't approved
them yet. Stage 1 is the order and invoicing from it; stock isn't reserved
and there are no deliveries yet. ERP software help pages followed (the agent's
sandbox can't open so they were read through web search
summaries of the pages):

- "Sales Orders" (chapter_N1215966) and "Creating Sales Orders": a sales
  order is a customer's order of items; it posts nothing to the general
  ledger until it's billed (and fulfilled).
- "Viewing the Status of Sales Orders" (section_N1220604): Pending
  Approval, Pending Fulfillment, Partially Fulfilled, Pending
  Billing/Partially Fulfilled, Pending Billing, Billed, Closed, Cancelled.
- "Billing or Invoicing a Sales Order" (section_N1240951), "Invoicing Sales
  Orders" (section_N1219162) and "Invoicing Individual Line Items"
  (article_0518111425): the invoice is made from the order, carries its
  lines, can be for part of the order, and the order keeps the quantity
  billed per line.
- "Closing a Sales Order" (section_4698204292) and "Closing Line Items on
  Sales Orders" (section_N1220357): closing stops anything more being
  billed (or fulfilled) on lines not yet done.
- "Converting an Estimate to a Sales Order" (section_N1073352): an
  estimate (quote) becomes a sales order carrying its lines.
- "Currency on Customer Transactions": a transaction made from another
  keeps the original's currency (also cited for MC25).

A sales order goes to a **customer** and has the same lines as an invoice
or quote (items, units, price levels, tracking, custom fields, salesperson,
tax exclusive, inclusive or no tax) with the same line rules and maths
(I1-I6). It has an **order date**, an optional **expected date** (not
before the order date), a reference and a memo. A sales order **posts
nothing** to the ledger and doesn't change stock or GST. It's in the
customer's currency (MC1) with no exchange rate; each invoice gets its own
rate (MC25).

- A **draft** can be edited and deleted.
- **Approving** checks it again as an invoice would be checked (an active
  customer, accounts, tax codes, items, required tracking and custom
  fields), gives it the next number (`SO-0001`, `SO-0002`, ...) from its own
  counter, with no gaps, and **locks** it: the database refuses changing an
  approved order or its lines, or deleting it. Following common practice, a draft
  is "pending approval" and isn't billable.
- **Invoice** makes a **draft invoice** to the same customer for what's left
  on each line (ordered less what's on invoices that aren't voided, drafts
  included), or less if the person reduces a quantity (zero leaves the line
  off). It carries the line's description, price, account, tax code, item,
  unit, tracking and custom fields, and the order's salesperson, custom
  fields and reference (or its number). It's dated the day chosen and due
  on the date given or else the customer's payment terms. Each invoice line
  points back to its order line and the invoice to its order. The draft is
  then edited and approved like any invoice; **cost of sales is still
  posted when the invoice is approved** (ST1), since there are no
  deliveries yet.
- **Invoiced** is worked out from the linked invoices, never stored or
  typed: per line, what's on **approved** invoices is invoiced and what's on
  **draft** invoices is shown separately. Voiding an invoice, or deleting a
  draft, gives its quantities back.
- A linked invoice line keeps its order line's **item and unit**, the
  invoice keeps its **customer**, and the invoices that aren't voided never
  add up to **more than was ordered** on a line (anything extra goes on a
  line of its own). The database refuses all three too.
- **Status** is worked out, following common practice: **draft** (ERP software's
  Pending Approval), **pending billing** (approved, nothing invoiced),
  **partly billed** (some invoiced; ERP software's "Partially Fulfilled" family
  needs deliveries, which stage 1 hasn't got), **billed** (approved
  invoices cover every line), **closed** and **cancelled**. Only closed and
  cancelled are stored, as they're decisions, not figures.
- **Closing** an approved order means nothing more will be invoiced. It's
  refused once billed (nothing left), and while it has draft invoices
  (approve or delete them first). Voiding an invoice of a closed order is
  still allowed; the order stays closed.
- **Cancelling** an approved order is allowed only while it has no invoices
  other than voided ones (drafts count). Drafts are deleted, not cancelled;
  a closed order can't be cancelled.
- A finalised quote can be **accepted as a sales order** instead of as an
  invoice (ERP software's estimate to sales order): a draft order to the same
  customer, dated the day chosen, with the quote's lines, custom fields,
  salesperson and reference (or its number). The quote is accepted and the
  two point to each other; the draft order can't be deleted (as QT7).

Setup (GST 15%): organisation Glenmore with Advanced features on; customer
**Koru Cafe** with payment terms "20th of the following month"; item
**WIDGET** "Widget" (stock, sale price **12.00** to 4000, purchase price
5.00 to 1400, GST) with 20 bought on 1 Jul 2026 at **5.00** (100.00) on an
approved bill; item **GIFTBOX** "Gift box" (non-stock, sale price **4.00**
to 4000, GST).

- **SO1** A draft sales order to Koru Cafe dated 1 Aug 2026, expected
  15 Aug 2026, reference **KC-PO-77**, memo "Deliver to the Octagon shop",
  tax exclusive, with lines of only WIDGET x 10 and GIFTBOX x 50, is filled
  in as "Widget" 10 x **12.00** to 4000 (120.00) and "Gift box" 50 x
  **4.00** to 4000 (200.00): net **320.00**, GST **48.00**, total
  **368.00**. It has no number, posts no journal, and stock is still 20
  Widgets worth 100.00. An expected date before the order date is refused.
- **SO2** Approving SO1 makes it **SO-0001**, **pending billing**, with 0
  invoiced and 10 and 50 left; editing or deleting it is refused (and the
  database refuses changing it or its lines). Still no journal, stock is
  still 20 worth 100.00, and the GST return for August 2026 is unchanged
  (nothing). A second draft to a customer that has since been archived is
  refused on approval and stays a draft; the next order approved is
  **SO-0002** (no gap).
- **SO3** Invoicing SO-0001 on 5 Aug 2026 makes a draft invoice to Koru
  Cafe dated **5 Aug 2026**, due **20 Sep 2026** (terms), reference
  **KC-PO-77**, with 10 Widget @ 12.00 and 50 Gift box @ 4.00, total
  **368.00**, from SO-0001, each line linked to its order line. SO-0001
  shows 10 and 50 on draft invoices, 0 invoiced, nothing left, and is still
  **pending billing**; invoicing it again is refused ("nothing left to
  invoice"). The same request retried with the same key returns the same
  invoice. Approving it posts INV-0001: Dr 1100 **368.00** / Cr 4000
  **320.00** / Cr 2100 **48.00** and cost of sales Dr 5000 **50.00** / Cr
  1400 **50.00** (10 Widgets at 5.00), leaving 10 Widgets worth 50.00.
  SO-0001 then shows 10 and 50 invoiced and is **billed**.
- **SO4** A part invoice: invoicing SO-0001 on 5 Aug 2026 for 6 Widgets and
  20 Gift boxes makes a draft with Widget 72.00 and Gift box 80.00: net
  **152.00**, GST **22.80**, total **174.80**. Approved, it posts Dr 1100
  **174.80** / Cr 4000 **152.00** / Cr 2100 **22.80** and Dr 5000 **30.00**
  / Cr 1400 **30.00**. SO-0001 shows 6 of 10 and 20 of 50 invoiced, 4 and
  30 left, and is **partly billed**. Invoicing it again on 20 Aug 2026
  makes a draft for the rest, 4 Widgets (48.00) and 30 Gift boxes (120.00):
  net **168.00**, GST **25.20**, total **193.20**, due 20 Sep 2026. Once
  that's approved SO-0001 is **billed** (174.80 + 193.20 = 368.00).
- **SO5** Voiding the second invoice of SO4 (193.20) on 21 Aug 2026 gives
  its 4 and 30 back: SO-0001 is **partly billed** again with 4 and 30 left,
  and invoicing again makes a new draft for them. Deleting that draft gives
  them back too (still 4 and 30 left).
- **SO6** Over-invoicing is refused. Asking the Invoice action for 5
  Widgets when 4 are left is refused ("only 4 left to invoice"). On SO3's
  draft invoice, 11 Widgets is refused (only 10 were ordered); on SO4's
  second draft, 5 Widgets is refused ("6 of it is on other invoices, so at
  most 4 can be invoiced here"). Changing a linked line's item, changing
  the invoice's customer, and an invoice line naming an order line on an
  invoice that wasn't made from that order are all refused (the database
  refuses them too). Two changes at the same moment that each fit but
  together go over take turns, and the second is refused, in the database
  as well. A line of its own, "Freight" 15.00 to 4000, can be
  added to the invoice, and a linked line's price can be changed to 11.50
  (the invoice posts 11.50; the order keeps 12.00, since invoiced counts
  quantities).
- **SO7** Closing: after SO4's first invoice is approved (6 and 20
  invoiced), closing SO-0001 makes it **closed**, still showing 4 and 30
  not invoiced; invoicing it is then refused, and so is cancelling it.
  Voiding that invoice is still allowed and SO-0001 stays **closed** (now 0
  invoiced). Closing is refused for a draft, for an order with a draft
  invoice (the database refuses too), and for a billed order.
- **SO8** Cancelling: an approved order with no invoices is **cancelled**
  and can't then be invoiced or closed. A draft can't be cancelled (it's
  deleted instead). An order with a draft invoice can't be cancelled
  (refused, and the database refuses too); after the draft is deleted it
  can. An order with an approved invoice can't be cancelled; once that
  invoice is voided it can.
- **SO9** From a quote: QU-0001 (QT1: 2 x Pendant pendant at 120.00 and
  1 x Engraving at 35.00, total **316.25**) accepted as a sales order on
  16 Jul 2026 makes a draft sales order to Koru Cafe dated **16 Jul 2026**,
  reference **QU-0001**, with the same two lines and total **316.25**. The
  quote is accepted and points to the order; the order points back to
  QU-0001. Accepting it again (as an order or an invoice) is refused
  ("already accepted"), the same request retried with the same key returns
  the same order, and the draft order can't be deleted. Accepting a draft
  quote as an order is refused. Approved as SO-0001 and invoiced on 20 Jul
  2026, the draft invoice has reference QU-0001 and total **316.25**.
- **SO10** Foreign currency: Acme Inc (USD). A sales order dated 1 Aug 2026
  for 3 x "Consulting day" at **USD 100.00** to 4000, tax code ZERO, total
  **USD 300.00**, approved as SO-0001, has no exchange rate and posts
  nothing. Invoicing 2 of them on 10 Aug 2026 at a typed rate of **1.65**
  makes a USD draft invoice of **USD 200.00** (NZD **330.00**); approved, it
  posts Dr 1100 **330.00** / Cr 4000 **330.00**. SO-0001 is **partly
  billed** with 1 left. Invoicing the rest on 20 Aug 2026 at **1.60** makes
  **USD 100.00** (NZD **160.00**); once approved SO-0001 is **billed**.
  Acme's currency can't then be changed (the order counts, like a quote).
- **SO11** Period locks: with the lock date 31 Jul 2026, a sales order
  dated 20 Jul 2026 can still be saved and approved (it posts nothing), and
  invoicing it on 25 Jul 2026 makes a draft, but approving that invoice is
  refused because 25 Jul 2026 is locked. With the draft deleted, invoicing
  on 3 Aug 2026 and approving works, and the order is **billed**.
- **SO12** Saving, approving, invoicing, closing and cancelling each return
  the original when retried with the same key, and are refused (409) with
  the same key and different content. A sales order with no lines is
  refused. The list filters by status (draft, pending billing, partly
  billed, billed, closed, cancelled). A viewer can list and open sales
  orders and see their invoices but not save, approve, close, cancel or
  invoice them.

### Not supported yet (refused rather than guessed)

- Reserving stock (committed quantities), deliveries (fulfilment), and
  moving cost of sales to delivery: later stages. Until then cost of sales
  is posted when the invoice is approved.
- Making sales orders from won CRM opportunities, and Shopify orders.
- **Line discounts**: invoices and quotes have no discount field (price
  levels give customer prices instead), so neither do sales orders.
- Editing an approved order, closing single lines, and reopening a closed
  order.
- Invoicing more than was ordered on a line (put the extra on a line of its
  own); cancelling an order with invoices that aren't voided; closing an
  order with draft invoices.
- Credit notes don't give quantity back to the order; only voiding the
  invoice (or deleting a draft) does.
- Printing and emailing sales orders, deposits against an order, credit
  limit holds, and accepting part of a quote as an order.
- Notes and files on sales orders.

### Questions for the owner (sales orders), decided

The questions asked, and their answers, are kept below.

1. Should accepting a quote make a sales order by default now (ERP software's
   estimate to sales order), with "accept as invoice" kept for quick sales?
2. Line discounts: add a discount (percent or amount) to invoice, quote and
   sales order lines together, or keep price levels only?
3. Closing: should closing be per line (as is common practice) and should a
   closed order be reopenable? Should voiding an invoice of a closed order
   reopen it?
4. Should approved orders be editable (ERP software allows it; Tohyee locks
   them like purchase orders), and if so what may change once invoiced?
5. Should a credit note made from an order's invoice give the quantity back
   to the order (ERP software uses return authorisations for that)?
6. Status names: "partly billed" stands in for ERP software's "Pending
   Billing/Partially Fulfilled" until deliveries exist. Keep "billed" or say
   "invoiced"?

## Purchase orders (examples not yet approved by the owner)

Written overnight from common practice for purchase orders (draft, approve, copy to bill,
billed) and ERP software's billing of purchase orders in parts; the owner hasn't
approved them yet. A purchase order goes to a **supplier** and has the same
lines as a bill (items, units, tracking, custom fields, tax exclusive,
inclusive or no tax) with the same line rules and maths (B1-B4): picking an
item fills the supplier's price (IT6), stock items go to the inventory
account (ST1). It also has an optional **delivery date**, **delivery
address** and **delivery instructions**, and a reference. Purchase orders
**post nothing** to the ledger.

- A **draft** can be edited and deleted.
- **Approving** checks it again as a bill would be checked (an active
  supplier, accounts, tax codes, items, required tracking and custom
  fields), gives it the next number (`PO-0001`, `PO-0002`, ...) from its own
  counter, with no gaps, and **locks** it: the database refuses changing an
  approved purchase order or its lines, or deleting it.
- **Copy to bill** makes a **draft bill** from the same supplier with what's
  left to bill on each line (ordered less what's on bills that aren't
  voided, drafts included), carrying the line's description, price,
  account, tax code, item, unit, tracking and custom fields. Each bill line
  points back to its purchase order line and the bill to its purchase
  order. The supplier's invoice number is typed; the due date is typed or,
  left blank, comes from the supplier's payment terms (SPT4). The draft bill can then
  be edited like any bill (fewer items delivered, a different price), and
  approving it posts the bill's journal as usual. **Stock comes in on the
  bill** (ST1); there's no separate goods received step.
- **Billed** is worked out from the linked bills, never stored or typed:
  per line, what's on **approved** bills is billed and what's on **draft**
  bills is shown separately. A purchase order is **billed** once approved
  bills cover every line. Voiding a bill, or deleting a draft one, puts its
  quantities back.
- A linked bill line keeps its purchase order line's **item and unit**, the
  bill keeps its **supplier**, and the bills that aren't voided never add
  up to **more than was ordered** on a line (anything extra goes on a line
  of its own). The database refuses all three too.
- **Cancelling** an approved purchase order is allowed only while it has no
  bills other than voided ones; it's then closed. Drafts are deleted, not
  cancelled.
- Printing is "Print or save as PDF", like quotes.

Setup (GST 15%): organisation Glenmore, postal address "PO Box 5, Dunedin";
supplier **Paw Supplies**, address "4 Wharf St, Port Chalmers"; item
**WIDGET** (stock, purchase price **5.00**, account 1400, GST) and item
**GIFTBOX** "Gift box" (non-stock, purchase price **2.00**, account 5100,
GST). No locations.

- **PO1** A draft purchase order to Paw Supplies dated 1 Jul 2026, delivery
  date 10 Jul 2026 to "12 Stuart St, Dunedin 9016", tax exclusive, with
  lines of only WIDGET x 10 and GIFTBOX x 100, is filled in as "Widget" 10 x
  **5.00** to 1400 (50.00) and "Gift box" 100 x **2.00** to 5100 (200.00):
  net **250.00**, GST **37.50**, total **287.50**. No journal is posted and
  it has no number. A delivery date before the order date is refused. With
  Advanced reporting on and Paw's own price of 4.80 for WIDGET (IT6), WIDGET
  fills at **4.80**.
- **PO2** Approving PO1 makes it **PO-0001**; editing it is refused (and the
  database refuses changing it or its lines), and so is deleting it. Still
  no journal. A second draft to a supplier that has since been archived is
  refused on approval and stays a draft; the next one approved is
  **PO-0002** (no gap).
- **PO3** Copying PO-0001 to a bill dated 12 Jul 2026, due 20 Aug 2026,
  supplier invoice **PS-101**, makes a draft bill from Paw Supplies with 10
  Widget @ 5.00 to 1400 and 100 Gift box @ 2.00 to 5100, total **287.50**,
  from PO-0001, each line linked to its purchase order line. PO-0001 shows
  10 and 100 on draft bills, 0 billed, nothing left, and is still
  **approved**; copying it again is refused ("already on bills"). The same
  copy retried with the same key returns the same bill. Approving the bill
  posts Dr 1400 **50.00** / Dr 5100 **200.00** / Dr 2100 **37.50** / Cr
  2000 **287.50** and brings in 10 Widgets worth 50.00 (ST1); PO-0001 then
  shows 10 and 100 billed and is **billed**.
- **PO4** Billing in parts: PO-0001 copied to bill PS-201, edited to 6
  Widgets and 40 Gift boxes (a part delivery) and approved, posts Dr 1400
  **30.00** / Dr 5100 **80.00** / Dr 2100 **16.50** / Cr 2000 **126.50**.
  PO-0001 shows 6 of 10 and 40 of 100 billed, 4 and 60 left, and is still
  approved. Copying again (PS-202) makes a draft with 4 Widgets (20.00) and
  60 Gift boxes (120.00): net **140.00**, GST **21.00**, total **161.00**.
  Once that's approved PO-0001 is **billed** (126.50 + 161.00 = 287.50).
- **PO5** Voiding PS-202 (after PO4) puts its 4 and 60 back: PO-0001 is
  approved again with 4 and 60 left, and copying again makes a new draft
  for them. Deleting that draft puts them back too.
- **PO6** On PS-201's draft, 11 Widgets is refused (only 10 were ordered);
  on PS-202's draft after PS-201 was approved with 6, 5 Widgets is refused
  ("at most 4"). Changing a linked line's item, changing the bill's
  supplier, and a bill line naming a purchase order line on a bill that
  wasn't copied from that purchase order are all refused (the database
  refuses them too). A line of its own, Freight 15.00 to 6010, can be
  added to the bill, and a linked line's price can be changed to 5.20 (the
  bill posts 5.20; the purchase order keeps 5.00, since billed counts
  quantities).
- **PO7** Cancelling: an approved purchase order with no bills is
  cancelled and can't then be copied to a bill. A draft can't be cancelled
  (it's deleted instead). A purchase order with a draft bill can't be
  cancelled (refused, and the database refuses too); after the draft bill
  is deleted it can.
- **PO8** Printing PO-0001: headed **Purchase order**, order number
  PO-0001, order date 1 Jul 2026, delivery date 10 Jul 2026, "Deliver to 12
  Stuart St, Dunedin 9016", Paw Supplies and its address, Glenmore and PO
  Box 5, the two lines, subtotal **250.00**, GST **37.50**, total
  **287.50**, and no GST number or payment details (it isn't a tax
  document). A draft prints **Draft purchase order** with no number; a
  cancelled one **Cancelled purchase order**. A viewer can print it.
  Printing never posts a journal.
- **PO10 Closing the rest** (other accounting software's "mark as billed", ERP software's close). After PO4's PS-201 is approved (6 of 10 Widgets and 40
  of 100 Gift boxes billed), the supplier says the rest won't come.
  Closing PO-0001 makes it **closed**: 6 and 40 billed, nothing left to
  bill (the 4 and 60 are no longer on order), and copying it to a bill is
  refused. No journal is posted. Refused: closing a draft, a cancelled or a
  fully billed purchase order, and closing while a draft bill from it
  exists (delete or approve the draft first). Voiding PS-201 afterwards is
  allowed (its 6 and 40 go back to unbilled) and the purchase order stays
  closed. Retried with the same key, closing returns the same purchase
  order.
- **PO9** Saving, approving, copying to a bill and cancelling each return
  the original when retried with the same key, and are refused (409) with
  the same key and different content. A viewer can list and open purchase
  orders but not save them. Across PO1-PO8 the only journals are the
  bills'.

### Not supported yet (refused rather than guessed)

- Emailing purchase orders (so no "sent" status), and other accounting software's separate
  "awaiting approval" step: a bookkeeper saves and approves.
- Changing an approved purchase order (other accounting software allows editing): cancel it, if
  it has no bills, and make a new one.
- Closing a part-billed purchase order when the rest will never come (other accounting software's
  "mark as billed"): it stays approved with what's left shown. Billing more
  than was ordered on a line (put the extra on a line of its own).
- Receiving goods without a bill (goods received notes, ERP software's item
  receipts): stock comes in when the bill is approved (ST1).
- Copying a purchase order to a new purchase order, making one from a sales
  invoice or quote. (Foreign-currency purchase orders are built: MC28.)

### Questions for the owner (purchase orders), decided

The questions asked, and their answers, are kept below.

- A part-billed purchase order whose rest will never arrive stays
  "approved" with what's left showing. Should there be a way to close it
  (other accounting software's "mark as billed"), and should that be allowed only when nothing is
  on a draft bill?
- Should approved purchase orders be editable (other accounting software allows it) as long as
  nothing has been billed, rather than cancel and make a new one?
- Should a bill be allowed to take more than was ordered on a purchase order
  line (the supplier sent extra), or is a separate line right, as built?
- New purchase orders start with the organisation's postal address as the
  delivery address. Would a separate "delivery address" setting (a shop or
  warehouse) be better?
