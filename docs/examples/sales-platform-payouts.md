# Worked examples: Sales platform payouts and the bank

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

## Shopify payout deposits matched in the bank (SPR1-SPR10; built by Claude 3 Nov 2026, following common practice, not yet reviewed)

other accounting software leaves Shopify payouts to apps like Shopify accounting apps: the app posts each payout's
settlement into a clearing account ("Money held by Shopify"), and the bank
deposit is then matched to that one posted amount. The sales are never
posted again from the bank. Tohyee already posts the same way (SPC11-SPC15).
These examples cover finding the right payout for a bank line. Taken from
Claude's knowledge of other accounting software and Shopify accounting apps; not re-checked today. The timing window
and the "never on amount alone" rules are Claude's, from the issue.

Setup: as SPC11-SPC15. Glenmore Ltd, registered for GST (confirmed),
posting on from 1 Oct 2026. 1010 Money held by Shopify (clearing),
1000 bank (payouts arrive here), 6020 fees. Made-up store and numbers.

- **SPR1 The settlement is kept.** Payout **70001**, issued 7 Oct, has
  charges (46.00, fee 1.38) (28.90, fee 1.14) and a
  refund (-23.00). Tohyee keeps: gross sales **74.90**, refunds
  **-23.00**, fees **-2.52**, net **49.38** (it adds up). Reading the same
  payout again keeps one record. A chargeback payout (70003) shows
  chargebacks **-28.90** and fees **-27.07** (2.07 + the 25.00 chargeback
  fee). Nothing is posted by keeping it.
- **SPR2 The payout number on the line.** A bank line "SHOPIFY 70001" for
  49.38 on 8 Oct is payout 70001, even with another 49.38 payout nearby.
  If the line names 70001 but is **50.00**, it isn't matched: "0.62
  different", left for a person.
- **SPR3 Shopify's name, the amount and the date.** "SHOPIFY PAYOUT" for
  49.38 on 8 Oct, and one unmatched 49.38 payout in the window: matched.
  Matching ties the bank line to the posted transfer (Dr 1000 49.38, Cr
  1010 49.38 from SPC15). **No new journal.** Sales (4000), GST (2100) and
  fees (6020 2.52) stay as the orders and payout posted them; 1010 stays
  0.00.
- **SPR4 Timing.** A payout can arrive up to **10 days** after it's
  issued, or a day before (time zones). 70001 (7 Oct) fits a line on 17
  Oct, not 18 Oct.
- **SPR5 Amount alone isn't enough.** "DEPOSIT" for 49.38 (no Shopify
  name) is offered as "Check the payout"; the person decides. Two 30.00
  payouts and a 30.00 Shopify deposit: both listed, neither picked. Once
  one is matched, the next 30.00 deposit is the other.
- **SPR6 Duplicate import.** The 49.38 line imported again after 70001 is
  matched: "Already matched to the bank line on 8 Oct … may be a
  duplicate". Nothing is offered.
- **SPR7 Combined payouts.** 70001 (49.38) and 70002 (17.33) arrive as one
  **66.71** "SHOPIFY" deposit: both transfers are matched together. Only
  when the line names Shopify and exactly one set adds up; two sets that
  add up are left for the person.
- **SPR8 Missing posting setup.** Posting off, or the line names Shopify
  but payouts are set to arrive in another account: "Setup needed", with
  what to change. Not matched.
- **SPR9 Missing settlement data.** A Shopify deposit before the start
  date (20 Sep, 80.00): its sales aren't in Tohyee, so it's left to code by
  hand (no transfer from 1010, which would go negative). If the store
  hasn't given the payout scopes, the deposit can be transferred out of
  1010 for its amount, for the person to choose; the fees stay in 1010
  until recorded. Tohyee never assumes the deposit is the gross sales or
  invents the fee split. A payout posted before this change matches but
  shows only its net.
