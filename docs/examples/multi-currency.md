# Worked examples: Multi-currency and exchange rates

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

"Choosing where exchange rates come from" is part of "Issues #180-, 8 Oct
2026", whose introduction (when the owner approved it, and with what answers)
is in [gst.md](gst.md).

Tests for some of these examples (the rest are named beside each example):

- `tests/integration/inventory-fx.test.ts` (W1, W2, W7, W8, C6, D3, F1-F7)
- `tests/integration/multi-currency.test.ts` (MC1-MC13)
- `tests/integration/multi-currency-settlements.test.ts` (MC14-MC30)

## Foreign-currency revaluation

A USD bank account holds USD 1,000.00, booked at NZD 1,600.00. Revalue on
31 Aug 2026 at 1 USD = 1.6543 NZD:

- **F1** Carrying amount comes from the ledger: **1,600.00**.
- **F2** Revalued amount = 1,000.00 x 1.6543 = **1,654.30** (rounded once).
- **F3** Posts Dr USD bank 54.30 / Cr unrealised currency gains 54.30 on
  31 Aug, and the exact reversal on 1 Sep.
- **F4** After 1 Sep the unrealised gain is gone from the trial balance.
- **F5** Revaluing the same account on the same date again is refused.
- **F6** Liabilities work the other way: a USD payable that is worth more in
  NZD is an unrealised **loss**.
- **F7** Only accounts marked with a foreign currency can be revalued, and
  only when their balance has the normal sign. (Accounts receivable and
  payable also revalue their open foreign-currency documents, one currency
  at a time and each document on its own, with either sign: MC8, MC39.)

Since foreign-currency lines keep their foreign amount (FXB1-FXB11), the
USD 1,000.00 is in the ledger too (the journal booking it gives USD 1,000.00
at 1.6), so it needn't be typed; typing it is still allowed if it agrees,
and it's still typed for accounts with postings from before (FXB7).

## Multi-currency invoices and bills (examples not yet approved by the owner)

