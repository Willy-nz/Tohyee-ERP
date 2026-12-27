# Features: Multi-currency and exchange rates

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **FX revaluation** of foreign-currency asset and liability accounts, with
  carrying amounts and (where Tohyee has them) foreign balances taken from
  the ledger, and automatic next-day reversal; also the open
  foreign-currency invoices, bills, credit notes and overpayments on
  accounts receivable and payable, one currency at a time and, like
  ERP software, each document on its own at its own rate, listed on the
  revaluation (MC8, MC39-MC43). A revaluation can be **voided** (both its
  journals reversed); a transfer out of a foreign account dated before a
  revaluation's reversal is refused, as is revaluing an account again
  before its last revaluation is reversed (FXB12-FXB13).
- **Multi-currency invoices, bills, credit notes and payments** (built overnight 1 Oct 2026 following common practice, examples MC1-MC13 not yet approved by the owner): a contact has a currency (like the usual primary currency); its
  documents are in it at a rate for their date (from the exchange rates
  list, else the last rate used; changeable), each line converted to NZD on
  its own; accounts receivable
  and payable carry the foreign amount beside the NZD; payments are in the
  document's currency into or from a bank account in that currency or NZD, at
  their own rate, with the realised gain or loss on 7020; credit notes applied
  at another rate realise the difference; aged receivables and payables and
  customer statements show the document currency and NZD; overpayments,
  applying them, and refunds of overpayments, credit notes and supplier
  credit notes are in the document's currency at their own rate, realising
  the difference on 7020 (MC14-MC19); one payment can pay several of a
  contact's foreign documents at one rate, each with its own gain or loss
  (MC20-MC24); quotes, sales orders, repeating invoices and bills and purchase orders are
  in the contact's currency with no rate, and the invoice or bill made from
  them takes a rate for its own date (MC25-MC28; repeating ones are approved
  automatically only at a rate from the exchange rates list); stock items on foreign-currency documents are valued in NZD at
  the document's rate, and cost of sales is the NZD average (MC29); like
  ERP software, the cent or two left by rounding when a payment, credit or
  refund settles a foreign document goes to 7050 Rounding gains and losses,
  apart from the realised gain or loss on 7020 (MC31-MC38);
  projects and CRM opportunities for a customer in another currency are in
  it, and so are the invoices made from them (MC61-MC70).
  Any GST code, standard-rated included (built overnight 1 Oct 2026 following common practice and IRD, examples MC71-MC83 not yet approved by the owner):
  GST is worked out in the document's currency and each line's GST
  converted at the document's rate, posted to 2100 in NZD and never changed
  by payments or revaluations; the GST return and GST audit report count
  the NZD amounts, and bills on the payments or hybrid basis their NZD share
  at the bill's rate; the documents' screens show the NZD GST beside the NZD
  total.
- **Currency exchange rates list** (built overnight 1 Oct 2026 following the usual Currency Exchange Rates, examples MC46-MC53 not yet approved by the owner): Accounting › Exchange rates keeps rates for each foreign currency
  with the date each takes effect (NZD per 1 unit), added one at a time or
  pasted from a spreadsheet by bookkeepers, admins and owners, audited, and
  corrected by a newer entry or archiving (never changed or deleted). New
  foreign-currency invoices, bills, credit notes, payments, refunds, bank
  statement lines, accepted quotes and copied purchase orders start with the
  rate in effect on their date (else the last rate used); foreign repeating
  invoices and bills are approved automatically when the list has a rate for
  their date (else left as drafts saying why); FX revaluation suggests the
  list's closing rate. No automatic daily feed (a question for the owner).
- **Exchange rates from the European Central Bank** (FX1):
  turned on per organisation, each working day's ECB rates are added to the
  exchange rates list for the currencies in use; typed rates stay.
- **Rate source and uploaded rate sets** (FX2-FX9 approved by the owner 8 Oct 2026, tenant migration 0110): Accounting › Exchange
  rates chooses where rates come from: ECB (daily), uploaded rate sets, or
  typed only. A set is a CSV or Excel file of currency and rate for a
  period, named for its source (IRD's monthly averages, the Reserve Bank,
  a bank), quoted either way round and previewed before it's saved. While
  sets are the source, a document dated in a set's period takes its rate
  and a date outside every set asks for one. A set overlapping another
  replaces it with a reason. Changing the source while ECB or sets are in
  use asks for the reason Inland Revenue asks you to keep. Every rate in
  the list shows its source, and invoices, bills and credit notes record
  where their rate came from.
