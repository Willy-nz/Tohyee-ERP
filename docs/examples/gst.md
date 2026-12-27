# Worked examples: GST

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

Tests for some of these examples (the rest are named beside each example):

- `tests/unit/gst-return.test.ts` (G1, G2, G5-G9, G11, G12, G20, G21, pure GST
  return maths, periods, shares and basis changes; GP1, GP2, GP4, the GST
  period setting)
- `tests/integration/gst-returns.test.ts` (G1-G9)
- `tests/integration/gst-bases.test.ts` (G10-G22)
- `tests/integration/gst-audit.test.ts` (GA1-GA4)
- `tests/integration/period-close.test.ts` (YE1-YE4, TB1-TB4, PC1-PC12, GP3,
  GP5, GP6)

## GST return

The GST return is New Zealand's GST101A (boxes 5-15), worked out from
approved documents on the organisation's GST basis: **invoice** (G1-G9),
**payments** or **hybrid** (G10-G22). Nothing is typed in except the Box 9
and Box 13 adjustments. The rules below are the invoice basis; the payments
and hybrid bases change only *when* a document counts.

- A **GST event** is a document change on a date. Only these count:
  - a sales invoice approved (+, on its invoice date) or voided (-, on its
    void date);
  - a sales credit note approved (-, on its date) or voided (+, on its void
    date);
  - a bill approved (+, on its bill date) or voided (-, on its void date);
  - a supplier credit note approved (-, on its date) or voided (+, on its
    void date);
  - spend or receive money posted (+, on its date; spend counts like a bill,
    receive like an invoice) or voided (-, on its void date). See BK6, BK7.

  Drafts never count. Payments, refunds, credit applications, manual
  journals, stock movements and FX revaluations don't count.
- Each line of a counted document goes by its tax code's category (a line
  with no tax code counts as out of scope). Amounts are the line's amount
  including GST (its net amount plus its GST).
  - Sales: standard -> Box 5; zero rated -> Box 5 and Box 6; exempt and out
    of scope -> left out.
  - Purchases: standard -> Box 11; zero rated, exempt and out of scope ->
    left out (no GST to claim). Confirmed with the owner (29 Sep 2026): only
    zero-rated sales are reported (Box 6); zero-rated purchases stay out of
    Box 11.
- Boxes are exact decimals with 2 places, rounded half away from zero:
  Box 7 = 5 - 6; Box 8 = Box 7 x 3 / 23; Box 9 = debit adjustments;
  Box 10 = 8 + 9; Box 12 = Box 11 x 3 / 23; Box 13 = credit adjustments;
  Box 14 = 12 + 13; Box 15 = 10 - 14 (positive: GST to pay; negative: a
  refund). Boxes can be negative, e.g. a period with more credit notes than
  sales.
- **GST on transactions** is the sum of the counted lines' own GST (sales and
  purchases separately). Its difference from Box 8 and Box 12 is shown as
  information only (rounding).
- Box 9 (debit) and Box 13 (credit) adjustments are GST amounts with a
  description, each more than zero with at most 2 decimal places.
- A return covers 1, 2 or 6 whole calendar months: it starts on the 1st and
  ends on the last day of a month.
- **Mark as filed** (admins only) stores the period, basis, adjustments, every
  box and the counted lines, with who filed it and when. Filed returns can't
  be changed, deleted or truncated, and two filed returns can't cover the
  same day. A filed return shows its stored figures; if the figures worked out
  now differ, it shows "Changed since filed" with each changed box's filed
  and current values.

Period 1 Apr 2026 - 31 May 2026 unless stated, with documents dated inside
it. I1, I5, I6, B1, B4, CN-0001 and CR-7 are the documents from the examples
above.

- **G1** I1 (standard, total 115.00) and B1 (standard, total 230.00):
  Box 5 **115.00**, Box 6 **0.00**, Box 7 **115.00**, Box 8 **15.00**,
  Box 9 **0.00**, Box 10 **15.00**, Box 11 **230.00**, Box 12 **30.00**,
  Box 13 **0.00**, Box 14 **30.00**, Box 15 **-15.00** (a refund of 15.00).
- **G2** I5 (100.00 standard + 50.00 zero rated, exclusive, total 165.00):
  Box 5 **165.00**, Box 6 **50.00**, Box 7 **115.00**, Box 8 **15.00**.
- **G3** Left out: I6 (no tax, 80.00) and an invoice line with an exempt
  code. B4 (100.00 at 15% + 20.00 exempt, total 135.00): Box 11 **115.00**,
  Box 12 **15.00**. A zero-rated bill line of 50.00 is left out of Box 11.
- **G4** Credit notes: I1 plus CN-0001 (exclusive 1 x 20.00 at 15%, total
  23.00): Box 5 **92.00**, Box 8 **12.00**. B1 plus supplier credit note
  CR-7 (total 46.00): Box 11 **184.00**, Box 12 **24.00**. Credit
  applications and payments change nothing.
- **G5** Timing: I1 dated 31 Mar 2026 and voided 15 Apr 2026. The Feb-Mar
  return has Box 5 **115.00**; the Apr-May return has Box 5 **-115.00** and
  Box 8 **-15.00**. A draft invoice dated in the period is left out. A
  customer payment dated in the period changes nothing.
- **G6** Rounding: three invoices of 1 x 10.00 inclusive at 15% (GST 1.30
  each): Box 5 **30.00**, Box 8 = 30.00 x 3/23 = 3.913 -> **3.91**; GST on
  transactions **3.90**, difference **0.01**.
- **G7** Adjustments: with G1, a Box 9 adjustment of 23.00 and a Box 13
  adjustment of 11.50: Box 10 **38.00**, Box 14 **41.50**, Box 15 **-3.50**.
  Adjustments of 0.00, -1.00 or 1.001 are refused.
- **G8** Filing G1 stores its boxes; retrying with the same idempotency key
  returns the same return; filing another return that overlaps it by any day
  (e.g. 1 May - 31 May) is refused; a viewer or bookkeeper can't file. After
  filing, approving a bill dated 10 May makes the filed return show "Changed
  since filed" with Box 11 and Box 12 filed vs current. The database refuses
  to change or delete a filed return.
