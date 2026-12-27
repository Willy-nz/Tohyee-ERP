# Worked examples: Products, services and line discounts

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

Tests for some of these examples (the rest are named beside each example):

- `tests/unit/item-pricing.test.ts` (IT2, IT4-IT6, pure item price and unit
  maths)
- `tests/integration/items.test.ts` (IT1-IT9)

## Products and services (items)

The owner asked (29 Sep 2026) for items, step 4 of the full-featured plan
continued: a products and services list like
other accounting software's items, with
ERP software's
item types, units of measure, price levels, vendor prices and kits. Where
they're silent the rules below are our choice.

- **Every organisation** has the item list (other accounting software has it for everyone): a
  **code** (unique, ignoring case, archived items included), a name, an
  optional description, a **sale price** and a **purchase price** (excluding
  GST, for the base unit, up to 4 decimal places), an **income account**
  (revenue), a **purchase account** (the bill line rules), and **sales** and
  **purchase tax codes**. Items are archived, never deleted.
- **Types**: **service**, **non-stock** and **stock** for everyone; **kit**
  (a bundle of other items) only with **Advanced reporting** on. A stock item
  only records its type in this step: nothing moves stock or posts cost of
  sales until stock tracking (ST1-ST12). An item's type can't change once a
  document line uses it.
