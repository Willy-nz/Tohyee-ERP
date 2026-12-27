# Features: Customers, salespeople and statements

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Contacts**: customers and suppliers with optional email, phone, postal
  (billing) address and GST number (format-checked only); search by name or
  email; archiving instead of deleting. Customers are used by sales invoices
  and suppliers by bills. Customers also have a delivery address and
  **payment terms** (N days after the invoice, N days after the end of the
  month, or day N of the following month; six NZ defaults to start, archived
  never deleted), and a new invoice's due date comes from them (still
  editable on the draft). See examples RC1, RC2. **Suppliers** have their
  own payment terms from the same list (like the Terms on ERP software's vendor
  record): a new bill's due date comes from them (still editable on the
  draft), and repeating bills and copy to bill use them. See examples
  SPT1-SPT5 (not yet approved by the owner).
- **Customer statements** (Contacts; CST1-CST5, not yet approved): an
  activity statement for a date range (opening balance, invoices, credit
  notes, payments, refunds and their voids, closing balance) or an
  outstanding statement as at a date, both aged by due date at the foot; a
  parent customer can include its sub-customers. Printed or saved as PDF
  with the browser's print, or emailed as a PDF (below).
