# Worked examples: Customers, salespeople and statements

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

Tests for some of these examples (the rest are named beside each example):

- `tests/integration/salespeople.test.ts` (SR1-SR8)
- `tests/integration/customers.test.ts` (RC1-RC12)
- `tests/integration/customer-statements.test.ts` (CST1-CST5)
- `tests/unit/ageing.test.ts`: the pure ageing maths (AGP1, CST1)

## Salespeople (advanced features)

The owner asked (29 Sep 2026) for salespeople to work the way ERP software's
sales reps do
(marking a sales rep,
Sales by Sales Rep Summary).
ERP software's help doesn't say how every detail works, so where it's silent the
rules below are our choice. Like tracking categories, salespeople only show
while **Advanced (ERP) features** is on.

- A **salesperson** has a name (unique, ignoring case) and an optional
  email. Salespeople are archived, never deleted. (In ERP software they're
  employees ticked as sales reps; Tohyee has no employee records yet.)
- A **customer** can have a default salesperson. A **sales invoice** and a
  **sales credit note** each have one salesperson (or none). A new invoice
  or credit note gets the customer's default when none is sent; a credit
  note started from an invoice gets the invoice's salesperson. It can be
  changed while the document is a draft and is fixed once approved.
  Changing a customer's default doesn't change documents already saved.
- The salesperson never changes an amount, an account or a GST box. Team
  selling (splitting a sale between several salespeople) and commissions
  aren't built.
- An archived salesperson can't be chosen for a new document, and an
  archived default isn't applied; a draft that already has them keeps them
  and can be approved. With the setting off, documents keep their
  salesperson but can't be given a new one.
- **Sales by salesperson** (a report for a date range), one row per
  salesperson plus "Not set", amounts excluding GST: **Invoices** is how
  many invoices are dated in the range (approved, including ones voided
  later); **Sales** is those invoices' amounts excluding GST, less invoices
  voided in the range (on their void date); **Credit notes** is the same for
  sales credit notes; **Net sales** is Sales less Credit notes. Drafts never
  count. Each row opens to the documents behind it. The total net sales
  equals the income that invoices and credit notes posted in the range.

Setup: advanced features on; salespeople Aroha and Ben; customer Koru Ltd
with default salesperson Aroha; customer Rata Ltd with none; GST 15%.

- **SR1** A new invoice for Koru Ltd with no salesperson sent gets Aroha;
  one sent with Ben keeps Ben; one for Rata Ltd has none. A second
  salesperson called "aroha" is refused, and a salesperson can't be
  deleted.
- **SR2** Koru's invoice for 100.00 (tax exclusive) with Aroha posts
  Dr 1100 **115.00** / Cr 4000 **100.00** / Cr 2100 **15.00**, exactly as
  without a salesperson. After approval its salesperson can't be changed.
- **SR3** June 2026: invoice 1 Koru/Aroha 100.00, invoice 2 Koru/Ben
  200.00, invoice 3 Rata/none 50.00 (all tax exclusive), a credit note from
  invoice 1 for 20.00 (it gets Aroha), and a draft invoice for 999.00 with
  Ben. Sales by salesperson for June: Aroha invoices **1**, sales
  **100.00**, credit notes **20.00**, net **80.00**; Ben **1**, **200.00**,
  **0.00**, **200.00**; Not set **1**, **50.00**, **0.00**, **50.00**; total
  **3**, **350.00**, **20.00**, **330.00**, the same as June's income on
  4000.
- **SR4** Voiding invoice 2 on 5 July 2026: June is unchanged; July shows
  Ben invoices **0**, sales **-200.00**, net **-200.00**.