- **Picking an item** on an invoice, bill or credit note line fills its
  description (the item's description, else its name), unit price, account
  and tax code, which stay editable on a draft. The API does the same for
  any of those left blank on a line with an item. Lines without an item work
  as before. Amounts, GST and journals are worked out from the line exactly
  as before; the item only fills it in.
- With **Advanced reporting** on (ERP software's extras):
  - **Units of measure**: an item counts in its **base unit** (default
    "each"; e.g. kg) and can have other units that are a fixed multiple of
    it ("Box of 12" = 12 each). A line records the unit it's in, and its
    quantity in the base unit is worked out exactly (quantity x the unit's
    size) and stored with it. A unit's size never changes (lines use it);
    units are renamed or archived. An item can start sales and purchases in
    one of its units; the price filled in is the base price x the unit's
    size.
  - **Price levels** (from richer customers, RC7) price items: an item's
    price for a level is its sale price adjusted by the level's percent,
    rounded once to cents, half away from zero, unless the item has its own
    price for that level. Picking an item on an invoice or credit note for a
    customer with a default price level fills that price.
  - **Supplier prices**: per item, suppliers with their price and their own
    code for it, at most one **preferred**. Picking an item on a bill or
    supplier credit note fills that supplier's price, else the item's
    purchase price.
  - **Kits**: a kit lists other items and quantities. Kits can't be inside
    kits (ERP software's kits can; costing a kit of kits needs a decision, so
    it's refused), and kits are sold, not bought.
  - Turning Advanced reporting off keeps an item's units, level prices,
    supplier prices and kit parts, and documents keep their lines, but new
    ones can't be set and prices come from the item's own sale and purchase
    prices.

Setup: GST 15%; supplier Paw Supplies; customers Koru Ltd and Rata Ltd.
Item **WIDGET** "Widget", stock, sale price **12.00**, purchase price
**5.00**, income 4000, purchase account 1400, GST both ways.

- **IT1** With Advanced reporting off, WIDGET, a service item "Engraving"
  and a non-stock item "Gift box" can be added. A second item coded
  "widget" is refused (codes ignore case). Archiving WIDGET keeps it; it
  can't be deleted (the database refuses) or picked on a new line, but a
  draft that already has it can still be saved and approved. Once a line
  uses WIDGET its type can't change. A retry with the same key returns the
  same item; the same key with a different item is refused (409); a viewer
  can't add items.
- **IT2** An invoice to Koru with a line of only WIDGET and quantity **4**
  is filled in as "Widget", 4 x **12.00** to 4000 with GST. Approving posts
  Dr 1100 **55.20** / Cr 4000 **48.00** / Cr 2100 **7.20**, as any invoice
  line does (and, since stock tracking, its cost of sales, ST2). On a draft the price can be changed to 11.50 (net 46.00) and is
  kept. A line without an item still works. A sales credit note filled from
  WIDGET works the same way.
- **IT3** A bill from Paw Supplies with a line of only "Gift box" (purchase
  price **2.00**, account 5100, GST) and quantity 10 is filled in and
  approves as Dr 5100 **20.00** / Dr 2100 **3.00** / Cr 2000 **23.00**. A
  supplier credit note filled from it works the same way.
- **IT4** (Advanced reporting on) Price levels "Wholesale" **-10** and "Trade
  plus" **5** (RC7). Koru has Wholesale, Rata Trade plus, and a third
  customer none. WIDGET picked for Koru is **10.80** (12.00 x 0.90), for Rata
  **12.60** (12.00 x 1.05) and for the third customer **12.00**. A sale price
  of **9.99** gives **8.99** (8.991) and **10.49** (10.4895). With WIDGET's
  own Wholesale price of **10.00**, Koru gets **10.00**. With Advanced
  reporting off, Koru gets **12.00**.
- **IT5** (Advanced reporting on) WIDGET gets the unit "Box of 12" (12
  each). An invoice line of **2** "Box of 12" is filled at **144.00** a box
  (12.00 x 12), comes to **288.00** and records **24** each. Quantities are
  exact: 0.3333 of a "Pack of 3" is **0.9999** each. A unit's size can't be
  changed (the database refuses too), a unit of another item is refused,
  and a unit named like the base unit is refused. With Advanced reporting
  off, units can't be added.
- **IT6** (Advanced reporting on) WIDGET's suppliers: Paw Supplies at
  **4.80** (their code PS-W1, preferred) and Otago Wholesale with no price.
  WIDGET on a bill from Paw is filled at **4.80**; from Otago Wholesale at
  **5.00** (the item's purchase price). Two preferred suppliers, or a
  customer-only contact as a supplier, are refused.
- **IT7** (Advanced reporting on) Kit "GIFT-SET" = 1 WIDGET + 2 CANDLE,
  sale price 30.00. An invoice line of one GIFT-SET is filled at **30.00**
  to its income account. A kit inside a kit, a kit with no parts, a kit on
  a bill, and making a kit's part into a kit are all refused. (Its cost of
  sales and stock come with stock tracking, ST8.)
- **IT8** With Advanced reporting off: kits, units, level prices and
  supplier prices can't be set ("Advanced reporting is off"); an item that
  already has them keeps them.
- **IT9** The items API: listing (viewer), adding and changing (bookkeeper),
  and "what picking an item fills" (`/api/items/line-defaults`) give the
  same answers as IT2-IT6.

### Not supported yet (refused rather than guessed)

- Kits inside kits, and kits on bills or supplier credit notes.
- Changing a unit's size or an item's type once used; archive and add new.
- Quantity price breaks, prices in other currencies, and item images.
- Assemblies (building stock from parts) and item variants.

## Line discounts and deal products

Asked for on 10 Oct 2026;
The owner approved DS1-DS9 as written the same day, with discounts on sales lines
only.
Following the usual "Disc %" column. A sales line can have a **discount
percentage** (0 to 100, up to 2 decimal places). Nothing else changes:

- Line amount = quantity x unit price x (1 - discount%), **rounded once** to
  cents, half away from zero (not the discounted unit price rounded first).
- GST is then worked out on that line amount, per line, exactly as I1-I6.
- The journal credits revenue with the discounted net. There's no separate
  "discounts given" account; the invoice shows the discount on the line.
- Stock and cost of sales are unchanged by a discount (cost is still cost).
- Lines on quotes, sales orders, invoices, repeating invoices and sales
  credit notes can have one. Copying (quote to invoice, order to invoice,
  invoice to credit note) keeps it. Bills and purchase orders don't get one.

| ID | What happens | Result |
| --- | --- | --- |
| DS1 | Exclusive: 2 x 50.00 less 10% at 15% | Line **90.00**, GST **13.50**, total **103.50**. Approved: Dr 1100 103.50 / Cr 4000 90.00 / Cr 2100 13.50 |
| DS2 | Inclusive: 1 x 115.00 less 10% at 15% | Line **103.50**, GST 103.50 x 3/23 = **13.50**, net **90.00** |
| DS3 | Exclusive: 3 x 3.33 less 12.5% at 15% | 9.99 x 0.875 = 8.74125 -> line **8.74** (rounding the unit price first would give 8.73); GST 1.311 -> **1.31**; total **10.05** |
| DS4 | A line 100% off: 1 x 40.00 less 100% | Line **0.00**, GST **0.00**; it still shows on the invoice |
| DS5 | USD invoice for Acme, 2 x USD 50.00 less 10%, zero-rated, rate 1.60 | **USD 90.00** = NZD **144.00**. Approved: Dr 1100 144.00 (USD 90.00) / Cr 4000 144.00 |
| DS6 | Credit note from DS1's invoice | Same line: 2 x 50.00 less 10%, credit **103.50** |

### Deal products, quotes and winning the deal

- A deal can have product lines: item (optional), description, quantity,
  unit price and discount, **excluding GST**. With lines, the deal's amount
  is their line amounts added (DS rules); without, it's typed as now.
- **Make quote** makes a draft quote for the deal's company with the deal's
  lines, tax exclusive, each line's account and tax code as an invoice line
  for that item would get. The quote is linked to the deal.
- **New revision**: a deal has at most one open quote. Making another
  declines the open finalised one ("Replaced by QU-0002") or deletes the
  open draft, then makes a new draft from the deal's lines now.
- **Accepting** the quote (as an invoice or as a sales order, as today)
  also moves the deal to its first Closed won stage and links the invoice
  or order to the deal, so the deal can't make a second one.
- Quotes post nothing; only the invoice, when approved.

| ID | What happens | Result |
| --- | --- | --- |
| DS7 | Deal "Clinic keyrings" for Harbour Vets: 20 x Keyring 25.00 less 10%, 1 x Setup 50.00, both GST | Deal amount **500.00** (450.00 + 50.00). Make quote: draft quote, exclusive, net 500.00, GST **75.00**, total **575.00** |
| DS8 | DS7's quote finalised QU-0001; the deal's keyrings change to 25 x; New revision | QU-0001 **declined** ("Replaced by QU-0002"); draft QU from 25 x 25.00 less 10% = 562.50 + 50.00: deal amount **612.50**, GST **91.88** (84.38 + 7.50), total **704.38** |
| DS9 | DS8's new quote finalised QU-0002 and accepted on 20 Oct | Draft invoice with the same lines and discounts; the deal moves to **Won** with the invoice linked. Approved: Dr 1100 704.38 / Cr 4000 612.50 / Cr 2100 91.88 |

Tests: `tests/integration/line-discounts.test.ts` (DS1-DS6) and
`tests/integration/crm-deal-products.test.ts` (DS7-DS9).

Clarified when built (10 Oct 2026): in DS8 the new quote is a draft, so it
has no number yet when QU-0001 is declined; QU-0001's history records that
it was replaced by a new revision from the deal, and the deal lists both
quotes. The new draft gets QU-0002 when it's finalised.