- **SPR10 GST and the AI.** Payouts, fees and transfers have no GST
  (SPC15), registered or not. Not registered: the orders have no GST
  (SPC12), sales are **51.90** (74.90 - 23.00) once, and 2100 stays 0.00
  after matching. Registration not confirmed: the orders wait (GSR3), so
  the payout says "Not in the books: , #1002". MCP's
  `list_sales_platform_payout_matches` lists payouts with their
  settlement, which bank line each is matched to, each unreconciled
  deposit's status (matched, combined, needs_choice, already_matched,
  payout_not_posted, missing_posting_setup, missing_settlement_data,
  unmatched) and suggested reconcile, and the clearing balance. It
  changes nothing.

## Shopify payouts from a live store, and payment gateways (SPC38-SPC46; built by Claude 4 Nov 2026, following common practice, not yet reviewed)

The first live Shopify sync showed two things the recorded responses
didn't. Shopify lists each payout's own movement of money among its
balance transactions (type TRANSFER: "a payout to the bank or a withdrawal
into the balance; the sign shows the direction", Admin GraphQL
ShopifyPaymentsTransactionType), so every payout was refused. And orders
paid by Afterpay, PayPal or bank deposit all went into money held by
Shopify, which only Shopify Payments payouts clear. These follow what Shopify accounting apps
does for other accounting software: the payout is one transfer from the clearing account to the
bank, fees come out of the clearing account, a negative payout is money
taken from the bank, and each payment gateway has its own clearing
account. Taken from Claude's knowledge of Shopify accounting apps; not re-checked
today.

Setup: as SPC11-SPC15. Glenmore Ltd, registered for GST (confirmed),
posting on from 1 Oct 2026. 1010 Money held by Shopify, 1000 bank, 6020
fees. Made-up store and numbers.

- **SPC38 The payout's own transfer.** Payout **70001** (net 49.38) as
  SPC15, plus a TRANSFER row of **-49.38** (fee 0.00). The transfer row is
  the payout itself: posted exactly as SPC15, **Dr 6020 2.52 / Cr 1010
  2.52** and **Dr 1000 49.38 / Cr 1010 49.38**; 1010 is back to **0.00**.
  Nothing is posted for the row. Its settlement leaves it out (gross sales
  74.90, refunds -23.00, fees -2.52, net 49.38, 3 transactions, adds up).
  Refused with the reason, nothing posted: a transfer row that isn't
  -49.38, two of them, or one with a fee (an instant payout); any other
  type Tohyee doesn't post ("has transactions of a type Tohyee doesn't post
  (SHOP_CASH_CREDIT)").
- **SPC39 Read again, posted once.** Payouts refused before this change (or
  any time) and not in the accounts are flagged by tenant migration 0222,
  so the next sync reads them from the store again, from the earliest one's
  day. 70001 refused earlier is then posted once. A sync after that posts
  nothing more and doesn't fetch 70001's transactions again. "Try again" on
  the store's Payouts line flags every paid payout not in the accounts and
  syncs; one still refused keeps its reason in the log.
- **SPC40 A withdrawal.** #1001's second candle is refunded (Cr 1010
  23.00), so the Shopify balance is short. Payout **70010**, WITHDRAWAL,
  13.40, issued 21 Oct: REFUND  -23.00, CHARGE  10.00 (fee 0.40,
  net 9.60), TRANSFER +13.40. Posted 21 Oct: transfer **Dr 1010 13.40 / Cr
  1000 13.40** ("Shopify withdrawal, payout 70010") and spend money **Dr
  6020 0.40 / Cr 1010 0.40** (no GST). 1010: -23.00 + 13.40 - 0.40 =
  **-10.00**, which is #1030's 10.00 still to come in from its order. The
  bank line **-13.40 "SHOPIFY 70010"** matches the transfer's line on 1000;
  no new journal. Shopify may give the net as 13.40 or -13.40: the same.
  A withdrawal whose transactions add up to money paid out is refused.
- **SPC41 An account not set.** A payout with no fees (or clearing, or
  payouts) account posts nothing and logs "Payout 70001 can't be posted:
  no fees account is chosen. Choose it in the Shopify settings; the payout
  is tried again at the next sync." The sync's payout place stays there,
  so it's tried again (before, it was passed over without a word).