- **G8a A period that hasn't ended** (built by Claude 21 Dec 2026,
  following common practice, not yet reviewed). On 20 Apr 2026, and on
  31 May 2026, marking 1 Apr - 31 May 2026 as filed is refused: "The GST
  period 1 Apr 2026 to 31 May 2026 hasn't ended yet, so its return can't be
  marked as filed. It can be from 1 Jun 2026." Nothing is stored. A filed
  return's figures are kept for good and the period's documents can still
  change, and IRD takes a return only once its period has ended. The return
  can still be worked out while the period runs, and the screen's button is
  off with the date it can be used from. On 1 Jun 2026 it files.
- **G8b A period that isn't the usual one.** Filing setting: two-monthly,
  ending in odd months. 1 Apr - 31 May fits; 1 May - 30 Jun, 1 May - 31 May
  and 1 Apr - 30 Sep don't. Filing one that doesn't fit isn't refused (the
  first period after a change of setting or registration is properly an odd
  length, GP2-GP3), but the confirmation says "This isn't one of your usual
  GST periods (Two-monthly, ending in odd months ...), so check the dates
  first" and that filing can't be undone. The period suggested after the
  last filed return is never warned about.
- **G9** Periods: 1 Apr - 30 Apr, 1 Apr - 31 May and 1 Apr - 30 Sep are
  allowed; 2 Apr - 31 May, 1 Apr - 30 Jun (3 months) and 1 Apr - 15 May are
  refused. A standard-rated line at a rate other than 15% in the period is
  refused, naming its document.

### Late changes to filed GST periods (examples LG1-LG7)

