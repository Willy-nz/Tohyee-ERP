# Worked examples: Customer payments, overpayments and paying online

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

"Direct debit with GoCardless" is part of "The remaining add-on stages, 8 Oct
2026", whose introduction (when the owner approved it, and the set-up) is in
[projects.md](projects.md).

Tests for some of these examples (the rest are named beside each example):

- `tests/unit/invoice-amounts.test.ts` (I1-I6 and B1-B4, pure invoice and bill
  maths; CP1, CP2 and CP4 paid status; CN2, CN10 credit note maths and
  CN2-CN4, CN6-CN8 credit and paid status)
- `tests/integration/customer-payments.test.ts` (CP1-CP8)
- `tests/integration/customer-overpayments.test.ts` (OP1-OP11)
- `tests/integration/multi-payments.test.ts` (MP1-MP10, SMP1-SMP6)
- `tests/integration/online-payments-stripe.test.ts` (PN1-PN12)
- `tests/integration/online-payments-paypal.test.ts` (PPN1-PPN10)

## Customer payments

A customer payment is money received against one approved sales invoice.
Recording it posts one journal dated the payment date: Dr the bank account the
money went into / Cr accounts receivable (1100). The bank account must be an
active account of type bank. Amounts must be more than zero, with at most
2 decimal places.

An invoice's amount due is its total less the part of its active (not
voided) payments that paid it (a payment less its overpayment, OP1) and the
active credit applied to it from sales credit notes (CN3) and from
overpayments (OP2). Its paid
status is **unpaid** (nothing paid), **part paid** or **paid**
(nothing due). Both are worked out from the payments every time; they're
never stored or typed in.

- **CP1** INV-0001 for 115.00 (I1). Pay 115.00 into 1000: the journal is
  Dr 1000 115.00 / Cr 1100 115.00, dated the payment date. Amount due
  **0.00**; status **paid**.
- **CP2** The same invoice paid 50.00, then 65.00: amount due **65.00** and
  **part paid** after the first; **0.00** and **paid** after the second.
- **CP3** Paying a draft or a voided invoice is refused (paying an
  already-paid invoice is all overpayment, OP4). Amounts must be more than zero with at most 2 decimal places: 0.00,
  -5.00 and 10.001 are refused. Paying 115.01 against a 115.00 invoice is not
  refused: it pays the invoice and the extra 0.01 is an overpayment (OP1).
- **CP4** Voiding the 65.00 payment from CP2 on a later date in an open
  period posts the exact reversal on that date (Dr 1100 65.00 /
  Cr 1000 65.00). Amount due goes back to **65.00**; status **part paid**. A
  second void is refused.
- **CP5** Voiding INV-0001 while it has an active payment is refused ("void
  its payments first"). After its payments are voided, voiding the invoice
  works.
- **CP6** A payment dated in a locked period is refused, and nothing is
  posted.
- **CP7** Retrying a payment with the same idempotency key and content returns
  the same payment (201 then 200); the same key with a different amount is
  refused (409).
- **CP8** The bank account must be an active account of type bank: paying
  into 1100, or into an archived bank account, is refused.

### Not supported yet (refused rather than guessed)

- **Prepayments**: a payment can't be dated before the invoice date. Money
  received before an invoice exists is refused; raise the invoice first.
  Under s9(1) of the GST Act a payment received can trigger the time of
  supply (IRD interpretation statement IS 10/03), so how GST should work on
  prepayments is still to be decided by the owner.
- **One payment for several invoices**: see "Payments for several invoices"
  below.
- **Foreign-currency bank accounts**: an NZD invoice is paid into a bank
  account in the base currency only; a foreign-currency invoice into one in
  its currency or the base currency (MC5, MC6).
- **Correcting a payment**: its journals can't be corrected in the ledger.
  Void the payment and record it again. A void can't be dated before the
  payment.

## Payments for several invoices

One amount received from a customer can pay several of their invoices at
once (decided with the owner, 29 Sep 2026). It posts **one journal** dated
the payment date, with **one line on the bank account** for the whole amount
received (so it matches the one deposit on the bank statement) and one credit
line on accounts receivable (1100) for each invoice. Each invoice's part is
kept as a payment against that invoice, so its amount due, paid status,
Home, the GST return and overpayments work exactly as for a payment against
one invoice (CP1-CP8, OP1-OP11). The amount for each invoice is typed in; a
part payment is just a smaller amount.

- The invoices are approved invoices of the same customer, each listed once.
  Each amount is more than zero, with at most 2 decimal places, and no more
  than that invoice's amount due. The payment date is on or after every
  invoice's date, in an open period; the bank account follows CP8.
- The amounts for the invoices add up to the amount received. The only
  exception: when **every** invoice is paid in full, the amount received can
  be more, and the extra is an **overpayment** (OP1), kept on the part for
  the last invoice listed.
- It's undone as a whole: **voiding** the payment (once, dated on or after
  it, in an open period) posts the exact reversal of its journal and voids
  every invoice's part. One invoice's part can't be voided on its own
  ("void the whole payment"), and the payment can't be voided while its
  overpayment is applied or refunded (OP8).
