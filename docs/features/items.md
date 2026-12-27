# Features: Products, services and line discounts

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Line discounts** (DS1-DS6): a "Disc %" on invoice, quote,
  sales order, repeating invoice and credit note lines, rounded once per
  line with GST worked out on the discounted amount, shown on screen and on
  printed and PDF documents, and kept when one document is made from
  another.
- **Deal products and quotes** (DS7-DS9): a deal's product
  lines (item, quantity, price, discount, excluding GST) set its amount;
  Make quote turns them into a draft quote, New revision replaces the open
  one, and accepting the quote wins the deal and links its invoice or
  sales order.
- **Products and services** (Sales, like the usual items, for everyone): a
  code (unique ignoring case), name, description, sale and purchase prices,
  income and purchase accounts and sales and purchase tax codes; service,
  non-stock and stock types; archived, never deleted. Picking an item on an
  invoice, bill or credit note line fills its description, price, account
  and tax code, all still editable on a draft; lines without an item work as
  before. With **Advanced reporting** on, ERP software's extras: **units of
  measure** (a base unit and fixed multiples like "Box of 12"; lines keep
  the unit and the exact quantity in the base unit), **price levels**
  pricing items (the level's percent, rounded to cents, or the item's own
  price for that level) from the customer's default level, **supplier
  prices** (one preferred) filling bills, and **kits** (bundles of other
  items; no kits in kits). Stock items move stock (ST1-ST12, above). See
  examples IT1-IT9.
