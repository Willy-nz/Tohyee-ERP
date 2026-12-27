# Worked examples: Income tax for trusts

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

## Income tax for trusts (TRU1-TRU27; from IRD's trustee tax rate and beneficiary income pages, the 2025 and 2026 IR6 and IR6B, the 2026 IR6 guide (IR6G) and IRD's 2024 trust webinar, read by Claude 20 Nov 2026; following common practice, not yet reviewed)

Tested in `tests/unit/trust-tax.test.ts`, `tests/unit/trust-return.test.ts` and
`tests/integration/trust-tax.test.ts`.
A made-up family trust, Tōtara Family Trust, with a 31 March balance date.
Amounts are dollars. Tohyee works out the trustee's tax; each beneficiary's
own tax on their beneficiary income is theirs, not the trust's.

- **TRU1 Turning it on.** Settings › Business structure set to Trust makes the
  income tax workpaper a trust's (the IR6). Income tax › Tax settings then
  asks what kind of trust: a family trust (most trusts), a deceased estate
  (with the date of death), or a disabled beneficiary trust.
- **TRU2 Beneficiaries.** The trust keeps a list of beneficiaries: a person
  (with a date of birth, if known) or a company. For a person: whether the
  trust was settled by a relative or guardian of theirs (on unless changed),
  and whether a disability allowance or child disability allowance is paid
  for them. For a company: whether the corporate beneficiary rule applies to
  it (a close company with a settlor, or someone a settlor has natural love
  and affection for, as a shareholder; on unless changed). A beneficiary
  with income allocated in any year can be archived but not deleted.