- An invoice with an active part of such a payment can't be voided (CP5).
- **In a foreign currency** (invoices or bills of a contact in another
  currency): see MC20-MC24.

Setup: customer Koru Ltd with INV-0001 = I1 (total 115.00) and INV-0002 =
I6 (no tax, 80.00), customer Rex Ltd with INV-0003 (no tax, 50.00), all
dated 10 May 2026. Payments are dated 15 May 2026 into 1000.

- **MP1** Koru Ltd pays 195.00 for INV-0001 (115.00) and INV-0002 (80.00):
  one journal, Dr 1000 **195.00** / Cr 1100 **115.00** (INV-0001) /
  Cr 1100 **80.00** (INV-0002). Both invoices due **0.00**, **paid**; each
  shows a payment of its part, dated 15 May.
- **MP2** 155.00 for INV-0001 (115.00) and INV-0002 (40.00): Dr 1000 155.00 /
  Cr 1100 115.00 / Cr 1100 40.00. INV-0001 **paid**; INV-0002 due **40.00**,
  **part paid**.
- **MP3** 210.00 for INV-0001 (115.00) and INV-0002 (80.00), both in full:
  Dr 1000 210.00 / Cr 1100 115.00 / Cr 1100 95.00. The part for INV-0002 is
  95.00, of which **15.00** is an overpayment, **open**; it can be applied to
  Koru's other invoices (not INV-0002) or refunded, as in OP2 and OP7.