- **SPC42 Each gateway's own account.** Four orders of 46.00 (GST 6.00):
   shopify_payments,  afterpay,  paypal,  manual.
  Before the gateways are chosen: #1101's payment **Dr 1010 46.00 / Cr 1100
  46.00**; #1102- get their approved sales orders and wait: "Choose
  where afterpay payments go in the Shopify settings." Nothing goes to 1010
  for them.
- **SPC43 Chosen.** afterpay → **1020 Afterpay clearing**, paypal → **1025
  PayPal clearing** (bank accounts, "Create it for me" at the Payment
  methods step), manual → left owing. The next sync:  **Dr 1020 46.00
  / Cr 1100 46.00**,  **Dr 1025 46.00 / Cr 1100 46.00**, 
  invoiced (Dr 1100 46.00 / Cr 4000 40.00 / Cr 2100 6.00) and left owing,
  amount due 46.00, for the bank deposit to be matched to it. 1010 stays
  46.00 (only , cleared by its payout). Each provider's settlement is
  reconciled against its own clearing account, with its fees.
- **SPC44 A new gateway waits.**  paid by laybuy, never chosen:
  waits with the reason; nothing goes to 1010.
- **SPC45 Not the Shopify clearing account.** Choosing 1010 for afterpay is
  refused ("only Shopify Payments payouts clear it"), and Shopify Payments
  can't be moved off 1010.
- **SPC46 Refunds go back where the money went.** paypal is changed to
  1020; #1103's refund of 23.00 (GST 3.00) is still paid from **1025**,
  where its payment went: **Dr 1100 23.00 / Cr 1025 23.00**. Orders posted
  before the gateways were chosen keep their payment in 1010; they aren't
  rewritten.

Built (tenant migration 0222). Tests:
`tests/unit/sales-platform-orders.test.ts`,
`tests/unit/sales-platform-payout-match.test.ts`,
`tests/unit/sales-platform-setup.test.ts` and
`tests/integration/sales-platform-payout-gateways.test.ts`.

## Payment gateway deposits, such as Afterpay (GS1-GS6; the details are Claude's, not yet reviewed)

A gateway with its own clearing account (SPC43) pays each order into the
bank on its own, less its fee, so its deposits never match a Shopify
payout. Each deposit is now matched to the order payments it settles in
that clearing account, and the fee is posted, as payout fees are (SPC15).

**GST:** none on the fee (12 Nov 2026: "go with the IRD"). Inland
Revenue's IS 26/02 (March 2026) says services to merchants that include
settlement are financial services, exempt from GST.

Setup: as SPC42-SPC43. afterpay → **1020 Afterpay clearing**. Fees account
6020. Orders **#1102** (2 Oct, 46.00, GST 6.00) and **#1106** (3 Oct, 23.00,
GST 3.00), both paid by Afterpay: 1020 holds **69.00**. Made-up numbers.

- **GS1 Named on the line.** A deposit is looked at only when its text has
  the gateway's id or the first word of its title (four letters or more):
  "Afterpay Nz Limited 935893" is; "Countdown" for the same 42.94 isn't.
- **GS2 The orders it settles.** Payments in 1020 from the 14 days before the
  deposit, not yet settled. Single payments first; two together only when
  none fits alone.
- **GS3 A plausible fee.** The payments less the deposit must be more than
  0.00 and at most 10% of them plus 1.00. 42.94 on 4 Oct fits  (fee
  3.06) and nothing else: "afterpay settling  (46.00), less a fee of
  3.06." 99.00 fits nothing: left for a person. More than one fit: the
  person chooses.
- **GS4 Settled.** The person confirms. The line is reconciled as a transfer
  **Dr 1000 42.94 / Cr 1020 42.94**, and a spend from 1020 **Dr 6020 3.06 /
  Cr 1020 3.06** (no GST; contact named after the gateway). 1020 holds
  **23.00**. Sent again with the same key: nothing more.  can't be
  settled by another deposit. The next deposit, 21.32 on 5 Oct, fits 
  (fee 1.68); settled, 1020 is **0.00**.
