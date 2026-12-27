# Features: Exports and tax codes

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Tax codes** as settings. Sales invoices and bills apply them; manual
  journals don't. A new organisation starts with the standard NZ codes
  (GST 15%, Zero rated, Exempt, No GST, from 1 Oct 2010); existing
  organisations with no codes at all were given them by migration 0031.
- **A tax code's "Available on"** (built overnight 1 Oct 2026 following common practice, examples TAO1-TAO12 not yet approved by the owner): **Sales**,
  **Purchases** or **Both**, chosen when a code is added and changed by
  admins on the Tax codes screen (audited). Every existing and starting NZ
  code is Both. Sales lines (invoices, credit notes, quotes, repeating
  invoices, receive money, project and CRM invoices) take only Sales or Both
  codes, purchase lines (bills, supplier credit notes, purchase orders,
  repeating bills, spend money, expense claims) only Purchases or Both,
  checked on save and approval; approved documents are never checked again,
  and a draft with a code no longer on its side is refused until it's
  changed. Editors list only the codes for their side. Contact defaults,
  items' codes, bank rules and the tax code for exports must be on their
  side, and a code's Available on can't change while one of those uses it on
  the side it would lose (the refusal lists them).
- **Exports and the tax code for overseas customers** (built overnight 1 Oct 2026 following common practice, examples EX1-EX15 not yet approved by the owner).
  Contacts have a **billing country** and an optional **delivery country**
  (ISO codes chosen by name; New Zealand unless set; in the contacts CSV
  import and export), and customers an optional **default sales tax code**.
  Settings › Exports (admins, audited): **Foreign trade** (off to start
  with) and the **Tax code for exports** (ZERO to start with; only an active
  zero-rated code, since exports are zero-rated, not exempt, and go in Box 5
  and Box 6). A new sales line (invoices, credit notes, quotes, repeating
  invoices, project and CRM invoices, item lines) starts with the
  customer's own code, else, with Foreign trade on and the customer outside
  New Zealand by delivery (else billing) country, the tax code for exports,
  else the usual default as before. It's only a starting value: lines can be
  changed and saved documents never change. The currency doesn't decide it.
  Sales documents for an overseas customer show **Export (country)**, and
  with Foreign trade on a standard-rated line shows a warning that never
  blocks, only where lines can still be changed (editors and drafts; not on
  approved documents, decided 1 Oct 2026, EX25).
- **A supplier's default purchase tax code** (built overnight 1 Oct 2026 following the usual contact "Purchase defaults", examples EX16-EX25 not yet approved by the owner). Contacts have an optional **default purchase tax code**
  (any active code available on purchases; inactive ones refused; audited), separate from the
  default sales tax code. A new line on a bill, supplier credit note,
  purchase order, repeating bill or spend money starts with it, beating the
  item's and the account's usual code; without one, the usual default as
  before. Only a starting value: lines can be changed and saved documents
  never change. No import or reverse-charge tax code (refused rather than
  guessed).
- **A contact's default account and tracking** (other accounting software's contact "Purchase defaults" and "Sales defaults", examples SD1-SD3). Contacts
  have an optional default purchase account and tracking (bills, supplier
  credit notes, spend money) and default sales account and tracking
  (invoices, sales credit notes, receive money). Choosing the contact fills
  them into lines nobody has filled in yet, and lines added afterwards start
  with them; bulk coding uses them for a line with no account. Archived
  defaults are kept but not used.
