# Features: not built yet, and what comes next

Part of the [feature scope](../FEATURES.md).

## Not built yet, on purpose

These only arrive as working features. A screen that just records a status
someone types in (for example "backup completed") without doing the work
isn't acceptable, because people would trust it:

- switching people over to a restored copy (restores make a new
  organisation; moving people or retiring the original is done by hand)
- update runs and recovery incidents
- export jobs and downloads
- job executions
- AI suggestions
- import staging (other than bank statements and the one-file-at-a-time
  import checks, which save nothing), and importing transactions from before
  a conversion date
- automatic statement files from zipped files, Tohyee's own email addresses
  (there's no relay), checking a file's account number, or moving or
  deleting files after reading them
- bank feeds from providers other than Akahu, SimpleFIN, Stripe, PayPal and
  Wise, Akahu feeds for foreign-currency accounts (Akahu's transactions
  don't say their currency),
  an adjustment when splitting one posted transaction across several
  statement lines, and old Excel (.xls) files
- on foreign-currency documents (MC11): the reverse charge on imported
  services, supplier overpayments, payments through a bank account in a third currency (as
  ERP software, MC30), chargeable expenses on foreign-currency projects and
  projects in currencies without cents (MC70), approving repeating ones
  automatically without a rate from the exchange rates list, and sales on the
  payments GST basis; automatic exchange rates from anywhere but the ECB
  (an RBNZ or IRD set comes in as an uploaded file); also paying NZD
  documents from a foreign-currency statement line, standard-rated GST on
  foreign-currency spend and receive money, adjustments on foreign-currency
  lines, and transfers between two foreign-currency accounts
- GST: deferred-payment supplies of $225,000 or more on the payments basis
  (section 19D), checking payments-basis eligibility, and bad debt write-offs
- amending a filed GST return, imported goods (Customs GST), GST rates other
  than 15%, recording the GST payment or refund to IRD, and filing to IRD
  electronically
- an import or reverse-charge tax code (imported services under the
  reverse charge, EX16-EX25), and a default purchase tax code on expense
  claims (their suppliers aren't contacts), cash coding and bank rules
- sales platforms: Stripe sales (Square left out by the owner),
  WooCommerce product and customer sync and surcharges, Shopify chargeback holds, customers' addresses and companies,
  stock levels, and anything written back to the store
- stock "recomputation" (transfers between locations are built; editing or
  voiding a transfer, and transfers in transit, aren't)
- on sales orders (SO1-SO12, stage 1): reserving stock (committed
  quantities), deliveries and moving cost of sales to delivery (orders from won CRM opportunities, and from Shopify, SPC11, are built), line discounts, editing an
  approved order, closing single lines or reopening a closed order, credit
  notes giving quantities back, and printing or emailing orders

## Next, in rough order

- Reports (from the 4 Nov 2026 review): cash basis for the profit and loss
  and balance sheet, and management report packs (several reports, a cover
  and commentary as one PDF), as is common has. Not built yet.



0. Income tax, next stages: Wilfred's review of the worked examples
   (ITX1-ITX66) and the "paid towards" rule for a late-filed return (ITX6).

1. Supplier overpayments and prepayments (once the owner has decided how GST works
   on them).
2. Backdated stock movements with proper re-costing.
3. Stock depth: bins, lots and serial
   numbers, variants, assemblies, stock takes (the item list, locations and
   kits are built).
4. NZ payroll: IRD's employee details file, and
   the Employment Leave Act 2026 from 6 Aug 2028 once MBIE's guidance is
   out (employee records, IRD rates and calculations, pay items, pay runs,
   paying wages and IRD, bank files, payslips, the payday filing file,
   timesheets, payroll reports, Holidays Act leave and posting the leave
   liability are built).
5. The rest of foreign-currency documents (MC11): sales on the payments
   basis, and chargeable expenses on foreign-currency projects.
   Foreign-currency bank accounts, invoices, bills, credit notes, payments,
   overpayments, refunds, batch payments, quotes, repeating documents,
   purchase orders, stock, projects, CRM opportunities, standard-rated GST
   on documents and the exchange rates list are built (MC1-MC29,
   MC46-MC53, MC61-MC70, MC71-MC83), with
   rounding on its own account and revaluation per open document
   (MC31-MC43); a bank account in a third currency stays refused, as in
   ERP software (MC30).
