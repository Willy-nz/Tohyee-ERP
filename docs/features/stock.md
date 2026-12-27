# Features: Stock

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Stock**: receipts, sales, stocktake adjustments, customer and supplier
  returns, landed cost; weighted-average costing to the cent; every movement
  posts its journal in the same transaction. **Stock tracking** (ST1-ST12):
  stock items on bills, invoices and credit notes move stock with the
  document's journal, at weighted average **per location** (the line's
  Location tag; one pool without locations). Bills put stock lines on the
  inventory account; approving an invoice posts its cost of sales; credit
  notes restock at the original sale's cost; voids put stock back exactly;
  units and kits move the right stock. **Negative stock** is a setting (off
  by default): sales below zero are costed at the average, the last cost or
  the purchase price, and the bill that fills the shortfall tops up cost of
  sales. Stock always equals the inventory account (the database and the
  app keep anything else off it), and the **stock on hand** report shows it
  by item and location beside the ledger. **Transfers between locations**
  (Stock screen; TR1-TR6, not yet approved by the owner) move a quantity at the
  from-location's average cost (the whole remaining value when all of it
  goes) with a journal moving the value between the locations on the
  inventory account, whose total never changes; the negative stock
  setting, backdating and period locks are respected.