- **MP4** Refused, and nothing is posted: less received than the amounts
  for the invoices (150.00 for 115.00 + 40.00); more received when not every
  invoice is paid in full (160.00 for 115.00 + 40.00: the extra isn't an
  overpayment, because INV-0002 isn't paid in full); an amount more than an invoice's amount due (INV-0002
  80.01); Rex Ltd's INV-0003 with Koru's invoices; the same invoice twice; a
  draft or voided invoice; no invoices; dated before an invoice's date;
  amounts 0.00, -1.00 and 1.001.
- **MP5** Voiding MP1 on 20 May posts one journal, Dr 1100 115.00 /
  Dr 1100 80.00 / Cr 1000 195.00, dated 20 May; both invoices due again
  (**115.00** and **80.00**). Voiding INV-0001's part on its own is refused;
  a second void, and a void dated before 15 May, are refused.
- **MP6** Voiding MP3 while 5.00 of its overpayment is applied to another
  Koru invoice is refused; after the application is removed it works.
- **MP7** Voiding INV-0002 while MP1 is active is refused ("void its
  payments first").
- **MP8** A GST return on the payments basis for May 2026 counts MP1 exactly
  like two separate payments of 115.00 and 80.00 on 15 May (G10-G22); on the
  invoice basis it changes nothing.
- **MP9** A bank statement line of +195.00 on 15 May 2026 matches MP1's one
  bank journal line and reconciles it.
- **MP10** Recording or voiding dated in a locked period is refused, and
  nothing is posted. Retrying with the same idempotency key and content
  returns the same payment; the same key with different content is refused
  (409). A bank account that isn't an active base-currency bank account is
  refused (CP8).

## Customer overpayments

An overpayment is the part of a customer payment that's more than the
invoice's amount due when the payment is recorded. The payment still posts
**one journal** for the full amount received: Dr the bank account /
Cr accounts receivable (1100). No GST is posted: the invoice already carried
the GST, and the excess isn't payment for a new supply. The excess sits in
1100 as credit for that customer, the way a credit note's remaining credit
does.

- When a payment is recorded it's split once, and the split is kept: the
  part that pays the invoice (at most the amount due at that moment) and the
  overpayment (the rest). A payment that's no more than the amount due has
  no overpayment and works exactly as before (CP1-CP8).
- **Applying** an overpayment to other approved invoices of the same
  customer and currency works like applying credit-note credit (CN3-CN5): it
  posts **no journal** (both sides are 1100). One command can cover several
  invoices, with one date and an amount for each, all or nothing. Each amount
  is more than zero with at most 2 decimal places and no more than that
  invoice's amount due; the total is no more than what's left of the
  overpayment; the date is on or after both the payment date and the invoice
  date. It can't be applied to the invoice it overpaid.
- **Removing** an application (once, dated on or after the application)
  posts no journal and puts the amount back on both.
- **Refunding** what's left posts Dr 1100 / Cr the bank account on the
  refund date (on or after the payment date), from an active, base-currency
  account of type bank (a foreign-currency overpayment: MC16). A refund can be
  voided once, which posts the exact reversal.
- What's left of an overpayment is the overpayment less its active
  applications and active refunds; its status is **open** (none used),
  **part used** or **used** (none left). Only the split is stored; the rest
  is worked out every time.
- Voiding a payment is refused while any of its overpayment is applied or
  refunded ("remove its applications and void its refunds first"). Otherwise
  the void reverses the full amount received.
- The GST return (invoice basis) isn't changed by overpayments,
  applications, removals or refunds.
- Period locks apply to recording, applying, removing, refunding and voiding,
  by their dates, even when no journal is posted.

Setup: the credit notes setup (customer Koru Ltd, INV-0001 = I1, total
115.00, and INV-0002 = I6, no tax, 80.00) plus customer Rex Ltd with INV-0003
(no tax, 50.00), all dated 10 May 2026. Each example starts from the setup
plus the steps it names.

- **OP1** Pay 130.00 into 1000 against INV-0001: one journal,
  Dr 1000 130.00 / Cr 1100 130.00. Invoice part **115.00**, overpayment
  **15.00**. INV-0001 due **0.00**, **paid**. Overpayment left **15.00**,
  **open**. Koru's 1100 balance is 80.00 - 15.00 = **65.00**.
- **OP2** From OP1, apply 15.00 of the overpayment to INV-0002: no journal.
  INV-0002 due **65.00**, **part paid**. Overpayment left **0.00**, **used**.
- **OP3** Pay INV-0001 50.00, then 100.00: the second payment's invoice part
  is **65.00** and its overpayment **35.00**; INV-0001 due **0.00**, **paid**.
  With a 15.00 credit note applied first, paying 115.00 is 100.00 on the
  invoice and 15.00 overpaid.
- **OP4** Paying an invoice that's already paid (e.g. the customer pays
  INV-0001 115.00 again after OP1) is all overpayment: invoice part **0.00**,
  overpayment **115.00**, one journal Dr 1000 115.00 / Cr 1100 115.00. It's
  credit on the customer's account, to apply to their other invoices or
  refund (OP7). The screen asks for confirmation first, so a payment entered
  twice by mistake is caught.
- **OP5** Refused, and nothing changes: applying more than what's left of the
  overpayment; more than an invoice's amount due (one bad line fails the
  whole command); Rex Ltd's INV-0003; the invoice the payment overpaid; a
  draft or voided invoice; dated before the payment date or the invoice date;
  amounts 0.00, -1.00 and 1.001; applying or refunding from a payment with no
  overpayment or a voided payment.
- **OP6** From OP2, removing the application on a later date posts no
  journal: INV-0002 due back to **80.00**; overpayment left back to
  **15.00**. A second removal is refused, and so is one dated before the
  application.
- **OP7** From OP1, refunding 15.00 from 1000 posts Dr 1100 15.00 /
  Cr 1000 15.00; left **0.00**. Refunding 15.01, from 1100, or from an
  archived bank account is refused. Voiding the refund later posts
  Dr 1000 15.00 / Cr 1100 15.00; left back to **15.00**.
- **OP8** Voiding the OP1 payment while any of its overpayment is applied or
  refunded is refused. After those are removed or voided, voiding posts
  Dr 1100 130.00 / Cr 1000 130.00; INV-0001 due back to **115.00**; the
  overpayment can't be used again. Voiding INV-0002 while overpayment credit
  is applied to it is refused ("remove its credit first").
- **OP9** A GST return on the invoice basis for the period with OP1, an
  application and a refund in it has the same boxes and lines as one with only
  the invoices. (On the payments basis see G15.)
- **OP10** Recording, applying, removing, refunding or voiding dated in a
  locked period is refused, and nothing is posted.
