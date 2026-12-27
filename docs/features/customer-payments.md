# Features: Customer payments, overpayments and paying online

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Customer payments** against one approved sales invoice at a time:
  recording a payment posts Dr the bank account / Cr accounts receivable on
  the payment date, and voiding it posts the exact reversal on the void date.
  An invoice's amount due and paid status (unpaid, part paid, paid) are worked
  out from its active payments, and the invoice list can show just the
  invoices awaiting payment. An invoice with active payments can't be voided.
  Period locks apply; recording and voiding are idempotent. See examples
  CP1-CP8.
- **Payments for several invoices** ("Receive a payment" under Sales): one
  payment from a customer, with the amount typed for each of their invoices,
  posts one journal with one bank line for the whole amount and one accounts
  receivable line per invoice, so it matches one bank statement line. Anything
  more than the amounts typed is kept as an overpayment, but only when every
  invoice is paid in full. It's voided only as a whole (one reversal), not one
  invoice at a time. See examples MP1-MP10.
- **Customer overpayments**: a payment of more than the amount due pays the
  invoice and keeps the rest as an overpayment, credit for the customer in
  accounts receivable (one journal for the whole payment, no GST on the
  overpayment). It's applied to the customer's other invoices in one
  all-or-nothing command (no journal) or refunded from a bank account, and
  applications can be removed and refunds voided. A payment whose overpayment
  is used can't be voided. A payment for an invoice that's already paid (the
  customer paid twice) is all credit, after a confirmation on screen. Sales >
  Overpayments lists them all (or those with credit left, with the total
  left), each linking to its page. See examples OP1-OP11.
- **Pay now with Stripe** (Settings, Online payments; PN1-PN12, tenant migration 0098), as is common's: approved invoices with
  something due get a Stripe payment link in their email and PDF (and Copy
  payment link on the invoice), for the amount due in the invoice's
  currency, through the organisation's own Stripe connection. Every 15
  minutes (and with Check now) Tohyee records paid links as customer
  payments into the Stripe bank account, where the Stripe feed's charge
  line matches them and fees arrive as their own lines. A link is replaced
  when the amount due changes; paying twice becomes an overpayment; a
  payment Tohyee can't record (a voided invoice, no linked balance) waits as
  a notice. An invoice can leave Pay now off. No surcharges, saved cards,
  webhooks or refunds from Tohyee. **Pay with PayPal** (PPN1-PPN10, tenant migration 0099) works the same way through the
  organisation's PayPal connection: Tohyee makes a copy of the invoice in
  its PayPal account (one line for the amount due; PayPal doesn't email the
  customer), links to PayPal's page, and records PayPal payments into the
  PayPal bank account for the invoice's currency. Only invoices in a
  currency whose PayPal balance is linked offer it.
- **Direct debit with GoCardless** (Settings, Online payments; GC1-GC13, tenant migrations 0113 and 0351): an admin connects the
  organisation's own GoCardless account with an access token and chooses
  a clearing bank account, the payout bank account and a fees account. A
  contact gets a link to GoCardless's page to sign a BECS NZ authority.
  Then every approved NZD invoice for that customer is collected on its due
  date unless ticked "don't collect this one"; confirmed collections are
  recorded as payments into the clearing account, failures are voided and
  shown on the invoice and in the top bar with "Try again" (no automatic
  retry), and payouts are posted with their fees (without GST). One
  cancelled in GoCardless isn't asked for again until "Try again" (GC11),
  and a revoked token can be replaced without disconnecting (GC12). Tested
  against a pretend GoCardless only.