Built overnight (1 Oct 2026) following common practice, as the owner asked ("copy what
ERP software does"); where ERP software didn't settle something the smallest safe
choice was taken and anything else is refused ("Not supported yet") and
listed as a question below. Sources: ERP software help, *Customers and Multiple
Currencies*, *Vendors and Multiple Currencies*, *Setting Exchange Rates
Directly on Transactions*, *Applied Payments and Realized Gain/Loss*,
*Variance Calculations for Realized Gain and Loss*, *Rounding Gain/Loss
Using the Same Exchange Rate*, *Revaluation of Open Currency Balances*,
*Currency Revaluation Transactions* and *Accounts Receivable and Accounts
Payable*; IRD, BR
Pub 04/01 *Supplies paid for in foreign currency* (GST Act s 77: amounts are
expressed in NZD as at the time of supply).

- **A contact has a currency**, like an ERP software customer's or vendor's
  primary currency: blank is NZD. Its invoices, bills and credit notes are in
  it (the database checks), and it can't change once the contact has any
  (a contact's currency is fixed once it has transactions). Credit limits and a customer's statement are in
  the contact's currency, as is common shows balances and credit limits in the
  primary currency.
- **Exchange rate**: NZD per 1 unit, up to 8 decimal places (as is common).
  A document or payment starts with the rate in the currency exchange rates
  list effective on its date (MC48), or with none there, the last rate used
  for its currency on or before its date (the same lookup as a statement
  line, D4: rates posted lines were converted at, documents' and payments'
  own rates, revaluations' closing rates), and it can be changed; with
  neither, it must be typed.
- **Converting a document**: as is common, each line's net amount and GST is
  converted on its own (amount x rate, rounded once to cents, half away from
  zero) and the document's NZD total is the sum of its lines.
- **Posting**: accounts receivable (1100) and payable (2000) stay NZD
  accounts but, like the usual A/R and A/P accounts, hold documents in any
  currency: a foreign-currency document's line on them has the foreign amount
  and currency beside the NZD (`fx_kind` "document"); income, expense and GST
  lines are NZD only. Manual journals still can't put a foreign amount on
  1100 or 2000.
- **Payments** are in the document's currency, into (or from) a bank account
  in that currency or in NZD, at the payment's own rate. The bank line is
  amount x payment rate. The document is cleared at its carrying value of
  what's paid: its open NZD x amount / its open amount, rounded once, and
  all that's left when it's paid off (as FXB8). The difference is split as
  ERP software splits it: the realised gain or loss on 7020 is (payment rate -
  document rate) x amount, rounded once, and the cent or two left by
  rounding goes to **7050 Rounding gains and losses** (MC4, MC31-MC38).
- **Credit notes** applied to an invoice (or supplier credit notes to a bill)
  of the same contact and currency clear each side at its own carrying value;
  a difference is a realised gain or loss in a journal of its own, dated the
  application date (ERP software's realized gain/loss on applying a credit
  memo: (credit's rate - document's rate) x amount, any rounding on 7050,
  MC34), and removing the application reverses it. Credit applied across
  currencies stays refused.
- **Month end**: open foreign-currency documents are revalued per account
  and currency (1100 USD, 2000 USD), like the usual revaluation of open
  currency balances, and, as is common practice, **each open document on its
  own**: (closing rate - its rate) x its open foreign amount, rounded once;
  the account and currency's total is the sum (MC39). It goes to 7000/7010
  on the date and is reversed the next day (as F1-F7; ERP software also reverses
  on the first day of the next period). Payments after it still clear at the
  document's own rate. Period close's FX check lists each account and
  currency with an open balance.
- **Reports**: aged receivables and payables are in NZD, each foreign-currency
  document at its own rate, with its own currency and amount beside it and
  the contact's total in its currency; on a revaluation date the revaluation
  is shown beside the total, so documents + revaluation = the ledger (the
  period close check uses the same). A customer's statement is in the
  customer's currency with the NZD balance beside it. The trial balance,
  balance sheet and GST return are NZD. Home (money owed, bills to pay) and
  sales by salesperson are NZD at the documents' rates.
- **GST**: any GST code, standard-rated included (revised 1 Oct 2026: GST
  is worked out in the document's currency and converted at its rate,
  MC71-MC83; these examples use zero-rated ones). On the invoice basis a
  foreign-currency invoice counts at its lines' NZD amounts on its date (s 77,
  the time of supply being the invoice date under s 9(1)): zero-rated sales
  in Boxes 5 and 6.

Setup: 1000 Business bank account (NZD), 1030 USD account and 1040 EUR
account (both new, no postings before), 1100, 2000, 4000 Sales, 6040
Software and subscriptions, 7000/7010 unrealised and 7020 realised currency
gains and losses; customers Acme Inc (USD) and Koru Ltd (NZD); supplier
Amazon Web Services (USD).

| ID | What happens | Result |
| --- | --- | --- |
| MC1 | Contacts: Acme with currency "usd", AWS "USD", Koru none; "NZD" typed; "XYZ" | Acme and AWS are **USD**, Koru and "NZD" are blank (NZD); "XYZ" refused. A contact with no documents can change currency; once Acme has an invoice, changing it is refused ("…has invoices, bills or credit notes in USD, so its currency can't change"), by the database too |
| MC2 | INV-0001 for Acme, 3 Jul 2026: 1 x USD 1,000.00, 4000, ZERO, exclusive | With no rate typed and no USD rate used yet: refused ("Type the exchange rate…"). (With a GST line it was refused; revised 1 Oct 2026, standard-rated GST is MC71.) At **1.6543**: NZD **1,654.30**. Journal: Dr 1100 **1,654.30 (USD 1,000.00)** / Cr 4000 **1,654.30** |
| MC3 | INV-0002 for Acme, 4 Jul, USD 500.00, no rate typed | Takes **1.6543** (the last USD rate on or before 4 Jul): NZD **827.15** |
| MC4 | INV-0003, 12 Jul, three lines of USD 10.01 at **1.5**; paid in full the same day into 1000 at 1.5 | Each line 15.015 -> **15.02**, so NZD **45.06** (not 30.03 x 1.5 = 45.05): Dr 1100 45.06 (USD 30.03) / Cr 4000 45.06. Payment: bank **45.05**, 1100 cleared **45.06**; the same rate, so no realised gain or loss ((1.5 - 1.5) x 30.03 = 0.00) and the cent is a **rounding loss** (MC31): Dr 1000 45.05 / Dr 7050 0.01 / Cr 1100 45.06 (USD 30.03) |
| MC5 | A USD statement line on 1030, 20 Jul, +1,000.00: pay INV-0001 at **1.64** | Dr 1030 **1,640.00 (USD 1,000.00 at 1.64)** / Dr 7020 **14.30** / Cr 1100 **1,654.30 (USD 1,000.00)**; INV-0001 paid, NZD due 0.00. An NZD invoice (Koru's INV-0004) from a USD line stays refused ("Invoice INV-0004 is in NZD, so it can't be paid from a USD statement line yet", FXB9), and a USD invoice from an NZD line is refused (record it on the invoice, then match) |
| MC6 | INV-0002 (USD 500.00 = NZD 827.15): USD 200.00 on 15 Jul into 1000 at **1.70**, then USD 300.00 on 28 Jul at **1.60** | First: bank **340.00**, cleared 827.15 x 200 / 500 = **330.86**, gain **9.14**: Dr 1000 340.00 / Cr 1100 330.86 (USD 200.00) / Cr 7020 9.14. Due **USD 300.00 = NZD 496.29**. Second (the rest): bank **480.00**, cleared all **496.29**, loss **16.29**: Dr 1000 480.00 / Dr 7020 16.29 / Cr 1100 496.29. Into 1040 (EUR) refused (a third currency, MC30); overpaying is MC14. Voiding the second on 29 Jul posts its exact reversal (USD 300.00 back on 1100); paid again on 29 Jul at 1.60, the same |
| MC7 | CN-0001 for Acme, 22 Jul, USD 100.00 at **1.63**; INV-0005, 25 Jul, USD 2,000.00 at **1.60** (NZD 3,200.00); CN-0001 applied to INV-0005 on 28 Jul | Credit note: Dr 4000 **163.00** / Cr 1100 **163.00 (USD 100.00)**. Applying: the credit note's side **163.00**, the invoice's 3,200.00 x 100 / 2,000 = **160.00**, gain **3.00** ((1.63 - 1.60) x 100): Dr 1100 163.00 (USD 100.00) / Cr 1100 160.00 (USD 100.00) / Cr 7020 3.00. INV-0005 due **USD 1,900.00 = NZD 3,040.00**. Removing it posts the exact reversal; applied again, the same. (Refunding a USD credit note: MC17.) |
| MC8 | Revaluation on 31 Jul at **1.62** (reversal 1 Aug) of 1030, 1100 USD and 2000 USD | 1030: USD 1,000.00, carrying 1,640.00, revalued 1,620.00: Dr 7010 **20.00** / Cr 1030 20.00. 1100 USD: USD **1,900.00** (INV-0005, its only open document: (1.62 - 1.60) x 1,900.00), carrying **3,040.00**, revalued **3,078.00**: Dr 1100 **38.00** (USD 0.00 at 1.62) / Cr 7000 38.00. 2000 USD: USD **50.00** (AWS-7: (1.62 - 1.66) x 50.00), carrying **83.00**, revalued **81.00**: Dr 2000 **2.00** / Cr 7000 2.00. All reversed on 1 Aug. Before it, period close's FX check lists 1030, 1100 and 2000; after, it passes. Refused: 1100 without a currency ("…Say which currency…"), 1100 USD typed as 2,000.00 ("the ledger has USD 1900.00 open…"), 1100 EUR ("nothing open in EUR"), 1100 USD again on 31 Jul |
| MC9 | Aged receivables and payables, and Acme's statement, as at 31 Jul | Acme: INV-0005 **USD 1,900.00 / NZD 3,040.00**, owes USD 1,900.00; total **NZD 3,155.00** (with Koru's 115.00); revaluation **38.00** beside it (3,155.00 + 38.00 = 1100's 3,193.00). Payables: AWS-7 **USD 50.00 / NZD 83.00**; revaluation **-2.00**; 2000 **81.00**, difference 0.00. Period close's receivables and payables checks pass. Acme's July statement is in **USD**: closing **1,900.00**, NZD **3,040.00** beside it |
| MC10 | Bills from AWS: AWS-7, 5 Jul, USD 50.00 at **1.66**, 6040, no tax; AWS-8, 6 Jul, the same; supplier credit note AWS-CR1, 7 Jul, USD 20.00 at **1.70**, applied to AWS-8 on 8 Jul; AWS-8's USD 30.00 paid 9 Jul from 1000 at 1.66 | AWS-7: Dr 6040 **83.00** / Cr 2000 **83.00 (USD 50.00)** (a USD bill with GST: MC75). AWS-CR1: Dr 2000 **34.00 (USD 20.00)** / Cr 6040 34.00. Applying: the bill's side 83.00 x 20 / 50 = **33.20**, the credit's **34.00**, loss **0.80**: Dr 2000 33.20 (USD 20.00) / Cr 2000 34.00 (USD 20.00) / Dr 7020 0.80. Payment: bank **49.80**, cleared **49.80**, no gain or loss (no 7020 line): Dr 2000 49.80 (USD 30.00) / Cr 1000 49.80 |
| MC11 | Refused rather than guessed, with nothing posted | A USD invoice made any way but entering it directly, from a quote (MC25), a repeating invoice (MC26), a project (MC64) or a CRM opportunity (MC69); item lines without a typed price on foreign-currency documents (stock items are MC29); a manual journal with a foreign amount on 1100 (and, in the database, any foreign amount on 1100 or 2000 but a document's, a payment's or credit's, or a revaluation's); foreign-currency invoices and credit notes while sales count when paid (the payments basis) |
| MC12 | AWS-7 paid on 5 Aug from 1030 at **1.65** (after the 1 Aug reversal) | Dr 2000 **83.00 (USD 50.00)** / Cr 1030 **82.50 (USD 50.00 at 1.65)** / Cr 7020 **0.50** |
| MC13 | July GST return (invoice basis) and the trial balance at 31 Aug | Box 5 **5,678.51**, Box 6 **5,563.51** (1,654.30 + 827.15 + 45.06 + 3,200.00 - 163.00 zero-rated; Koru's 115.00 standard-rated); AWS's no-GST bills in no box. Trial balance balances: 7020 debit **18.75** (-14.30 + 9.14 - 16.29 + 3.00 - 0.80 + 0.50), 7050 debit **0.01** (MC4), 7000 and 7010 nothing (reversed), 1100 **3,155.00**, 2000 nothing, 1030 **1,557.50** (USD 950.00) |

Tests: `tests/integration/multi-currency.test.ts` (MC1-MC13).

### Foreign-currency overpayments and refunds (examples not yet approved by the owner)

Built overnight (1 Oct 2026), following common practice as the owner asked. ERP software
posts a realised gain or loss whenever a payment or credit settles a
transaction at a rate other than its own: the variance is (payment rate - source rate) x the payment, and the settling transaction can be a payment, a credit, a deposit or a journal (*Variance Calculations for
Realized Gain and Loss*, *Accounting for Fluctuation in Exchange Rates for
Closed Transactions*). A customer refund has its own Exchange Rate field, in
the currency of the credits it refunds, and
the payment must be in the invoice's currency. So, in Tohyee:

- **Overpaying a foreign-currency invoice** (OP1 in another currency): the
  overpayment is credit in the invoice's currency **at the payment's rate**
  (ERP software's unapplied payment). Its base value is overpayment x rate,
  rounded once, on its own accounts receivable line (`fx_kind` "document");
  the rest of the bank amount pays the invoice, cleared at the invoice's
  carrying value, and the realised gain or loss is on that part only.
  Paying an already-paid invoice is all overpayment (OP4), with no gain.
- **Applying** it to the same customer's other invoices in that currency
  works like a foreign credit note (MC7): each side clears at its own
  carrying value, and the difference is a realised gain or loss in a journal
  of its own, dated the application date; removing it posts the reversal.
- **Refunding** an overpayment, a credit note or a supplier credit note
  is in the credit's currency, at the **refund's own rate** (typed, or the
  last rate used, MC3), from (or into) a bank account in that currency or
  in NZD. The bank moves amount x refund rate, rounded once; accounts
  receivable (payable) is cleared at the credit's carrying value (all
  that's left when the rest is refunded); the difference is realised on
  7020 (the rates' difference x amount; any rounding on 7050, MC36).
  Voiding posts the exact reversal, foreign amounts included.
- **Supplier overpayments** are still refused, as in NZD (SP3).
- Aged receivables and payables, customer statements, Home and period
  close count unused foreign credit at its carrying value, so the documents
  still add up to 1100 and 2000.

Setup: 1000 (NZD), 1030 USD account, 1040 EUR account, 1100, 2000, 4000,
6040, 7020; customer Acme Inc (USD), supplier Amazon Web Services (USD);
INV-0001 for Acme, 1 Jul 2026, USD 1,000.00 at **1.60** (NZD 1,600.00) and
INV-0002, 2 Jul, USD 500.00 at **1.70** (NZD 850.00), both zero-rated.

| ID | What happens | Result |
| --- | --- | --- |
| MC14 | Acme pays USD **1,100.00** for INV-0001 on 3 Jul into 1030 at **1.65** | Bank 1,100.00 x 1.65 = **1,815.00**; overpayment USD **100.00** = **165.00**; the invoice part (1,815.00 - 165.00 = 1,650.00) clears **1,600.00**, gain **50.00** ((1.65 - 1.60) x 1,000): Dr 1030 1,815.00 (USD 1,100.00 at 1.65) / Cr 1100 1,600.00 (USD 1,000.00) / Cr 1100 165.00 (USD 100.00, the overpayment) / Cr 7020 50.00. INV-0001 **paid**; overpayment **open**, USD 100.00 = NZD 165.00. Paying INV-0001 USD 10.00 again (into 1000 at 1.65) is all overpayment: Dr 1000 16.50 / Cr 1100 16.50 (USD 10.00), no gain; voiding it posts the exact reversal |
| MC15 | Apply USD 60.00 of it to INV-0002 on 10 Jul | The overpayment's side 165.00 x 60 / 100 = **99.00**; the invoice's 850.00 x 60 / 500 = **102.00**; loss **3.00** ((1.65 - 1.70) x 60): Dr 1100 99.00 (USD 60.00) / Cr 1100 102.00 (USD 60.00) / Dr 7020 3.00. INV-0002 due **USD 440.00 = NZD 748.00**; overpayment left **USD 40.00 = NZD 66.00**, **part used**. Removing it posts the exact reversal; applied again, the same |
| MC16 | Refund the USD 40.00 left on 20 Jul from 1000 at **1.62** | Bank 40.00 x 1.62 = **64.80**; carrying value all **66.00**; gain **1.20**: Dr 1100 66.00 (USD 40.00) / Cr 1000 64.80 / Cr 7020 1.20; **used**. USD 40.01 and a refund from 1040 (EUR, MC30) are refused. Voided on 21 Jul (exact reversal), then refunded from 1030 at 1.62: Cr 1030 64.80 (USD 40.00 at 1.62). The payment can't be voided now (OP8) |
| MC17 | CN-0001 for Acme, 5 Jul, USD 100.00 at **1.63** (NZD 163.00); refund USD 30.00 on 15 Jul from 1030 at **1.60** | Carrying 163.00 x 30 / 100 = **48.90**, bank **48.00**, gain **0.90**: Dr 1100 48.90 (USD 30.00) / Cr 1030 48.00 (USD 30.00 at 1.60) / Cr 7020 0.90. Remaining **USD 70.00 = NZD 114.10**. Voided on 16 Jul (exact reversal; back to USD 100.00 = NZD 163.00) and refunded again, the same |
| MC18 | Supplier credit note AWS-CR1, 5 Jul, USD 20.00 at **1.70** (NZD 34.00); AWS refunds it on 12 Jul into 1030 at **1.66** | Bank **33.20**, carrying **34.00**, loss **0.80**: Dr 1030 33.20 (USD 20.00 at 1.66) / Dr 7020 0.80 / Cr 2000 34.00 (USD 20.00). Remaining 0.00. Voided (exact reversal) and received again, the same |
| MC19 | As at 31 Jul | Aged receivables: Acme's INV-0002 **USD 440.00 / NZD 748.00** less CN-0001's unused **USD 70.00 / NZD 114.10**: Acme owes **USD 370.00**, total **NZD 633.90** = 1100 on the trial balance. 7020 credit **48.30** (50.00 - 3.00 + 1.20 + 0.90 - 0.80); 2000 nothing. Revaluing 1100 USD at **1.60**: USD 370.00, carrying **633.90**, revalued **592.00**, one document at a time (MC39): INV-0002 (1.60 - 1.70) x 440.00 = **-44.00**, CN-0001 (1.60 - 1.63) x -70.00 = **+2.10**: Dr 7010 44.00 / Cr 1100 44.00 and Dr 1100 2.10 / Cr 7000 2.10, **-41.90** in all; aged receivables shows the revaluation **-41.90**, and period close's receivables and payables checks pass |

Tests: `tests/integration/multi-currency-settlements.test.ts` (MC14-MC19).

### Payments for several foreign-currency documents (examples not yet approved by the owner)

Built overnight (1 Oct 2026) following common practice: a payment or credit applied to several transactions gets a gain or loss for each (*Variance Calculations for Realized Gain and
Loss*), and on Pay Bills a foreign-currency bank account only lists bills in its own currency. A payment for several invoices (MP1-MP10)
or bills (SMP1-SMP6) of a contact in another currency works the same way,
plus:

- It's in the documents' currency (a contact has one, so they all share it),
  at the payment's **one rate** (typed, or the last rate used, MC3), into
  (or from) a bank account in that currency or NZD; a third currency is
  refused (MC30).
- The **bank line** is the whole amount x rate, rounded once, so it matches
  the one statement line. Each document's **part** is its amount x rate,
  rounded once, except the last listed, which takes what's left of the bank
  line, so the parts add up to it exactly.
- Each document is cleared at its own carrying value, and each has **its own
  realised gain or loss** line on 7020, (payment rate - its rate) x its
  amount, rounded once, after its accounts receivable (payable) line; any
  cent left over (the last part's included) is rounding, on 7050 (MC20,
  MC31).
- A customer overpayment (every invoice paid in full, the extra on the last
  one) is USD credit at the payment's rate, as MC14. Supplier overpayments
  stay refused (SMP3).
- Voiding it posts the exact reversal, foreign amounts included.

Setup: MC14-MC19, then (all zero-rated or no tax) INV-0003, 3 Aug 2026, USD
100.01 at **1.60** (NZD 160.02); INV-0004, 4 Aug, USD 100.01 at **1.62**
(NZD 162.02); INV-0005 and INV-0006, 5 Aug, USD 50.00 each at **1.60** (NZD
80.00 each); AWS bills AWS-1, 1 Aug, USD 50.00 at **1.66** (NZD 83.00) and
AWS-2, 2 Aug, USD 30.00 at **1.70** (NZD 51.00), 6040.

| ID | What happens | Result |
| --- | --- | --- |
| MC20 | Acme pays USD **200.02** on 10 Aug into 1000 at **1.65**: USD 100.01 for INV-0003 and for INV-0004 | Bank 200.02 x 1.65 = 330.033 -> **330.03** (not 165.02 + 165.02). INV-0003's part 100.01 x 1.65 = **165.02**, clears **160.02**, gain **5.00** ((1.65 - 1.60) x 100.01 = 5.0005); INV-0004's part is the rest, **165.01**, clears **162.02**: realised gain **3.00** ((1.65 - 1.62) x 100.01 = 3.0003) and a rounding loss of **0.01** on 7050. One journal: Dr 1000 330.03 / Cr 1100 160.02 (USD 100.01) / Cr 7020 5.00 / Cr 1100 162.02 (USD 100.01) / Cr 7020 3.00 / Dr 7050 0.01. Both **paid** |
| MC21 | Acme pays USD **110.00** on 12 Aug into 1030 at **1.70** for INV-0005 and INV-0006, USD 50.00 each | Both paid in full, so the extra USD **10.00** is an overpayment on INV-0006. Bank **187.00** (USD 110.00 at 1.70); INV-0005's part 85.00 clears 80.00, gain **5.00**; INV-0006's part (the rest, 102.00) is 85.00 on the invoice, clearing 80.00, gain **5.00**, and the overpayment USD 10.00 = **17.00**: Dr 1030 187.00 / Cr 1100 80.00 (USD 50.00) / Cr 7020 5.00 / Cr 1100 80.00 (USD 50.00) / Cr 1100 17.00 (USD 10.00, the overpayment) / Cr 7020 5.00. With USD 40.00 for INV-0005 instead it's refused (MP4) |
| MC22 | USD **80.00** paid to AWS on 15 Aug from 1030 at **1.60** for AWS-1 (50.00) and AWS-2 (30.00) | AWS-1's part **80.00** clears **83.00**, gain **3.00**; AWS-2's **48.00** clears **51.00**, gain **3.00**: Dr 2000 83.00 (USD 50.00) / Cr 7020 3.00 / Dr 2000 51.00 (USD 30.00) / Cr 7020 3.00 / Cr 1030 128.00 (USD 80.00 at 1.60). Both **paid**. USD 80.01 (a supplier overpayment) and paying from 1040 (EUR) are refused |
| MC23 | Refused, nothing posted | A rate typed for Koru Ltd's NZD invoice ("…in NZD, so the payment has no exchange rate"); Koru's NZD invoice paid into 1030 (USD); a USD invoice with an NZD one (they're different customers, MP4) |
| MC24 | Void MC21 on 13 Aug | The exact reversal: Cr 1030 187.00 (USD 110.00) / Dr 1100 80.00 / Dr 7020 5.00 / Dr 1100 80.00 / Dr 1100 17.00 / Dr 7020 5.00, with every foreign amount; INV-0006 due again **USD 50.00 = NZD 80.00** |

Tests: `tests/integration/multi-currency-settlements.test.ts` (MC20-MC24).

### Quotes, repeating documents and purchase orders in a foreign currency (examples not yet approved by the owner)

Built overnight (1 Oct 2026) following common practice: a sales transaction converted to the next keeps its currency (*Currency on Customer
Transactions*); for purchases, the currency carries over and can't change, repeating purchase transactions keep the original currency and payment is in the purchase order's currency (*Currency on Vendor
Transactions*). So:

- A **quote**, **repeating invoice**, **repeating bill** or **purchase
  order** for a contact in another currency is in that currency (the
  database checks, and the contact's currency can't change once it has any,
  MC1). It has **no rate** and posts nothing, like its NZD self.
- The **invoice or bill made from it** is an ordinary foreign-currency
  document (MC2, MC10) with a rate for **its own date**: the rate typed when
  accepting the quote or copying the order to a bill, or else the exchange
  rates list's rate effective on that date (MC51), or else the last rate
  used on or before it (MC3), as for a document entered directly. Nothing
  posts until it's approved.
- The same line rules as foreign-currency documents apply when it's saved:
  no stock items, and item lines need a typed price (MC11). Standard-rated
  GST is allowed (revised 1 Oct 2026, MC79), worked out in its currency.
- **Repeating invoices and bills in a foreign currency** can be saved as
  "approve" (revised 1 Oct 2026, MC52): each one is approved only when the
  exchange rates list has a rate effective on its date, which it takes.
  With only the last rate used (which could be stale), it's left as a draft
  and its history says why, so a person checks the rate before approving.

Setup: MC14-MC24 (the last USD rate used on 25 Aug is **1.60**, MC22's
payment).

| ID | What happens | Result |
| --- | --- | --- |
| MC25 | A quote for Acme, 20 Aug 2026, USD 400.00 zero-rated; finalised QU-0001; accepted on 25 Aug with no rate typed | The quote is **USD 400.00** and posts nothing (a quote with GST: MC79). Accepting makes a **draft** invoice in USD at **1.60** (the last USD rate used on or before 25 Aug): NZD **640.00**, still nothing posted; approved: Dr 1100 640.00 (USD 400.00) / Cr 4000 640.00. Another quote (USD 10.00) accepted on 26 Aug with the rate **1.58** typed: NZD **15.80** |
| MC26 | A monthly repeating invoice for Acme from 31 Aug, USD 100.00 zero-rated, saved as "approve"; the job runs on 31 Aug; the exchange rates list is empty | The template is **USD 100.00**. The job makes an invoice dated 31 Aug in USD at **1.60** (the last rate used by then; MC25's 1.58 invoice is a draft, which posts nothing, so it isn't one), NZD **160.00**, and leaves it a **draft** (approval refused, 1 made): "Left as a draft: The exchange rates list has no USD rate effective on or before 2026-08-31, so this invoice took the last USD rate used (1.6)…"; nothing posts. (Revised 1 Oct 2026: saving it as "approve" used to be refused. With a list rate it's approved, MC52.) |
| MC27 | A monthly repeating bill from AWS from 31 Aug, "AWS-{month}", USD 40.00 no tax to 6040, saved as "approve"; the job runs on 31 Aug | The bill made is a **draft** (approval refused, as MC26) dated 31 Aug, USD 40.00 at **1.60** = NZD **64.00** |
| MC28 | A purchase order to AWS, 20 Aug, 3 x USD 20.00 no tax to 6040; approved; copied to a bill AWS-PO1 dated 28 Aug at **1.55** | The order is **USD 60.00** and posts nothing, approved or not. The bill is a draft, USD 60.00 at 1.55 = NZD **93.00**; approved: Dr 6040 93.00 / Cr 2000 93.00 (USD 60.00). AWS's currency can't change now |

Tests: `tests/integration/multi-currency-settlements.test.ts` (MC25-MC28).

### Stock on foreign-currency documents (examples not yet approved by the owner)

Built overnight (1 Oct 2026) following common practice, which keeps inventory in
the base currency: a foreign-currency receipt is valued at the base amount
at its exchange rate, and a later bill at another rate posts an exchange
rate variance (*Vendor Bill Variance Journals*: a variance from the rate changing between receiving an item and being billed for it). Tohyee has no item
receipts (stock comes in with the bill, ST1), so there's no such variance:

- A foreign-currency **bill's stock line** adds stock at its **NZD net
  amount**: the line converted at the bill's rate, rounded once (MC4), which
  the bill also debits to 1400. Weighted average and everything after it is
  in NZD, as before (W1-W12, ST1-ST12).
- A foreign-currency **invoice's cost of sales** is the NZD weighted average,
  exactly as for an NZD invoice (ST2); its income is at the invoice's rate.
- A foreign-currency **credit note** restocks at the sale's NZD cost (ST5).
- A foreign-currency **supplier credit note** credits 1400 its line's NZD
  net amount at its own rate; the stock leaves at the NZD average and the
  difference goes to cost of sales (as in "Stock tracking").
- Stock still equals 1400 to the cent. Item lines still need a typed price
  (item prices are NZD, MC11). GST works as on any foreign-currency
  document (MC71); these examples have none.
- A foreign bill's stock isn't revalued or adjusted when the bill is paid at
  another rate: the realised gain or loss goes to 7020 (MC5), as is common's
  does.

Setup: MC14-MC28, plus a stock item Widget (1400, 4000, 5000, purchase price
NZD 5.00) with none on hand and the NZD supplier Paw Supplies; all no tax.

| ID | What happens | Result |
| --- | --- | --- |
| MC29 | Bill AWS-STK, 1 Sep 2026: 10 Widgets @ USD 5.00 at **1.60**; bill PAW-1 (NZD), 1 Sep: 10 @ 10.00; invoice to Acme, 5 Sep: 4 @ USD 20.00 at 1.60; credit note to Acme, 6 Sep, returning 1 from that invoice @ USD 20.00 at 1.60; supplier credit note AWS-RET1 to AWS, 7 Sep: 2 @ USD 5.00 at **1.62** | AWS-STK: Dr 1400 **80.00** / Cr 2000 80.00 (USD 50.00); stock 10 worth **80.00**. After PAW-1: 20 worth **180.00** (average 9.00). Invoice: Dr 1100 128.00 (USD 80.00) / Cr 4000 128.00, and Dr 5000 **36.00** / Cr 1400 36.00 (4 x 9.00); 16 worth 144.00. Credit note: Dr 4000 32.00 / Cr 1100 32.00 (USD 20.00), and Dr 1400 **9.00** / Cr 5000 9.00; 17 worth 153.00. Supplier credit note: Dr 2000 16.20 (USD 10.00) / Cr 1400 **16.20**, and Dr 5000 **1.80** / Cr 1400 1.80 (2 left at 9.00 = 18.00); 15 worth **135.00**. At every step the stock report equals 1400 on the trial balance. An item line without a price on a USD invoice is refused |

Tests: `tests/integration/multi-currency-settlements.test.ts` (MC29).

### A bank account in a third currency (examples not yet approved by the owner)

Decided overnight (1 Oct 2026) following common practice, which keeps this refused:
the payment must be in the invoice's currency, payment is in the purchase order's currency, and on
Pay Bills a foreign-currency bank account only lists bills in its own currency (*Paying Bills to
Multiple Vendors*). So money for a USD document moves in USD through a USD or
NZD bank account only; a EUR account can't pay, receive or refund it (to use
EUR money, transfer it to the NZD or USD account first, FXB5). The message
says why: "Account 1040 (EUR account) is in EUR, but this bill is in USD.
As is common, money for a USD bill moves in USD, through a USD or NZD bank
account; paying it from an account in a third currency isn't supported.
Transfer the money to a USD or NZD account first."

| ID | What happens | Result |
| --- | --- | --- |
| MC30 | From 1040 (EUR): paying AWS-STK (USD), receiving a payment for INV-0006 (USD), refunding CN-0001 (USD), and a EUR statement line of -45.00 on 10 Sep 2026 matched to AWS-STK | All refused with the message above (the statement line's names account 1040), and nothing is posted. (Payments for several documents and overpayment refunds are refused the same way: MC16, MC22.) |

Tests: `tests/integration/multi-currency-settlements.test.ts` (MC30).

### Rounding gains and losses, and revaluing each document (examples not yet approved by the owner)

Built overnight (1 Oct 2026) following common practice, as the owner asked, settling
questions 3, 4 and 8 below. ERP software's help (*Variance Calculations for
Realized Gain and Loss*, *Rounding Gain/Loss Using the Same Exchange Rate*,
*Applied Payments and Realized Gain/Loss*, *Revaluation of Open Currency
Balances*, *Currency Revaluation Transactions*) says:

- **Rounding Gain/Loss** is a system account of its own, apart from
  Realized Gain/Loss. When a payment or credit is applied to a document (or
  a credit is refunded) the realised variance is (payment rate - source
  document's rate) x the foreign amount applied, with the full rates,
  rounded to 2 decimal places; if the NZD cleared from the document doesn't
  exactly equal the payment's NZD plus that variance, the cent or two left
  posts to Rounding Gain/Loss.
- For payments or credits applied to several documents, ERP software gets a gain or loss for each, and any rounding goes to
  Rounding Gain/Loss.
- **Revalue Open Currency Balances** revalues each open receivable and
  payable transaction on its own ((period-end rate - the transaction's rate,
  or its last revaluation's rate) x its open foreign amount), plus
  foreign-currency bank and other balance sheet accounts, lists them by
  document (Open Receivables, Open Payables, Other Accounts) and reverses
  itself on the first day of the next period.

So, in Tohyee:

- **7050 Rounding gains and losses** (other income) is in the starting chart;
  migration 0045 gives existing organisations it at 7050 or the next free
  code. It's found by its role, like 7020.
- Every settlement of a foreign-currency document (a payment, a statement
  line matched to it, a payment for several documents, a credit note or
  overpayment applied, a refund of foreign credit) splits its difference:
  the **realised** part on 7020 is (rate of the side debited - rate of the
  side credited) x the foreign amount, rounded once, half away from zero; the
  rest is **rounding** on 7050. Each is only posted when it isn't 0.00. The
  payment, application or refund keeps both (`realisedGain`,
  `roundingGain`); ones from before keep all of it as realised (rounding
  0.00). Voiding or removing posts the exact reversal, 7050 included.
  (Transfers out of a foreign-currency bank account, FXB5, settle no
  document, so their gain or loss stays all on 7020.)
- In a payment for several documents each document has its own realised gain
  and its own rounding; the last part still takes what's left of the bank
  line, so its rounding includes that cent (MC20, MC38).
- **Revaluing accounts receivable or payable** in a currency revalues each
  open invoice, bill, credit note, supplier credit note and customer
  overpayment on its own: (closing rate - its own rate) x its open foreign
  amount, **rounded to cents one document at a time** (ERP software's help
  doesn't say how it rounds; this is the choice made). Credit notes and
  overpayments count as negative amounts. The account and currency's total
  is the sum; it can differ by a cent or two from revaluing the currency's
  total (MC39). Each document gets its own pair of lines (the control
  account and 7000 or 7010) and is listed on the revaluation; the documents
  must agree with the ledger (period close's check), or it's refused.
  Foreign-currency bank and other accounts are still revalued as one balance
  each (F1-F7). Every revaluation still reverses the next day, so a
  document's "last revaluation's rate" never applies; revaluing again before
  an earlier one is reversed is refused (MC42).
- The FX revaluation screen lists the open documents under each account and
  currency, and each past revaluation's documents with their rates and
  gains or losses.

Setup (1): 1000 (NZD), 1030 USD account, 1100, 2000, 4000, 6040, 7020, 7050;
customer Acme Inc (USD) and supplier Amazon Web Services (USD); everything
zero-rated or no tax. USD 10.05 at 1.5 is 15.075 -> **15.08** and at 1.60 is
**16.08**, but (1.60 - 1.5) x 10.05 = 1.005 -> **1.01**: a cent of rounding.

| ID | What happens | Result |
| --- | --- | --- |
| MC31 | The chart of accounts; an organisation from before migration 0045 whose 7050 is already "Donations" | A new organisation has **7050 Rounding gains and losses** (other income). The older one gets it at **7051**; 7050 Donations is left alone |
| MC32 | INV-0001, 1 Jul 2026, USD 10.05 at **1.5** (NZD 15.08); paid in full on 10 Jul into 1000 at **1.60**; voided on 11 Jul and paid again that day | Bank **16.08**, cleared **15.08**; realised gain **1.01**, rounding loss **0.01**: Dr 1000 16.08 / Cr 1100 15.08 (USD 10.05) / Cr 7020 1.01 / Dr 7050 0.01. Voiding posts the exact reversal (Cr 7050 0.01); paid again, the same |
| MC33 | Bill AWS-1, 1 Jul, USD 10.05 at 1.5 (NZD 15.08), paid on 10 Jul from 1000 at 1.60 | Bank **16.08**, cleared **15.08**; realised loss **1.01** ((1.5 - 1.60) x 10.05), rounding gain **0.01**: Dr 2000 15.08 (USD 10.05) / Cr 1000 16.08 / Dr 7020 1.01 / Cr 7050 0.01 |
| MC34 | CN-0001, 3 Jul, USD 10.05 at 1.5 (NZD 15.08); INV-0003, 4 Jul, USD 20.00 at 1.60 (NZD 32.00); CN-0001 applied to INV-0003 on 15 Jul; removed on 16 Jul and applied again | The credit's side **15.08**, the invoice's 32.00 x 10.05 / 20.00 = **16.08**; realised loss **1.01**, rounding gain **0.01**: Dr 1100 15.08 (USD 10.05) / Cr 1100 16.08 (USD 10.05) / Dr 7020 1.01 / Cr 7050 0.01. INV-0003 due **USD 9.95 = NZD 15.92**. Removing posts the exact reversal; applied again, the same |
| MC35 | INV-0004, 5 Jul, USD 10.00 at 1.60 (NZD 16.00); Acme pays USD **20.05** on 6 Jul into 1000 at **1.5**; INV-0005, 7 Jul, USD 10.05 at 1.60 (NZD 16.08); the USD 10.05 overpayment applied to it on 20 Jul | Payment: bank 30.075 -> **30.08**, overpayment USD 10.05 = **15.08**, the invoice part 15.00 clears 16.00: realised loss **1.00**, no rounding: Dr 1000 30.08 / Cr 1100 16.00 (USD 10.00) / Cr 1100 15.08 (USD 10.05) / Dr 7020 1.00. Applying: the overpayment's side **15.08**, INV-0005's **16.08**; realised loss **1.01**, rounding gain **0.01**: Dr 1100 15.08 / Cr 1100 16.08 / Dr 7020 1.01 / Cr 7050 0.01 |
| MC36 | CN-0002, 8 Jul, USD 10.05 at 1.60 (NZD 16.08), refunded on 21 Jul from 1000 at 1.5; supplier credit note AWS-CR1, 9 Jul, USD 10.05 at 1.5 (NZD 15.08), refunded by AWS on 22 Jul into 1000 at 1.60 | CN-0002: bank **15.08**, carrying **16.08**; realised gain **1.01** ((1.60 - 1.5) x 10.05), rounding loss **0.01**: Dr 1100 16.08 (USD 10.05) / Cr 1000 15.08 / Cr 7020 1.01 / Dr 7050 0.01. AWS-CR1: bank **16.08**, carrying **15.08**; realised gain **1.01**, rounding loss **0.01**: Dr 1000 16.08 / Cr 2000 15.08 (USD 10.05) / Cr 7020 1.01 / Dr 7050 0.01 |
| MC37 | Supplier credit note AWS-CR2, 10 Jul, USD 10.05 at 1.60 (NZD 16.08); bill AWS-2, 10 Jul, USD 20.00 at 1.5 (NZD 30.00); AWS-CR2 applied to AWS-2 on 23 Jul | The bill's side 30.00 x 10.05 / 20.00 = 15.075 -> **15.08**, the credit's **16.08**; realised loss **1.01** ((1.5 - 1.60) x 10.05), rounding gain **0.01**: Dr 2000 15.08 / Cr 2000 16.08 / Dr 7020 1.01 / Cr 7050 0.01 |
| MC38 | Bills AWS-3 and AWS-4, 11 Jul, USD 10.05 each at 1.5 (NZD 15.08 each), paid together on 25 Jul from 1000 at 1.60 (USD 20.10) | Bank 20.10 x 1.60 = **32.16**; each part **16.08** clears **15.08**, with its own realised loss **1.01** and rounding gain **0.01**: Dr 2000 15.08 / Dr 7020 1.01 / Cr 7050 0.01 / Dr 2000 15.08 / Dr 7020 1.01 / Cr 7050 0.01 / Cr 1000 32.16. Trial balance at 31 Jul: 7020 debit **4.03**, 7050 credit **0.03** |

Setup (2), a second organisation: 1000, 1030 USD account, 1100, 2000, 4000,
6040, 7000, 7010, 7020; Acme Inc (USD) and Amazon Web Services (USD). Open on
31 Jul 2026: INV-0001 (1 Jul) and INV-0002 (2 Jul), USD 10.01 each at 1.5
(NZD 15.02 each); INV-0003, 3 Jul, USD 100.00 at 1.62 (162.00); CN-0001, 4
Jul, USD 20.00 at 1.60 (32.00), unused; INV-0004, 5 Jul, USD 50.00 at 1.60,
paid with USD 60.00 on 6 Jul into 1030 at 1.64 (NZD 98.40), leaving an
overpayment of USD 10.00 = 16.40; bills AWS-1 and AWS-2, 1 and 2 Jul, USD
10.01 each at 1.5 (15.02 each); supplier credit note AWS-CR1, 3 Jul, USD
5.00 at 1.70 (8.50), unused.

| ID | What happens | Result |
| --- | --- | --- |
| MC39 | Revaluation on 31 Jul at **1.55** (reversal 1 Aug) of 1030, 1100 USD and 2000 USD | 1030 (one balance): USD 60.00, carrying 98.40, revalued 93.00, **-5.40**. 1100 USD, one document at a time: INV-0001 (1.55 - 1.5) x 10.01 = 0.5005 -> **+0.50**, INV-0002 **+0.50**, INV-0003 (1.55 - 1.62) x 100.00 = **-7.00**, CN-0001 (1.55 - 1.60) x -20.00 = **+1.00**, the overpayment (1.55 - 1.64) x -10.00 = **+0.90**: USD **90.02**, carrying **143.64**, **-4.10**, revalued **139.54** (the currency's total at 1.55, 90.02 x 1.55 = 139.53, would have given -4.11). 2000 USD: AWS-1 **+0.50**, AWS-2 **+0.50**, AWS-CR1 (1.55 - 1.70) x -5.00 = **+0.75**: USD 15.02, carrying 21.54, **+1.75** owed (a loss), revalued 23.29 (not 1.74). Journal: Cr 1030 5.40 / Dr 7010 5.40; Dr 1100 0.50 / Cr 7000 0.50 (INV-0001); the same for INV-0002; Cr 1100 7.00 / Dr 7010 7.00 (INV-0003); Dr 1100 1.00 / Cr 7000 1.00 (CN-0001); Dr 1100 0.90 / Cr 7000 0.90 (the overpayment); Cr 2000 0.50 / Dr 7010 0.50 (AWS-1); the same for AWS-2; Cr 2000 0.75 / Dr 7010 0.75 (AWS-CR1). Reversed on 1 Aug. The revaluation lists every document with its rate |
| MC40 | The FX revaluation screen on 30 Jul | Under 1100 USD (USD 90.02, NZD 143.64): INV-0001, INV-0002, INV-0003, CN-0001 (-20.00, -32.00, at 1.6) and "Overpayment on INV-0004" (-10.00, -16.40, at 1.64), by date; under 2000 USD (USD 15.02, NZD 21.54): AWS-1, AWS-2, AWS-CR1 |
| MC41 | As at 31 Jul, then 1 Aug | Aged receivables **143.64** with the revaluation **-4.10** beside it; aged payables' revaluation **1.75**, 2000 **23.29**, difference 0.00; period close's FX, receivables and payables checks pass. Trial balance 31 Jul: 7000 credit **2.90**, 7010 debit **14.15**, 1100 **139.54**; 1 Aug: 7000 and 7010 nothing, 1100 **143.64** |
| MC42 | Refused, nothing posted | 1100 USD again on 31 Jul ("already revalued"); on 15 Aug with USD 90.00 typed ("the ledger has USD 90.02 open on 2026-08-15, not 90.00"); 1100 EUR ("nothing open in EUR"). After revaluing 2000 USD on 15 Aug with the reversal on 1 Sep, revaluing it on 31 Aug: "Account 2000 USD was revalued on 2026-08-15 (FX-MID), and that isn't reversed until 2026-09-01. Revaluing it again before then isn't supported yet." |
| MC43 | INV-0003 paid on 3 Aug into 1000 at 1.55 (after the reversal) | Still cleared at its own rate: bank **155.00**, cleared **162.00**, realised loss **7.00**, no rounding: Dr 1000 155.00 / Cr 1100 162.00 (USD 100.00) / Dr 7020 7.00 |

Tests: `tests/integration/multi-currency-rounding.test.ts` (MC31-MC43),
`tests/unit/fx-rounding.test.ts`, and MC4, MC8, MC13, MC19 and MC20 in their
own tests.

### Currency exchange rates list (examples not yet approved by the owner)

Built overnight (1 Oct 2026) following common practice, as the owner asked. ERP software
keeps a **Currency Exchange Rates** list: a rate for each currency pair with an **effective date**, and when a transaction is entered "the
exchange rate defaults to the rate in effect on the transaction date", which
can be changed on the transaction (ERP software help, *Currency Exchange Rates*,
*Setting Exchange Rates Directly on Transactions*, *Currency Exchange Rate
Integration*; sections N1404249, N1404429 and N564637). Its daily feed
(Currency Exchange Rate Integration) comes from paid providers (HSBC,
Xignite), so it isn't copied; whether to add a free feed is the owner's decision
(question 6). In Tohyee:

- **Accounting › Exchange rates**: for each foreign currency, rates with the
  date each takes effect, **NZD per 1 unit** (the direction of every
  document's rate), up to 8 decimal places, with an optional note (e.g.
  "RBNZ"). Bookkeepers, admins and owners add them (the role that posts FX
  revaluations); viewers see them. Each is audited (who and when). The base
  currency, unknown currencies, a zero rate, more than 8 decimal places and
  impossible dates are refused.
- **Never changed or deleted** (the database checks): a correction is a
  newer entry for the same date (for one date, the one added last wins) or
  archiving the wrong one, which is kept with who archived it. Documents
  that already took a rate keep it.
- **Default rate**: a new foreign-currency invoice, bill, credit note,
  supplier credit note, payment (one or several documents), refund, bank
  statement line, accepted quote or copied purchase order starts with the
  list's rate **in effect on its date** (the latest entry on or before it);
  with none, the last rate used in the books on or before it (MC3, D4); with
  neither, it must be typed (MC2). A typed rate always wins.
- **Repeating invoices and bills** in a foreign currency are approved
  automatically (when set to) only when the list has a rate effective on the
  document's date, which it took; otherwise it's left as a draft at the last
  rate used and the history says why. ERP software's help doesn't say which rate
  memorized transactions use; taking the rate in effect on the new
  document's date, as for any new transaction, is the choice made
  (question 9).
- **Pasting several** (one command, all or nothing): one per line,
  "currency, effective date, rate" and an optional note, with commas or tabs
  (rows copied from a spreadsheet), dates as YYYY-MM-DD or DD/MM/YYYY, and a
  heading line skipped.
- **FX revaluation** starts each closing rate as the list's rate in effect on
  the revaluation date, when there is one (it can be changed or cleared).

Setup: 1000 (NZD), 1030 USD account, 1100, 2000, 4000, 6040, 7020; customer
Acme Inc (USD); suppliers Amazon Web Services (USD) and Bristol Ltd (GBP);
nothing posted before; all zero-rated or no tax.

| ID | What happens | Result |
| --- | --- | --- |
| MC46 | A bookkeeper adds USD **1.60** effective 1 Jul 2026 (note "RBNZ"), USD **1.65** effective 1 Aug and EUR **1.80** effective 1 Jul | Added, each with an audit event (who, when). Refused: NZD ("NZD is the base currency, so it has no exchange rate"), "XYZ", a rate of 0, 1.123456789 (more than 8 places), 30 Feb. A viewer is refused (403). The same idempotency key again returns the same entry; with another rate it's refused. In effect on 15 Jul: **USD 1.60, EUR 1.80**, GBP none |
| MC47 | USD **1.66** effective 1 Aug added later (a typo), then archived | While it's there, 15 Aug takes **1.66** (the newest for that date). Archived: 15 Aug takes **1.65** again; 1.66 stays in the list as archived by the bookkeeper; archiving it again is refused. The database refuses changing a rate, un-archiving, deleting and emptying the table, and a NZD entry |
| MC48 | INV-0001 for Acme, 10 Jul, USD 1,000.00 at **1.70** typed; INV-0002, 15 Jul, USD 500.00 no rate typed; INV-0003, 5 Aug, USD 200.00 no rate; INV-0004, 6 Aug, USD 100.00 at **1.62** typed | INV-0001 NZD **1,700.00** (1.70 is now the last USD rate used). INV-0002 takes the list's **1.60** (effective 1 Jul), not the last used 1.70: NZD **800.00**, Dr 1100 800.00 (USD 500.00) / Cr 4000 800.00. INV-0003: **1.65**, NZD **330.00**. INV-0004: the typed **1.62**, NZD **162.00** |
| MC49 | Bill BR-1 from Bristol (GBP), 1 Jul, GBP 100.00, no rate typed; again at **2.10**; BR-2, 20 Jul, GBP 50.00, no rate; a USD bill dated 20 Jun, no rate | BR-1 refused ("Type the exchange rate for this bill (NZD per 1 GBP): no GBP rate has been used on or before 2026-07-01 yet, and the exchange rates list … has none effective by then"); at 2.10: NZD **210.00**. BR-2 takes **2.10** (no GBP in the list, so the last rate used): NZD **105.00**. The USD bill on 20 Jun is refused (before the list's first USD entry and before any USD was used) |
| MC50 | Acme pays INV-0002 (USD 500.00 = NZD 800.00) on 12 Aug into 1030, no rate typed; a USD statement line on 1030, 20 Aug, +100.00, matched to INV-0003 with no rate typed | Payment at **1.65**: Dr 1030 **825.00** (USD 500.00 at 1.65) / Cr 1100 800.00 (USD 500.00) / Cr 7020 **25.00**. The statement line shows **1.65** from the list (effective 1 Aug) and NZD **165.00**; matched, INV-0003 due **USD 100.00 = NZD 165.00**, no gain (its own rate) |
| MC51 | A quote for Acme, 25 Jul, USD 400.00, accepted on 3 Aug with no rate; a purchase order to AWS, 25 Jul, 3 x USD 20.00, approved and copied to bill AWS-PO1 dated 3 Aug with no rate | Both take the rate for the new document's date, **1.65** (as is common's bill made from a purchase order has its own rate): the draft invoice NZD **660.00**, the draft bill NZD **99.00** |
| MC52 | A monthly repeating invoice for Acme from 31 Jul, USD 100.00, saved as "approve"; the job runs on 31 Aug. A monthly repeating bill from Bristol from 31 Jul, "BR-{month}", GBP 40.00 to 6040, "approve"; the job runs on 31 Jul, then GBP **2.05** effective 1 Aug is added and it runs on 31 Aug | Invoices: 31 Jul at **1.60**, approved: Dr 1100 **160.00** (USD 100.00) / Cr 4000 160.00; 31 Aug at **1.65**, approved, NZD **165.00**. Bill 31 Jul: no GBP in the list, so a **draft** at 2.10 (NZD 84.00), history: "Left as a draft: The exchange rates list has no GBP rate effective on or before 2026-07-31, so this bill took the last GBP rate used (2.1). Check its rate, then approve it; or add rates under Accounting › Exchange rates." Bill 31 Aug at **2.05**, approved: Dr 6040 **82.00** / Cr 2000 82.00 (GBP 40.00) |
| MC53 | Pasted: "Currency,Date,Rate,Note" / "USD,31/08/2026,1.62,RBNZ month end" / (blank) / "EUR[tab]2026-08-31[tab]1.85"; and a paste whose line 2 is "USD, 2026-08-31, abc" | Two entries added: USD **1.62** and EUR **1.85**, effective 31 Aug (the heading and blank line skipped). The bad paste adds nothing ("Line 2: The rate must be a plain number…"). The revaluation on 31 Aug suggests **1.62** for USD (30 Aug would be 1.65), and a new USD document dated 31 Aug takes 1.62 |

Tests: `tests/integration/fx-rate-table.test.ts` (MC46-MC53),
`tests/unit/fx-rate-text.test.ts` (MC48, MC53).

### Projects and CRM opportunities in a foreign currency (examples not yet approved by the owner)

Built overnight (1 Oct 2026) following common practice, as the owner asked. In ERP software
a new transaction starts in the customer's currency, and a project and its transactions share one currency (ERP software help,,
section_N1404249, section_4369706980 and section_3752834264): a project for a customer in
another currency is in that currency, its billing rates (time, fixed fees)
are set in it, and the invoices made from it are in it, so nothing charged
is converted from NZD. Staff costs stay in the base currency. So, in Tohyee:

- **A project is in its customer's currency** (PJ1): taken from the customer
  when it's created, never typed (the database checks). Its hourly rates,
  fixed prices and estimate are in it. Existing projects are in their
  customer's currency (NZD for NZD customers).
- A project's currency **can't change once it has tasks, time, expenses or
  invoices** (moving it to a customer in another currency is refused before
  then too: its customer can't change once it has invoices, PJ); a
  customer's currency can't change once it has projects or opportunities
  (as MC1 for documents). The database refuses both.
- **Staff cost rates and costs stay NZD** (PJ3), and so do expense costs
  (the line's NZD net amount, PJ4).
- **Invoicing a foreign project** (PJ6) makes a draft invoice in its
  currency, like any foreign-currency invoice (MC2): the rate typed, or else
  the one a new invoice for that date starts with (MC3); any GST code, as on
  any foreign-currency invoice (revised 1 Oct 2026, MC71); nothing posts
  until it's approved.
- **Profitability** (PJ9): invoiced, on draft invoices, unbilled, written
  off and the estimate are in the project's currency; **invoiced (NZD)** is
  the approved invoices' NZD subtotals at their own rates (what the ledger
  has in 4000); costs and **profit (invoiced NZD less costs)** are NZD. The
  report's totals are NZD: invoiced (NZD), costs and profit of every
  project, and what's still to invoice of the NZD projects, with a line per
  other currency for its projects' amounts (never added to NZD).
- **Chargeable expenses on a foreign project are refused** (smallest safe
  choice): the cost is NZD and which rate would turn it into USD for the
  invoice isn't settled. Link it as not chargeable (a cost only) and charge
  for it as a fixed price task. The database refuses it too.
- **CRM**: an opportunity is in its company's currency (its amount too),
  following its company if that changes, until it has made its invoice. The
  pipeline totals each currency on its own; a company's open pipeline is in
  its currency. A **won opportunity's invoice** (CRM5) is a draft in that
  currency at the rate typed or else the usual starting rate, with the same
  **standard GST code** as an NZD opportunity's invoice (CRM5; no tax if
  there's none). Revised 1 Oct 2026: it used to be zero-rated, when only
  zero-rated, exempt or no GST could be on a foreign-currency invoice; now
  standard-rated GST works (MC71). It's a draft, so an export can be changed
  to ZERO before it's approved.

Setup: GST on the invoice basis; 1000, 1100, 4000, 6040; customers **Acme
Inc (USD)** and **Harbour Cafe** (NZD), supplier Paw Supplies (NZD); the owner's
staff cost rate **NZD 40.00** an hour; no USD rate used yet.

| ID | What happens | Result |
| --- | --- | --- |
| MC61 | Projects: "Website build" for Acme, estimate 3,000.00; "Cafe menu" for Harbour Cafe | Website build is **USD** (estimate **USD 3,000.00**), Cafe menu **NZD**; nothing posts. Changing Acme's currency is now refused ("Acme Inc has projects or CRM opportunities in USD, so its currency can't change…"), by the database too; so is setting Website build's currency to NZD in the database ("This contact's documents are in USD, not NZD"). A project for Yamato KK (JPY) is refused: MC70 |
| MC62 | Tasks: Development, hourly **USD 120.00**; Setup, fixed **USD 500.00**. The owner records 2 h 30 min of Development on 1 Jul 2026; on Cafe menu, Design hourly 90.00 and 1 h of the owner's time on 2 Jul | the owner's entry costs **NZD 100.00** (150 x 40.00 / 60, her NZD cost rate). Website build unbilled **USD 800.00** (300.00 time + 500.00 fixed); Cafe menu unbilled **90.00** (NZD), cost 40.00 |
| MC63 | Bill PS-1 from Paw Supplies, 3 Jul, "Hosting" 50.00 + GST to 6040, approved; linked to Website build | Chargeable: refused ("Project Website build is in USD, and expense costs are in NZD. Charging an expense on a USD project isn't supported yet…"), and by the database. Not chargeable: linked at cost **NZD 50.00**; making it chargeable later is refused. Nothing posts |
| MC64 | Invoice everything unbilled on Website build, 10 Jul, to 4000 | (With GST (standard) it was refused; revised 1 Oct 2026, it works as MC71.) ZERO with no rate typed (no USD rate used yet): refused ("Type the exchange rate…"); nothing is linked. ZERO at **1.60**: a **draft USD invoice** for Acme: "Development (2 h 30 min)" 2.5 x **120.00** = **300.00**, "Setup" 1 x **500.00**: **USD 800.00**, no GST, NZD **1,280.00** (480.00 + 800.00); unbilled USD 0.00. Approved: Dr 1100 **1,280.00 (USD 800.00)** / Cr 4000 **1,280.00** |
| MC65 | 1 h more Development on 12 Jul, invoiced on 20 Jul (ZERO) with no rate typed, and approved | Takes **1.60**, the rate a new USD invoice dated 20 Jul starts with (MC3; MC64's): "Development (1 h)" **USD 120.00** = NZD **192.00**: Dr 1100 192.00 (USD 120.00) / Cr 4000 192.00 |
| MC66 | Project profitability and the time report for July 2026 | Website build: invoiced **USD 920.00**, invoiced (NZD) **1,472.00**; costs **NZD 190.00** (time 3 h 30 min, 140.00, plus hosting 50.00); profit **NZD 1,282.00**; unbilled **USD 0.00**; estimate USD 3,000.00, **USD 2,080.00** left. Cafe menu: costs 40.00, profit **-40.00**, unbilled **90.00**. Totals (NZD): invoiced **1,472.00**, costs **230.00**, profit **1,242.00**, unbilled **90.00** (NZD projects); USD projects: invoiced USD 920.00, unbilled USD 0.00. 4000 on the trial balance is 1,472.00. Time report: The owner 4 h 30 min, cost **NZD 180.00** |
| MC67 | Currency locks | Website build can't move to Harbour Cafe (it has invoices). "Discovery" for Acme with a task Workshop (fixed USD 200.00) can't move to Harbour Cafe ("…has tasks, time or expenses in USD, so it can't move to a customer in NZD…"); the database refuses its currency changing too. "Scoping" for Acme, with nothing on it, moves to Harbour Cafe and is then **NZD** |
| MC68 | CRM on. Opportunities "Annual retainer" for Acme 2,000.00 and "Menu reprint" for Harbour Cafe 500.00, both New | Annual retainer is **USD 2,000.00**, Menu reprint **NZD 500.00**; the New column totals **NZD 500.00 + USD 2,000.00** (never added together); Acme's open pipeline **USD 2,000.00**. Moved to Acme, Menu reprint is USD 500.00; moved back, NZD 500.00. For Yamato KK (JPY) 1000.50 is refused ("…no cents…"), 1000 works |
| MC69 | Annual retainer and Menu reprint marked Won and invoiced (today); "Logo licence" for Acme, USD 100.00, Won, invoiced with the rate **1.58** typed | Annual retainer (revised 1 Oct 2026): a **draft USD invoice**, 1 x USD 2,000.00 to 4000, **GST** (the standard code, as CRM5), at **1.60** (the last USD rate used, MC65's): USD 2,000.00 + GST 300.00 = **USD 2,300.00**; NZD 3,200.00 + GST **480.00** = **3,680.00** (MC71); nothing posts; again returns the same invoice; its company can't change now (the database refuses too). Logo licence: USD 115.00 at 1.58 = NZD 158.00 + GST **23.70** = **181.70**. Menu reprint: NZD with GST, as CRM5 (575.00); a rate typed for it is refused ("…in NZD, so its invoice has no exchange rate"). In an organisation with no USD rate used, a USD opportunity's invoice without a rate is refused ("Type the exchange rate…") |
| MC70 | Refused rather than guessed, nothing posted | A project for Yamato KK (JPY: "…which has no cents. Projects in JPY aren't supported yet…"); chargeable expenses on a USD project (MC63); invoicing a USD project, or a USD opportunity, while sales count for GST when paid (the payments basis, as MC11) |

Tests: `tests/integration/multi-currency-projects.test.ts` (MC61-MC70).

### Standard-rated GST on foreign-currency documents (examples not yet approved by the owner)

Built overnight (1 Oct 2026) following common practice and IRD, settling question 1
below. ERP software calculates tax on a foreign-currency transaction in the
transaction's currency, and the base-currency tax is that tax converted at
the transaction's own exchange rate (ERP software help, section_1524036773 and
section_0911063515). IRD's guidance (BR Pub 04/01, GST Act s 77, cited
above) is that amounts in a foreign currency are converted to NZD at the
time of supply; in Tohyee that's the document's rate, the rate for its date.
So:

- **Any GST code** can be on a foreign-currency invoice, credit note, bill or
  supplier credit note, and on the quotes, repeating invoices and bills,
  purchase orders, projects and CRM opportunities they're made from:
  standard-rated (GST, and any other standard-rated code), zero-rated,
  exempt or none.
- **GST is worked out in the document's currency** exactly as on an NZD
  document: per line, exclusive (line x rate) or inclusive (line x rate /
  (1 + rate)), rounded to cents half away from zero (I1-I6).
- **Converting to NZD** is as before (MC4): each line's net amount and its GST
  are each x the document's rate, rounded once to cents; the NZD GST is the
  sum of the lines' NZD GST, and the NZD total the sum of the lines. So the
  journal balances exactly: Dr (Cr) the control account the NZD total with
  the foreign total beside it, Cr (Dr) income or expense the NZD net, Cr (Dr)
  **2100 GST the NZD GST, with no foreign amount**. When the lines' NZD
  total isn't the foreign total x the rate (each line is rounded), that
  cent stays in the document's carrying value and is **rounding** (7050)
  when it's settled (MC73); GST is never adjusted to absorb it.
- **GST never changes after the document**: payments, credit applied,
  refunds, revaluations and their reversals post no GST, and realised and
  unrealised gains and losses have none (ERP software's are the same). GST is
  owed to IRD in NZD, so 2100 is an NZD account and is never revalued.
- **Revaluation** of receivables and payables (MC39) revalues each document's
  whole open foreign amount, GST included, since what's owed is the gross
  amount (MC78).
- **GST return**: on the invoice basis a foreign-currency document counts its
  NZD amounts from the document: Box 5 or 11 the NZD total including GST,
  and its NZD GST in the GST on transactions (MC77). On the payments or
  hybrid basis a foreign-currency bill counts its share of the bill's NZD
  total at the bill's rate (MC11), and now its GST: its NZD GST x the share
  (split as G12). The payment's rate doesn't matter, and the realised gain
  or loss is in no box (MC80). The IR546 basis-change adjustment uses the
  NZD GST share of what's still owed (MC81). Foreign-currency sales on the
  payments basis stay refused (question 2, MC82).
- **GST audit report**: foreign-currency documents are listed with their NZD
  amounts and GST (MC77).
- **Screens**: an invoice, credit note, bill or supplier credit note in
  another currency shows its GST in its currency, and beside it the exchange
  rate, the **GST (NZD)**, the total (NZD) and what's due or remaining (NZD,
  at its rate).
- **Still refused**: standard-rated GST on foreign-currency spend and receive
  money (FXB4; they convert the total as well as each line, so their GST
  would need its own rounding rule; MC83), the reverse charge on imported
  services (not built in any currency), and foreign-currency sales on the
  payments basis (MC82).

Setup (A, invoice basis): 1000 (NZD), 1030 USD account, 1100, 2000, 2100 GST,
4000, 6040, 7000, 7010, 7020, 7050; customers Acme Inc (USD) and Koru Ltd
(NZD); supplier Amazon Web Services (USD). All exclusive at GST 15% unless
stated.

| ID | What happens | Result |
| --- | --- | --- |
| MC71 | INV-0001 for Acme, 1 Jul 2026: 1 x USD 1,000.00, 4000, GST, at **1.60** | USD 1,000.00 + GST **150.00** = **1,150.00**. NZD: net 1,600.00, GST 150.00 x 1.60 = **240.00**, total **1,840.00**. Journal: Dr 1100 **1,840.00 (USD 1,150.00)** / Cr 4000 **1,600.00** / Cr 2100 **240.00** (NZD only) |
| MC72 | INV-0002, 2 Jul, tax inclusive: 1 x USD 230.00, GST, at **1.65** | GST 230.00 x 0.15 / 1.15 = **30.00**, net 200.00. NZD: net **330.00**, GST **49.50**, total **379.50**: Dr 1100 379.50 (USD 230.00) / Cr 4000 330.00 / Cr 2100 49.50 |
| MC73 | INV-0003, 3 Jul: three lines of USD 10.07, GST, at **1.5**; paid in full the same day, USD 34.74 into 1000 at 1.5 | Each line's GST 1.5105 -> **1.51**: USD 30.21 + 4.53 = **34.74**. Each line in NZD: net 15.105 -> **15.11**, GST 2.265 -> **2.27**: NZD 45.33 + GST **6.81** = **52.14** (not 34.74 x 1.5 = 52.11, and not 4.53 x 1.5 = 6.80 of GST). Journal: Dr 1100 52.14 (USD 34.74) / Cr 4000 45.33 / Cr 2100 6.81. Payment: bank **52.11**, cleared **52.14**, no realised gain (same rate), a **rounding loss of 0.03**: Dr 1000 52.11 / Cr 1100 52.14 (USD 34.74) / Dr 7050 0.03. The GST stays **6.81** |
| MC74 | CN-0001 for Acme, 10 Jul: 1 x USD 100.00, GST, at **1.62**; applied to INV-0001 on 12 Jul | USD **115.00**; NZD 162.00 + GST **24.30** = **186.30**: Dr 4000 162.00 / Dr 2100 24.30 / Cr 1100 186.30 (USD 115.00). Applying: the credit's side **186.30**, the invoice's 1,840.00 x 115 / 1,150 = **184.00**, realised gain **2.30** ((1.62 - 1.60) x 115.00), no GST: Dr 1100 186.30 (USD 115.00) / Cr 1100 184.00 (USD 115.00) / Cr 7020 2.30. INV-0001 due **USD 1,035.00 = NZD 1,656.00** |
| MC75 | Bill AWS-1, 5 Jul: 1 x USD 200.00 to 6040, GST, at **1.60**; paid in full on 20 Jul from 1000 at **1.70** | USD **230.00**; NZD 320.00 + GST **48.00** = **368.00**: Dr 6040 320.00 / Dr 2100 48.00 / Cr 2000 368.00 (USD 230.00). Payment: bank 230.00 x 1.70 = **391.00**, cleared **368.00**, realised loss **23.00** and no GST line: Dr 2000 368.00 (USD 230.00) / Dr 7020 23.00 / Cr 1000 391.00. The bill's GST stays **48.00** |
| MC76 | Supplier credit note AWS-CR1, 8 Jul: 1 x USD 20.00 to 6040, GST, at 1.60 | USD **23.00**; NZD 32.00 + GST **4.80** = **36.80**: Dr 2000 36.80 (USD 23.00) / Cr 6040 32.00 / Cr 2100 4.80 |
| MC77 | Koru's INV-0004 (NZD), 4 Jul: 100.00 + GST; the July GST return (invoice basis) and GST audit report | Box 5 **2,200.34** (1,840.00 + 379.50 + 52.14 + 115.00 - 186.30), Box 6 0.00, Box 8 = 2,200.34 x 3 / 23 = **287.00**; Box 11 **331.20** (368.00 - 36.80), Box 12 **43.20**. GST on transactions: sales **287.01** (240.00 + 49.50 + 6.81 + 15.00 - 24.30; a cent from Box 8, as with NZD documents), purchases **43.20**. The audit report lists INV-0001 **1,840.00** (GST 240.00), INV-0002 379.50 (49.50), INV-0003 52.14 (6.81), INV-0004 115.00 (15.00), CN-0001 -186.30 (-24.30); AWS-1 368.00 (48.00), AWS-CR1 -36.80 (-4.80). Trial balance at 31 Jul balances; 2100 credit **243.81** (287.01 - 43.20) |
| MC78 | Revaluation of 1100 USD on 31 Jul at **1.70** (reversal 1 Aug) | INV-0001's open USD 1,035.00 (GST included) at 1.60: (1.70 - 1.60) x 1,035.00 = **+103.50**; INV-0002's USD 230.00 at 1.65: **+11.50**. USD **1,265.00**, carrying **2,035.50**, revalued **2,150.50**, **+115.00**: Dr 1100 103.50 / Cr 7000 103.50; Dr 1100 11.50 / Cr 7000 11.50. No 2100 line: 2100 is still **243.81**, and the July return is unchanged (Box 5 2,200.34) |
| MC79 | A quote for Acme, 3 Aug, 1 x USD 100.00, GST, accepted on 5 Aug at **1.70**; a purchase order to AWS, 3 Aug, 2 x USD 20.00, GST, approved and copied to bill AWS-PO1 dated 6 Aug at **1.70**; a repeating invoice for Acme, 1 x USD 100.00, GST | Quote **USD 115.00** (GST 15.00), posts nothing; its invoice NZD 170.00 + GST **25.50** = **195.50**: Dr 1100 195.50 (USD 115.00) / Cr 4000 170.00 / Cr 2100 25.50. Order **USD 46.00** (GST 6.00); the bill NZD 68.00 + GST **10.20** = **78.20**: Dr 6040 68.00 / Dr 2100 10.20 / Cr 2000 78.20 (USD 46.00). The repeating invoice saves as **USD 115.00** (GST 15.00). (A project's invoice and a CRM opportunity's are the same: MC64, MC69) |

Setup (B, hybrid basis): 1000, 1030 USD account; Acme Inc (USD) and Amazon
Web Services (USD).

| ID | What happens | Result |
| --- | --- | --- |
| MC80 | INV-0001 for Acme, 2 Aug: USD 100.00 + GST at **1.60**; bill AWS-2, 1 Aug: USD 200.00 + GST at **1.60**; USD 115.00 (half) of AWS-2 paid on 10 Aug from 1030 at **1.70**; the August return | INV-0001 NZD 160.00 + GST **24.00** = **184.00**. AWS-2 NZD 320.00 + GST 48.00 = **368.00**. Payment: bank **195.50** (USD 115.00 at 1.70), cleared 368.00 x 115 / 230 = **184.00**, realised loss **11.50**: Dr 2000 184.00 (USD 115.00) / Dr 7020 11.50 / Cr 1030 195.50 (USD 115.00 at 1.70). August: sales when approved, Box 5 **184.00**, Box 8 **24.00**; purchases when paid, AWS-2's share at the bill's rate: settled 115.00 x 368.00 / 230.00 = **184.00**, GST 48.00 x 184.00 / 368.00 = **24.00**: Box 11 **184.00**, Box 12 **24.00**, Box 15 **0.00**. The 11.50 loss is in no box |
| MC81 | August filed on the hybrid basis; the basis then changed to invoice; the September return | At 31 Aug AWS-2 still owes USD 115.00: GST on creditors 115.00 x **48.00** (its NZD GST) / 230.00 = **24.00** (not 115.00 x 30.00 / 230.00 = 15.00 of USD GST); GST on debtors **24.00** (INV-0001). Hybrid -> invoice (IR546): suggested Box 13 **24.00** |

Setup (C, payments basis): as B.

| ID | What happens | Result |
| --- | --- | --- |
| MC82 | A USD invoice and a USD credit note for Acme, 1 Sep, with GST; bill AWS-3, 1 Sep: USD 200.00 + GST at 1.60 (NZD 368.00, GST 48.00), USD 46.00 of it paid on 10 Sep from 1030 at **1.50**; the September return | The invoice and credit note are refused as before ("Foreign-currency invoices aren't supported yet while sales count for GST when they're paid (the payments basis)…", question 2). The bill works; September: Box 5 0.00, Box 11 368.00 x 46 / 230 = **73.60**, Box 12 **9.60** (at the bill's rate, not 1.50) |
| MC84 | An organisation on the invoice basis with INV-0001 (USD 115.00) open changes to the payments basis; later it's paid in September (following common practice, not yet reviewed) | Refused, listing it: "Still open: invoice INV-0001." Invoice -> hybrid is fine. Paid on 10 Sep with August the last return filed: refused until September's return is filed on the basis it's on. An organisation already on the payments basis when one is paid: the return is refused, naming the documents and saying to change the basis back to invoice or hybrid to work it out. No exchange rate is guessed |
| MC83 | Spend money of USD 50.00 inclusive, GST, from 1030 at 1.60 | Still refused: "GST on foreign-currency spend and receive money isn't supported yet…" (FXB4) |

Tests: `tests/integration/multi-currency-gst.test.ts` (MC71-MC84), and
MC2, MC10, MC25, MC64 and MC69 revised in their own tests.

### Not supported yet (refused rather than guessed)

- **Foreign-currency sales while sales count for GST when paid** (the
  payments basis): which NZD value a part payment counts at isn't settled.
  Hybrid and invoice bases work. (Foreign-currency bills on the payments or
  hybrid basis count their share of the bill's NZD value and NZD GST, at the
  bill's rate: MC80, MC82.)
- **Standard-rated GST on foreign-currency spend and receive money** (FXB4,
  MC83), and the **reverse charge on imported services** (in any currency).
- **Prepayments** of foreign-currency invoices, and **supplier
  overpayments** (as in NZD, SP3). (Foreign overpayments and refunds are
  built, MC14-MC19, and payments for several foreign documents, MC20-MC24.)
- **Paying in one currency into (or from) a bank account in a third
  currency** (a USD invoice from the EUR account): refused as is common practice
  (MC30). Also paying NZD documents from a foreign-currency statement line,
  and a foreign-currency document from an NZD statement line (pay it on the
  document, then match the line).
- **Credit applied across currencies**, and a contact's currency changing once
  it has documents.
- Item lines whose price would come from the item on foreign-currency
  documents (item prices are NZD). (Stock items are built: MC29.)
- **Revaluing receivables or payables again before an earlier revaluation of
  them is reversed** (ERP software would revalue from that revaluation's rate;
  Tohyee's reverse the next day), and revaluing a currency whose open
  documents net to 0.00 (MC42).
- **An automatic daily rate feed** (ERP software's Currency Exchange Rate
  Integration uses paid providers); rates are typed or pasted into the list
  (MC46, MC53). A question below.
- **Chargeable expenses on a project in another currency** (MC63), and
  projects in a currency without cents (JPY, XPF; MC70). (Projects and CRM
  opportunities in another currency are built: MC61-MC70.)

### Questions for the owner (multi-currency), decided

The questions asked, and their answers, are kept below.

1. Answered 1 Oct 2026 by following common practice (and IRD's BR Pub 04/01):
   standard-rated GST on foreign-currency invoices, credit notes, bills and
   supplier credit notes is worked out in the document's currency and each
   line's GST converted at the document's rate, rounded to cents; payments
   and revaluations never change it (MC71-MC83; MC2, MC10, MC25, MC64 and
   MC69 revised). Please check the examples. Still open: whether a printed
   tax invoice in USD should also show its GST in NZD (it shows USD only),
   and imported services under the reverse charge and GST on
   foreign-currency spend and receive money, which aren't built.
2. Payments basis: count a part-paid foreign-currency sale at its share of
   the invoice's NZD value (the time-of-supply rate), or at the payment's
   rate?
3. Answered 1 Oct 2026 by following common practice: rounding goes to a separate
   account, 7050 Rounding gains and losses, apart from the realised gain or
   loss on 7020 ((payment rate - document rate) x amount, rounded to cents),
   MC31-MC38 (and MC4 revised). Please check the examples.
4. Answered 1 Oct 2026 by following common practice: receivables and payables are
   revalued per open document (MC39-MC43; MC8 and MC19 revised), each
   rounded to cents on its own (ERP software's help doesn't say how it rounds;
   that was the choice made). Please check the examples.
5. (Answered overnight 1 Oct 2026 by following common practice: foreign refunds,
   overpayments and batch payments are built, MC14-MC24, and a bank account
   in a third currency stays refused, MC30. Please check the examples.)
6. (Answered overnight 1 Oct 2026 by following common practice: a Currency Exchange
   Rates list is built under Accounting › Exchange rates, MC46-MC53, and new
   documents take its rate in effect on their date, else the last rate used.)
   Still yours to decide: ERP software's automatic daily feed uses paid
   providers (HSBC, Xignite), so none is built. Should Tohyee fetch a free
   daily rate into the list (e.g. RBNZ's published rates), or keep rates
   typed and pasted?
7. Refunds (MC16-MC18): ERP software's help doesn't show a customer refund's
   gain or loss in so many words; Tohyee treats a refund like a payment
   (refund rate against the credit's own rate, difference to 7020). Is that
   what you'd expect?
8. Answered 1 Oct 2026 by following common practice: each document in a payment for
   several has its own realised gain and the rounding cent goes to 7050
   (MC20 now posts 3.00 plus a 0.01 rounding loss; MC38). Please check the
   examples.
9. (Answered overnight 1 Oct 2026 by following common practice, whose memorized
   transactions can post automatically: a foreign repeating invoice or bill
   set to "approve" is approved when the exchange rates list has a rate
   effective on its date, and otherwise left as a draft saying why, MC52,
   MC26, MC27.) ERP software's help doesn't say which rate a memorized
   transaction uses; Tohyee takes the rate in effect on the new document's
   date, like any new transaction. Please check.
10. (Answered overnight 1 Oct 2026 by following common practice, whose bill made
    from a purchase order has its own rate: a quote accepted, or a purchase
    order copied, without a rate typed takes the exchange rates list's rate
    in effect on the new document's date, else the last rate used on or
    before it, as for documents entered directly, MC51, MC25, MC28.)
11. Stock on a foreign bill is valued at the bill's rate and never adjusted
    when the bill is paid at another rate (MC29; the difference is realised
    on 7020). ERP software's "bill exchange rate variance" only arises between an
    item receipt and a later bill, which Tohyee doesn't have. OK?
12. (Answered overnight 1 Oct 2026 by following common practice: a project and a
    CRM opportunity are in their customer's currency, and so are their
    invoices, MC61-MC70. Please check the examples; what's still open about
    them is under "Questions for the owner (projects)".)

### Choosing where exchange rates come from

Today rates come from the list under Accounting › Exchange rates: typed,
pasted, or added by the ECB job when it's turned on (FX1). A typed rate on
a document always wins (MC48). Approved documents keep their own rate. No
rate records where it came from, apart from the ECB job's note.

What Inland Revenue says (checked 8 Oct 2026, [Overseas currency conversion to NZ dollars](https://www.ird.govt.nz/managing-my-tax/overseas-currency-conversion-to-nz-dollars)):
- Acceptable sources include rates IRD publishes, the Reserve Bank's, and
  other countries' central banks (so the ECB counts), or another rate that
  suits the transaction.
- Use the same sources and methods over time, and keep a record of why
  if you change.
- Keep a record of each rate's source, type and date.

The wording in #183's suggested warning isn't IRD's own, so the message
below is written from that page.

RBNZ: an R package's documentation
([RBNZ package overview](https://cran.r-project.org/web/packages/RBNZ/vignettes/Overview.html))
says the Reserve Bank's website now blocks automatic downloads unless the
Bank approves your IP address. I couldn't confirm that on the Bank's own
site. So an automatic RBNZ feed may not work for self-hosted servers; RBNZ
rates may need to come in as the Bank's downloaded file.

Answered by the owner, 8 Oct 2026: accountants who use IRD's rates, or any
other set, need a way to **upload a set of rates and make them the
exchange rates for a period**. So besides the daily ECB feed and typed
rates, an organisation can use uploaded rate sets, each named for where it
came from (IRD, RBNZ, a bank, anything) and covering a period.

Setup: Glenmore (NZD, year 1 Apr - 31 Mar) has used **ECB** rates since
1 Jul 2026, and has USD and AUD invoices.

- **FX2** Settings › Exchange rates has **Rate source**: ECB (automatic,
  daily), Uploaded rate sets, or Typed only. Every rate in the list shows
  where it came from (**ECB**, the set's name, or **Typed**). Rates from
  before this change show ECB if the ECB job added them, else Typed.
- **FX3** Uploading a set: name **IRD monthly average**, period **1 Oct -
  31 Oct 2026**, a CSV or Excel file of currency and rate, and which way
  the rates are quoted (foreign currency per NZD 1, or NZD per 1 foreign).
  With the first: USD **0.6045** becomes **1.654260** NZD per USD, AUD
  **0.8950** becomes **1.117318** (1 / rate, to 6 decimal places). A
  preview shows each line ("1 USD = 1.654260 NZD") before it's saved. A
  currency the organisation doesn't use is listed and skipped; a blank or
  non-numeric rate refuses the whole file, naming the row.
- **FX4** With Uploaded rate sets chosen, a document dated in the period
  takes the set's rate for its currency, whatever day it is: an invoice for
  USD 500.00 dated 15 Oct is **NZD 827.13**; a bill for AUD 1,200.00 dated
  31 Oct is **NZD 1,340.78**. A rate typed on the document still wins (the
  bank's settlement rate, say), and the document records **Typed**.
- **FX5** A date outside every uploaded period (say 3 Nov, with no
  November set yet) doesn't carry October's rate forward: the document asks
  for a rate and says "There's no IRD monthly average set for November
  2026 yet." Repeating documents stay as drafts until there is (MC52).
- **FX6** A second set can't overlap a period already covered unless it
  replaces it. Replacing asks for a reason and changes nothing already
  approved (FX8); new documents in the period take the new rates.
- **FX7** Changing the source mid-year (ECB to uploaded sets on 1 Nov 2026)
  asks for a reason and shows: "Inland Revenue asks you to use the same
  exchange rate source over time. This year (from 1 Apr 2026) has used ECB
  rates, so it would use two sources. Keep a note of why you're changing."
  The reason is kept in the history.
- **FX8** Changing the source, or replacing a set, changes nothing already
  in the books: INV-0042 (USD 1,000.00 at **1.6543**, NZD 1,654.30) stays
  exactly as it is. With uploaded sets chosen, the ECB job stops adding
  rates for Glenmore; its earlier rates stay in the list.
- **FX9** **Typed only**: nothing is added automatically; documents work as
  MC48-MC49.

Approved by the owner, 8 Oct 2026 ("Yes, use the suggestions"): a document
dated outside every uploaded period asks for a rate rather than falling back
(FX5), and documents record where their rate came from (FX4). As built
:

- The source is on Accounting › Exchange rates (the page the ECB setting
  was already on), not under Settings.
- A document records **Typed** for a rate typed on it, else the list
  entry's source: **ECB**, the set's name, **Exchange rates list** for a
  rate typed into the list, or **Last rate used**. Invoices, bills, credit
  notes and supplier credit notes record it; payments and refunds don't
  yet. Documents from before this have none.
- FX5 for repeating documents: while there's no set for the date, the
  template can't make the document and tries again on its next run, rather
  than leaving a draft.
- FX6: a set that overlaps one already saved replaces every set it
  overlaps; their rates are archived, so dates they alone covered ask for a
  rate until a set covers them again.
- FX7: a reason is asked for whenever ECB or uploaded sets are in use and
  the source changes (any day of the year), not only part-way through one.
- A file can have currencies Tohyee doesn't support (IRD's lists have
  dozens); those are skipped with the unused ones.