- **OP11** Retrying record, apply, remove, refund or void with the same
  idempotency key and content returns the same result; the same key with
  different content is refused (409).

### Not supported yet (refused rather than guessed)

- **Prepayments**: see customer payments above.
- **Supplier overpayments**: supplier payments still can't be more than the
  amount due (SP3).
- **Receiving money that isn't against any invoice**: refused, like
  prepayments. (A customer who paid an invoice twice is OP4.)
- **Foreign-currency** overpayments are built: see MC14-MC16.
- **Correcting an overpayment refund**: its journals can't be corrected in
  the ledger. Void the refund and record it again.

## Online invoice payments with Stripe

Item 4 of the add-ons plan, part 1 (PayPal is part 2, written once this
is built). Like the usual Stripe "Pay now": an approved invoice carries a link
the customer pays by card on Stripe's own page, and Tohyee records the
payment by itself. It builds on Stripe as a bank feed (ST1-ST10): the same
Stripe connection (answer 8: one connection per provider serves its feed and its payments), and the same bank account (e.g. 1050 Stripe), which
acts as the clearing account. Card fees and payouts keep arriving through the
feed exactly as ST3 and ST8 describe; this part adds no new way of posting
them.

How it works (checked against Stripe's API reference on 5 Oct 2026; not
tried with a real Stripe account):

- **The payment link.** For an approved invoice with something due, Tohyee
  creates a Stripe **Payment Link** (`POST /v1/payment_links`) with one line,
  "Invoice INV-0010", for the **amount due in the invoice's currency**
  (`line_items[0][price_data]`, quantity 1), limited to **one completed
  payment** (`restrictions[completed_sessions][limit]=1`), with the invoice's
  id in its metadata and the payment description "Payment for INV-0010"
  (`payment_intent_data[description]`), which is what the feed line then
  says (ST3). Nothing about the customer is sent to Stripe; Stripe's page
  asks the customer for their card. The link (`https://buy.stripe.com/...`)
  doesn't expire.
- **Where it appears:** "Pay now" with the link in the invoice email and on
  the PDF, and a "Copy payment link" button on the invoice. The link is
  made the first time it's needed (emailing, printing or copying), not on
  approval, so invoices never sent don't create links.