From the owner's: a change dated in a period whose return has been
filed (for example GST on an asset that wasn't claimed) is ignored by every
later return. Today the filed return just shows "Changed since filed" (G8).

**Following common practice**. other accounting software's help: changes after a GST return is finalised can go into the current return as late claims Its late claims sit in the ordinary boxes of the
return, can be turned on or off, and can be filtered to on the
transactions list (other accounting software product ideas forum; other accounting software's own page on turning
them off couldn't be read here). That's also how practices handle them
(and adjustments often wait until year end).

**IRD's rules are shown, not enforced**. Checked 3 Oct 2026:

- GST on a purchase that wasn't claimed can be claimed in a later return
  within 2 years (GST Act s20(3)); after that only in a few cases (the
  supply information couldn't be got, the price was disputed, it was
  wrongly thought not to be a taxable supply, or a clear mistake or simple
  oversight).
- Other mistakes can be fixed in the next return if the tax difference in
  total is $1,000 or less, or no more than the lower of $10,000 and 2% of
  the output tax for the return period (Tax Administration Act s113A);
  otherwise IRD expects the earlier return to be amended.

**Proposed rules:**

- A **late claim** is a GST event (as defined above) dated inside a filed
  return's period that isn't one of the lines stored when that return was
  filed. Voids are dated when they're voided, so a void after filing is an
  ordinary event in the current period, not a late claim.
- The next return **includes late claims automatically**, in the ordinary
  boxes (sales in Box 5/6, purchases in Box 11), and marks them "Late claim
  · from Apr-May 2026" in its list of transactions, which can be filtered to
  late claims only. Each can be **turned off**; a late claim turned off
  stays waiting for a later return, and the filed return it belongs to
  keeps showing "Changed since filed" (G8).
- Where IRD's rules say otherwise, the late claim shows a note starting
  "IRD says", with nothing blocked and nothing extra to fill in:
  - a purchase more than 2 years old (counted as in LG13): "IRD says GST on
    purchases more than 2 years old can only be claimed in a few cases";
  - when the other late claims add up to more than $1,000 of GST: "IRD says
    changes over $1,000 (or over the lower of $10,000 and 2% of output tax)
    should be fixed by amending the earlier return".
- **Filing** stores the late claims it included with their own dates and
  the period they belong to, so they're never counted twice.

Filed: the Apr-May 2026 return (G1: I1 and B1). Working on the Jun-Jul 2026
return.

- **LG1** On 10 Jun 2026, bill B9 is entered for a laptop bought on 20 May
  2026: 2,300.00 including GST, GST **300.00**. The Jun-Jul return includes
  it: Box 11 goes up by **2,300.00** and Box 12 by **300.00**, and B9 is
  listed as "Late claim · from Apr-May 2026". No IRD note (within 2 years).
  The Apr-May return still shows "Changed since filed" (Box 11 230.00 ->
  2,530.00).
- **LG2** Filing the Jun-Jul return stores B9 as a late claim belonging to
  Apr-May. The Aug-Sep return doesn't include B9 again. The Apr-May return
  now says B9 was claimed in the Jun-Jul return.
- **LG3** Turning B9 off: Box 11 and Box 12 go back down by 2,300.00 and
  300.00. B9 is offered again in the Aug-Sep return.
- **LG4** Invoice I20 dated 15 May 2026, entered 5 Jun 2026: 1,150.00
  including GST, GST **150.00**. Included: Box 5 goes up by **1,150.00**
  and Box 8 by **150.00**. No IRD note (150.00 is within $1,000).
- **LG5** Invoice I21 dated 15 May 2026 for 11,500.00 including GST, GST
  **1,500.00**. Included like LG4 (Box 5 +11,500.00, Box 8 +1,500.00), with
  the note "IRD says changes over $1,000 … should be fixed by amending the
  earlier return". It can be turned off as in LG3.
- **LG6** A bill dated 10 Mar 2024 (GST 45.00) entered in Jun 2026 is
  included (Box 11 +345.00, Box 12 +45.00) with the note "IRD says GST on
  purchases more than 2 years old can only be claimed in a few cases".
- **LG7** On the payments and hybrid bases, the same applies to payments
  dated in a filed period that were entered after it was filed.

**Periods with no return in Tohyee, and the 2-year note** (LG8-LG13, 27 Dec
2026, following common practice, not yet reviewed). A period with no return
here may have been filed outside Tohyee, so its GST is never claimed until a
person says how the period was handled. Invoice basis, two-monthly.

- **LG8** Feb-Mar is filed. A bill of 1,150.00 (GST 150.00) dated 10 May is
  approved. Jun-Jul is filed, with no Apr-May return. The Aug-Sep return
  lists 1 Apr - 31 May as a period with no return: 1 entry, GST on purchases
  **150.00**. Box 11 is **0.00**: nothing is claimed yet. Filing any return
  with a period still unanswered asks first, naming it.
- **LG9** An admin says Apr-May was **missed**. The bill becomes a late claim:
  Box 11 **1,150.00**, Box 12 **150.00**. It can be unticked (LG3). Once
  Aug-Sep is filed it isn't offered again; a 460.00 bill dated 12 May entered
  after that is offered in Oct-Nov (Box 11 **460.00**). A missed period
  counts on the basis of the next return filed after it, because a change of
  basis is adjusted for at the end of the return before it (G20).
- **LG10** Apr-May is the first return filed in Tohyee. A 1,150.00 bill dated
  20 Mar and a 2,300.00 invoice dated 25 Mar are entered after it. Feb-Mar is
  listed (GST on sales **300.00**, on purchases **150.00**) and neither
  counts. Said to be **filed outside Tohyee**: still nothing counts, and the
  warning goes. A 230.00 bill dated 28 Mar entered later brings the warning
  back: its entries have changed since. Undone and said to be missed: Box 5
  **2,300.00**, Box 11 **1,380.00**. Every answer is kept, with who and when.
- **LG11** The period close GST check warns about each such period until it's
  answered, and says nothing more about one filed outside Tohyee.
- **LG12** Never twice: once GST from Apr-May has been claimed late, a return
  for Apr-May is refused and the period has to stay as missed. A period said
  to be filed outside Tohyee can't be filed here until that's undone.
- **LG13** The 2-year note compares the earlier of the bill's date and its
  first payment with 2 years before the **start** of the period it's claimed
  in. A bill dated 10 Jul 2024 in the Apr-Sep 2026 return: **no note**. On the
  payments basis, a bill dated 15 Jan 2024 and paid 15 Aug 2024, claimed in
  Jun-Jul 2026: **the note**. Claimed in Jun-Jul 2026, 1 Jun 2024 has no note
  (exactly 2 years) and 31 May 2024 has. It's only ever a note.

Tests: `tests/integration/gst-late-claims.test.ts` (LG1-LG7) and
`tests/integration/gst-edges.test.ts` (LG8-LG13).

Sources:
- other accounting software, View transactions on your GST return (checking late claims)
- other accounting software late claims in the return body (product ideas forum)
- IRD, Fixing mistakes in my return: https://www.ird.govt.nz/managing-my-tax/fixing-mistakes-in-my-return
- IRD SPS 20/03, correcting errors: https://www.taxtechnical.ird.govt.nz/standard-practice-statements/investigations/sps-20-03
- IRD QB 09/04 on s113 TAA and s20(3) GST Act: https://www.taxtechnical.ird.govt.nz/questions-we-ve-been-asked/2009/qb-0904-the-relationship-between-section-113-of-the-taa-and-the-proviso-to-section-20-3-of-the-gst-a
- Not verified: the current text of GST Act s20(3); whether other accounting software includes
  late claims automatically or only when turned on; whether other accounting software offers a
  turned-off late claim again in later returns.

### GST period setting (examples not yet approved by the owner)

Decided 1 Oct 2026, following the usual tax periods (Tax Periods
Overview:
tax periods can be monthly, quarterly or yearly, and they're separate from accounting periods). IRD's [Which GST accounting
basis and filing frequency should I
use?](https://www.ird.govt.nz/gst/registering-for-gst/which-gst-accounting-basis-and-filing-frequency-should-i-use)
gives the NZ choices: monthly, two-monthly, or six-monthly, and with a
31 March balance date two-monthly filers "file for periods ending in odd
months" and six-monthly filers "for periods ending 30 September and 31
March". Only the calendar is used here; no thresholds or rates are checked.

- An organisation setting (Settings, admins): **Not set**, **Monthly**,
  **Two-monthly** ending in odd months (January, March, ...) or even months
  (February, April, ...), or **Six-monthly** ending in a pair of months six
  apart (January and July, ..., June and December). Choosing two-monthly or
  six-monthly without a month lines the periods up with the financial year
  end, as IRD does with the balance date. Stored as the months (1, 2 or 6)
  and the first month of the year a period ends in; changes are audited.
- The **GST return** opens on the period after the latest filed return;
  with none filed, on the latest period (by the setting) that has ended. It
  shows the setting. Periods can still be picked by hand (G9).
- **Home**'s next GST return (H4) and the **period close** GST check
  (PC8) take the periods after the latest filed return from the setting:
  each runs from the day after the last one to the end of the setting's
  period that day is in, so after a change of frequency the first one can
  be shorter (a changeover). Without a setting they keep the old rule (the
  same length as the latest filed return). With nothing filed, Home still
  says so and the check still needs attention if there's a GST number.

Tests: `tests/unit/gst-return.test.ts` (GP1, GP2, GP4) and
`tests/integration/period-close.test.ts` (GP3, GP5, GP6).

- **GP1** The period a date is in: 15 Jun 2026 is in **1 Jun - 31 Jul 2026**
  (two-monthly, odd), **1 May - 30 Jun 2026** (even), **1 Apr - 30 Sep
  2026** (six-monthly, March and September) and **1 Jun - 30 Jun 2026**
  (monthly); 10 Dec 2026 (odd) is in 1 Dec 2026 - 31 Jan 2027; 15 Jan 2027
  (March and September) in 1 Oct 2026 - 31 Mar 2027; 10 Feb 2028 (monthly)
  in 1-29 Feb 2028. Two-monthly ending in September is odd months; six-monthly
  ending in September is March and September. 3 months, or month 13, is
  refused.
- **GP2** After a filed return for 1 Apr - 31 May 2026: two-monthly odd,
  **1 Jun - 31 Jul 2026**; even, **1 Jun - 30 Jun 2026** (the changeover),
  then 1 Jul - 31 Aug; monthly, 1 Jun - 30 Jun; no setting, 1 Jun - 31 Jul
  (as before). After 1 Oct 2025 - 31 Mar 2026 (six-monthly, March and
  September): 1 Apr - 30 Sep 2026.
- **GP3** Home, on 5 Jul 2026 with Apr-May filed and two-monthly even: the
  next GST return is **1 Jun - 30 Jun 2026**, the same period the GST return
  opens on.
- **GP4** The GST return opens on: nothing filed, two-monthly odd, on
  1 Oct 2026: **1 Aug - 30 Sep 2026**; on 30 Sep 2026 (that period hasn't
  ended): 1 Jun - 31 Jul 2026; six-monthly March and September on 1 Oct 2026:
  1 Apr - 30 Sep 2026. With Aug-Sep filed: **1 Oct - 30 Nov 2026**. With no
  setting and nothing filed there's no suggestion (it opens on this month,
  as before).
- **GP5** Period close, with a GST number and Apr-May 2026 filed:
  two-monthly odd: June passes ("Filed to 31 May 2026. GST period setting:
  Two-monthly, ending in odd months ..."), July needs **1 Jun - 31 Jul
  2026**. Even: June needs **1 Jun - 30 Jun 2026**; August needs that and
  **1 Jul - 31 Aug 2026**. Monthly: July needs June and July. Cleared: July
  needs 1 Jun - 31 Jul 2026 (PC8).
- **GP6** Setting two-monthly with no month on a 31 March year end gives odd
  months, recorded in the audit log; 3 months or month 13 is refused and
  changes nothing.

### Payments and hybrid bases

Sources: IRD's IR375 GST guide (March 2026) and IR546 "Change of GST
accounting basis" (March 2026). On the **payments basis** GST is accounted
for when a payment is made or received; on the **hybrid basis** sales are on
the invoice basis and purchases on the payments basis. IRD's guides don't
say how to split a part payment across a document's lines or when a credit
note counts on the payments basis; Tohyee's choices for those are marked
*(Tohyee's rule)*.

- **Which documents count when**:

  | Basis    | Sales invoices and credit notes | Bills and supplier credit notes |
  |----------|---------------------------------|---------------------------------|
  | Invoice  | when approved / voided (G1-G9)  | when approved / voided (G1-G9)  |
  | Payments | when settled                    | when settled                    |
  | Hybrid   | when approved / voided          | when settled                    |

  Spend and receive money count on their date on every basis: they're paid
  when they're posted.
- A document is **settled** by these, each on its own date:
  - a customer payment against an invoice (only the part that pays the
    invoice, not an overpayment);
  - a supplier payment against a bill;
  - credit applied from a credit note to an invoice, or from a supplier credit
    note to a bill. This settles **both** documents: the invoice (or bill)
    counts +, the credit note counts - *(Tohyee's rule)*;
  - a credit note refund (the credit note counts -), or a refund received on a
    supplier credit note (-) *(Tohyee's rule)*;
  - overpayment credit applied to another invoice (that invoice counts +).

  Voiding a payment or refund, or removing an application, counts the same
  amounts the other way on its void or removal date. An overpayment refund
  never counts (the overpayment was never counted). Approving or voiding a
  document counts nothing on its own: a document can't be voided while it
  has payments, credit or refunds, so nothing of it is left counted.
- **Split in proportion** *(Tohyee's rule)*: a settlement counts each line of
  the document by its share: line amount (including GST) x amount settled /
  document total, rounded to 2 places, half away from zero. Any cent left over
  goes to the line with the largest amount (the first such line), so the
  shares add up to exactly the amount settled. The line's GST share is worked
  out the same way (the leftover cent going to the line with the most GST),
  and adds up to the document's GST x amount settled / document total. Each
  share then goes in the boxes by the line's tax code as on the invoice basis.
  Across several part payments a line's shares can differ from the line by a
  cent; the amount settled is always exact.

Documents (all exclusive, from the examples above): **I1** 1 x 100.00 at 15%,
total 115.00; **I5** 100.00 at 15% (115.00) + 50.00 zero rated, total
165.00; **CN-0001** 1 x 20.00 at 15%, total 23.00; **B1** 1 x 200.00 at 15%,
total 230.00; **CR-7** 1 x 40.00 at 15%, total 46.00. Periods are two months
unless stated.

- **G10** Payments basis, paid later: I1 dated 25 Mar 2026, paid 115.00 on
  20 Apr. Feb-Mar: Box 5 **0.00**. Apr-May: Box 5 **115.00**, Box 8
  **15.00**, one line "customer payment" dated 20 Apr.
- **G11** Part payment: I5 paid 82.50 on 15 Apr. Shares 115.00 x 82.50 /
  165.00 = **57.50** (standard) and 50.00 x 82.50 / 165.00 = **25.00** (zero
  rated). Apr-May: Box 5 **82.50**, Box 6 **25.00**, Box 7 **57.50**, Box 8
  **7.50**. The other 82.50, paid 10 Jun, counts in Jun-Jul the same way.
- **G12** Rounding a share: an invoice, inclusive, with three lines of 10.00
  (standard, standard, zero rated; GST 1.30, 1.30, 0.00; total 30.00) paid
  10.00. Each share is 3.333 -> 3.33, which adds up to 9.99, so the first
  line gets the leftover cent: **3.34**, **3.33**, **3.33**. Box 5
  **10.00**, Box 6 **3.33**, Box 7 **6.67**, Box 8 = 6.67 x 3/23 = 0.870 ->
  **0.87**. GST shares 0.433 -> 0.43 each, which add up to 0.86 against
  2.60 x 10.00 / 30.00 = 0.867 -> 0.87, so the first line's is **0.44**; GST
  on transactions **0.87**. Paying the other 20.00 gives shares 6.667 ->
  6.67 each (20.01), so the first line's is **6.66**; each line has then
  counted exactly 10.00.
- **G13** Credit notes: I1 approved 1 Apr, CN-0001 approved 5 Apr and applied
  to I1 on 5 Apr, and the other 92.00 paid on 20 Apr. Apr-May: I1 +23.00
  (credit applied), CN-0001 -23.00 (credit applied), I1 +92.00 (payment):
  Box 5 **92.00**, Box 8 **12.00** (the same as G4 on the invoice basis).
  If instead I1 is paid in full on 20 Apr and CN-0001's 23.00 is refunded on
  12 Jun: Apr-May Box 5 **115.00**, Box 8 **15.00**; Jun-Jul Box 5
  **-23.00**, Box 8 **-3.00**. A credit note that's approved but not applied
  or refunded counts nothing.
- **G14** Purchases: B1 approved 2 Apr and 115.00 paid on 30 Apr: Box 11
  **115.00**, Box 12 **15.00**. CR-7 applied to B1 on 10 May counts B1
  +46.00 and CR-7 -46.00 (nothing overall) and the other 69.00 paid on
  20 May: Apr-May Box 11 **184.00**, Box 12 **24.00** (the same as G4).
- **G15** Overpayments: 150.00 received against I1 on 20 Apr (overpayment
  35.00) counts **115.00**. Applying the 35.00 on 10 May to another
  invoice of 115.00 (standard) counts that invoice's share, **35.00**:
  Apr-May Box 5 **150.00**, Box 8 = 150.00 x 3/23 = 19.565 -> **19.57**. If
  the 35.00 is refunded instead, the refund counts nothing and Box 5 is
  **115.00**.
- **G16** Voids and removals: I1's 115.00 payment on 20 Apr is voided on
  3 Jun. Apr-May Box 5 **115.00**; Jun-Jul Box 5 **-115.00**, Box 8
  **-15.00**. Removing G13's credit application on 8 Jun counts I1 -23.00 and
  CN-0001 +23.00 in Jun-Jul. A draft, and an approved invoice or bill with
  nothing settled, count nothing.
- **G17** Spend money of 57.50 inclusive at 15% dated 3 Apr counts on 3 Apr on
  every basis: Box 11 **57.50**, Box 12 **7.50**.
- **G18** Hybrid: I1 approved 10 Apr and not paid; B1 approved 12 Apr, 115.00
  paid 25 May. Apr-May: Box 5 **115.00**, Box 8 **15.00** (sales when
  approved), Box 11 **115.00**, Box 12 **15.00** (purchases when paid),
  Box 15 **0.00**. A customer payment in the period changes nothing; a bill
  approved but not paid counts nothing.
- **G19** Filing on the payments or hybrid basis stores the basis and the
  counted lines, each with its event (e.g. "customer payment"), the amount
  settled and the document's total. After filing G10's Apr-May return,
  recording a payment against I5 dated 15 May makes it show "Changed since
  filed". A filed return is always worked out again on the basis it was filed
  on, even if the organisation's basis has changed since.

**Changing basis (IR546).** The first return after a change adjusts for the
documents still outstanding at the end of the last period on the old basis,
so nothing is counted twice or missed. Tohyee finds the change from the
filed returns: when the latest filed return that ends before this period was
filed on another basis, it suggests the adjustment, and one click adds it as
a Box 9 or Box 13 adjustment (it can be removed like any other). Once a
return on the new basis is filed, there's no suggestion. Changes made before
the first return filed in Tohyee aren't known to it.

- **GST on debtors** at that date: for each approved invoice dated on or
  before it and not voided by then, the amount still owed (its total less
  what was settled by then) x its GST / its total, rounded to 2 places; less
  the same for each approved credit note's credit not yet applied or
  refunded. **GST on creditors**: the same for bills and supplier credit
  notes.
- The adjustment is GST on debtors if sales move from counting when settled
  to counting when approved (-, the other way), plus GST on creditors if
  purchases move from counting when approved to counting when settled (-,
  the other way). More than 0.00 is a Box 9 adjustment; less than 0.00 is a
  Box 13 adjustment of its size; 0.00 suggests nothing. That's IR546's six
  cases:

  | From -> to          | Adjustment (IR546)                               |
  |---------------------|--------------------------------------------------|
  | Payments -> invoice | debtors - creditors: Box 9 if more, else Box 13  |
  | Invoice -> payments | creditors - debtors: Box 9 if more, else Box 13  |
  | Payments -> hybrid  | GST on debtors, Box 9                            |
  | Invoice -> hybrid   | GST on creditors, Box 9                          |
  | Hybrid -> payments  | GST on debtors, Box 13                           |
  | Hybrid -> invoice   | GST on creditors, Box 13                         |

  IR546 doesn't cover the one-sided changes when the amount is less than
  0.00 (e.g. more unused credit notes than money owed); Tohyee suggests it in
  the other box, as the same rule gives *(Tohyee's rule)*.

- **G20** Feb-Mar 2026 was filed on the invoice basis. At 31 Mar: I1 (dated
  25 Mar, not paid) GST **15.00**; I5 (82.50 paid 30 Mar, 82.50 owed)
  82.50 x 15.00 / 165.00 = **7.50**; CN-0001 (approved in March, not
  applied) **-3.00**: GST on debtors **19.50**. B1 (not paid) GST on
  creditors **30.00**. The basis is now payments, so the Apr-May return
  suggests Box 9 **10.50** (30.00 - 19.50), "Change of GST basis from
  invoice to payments at 31 Mar 2026: GST on debtors 19.50, GST on creditors
  30.00".
- **G21** The same documents for the other changes: payments -> invoice
  Box 13 **10.50**; invoice -> hybrid Box 9 **30.00**; payments -> hybrid
  Box 9 **19.50**; hybrid -> payments Box 13 **19.50**; hybrid -> invoice
  Box 13 **30.00**. With no filed return before the period, or the latest one
  on the same basis, nothing is suggested. Payments -> hybrid with only
  CN-0001 outstanding (GST on debtors -3.00) suggests Box 13 **3.00**.
- **G22** A payment dated on or before 31 Mar that was voided after it still
  counts as paid at 31 Mar; a document voided on or before 31 Mar isn't
  outstanding.

**Entries dated before a change of basis, made after it** (G23-G25, 27 Dec
2026, following common practice, not yet reviewed). The adjustment in the
first return on the new basis brings what's been returned to what the new
basis would have counted. So an entry recorded after that return was filed is
looked at on the new basis for the side that changed, even when it's dated in
a period filed on the old one. Feb-Mar was filed on the old basis and Apr-May
on the new one, with the suggested adjustment.

- **G23** Invoice -> payments. A bill of 1,150.00 dated 20 Mar is entered in
  June and paid on 25 Jun: Jun-Jul has Box 11 **1,150.00** (the payment), and
  no late claim. The same for a 3,450.00 invoice paid in June: Box 5
  **3,450.00**. A 920.00 bill dated 21 Mar with 460.00 paid on 30 Mar, both
  entered in June: a late claim of **460.00**, and the rest when it's paid. A
  230.00 payment dated 31 Mar, entered in June on a bill the adjustment took
  off in full, is a late claim of **230.00**.
- **G24** Payments -> invoice. An invoice of 1,150.00 dated 20 Mar, entered
  and paid in June, is a late claim: Box 5 **1,150.00**, once. A 460.00 bill
  dated 21 Mar and paid 30 Mar is a late claim of **460.00**. A payment dated
  31 Mar on an invoice the adjustment already covered counts nothing more.
  Invoice -> hybrid: a late 1,150.00 invoice still counts on its date, and a
  late 460.00 bill counts when it's paid.
- **G25** The suggested adjustment wasn't in the first return on the new
  basis (or that return was filed before Tohyee kept whether it was, and has
  no adjustment described as a change of basis). A late payment on a document
  that was there at the time is **listed but left out**, with a note to check
  it. A document entered since couldn't have been in the adjustment, so it
  still counts as in G23 and G24. Filed returns' figures never change. When a
  period is filed after a later one that already adjusted for the change, it
  isn't suggested again.

Tests: `tests/integration/gst-edges.test.ts` (G23-G25).

### Second-hand goods from a seller who isn't registered for GST

Following common practice (GST Act s 20(3) and IRD's special supplies
guidance), not yet reviewed. There's no tax invoice, and the GST that can be
claimed is 3/23 of the price, only to the extent it's been paid, whatever the
GST basis.

- **SHG1** Invoice basis. A used tractor from an unregistered neighbour for
  23,000.00, billed 15 May, with 11,500.00 paid on 20 May and 11,500.00 on
  20 Jun. The draft bill is marked **second-hand goods**. Apr-May: Box 11
  **11,500.00**, Box 12 **1,500.00**. Jun-Jul: the same. Approving it counts
  nothing.
- **SHG2** The payments and hybrid bases give the same figures.
- **SHG3** Approving posts as any bill (Dr cost 20,000.00, Dr GST 3,000.00,
  Cr accounts payable 23,000.00): the GST account holds the GST not yet
  claimed, as on the payments basis.
- **SHG4** Voiding a payment takes its share back on the void date (G16).
- **SHG5** What's unpaid on it is never part of a change of basis adjustment
  (G20) or the final return's creditors (NR9).
- **SHG6** The mark needs the person to confirm the seller isn't registered,
  the seller's address (kept with the bill; the seller, date, goods, quantity
  and price are on it), GST at 15% on a line, and NZD. It's refused when the
  contact has a GST number, and comes off if the supplier is changed. The
  screen warns that not every used item qualifies and that buying from an
  associated person can limit the claim: Tohyee doesn't work that limit out.
  Spend money already counts on the day it's paid. Expense claims have no
  such mark.

Tests: `tests/integration/gst-edges.test.ts` (SHG1-SHG6).

### Not supported yet (refused rather than guessed)

- **Deferred-payment supplies of $225,000 or more** (section 19D): an
  organisation on the payments basis has to account for these on the invoice
  basis. Tohyee counts them like any other invoice (when paid); adjust for
  them yourself with Box 9.
- **Checking eligibility for the payments basis** (sales of $2 million or
  less): Tohyee uses whichever basis is set and doesn't check turnover.
- **Bad debts**: there's no write-off yet. (On the payments basis IRD allows
  no deduction for a written-off debt that was never paid, because it was
  never counted.)
- **Amending a filed return**: a filed return can't be changed. "Changed since
  filed" shows what's different; correcting it with IRD is done outside
  Tohyee.
- **Imported goods** (GST paid to Customs): there's nowhere to record it yet.
- **Recording the GST payment or refund to IRD**: filing posts no journal.
- **Filing to IRD electronically**: "Mark as filed" records that you filed the
  return yourself (through myIR), with the figures it had at the time.
- **Other GST rates**: standard-rated lines must be at 15%.

## GST audit report (examples not yet approved by the owner)

 For a GST
period on the organisation's basis (or a filed return, as it was filed), it
lists every document and amount behind Box 5, Box 6 and Box 11, the Box 9
and Box 13 adjustments, and the boxes worked out from them (7, 8, 10, 12, 14,
15). It doesn't count anything itself: it groups the GST return's own counted
lines (G1-G22) into one entry per document per event (approved, voided, or
each payment, credit or refund on the payments and hybrid bases, with what
was settled of the document's total), so each box's list adds up to the box
to the cent. Lines left out of every box (no tax, exempt, out of scope,
zero-rated purchases) are listed separately. Viewers can see it.

Setup (invoice basis, Apr-May 2026; GST 15% and zero rated): INV-0001
(I1, **115.00**) 10 Apr; INV-0002 (I5: 100.00 standard + 50.00 zero rated,
**165.00**) 12 Apr; INV-0003 (no tax, **80.00**) 14 Apr; INV-0004
(**115.00**) 20 Apr, voided 15 May; CN-0001 (**23.00**) 5 May; spend money
**57.50** including GST (petrol) 3 Apr; bill S-1 (B1, **230.00**) 12 Apr;
supplier credit note CR-7 (**46.00**) 16 Apr.

- **GA1** Box 5 **257.00**: INV-0001 115.00, INV-0002 165.00 (2 lines),
  INV-0004 115.00 (approved 20 Apr) and **-115.00** (voided 15 May),
  CN-0001 **-23.00**. Box 6 **50.00**: INV-0002 50.00. Box 7 **207.00**,
  Box 8 **27.00**. Box 11 **241.50**: the spend money 57.50, S-1 230.00,
  CR-7 **-46.00**; Box 12 **31.50**. Box 15 **-4.50**. Left out: INV-0003
  **80.00**. Every figure equals the GST return for the same period.
- **GA2** With a Box 9 adjustment "Bad debt recovered" **3.00** and a Box 13
  "Change of use" **1.50**: both listed; Box 10 **30.00**, Box 14
  **33.00**, Box 15 **-3.00**, the same as the return with them.
- **GA3** Payments basis (G11): I5 dated 10 Apr and paid **82.50** on
  15 Apr; B1 paid **115.00** on 20 May. Box 5 **82.50**: one entry
  "Customer payment" of 82.50 settled of 165.00; Box 6 **25.00**; Box 11
  **115.00** ("Supplier payment", 115.00 of 230.00); Box 15 **-7.50**. On
  the hybrid basis the same documents give Box 5 **165.00** (INV-0001
  approved), Box 6 **50.00**, Box 11 **115.00**, Box 15 **0.00**.
- **GA4** A filed return is audited as it was filed: with I1 and B1 filed
  for Apr-May, a bill for **115.00** dated 10 May approved afterwards isn't
  in the filed return's Box 11 list (**230.00**, one entry), but is in the
  list worked out now (**345.00**, two entries).

### Not supported yet (refused rather than guessed)

- Adjustments are listed as typed (description and amount); there's no
  document behind them to link to.
- Exporting the audit report to a file (the browser's print works).

## Issues #180-, 8 Oct 2026

Drafted before anything was built, as AGENTS.md asks, then approved by the owner
on 8 Oct 2026 with her answers ("Yes, use the suggestions" for the
questions left open). Each part says what was answered and anything that
changed while it was built. Where a draft goes against an earlier decision,
it says so.

### Not registered for GST

Today an organisation counts as GST registered when Settings has a GST
number (PD6, SPC12), but only printing, the Shopify sync, period close and
the AI tool look at that. New lines still default to the 15% GST code, the
GST return and GST audit are always in the menus, and there's no date for
registering or deregistering.

Setup: Kowhai Crafts, NZD, the standard chart and GST codes (GST 15%, ZERO,
EXEMPT, NONE "No GST"). Settings › GST has **Registered for GST** turned off,
so the GST number, basis and filing frequency are hidden. Koru Cafe is a
customer and Paper Co a GST-registered supplier.

- **NR1** A new invoice to Koru Cafe: each line's tax code starts as **No
  GST** and amounts as **No GST**, whatever the account's, contact's or
  item's usual code is. 2 x 50.00 to 4000 Sales: total **100.00**, Dr 1100
  Accounts receivable 100.00, Cr 4000 Sales 100.00; nothing goes to 2200
  GST. It prints **Invoice**, with no GST lines and no warning (as PD6).
- **NR2** Choosing the GST 15% code on a sales or purchase line is refused:
  "Kowhai Crafts isn't registered for GST, so it can't charge or claim GST."
  Zero-rated and exempt codes are refused the same way, because only a
  registered business makes zero-rated or exempt supplies for GST.
- **NR3** A bill from Paper Co for **115.00** including GST: the line is No
  GST and the whole 115.00 is the cost. Dr 6010 115.00, Cr 2100 Accounts
  payable 115.00. Expense claims, spend money, bank rules and cash coding
  work the same way (a 23.00 receipt is a 23.00 cost).
- **NR4** The GST return and GST audit are hidden from the menus. Opening
  their address shows "Kowhai Crafts isn't registered for GST". Period
  close shows the GST check as **Not applicable (not registered for
  GST)**.
- **NR5** Registering: Kowhai Crafts turns on Registered for GST **from 1
  Nov 2026**, GST number 123-456-789, invoice basis, two-monthly ending
  December. A new invoice dated 1 Nov starts with GST 15% (2 x 50.00 is
  100.00 + 15.00 GST = **115.00**, printed **Tax invoice**). An invoice
  dated 31 Oct still can't have GST (NR2). The first GST return is **1 Nov
  - 31 Dec 2026**, and nothing dated before 1 Nov is in it.
- **NR6** Deregistering: GST registration ends **31 Mar 2027**. Invoices
  dated from 1 Apr 2027 are No GST only. The last return covers up to 31 Mar
  2027 and period close still asks for it. Tohyee shows the fixed assets
  still held on that date as a reminder that GST may be due on them in the
  final return, but doesn't work that GST out (question 4). GST on money
  still owed is NR9.
- **NR9** Money still owed at the end (27 Dec 2026, following common
  practice, not yet reviewed). Registration ends in the Feb-Mar period, with
  an 11,500.00 invoice unpaid and 1,150.00 still owed on a 2,300.00 bill. The
  final return suggests, to add with one click and never on its own:
  **payments** basis, Box 9 **1,500.00** (customers) and Box 13 **150.00**
  (suppliers); **hybrid**, Box 13 **150.00** only; **invoice**, nothing,
  because both were counted when they were approved. It's worked out at the
  end of the period, so a payment between the end of the registration and
  then, already in the boxes, isn't counted twice. Test:
  `tests/integration/gst-edges.test.ts`.
- **NR7** Approved documents never change when registration changes: an
  invoice dated 15 Nov 2026 with GST stays as it is after deregistering.
- **NR8** Existing and new organisations: **Registered for GST** starts
  on, with no dates (registered from the start), so nothing changes for
  them. An existing organisation with no GST number and nothing ever posted
  to the GST account is switched to not registered when it's upgraded. One
  without a number but with GST in its books stays registered (turning it
  off would leave that GST outside the registration), and Settings asks
  for the number before anything else changes. A blank "from" date means
  registered from the start; registration dates that would leave GST
  already in the books outside them are refused.

Approved by the owner, 8 Oct 2026 ("Yes, use the suggestions"):
**Registered for GST** is its own switch with a "from" date and an "until"
date when deregistering (NR5-NR6); "Tax off" means this switch.
GST, zero-rated and exempt codes are refused while not registered (NR2),
and the last return reminds about assets held rather than working out their
GST (NR6). NR8 changed while it was built: the draft said an
organisation without a number becomes not registered, but most
organisations, and the tests, have GST in their books without a number
typed in Settings, so registration defaults to on. How other accounting software shows this
hasn't been checked.

## GST registration a person has confirmed (GSR1-GSR10; built by Claude 3 Nov 2026, as is common practice where it has an answer, otherwise Claude's rules from the issue, not yet reviewed)

Before this, **Registered for GST** (NR1-NR8) started on for every
organisation and nobody was ever asked. The Shopify setup then suggested
"Shopify's 15% → GST" and orders posted GST for organisations that may
never have registered. other accounting software asks whether an organisation is registered for
GST when it's set up, and never changes posted transactions when the GST
settings change (from Claude's knowledge of other accounting software; not re-checked today).
other accounting software has no "not confirmed" state and no evidence rule for its bank
suggestions: those parts are Claude's rules, from the issue.

Setup: Kowhai Crafts, NZD, the standard chart and codes (GST 15%, ZERO,
EXEMPT, NONE). Koru Cafe is a customer; Z Energy a supplier.

- **GSR1 Registered when created.** The server admin answers "Yes,
  registered for GST". Kowhai Crafts is registered from the start and the
  answer is confirmed (who and when are kept). Invoices behave as NR5.
- **GSR2 Not registered, or not sure.** "No, not registered" is confirmed
  and works as NR1-NR4. "Not sure yet" also starts with no GST (amounts in
  full), but isn't confirmed, so Settings asks the owner once. Nothing is
  preselected on the form.
- **GSR3 Not confirmed, but the setting says registered** (every
  organisation that existed before, unless GSR5's upgrade rule confirms
  it). Invoices and bills a person enters work as before (NR8). Automatic
  posting doesn't guess: Shopify order  (2 x 23.00, Shopify charged
  6.00 GST) **waits** with "Kowhai Crafts's GST registration hasn't been
  confirmed yet …"; nothing is posted, and it comes in at the next sync
  after someone confirms. The store setup asks no GST questions and
  suggests no 15% → GST. Settings shows one notice; no screen repeats it
  per transaction.
- **GSR4 Saving other settings confirms nothing.** Changing the name
  while unconfirmed leaves it unconfirmed. The GST question shows no
  answer until one is chosen.
- **GSR5 Confirming.** Choosing an answer in Settings and saving confirms
  it (audit event `organisation.settings_updated` with
  `gstRegistrationConfirmed: true`). So does changing registration or its
  dates, or typing a GST number in while registered. The upgrade (migration
  0216) confirms an organisation already registered with a GST number in
  Settings ("GST number in Settings"), or one whose registration a person
  changed in Settings before (taken from the audit trail). A GST basis on
  its own confirms nothing, and a missing GST number never makes an
  organisation not registered.
- **GSR6 Registered from a date.** Registered (confirmed) from **1 Nov
  2026**. Shopify order  dated **31 Oct**: **46.00** sales, no GST
  (Dr Accounts receivable 46.00, Cr 4000 Sales 46.00). The same order dated
  **1 Nov**: tax inclusive, **40.00** sales + **6.00** GST. A store whose
  start date is 1 Oct is asked for GST codes (it meets GST from 1 Nov). A
  store starting after registration ended isn't.
- **GSR7 Not registered means no GST questions.** A non-registered
  organisation's store setup and diagnostics never ask for "a tax code for
  untaxed sales", and orders come in at the full amount (SPC12).
- **GSR8 Changing registration rewrites nothing.** Not registered, with
  invoices of 115.00 (no GST) on 10 Sep, 15 Oct and 20 Oct 2026. Changing to
  registered **from 1 Oct 2026** lists the months it reaches: **Oct 2026: 2
  entries**. Saving is refused until the person ticks "I'll correct these
  months myself". After saving, the October invoices are still 115.00
  sales with nothing on the GST account; the person corrects them on
  purpose (credit note and a new tax invoice, or a journal). September
  isn't listed (outside the change). Dates that would leave GST already in
  the books outside the registration are still refused (NR8).
- **GSR9 One answer everywhere.** Settings, MCP's `get_organisation`
  (`gstRegistration`: status today, confirmed, by whom, dates) and the
  posting services all read the same setting. Unconfirmed reads
  `statusToday: "unconfirmed"`; registered from 1 Nov reads
  `not_registered` on 31 Oct and `registered` from 1 Nov.
- **GSR10 AI bank coding.** A 46.00 Z ENERGY bank line. Registered and
  confirmed: `create_and_match` with GST 15% and no `gstEvidence` is
  refused ("leave the line unreconciled for the person to review"); with
  `gstEvidence: "tax_document"` it posts Dr 6120 40.00, Dr GST 6.00, Cr bank
  46.00 (BK6). `no_gst_supply` (bank fees, wages, drawings, loans, tax,
  transfers) allows only lines with no GST. Unconfirmed: any GST code is
  refused; only `no_gst_supply` lines can be coded. Not registered: no
  evidence needed; GST codes are refused as NR2. "Needs review" is the
  line staying unreconciled, never a tax code.
- **GSR10a GST on the AI's own judgement** (the owner, 7 Dec 2026: "claim
  GST, invoices are in emails or gettable anyway"). The same 46.00 Z ENERGY
  line, registered and confirmed, with no receipt read and nobody asked:
  `gstEvidence: "supplier_registered"` posts Dr 6120 40.00, Dr GST 6.00, Cr
  bank 46.00. It says the AI knows the supplier is registered and charges
  GST on this kind of sale; the tax invoice still has to be held or got if
  it's asked for. A proposed coding shows it as "AI's judgement: the
  supplier charges GST". When the AI can't tell (an overseas seller, a
  private person), the line stays unreconciled. Unconfirmed registration
  still refuses any GST code. A mixed-use or personal account doesn't take
  it (MU5): there GST still needs a document, the person's word or the
  contact's usual code.

Not built: an automatic rewrite of past postings (the issue rules it out),
and GST on Shopify's fees. Tested in
`tests/unit/gst-registration-status.test.ts` and
`tests/integration/gst-registration-status.test.ts`.

## The GST return for a period outside the registration (GSR11-GSR14; built by Claude 4 Nov 2026, following common practice, not yet reviewed)

A review over the AI connection found that `gst_return`, for an
organisation not registered for GST, gave every box as 0.00 with hundreds
of transaction lines and no word that it wasn't registered: it could be
read as a nil return. other accounting software offers GST returns only while GST is set up for
the organisation, and its first return starts at the registration date
(from Claude's knowledge of other accounting software; not re-checked today). Tohyee keeps the
GST return page open, but says so instead of showing a return. The
wording and the "partly registered" warning are Claude's, from the issue.

Setup: Kowhai Crafts, NZD, the standard chart and codes, two-monthly
returns; registration confirmed unless a line says otherwise.

- **GSR11 No registration for the period.** Not registered at all, or
  registered from 1 Nov 2026 (or deregistered 31 Aug 2026), and the period
  is 1 Sep - 31 Oct 2026. The GST return page shows **Not registered for
  GST for this period** ("Kowhai Crafts has no GST return for it, and this
  isn't a nil return") with the registration dates and a link to Settings;
  no boxes, adjustments, late claims or Mark as filed. Filed returns still
  list. `gst_return` gives `notRegistered: true`,
  `registration: {status: "not_registered", registered, from, until,
  confirmed}` and the same note, with no boxes or line count.
- **GSR12 It can't be filed.** Marking 1 Sep - 31 Oct 2026 as filed is
  refused with the same sentence. Nothing is stored.
- **GSR13 A period that straddles the registration date.** Registered from
  15 Oct 2026; the period 1 Sep - 31 Oct 2026 is worked out as before
  (only lines with GST count, and none before 15 Oct can have GST, NR2),
  with a warning: registered for part of this period only, 15 Oct - 31 Oct
  2026; check the period with Inland Revenue. `registration.status` is
  `partly_registered` with `coveredFrom` and `coveredUntil`. The same for
  a registration that ends inside the period (NR6's final return).
- **GSR14 Not confirmed**. The return is worked out from the
  setting, with a warning that the registration hasn't been confirmed and
  the figures assume Settings are right; `registration.confirmed` is false.
  A period wholly registered and confirmed shows no notice, and the tool's
  note is just "Worked out now; nothing was filed or saved."

NR4 still holds: the GST return and GST audit leave the menus while not
registered; opening the GST return's address now shows GSR11 for the
period instead of a page-wide notice. Tested in
`tests/unit/gst-period-registration.test.ts` and
`tests/integration/ai-mcp-modules.test.ts`.
