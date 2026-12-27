# Worked examples: Bank reconciliation

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

Tests for some of these examples (the rest are named beside each example):

- `tests/integration/bank-quick.test.ts` (BK17-BK25)
- `tests/integration/bank-split.test.ts` (BK26-BK28)
- `tests/integration/bank-foreign.test.ts` (FXB1-FXB11)
- `tests/unit/foreign-currency.test.ts`: the conversion, carrying value, rate
  and file currency pieces of FXB2-FXB10

## Bank accounts, statements and reconciliation

Bank accounts (type **bank**, an asset) and credit cards (type **credit
card**, a liability) hold **statement lines**: what the bank says happened,
brought in from an Akahu bank feed or an imported file. Statement lines are
not ledger entries. Nothing is posted until a line is reconciled, and
reconciling ties each line to journal lines on the same account.

- A statement line has a date, an amount, a description and, when the bank
  gives them, the payee, particulars, code, reference and running balance.
  Its amount is from the account holder's point of view: **money in is
  positive** (a deposit; on a credit card, a refund or a payment to the card)
  and **money out is negative** (a withdrawal; on a credit card, a purchase).
  Money in is a debit to the bank or credit card account; money out is a
  credit.
- Lines are **unreconciled**, **reconciled** or **excluded** (e.g. a
  duplicate, or something that isn't the organisation's). Only unreconciled
  lines count towards "reconcile N items". Deleting an import removes its
  lines, and is refused while any of them is reconciled.
- **Duplicates.** A line from a bank feed or an OFX file with the bank's own
  transaction id is never added twice. Lines without one are compared on
  date, amount, description and reference: an import adds a line only when
  the file has more of that line than the account already has, so the same
  file imported twice adds nothing and two genuine identical coffees on one
  day are both kept. A line that matches a line from another source on date
  and amount is added but flagged **possible duplicate**.
- **Reconciling** a line ties it to one or more journal lines on the same
  account whose amounts add up to the line's amount, dated within 60 days of
  it. A journal line can be reconciled once. The journal lines come from:
  - **matching** something already posted (a customer or supplier payment, a
    refund, a transfer, a bank transaction or a manual journal): posts
    nothing;
  - **paying invoices or bills** from the line: records customer payments
    (money in) or supplier payments (money out) dated the line date, into the
    line's account, one per invoice or bill, adding up to the line's amount;
  - a **bank transaction** (spend money for money out, receive money for money
    in): a contact, lines with accounts, tax codes and amounts, tax exclusive,
    inclusive or no tax (the invoice line maths). It posts one journal dated
    the line date: for spend money Dr each line's account for its net amount
    and Dr GST for the GST / Cr the bank or credit card account; receive
    money is the other way round. It counts in the GST return like a bill
    (spend) or an invoice (receive);
  - a **transfer** to or from another bank or credit card account: Dr the
    account the money went to / Cr the account it came from, dated the line
    date. The other account's own statement line then matches the transfer.
- **Unreconciling** puts the line back to unreconciled and posts nothing.
  Payments, bank transactions and transfers made from the line stay; void them
  separately. A payment, refund, bank transaction or transfer whose journal
  line on a bank or credit card account is reconciled can't be voided
  ("unreconcile it first").
- **Bank rules** suggest a bank transaction for lines whose description,
  payee, particulars, code or reference contains some text, optionally only
  for money in or out and one account. A suggestion posts nothing until it's
  confirmed.
- Period locks apply to reconciling and unreconciling by the line's date,
  even when nothing is posted, and to everything posted.
- Bank transactions and transfers can't be edited. Voiding one (not while
  reconciled) posts the exact reversal on the void date; a voided spend or
  receive money counts again, the other way, in the GST return on its void
  date.

Setup: 1000 Business bank account (bank), 1010 Savings account (bank), 2400
Credit card (credit card), tax code GST (15%), customer Koru Ltd with
INV-0001 = I1 (total 115.00, 10 May 2026), supplier Kauri Supplies with bill
B1 (total 230.00, 10 May 2026), contact Z Energy.

- **BK1** Importing this CSV into 1000 adds three unreconciled lines and posts
  nothing:

  ```
  Date,Amount,Payee,Particulars,Code,Reference
  20/05/2026,115.00,KORU LTD,INV-0001,,
  21/05/2026,-46.00,Z ENERGY,,,
  22/05/2026,-500.00,TRANSFER,SAVINGS,,
  ```

  Dates are day first. 1000's "reconcile" count is **3**. The column layout
  used (heading row, which column is which, date order, whether amounts are
  flipped) is saved on 1000: the next CSV or Excel file with the same columns
  is read with it, so a mapping chosen by hand sticks (a card export
  `Date,Amount,Details` with 20.00 for a purchase, imported once with
  "flip amounts", reads the next file's 15.00 as **-15.00**). A file whose
  columns differ is read with a freshly worked-out layout.
- **BK2** Importing the same file again adds **0** lines (3 duplicates). A
  file with those three rows and one more adds **1**. A file with two
  identical rows (21/05/2026, -4.50, CAFE) adds **2** the first time and
  **0** the second.
- **BK3** The same three transactions as an OFX file, a QIF file, an Excel
  (.xlsx) file, an ISO 20022 CAMT.053 file and an MT940 file give the same
  lines as BK1. OFX lines keep the bank's FITID, and importing OFX then the
  CSV flags the CSV's lines as possible duplicates instead of skipping them.
- **BK4** A customer payment of 115.00 into 1000 on 20 May against INV-0001
  (Dr 1000 115.00 / Cr 1100 115.00) matches the BK1 line +115.00: nothing is
  posted, the line is **reconciled**, the count is **2**. Matching it to a
  journal line already reconciled, on another account, dated more than 60
  days away, or not adding up to 115.00 is refused. A voided payment and the
  reversal that voided it aren't suggested unless asked for (SPR13, added
  4 Nov 2026), but can still be matched when chosen.
- **BK5** From the +115.00 line with no payment yet, paying INV-0001 115.00
  records a customer payment dated 20 May into 1000 (Dr 1000 115.00 /
  Cr 1100 115.00) and reconciles the line; INV-0001 is **paid**. From a
  -230.00 line, paying B1 records a supplier payment (Dr 2000 230.00 /
  Cr 1000 230.00). Paying amounts that don't add up to the line is refused.
- **BK6** From the -46.00 line, spend money to Z Energy, one line to 6120
  Motor vehicle expenses, GST, tax inclusive, 46.00: GST **6.00**, net
  **40.00**. Journal on 21 May: Dr 6120 40.00 / Dr 2100 6.00 / Cr 1000
  46.00. The line is reconciled. It adds **46.00** to the May GST return's
  Box 11 and **6.00** to its purchases GST.
- **BK7** From a +57.50 line, receive money from Koru Ltd, 4000 Sales, GST,
  tax inclusive: Dr 1000 57.50 / Cr 4000 50.00 / Cr 2100 7.50, adding
  **57.50** to Box 5. A +2.30 interest line, receive money to 4200 with no tax: Dr 1000
  2.30 / Cr 4200 2.30, in no GST box.
- **BK8** From the -500.00 line, a transfer to 1010: Dr 1010 500.00 / Cr 1000
  500.00 on 22 May. A +500.00 line on 1010 matches the transfer's 1010
  journal line (BK4).
  - **Suggested transfer** (added 14 Oct 2026): when 1010 already has
    the +500.00 line, within 2 days of the -500.00, the Transfer tab
    suggests it. Choosing it posts the same transfer and matches that line
    to the transfer's 1010 journal line in the same step (as AIB3 does for
    the AI). Nothing else is posted.
- **BK9** Credit card: a -86.25 line on 2400, spend money to 6130, GST,
  inclusive: Dr 6130 75.00 / Dr 2100 11.25 / Cr 2400 86.25. Paying the card,
  a -86.25 line on 1000 is a transfer to 2400: Dr 2400 86.25 / Cr 1000 86.25,
  and the card's +86.25 line matches it. Supplier payments can be paid from a
  credit card.
- **BK10** A rule "description contains Z ENERGY, money out: spend money to Z
  Energy, 6120, GST, inclusive" suggests the BK6 bank transaction for the
  -46.00 line and posts nothing until it's confirmed.
- **BK11** Unreconciling the BK6 line posts nothing; the line is unreconciled
  again and the bank transaction stays. Voiding the bank transaction while it
  was reconciled is refused; after unreconciling, voiding it posts Dr 1000
  46.00 / Cr 6120 40.00 / Cr 2100 6.00 on the void date, which takes
  **46.00** off Box 11 of the GST return covering the void date. The same "unreconcile it first" rule
  stops voiding a reconciled customer payment.
- **BK12** An unreconciled line can be excluded and brought back; a reconciled
  line can't be excluded. Deleting the BK1 import is refused while one of its
  lines is reconciled, and removes its lines once none is.
- **BK13** Reconciling or unreconciling a line dated in a locked period is
  refused, and nothing changes.
- **BK14** Retrying an import, reconcile, bank transaction, transfer or void
  with the same idempotency key and content returns the same result; the same
  key with different content is refused (409).

### Reconciling through an AI key (the undo's void date approved by the owner)

A **Full access** AI key can reconcile statement lines with
the same commands a person uses on the reconcile screen (BK4-BK9, BK24-BK28),
so each one posts exactly what the screen would. It never excludes a line,
deletes an import, voids, or deletes or switches off a rule. Only an Owner
can make a Full access key, and the key does no more than its owner's role
allows when it's used. The history shows "The owner via AI key \"Claude\"".

Setup as BK1-BK9; the owner (owner) has a Full access key "Claude" and a Make
and post key "Helper".

- **AIB1** Claude calls `match_bank_line` for the +115.00 line with the
  customer payment's 1000 journal line: as BK4, nothing is posted and the line
  is reconciled. Totals that don't add up are refused with the BK4 message.
- **AIB2** Claude calls `create_and_match` for the -46.00 line: spend money to
  Z Energy, 6120, GST, inclusive, 46.00. It posts BK6's journal (Dr 6120 40.00
  / Dr 2100 6.00 / Cr 1000 46.00, 21 May) and reconciles the line. Retrying with
  the same `idempotencyKey` returns the same result and posts nothing more.