- **When the amount due changes** (a payment recorded by hand, a credit note
  or overpayment applied), the link is switched off in Stripe
  (`active=false`; anyone opening it sees "This invoice has been paid or
  has changed. Use the latest link from <organisation>.") and a new one is
  made the next time it's needed. Paying, voiding or deleting the invoice
  switches it off too: at once when it's done on the invoice's page, and
  otherwise at the next check.
- **Seeing payments.** Tohyee isn't usually reachable from the internet, so
  it doesn't wait for Stripe to call it (no webhooks): every 15 minutes, and
  with Check now, it asks Stripe for each open link's completed Checkout
  Sessions (`GET /v1/checkout/sessions?payment_link=...&status=complete`).
  A session that's **paid** (`payment_status` `paid`) becomes a **customer
  payment** on the invoice, recorded as any payment is (CP1-CP8):
  - date: the date of Stripe's charge in the organisation's time zone, the
    same date the feed gives its line (ST3);
  - amount: what was paid, in the invoice's currency;
  - into the bank account linked to the Stripe balance the money went to
    (ST2), usually 1050 Stripe;
  - reference: "Stripe" and the payment's id.
  Each session is recorded once (Tohyee keeps the session id). A payment
  method that settles later (a bank debit) is recorded when Stripe says it's
  paid.
- Online payments need the Stripe feed's balance link (ST2) for the
  currency the money lands in; without one, Tohyee doesn't guess an
  account: it shows "A Stripe payment for INV-0010 (115.00) arrived, but no
  bank account is linked to Stripe's NZD balance" until one is linked.

Setup: the ST setup (1050 Stripe linked to the NZD balance; base currency
NZD); Koru Ltd with INV-0010 for 115.00 including GST, due 20 Oct 2026; the
organisation is Aroha Ltd; online payments turned on.

- **PN1** An admin turns on "Pay now with Stripe" (Settings, Online
  payments). Without a Stripe connection it's refused: "Connect Stripe
  first (Bank accounts, Stripe)." The audit history says who turned it on.
  Bookkeepers and viewers see whether it's on; only admins change it.
- **PN2** INV-0010 is emailed. Tohyee makes a Payment Link for **NZD
  115.00**, "Invoice INV-0010", limited to one payment, and the email and
  PDF say "Pay now by card: https://buy.stripe.com/...". Nothing is
  posted; a viewer printing it doesn't make a link.
  Emailing or printing it again uses the same link. A draft invoice, or one
  with nothing due, gets no link. Opened from a link on another website, printing it
  shows only a link that already exists and makes none.
- **PN3** Koru Ltd pays by card on 1 Oct 2026 at 10:15. At the next check
  the session is complete and paid, NZD 115.00. Tohyee records a payment
  of **115.00** on INV-0010 dated **1 Oct 2026** into **1050**, reference
  "Stripe pi_3Q...": Dr 1050 Stripe 115.00 / Cr 1100 Accounts receivable
  115.00. INV-0010 is **paid** and its link is switched off. The invoice's
  history says "Paid online with Stripe". Checking again records nothing
  more.
- **PN4** The feed then brings ST3's lines into 1050: **+115.00** "Payment
  for INV-0010" matches PN3's payment (BK4) and is
  reconciled with OK, so the money is counted once; **-3.41** "Stripe fees"
  is coded as any fee line (a bank rule, BR). The payout (ST8) is a transfer
  to 1000 as before.
- **PN5** INV-0011 for 230.00 has been emailed with its link. Koru Ltd pays
  100.00 by bank transfer, recorded by hand. The 230.00 link is switched
  off in Stripe, and the next email, print or copy makes a new link for
  **130.00**. Someone opening the old link sees Stripe's "This invoice has
  been paid or has changed. Use the latest link from Aroha Ltd." The
  customer can't choose
  to pay part: the link is always for the whole amount due.
- **PN6** INV-0012 (115.00) is paid by bank transfer and recorded by hand at
  9:00; at 9:05, before the next check switched the link off, Koru Ltd also
  pays it by card. Tohyee records the card payment anyway, because the money
  did arrive: it's an **overpayment** of **115.00** on Koru Ltd's account
  (OP4), credit to apply to another invoice or refund, and the invoice shows
  "Paid twice: 115.00 is credit on Koru Ltd's account".
- **PN7** INV-0020 to a US customer is **USD 50.00**, approved at 1.65
  (NZD 82.50). Its link is in **USD 50.00**. The customer pays; Stripe
  converts it into the NZD balance as **NZD 85.00** (ST4, Stripe's rate
  1.70). Tohyee records a payment of **USD 50.00** into 1050 at the rate
  that gives exactly Stripe's NZD 85.00 (85.00 / 50.00 = 1.7; worked to 8
  decimal places when it doesn't divide evenly), so the payment and the feed
  line agree to the cent: Dr 1050 85.00 / Cr 1100 82.50 (USD 50.00 at 1.65)
  / Cr **7020 Realised currency gains and losses 2.50**, as any foreign
  payment into the base currency (MC6). If the organisation also has a USD Stripe balance linked
  to a USD bank account and the money lands there, the payment goes into
  that account in USD with no conversion.
- **PN8** INV-0010 is refunded in Stripe's dashboard on 3 Oct (Tohyee never
  refunds: it only ever takes money in). The feed brings **-115.00** (ST5).
  Tohyee doesn't change the invoice by itself: the bookkeeper makes a credit
  note for INV-0010 and refunds it from 1050 (CN8), which the -115.00
  line matches.
- **PN9** A card payment is disputed (ST6). The feed brings the dispute and
  its fee; the invoice stays paid. Whoever reconciles decides (a credit note
  if the dispute is lost, for example). Tohyee doesn't watch disputes.
- **PN10** INV-0013 is voided while its link is open: the link is switched
  off. If a payment still arrives for a voided or deleted invoice (paid in
  the minutes before the switch-off), Tohyee records nothing and shows
  "A Stripe payment of 115.00 arrived for INV-0013, which is voided. Refund
  it in Stripe, or record it as a payment or overpayment by hand." The feed
  line is there to reconcile either way.
