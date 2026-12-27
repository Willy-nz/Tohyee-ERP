# Features: Sales invoices

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Sales invoices** in the base currency (or the customer's currency, MC1-MC13): drafts that can be edited and
  deleted, tax-exclusive, tax-inclusive or no-tax amounts, GST worked out and
  rounded per line, approval that numbers the invoice (`INV-0001`, with no
  gaps) and posts its journal on the invoice date, and voiding that posts the
  exact reversal on the void date. Period locks apply to both; approving and
  voiding are idempotent. See examples I1-I9. A line can be free (price
  0.00, shown on the invoice) or negative (a discount or trade-in) as long
  as the total is above zero; for less, use a credit note (ZN1-ZN4, following common practice, not yet reviewed). Bills, purchase orders and repeating bills
  take free and negative lines too, except for stock items (ZN5-ZN8).
- **Late fees** (Sales; LATE1-LATE12, following common practice, not yet
  reviewed): an option an admin turns on, after checking their terms of
  trade. A flat fee (once per overdue invoice, GST like the sale) and simple
  daily interest (exempt), after days of grace and over a minimum, each
  overdue invoice charged on a new invoice of its own. Shown first, made
  when someone presses the button or by itself on the 1st of each month;
  drafts or approved, as chosen. Customers can be left out.
- **Repeating invoices** (Sales; RI1-RI10, not yet approved): a template
  with invoice lines, every N weeks or months from a start date to an
  optional end date, due by payment terms or N days, and each invoice saved
  as a draft or approved. A background job (hourly, and "Run now") makes each
  date's invoice once, catching up missed dates in order; the database key
  on (template, date) means two runs never make two. A refused approval
  (locked period, credit limit, required field) leaves the draft with the
  reason in the template's history. Pause, resume (paused dates are
  skipped) and end.
- **Price changes on repeating invoices** (Sales; RP1-RP8, not yet approved): a percentage up or down, or a fixed price for
  one item, across chosen templates, with a minimum increase and rounding
  to 50c, $1, $5 or $10, from a date. A preview shows every line and
  invoice total first. Templates whose next invoice is on or after the date
  change straight away; others change just before their first invoice on
  or after it. Lines edited since are left alone, and undo puts back old
  prices on lines still at the new ones. Nothing posts.
- **Printed invoices, credit notes and quotes** (PD1-PD8, not yet
  approved): "Print or save as PDF" with the browser's print, showing the
  organisation's name, address and GST number (set in Settings), the
  customer and billing address, the lines with GST, the totals, and on
  approved invoices what's paid, what's due and how to pay. Approved invoices
  from a GST-registered organisation print as **Tax invoice**; drafts, voided
  invoices and quotes say so. The screen warns when a tax invoice over $1,000
  has no customer address, or GST is charged with no GST number in Settings.
  Emailed as a PDF (below).