- **AIB3** Claude calls `transfer_and_match` for the -500.00 line to 1010: as
  BK8. If 1010 has exactly one unreconciled line of +500.00 on the same day,
  it's matched to the transfer too (BK8's second step); otherwise it's left
  for later. `apply_bank_rule` on a line the BK10 rule fits posts BK6's journal, as
  OKing the suggestion does.
- **AIB4** `bulk_reconcile` with three actions, the second for a line already
  reconciled: the first and third are done, the second is refused with its
  reason, and the summary says 2 done, 1 refused. At most 100 actions a call.
- **AIB5** Helper (Make and post) can read lines and rules but every
  reconciling tool is refused. A Full access key whose owner is now a
  bookkeeper works as Make and post.
- **AIB6** A line dated in a locked period is refused (BK13), and nothing
  changes.
- **AIB7 (undo)** Within 24 hours of AIB2, Claude calls `unmatch_bank_line`
  for the -46.00 line: the line is unreconciled and, because the match made
  that spend money, the spend money is voided **on the line's date**, 21 May
  (Dr 1000 46.00 / Cr 6120 40.00 / Cr 2100 6.00, as BK11). May's GST return
  is back to what it was without it. Undoing AIB1 (a match to something
  already posted) unreconciles the line only and voids nothing, and so does
  undoing a match that paid invoices or bills: the payments stay for a person
  to void. Undoing AIB3's transfer unreconciles both sides it matched and
  voids the transfer on 22 May.
- **AIB8** `unmatch_bank_line` is refused, and a person must do it on the
  reconcile screen, when the match was made by a person, by another key, more
  than 24 hours ago, or is in a locked period; or when the other side of its
  transfer was matched by someone else.

### Bank batches: resume, Unreconcile selected and undo (following common practice, not yet reviewed, except BB6, which the owner decided on 3 Nov 2026)

Setup as BK1-BK9, AIB1-AIB3. Tested in `tests/integration/bank-batches.test.ts`.

- **BB1 (lost answer, before commit)** Claude's bulk_reconcile codes three
  lines (-10.10, -10.20, -10.30) as spend money. The connection is lost while
  the second is being done, before it commits: the first is **committed**
  (one journal), the second **outcome unknown** (its spend money rolled
  back), the third **not started**. Resuming the batch posts the second and
  third with their original keys: three journals in all, each line
  reconciled once.
- **BB2 (lost answer, after commit)** As BB1, but the second commits and
  the answer is lost: it's shown **committed**, not failed. Claude sends the
  same call (same key, same actions) again: that resumes the same batch and
  posts only the third. Three journals in all. The same key with different
  actions is refused.
- **BB3 (rate limit and restart)** A rate limit part way (wait 30 seconds)
  leaves the rest **not started**; resuming early is turned away with how
  long to wait, and nothing changes; after the wait it finishes. A server
  that stops mid-batch holds it for at most a minute; then a resume
  finishes it. Resuming a finished batch again changes nothing.
- **BB4 (Unreconcile selected)** Choosing a -16.00 line coded as spend
  money, the -300.00 side of a transfer and one line of a 200.00 + 100.00
  split, the preview shows four lines unreconciled (the split's other line
  too) and says the transfer's +300.00 side on 1010 stays reconciled. Going
  ahead posts **nothing** and voids nothing: the spend money and transfer
  stay, as BK11. The transfer's other side stays reconciled (other accounting software's
  Unreconcile does the same; its "Remove & Redo" is BB5).
- **BB5 (undoing an AI batch)** A batch reconciled a -19.00 line dated 20
  April (spend money), -46.00 on 20 July (spend money to 6120, GST
  inclusive: Dr 6120 40.00 / Dr 2100 6.00 / Cr 1000 46.00), -500.00 on 21
  July (transfer to 1010, both sides matched) and +25.00 on 22 July
  (matched to a receive money already posted). April is then locked. The
  undo preview shows: April's line left alone (locked period); 20 July
  unreconciled and its spend money voided on **20 July** (Dr 1000 46.00 /
  Cr 6120 40.00 / Cr 2100 6.00); 21 July unreconciled **with its +500.00
  side on 1010**, then the transfer voided on **21 July**; 22 July
  unreconciled only (it was matched to something already posted, so nothing
  is voided). Two void journals in all. Payments made by paying invoices or
  bills are only unreconciled; they stay for a person to void (as AIB7).
  Like the usual "Remove & Redo", except that Tohyee voids (an exact reversal)
  instead of deleting, so the history stays.
- **BB6 (an AI unreconciling)** A Full access key may
  unreconcile any lines, a person's included, through the same preview and
  batch as BB4 (unmatch_bank_lines): nothing posted or voided. Make and post
  and Look only keys can't.
- **BB7 (partial undo)** In BB5, if the connection is lost while the
  transfer is being undone, the 20 July undo stays done, the transfer's
  shows outcome unknown and the 22 July one not started; resuming finishes
  them, with the same two voids in all.

### Bank coding proposals: review before anything posts (as is common practice where it has an answer, otherwise Claude's rules from the issue, not yet reviewed)

other accounting software has no AI proposal stage; the nearest are its bank rule suggestions and
"cash coding", where nothing posts until a person clicks OK or Reconcile.
These examples follow that: a proposal is a suggestion, and approving a row
posts exactly what cash coding (BK22) posts for it. Setup as BK1 and GSR
(GST registration confirmed); supplier Z Energy; 6120 Motor vehicle
expenses; GST is 15% on 2100. Tested in
`tests/integration/bank-coding-proposals.test.ts` and
`tests/unit/bank-coding-proposals.test.ts`.

- **BCP1 (a proposal changes nothing)** Claude proposes coding for 100
  unreconciled lines (-10.50 to -109.50, 6000.00 in all) to 6120 with GST,
  each with why, how sure and what supports the GST. No journal is posted,
  no line is reconciled, and the audit trail records only "100 rows, 0 not
  kept". Each row shows **Proposed** and **AI draft**: an AI's draft is
  never shown as reviewed or approved.
- **BCP2 (mixed approval)** A bookkeeper rejects 40 rows and approves 60.
  The 40 post nothing. The 60 are posted as a batch: 60 spend money
  journals, 60 lines reconciled, each row **Posted** with who approved it.
  The totals by account and by GST leave the rejected rows out.
- **BCP3 (duplicates)** The same proposal sent twice with the same key is
  one proposal; the same key with different rows is refused. A line already
  in an open proposal isn't kept in a second one. The same approval sent
  twice (a double click, a lost answer) resumes the same batch: each row is
  posted once. Approving posted rows again with a new key is refused.
- **BCP4 (stale)** After proposing three lines, someone reconciles the
  first on the reconcile screen, and reconciles and unreconciles the
  second. Both rows are flagged **Stale** with why, and approving all three
  posts only the third; the first two stay as proposed, and the person's
  own reconciliation of the first is untouched. If a line changes after its
  row is approved but before it's posted, posting refuses it (**Failed**,
  "The line is now reconciled.") and nothing is overwritten.
- **BCP5 (editing)** An AI row coded with GST but nothing to support it
  can't be approved ("Nothing supports the GST"). A bookkeeper edits it
  (description "Diesel"); saving records that a person said the GST is
  right, and the AI's own coding is kept beside it. A version from before
  the edit is refused ("changed since you looked"). Approved, the -57.50
  line posts Dr 6120 50.00 / Dr 2100 7.50 / Cr 1000 57.50. An AI can't
  edit, reject or approve.
- **BCP6 (checked again at approval)** A row dated 20 April after April is
  locked, and a row while GST registration isn't confirmed: both
  show why and neither can be approved; nothing posts. Once the period is
  reopened and registration confirmed, both can be.
- **BCP7 (a stopped approval)** Approving three rows stops after the
  second posts (the server went away). The third shows **Approved, not
  posted yet**; resuming the batch (Batches tab, "Approved proposals")
  posts it. Three journals in all, each line reconciled once.
- **BCP8 (who can)** A "Make drafts" key can propose; a "Look only" key can
  only read proposals. Viewers can look but not approve. A proposal in one
  organisation can't be seen or approved from another.

### One-click matching ("OK") (examples not yet approved by the owner)

Like the usual "OK" button. For each unreconciled line, Tohyee looks for
**candidates with the line's exact amount**:

- a posted journal line on the line's account, on the same side (money in is
  a debit), not reconciled, dated within 60 days of the line, and not a
  reversal or reversed (a voided payment's lines never count); and
- for money in, an approved invoice whose amount due is exactly the line's
  amount; for money out, an approved bill whose amount due is exactly the
  line's amount (without its minus sign). The invoice or bill must be dated on
  or before the line, since a payment can't be dated before it.

The suggestion is **confident**, and shown highlighted with an **OK** button,
when the line has exactly one candidate and no other unreconciled line on the
same account has that candidate too. When a line has no candidates at all, a
bank rule that applies (BK10) is a confident suggestion. Anything else shows
no OK button: two or more candidates (a tie) are listed on the line to choose
from, and two lines competing for one candidate are left for a person to
decide. OK posts exactly what choosing the suggestion by hand posts (BK4, BK5,
BK10), through the same reconcile command.

- **BK17** After BK1: the +115.00 line has one candidate, INV-0001 (115.00
  due, dated 10 May): confident, "Pay INV-0001". The -46.00 line has no
  candidates and no rule: no suggestion; with the BK10 rule it's confident
  (spend money to Z Energy, 6120). The -500.00 line has none. Then:
  - a second approved invoice to Koru Ltd for 115.00 (INV-0002, 12 May) makes
    the +115.00 line a **tie** (2 candidates): no OK;
  - instead, a second +115.00 line on 25 May makes both lines **compete** for
    INV-0001: neither has an OK;
  - a customer payment of 115.00 into 1000 on 19 May (INV-0001 is then paid)
    makes the payment's journal line the one candidate: confident "match";
    once that payment is voided it's no longer a candidate;
  - with the BK10 rule, a spend money of 46.00 to Z Energy already posted on
    21 May wins over the rule: the suggestion is to match it, so nothing is
    posted twice;
  - an invoice for 115.00 dated 21 May (after the 20 May line) is not a
    candidate.
- **BK18** OK on the +115.00 line, shown as "Pay INV-0001", records a
  customer payment of 115.00 dated 20 May into 1000 (Dr 1000 115.00 / Cr 1100
  115.00) and reconciles the line; INV-0001 is paid. OK on the -46.00 line
  with the BK10 rule posts Dr 6120 40.00 / Dr 2100 6.00 / Cr 1000 46.00. If
  the suggestion shown has changed (e.g. INV-0001 was paid meanwhile), OK is
  refused (409) and nothing is posted. Retrying with the same key returns the
  same reconciled line. Viewers can't OK (403).
- **BK19** "OK all confident matches" on 1000 after BK1 with the BK10 rule and
  the period locked up to 20 May: the -46.00 line is reconciled (succeeded);
  the +115.00 line is refused with "2026-05-20 is in a locked period (locked
  up to 2026-05-20)…" (failed); the -500.00 line isn't included (not
  confident). The result is **1 succeeded, 1 failed**, each line in its own
  transaction, so the failure doesn't undo the success. Retrying the same
  request returns the -46.00 line as already done and posts nothing more.