- **PN11** Turning online payments off, or disconnecting Stripe, switches
  off every open link first (each one it can't reach is listed). Payments
  already recorded stay. Emails and PDFs stop saying "Pay now".
- **PN12** Who: admins turn it on and off; bookkeepers and admins copy links
  and press Check now; viewers see an invoice's link and whether it was
  paid online. Each link and each recorded payment is in the invoice's
  history.

Payments are recorded on the payment date like any other, so GST on the
payments basis counts them then, and on the invoice basis nothing changes.

**Questions for the owner (online payments with Stripe), decided**:
1. Taking payments needs the **restricted key** (ST1, read only) to also
   **write payment links** (and the price and product each link makes).
   Proposed: accept a restricted key with those permissions (they can only
   take money in), still refuse full secret keys, and say so on the screen.
   The exact permission names haven't been checked with a real account.
2. **No webhooks for now**: Tohyee checks every 15 minutes and with Check
   now, even when remote access is on. Proposed: yes; webhooks later if
   payments need to show faster.
3. **Paid twice** (PN6): record the extra as an overpayment on the
   customer's account. Proposed: yes.
4. **A payment for a voided invoice** (PN10): a notice only, nothing
   recorded. Proposed: yes.
5. **Which invoices offer Pay now**: every approved invoice with something
   due, in any currency Stripe takes, with a tick on the invoice to leave it
   off (e.g. a large contract paid by bank transfer). Proposed: yes.
6. **Card fees**: always the organisation's cost (from the feed), never
   added to what the customer pays. Proposed: yes (surcharges aren't
   allowed for every card scheme anyway).
7. **Saved cards** (charging a customer's card again without them): not in
   this part. Proposed: later, if wanted.

Tests: `tests/integration/online-payments-stripe.test.ts`.

Not supported in this part: PayPal (part 2), webhooks, saved cards and
automatic charging, surcharges, refunds started from Tohyee, partial
payments chosen by the customer, and Stripe's own invoices or tax.

## Online invoice payments with PayPal

Item 4 of the add-ons plan, part 2, after Stripe (PN1-PN12). The
organisation's existing PayPal connection (PP1-PP10, answer 8: one connection per provider) is used, and the same PayPal bank account (e.g.
1060 PayPal) is the clearing account: PayPal's fees, refunds and
withdrawals keep arriving through the feed exactly as PP3-PP8 describe.

**Why PayPal invoices, not PayPal payment links** (checked against PayPal's
developer documentation on 5 Oct 2026; not tried with a real PayPal
account): PayPal's payment links API (`/v1/checkout/payment-resources`)
documents no way to find the payments made through a link, so Tohyee
couldn't record them. PayPal's **Invoicing API** (`/v2/invoicing/invoices`)
keeps each invoice's status and its payments, so Tohyee can. So, for Pay
now with PayPal, Tohyee makes a copy of the invoice in the organisation's
own PayPal account and links to PayPal's page for it (question 1). Orders
(PayPal Checkout) aren't used: their approval links expire after hours, and
Tohyee's own pages usually can't be reached from the internet.

How it works:

- **The PayPal invoice.** When a bookkeeper or admin emails, prints or
  copies an approved invoice with something due, Tohyee creates a PayPal
  invoice (`POST /v2/invoicing/invoices`): the same invoice number, the
  invoice's currency, one item "Invoice INV-0011" for the **amount due**,
  partial payments off (`configuration.allow_partial_payment` false), and
  no customer email address, so PayPal never emails the customer. It then
  makes it payable without sending it (`POST .../send` with
  `send_to_recipient` false), and the link is the invoice's
  `detail.metadata.recipient_view_url`. The customer pays on PayPal's page
  with PayPal (or a card, where PayPal offers it).
- **Where it appears:** beside Stripe's (both when both are on), as "Pay with
  PayPal" in the email, on the PDF and on the invoice (question 3).
- **Seeing payments.** Every 15 minutes and with Check now, Tohyee reads
  each open PayPal invoice (`GET /v2/invoicing/invoices/{id}`). Each new
  `payments.transactions` entry paid through PayPal is recorded once (by its
  `payment_id`) as a customer payment, as PN3: dated `payment_date`, for its
  amount, into the bank account linked to PayPal's balance in the invoice's
  currency (PP2), reference "PayPal" and the payment id.
- **Only invoices in a currency whose PayPal balance is linked** offer Pay
  with PayPal (question 2). A USD invoice offers it only when PayPal's USD
  balance is linked to a USD bank account (e.g. 1070); Tohyee never guesses
  a conversion rate. (PayPal converting a balance later is PP5's transfer.)
- **When the amount due changes**, or the invoice is paid, voided or deleted,
  Tohyee cancels the PayPal invoice (`POST .../cancel`, no notification) and
  makes a new one the next time it's needed, as PN5.

Setup: the PP setup (1060 PayPal linked to NZD, 1070 PayPal USD linked to
USD); Koru Ltd with INV-0011 for 115.00 due 20 Oct 2026; Acme Inc (USD);
Pay with PayPal turned on; Stripe (PN) off.

- **PPN1** An admin turns on "Pay with PayPal" (Settings, Online payments).
  Without a PayPal connection it's refused: "Connect PayPal first (Bank
  accounts, PayPal)." If PayPal refuses to make invoices for the app (the
  app doesn't have Invoicing), the first email or copy shows PayPal's
  message and the invoice goes without the link.
- **PPN2** INV-0011 is emailed: Tohyee makes PayPal invoice INV-0011 for
  **NZD 115.00** and the email and PDF say "Pay with PayPal:" and PayPal's link to it. PayPal sends the customer
  nothing. Nothing is posted. Emailing it again uses the same one.
- **PPN3** Koru Ltd pays it with PayPal on 1 Oct 2026. At the next check the
  PayPal invoice is PAID with one transaction `{payment_id "1AB",
  payment_date "2026-10-01", amount NZD 115.00, method PAYPAL}`. Tohyee
  records a payment of **115.00** on INV-0011 dated **1 Oct 2026** into
  **1060**, reference "PayPal 1AB": Dr 1060 115.00 / Cr 1100 115.00.
  INV-0011 is **paid**. Checking again records nothing more.
- **PPN4** The PayPal feed then brings PP3's lines into 1060: **+115.00**
  matches PPN3's payment (BK4) and **-4.12** "PayPal fees" is coded as any
  fee line.
- **PPN5** INV-0012 for 230.00 has its PayPal invoice; 100.00 is paid by
  bank transfer and recorded by hand. Tohyee cancels the PayPal invoice
  and the next email makes a new one for **130.00**, numbered
  INV-0012-2 (PayPal keeps a cancelled invoice's number). The customer
  can't pay part of it on PayPal's page.
- **PPN6** Paid by hand and through PayPal (as PN6): the PayPal payment is
  recorded anyway as an **overpayment** on the customer's account, and the
  invoice says "Paid twice".
- **PPN7** INV-0020 for **USD 50.00** to Acme Inc: PayPal's USD balance is
  linked to 1070, so it offers Pay with PayPal in USD. Paid: Tohyee records
  USD 50.00 into **1070** (a USD account, so no conversion), at the
  payment date's rate as any USD payment into a USD account (MC5), with
  any difference from the invoice's rate on 7020. If PayPal's USD balance weren't linked, the
  invoice wouldn't offer Pay with PayPal: "Link PayPal's USD balance to a
  bank account first."
- **PPN8** A payment for a voided invoice (paid in the minutes before the
  cancel) is a notice only, as PN10; refunds and chargebacks come in only
  through the feed, as PN8-PN9. Tohyee never refunds through PayPal.
- **PPN9** Turning Pay with PayPal off, or disconnecting PayPal, cancels
  every open PayPal invoice first (listing any PayPal couldn't be reached
  for). Payments already recorded stay.
- **PPN10** Who: as PN12. An invoice's "Leave Pay now off" tick (PN, question
  5) leaves off both Stripe and PayPal.

**Questions for the owner (online payments with PayPal), decided**:
1. Use **PayPal's invoices** (a copy in the organisation's own PayPal
   account, with PayPal's page to pay it) rather than payment links, so
   Tohyee can see each payment. Proposed: yes.
2. **Only invoices in a currency whose PayPal balance is linked** offer Pay
   with PayPal; Tohyee never guesses a rate. Proposed: yes.
3. With Stripe and PayPal both on, the email and PDF show **both links**.
   Proposed: yes.
4. The PayPal invoice has **one line for the amount due** (not every line,
   and no GST of its own), and **no customer email address**, so PayPal
   doesn't email or remind the customer. Proposed: yes.
5. The answers for Stripe (overpayments, notices for voided invoices, no
   surcharges, no saved cards, every invoice unless left off, checking every
   15 minutes) apply to PayPal too. Proposed: yes.

Tests: `tests/integration/online-payments-paypal.test.ts`.

Not supported in this part: PayPal Checkout (orders), PayPal's own invoice
emails and reminders, partial payments chosen by the customer, refunds
from Tohyee, and recording a PayPal payment PayPal converted into another
currency.

### Direct debit with GoCardless (stage 10, BECS NZ)

What GoCardless says (checked 8 Oct 2026, [BECS NZ payment
timings](https://support.gocardless.com/hc/en-nz/articles/360001448765-BECS-NZ-payment-timings)
and [the timings update](https://support.gocardless.com/hc/en-us/articles/20530024934812-BECS-NZ-Payment-Timings-improvements)):
a payment can be created up to the morning of its charge date (about
3:30-5:30 am NZ time, depending on daylight saving), the customer is
charged on that date, and the money reaches the merchant's account four
business days later (D+4). The authority (mandate) is set up with the first
payment. Not found: how long after the charge date a failure can still be
reported, and whether GoCardless's NZ fees include GST.

Setup as the online payments (PN): a **GoCardless** bank account 1070 as
the clearing account, fees to 6020 Bank fees. Koru Cafe has signed a direct
debit authority through GoCardless's page.

- **GC1** Turning it on: an admin connects GoCardless (its API token, stored
  encrypted as the other providers) and turns on "Collect by direct debit"
  for chosen customers. Nothing is posted.
- **GC2** Authority: Koru Cafe gets a link to GoCardless's page to sign the
  authority. Once GoCardless says it's active, the contact shows "Direct
  debit: active".
- **GC3** Collection: INV-0030 for **115.00** is due Fri 30 Oct 2026.
  Tohyee asks GoCardless to collect it on that date, early that morning.
  The invoice shows "Collecting 115.00 on 30 Oct". Nothing is posted yet.
- **GC4** Confirmed: GoCardless reports the payment confirmed. A payment of
  115.00 on 30 Oct into 1070 is recorded against INV-0030: Dr 1070 115.00,
  Cr 1100 115.00.
- **GC5** Payout: on Thu 5 Nov GoCardless pays out 115.00 less its fee
  (fee amount from GoCardless's report, say **1.15**): Dr 1000 113.85, Dr
  6020 1.15, Cr 1070 115.00. The 113.85 bank line matches the payout.
- **GC6** Failure: the payment fails (insufficient funds). The payment in
  GC4 is reversed (voided with the reason), INV-0030 is due again, and the
  invoice and Home say "Direct debit failed: insufficient funds". Retry:
  question 2.
- **GC7** Cancelled authority: Koru Cafe cancels the authority at their
  bank. Collections already asked for are cancelled; INV-0030 stays due;
  the contact shows "Direct debit: cancelled".
- **GC8** Part payment: INV-0031 for 230.00 already has 100.00 paid by
  transfer; only the 130.00 due is collected.
- **GC9** Voided or credited before the charge date: the collection is
  cancelled (as PN10).
- **GC10** The same notice twice from GoCardless changes nothing (as the
  other providers' duplicate protection).
- **GC11** (following common practice, not yet reviewed) Someone cancels
  the 115.00 collection in GoCardless itself, and Koru Cafe's authority is
  still active. The invoice says "Cancelled in GoCardless" and stays due;
  Tohyee doesn't ask again by itself, however many checks run. "Try again"
  makes the next check ask for a new one. Cancellations of Tohyee's own
  (GC8, GC9) and those that come with a cancelled authority (GC7) work as
  before: after GC8, the new amount is asked for at the same check. If
  Tohyee's own cancellation fails and the invoice is wanted again, a person's
  later cancellation still counts as theirs.
- **GC12** (following common practice, not yet reviewed) The access token is
  revoked while 115.00 is on its way. "Replace token" takes a new one for
  the same GoCardless account; one for another account, or for sandbox
  instead of live, is refused and nothing changes. The accounts, the
  collection and the day payouts are read from stay as they were, so the
  collection is recorded (Dr 1070 115.00, Cr 1100 115.00) and a payout paid
  while the token was dead is posted, once (GC5).
- **GC13** (following common practice, not yet reviewed) Two organisations
  share a GoCardless account and each has an invoice with the same number
  inside Tohyee's database, 115.00 each. Two payments are asked for, one on
  each customer's authority. Before every new collection Tohyee looks
  through the payments on the customer's authority: one already there for
  the invoice (its answer was lost, or it was asked for before this was
  built) is kept instead of asking twice. A payment that is for another
  authority, invoice or organisation is never recorded; one kept by mistake
  before says so on the invoice and waits for "Try again".
  - 100.00 was recorded, but GoCardless collected 120.00. The invoice says so,
    and still does when the payment goes from confirmed to paid out. Voiding
    the 100.00 asks for **120.00** to be recorded; recording it clears the
    notice.