- **TRU3 Beneficiary income.** For each income year the preparer types the
  income allocated to each beneficiary (vested in them or paid to them, by
  the trust's deadline). Net income is worked out as for any taxpayer;
  beneficiary income comes off it and what's left is trustee income.
- **TRU4 The trustee rate.** Trustee income is taxed at 39% (from the 2025
  income year, which starts 1 April 2024). When the trustee's net income for
  the year is $10,000 or less, all of it is taxed at 33% instead: it's a
  cliff, not a band, so $10,001 is taxed at 39% on the whole $10,001.
  - Trustee net income $9,800: tax $3,234.00 (33%).
  - Trustee net income $10,001: tax $3,900.39 (39%).
- **TRU5 Deceased estates.** An estate's trustee income is taxed at 33% in
  the income year of the death and the next three income years; after that,
  TRU4 applies. Death on 30 December 2023 (the 2024 income year): 33% for the
  2025, 2026 and 2027 income years; the 2028 income year follows TRU4.
- **TRU6 Disabled beneficiary trusts.** Trustee income is taxed at 33%,
  whatever the amount.
- **TRU7 The minor beneficiary rule.** Beneficiary income of an NZ tax resident under 16
  at the end of the income year is taxed as if it were trustee income, at
  39%, when the trust was settled by a relative or guardian of theirs. Not
  when it's $1,000 or less for the year from this trust, when a disability
  allowance is paid for them, or in a disabled beneficiary trust or a
  deceased estate (whose property was settled on a death). Over $1,000, all
  of it is taxed, not only what's over. A person with no date of birth is
  treated as 16 or older, and the workpaper says so.
- **TRU8 The corporate beneficiary rule.** Beneficiary income of a company the
  rule applies to (TRU2) is taxed at 39% by the trustee too, from the 2025
  income year.
- **TRU9 Worked example.** Tōtara Family Trust, 2026 income year. Net income
  $60,000. Beneficiary income: Aroha (adult) $20,000; Nikau (aged 9) $3,000;
  Tama (aged 12) $800; Tōtara Holdings Ltd (corporate rule applies)
  $10,000.
  - Ordinary beneficiary income (IR6 box 20A on the 2026 form): $20,800 (Aroha and Tama;
    Tama's is $1,000 or less). Taxed to them, not the trust.
  - Minor and corporate beneficiary income (box 20C): $13,000. Tax (box 27C):
    $13,000 × 39% = $5,070.00.
  - Trustee income: $60,000 − $20,800 − $13,000 = $26,200, over $10,000, so
    39%: $10,218.00.
  - The trust's tax before credits: $15,288.00. Credits are shared with the
    beneficiaries (TRU15).
- **TRU10 Losses.** A trust's losses stay in the trust: losses brought
  forward come off trustee income only, never off beneficiary income, and a
  trust loss can't be allocated to beneficiaries. The $10,000 test in TRU4
  looks at the trustee's net income before losses brought forward.
- **TRU11 Too much allocated.** Beneficiary income more than the year's net
  income can't be right: the workpaper says so and treats trustee income as
  nil. Tohyee doesn't change the allocations.
- **TRU12 Provisional tax.** The trustee's residual income tax drives
  provisional tax, as for other taxpayers.
- **TRU13 Credits and distributions.** Credits, distributions and the
  beneficiaries' tax are covered by TRU15-TRU25.
- **TRU14 The IR6 figures.** Once the year has ended, Tohyee shows the IR6
  and IR6B boxes it works out (TRU26).
- **TRU15 Credits shared with beneficiaries.** The preparer types the trust's
  credits for the year in full: overseas tax paid, imputation credits, and
  RWT and other credits (Māori authority, partnership, look-through company,
  RLWT and the like). Each beneficiary gets the same share of each credit as
  their share of the net income (beneficiary income ÷ net income, to the
  cent; by the total allocated when more is allocated than the net income).
  A beneficiary taxed as their own keeps their share: it's left off the
  trustee's credits and shown on their IR6B. The shares of minor and
  corporate beneficiaries taxed by the trustee (TRU7, TRU8) stay with the
  trustee and come off the trustee's tax. The trustee's share is what's
  left. TRU9 with overseas tax $300, imputation credits $1,200 and RWT $600:
  - Aroha ($20,000 of $60,000, a third): $100.00, $400.00, $200.00.
  - Tama ($800): $4.00, $16.00, $8.00.
  - Nikau and Tōtara Holdings Ltd: their shares stay with the trustee.
  - The trustee's share: $196.00, $784.00, $392.00.
  - Trustee's tax: $15,288.00 − $196.00 = $15,092.00; − $784.00 = $14,308.00;
    − $392.00 = $13,916.00 to pay.
  Tohyee says that a deed or the income's source can mean a different split,
  which the preparer then works out by hand.
- **TRU16 The trustee's excess imputation credits.** Overseas tax comes off
  first, never below nil, and the excess is lost. Imputation credits more
  than the tax left aren't refunded: the excess becomes a loss carried
  forward, the excess ÷ the trustee's rate. Trustee income $2,000 (33%), tax
  $660.00, imputation credits $900: excess $240.00, a loss of $727.27.
- **TRU17 RWT and other credits.** The trustee's RWT and other credits more
  than its tax are refunded (box 27J shows a credit). Trustee tax $660.00,
  RWT $900: $240.00 refund.
- **TRU18 The trust pays a beneficiary's tax.** For a beneficiary taxed as
  their own, the preparer can tick that the trust pays their tax on the
  income and type their other taxable income. Tax is worked out at their own
  rates (an individual's, or 28% for a company the corporate rule doesn't
  apply to) on all their income, and the trust income's proportional share
  of it is theirs to pay through the trust; their overseas tax, imputation
  credits and RWT come off it. It isn't final tax: they still include the
  income, the credits and the tax paid for them in their own return. Aroha,
  TRU15, with $50,000 of other income in the 2026 income year:
  - Tax on $70,000: $13,220.50; the trust income's share, $20,000 ÷ $70,000:
    $3,777.29.
  - Less overseas tax $100.00, imputation credits $400.00, RWT $200.00:
    $3,077.29, paid by the trust (IR6B 26T, IR6 26Z and 28A).
  - Residual income tax: $13,916.00 + $3,077.29 = $16,993.29.
  The trust doesn't pay tax for a minor or corporate beneficiary taxed under
  the rule: that income is already taxed at 39% by the trustee.
- **TRU19 The beneficiaries' own returns.** Each beneficiary's IR6B (TRU25)
  gives what they need for their own return: their beneficiary income, their
  share of each credit and any tax the trust paid for them.
- **TRU20 Complying, foreign or non-complying.** Tax settings records which
  the trust is (complying by default, as most New Zealand trusts are). A
  complying trust has paid New Zealand tax on all its trustee income since it
  was settled. A foreign trust has had no New Zealand resident settlor since
  17 December 1987 (or since it was settled, if later). A non-complying trust
  is neither.
- **TRU21 Distributions.** For each beneficiary and year the preparer can type
  a taxable distribution (other than beneficiary income) and a distribution
  that isn't taxable. Distributions come from beneficiary income first, then
  accumulated trustee income, then capital gains, then corpus; Tohyee doesn't
  keep those pools, so the taxable part is as typed and the workpaper says
  so. A complying trust's distributions other than beneficiary income aren't
  taxable: a taxable amount typed for one is left out with a note. For a
  foreign or non-complying trust, boxes 23 (all distributions) and 24
  (taxable distributions) are filled in.
- **TRU22 Non-complying trusts.** A taxable distribution is taxed at 45%, paid
  by the trustee whether or not it pays the beneficiary's other tax (IR6B 26K
  and 26S, in 26T). $10,000: $4,500.00. A tax loss can reduce this tax;
  Tohyee doesn't work that out and says so.
- **TRU23 Foreign trusts.** A taxable distribution is the beneficiary's
  income, taxed to them at their own rates (IR6B other income, 26H, and in
  26I). Tohyee doesn't work out whether a foreign trust's trustee income
  from outside New Zealand is taxable, or the foreign trust registration and
  disclosure rules: the workpaper says to check them.
- **TRU24 Beneficiary current accounts.** For each beneficiary: the opening
  balance owed to them (last year's closing balance, unless typed), plus
  distributions that are taxable (beneficiary income and taxable
  distributions), plus those that aren't, less what they took out (a minus
  is money paid back), is the closing balance. Opening $1,500, beneficiary
  income $20,000, not taxable $2,500, withdrawn $18,000: closing $6,000.
- **TRU25 The IR6B.** One for each beneficiary with beneficiary income or a
  distribution: name, date of birth, IRD number (checked as for the
  organisation's own, ENT2) or, for someone resident overseas, their country
  and tax number there. A beneficiary with figures and no IRD number or tax
  number is flagged. The boxes: taxable income (26I), a foreign trust's
  distribution (26H) or a non-complying trust's (26K), the tax the trust pays
  for them and the credits that come off it (26L-26R) or, when it doesn't,
  their share of each credit (26M, 26O, 26Q), the 45% tax (26S), the total
  (26T) and the current account (26U-26Y). Splitting taxable income into
  interest, dividends, Māori authority distributions, overseas and other
  income (26D-26H) is left to the preparer, in the same shares as the
  trust's income.
- **TRU26 The IR6 boxes and the form's year.** From the 2026 income year:
  20A, 20B, 20C (trustee income after expenses, nothing in box 21), 22A, 22B,
  23 and 24 (TRU21), 26Z, 27A-27J (27J a credit or debit), 28A-28C. The 2025
  IR6 numbers each of these one question higher (21A, 28C, 29C and so on,
  with IR6B boxes 27A-27Y and 27Z). Years before 2025 use the 2025 numbers
  with a note to check.
- **TRU27 What it doesn't do.** Streaming credits to beneficiaries other than
  by income share, the pools of accumulated income, capital gains and corpus,
  the non-complying trust loss reduction, a foreign trust's exempt foreign
  income, settlor details (IR6S), the financial details in questions 33-37
  and provisional tax paid (28D) aren't worked out.
