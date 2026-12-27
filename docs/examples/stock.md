# Worked examples: Stock

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

Tests for some of these examples (the rest are named beside each example):

- `tests/unit/costing.test.ts` (W1-W12 and ST10, ST11, pure costing maths)
- `tests/integration/landed-cost.test.ts` (LDC1-LDC6, not yet approved)
- `tests/integration/inventory-fx.test.ts` (W1, W2, W7, W8, C6, D3, F1-F7)
- `tests/integration/stock.test.ts` (ST1-ST12)
- `tests/integration/stock-transfers.test.ts` (TR1-TR6)

## Weighted-average stock

Value going out = quantity x carrying value / quantity on hand, computed
exactly and rounded once to cents. Taking out everything that's left takes the
whole remaining value, so nothing is ever left over at zero stock. Stock value
always equals the inventory account to the cent.

| ID | Movements | Result |
| --- | --- | --- |
| W1 | Receive 3 @ 3.33 (9.99); sell 1 | Cost of sale **3.33**; 2 left worth **6.66** |
| W2 | Receive 999 @ 2.57 (2,567.43); sell 1 | Cost of sale **2.57** |
| W3 | Receive 1 @ 3, 1 @ 3, 1 @ 4 (10.00); sell 1, 1, 1 | **3.33, 3.34, 3.33**; 0 left worth **0.00** |
| W4 | Receive 3 @ 3.333333 (10.00); sell 1, then 2 | **3.33**, then the remaining **6.67** |
| W5 | Receive 10 @ 5 and 10 @ 7 (120.00); sell 5 | Average 6.00; cost of sale **30.00**; 90.00 left |
| W6 | Receive 2.5 kg @ 4 (10.00); sell 0.75 kg | Cost of sale **3.00**; 1.75 kg left |
| W7 | Receive 2; sell 3 | **Refused** (stock can't go negative); selling with nothing on hand is refused too |
| W8 | Receive 10 @ 5; sell 4 (20.00); receive 6 @ 8; customer returns 1 of the 4 | Restocked at the **original** cost: **5.00** |
| W9 | A sale took 3 units for 10.00; returns of 1 then 2 | **3.33** then **6.67** (adds back exactly 10.00); returning more is refused |
| W10 | Receive 4 @ 10 (40.00); landed cost 6.00; sell 1 | Stock worth 46.00; cost of sale **11.50** |
| W11 | Receive 3 @ 10; stocktake -1; stocktake +2 @ 4 | Write-off **10.00** at average; found stock **8.00**; 28.00 left |
| W12 | Receive 0.001 @ 1.00 | **Refused**: value rounds to 0.00 |

Quantities allow up to 4 decimal places, unit costs up to 6.

### Not supported yet (refused rather than guessed)

- **Backdating**: a stock movement dated before the item's latest movement is
  refused with a clear message. Supporting it means re-costing every later
  movement and adjusting their journals; that is designed but not built.
- **Negative stock**: refused unless the organisation allows it (ST9-ST12).
- **Late landed cost allocated partly to already-sold stock**: a manual
  landed cost movement (W10) is added to the stock currently on hand only.
  Spreading a cost over a bill's stock (LDC1-LDC5, below) sends the share
  for stock already sold to cost of sales.

## Landed cost across a bill (LDC1-LDC5)

Chosen by Claude on 14 Oct 2026 when the owner said to go with its judgement
; not yet reviewed. Tested in `tests/integration/landed-cost.test.ts`.

**Setup.** A bill from Paw Supplies on 1 Jun 2026 receives 10 ANVIL at
20.00 (200.00) and 30 BOLT at 10.00 (300.00), Dr 1400 Inventory 500.00.
Then a freight bill of 50.00 + GST from the carrier is coded to 5100
Freight inwards. The landed cost is spread over the first bill's stock,
and 5100 is credited.

- **LDC1** By value (the default): ANVIL **20.00**, BOLT **30.00**. All of
  the stock is still on hand, so Dr 1400 50.00, Cr 5100 50.00 (one landed
  cost movement each). ANVIL is now worth 220.00 (22.00 each) and BOLT
  330.00 (11.00 each).
- **LDC2** By quantity, the same 50.00: ANVIL 10/40 = **12.50**, BOLT 30/40
  = **37.50**.
- **LDC3** 12 BOLT were sold before the freight bill came, so 18 are left.
  BOLT's 30.00 share splits 18/30 to stock (**18.00**) and 12/30 to cost of
  sales (**12.00**). Posted: Dr 1400 38.00 (ANVIL 20.00, BOLT 18.00), Cr
  5100 38.00; and Dr 5000 Cost of goods sold 12.00, Cr 5100 12.00. The 18
  BOLT are worth 198.00, 11.00 each, the same as if the freight had come
  first. Only stock this bill received counts: with more on hand than it
  received, the whole share goes on the stock.
- **LDC4** Shares are rounded to the cent and always add up to the cost:
  100.00 over three lines of equal value is **33.34, 33.33, 33.33**. A
  leftover cent goes to the largest line, or the first of equals.
- **LDC5** What counts:
  - The cost excludes GST. Import GST (GST paid to Customs) is claimed back
    on the GST return, so it's never stock cost.
  - Customs duty, freight and insurance are all stock cost, and are spread
    the same way.
  - Refused: a bill that isn't approved; a bill with no stock items; a bank,
    card or system account as the account to credit; and a date before the
    item's latest stock movement (backdating, as for other stock
    movements).