- **SR5** A tax inclusive invoice for 115.00 with Aroha counts **100.00**.
- **SR6** Archiving Ben: a new invoice with Ben is refused ("Ben is
  archived"); the draft that already had Ben keeps him and can be approved.
  Archiving Aroha: a new invoice for Koru gets no salesperson. Changing
  Koru's default to Ben (restored) doesn't change invoice 1.
- **SR7** With the setting off, a new invoice for Koru gets no salesperson,
  and one sent with Aroha is refused; a draft that already had Aroha keeps
  her.
- **SR8** The June report's Aroha row lists invoice 1 (100.00) and the
  credit note (20.00).

## Richer customers (advanced features)

The owner asked (29 Sep 2026) for richer customers, step 4 of the
full-featured plan, choosing all five parts below. They following the usual
customer record
(terms,
credit limits,
customer categories, price levels,
sub-customers)
and, for payment terms, other accounting software's. Where they're silent the rules below are our
choice.

- **Payment terms are for everyone** (other accounting software has them for every
  organisation), not only with **Advanced (ERP) features** on. Each term is
  one of: N days after the invoice date, N days after the end of the
  invoice's month, or day N of the following month (ERP software's date-driven
  terms; a day the month doesn't have becomes its last day). A new
  organisation starts with Due on receipt, 7 days, 14 days, 30 days, 20th of
  the following month, and 30 days after the end of the month. A customer
  has a default term; a new invoice sent without a due date gets it from the
  term. The due date can still be changed while the invoice is a draft.
  Changing or archiving a term, or a customer's term, never changes a saved
  invoice.
- The **billing address** is the old postal address (nothing moves); a
  customer also has a **delivery address**. Both are for everyone.
- **Contact people** are the CRM's people at the company (there's one list,
  not two): name, job title (their role), email and phone, and one of them
  can be the **primary contact** for invoices. They can be managed while the
  CRM or Advanced reporting is on.
- With Advanced reporting on, a customer can have a **credit limit**, a
  **customer group** (ERP software's customer categories), a default **price
  level** and a **parent customer**. Groups and price levels are lists that
  are archived, never deleted. A price level is a percent on (a markup) or
  off (a discount) the base price; nothing is priced from it until items
  arrive, so invoices don't change.
- **Credit limit check**: when an invoice is approved, the customer's
  balance (their approved invoices' amounts due, less credit notes and
  overpayments not yet used or refunded) plus the invoice's total is compared
  with their limit. Going over it is either a **warning** (the default: the
  invoice is approved and the warning is shown and kept in its history) or
  **blocked** (refused with a message; the draft stays as it was and no
  number is used), set per organisation. Exactly at the limit is fine. No
  limit means no check, and with Advanced reporting off nothing is checked.
  The limit is the customer's own, not shared with its parent or subs.
- **Parent customers**: both must be customers, a customer can't be its own
  parent or under one of its own subs, and a tree is at most 4 levels deep
  (the database refuses otherwise). A customer with subs must stay a
  customer.
- **Aged receivables** (a new report, for everyone): what each customer owes
  as at a date, by days past each invoice's due date (current, 1-30, 31-60,
  61-90, over 90), less credit not yet used, worked out from the documents
  as they stood on that date. Its total equals accounts receivable on the
  balance sheet on that date. With **roll-up**, a parent shows the total of
  itself and everything under it, with its subs indented beneath. Customer
  statements don't exist yet, so there's no statement roll-up.

Setup: Advanced reporting on; GST 15%; the six starting payment terms.

- **RC1** Customer Koru Ltd has "20th of the following month". A new invoice
  dated 15 June 2026 sent without a due date is due **20 July 2026**; one
  dated 31 December 2026 is due **20 January 2027**; one sent with a due
  date of 30 June 2026 keeps it, and the draft's due date can be changed to
  1 August 2026. With "30 days" the 15 June invoice is due **15 July 2026**,
  with "30 days after the end of the month" **30 July 2026**, and with "Due
  on receipt" **15 June 2026**. A term "31st of the following month" on an
  invoice dated 10 January 2026 gives **28 February 2026**. For a customer
  with no terms the due date is still required. This works with Advanced
  reporting off.
- **RC2** A second term called "30 DAYS" is refused, and terms can't be
  deleted. Archiving "30 days": it can't be chosen for a customer, and a
  customer already on it keeps it but new invoices need a due date typed.
  Changing Koru's term to "7 days" doesn't change its saved invoices.
- **RC3** (warn) Koru has a credit limit of **1,000.00**. Invoice A for
  500.00 + GST = **575.00** is approved and unpaid. Approving invoice B for
  400.00 + GST = **460.00** takes Koru to **1,035.00**: B is approved (and
  posts Dr 1100 460.00 / Cr 4000 400.00 / Cr 2100 60.00 as usual) with the
  warning "Koru Ltd owes 575.00, so this invoice for 460.00 takes them to
  1035.00, 35.00 over their credit limit of 1000.00."
- **RC4** (block) The same with the setting on block: approving B is
  refused with that message, B stays a draft and INV-0002 is still unused.
  After a payment of **100.00** on A, Koru owes **475.00**; 475.00 + 460.00
  = **935.00**, so B is approved as INV-0002.
