# Worked examples: Ledger: journals, rounding, locked periods and corrections

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

Tests for some of these examples (the rest are named beside each example):

- `tests/unit/decimal.test.ts` (R1, R3)
- `tests/integration/ledger.test.ts` (R2, R4, R5, L1-L4, C1-C5, C7, D1, D2,
  P1-P3)
- `tests/integration/recode.test.ts` (RCD1-RCD6, not yet approved)
- `tests/integration/journal-drafts.test.ts` (MJD1-MJD9, not yet approved)
- `tests/integration/inventory-fx.test.ts` (W1, W2, W7, W8, C6, D3, F1-F7)
- `tests/integration/auth-routes.test.ts` (D1, D2 over HTTP)
- `tests/integration/contacts.test.ts` (D1, D2 for contacts)

## Money and rounding

- **R1** Amounts are exact decimals, never floating point:
  `0.1 + 0.2` is exactly `0.3`.
- **R2** Posted amounts have exactly the currency's minor units. A journal
  line of `3.333` NZD is refused ("at most 2 decimal places"). Amounts are
  stored as e.g. `115.00`.
- **R3** Rounding is half away from zero, applied once, at the posting
  boundary: `2.345 -> 2.35`, `-2.345 -> -2.35`, `10 / 3 -> 3.33`,
  `20 / 3 -> 6.67`.
- **R4** Journals must balance exactly: `Dr 10.00 / Cr 9.99` is refused.
  PostgreSQL also refuses an unbalanced journal at commit.
- **R5** Journals are posted in the base currency only. A `USD` journal in an
  `NZD` organisation is refused. (Lines on foreign-currency accounts carry
  their foreign amount as well: FXB1-FXB11.)

## Locked periods

With a lock date of 31 Mar 2026:

- **L1** 1 Apr 2026 posts. (Regression check: an earlier version rejected
  every date once any lock was set, because it compared a Date object with a
  string.)