- **LDC6** The stock was received, and partly sold, in a period now
  locked (lock date 30 Jun 2026). The landed cost is allocated on an open
  date, 1 Jul 2026: the share for stock on hand goes onto the stock and the
  share for stock already sold goes to cost of sales, both dated 1 Jul. A
  date on or before the lock date is refused, so a locked period is never
  changed.

## Stock tracking (items on documents)

Approved by the owner (30 Sep 2026) as ST1-ST12. Stock items (IT1) on bills,
invoices and credit notes move stock, costed at weighted average (W1-W12),
in the same transaction as the document's journal. GST 15%. Accounts: 1100
accounts receivable, 1400 inventory, 2000 accounts payable, 2100 GST, 4000
sales, 5000 cost of goods sold.

- **Per location**: the weighted average is kept per item and **location**.
  A location is a value of the Location tracking category (TC1); a stock
  line's location is its Location tag. Once the Location category has any
  values, every stock line needs one to be approved; until then (or in an
  organisation that never uses locations) each item has **one default
  pool**. Stock entered on the Stock screen can name a location too.
- **Stock lines on bills and supplier credit notes** go to the inventory
  account (1400), and nothing else can: a stock item on another account, or
  a non-stock line on 1400, is refused, and so are manual journals and
  corrections that touch 1400, and stock movements to any other account. So
  stock always equals account 1400 to the cent.