### Bank reconciliation report (examples not yet approved by the owner)

For one bank or credit card account as at a date (Reporting › Bank
reconciliation, also linked from the account). It posts nothing.

- **Balance in Tohyee**: the account's journal lines dated on or before the
  date (debits less credits).
- **In the bank, not yet in Tohyee**: unreconciled statement lines dated on
  or before the date, plus any part of a reconciled line (dated on or before
  it) that was matched to a journal line dated after it.
- **In Tohyee, not yet on the statement**: the account's journal lines dated
  on or before the date that aren't reconciled to a statement line dated on
  or before it (unpresented payments, deposits not yet cleared). A payment
  reconciled to a line after the date is still listed, with that line's date.
  A payment or bank transaction voided on or before the date isn't listed
  when neither it nor its reversal is reconciled, since the two cancel out.
- **Statement balance these explain** = balance in Tohyee + in the bank not
  in Tohyee - in Tohyee not on the statement.
- **Statement balance**: Tohyee doesn't store a statement's closing balance,
  so it's worked out from the latest of (a) the bank's running balance on the
  latest statement line (not deleted) dated on or before the date that has
  one, the last brought in that day, taken as that day's closing balance, and
  (b) the bank feed's balance (BK16), as at the end of the New Zealand day it
  was fetched, if that's on or before the date; plus the unreconciled and
  reconciled lines dated after it up to the date. With neither it's **not
  known**. Excluded lines are never added (they're duplicates or not the
  organisation's), though an excluded line's running balance still counts,
  since it's the bank's figure.
- **Not explained** = statement balance - the balance the items explain. The
  report says "Fully explained" only when that's 0.00.

Setup as above, with this statement imported into 1000 (it has the bank's
running balance):

```
Date,Amount,Payee,Particulars,Code,Reference,Balance
01/05/2026,1000.00,J KERR,CAPITAL,,,1000.00
20/05/2026,115.00,KORU LTD,INV-0001,,,1115.00
21/05/2026,-46.00,Z ENERGY,,,,1069.00
28/05/2026,-12.00,MONTHLY FEE,,,,1057.00
02/06/2026,-230.00,KAURI SUPPLIES,K-100,,,827.00
```

In Tohyee: a manual journal on 1 May, Dr 1000 1,000.00 / Cr 3000 1,000.00,
matched to the 1 May line; INV-0001 paid from the 20 May line (BK5); the
BK6 spend money from the 21 May line; a supplier payment of B1, 230.00 on
30 May from 1000, matched to the 2 June line; and receive money of 57.50
from Koru Ltd on 31 May (4000, GST inclusive), not reconciled. The 28 May fee
isn't reconciled.

- **BK20** As at 31 May 2026: balance in Tohyee **896.50** (1,000.00 +
  115.00 - 46.00 - 230.00 + 57.50). In the bank, not in Tohyee: 28 May
  MONTHLY FEE **-12.00**. In Tohyee, not on the statement: the 30 May
  supplier payment **-230.00** (on the statement 2 June) and the 31 May
  receive money **57.50**, total **-172.50**. Explained: 896.50 - 12.00 +
  172.50 = **1,057.00**. Statement balance **1,057.00**, the running balance
  on the 28 May line: fully explained. As at 30 June 2026: statement
  **827.00** (the 2 June line), Tohyee 896.50, in the bank -12.00, in Tohyee
  57.50: 896.50 - 12.00 - 57.50 = 827.00, fully explained. As at 25 May:
  statement and Tohyee both **1,069.00**, no items. A spend money of 20.00
  (6120, no GST) on 29 May, voided on 30 May, changes nothing as at 31 May
  (neither it nor the reversal is listed); as at 29 May it's listed: Tohyee
  **1,049.00**, in the bank -12.00, in Tohyee -20.00, 1,049.00 - 12.00 +
  20.00 = **1,057.00**, fully explained.
- **BK21** Where the statement balance comes from:
  - Only BK1's file (no running balances) and no bank feed: as at 31 May the
    statement balance is **not known**; the items (115.00, -46.00, -500.00,
    total -431.00) still show, explaining a statement balance of
    **-431.00**, and the report doesn't say "Fully explained".
  - The same with a bank feed balance of **69.00** fetched at 10:00 on
    21 May (New Zealand time): as at 31 May the statement balance is 69.00
    plus the one line after 21 May (-500.00) = **-431.00**, fully explained.
    As at 20 May the feed balance is later than the date, so the balance is
    not known.
  - In BK20, excluding the 28 May fee line (as if it were a duplicate): as at
    31 May the items explain **1,069.00** but the statement balance is still
    1,057.00, so **-12.00 is not explained** and the report says so.
- **BK43** Already in the bank's balance (11 Nov 2026: the report showed 807.77 "not explained" when the books and the bank agreed). The
  bank's lines start on 1 May (capital 100.00, balance **131.04**; a 5 May
  fee -20.00, balance **111.04**, not yet in Tohyee). Tohyee has the 31.04
  opening balance as a journal dated 27 April, before the first line. It
  can't be on a statement line, and the bank's balance already includes it,
  so it's listed under "already in the bank's balance (before its lines
  start)", not "not yet on the statement". As at 31 May: Tohyee
  **131.04**, in the bank -20.00, explaining **111.04**, the 5 May line's
  balance: fully explained (not 31.04 unexplained).
- **BK44** The bank feed's balance is newer than its last line. In BK43, a
  776.73 Shopify payout is received in Tohyee on 10 May, and the feed's
  balance fetched on 11 May is **887.77**, which includes it, but its line
  hasn't arrived. Ledger items dated after the last line (5 May) and on or
  before the feed balance's date are listed as "probably in the bank's
  balance; its line hasn't arrived", not as not yet on the statement. As at
  31 May: Tohyee **907.77**, in the bank -20.00, explaining **887.77**:
  fully explained (not 807.77). A 50.00 receive money dated 12 May, after
  the feed's balance, is still not yet on the statement: Tohyee 957.77 -
  20.00 - 50.00 = **887.77**. Only when the balance is the feed's; a line's
  running balance is as BK20.
- **BK45** Remove & redo (11 Nov 2026: 82 Shopify payout lines coded as income need matching to the payout transfers instead). On reconciled
  lines, after a preview: each line is unreconciled (with its split, and
  with the other side of a transfer it made), and what the line itself
  created is voided on the line's date, keeping both: the 21 May -46.00
  spend money in BK20 is voided (Dr 1000 46.00 / Cr 6120 40.00 / Cr 2100
  6.00). A line matched to something already posted (the 1 May capital) is
  only unreconciled. A line that recorded payments (the 20 May 115.00 on
  INV-0001) is only unreconciled unless "also void the payments" is
  chosen; then the payment is voided on the line's date and the invoice is
  owing again (**115.00**). Locked periods are refused as BK13. Several
  lines go in one preview and one batch. As is common's Remove & Redo, except
  that it voids rather than deletes. Not yet reviewed.
