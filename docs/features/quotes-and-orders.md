# Features: Quotes, sales orders and purchase orders

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Quotes** (Sales; QT1-QT8, not yet approved by the owner): drafts with the
  same lines as an invoice and an optional expiry date and terms; finalising
  numbers them (`QU-0001`, no gaps) and locks them (the database refuses
  changes); accepting makes a draft invoice with the same lines, due by the
  customer's payment terms or a date given, linked both ways; declining
  closes it; a finalised quote past its expiry date shows as expired;
  copying makes a new draft. Quotes post nothing. A quote shows **Sent**
  only once an email of it has been accepted by the email server (below); its
  status doesn't change. A finalised quote can instead be **accepted as a
  sales order** (SO9).
- **Online acceptance of quotes** (QT9-QT11, following common practice, not yet reviewed): a finalised quote's PDF is sent for the
  customer to sign. They open a one-time link, enter a code emailed to them,
  read the quote and sign (typed or drawn) or decline with a reason. Signing
  accepts the quote with no invoice yet; the invoice or a sales order is made
  from it afterwards. Accepting or declining in Tohyee voids the request.
- **Sales orders, stage 1** (Sales; SO1-SO12, not yet approved by the owner),
  following the usual sales orders: drafts to a customer with the same
  lines as an invoice (items, units, price levels, tracking, custom fields,
  salesperson), an order date, an optional expected date, a reference and a
  memo; made by hand or by accepting a quote. Approving numbers them
  (`SO-0001`, no gaps) and locks them (the database refuses changes). They
  post nothing and don't change stock or GST. **Invoice** makes a draft
  invoice for what's left on each line, or less for a part invoice, each
  line linked back to its order line. What's invoiced per line is worked out
  from approved linked invoices (draft ones shown separately), never typed;
  voiding an invoice or deleting a draft gives its quantities back. Linked
  invoice lines keep their item and unit, the invoice keeps its customer,
  and invoices can't add up to more than was ordered on a line (the
  database refuses too). The status (draft, pending billing, partly billed,
  billed, closed, cancelled) is worked out from those figures; an approved
  order can be **closed** (nothing more to invoice; not while it has draft
  invoices) or **cancelled** (only with no invoices other than voided
  ones). In the customer's currency with no rate; each invoice takes a rate
  for its own date (SO10). Cost of sales is still posted when the invoice is
  approved. Not yet: reserving stock, deliveries, line discounts, editing an
  approved order, closing single lines, printing or emailing orders, and CRM
  or Shopify orders.
- **Purchase orders** (Purchases; PO1-PO10, not yet approved by the owner; "Close the rest" of a part-billed one): drafts
  to a supplier with the same lines as a bill (items fill the supplier's
  price), a delivery date, address and instructions; approving numbers them
  (`PO-0001`, no gaps) and locks them (the database refuses changes). They
  post nothing. **Copy to bill** makes a draft bill with what's still to
  bill on each line, linked back line by line; a purchase order can be
  billed in parts, shows what's billed and on draft bills per line, and is
  **billed** once approved bills cover it, worked out from the bills
  (voiding or deleting a bill puts its quantities back). Linked bill lines
  keep their item, the bill keeps its supplier, and bills can't add up to
  more than was ordered (the database refuses too). An approved purchase
  order with no bills can be cancelled. Stock comes in on the bill (ST1).
  "Print or save as PDF" like quotes, or emailed as a PDF (below).