- **RC5** Credit counts: with A (575.00) approved, a credit note for
  100.00 + GST = **115.00** not yet applied, and a payment of 690.00 on a
  third invoice of 575.00 (an overpayment of **115.00** left), Koru owes
  575.00 - 115.00 - 115.00 = **345.00**, so B (460.00) takes them to
  **805.00**, under 1,000.00. With a limit of exactly 805.00 B is approved
  with no warning; at 804.99 it's over by 0.01. With no limit, or with
  Advanced reporting off, nothing is checked.
- **RC6** A contact saved with a postal address keeps it as its billing
  address; a delivery address "12 Wharf St, Dunedin 9016" is saved beside
  it. People Aroha (primary) and Ben work at Koru Ltd: Koru's primary
  contact is Aroha. Making Ben primary takes it from Aroha. An archived
  person, or someone at no company, can't be primary; archiving the primary
  person leaves the company with none. People can be added with only
  Advanced reporting on, and are refused with both it and the CRM off.
- **RC7** Customer groups Retail and Wholesale; price levels "Wholesale"
  **-10** (10% off) and "Trade plus" **5** (5% on). Koru is in Wholesale
  with price level Wholesale; its invoices' amounts are unchanged. A price
  level of -100 or 1000.01 is refused, names are unique ignoring case, an
  archived group or level can't be chosen (a customer already on it keeps
  it), and neither can be deleted.
- **RC8** Koru Group Ltd is the parent of Koru Auckland and Koru Dunedin,
  and Koru Dunedin of Koru Mosgiel (3 levels). Making Koru Group Ltd a sub
  of Koru Mosgiel is refused (a loop), as is a customer as its own parent
  and a supplier-only parent. Koru Mosgiel can have a sub, Koru Mosgiel
  North (4 levels), but a sub of that is refused (5 levels). Koru Group Ltd
  can't stop being a customer while it has subs.
- **RC9** Aged receivables as at **31 July 2026**: Rata Ltd's invoice of
  460.00 due 31 March 2026 with 60.00 paid (**400.00**, 122 days, over 90);
  Koru Auckland's invoice of **345.00** due 15 May 2026 (77 days, 61-90) and
  its unused credit note of **23.00**; Koru Dunedin's invoice of **115.00**
  due 20 July 2026 (11 days, 1-30) and **230.00** due 20 August 2026
  (current). Koru Mosgiel's invoice dated 5 August 2026, and Koru
  Auckland's invoice voided on 10 May 2026, don't count. Totals: current **230.00**, 1-30 **115.00**, 31-60 **0.00**, 61-90
  **345.00**, over 90 **400.00**, credit **23.00**, total **1,067.00**, the
  same as account 1100 on the balance sheet at 31 July 2026. Rows: Koru
  Auckland **322.00**, Koru Dunedin **345.00**, Rata Ltd **400.00**.
- **RC10** With roll-up (the tree from RC8): Koru Group Ltd (nothing of its
  own) shows current 230.00, 1-30 115.00, 61-90 345.00, credit 23.00, total
  **667.00**, with Koru Auckland (322.00) and Koru Dunedin (345.00) beneath
  it; Koru Mosgiel owes nothing and isn't shown; Rata Ltd **400.00**. The
  grand total is still **1,067.00**.
- **RC11** As at **30 June 2026** (the same documents): Koru Dunedin's
  first invoice is current (115.00), Koru Auckland's is 46 days overdue
  (31-60, 345.00), Rata's 91 days (over 90, 400.00), credit 23.00, total
  **837.00**. Voiding Rata's payment on 10 August 2026 doesn't change the
  report as at 31 July; as at 10 August Rata owes **460.00**.
- **RC12** With Advanced reporting off: customers keep their credit limit,
  group, price level and parent, but new ones can't be set ("Advanced
  reporting is off"), and approving over a limit is neither warned nor
  blocked. Payment terms and delivery addresses still work.

### Not supported yet (refused rather than guessed)

- Credit limits shared across a parent and its subs (each customer's limit
  is its own). Prices from price levels arrived with items (IT4).