- **GS5 Over MCP.** `list_sales_platform_payout_matches` lists such a
  deposit as `gateway_settlement`, with the payments that fit, not
  `not_a_payout`. It doesn't reconcile.
- **GS6 Undone.** Unmatching the deposit frees  to be settled again.
  The fee spend stays until it's voided.

## Payout matches from a reconnected store, and what a review over MCP found (SPR11-SPR15; built by Claude 4 Nov 2026 for #570-, following common practice, not yet reviewed)

A read-only review of a live organisation over MCP found each payout
listed twice, the clearing balance at double the ledger, bank suggestions
full of voided transactions, and a store whose login was refused shown as
up to date. other accounting software shows each bank feed or app connection once, with a
"Reconnect" when the other side stops accepting its login, and its Find &
Match leaves voided transactions out. Taken from Claude's knowledge of
other accounting software; not re-checked today.

Setup: as SPR1-SPR10. Made-up store and numbers.

- **SPR11 A store connected again.** After 70001 is posted (SPC15)
  (23.00, not paid out yet) is in 1010, the store is disconnected and
  connected again as a new connection with the same accounts (1010
  clearing, 1000 payouts). `list_sales_platform_payout_matches` lists 70001
  **once**, under the new connection. A "SHOPIFY" 49.38 deposit on 8 Oct is
  **matched** (one payout fits, so it isn't a choice). The clearing balance
  is 1010's ledger balance (the trial balance), **once**, however many
  connections use 1010. Nothing is posted.
- **SPR12 Settlements kept before SPC38.** A payout read before the TRANSFER
  row was left out has other **-49.38** (the payout the other way round)
  and doesn't add up. Tenant migration 0226 takes the row out again where
  the other parts come to the payout exactly: other **0.00**, 3
  transactions, adds up. A settlement with any other "other" amount (say
  -5.00) is left as it is. Nothing is posted; the payout is read again at
  the next sync anyway (SPC39).
- **SPR13 Voided transactions aren't suggested.** A 115.00 payment into 1000
  is voided (its reversal, Cr 1000 115.00, on the same day) and paid again.
  The +115.00 statement line suggests **only the live payment**, and says
  1 voided transaction is left out; the -46.00 line doesn't suggest the
  reversal either. Asked for ("Show voided" on screen, `includeVoided` over
  MCP), both are listed, flagged voided, after the live ones, and a
  dishonoured payment's pair can still be matched by choosing it (BK4).
- **SPR14 Closest first, and fewer.** Four part payments of 10.00, 20.00,
  30.00 and 40.00 into 1000 and a +115.00 line: suggested **40.00, 30.00,
  20.00, 10.00** (the same amount first, then the nearest amount, then the
  nearest date). `get_bank_line` gives 10 by default (`limit` up to 25);
  the screen up to 25. When the line looks like a Shopify payout,
  `get_bank_line` also gives the payout guidance SPR2-SPR10 give for it.
- **SPR15 A refused login.** The store answers 401 to every call. The sync
  fails and, after 3 failures in a row, pauses. The status says **behind**
  (paused), **needs reconnecting**, with the last sync that worked (1 Oct
  01:00) apart from the last attempt (1 Oct 02:00). The store card says
  "Shopify no longer accepts Tohyee's login" with **Reconnect**. Reconnect
  with wrong credentials is refused and changes nothing; with the app's
  credentials it updates the **same** connection (still one for the
  store), clears the failures and the next sync carries on. Nothing is
  posted by reconnecting. A payout refused for what it is (a type Tohyee
  doesn't post, a zero payout) is logged **skipped**, not failed: nothing
  on Tohyee's side fixes it.

Built (tenant migration 0226). Tests:
`tests/integration/sales-platform-payout-reconcile.test.ts` (SPR11, SPR12,
SPR15), `tests/integration/bank-reconciliation.test.ts` (SPR13 as BK4,
SPR14), `tests/integration/ai-sales-platform-diagnostics.test.ts`,
`tests/unit/sales-platform-freshness.test.ts` and
`tests/unit/ai-no-internal-references.test.ts`.