- **L2** 31 Mar 2026 and 10 Feb 2026 are refused.
- **L3** Reopening February (moving the lock to 31 Jan 2026, with a reason;
  without one it's refused) reopens March too: 10 Feb 2026 posts and
  15 Jan 2026 is still refused. (The unlock window this used to describe is
  gone: see "Year end and period close".)
- **L4** A retry of a journal that was posted before the period was locked
  returns the original journal instead of an error.

## Corrections

- **C1** Correct journal #1 (Dr bank 100 / Cr sales 100) to 125 on 2 Jul:
  posts a reversal (Dr sales 100 / Cr bank 100) and a replacement
  (Dr bank 125 / Cr sales 125), both dated 2 Jul. Journal #1 is unchanged.
- **C2** Correcting journal #1 again is refused ("already been corrected").
- **C3** Retrying the same correction (same idempotency key) returns the
  same reversal and replacement.
- **C4** The replacement can itself be corrected later.
- **C5** A reversal can't be corrected.
- **C6** Journals created by stock movements or FX revaluations can't be
  corrected in the ledger; correct them with a stock adjustment/return.
- **C7** The correction date must be in an open period (see L1-L3).

### Recoding a posted line (RCD1-RCD6)

Chosen by Claude on 14 Oct 2026 when the owner said to go with its judgement
; not yet reviewed. Tested in `tests/integration/recode.test.ts`.
Only a line's account and tracking change, with a reason. Its amount, GST
code, contact and control accounts never change, so a filed GST return isn't
affected. A correcting journal (origin "recode") on the document's own date
moves the line's amount, and the document line is updated to match.

- **RCD1** A bill dated 10 May 2026 has a line of 500.00 + GST on 6010
  Accounting fees. Recoding line 1 to 6100 Legal fees ("It was the
  lawyer's invoice") posts Dr 6100 **500.00**, Cr 6010 **500.00** on 10 May
  2026. The bill's line now shows 6100, and May's profit and loss has 6100
  500.00 and 6010 0.00. Accounts payable and GST don't move.
- **RCD2** An invoice line of 1,000.00 on 4000 Sales, recoded to 4100
  Other revenue, posts Dr 4000 1,000.00, Cr 4100 1,000.00 on the invoice
  date.
- **RCD3** With the lock date at 31 May 2026, RCD1's bill can't be recoded
  (its journal would be dated 10 May). Use a journal in an open period.
- **RCD4** Bank transactions:
  - Spend money of 80.00 + GST on 6020 Bank fees, recoded to 6130 Office
    expenses: Dr 6130 80.00, Cr 6020 80.00.
  - Receive money on 4100 Other revenue, recoded to 4200 Interest income:
    Dr 4100, Cr 4200.
  - The bank line and its reconciliation don't change.
- **RCD5** Tracking only: a line on 6010 tagged Department Retail, retagged
  Wholesale, posts Dr 6010 (Wholesale), Cr 6010 (Retail) for the line's
  amount. A required category can't be left off.
- **RCD6** Refused:
  - a draft (edit it instead), or a voided document;
  - a stock item's line (it moved stock);
  - a line on a fixed asset account, or a recode to one (use the fixed asset
    register);
  - a recode to a control account (bank, card, receivables, payables, GST,
    stock and the like);
  - a recode that changes nothing, or has no reason.

  Credit notes aren't recoded yet; void and re-enter them.

## Draft manual journals (examples not yet approved by the owner)

Like the usual draft manual journals: a draft posts nothing
until someone posts it. Tested in `tests/integration/journal-drafts.test.ts`.

A 12-month software subscription of $1,200.00 was expensed to 6040
Software and subscriptions; at 30 Jun 2026 six months are still to come.

- **MJD1** Save a draft dated 30 Jun 2026, reference PREPAY-JUN: Dr 1200
  Prepayments 600.00 / Cr 6040 Software and subscriptions 600.00. Nothing
  is posted: no journal, and the trial balance is unchanged (1200 and 6040
  still 0.00 and 1,200.00). The draft shows who saved it and when.
- **MJD2** A draft is checked like a journal when it's saved: Dr 600.00 /
  Cr 550.00 is refused ("doesn't balance: debits 600, credits 550"), as are
  one line, a line with both a debit and a credit, and an unknown or
  archived account. Nothing is saved.
- **MJD3** Editing the draft to 650.00 each side replaces its lines; still
  nothing is posted.
- **MJD4** Posting the draft posts one manual journal dated 30 Jun 2026,
  reference PREPAY-JUN: Dr 1200 650.00 / Cr 6040 650.00, recorded as posted
  by the person who posted it. The draft is marked posted and links the
  journal. The trial balance shows 1200 650.00 Dr and 6040 550.00 Dr.
- **MJD5** Posting it again returns the same journal; no second journal.
  A posted draft can't be edited or deleted (the database refuses it too);
  correct the journal instead (C1).
- **MJD6** With June locked (lock date 30 Jun 2026), posting a draft dated
  30 Jun 2026 is refused and the draft stays a draft; changed to 1 Jul
  2026, it posts.
- **MJD7** A draft that hasn't been posted can be deleted (bookkeeper and
  up); nothing was ever posted. Viewers can see drafts but not save, post or
  delete them.
- **MJD8** Saving with the same idempotency key and the same content
  returns the same draft (D1); the same key with different content is
  refused (D2).
- **MJD9** A draft saved by an AI key records the person
  and the key ("jade@… via AI key \"Claude on my laptop\""); the key can save
  and post drafts at its level but can never delete one.

## Duplicate and retried commands

- **D1** Same idempotency key + same content: returns the original, creates
  nothing (201 then 200).
- **D2** Same key + different content: refused (409).
- **D3** A retried stock sale after all stock was sold returns the original
  sale; it does not fail with "no stock on hand".

### Void for manual journals (VJ1-VJ5; the details are Claude's, not yet reviewed)

Tested in `tests/integration/void-journals.test.ts`.

- **VJ1** A posted manual journal (or a correction's replacement) has
  **Void** beside Edit this journal, for bookkeepers and up. It cancels the
  journal with no new version. Not for reversals, or journals an invoice,
  bill, payment or other record posted: those are undone at the record.
- **VJ2** First a preview of what it does to each account. Two journals Dr
  6010 / Cr 3000 of **100.00** (10 Jun) and **40.00** (12 Jun): 3000 debit
  **140.00**, 6010 credit **140.00**.
- **VJ3** Then each gets its exact reversal, linked to it, dated its own
  day unless another date is chosen, described "Void of journal #n: " and
  the reason. Nothing is deleted. The journal's page says "Voided". It
  can't then be edited or voided again; a retry does nothing more.
- **VJ4** Refused (the preview says why): a date in a locked period (a
  date in an open period can be chosen instead), a line reconciled with a
  bank statement line (unreconcile it first), already voided or corrected,
  or something changed since the preview.
- **VJ5** Several at once: tick manual journals in the Journals list, then
  **Void selected** (up to 100), with the same preview. Viewers can't void.

### Leaving out voided pairs (VP1-VP3; the details are Claude's, not yet reviewed)

Tested in `tests/integration/void-journals.test.ts`. In October 2026: A
(11.00) voided on its date; B (12.00) corrected on its date to 13.00; C
(14.00); D (15.00) voided on 2 Nov.

- **VP1** The Journals list leaves out voided or corrected journals and
  their reversals unless **Show voided and reversals** is ticked: it shows
  B's replacement and C (D's reversal isn't in October, but D has one, so
  D is left out too).
- **VP2** Ticked, voided journals show **Voided** and corrected ones
  **Corrected**.
- **VP3** Account transactions and the general ledger have **Leave out
  voided pairs**, on by default on screen: a journal and its reversal both
  within the dates are left out (A and B with theirs: 2 pairs, said above
  the report), so October shows B's replacement 13.00, C 14.00 and D 15.00.
  D stays because its void is outside the dates, so the period's figures
  don't change. Balances are the same either way. The API, the accountant
  pack and exports from other places keep everything unless asked.
- **JL1 Sorting the Journals list (by Claude on 9 Dec 2026; following
  common practice, not yet reviewed).** Clicking a heading (#, Date,
  Reference, Description, Kind, Amount) sorts the whole filtered list by it,
  not just the page showing: once for A to Z, oldest or smallest first,
  again for the other way, a third time back to newest first. Journals that
  tie (the same date, say) keep the newest number first. Sorting goes back
  to page 1 and changes no journal.
- **MSL1 Send setup link from People and roles (by Claude on 10 Dec 2026;
  following common practice, not yet reviewed).** Tama was added to the
  organisation with a login a server admin had made, and never finished
  setting it up (no two-step sign-in). He shows as "Login not set up", and
  an owner or admin can press Send setup link: a fresh link is emailed to
  Tama's own address and any earlier one stops. The link is never shown to
  whoever pressed it, because the login may be used in other organisations
  too. If the email can't be sent, no usable link is left and the message
  says to ask a server admin. It isn't offered for a login that's set up,
  a Google-only login, a server admin, or an invitation (which has Resend).

### The AI voiding journals it posted (AJV1-AJV7; the details are Claude's, not yet reviewed)

Tested in `tests/integration/ai-journal-void.test.ts`. 31 March year end.
A Full access AI key "Claude" makes and posts a draft manual journal on 10
Jun 2026: Dr 6010 **100.00** / Cr 3000 **100.00**.

- **AJV1** Only a manual journal posted from a draft through an AI key or
  app: any AI connection, so "Claude" can void one AI
  key "Other" posted. Refused: one a person posted, and anything not a
  manual journal (an invoice's, a payment's, a correction). Full access
  only (`void_own_journal`).
- **AJV2** First a preview: the journal's date, reference and lines, and a
  hash. Nothing changes.
- **AJV3** Called again with the hash, it posts an exact reversal dated the
  journal's own day (10 Jun 2026): Dr 3000 **100.00** / Cr 6010
  **100.00**, described "Voided by the AI (AI key "Claude"): journal #n".
  The original is kept, and its page says "Voided by the AI". A retry with
  the same key does nothing more; voiding again is refused.
- **AJV4** Refused in a locked period (the journal's date on or before the
  lock date), and when one of its lines is matched to a bank statement
  line.
- **AJV5** AI › Journals the AI posted: an admin or owner can set how many
  days after posting the AI may void (1 to 3650; blank, the default, is no
  limit). Past it, refused.
- **AJV6** A changed journal (the hash no longer matches) is refused: preview
  again.
- **AJV7** `discard_own_draft_journal` (Full access) discards a draft journal
  an AI made, any AI connection, in one call: drafts post nothing, so no
  journal is added. Refused: a draft a person made, one a person has edited
  since, and one already posted (void it instead). The audit log keeps
  "journal_draft.discarded_by_ai".

### The AI correcting manual journals (AJC1-AJC5; the details are Claude's, not yet reviewed)

Tested in `tests/integration/ai-journal-correct.test.ts`. 31 March year end.
A person posts a manual journal "Shopify sales" on 30 Jun 2026: Dr 6010
**100.00** / Cr 3000 **100.00**. The credit should have gone to 4000 Sales.

- **AJC1** `correct_journal` (Full access only) corrects a manual journal or
  a correction's replacement, whoever posted it, a person or an AI. It does
  what **Edit this journal** does on the Journals page. Refused: a reversal,
  and any journal an invoice, bill, payment, bank transaction or other
  record made (those are corrected at their source).
- **AJC2** First a preview: the original lines, the new version, and the
  effect by account (here 3000 **+100.00**, 4000 **-100.00**). Nothing
  changes.
- **AJC3** Called again with the same arguments and the hash, it posts a
  reversal (Dr 3000 / Cr 6010 **100.00**) and the new version (Dr 6010 /
  Cr 4000 **100.00**), both on 30 Jun 2026. The reference and description
  are kept unless new ones are given, and another date can be given. The
  original is kept. A retry with the same key posts nothing more. Correcting
  the original again is refused, but its replacement can be corrected.
- **AJC4** Refused when the journal's date, or the date given, is in a
  locked period, and when one of its lines is matched to a bank statement
  line.
- **AJC5** An unbalanced new version is refused. A new version that differs
  from the preview (the hash no longer matches) is refused: preview again.