- **BK46** Pairs that cancel out (minor; the details are Claude's, not yet reviewed). In "not yet on the statement", a
  10 Oct 776.73 payout transfer and a 12 Oct -776.73 journal removing the
  same payout counted twice cancel exactly. "Leave out pairs that cancel
  out in the same month" (on by default) hides both and says how many
  pairs; the totals don't change. Each item pairs once, in date order: a
  second -776.73 on 14 Oct stays. A 31 Oct 50.00 and a 1 Nov -50.00 are in
  different months and stay. The base amounts must cancel too. Off, every
  item shows; printing follows the screen.

### Recoding spend and receive money in place (RC1-RC6; the details are Claude's, not yet reviewed)

Tested in `tests/integration/recode-bank-transactions.test.ts`. Two
statement lines, 5 and 6 Jun 2026, -23.00 and -46.00, coded to 6140
Printing and stationery (GST inclusive).

- **RC1** On a bank account's Transactions tab, **Edit** on spend or
  receive money changes its account, GST code, contact or description; on
  several, Bank transactions › Recode (linked from that tab) finds them by
  coded account, text and dates, ticks up to 100 and changes them together.
  Bookkeepers and up; a Full access AI with `recode_bank_transactions`. The
  existing Recode (a correcting journal, RCD1-RCD6) stays beside it.
- **RC2** First a preview: each transaction, why any can't be recoded, and
  what moves by month and account: 6140 to 6000 for June: 6000 **60.00**,
  6140 **-60.00** (net of GST).
- **RC3** Each is corrected as a whole on its own date: voided (kept) and
  posted again with the new coding, linked to it. The statement line it was
  reconciled with is reconciled with the new one. 6140 is then **0.00** and
  6000 **60.00**; the bank is unchanged.
- **RC4** One that isn't reconciled is voided and posted again the same way.
- **RC5** Refused: a locked period, a voided one, nothing to change, a
  split reconciliation or a line matched rather than coded (use Remove &
  redo), a GST code change on amounts entered without GST (its total would
  change), or a changed preview. A retry does nothing more.
- **RC6** "Lines on" limits the change to lines on one account; blank
  changes every line.

### Bulk coding ("cash coding") (examples not yet approved by the owner)

Like the usual cash coding. On one bank or credit card account, tick several
unreconciled lines and give them an account, a GST code (or no GST), and
optionally a contact, a description and tracking, either for all the ticked
lines at once or line by line (a line's own value wins). Saving does each line
exactly as if it were reconciled on its own as a bank transaction (BK6, BK7):
spend money for money out, receive money for money in, for the line's full
amount, dated the line date, one line to the chosen account, reconciled to
the statement line.

- With a GST code the line's amount includes GST (tax inclusive); with none
  there's no GST.
- With no contact chosen, the line's contact is the active contact whose
  name is the line's payee (or, with no payee, its description), ignoring
  case and extra spaces. With no such contact the line is refused.
- With no description, each transaction line is described as the statement
  line is.
- Each line is done in its own database transaction, so a line that's refused
  (a locked period, no account, no contact, already reconciled, on another
  account) doesn't stop the others. The result lists every line with what
  happened or why it was refused.
- Retrying the same request (same idempotency key) returns the lines already
  done without posting them again; the same key with different content is
  refused for those lines (409).

Setup as above, plus the contact ANZ, and this statement imported into 1000:

```
Date,Amount,Payee,Particulars,Code,Reference
21/05/2026,-46.00,Z ENERGY,,,
24/05/2026,-11.50,Z ENERGY,,,
26/05/2026,-69.00,Z ENERGY,,,
28/05/2026,-12.00,MONTHLY FEE,,,
```

- **BK22** Tick the three Z ENERGY lines and the MONTHLY FEE line. For all:
  6120 Motor vehicle expenses, GST, no contact, description "Fuel". For the
  MONTHLY FEE line only: 6020 Bank fees, no GST, contact ANZ, description
  "Account fee". Saving posts four spend money transactions, each reconciled
  to its line (4 succeeded, 0 failed):
  - 21 May, Z Energy, Fuel: Dr 6120 40.00 / Dr 2100 6.00 / Cr 1000 46.00;
  - 24 May, Z Energy, Fuel: Dr 6120 10.00 / Dr 2100 1.50 / Cr 1000 11.50;
  - 26 May, Z Energy, Fuel: Dr 6120 60.00 / Dr 2100 9.00 / Cr 1000 69.00;
  - 28 May, ANZ, Account fee: Dr 6020 12.00 / Cr 1000 12.00.

  They add **126.50** to the May GST return's Box 11 and **16.50** to its
  purchases GST, as four separate BK6s would. 1000's "reconcile" count is
  **0**.
- **BK23** One bad line doesn't stop the others. With the period locked up
  to 21 May, tick all four lines with 6120, GST and no contact for all:
  - 21 May: refused, "2026-05-21 is in a locked period (locked up to
    2026-05-21)…";
  - 24 May and 26 May: spend money as in BK22 (described "Z ENERGY", the
    line's own description), reconciled;
  - 28 May: refused, "No contact was chosen, and there's no contact called
    “MONTHLY FEE”…".

  The result is **2 succeeded, 2 failed**, and exactly 2 journals are
  posted. Retrying the same request posts nothing more: the 24 and 26 May
  lines come back as already done, the other two are refused again. The same
  key with 6130 instead of 6120 is refused (409) for the 24 and 26 May lines.
  After unlocking, a new request for the 21 May line (6120, GST, no
  contact) and the 28 May line (6020, no GST, contact ANZ) reconciles both.
  A line with no account, for all or its own, is refused with "Choose an
  account for this line"; a line on another account or already reconciled is
  refused; viewers can't cash code (403).

### Bank rules with several conditions and split lines (examples BR1-BR10)

Stage 1 of the add-ons plan (5 Oct 2026). A rule has
conditions joined by "all" or "any" (payee, description, reference and
other text fields with *contains*, *equals* or *starts with*, and the
amount), a contact, **fixed amount lines** taken first, and the
**remainder split by percentages** adding up to 100%. **ERP software**
(features): its bank feed rules match on several fields and set the
account, the entity and the classification segments (Tohyee's tracking).
So a BK10 rule grows into:

- **Where and which way:** one bank or credit card account, or all of them;
  money in, money out or either (as now).
- **Conditions**, all of which or any of which must hold (up to 10):
  - a text field (payee, description, particulars, code, reference, or any
    of them) *contains*, *equals* or *starts with* some text, ignoring case
    and extra spaces;
  - the amount *equals*, *is at least*, *is at most* or *is between* two
    amounts. The amount is the line's amount without its sign (−46.00 is
    46.00), since the money-in or money-out choice already covers the sign.
- **Contact:** a chosen contact, or **"the contact named like the payee"**
  (the active contact whose name is the line's payee, or with no payee its
  description, ignoring case and extra spaces, exactly as bulk coding finds
  one, BK22).
- **Lines** (up to 20), each with an account, a GST code (or none), a
  description and tracking (one value per category, TC1-TC10):
  - **fixed amount lines** first, each a positive amount;
  - then **percentage lines** for what's left, at least one, each more
    than 0% with at most 2 decimal places, adding up to exactly 100%.
    Percentages are split in cents the way payroll allocations already are:
    each share is rounded down to the cent, and the cents left over go one
    at a time to the shares that lost the most, earliest line first on a
    tie. So the lines always add up to the statement line exactly.
  - A rule whose fixed amounts are more than the statement line **doesn't
    fit** that line; the next rule that matches and fits is used instead. A
    percentage line that comes to 0.00 (fixed amounts equal to the line) is
    left out.
- **Amounts include GST**: each line is a share of the statement line, so a
  line with a GST code works out its GST from its share (tax inclusive),
  one line at a time as on a bill, and a line without one has no GST. (A
  rule no longer has its own "amounts are" choice: "tax exclusive" couldn't
  add up to the statement line.)
- **The first rule that matches and fits wins**: lowest priority number
  first, then the oldest rule (as now). Inactive rules are ignored.
- **A rule only suggests** (5 Oct 2026: no "post automatically"). The
  suggestion is the same spend or receive money as BK6 and BK7, posted only
  when someone clicks OK (or "OK all confident matches", BK17), and it can
  be changed before that. A suggestion still waiting for a contact (no
  contact named like the payee) isn't confident and can't be OK'd until one
  is chosen.
- Existing rules keep working as before: each becomes one text condition
  (*contains*) and one 100% line with its account and GST code (none for a
  "no tax" rule).
- Rules are settings: bookkeepers and up create, change and delete them,
  and every change is in the audit history, as now.

Setup: as the bank examples above (1000 Business bank account, 2400 Credit
card, tax code GST 15%, 2100 GST, contact Z Energy), dates in June 2026,
advanced features on with Department values **Retail** and **Wholesale**,
the default chart's **6020** Bank fees, **6120** Motor vehicle expenses,
**6150** Rent, **6170** Telephone and internet and **2800** Term loan,
contacts **Spark**, **Caltex**, **Harbour Properties**, **ANZ** and **Gull
NZ**, and this statement imported into 1000:

```
Date,Amount,Payee,Particulars,Code,Reference
02/06/2026,-115.00,SPARK,,,
03/06/2026,-230.00,SPARK,,,
04/06/2026,-69.00,CALTEX ,,,
05/06/2026,-11.50,Z ENERGY,,,
06/06/2026,-2300.00,HARBOUR PROPERTIES,,,rent
08/06/2026,-46.01,SPARK MOBILE,,,
09/06/2026,-505.00,ANZ,LOAN,,
10/06/2026,-3.00,ANZ,FEE,,
12/06/2026,-18.40,GULL,,,
```

The rules, all on any account:

| Rule | Priority | Money | Conditions | Contact | Lines (GST inclusive unless "no GST") |
| --- | --- | --- | --- | --- | --- |
| A Spark broadband | 100 | out | **all**: payee contains SPARK; amount at most 200.00 | Spark | 100% 6170, GST |
| B Fuel | 100 | out | **any**: payee contains CALTEX; payee contains Z ENERGY; payee contains GULL | named like the payee | 100% 6120, GST |
| C Rent | 100 | out | **all**: reference equals RENT; amount equals 2,300.00 | Harbour Properties | 100% 6150, GST |
| D Spark mobile | 10 | out | **all**: payee starts with SPARK MOBILE | Spark | 60% 6170 Retail, GST; 40% 6170 Wholesale, GST |
| E ANZ loan | 20 | out | **all**: payee equals ANZ | ANZ | fixed 5.00 6020, no GST; then 100% 2800, no GST |
| F ANZ fees | 30 | out | **all**: payee equals ANZ | ANZ | 100% 6020, no GST |

- **BR1** (all conditions) The 2 Jun −115.00 SPARK line gets rule A's
  suggestion: spend money to Spark, 6170, GST: **Dr 6170 100.00 / Dr 2100
  15.00 / Cr 1000 115.00**. Nothing is posted until OK. The 3 Jun −230.00
  SPARK line gets no suggestion from rule A (230.00 is more than 200.00), and
  no other rule matches it.
- **BR2** (any condition, contact from the payee) Rule B suggests, for the
  4 Jun −69.00 "CALTEX " line (trailing space ignored), spend money to
  **Caltex**: **Dr 6120 60.00 / Dr 2100 9.00 / Cr 1000 69.00**; for the 5 Jun
  −11.50 line, to **Z Energy**: **Dr 6120 10.00 / Dr 2100 1.50 / Cr 1000
  11.50**. For the 12 Jun −18.40 GULL line there's no contact called "GULL",
  so the suggestion shows 6120 and GST with "No contact called “GULL”;
  choose one", isn't confident, and OK is refused until a contact is chosen.
  Choosing Gull NZ and OK posts **Dr 6120 16.00 / Dr 2100 2.40 / Cr 1000
  18.40**.
- **BR3** (equals, amount equals) Rule C suggests, for the 6 Jun −2,300.00
  line with reference "rent" (case ignored), spend money to Harbour
  Properties: **Dr 6150 2,000.00 / Dr 2100 300.00 / Cr 1000 2,300.00**. A
  −2,300.01 line with reference RENT, or a −2,300.00 line with reference
  "RENT JUNE", doesn't match rule C ("equals" isn't "contains").
- **BR4** (percentage split with tracking, rounding) The 8 Jun −46.01 SPARK
  MOBILE line matches rules D and A; D has the lower priority number, so D's
  suggestion is used. 60% of 46.01 is 27.606 and 40% is 18.404; rounded down
  they're 27.60 and 18.40, and the cent left over goes to the first line
  (it lost 0.006, the second 0.004): **27.61** Retail and **18.40**
  Wholesale. GST on each line: 27.61 → 3.60, net 24.01; 18.40 → 2.40, net
  16.00. OK posts **Dr 6170 24.01 (Retail) / Dr 6170 16.00 (Wholesale) /
  Dr 2100 6.00 / Cr 1000 46.01**, adding **46.01** to the June GST return's
  Box 11 and **6.00** to its purchases GST. (A −115.00 SPARK MOBILE line
  would split exactly: 69.00 Retail (60.00 + GST 9.00) and 46.00 Wholesale
  (40.00 + GST 6.00).)
- **BR5** (fixed amount, then the rest) The 9 Jun −505.00 ANZ line matches
  rules E and F; E is first: **Dr 6020 5.00 / Dr 2800 500.00 / Cr 1000
  505.00**, no GST, in no GST box.
- **BR6** (a rule that doesn't fit) The 10 Jun −3.00 ANZ line matches rule
  E, but E's fixed 5.00 is more than 3.00, so E doesn't fit and rule F is
  used: **Dr 6020 3.00 / Cr 1000 3.00**. A −5.00 ANZ line fits E with
  nothing left for the percentage line, which is left out: **Dr 6020 5.00 /
  Cr 1000 5.00**.
- **BR7** (where a rule applies) Rule A limited to **2400** Credit card
  suggests nothing for any line on 1000. With rule D made inactive, the
  8 Jun SPARK MOBILE line gets rule A's suggestion instead (one 6170 line,
  46.01: Dr 6170 40.01 / Dr 2100 6.00 / Cr 1000 46.01). A money-in rule
  never matches these money-out lines.
- **BR8** (OK all) "OK all confident matches" on 1000 posts the BR1, BR2
  (Caltex and Z Energy only), BR3, BR4, BR5 and BR6 suggestions, each as its
  own spend money reconciled to its line, exactly as BR1-BR6 show. The GULL
  line (no contact) and the 3 Jun line (no rule) stay unreconciled. With the
  period locked up to 5 Jun, the 2, 4 and 5 Jun lines are refused as in
  BK13 and the others are posted.
- **BR9** (saving a rule) Refused, with nothing saved: percentage lines
  adding up to 99.99% or 100.01%; a percentage of 0 or less, or with 3
  decimal places; no percentage line; a fixed amount of 0 or less; more than
  10 conditions or 20 lines; no conditions; "between" with the first amount
  more than the second; an archived account, GST code or tracking value; a
  sales-only GST code on a money-out rule (TAO7); with Department
  **required** (TC), a line on an income or expense account without a
  Department. A viewer can't create or change rules (403).
- **BR10** (existing rules) After the upgrade, the BK10 rule ("description
  contains Z ENERGY, money out: spend money to Z Energy, 6120, GST,
  inclusive") is one condition and one 100% line, and suggests exactly the
  BK6 transaction for the −46.00 line, as before. The single-condition shape
  is still accepted when saving a rule (e.g. "Save a bank rule" while
  reconciling).

**Questions for the owner (bank rules), decided** (5 Oct 2026: "do what you think is best"): splits round as payroll
allocations do; amount conditions ignore the sign; a 0.00 percentage line is
left out; "the contact named like the payee" stays.

Not supported yet (refused rather than guessed): negative percentages
(other accounting software allows them as long as the total is 100%); rules that pay invoices or
bills, make transfers or match existing transactions (rules only make spend
and receive money); rules that post by themselves; regular expressions in
conditions; standard-rated GST on foreign-currency accounts (as FXB4).

### Small differences when matching (examples not yet approved by the owner)

Like the usual adjustment. When matching a line (BK4) or paying invoices or
bills from it (BK5) and the amounts differ slightly (a merchant fee taken
off a deposit, a customer rounding up), the difference can be recorded in
the same step as an **adjustment** to an account the person chooses, with an
optional GST code. There's no limit on the difference, but the account must
be chosen.

- The adjustment is a bank transaction (BK6, BK7) for the difference: spend
  money when the line is less than what it's matched with (money in) or more
  than it (money out), otherwise receive money; dated the line date, one line
  to the chosen account, tax inclusive with a GST code or no GST without one,
  described as given ("Adjustment" if not). Its contact is the one chosen, or
  when paying, the first invoice's or bill's contact; when matching, a
  contact must be chosen.
- Payments are recorded for the amounts given (usually the full amount due),
  not the line's amount. The line is reconciled to the payments or matched
  journal lines **and** the adjustment, which together add up to it exactly.
- It all happens in one database transaction with the reconciliation: if
  anything is refused (a locked period, no account), nothing is posted.
- Unreconciling (BK11) leaves the payment and the adjustment; void them
  separately. The adjustment counts in the GST return like any bank
  transaction.

Setup as above (INV-0001 115.00 due, B1 230.00 due, both 10 May 2026).

- **BK24** Recording a difference:
  - A **+113.50** line on 20 May (INV-0001 less a 1.50 merchant fee). Pay
    INV-0001 **115.00** with an adjustment to 6020 Bank fees, no GST,
    "Merchant fee": a customer payment of 115.00 dated 20 May (Dr 1000
    115.00 / Cr 1100 115.00) and spend money to Koru Ltd dated 20 May (Dr
    6020 1.50 / Cr 1000 1.50). The line is reconciled to both (115.00 -
    1.50 = 113.50). INV-0001 is **paid**, amount due **0.00**. The spend
    money is in no GST box.
  - A **+115.50** line on 20 May instead (the customer paid 0.50 over). Pay
    INV-0001 **115.00** with an adjustment to 4100 Other revenue, GST:
    receive money from Koru Ltd of 0.50, GST inclusive: Dr 1000 0.50 / Cr
    4100 0.43 / Cr 2100 0.07. It adds **0.50** to Box 5. INV-0001 is paid
    with no overpayment.
  - A **-231.50** line on 21 May (B1 plus a 1.50 payment fee). Pay B1
    **230.00** with an adjustment to 6020, no GST: a supplier payment (Dr
    2000 230.00 / Cr 1000 230.00) and spend money to Kauri Supplies (Dr 6020
    1.50 / Cr 1000 1.50). B1 is paid.
  - Matching: a customer payment of 115.00 into 1000 on 19 May is already
    recorded. The +113.50 line on 20 May is matched to it with an adjustment
    to 6020, no GST, contact Koru Ltd: only the spend money (Dr 6020 1.50 /
    Cr 1000 1.50) is posted, and the line is reconciled to the payment and
    the spend money.
- **BK25** What's refused, with nothing posted:
  - an adjustment with no account: "Choose the account for the 1.50
    difference.";
  - matching with an adjustment and no contact: "Choose a contact for the
    1.50 adjustment.";
  - an adjustment when the amounts already add up to the line: "…already
    add up to the line, so there's no difference for an adjustment.";
  - an adjustment with a bank transaction or a transfer;
  - an adjustment to 1100 Accounts receivable (as for any bank transaction);
  - with the period locked up to 20 May, paying INV-0001 from the +113.50
    line with an adjustment: refused, and neither the payment nor the
    adjustment is posted.

  Retrying the BK24 payment with an adjustment with the same key returns
  the reconciled line and posts nothing more; the same key with another
  account is refused (409). Unreconciling it leaves the payment and the
  spend money; after that the spend money can be voided on its own.

### One transaction on several statement lines (examples not yet approved by the owner)

Sometimes the bank shows one payment or deposit as two or more lines (a
customer's payment split into two transfers, a deposit the bank credited in
parts). **Splitting** reconciles several statement lines together against
**one** posted journal line on the account. (The other way round, one
statement line for several posted transactions, such as a deposit of several
cheques, is ordinary matching, BK4.)

- The lines must be unreconciled, on the same account, all money in or all
  money out, each dated within 60 days of the journal line, and add up to it
  **exactly**. The journal line must not be reconciled already. Nothing is
  posted.
- Each line is reconciled to **its part** of the journal line (its own
  amount). The lines stay tied together: unreconciling any one of them
  unreconciles all of them, posting nothing, and is refused if any of them
  is in a locked period.
- There's **no adjustment** (BK24) when splitting: if the lines don't add up
  to the transaction exactly, it's refused. Record the difference as its own
  bank transaction first, or match instead.
- One-click OK (BK17) never suggests a split: a line that's only part of a
  transaction has no candidate with its exact amount, so it's never
  confident, and a journal line in a split is no longer a candidate for
  anything. Bulk coding (BK22) refuses a line in a split as already
  reconciled.

Setup as above, plus receive money of **300.00** from Koru Ltd on 20 May,
4000 Sales, no GST: Dr 1000 300.00 / Cr 4000 300.00 (journal line **J**
on 1000), and this statement imported into 1000:

```
Date,Amount,Payee,Particulars,Code,Reference,Balance
20/05/2026,200.00,KORU LTD,PART 1,,,200.00
03/06/2026,100.00,KORU LTD,PART 2,,,300.00
```

- **BK26** Splitting J across the 20 May +200.00 line and the 3 June
  +100.00 line posts nothing and reconciles both lines: the 20 May line to
  **200.00** of J and the 3 June line to **100.00** of J, each showing the
  split (J's 300.00 and both lines). 1000's "reconcile" count is **0**.
  The receive money can't be voided while they're reconciled ("unreconcile
  it first"). Retrying with the same idempotency key returns the same
  result and posts nothing; the same key with a different journal line is
  refused (409).
- **BK27** Refused, with nothing reconciled:
  - lines of +200.00 and +50.00 against J: "The chosen statement lines add
    up to 250.00, but the transaction is 300.00. They must add up to it
    exactly.";
  - only one line: "Choose at least two statement lines…" (match it
    instead);
  - a money-in line with a money-out line: "…all money in or all money
    out.";
  - a line on 1010, or one already reconciled, or J already reconciled;
  - a line dated more than 60 days from J;
  - with an adjustment: "An adjustment isn't available when splitting…";
  - with the period locked up to 20 May: refused ("2026-05-20 is in a
    locked period…"), and the 3 June line isn't reconciled either.
- **BK28** After BK26:
  - **Unreconciling** the 3 June line unreconciles the 20 May line too:
    both are unreconciled, nothing is posted, the receive money stays and
    can then be voided. With the period locked up to 20 May, unreconciling
    the 3 June line is refused (the 20 May line is in the locked period)
    and both stay reconciled. Retrying with the same key returns the same
    result.
  - **One-click OK**: with both lines unreconciled and J posted, neither
    line has a candidate (neither is 300.00), so neither is confident.
    After BK26, a new +300.00 line on 25 May has no candidate either (J is
    reconciled).
  - **Bulk coding** the 20 May line after BK26 is refused: "This line is
    already reconciled."
  - **Bank reconciliation report** (BK20) as at 31 May: balance in Tohyee
    **300.00**; in the bank, not in Tohyee: nothing; in Tohyee, not on the
    statement: the **100.00** of J that's on the 3 June line (shown with
    that date). Explained: 300.00 - 100.00 = **200.00**, the running balance
    on the 20 May line: fully explained. As at 30 June: nothing outstanding,
    statement and Tohyee both **300.00**. If J were dated 2 June instead (and
    the lines 30 May and 3 June), as at 31 May the 30 May line's **200.00**
    is in the bank, not in Tohyee (matched to a journal dated after the
    date).

### Foreign-currency bank accounts (examples not yet approved by the owner)

A bank or credit card account can be in a foreign currency (its currency in
the chart of accounts, e.g. USD). Following common practice, which keeps every
transaction in both currencies:

- **Every journal line on a foreign-currency account has both amounts**: the
  foreign amount, the NZD (base) amount and the exchange rate (NZD per 1
  unit of the foreign currency). The foreign amount is on the same side as
  the NZD amount (a debit of NZD 1,654.30 is a debit of USD 1,000.00). The
  database refuses a line on a foreign-currency account without a foreign
  amount in that currency, and a foreign amount on an NZD account. Lines
  posted before Tohyee kept foreign amounts keep only their NZD amount.
- **Rates** have up to 8 decimal places. NZD amount = foreign amount x rate,
  worked out with the full rate and rounded once to cents, half away from
  zero (R3). The database checks this for every line posted at a rate.
- An account's **foreign balance** is its opening foreign balance (below),
  if any, plus its lines' foreign amounts (debits less credits); its **NZD
  balance** is the usual ledger balance. Statement lines, matching and the
  bank reconciliation report use the foreign balance and foreign amounts;
  NZD is shown beside them.
- **Opening foreign balance.** An account that already has NZD-only
  postings needs its foreign balance entered **once**, as at a date on or
  after its last NZD-only posting, before it can take statement lines or
  new postings. It records that the NZD balance at that date is that many
  units of foreign currency; it posts nothing. Afterwards nothing can be
  posted to the account dated on or before that date. The foreign balance
  must have the same sign as the NZD balance (both zero, both money in the
  account, or both owed). Accounts with no postings don't need one.
- **The rate shown on a statement line** is the last rate used for its
  currency on or before the line's date: the latest of a rate a posted line
  in that currency was converted at (spend or receive money, a transfer
  into a foreign account, a manual journal) and a revaluation's closing rate
  for that currency (by date; on the same date, the one entered last). The
  line shows its NZD value at that rate. It's filled in and can be changed.
  With no such rate, the rate must be typed. Rates of money leaving at its
  carrying value (transfers out) aren't market rates and aren't used.
- **Spend and receive money** on a foreign account are in the account's
  currency, converted at the rate given (or the one shown). Only zero-rated
  (ZERO), exempt (EXEMPT) and no-GST (NONE) codes, or no tax code, can be
  used: standard-rated GST on foreign-currency transactions isn't supported
  yet. Several lines are allowed when each line's NZD amount (rounded on its
  own) adds up to the NZD amount of the total; otherwise it's refused. In the
  GST return and project costs they count at their NZD amounts.
- **Transfers** between an NZD account and a foreign account: the NZD side is
  what really moved, so it's given in NZD and in the foreign currency.
  - **Out of a foreign account**: the foreign amount leaves at its **carrying
    value** = the account's NZD balance x foreign amount / foreign balance, on
    the transfer date, rounded once to cents; taking everything left takes
    the whole remaining NZD balance (the weighted-average stock approach,
    W1-W4). The NZD account gets the NZD received, and the difference goes to
    **7020 Realised currency gains and losses** (a gain is a credit). A
    transfer out can't take more than the foreign balance.
  - **Into a foreign account**: booked at the NZD that left; the rate stored
    is NZD / foreign amount (8 decimal places, for information).
  - Nothing but a revaluation can be posted to a foreign account dated
    before its latest transfer out (its carrying value would change); post
    in date order.
    Transfers between two foreign-currency accounts aren't supported yet.
- **Revaluation** (F1-F7) of an account whose foreign balance is known uses
  it; typing a different foreign balance is refused. Its lines on the account
  have a foreign amount of 0.00 (only the NZD value changes) at the closing
  rate. Accounts without a known foreign balance still have it typed.
- **Imports** record each line's currency: the file's, when it says (OFX
  CURDEF, CAMT.053 Ccy, MT940 balances, a CSV or Excel currency column),
  otherwise the account's. A file in another currency is refused. **Akahu
  bank feeds can't be linked to foreign-currency accounts**: Akahu's
  transactions don't say their currency.
- **Invoices and bills** in the line's currency can be paid from it, at a rate
  (MC5, not yet approved by the owner); NZD ones can't be paid from a
  foreign-currency line, and one-click OK never suggests invoices or bills for
  one. Adjustments (BK24) aren't available on foreign-currency lines yet.

Setup as above, plus 1030 **USD account** (bank, USD), the customer Etsy and
the supplier Amazon Web Services. 1030 was set to USD before Tohyee kept
foreign amounts, and has one posting from then: a manual journal on 1 Jun
2026, Dr 1030 1,600.00 / Cr 3000 1,600.00 (USD 1,000.00 received, but only the
NZD was kept). This statement is imported into 1030 (after FXB1):

```
Date,Amount,Payee,Particulars,Code,Reference,Balance
03/07/2026,1000.00,ETSY PAYMENTS,,,,2000.00
05/07/2026,-50.00,AMAZON WEB SERVICES,,,,1950.00
10/07/2026,-500.00,TRANSFER TO NZD,,,,1450.00
20/07/2026,610.00,TRANSFER FROM NZD,,,,2060.00
05/08/2026,-2060.00,TRANSFER TO NZD,,,,0.00
```

- **FXB1** Opening foreign balance. Before it's entered, importing that file
  into 1030, or posting to 1030, is refused: "Account 1030 (USD account) has
  postings from before Tohyee kept foreign amounts. Enter its USD balance as
  at a date (its opening foreign balance) first." Entering **USD 1,000.00 as
  at 30 Jun 2026** records USD 1,000.00 = NZD **1,600.00** (1030's NZD balance
  on 30 Jun) and posts nothing; the trial balance doesn't change. 1030's
  balance is then USD 1,000.00 / NZD 1,600.00. Refused: a second opening
  balance for 1030; one dated before 1 Jun (before its last NZD-only
  posting); USD -1,000.00 (the other sign); one for 1000 (an NZD account) or
  for a USD account with no postings ("doesn't need one"); and afterwards, a
  manual journal on 1030 dated 30 Jun 2026 or earlier. Retrying with the
  same idempotency key returns the same opening balance.
- **FXB2** Receive USD 1,000.00 at 1.6543. The 3 Jul line (+1,000.00) shows no
  rate (none has been used for USD yet), so one must be typed; without it
  it's refused ("Type the exchange rate…"). Receive money from Etsy, 4000
  Sales, ZERO, at **1.6543**: NZD **1,654.30** (1,000.00 x 1.6543). Journal on
  3 Jul: Dr 1030 1,654.30 (USD 1,000.00 at 1.6543) / Cr 4000 1,654.30. The
  line is reconciled. It adds **1,654.30** to Box 5 and Box 6 of the July GST
  return. 1030: USD 2,000.00 / NZD 3,254.30.
- **FXB3** Spend USD 50.00 at 1.66. The 5 Jul line (-50.00) shows the last
  USD rate, **1.6543** (FXB2), and NZD **-82.72** (50.00 x 1.6543 = 82.715,
  rounded half away from zero). Changing the rate to **1.66**: spend money to
  Amazon Web Services, 6040 Software and subscriptions, no GST, NZD **83.00**.
  Journal on 5 Jul: Dr 6040 83.00 / Cr 1030 83.00 (USD 50.00 at 1.66). In no
  GST box. 1030: USD 1,950.00 / NZD 3,171.30. The next line now shows 1.66.
- **FXB4** What's refused on foreign-currency spend and receive money, with
  nothing posted:
  - the 5 Jul line with tax code GST: "GST on foreign-currency spend and
    receive money isn't supported yet. Use zero-rated (ZERO), exempt
    (EXEMPT) or no GST (NONE)…";
  - two lines of USD 10.01 at 1.5 (15.015 → 15.02 each, 30.04; but USD 20.02
    x 1.5 = 30.03): "…the lines come to NZD 30.04 but the total is NZD
    30.03…". Two lines of USD 30.00 and USD 20.00 at 1.66 (49.80 + 33.20 =
    83.00 = USD 50.00 x 1.66) are allowed;
  - a rate of 0, or with more than 8 decimal places;
  - a bank transaction in USD on 1000 (an NZD account) is still refused.
- **FXB5** Transfer out: from the 10 Jul line (-500.00), a transfer to 1000,
  NZD **820.00** received. Carrying value = 3,171.30 x 500.00 / 1,950.00 =
  813.1538… → **813.15**, so the gain is 820.00 - 813.15 = **6.85**. Journal on
  10 Jul: Dr 1000 820.00 / Cr 1030 813.15 (USD 500.00 at carrying value) /
  Cr 7020 6.85. 1030: USD 1,450.00 / NZD 2,358.15. A +820.00 line on 1000 on 10
  Jul matches the 1000 journal line (BK4). Transferring USD 1,450.01 is
  refused (more than the foreign balance); a transfer from 1030 without the
  NZD received is refused.
- **FXB6** Transfer in: from a -1,000.00 line on 1000 on 20 Jul, a transfer to
  1030, USD **610.00** received. Journal on 20 Jul: Dr 1030 1,000.00 (USD
  610.00, rate 1.63934426) / Cr 1000 1,000.00. The 20 Jul +610.00 line on 1030
  then **matches** the 1030 journal line (USD 610.00), posting nothing. 1030:
  USD 2,060.00 / NZD 3,358.15. Now a spend money on 1030 dated 9 Jul (before
  the FXB5 transfer out) is refused.
- **FXB7** Revaluation on 31 Jul 2026 at 1.64 (reversal 1 Aug), with no
  foreign balance typed: the foreign balance is USD **2,060.00** from the
  ledger; revalued 2,060.00 x 1.64 = **3,378.40**; carrying **3,358.15**;
  Dr 1030 20.25 (USD 0.00 at 1.64) / Cr 7000 20.25, reversed on 1 Aug.
  Typing USD 2,000.00 for 1030 is refused ("…the ledger has USD 2,060.00…").
  The bank reconciliation report for 1030 as at 31 Jul: balance in Tohyee
  **USD 2,060.00** (NZD 3,378.40), statement balance **USD 2,060.00** (the 20
  Jul line's running balance), nothing outstanding: fully explained. The 5 Aug
  line now shows the rate **1.64** (the revaluation, later than the 20 Jul
  transfer's 1.63934426).
- **FXB8** Transfer everything left: from the 5 Aug line (-2,060.00), a
  transfer to 1000, NZD **3,400.00** received. After the 1 Aug reversal 1030's
  NZD balance is 3,358.15, and all USD 2,060.00 is leaving, so the carrying
  value is the whole **3,358.15** and the gain **41.85**: Dr 1000 3,400.00 /
  Cr 1030 3,358.15 (USD 2,060.00) / Cr 7020 41.85. 1030: USD 0.00 / NZD 0.00.
  With NZD 3,300.00 received instead it would be a loss of 58.15: Dr 7020
  58.15.
- **FXB9** Invoices and bills: a +115.00 line on 1030 can't pay INV-0001 (NZD):
  "…Invoice INV-0001 is in NZD, so it can't be paid from a USD statement line
  yet…" (a USD invoice can be, MC5); one-click OK suggests no invoice for it, and an
  adjustment on it is refused. Voiding the FXB3 spend money (after
  unreconciling) posts its exact reversal, foreign amount included.
- **FXB10** Imports: a CSV with a Currency column saying NZD, into 1030, is
  refused: "This file is in NZD, but 1030 (USD account) is in USD. Nothing was
  imported."; an OFX file with CURDEF USD into 1000 is refused the same way.
  The file above (no currency column) is recorded in USD. An Akahu feed
  can't be linked to 1030 ("…Akahu's transactions don't say their
  currency…").
- **FXB11** After FXB1-FXB8 the trial balance as at 31 Aug 2026 still balances
  in NZD: 1030 **0.00**, 7020 **48.70** credit (6.85 + 41.85), 7000 nothing
  (the revaluation was reversed), 4000 1,754.30 credit (FXB2's 1,654.30 and
  INV-0001's 100.00), 6040 83.00 debit.
- **FXB12 A transfer out before a revaluation is reversed** (5 Oct 2026: refuse, and let a revaluation be voided).
  After FXB7, 1030 holds USD 2,060.00 = NZD 3,378.40 on 31 Jul (3,358.15
  carrying plus the 20.25 revaluation, reversed on 1 Aug). Before this fix,
  all USD 2,060.00 transferred to 1000 dated **31 Jul** (NZD 3,400.00
  received) took 3,378.40 "at carrying value" (gain 21.60), then the 1 Aug
  reversal credited 1030 another 20.25: USD 0.00 but **NZD -20.25**, with
  20.25 of the real gain missing.
  - **Refused**: "1030 (USD account) was revalued on 2026-07-31 (FXREV-n),
    and that isn't reversed until 2026-08-01. A transfer out dated before
    then isn't supported: void the revaluation, post the transfer, then
    revalue again, or date the transfer 2026-08-01 or later." (Dates as in
    the existing MC8 message.) The same for a
    transfer out dated before the revaluation (e.g. 30 Jul), which would
    leave the revaluation counting money that had already gone. Dated 1 Aug
    or later it's allowed (FXB8).
  - **Voiding a revaluation** posts the exact reversal of its journal, dated
    the revaluation date, and of its reversal journal, dated the reversal
    date, for every account it revalued (a run covering 1030, 1100 USD and
    2000 USD is voided as a whole). Period locks apply to both dates. It's
    refused once a later revaluation of any of its accounts exists, and
    voiding twice is refused. The revaluation is kept, shown as voided, with
    who voided it and when (audit history). A voided revaluation no longer
    counts for FXB12, FXB13, F5 or the statement line rate (its rate isn't
    shown).
  - **Then**: void FXB7's revaluation (1030 back to NZD 3,358.15 on 31
    Jul), transfer all USD 2,060.00 out on 31 Jul for NZD 3,400.00: carrying
    **3,358.15**, gain **41.85**: Dr 1000 3,400.00 / Cr 1030 3,358.15 (USD
    2,060.00) / Cr 7020 41.85. 1030: USD 0.00 / NZD 0.00. Revaluing 1030 on
    31 Jul again: "nothing to revalue" (USD 0.00). ERP software gets the same
    result by revaluing at period end, after everything in the period is
    posted.
- **FXB13 Overlapping revaluations of a bank account**. Had FXB7's reversal been dated 1 Sep, a revaluation of
  1030 on 15 Aug would be refused, as receivables and payables already are
  (MC8): "Account 1030 USD was revalued on 2026-07-31 (…), and that isn't
  reversed until 2026-09-01. Revaluing it again before then isn't supported
  yet." One dated 1 Sep or later is allowed.
- **FXB14 A currency with no cents**. 1050
  **JPY account** (bank, JPY), opening foreign balance JPY 100,000 = NZD
  1,050.00. A statement line of JPY -1,000 coded as spend money, 6040,
  NONE, at **0.0105**: NZD **10.50**: Dr 6040 10.50 / Cr 1050 10.50 (JPY
  1,000 at 0.0105). Today it's refused because the line total is compared
  as "1000.00" against "1000"; the fix compares at the currency's own
  decimal places and posts nothing different. (An organisation whose own
  currency has no cents, e.g. JPY, isn't covered by this example.)

### Not supported yet (refused rather than guessed)

- **Akahu bank feeds for foreign-currency accounts**: Akahu's transaction
  data has no currency, so a feed can't be linked to one (FXB10). Import
  statement files instead.
- **Standard-rated GST on foreign-currency spend and receive money** (FXB4),
  paying NZD invoices or bills from a foreign-currency line (FXB9), and
  adjustments on foreign-currency lines. (Paying invoices and bills in the
  line's own currency is built: MC5.)
- **Transfers between two foreign-currency accounts**, and posting to a
  foreign-currency account dated before its latest transfer out (FXB6).
- **Splitting with an adjustment**: the statement lines must add up to the
  transaction exactly (BK27).
- **Older Excel files** (.xls): save them as .xlsx or CSV.

## Personal and mixed-use bank and card accounts (MU1-MU14; built by Claude 3 Nov 2026, following common practice, not yet reviewed)

A sole trader often pays for the odd business thing with a personal card or
account. other accounting software has no "mixed use" setting: the usual other accounting software set-up (from
Claude's knowledge of other accounting software, not re-checked today) adds the personal card as
a bank account that works as a clearing account, codes each business
purchase to its expense with spend money, and credits the owner with the
same amount (Owner A Funds Introduced), so the business books never carry
the personal card's debt. Tohyee does the same for each business line, in
one step, and keeps the household lines out of the business books.

- An account is **business only** (as before), **mixed use** or
  **personal**. A mixed-use or personal account has an **owner account**
  (equity; 3000 Owner funds introduced to start with).
- Its lines are never reconciled. Each one is **reviewed**: **business**,
  **private**, **split** (part business, part private) or, for money in,
  a **refund** of a business purchase. Reviewing a line marks it so it isn't
  counted as waiting to be reconciled; the line itself never changes.
- A business part posts **spend money** on the account (Dr expense, Dr GST /
  Cr the account) and an **owner journal** (Dr the account / Cr the owner
  account), both on the line's date. The account's balance in Tohyee stays
  **0.00**: nothing on the card is owed by the business.
- A refund posts **receive money** using the original's accounts and tax
  codes, and the owner journal the other way round.
- Undoing a review voids what it posted on the line's date and puts the
  line back to review. The review stays in the history, marked undone.

Setup: Aroha Lawn Care, Aroha Ngata's sole-trader business, NZD, the
standard chart and codes, registered for GST from the start and confirmed
(GSR1). 1000 Business bank account (business only); **2410 Aroha's Visa**
(credit card, mixed use, owner account 3000); **1020 Aroha's everyday
account** (bank, personal). Contacts Z Energy, Warehouse Stationery,
Countdown and PB Tech. All made up.

- **MU1 Choosing how an account is used.** An admin sets 2410 to mixed use
  with owner account 3000. It's refused while 2410 has a balance in Tohyee
  other than 0.00 or any reconciled line ("this card is already in the
  business books"), and the owner account must be an equity account. Each
  change is in the audit trail (`bank_account.usage_changed`). A mixed-use
  or personal account never takes an opening balance: what Aroha owes on her
  Visa isn't a business debt. To treat a card as a business liability, keep
  it business only and enter its balance as for any card.
- **MU2 A business purchase.** -46.00 Z ENERGY on 21 May on 2410, reviewed
  as business: Z Energy, 6120 Motor vehicle expenses, GST, receipt held.
  Spend money on 21 May: Dr 6120 **40.00** / Dr 2100 **6.00** / Cr 2410
  46.00, and the owner journal: Dr 2410 46.00 / Cr 3000 **46.00**. 2410's
  balance in Tohyee is **0.00**. May's GST return gets **46.00** in Box 11
  and **6.00** purchases GST (as BK6). The line shows "Business" and isn't
  reconciled.
- **MU3 A private purchase.** -120.00 COUNTDOWN on 22 May, marked
  private: nothing is posted and no GST is claimed. The line is kept as
  imported and shows "Private".
- **MU4 A split purchase.** -230.00 WAREHOUSE STATIONERY on 23 May:
  business **80.50** to 6140 Printing and stationery, GST, receipt held;
  private **149.50**. Spend money: Dr 6140 **70.00** / Dr 2100 **10.50** /
  Cr 2410 80.50; owner journal Dr 2410 80.50 / Cr 3000 80.50. The business
  part must be more than 0.00 and less than 230.00 (otherwise it's
  business or private).
- **MU5 GST needs evidence.** MU2 with GST but "I have the receipt or tax
  invoice" not ticked is refused; Aroha can tick it or choose no GST
  (NONE: Dr 6120 46.00 / Cr 2410 46.00, owner journal 46.00). A general
  retailer, fuel, parking or a subscription is never assumed to be business
  from the merchant's name: nothing is coded without a person (or a Full
  access AI with evidence) saying so. An AI follows GSR10: `gstEvidence`
  is required for GST while registered; while registration is unconfirmed
  only no-GST lines (`no_gst_supply`); not registered, GST codes are
  refused (NR2).
- **MU6 What the books show.** After MU2-MU4: 3000 Owner funds introduced
  **126.50** credit; 6120 40.00; 6140 70.00; GST 16.50 claimable; 2410
  **0.00**, so the balance sheet shows no Visa debt. The 149.50 and 120.00
  household spending isn't anywhere in the books.
- **MU7 Paying the card from the business account.** 1000 has -500.00
  VISA PAYMENT on 30 May; 2410 has +500.00 PAYMENT THANK YOU the same day.
  A transfer from 1000 to 2410 is refused (it would put a balance on 2410).
  The 1000 line is coded on the reconcile screen as spend money to 3100
  Owner drawings, no GST: Dr 3100 **500.00** / Cr 1000 500.00. On 2410 the
  +500.00 can only be private (or a refund, MU8): money in on a mixed-use
  account is never expensed or income, so the purchases (MU2, MU4) are
  the only expenses and the repayment isn't counted again. The review list
  labels it "Looks like a payment from 1000 Business bank account".
- **MU8 A refund.** +46.00 Z ENERGY REFUND on 2 Jun, a refund of MU2:
  receive money Dr 2410 46.00 / Cr 6120 **40.00** / Cr 2100 **6.00**, owner
  journal Dr 3000 **46.00** / Cr 2410 46.00. A part refund of 23.00: Cr 6120
  20.00 / Cr 2100 3.00, owner journal 23.00. The refund's lines must use
  the original's accounts and tax codes, and can't add up to more than the
  original's business part not yet refunded (a second 46.00 refund of MU2 is
  refused). A full 230.00 refund of MU4 is business **80.50** (6140, GST) and
  private 149.50. Its GST is counted as receive money is (BK7).
- **MU9 Undo.** Undoing MU2: the spend money is voided on **21 May** (Dr
  2410 46.00 / Cr 6120 40.00 / Cr 2100 6.00) and the owner journal reversed
  on 21 May (Dr 3000 46.00 / Cr 2410 46.00); the line is back to review and
  the review shows who undid it and when. Undoing MU3 posts nothing.
  Refused in a locked period (BK13), and while a refund of it hasn't been
  undone ("undo the refund first").
- **MU10 No way round it.** On 2410: matching, spend money, transfers and
  bank rules on the reconcile screen are refused ("review it instead"); so
  is anything that would leave its balance in Tohyee other than 0.00 (a
  transfer, a manual journal, voiding MU2's spend money on its own).
  "Include" on a reviewed line is refused (undo the review). A line not yet
  reviewed can still be excluded as a duplicate (BK12).
- **MU11 Duplicate imports.** Importing the same file again adds no lines
  (BK2). A line flagged as a possible duplicate of a line reviewed as
  business, split or refund can't be reviewed as business, split or refund
  until the person says it isn't a duplicate; it can be marked private, or
  excluded.
- **MU12 A personal account.** Lines imported into 1020 come in **private**
  automatically (nothing posted, not counted as waiting). Its -64.40 PB TECH
  line can still be reviewed as business, as MU2. Changing 1020 to mixed use
  puts the automatically private lines back to review; lines a person
  reviewed stay as they are. Changing 2410 to personal makes its unreviewed
  lines private.
- **MU13 Back to business only.** 2410 can't become business only while
  any business, split or refund review is in place (undo them first).
  Private reviews end, and their lines stay excluded. From then on it's an
  ordinary card: its balance, if the business takes it on, is entered as an
  opening balance as for any card.
- **MU14 AI.** Any key can list the lines to review and see each account's
  use (`list_mixed_use_lines`). Only a Full access key can review lines
  (`review_mixed_use_line`, and `review_mixed_use_lines` for up to 100 at a time as a durable batch), and it can undo only its own reviews
  within 24 hours (AIB8); a person undoes the rest. No key can change how
  an account is used.

Not decided (not built as answers): whether
business money paid **into** a personal account (a customer paying Aroha
directly) should be allowed and to which owner account; whether a separate
drawings account should take the owner side of refunds; when a receipt is
legally needed for the GST claim (Tohyee asks for one on every GST claim);
whether a business share of a mixed purchase should follow an
apportionment rule (e.g. a set percentage for phone or vehicle use) rather
than a typed amount; and how the refund of a purchase should fall in the
GST return's boxes (Tohyee counts it as receive money, as BK7). Tested in
`tests/integration/mixed-use-accounts.test.ts` and
`tests/unit/mixed-use.test.ts`.

## Bank and ledger fixes, and more on late fees (BKF1-BKF10, LATE13-LATE14; 25 Nov 2026; following common practice, not yet reviewed)

Tested in `tests/integration/bank-ledger-fixes.test.ts`,
`tests/integration/late-fees.test.ts`, `tests/integration/spreading.test.ts`
(SW25) and `tests/integration/consolidation.test.ts`. A made-up business,
NZD, uses account 1000 and the BK1 statement lines. Nothing here changes
journals already posted: BKF10 helps a bookkeeper find past damage, which
they put right themselves (void, remove and redo, exclude).

- **BKF1 Possible duplicates wait for a person.** A card purchase of
  -46.00 on 21 May comes in from an OFX file, then again from a CSV, so the
  CSV's line is flagged as a possible duplicate (BK3). A bank rule codes
  this payee. "OK all confident matches" reconciles the OFX line only (1
  succeeded): one spend money of **46.00**, not 92.00. The flagged line
  shows "Possible duplicate" instead of a one-click match. An AI's batch or
  bank rule refuses it, saying it may be a duplicate. A person opens it and
  either excludes it, or (if it really is a second purchase) reconciles it
  by hand. A line whose look-alike is excluded isn't treated as a duplicate.
- **BKF2 Paying an invoice that's already paid.** INV-0001 for 115.00 was
  paid on the invoice screen. Its +115.00 statement line is then
  reconciled by "paying" INV-0001 again. That's refused: "Invoice INV-0001
  is already paid…", saying to match the line to the payment already
  recorded instead. Nothing is posted. If an invoice owes 15.00 and 115.00
  is set against it, that's refused too, saying what it owes. If the
  customer really did pay twice, the person ticks "keep the extra as the
  customer's credit" (allowOverpayment on the API): the second payment is
  **115.00**, all overpayment (OP4).
- **BKF3 Remove & redo takes the adjustment back too.** A +112.50 line is
  matched to a 115.00 customer payment with a 2.50 bank fee adjustment
  (BK24), which posted spend money of 2.50. Remove & redo unreconciles the
  line and voids that spend money on 20 May; the payment stays (BK45). The
  bank account is back to **115.00**. Redone the same way, it's **112.50**
  again, with one 2.50 fee, not two.
- **BKF4 Edit this journal is for manual journals.** Only a manual journal,
  or the replacement from correcting one, can be corrected in the ledger.
  A recode (moving INV-0001's line from 4000 to 4100), a livestock
  valuation or rations adjustment, imported history, and every journal a
  document or payment posted are refused, each saying where to change it.
  The invoice line still says 4100, and the ledger agrees.
- **BKF5 The lock date and things that post no journal.** Applying a
  credit note dated 20 May takes the same lock on the lock date as posting
  a journal does. If May is closed while the application is being saved,
  the close waits for it to finish: the application is never saved into a
  month that was already closed.
- **BKF6 Whole yen.** A JPY customer overpays JPY 500. Applying JPY 0.50 of
  it to another invoice is refused ("must be a whole number"); applying
  JPY 500 is fine, leaving that invoice owing JPY **500**. The same goes for
  refunds of overpayments and credit notes: amounts are in the currency's
  own smallest unit.
- **BKF7 Excluding in a locked period.** May is locked to 31 May. A 20 May
  line can't be excluded, or included again ("2026-05-20 is in a locked
  period…"), since that changes May's bank reconciliation. A June line can.
- **BKF8 Undoing keeps custom fields.** Undoing a Spreading month (SW25),
  or rolling back a depreciation run, reverses each line with its custom
  fields as well as its tracking, and the journal's own custom fields. A
  report filtered by one shows the month and its undo together.
- **BKF9 Voids don't pull the average rate.** In CO3, Kowhai Pty Ltd also
  posts AUD 50,000.00 of sales on 31 October (1.1500) and voids it the same
  day. October's average stays **1.1200**: a journal and its reversal in the
  same month are left out of the weighting, because together they're
  nothing. A void in a later month counts in that month.
- **BKF10 Worth checking.** The bank reconciliation report lists, without
  changing anything: a possible duplicate that's reconciled as well as the
  line it may duplicate (BKF1); and a payment into the account on an
  invoice that already had a payment, where the later one became an
  overpayment (BKF2), e.g. 21 May, 115.00 on INV-0001, 115.00 overpaid.
  Lines left on the account by BKF3 already show under "In Tohyee, not yet
  on the statement".
- **LATE13 Turning on the monthly run.** An admin ticks "charge by itself on
  the 1st" on 15 December. December counts as done, so nothing is charged
  that day; the first run is on **1 January**, and the screen says so.
  Saving the settings again while it's on doesn't move it.
- **LATE14 Only what's still owing on the charge date.** INV-0040 is charged
  on 30 November; Hilltop pays the last $500.00 on 20 December. On 31
  December nothing is owing, so it isn't charged: interest for 1-19
  December (about $3.12) is never charged. An invoice due 31 October and
  paid on 25 November is never charged a fee or interest by the 30
  November run either, and nor is one whose part payments take it under
  the minimum. The screen says this plainly. Whether interest should run to
  the day of payment instead is for the owner to decide.

  that currency, at the rate for the charge date, rounded to its smallest
  unit.