- **Cost of sales** is posted when the invoice is approved, dated the
  invoice date (there's no fulfilment yet, even for sales orders: SO3), in the
  invoice's own journal: Dr 5000 / Cr 1400, the 5000 line tagged like the
  invoice line.
- **Units** (IT5): stock is kept in the item's base unit. **Kits** (IT7):
  selling a kit takes each stock item in it out of stock; its income goes to
  the kit's income account.
- **Voiding** puts stock back exactly: an invoice's stock comes back at the
  value it went out at, and a bill's goes back out at the value it came in
  at. A bill (or sales credit note) whose stock has moved since can't be
  voided yet (that needs re-costing later movements). Backdating is refused
  as before.
- **Negative stock** is a setting per organisation, **off** by default.

| ID | What happens | Journal |
| --- | --- | --- |
| ST1 | Bill: 10 Widgets @ 5.00 + GST into Dunedin | Dr 1400 **50.00** / Dr 2100 **7.50** / Cr 2000 **57.50**. Dunedin holds 10 worth **50.00** |
| ST2 | After ST1, invoice: 4 Widgets @ 12.00 + GST from Dunedin | Dr 1100 **55.20** / Cr 4000 **48.00** / Cr 2100 **7.20**, and Dr 5000 **20.00** / Cr 1400 **20.00**, all on the invoice date. Dunedin: 6 worth 30.00 |
| ST3 | Dunedin 10 @ 5.00 and Auckland 10 @ 7.00; invoice 1 Widget @ 12.00 from Auckland | Cost of sales **7.00** (not 6.00): Dr 5000 7.00 / Cr 1400 7.00. Auckland 9 worth 63.00; Dunedin unchanged |
| ST4 | Void ST2's invoice | Dr 4000 48.00 / Dr 2100 7.20 / Cr 1100 55.20 and Dr 1400 **20.00** / Cr 5000 **20.00** on the void date. Dunedin back to 10 worth 50.00 |
| ST5 | After ST2, bill 6 more @ 8.00 (Dunedin 12 worth 78.00, average 6.50); credit note returning 1 of ST2's 4, from that invoice, @ 12.00 + GST | Dr 4000 12.00 / Dr 2100 1.80 / Cr 1100 13.80 and Dr 1400 **5.00** / Cr 5000 **5.00** (the original 5.00, not 6.50). Dunedin 13 worth 83.00. Returning 4 more from that invoice is refused (only 3 left); the invoice can't be voided until the credit note is; voiding the credit note takes the unit out again at 5.00 |
| ST6 | Invoice and bill lines for a service and a non-stock item | No 1400 or 5000 lines; no stock moves |
| ST7 | Widget has "Box of 12"; after a bill of 30 each @ 5.00, invoice 2 Box of 12 | 24 each leave stock: Dr 5000 **120.00** / Cr 1400 **120.00**; 6 left worth 30.00 |
| ST8 | Gift set = 1 Widget + 2 Candles (Widget 5.00, Candle 2.00 each on hand); invoice 1 Gift set @ 30.00 + GST | Dr 1100 34.50 / Cr 4100 **30.00** (the kit's income account) / Cr 2100 4.50, and Dr 5000 **9.00** / Cr 1400 **9.00**; 1 Widget and 2 Candles leave stock |
| ST9 | Negative stock off; 2 on hand; invoice 3 | Approval **refused** ("Stock can't go negative"); the draft stays a draft and no number is used |
| ST10 | Negative stock on; 2 on hand worth 10.00; invoice 3, then bill 4 @ 6.00 | Invoice: Dr 5000 **15.00** / Cr 1400 **15.00**, leaving **-1 worth -5.00**. Bill: Dr 1400 24.00 / Dr 2100 3.60 / Cr 2000 27.60 and Dr 5000 **1.00** / Cr 1400 **1.00** on the bill date, leaving **3 worth 18.00** |
| ST11 | Negative stock on; item never received here, purchase price 4.00; invoice 2 | Costed at 4.00: Dr 5000 **8.00** / Cr 1400 **8.00**, leaving -2 worth -8.00. With no purchase price it's **refused** ("no cost to use for it") |
| ST12 | After ST10's invoice (before the bill) turn negative stock off | **Refused** while anything is below zero; allowed once the bill has brought it back to 3 |

- **ST10 rule**: stock coming in while below zero first fills the shortfall;
  the filled units' share of what came in, less the value they went out at,
  goes to cost of sales on the receipt's date. If it doesn't fill the whole
  shortfall, the stock value moves by the issued value of the units filled
  and the rest goes to cost of sales. With nothing on hand, stock going out
  is costed at the last cost it came in at there, else the item's purchase
  price (ST11); already below zero, at the current average.
- **Supplier credit notes** returning stock take it out at the location's
  average (W's supplier return); the line's net amount is credited to 1400,
  and any difference between it and the stock's value goes to cost of
  sales. After ST5 (the credit note voided, Dunedin 12 worth 78.00), a
  supplier credit note for 2 Widgets @ 8.00 + GST posts Dr 2000 **18.40** /
  Cr 1400 **16.00** / Cr 2100 **2.40**, and Dr 1400 **3.00** / Cr 5000
  **3.00** (they were carried at 6.50 each), leaving 10 worth 65.00.
- **Transfers between locations**: see "Stock transfers between locations"
  (TR1-TR6, not yet approved by the owner).
- **Stock equals the ledger**: across ST1-ST11 the stock report's total
  equals account 1400 on the trial balance, to the cent (tested).
- **Foreign-currency documents**: stock is valued in NZD at the document's
  rate (MC29, not yet approved by the owner).

### Not supported yet (refused rather than guessed)

- **Voiding a bill or sales credit note whose stock has moved since**:
  refused (it needs later movements re-costed).
- **Credit notes returning stock without the invoice it was sold on**:
  refused; the credit note names the invoice (to restock at the sale's
  cost). A price adjustment is a line without the item.
- **Returning a kit on a credit note**: its parts come back at their sale's
  cost, from the same invoice.
- **Bins, lots and serial numbers, assemblies**, and receiving stock without
  a bill (use a stock movement).

## Stock transfers between locations (examples not yet approved by the owner)

Written overnight from the usual inventory transfers and the weighted
average rules already approved (W1-W12, ST1-ST12); the owner hasn't approved
them yet. A transfer moves a quantity of a **stock item** (in its base
unit) from one location to another on a date:

- It leaves the **from** location at that location's weighted average,
  exactly as stock going out does (W1-W4): quantity x value / quantity on
  hand, rounded once to cents, and the **whole remaining value** when
  everything left there is moved. It arrives at the **to** location at that
  same value, so the to-location's average becomes a mix of the two.
- The inventory account's **total never changes**, and nothing goes to cost
  of sales. Because bills tag their inventory lines with the line's
  Location (ST1), the inventory account does carry Location tags, so a
  transfer posts one journal on its date that moves the value between the
  locations: **Dr 1400 tagged with the to-location / Cr 1400 tagged with the
  from-location**. Its two stock movements ("transferred out" and
  "transferred in") point at that journal and at the transfer. (Cost of sales lines on 1400 aren't tagged, ST2, so 1400 by Location in the ledger doesn't yet equal stock by location; that's a question for the owner below.)
- The **negative stock** setting applies to the from-location as it does to
  sales (ST9-ST11). Stock can't come into a location that's **below zero**
  by transfer, since only a bill costs a shortfall (ST10).
- Transfers are never changed or deleted (the database refuses); a
  transfer back undoes one. The period lock applies to the date.

Setup: Advanced reporting on, Location values Dunedin, Auckland and
Christchurch; WIDGET (stock, purchase price 5.00); negative stock off.

- **TR1** After a bill of 10 WIDGET @ 5.00 into Dunedin (ST1: Dunedin 10
  worth 50.00), transferring **4** from Dunedin to Auckland on 15 Jun 2026
  moves **20.00**: journal on 15 Jun Dr 1400 [Auckland] **20.00** / Cr 1400
  [Dunedin] **20.00**. Dunedin **6 worth 30.00**, Auckland **4 worth
  20.00**; 1400 still **50.00**; no cost of sales. The movements show
  Dunedin -4 (-20.00) and Auckland +4 (+20.00), both with that journal.
- **TR2** A bill of 3 @ 3.3333 into Dunedin (10.00): transferring 1 moves
  **3.33**, then transferring the other 2 moves the remaining **6.67**
  (W3, W4). Dunedin 0 worth 0.00; Auckland 3 worth **10.00**.
- **TR3** Dunedin 10 worth 50.00 and Auckland 10 worth 70.00: transferring
  4 from Dunedin makes Auckland **14 worth 90.00**; selling 1 from Auckland
  then costs **6.43** (90.00 / 14), leaving Auckland 13 worth 83.57.
  Dunedin stays 6 worth 30.00.
- **TR4** Dunedin 2 worth 10.00, negative stock off: transferring 3 is
  **refused** ("Only 2 on hand"). With negative stock on it moves **15.00**
  (3 at the 5.00 average), leaving Dunedin **-1 worth -5.00** and Auckland
  3 worth 15.00; a transfer back into Dunedin while it's below zero is
  refused.
- **TR5** Refused, with nothing moved: the same location at both ends, a
  quantity of 0, a non-stock item, a date before the item's latest
  movement at either location (backdating, as W's rules), an archived
  destination, a date in a locked period, and an organisation with no
  locations set up.
- **TR6** A retry with the same key returns the same transfer; the same
  key with a different quantity is refused (409). After TR1's transfer the
  bill into Dunedin can't be voided (its stock has moved since, ST4's
  rule). A viewer can list transfers but not make one. Across TR1-TR6
  stock equals account 1400 to the cent (tested).

### Not supported yet (refused rather than guessed)

- Voiding or editing a transfer: make a transfer back.
- Transfers in transit (ERP software's transfer orders with a ship and receive
  step), several items in one transfer, and transfers in a unit other than
  the item's base unit.
- Backdated transfers (as for every stock movement).

### Questions for the owner (stock transfers), decided

The questions asked, and their answers, are kept below.

- Transfers post a journal between locations on 1400 (Dr to-location / Cr
  from-location) because bills tag 1400 by Location. Cost of sales lines
  on 1400 aren't tagged by location (ST2), so 1400 filtered by Location in
  the ledger won't equal the stock report by location. Should all 1400
  lines carry the location (a change to ST2's journals), or should
  transfers post nothing and stock by location live only in the stock
  report?
- Should a transfer into a location that's below zero be allowed (filling
  the shortfall at the transferred cost, with the difference to cost of
  sales like ST10), rather than refused?