- Holding sales orders over the limit (sales orders aren't checked) or
  checking the limit when a draft is saved (only approving is checked).
- Customer statements (and so their roll-up); only aged receivables rolls
  up.
- Terms with early-payment discounts (ERP software's "2% 10 Net 30").

## Customer statements (examples not yet approved by the owner)

Written overnight from common practice for customer statements; the owner hasn't approved them
yet. Two kinds, for one customer:

- **Activity**, for a date range: the balance owed the day before the start
  (the same figure aged receivables gives at that date), each invoice,
  credit note, payment, refund and their voids in the range in date order,
  what each adds to or takes off the balance, and the closing balance.
  Payments are the whole amount received (an overpayment is part of it); a
  payment for several invoices is one line. Applying credit or an
  overpayment to an invoice moves nothing between the customer and the
  organisation, so it isn't a line.
- **Outstanding**, as at a date: each invoice still owed (its total and
  what's left), and each credit note or overpayment with credit not yet
  used (as a negative amount), and the balance.

Both end with the balance **aged** as at the statement's (end) date by each
invoice's due date (current, 1-30, 31-60, 61-90, over 90), less unused
credit, the same buckets as aged receivables. With **include
sub-customers**, a parent's statement covers it and every customer under it
(RC8), each line naming its customer. A contact that isn't a customer is
refused. Statements are printed (or saved as PDF) with the browser's print;
emailing them isn't built. Viewers can see them.

Setup (GST 15%): Koru Group Ltd is the parent of Koru Auckland and Koru
Dunedin. Koru Auckland: INV-0001 **230.00** dated 15 May 2026, due 15 Jun;
INV-0002 **115.00** dated 1 Jun, due 1 Jul; a payment of **100.00** on
INV-0001 on 10 Jun; CN-0001 **23.00** on 12 Jun (not applied); INV-0003
**57.50** dated 15 Jun, voided 20 Jun; a payment of **125.00** on INV-0002
on 25 Jun (**10.00** of it an overpayment); **11.50** of CN-0001 refunded on
28 Jun. Koru Dunedin: INV-0004 **115.00** dated 20 Jun, due 20 Jul.

- **CST1** Koru Auckland's activity statement, 1-30 June 2026: opening
  **230.00**; 1 Jun Invoice INV-0002 +115.00 (**345.00**); 10 Jun Payment
  on INV-0001 -100.00 (**245.00**); 12 Jun Credit note CN-0001 -23.00
  (**222.00**); 15 Jun Invoice INV-0003 +57.50 (**279.50**); 20 Jun Invoice
  INV-0003 voided -57.50 (**222.00**); 25 Jun Payment on INV-0002 -125.00
  (**97.00**); 28 Jun Refund of credit note CN-0001 +11.50 (**108.50**).
  Added **184.00**, taken off **305.50**, closing **108.50**. Ageing at
  30 June: 1-30 **130.00** (INV-0001, 15 days), credit **21.50**, total
  **108.50**, the same as Koru Auckland on aged receivables at 30 June.
- **CST2** Koru Auckland's outstanding statement as at 30 June 2026:
  INV-0001 (230.00, **130.00** left, 15 days overdue); CN-0001 (23.00,
  **-11.50**); overpayment on INV-0002 (10.00, **-10.00**); balance
  **108.50**, with the same ageing.
- **CST3** Koru Group Ltd with sub-customers, 1-30 June: opening **230.00**
  (Koru Auckland's); the CST1 lines plus 20 Jun Invoice INV-0004 +115.00
  (Koru Dunedin); closing **223.50**; ageing current **115.00**, 1-30
  **130.00**, credit **21.50**, total **223.50**, the same as Koru Group
  Ltd's rolled-up total on aged receivables at 30 June. Without
  sub-customers, Koru Group Ltd's own statement is opening **0.00**, no
  lines, closing **0.00**.
- **CST4** Koru Dunedin, 1-31 July: INV-0005 **57.50** dated 1 Jul, due
  31 Jul; one payment of **172.50** for INV-0004 and INV-0005 on 5 Jul,
  voided 8 Jul. Opening **115.00**; 1 Jul Invoice INV-0005 +57.50
  (**172.50**); 5 Jul Payment -172.50 (**0.00**); 8 Jul Payment voided
  +172.50 (**172.50**); closing **172.50**; ageing at 31 July: current
  **57.50**, 1-30 **115.00** (11 days), total **172.50**.
- **CST5** Refused: a statement for Paw Supplies (a supplier only: "isn't a
  customer"), and a start date after the end date. A viewer can open both
  kinds.

### Not supported yet (refused rather than guessed)

- Emailing statements (server email is only set up for security messages; needs the owner's decision), and statements for several customers at once.
- Foreign-currency statements (invoices are in the base currency).
- Showing credit and overpayments applied to invoices as lines (they don't
  change the balance, so they're left out, as in the usual activity statement).
