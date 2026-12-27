# Worked examples: Exports and tax codes

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

Tests for some of these examples (the rest are named beside each example):

- `tests/integration/tax-available-on.test.ts` (TAO1-TAO5, TAO7-TAO12)
- `tests/unit/tax-available-on.test.ts`: the tax code pickers and starting
  codes by side (TAO2-TAO4, TAO6, TAO8)

## Exports and the tax code for overseas customers (examples not yet approved by the owner)

Built overnight (1 Oct 2026) at the owner's request ("should be an option and a
flag"), following common practice. ERP software's tax preferences (Setting Tax
Preferences, section_N1813668) have, per nexus, a **Foreign Trade** box
(turning it on adds an export tax code) and a
**Tax Code for Exports**, the default for overseas customers' orders, besides a **Default Tax Code** used when the customer and items have none; its tax lookup works by the customer's shipping address. An ERP software customer can carry its
own tax code, and any line can be changed by hand.

IRD's GST guide (IR375, March 2026, pages 7-8): exported goods, and most
services to non-residents, are **zero-rated, not exempt**: "GST is charged at
0%", the sale goes in Box 5 (total sales) and Box 6 (zero-rated supplies),
and GST on the expenses can still be claimed. **The currency of the invoice
doesn't decide it**: a USD invoice to a New Zealand customer is
standard-rated, and an NZD invoice to an overseas customer can be
zero-rated. So:

- **Contacts have a country** for their billing address and, optionally, for
  their delivery address (blank: the billing country), as ISO 3166-1 codes
  chosen from a list of names. The addresses themselves stay free text.
  Existing and new contacts are in **New Zealand** unless set otherwise. The
  contacts CSV import and export have **Country** and **Delivery country**
  columns (a code like AU or a name like Australia).
- **Settings › Exports** (admins; audited): **Foreign trade**, off for every
  organisation to start with, and the **Tax code for exports**, ZERO to start
  with, which must be an active **zero-rated** code.
- **A contact's own default sales tax code** (optional; an inactive code is
  refused).
- **A new sales line starts with**: the contact's own default sales tax code
  if it has one; else, with Foreign trade on and the delivery country (else
  the billing country) outside New Zealand, the tax code for exports; else
  Tohyee's usual default, exactly as before (the item's sales tax code, the
  account's usual code, or the first active standard-rated code). This is
  on invoices, credit notes, quotes, repeating invoices, a project's invoice
  and a won CRM opportunity's invoice, and on item lines. It's **only a
  starting value**: any line can be changed and saves as chosen, and saved
  documents never change when a contact or the settings change.
- **The flag**: a sales document for a contact outside New Zealand shows
  **Export (Australia)** (the country's name) by the customer, in the editor
  and on the document; with Foreign trade on, a standard-rated line for that
  customer shows a gentle warning, "This customer is overseas; exports are
  usually zero-rated." It never blocks saving: a service consumed in New
  Zealand can be standard-rated. The warning shows only where the lines can
  still be changed: in the editors, and on a draft invoice, credit note or
  quote or a repeating invoice that hasn't ended; not on an approved or
  finalised document (decided 1 Oct 2026; neither ERP software nor other accounting software has
  such a warning, so this is Tohyee's own choice; EX25).
- **GST return**: nothing new. Zero-rated lines were already in Box 5 and
  Box 6, and exempt and no-GST lines in no box (EX11).
- **Purchases**: suppliers have a country and their own default purchase
  tax code (EX16-EX25, below); there's no import tax code (imported goods'
  GST is collected by Customs, and imported services are under the reverse
  charge, neither built).

Setup: invoice basis, GST 15%; tax codes GST (standard, 15%), ZERO (zero
rated), EXEMPT (exempt), NONE (no GST); 1100 Accounts receivable, 2100 GST,
4000 Sales (its usual code GST); an item TOUR whose sales tax code is GST.
Customers, all in NZD unless stated: **Koru Ltd** (New Zealand), **Wombat Pty
Ltd** (Australia), **Paws LLC** (United States), **Tui Traders** (New Zealand,
in USD), **Kiwi Gifts Ltd** (billing New Zealand, delivery Australia),
**Sydney Visitors** (billing Australia, delivery New Zealand), **Harbour
Tours** (Australia, own default sales tax code GST: tours taken in New
Zealand) and **Rata Rentals** (New Zealand, own default EXEMPT: residential
rent). Amounts exclusive of GST.

| ID | What happens | Result |
| --- | --- | --- |
| EX1 | Migration 0048 on an organisation with existing contacts; a new organisation; a contact added with no country | Every existing contact: billing country **NZ** (New Zealand), no delivery country, no default sales tax code. Foreign trade **off**, tax code for exports **ZERO**, for existing and new organisations. The new contact is in **NZ** |
| EX2 | Foreign trade on. A new invoice for Koru Ltd (New Zealand): 1 x 100.00 to 4000 | The line starts with **GST**, as before (the organisation's usual default): GST **15.00**, total **115.00** |
| EX3 | Foreign trade **off**. A new invoice for Wombat Pty Ltd (Australia) | The line starts with **GST**, as before. The invoice shows **Export (Australia)**; no warning (Foreign trade is off) |
| EX4 | An admin turns Foreign trade on. A new invoice for Wombat, 1 Jul 2026: 1 x 500.00 to 4000; another line with the item TOUR | The change is in the history (organisation.settings_updated, foreignTrade true). The line starts with **ZERO**, and stays ZERO when account 4000 (usual code GST) or the item TOUR (sales code GST) is picked. Approved: GST **0.00**, total **500.00**: Dr 1100 500.00 / Cr 4000 500.00 |
| EX5 | Foreign trade on. New invoices for Harbour Tours (Australia, own default GST) and Rata Rentals (New Zealand, own default EXEMPT); setting an inactive code OLD as a contact's default | Harbour Tours' lines start with **GST** (the contact's own code beats the tax code for exports), with the warning (EX12); Rata Rentals' with **EXEMPT** (beating the usual GST). OLD is refused: "Tax code OLD is inactive, so it can't be a contact's default sales tax code." |
| EX6 | Foreign trade on. New invoices for Kiwi Gifts Ltd (billing NZ, delivery Australia) and Sydney Visitors (billing Australia, delivery NZ) | The delivery country decides: Kiwi Gifts' lines start with **ZERO** and show **Export (Australia)**; Sydney Visitors' with **GST**, no export flag |
| EX7 | Foreign trade on. Wombat's line starts ZERO; it's changed by hand to GST, 1 x 200.00, and saved; then the customer is changed to Koru and back | Saves with **GST**: GST **30.00**, total **230.00**. The warning shows but doesn't stop the save. A code chosen by hand stays when the customer changes |
| EX8 | Wombat's draft invoice from EX4 (ZERO) is saved. An admin then turns Foreign trade off, and Wombat's billing country is changed to New Zealand; the draft is approved | The saved draft still has **ZERO** and approves with GST **0.00**, total **500.00**. Only new lines start differently (now **GST**) |
| EX9 | Foreign trade on. An invoice for Tui Traders (New Zealand, in USD): 1 x USD 1,000.00 at **1.60** | The currency doesn't decide the tax: the line starts with **GST**. USD 1,000.00 + GST **150.00** = **1,150.00**; NZD 1,600.00 + GST **240.00** = **1,840.00** (as MC71). No export flag |
| EX10 | Foreign trade on. An invoice for Paws LLC (United States, in NZD): 1 x 800.00 | The line starts with **ZERO**: GST **0.00**, total **800.00** NZD. It shows **Export (United States)** |
| EX11 | Foreign trade on. July 2026, approved: Koru 1 x 100.00 GST (115.00); Wombat 1 x 500.00 ZERO; Paws 1 x 800.00 ZERO; Rata Rentals 1 x 400.00 EXEMPT. The July GST return (invoice basis) | Box 5 **1,415.00** (115.00 + 500.00 + 800.00), Box 6 **1,300.00** (the exports), Box 7 **115.00**, Box 8 **15.00**. The exempt 400.00 is in **no box** (exempt sales are left out; zero-rated ones aren't) |
| EX12 | The flag and warning for Foreign trade on or off, for Wombat, Koru and Sydney Visitors, with lines coded GST, ZERO, EXEMPT or NONE, in the editor | **Export (Australia)** by Wombat whatever the setting; nothing by Koru or Sydney Visitors (delivered in New Zealand). The warning "This customer is overseas; exports are usually zero-rated." only with Foreign trade on, for Wombat, when a line is standard-rated (GST); not for ZERO, EXEMPT or NONE lines. On an approved invoice the flag shows but the warning doesn't (EX25) |
| EX13 | An admin sets the tax code for exports to EXEMPT, GST, NONE, an inactive zero-rated code, then a new zero-rated code EXPORT | EXEMPT is refused: "The tax code for exports must be zero-rated (like ZERO): exports are zero-rated, not exempt, so they count in Box 5 and Box 6 of the GST return. EXEMPT is exempt." GST and NONE likewise, and the inactive code ("…is inactive…"). EXPORT is accepted and audited. The database refuses a non-zero-rated code too |
| EX14 | Countries: a contact's billing country "XX", "Australia" and "au"; a contacts CSV with Country "Australia", "US" and blank, and Delivery country "AU" | "XX" is refused ("Billing country "XX" isn't a country…"); "Australia" and "au" are both **AU**. The import gives **AU**, **US** and **NZ**, and the delivery country **AU**; the export writes the codes back |
| EX15 | Foreign trade on. A won CRM opportunity's invoice for Wombat, for Harbour Tours and for Koru; a credit note, quote, repeating invoice and project invoice for Wombat | The CRM invoices' lines are **ZERO** (Wombat), **GST** (Harbour Tours' own code) and **GST** (Koru). The other documents' new lines start with **ZERO** in their editors, the same rule |

Tests: `tests/integration/exports.test.ts` (EX1-EX11, EX13-EX15) and
`tests/unit/exports.test.ts` (the editors' starting code, the flag and
warning, and countries: EX2-EX7, EX9, EX10, EX12, EX14).

### A supplier's default purchase tax code (examples not yet approved by the owner)

Built overnight (1 Oct 2026) after the owner asked us to settle the open export
questions by checking other ERP and accounting software. **other accounting software**: a contact's "Purchase
defaults" include a tax rate, used for new bill and spend money lines for
that contact. **ERP software**: its per-nexus "Tax Code for Imports" is for
reverse-charge reporting, which isn't in New Zealand's list of ERP software tax
features. IRD's reverse charge on imported services applies only in limited
cases, so Tohyee doesn't guess at it. So, matching the customer's default
sales tax code (EX5):

- **A contact's own default purchase tax code** (optional): any active tax
  code available on purchases (Purchases or Both, TAO7), matched ignoring
  case; an inactive (archived) one is refused, and one that became inactive
  after it was set can be kept but isn't used. The sales and purchase
  defaults are separate and each is used only on its own side.
  Changes are in the contact's history (contact.created, contact.updated).
  It's set in the contact screen for suppliers. Not in the contacts CSV
  import and export (the default sales tax code isn't either).
- **A new purchase line starts with** the contact's default purchase tax
  code if it has an active one, beating the item's purchase tax code and
  the account's usual code; else Tohyee's usual default exactly as before
  (the item's, the account's, or the first active standard-rated code). On
  bills, supplier credit notes, purchase orders, repeating bills and spend
  money (only codes the line can take: a foreign-currency bank line has no
  standard-rated codes). Receive money doesn't use it. Expense claims don't:
  their receipts' suppliers are typed names, not contacts.
- **Only a starting value**: any line can be changed and saves as chosen; a
  code chosen by hand, filled in by a bank rule, or on a saved or copied
  line stays when the supplier changes; saved documents never change when
  the contact's default does.
- Migration 0049 adds it; existing contacts have none, so nothing changes.

Setup as above (1000 bank, 2000 Accounts payable, 2100 GST, 6010 an expense
account whose usual code is GST; an item SERVER whose purchase tax code is
GST). Suppliers, all in NZD: **Cloud Apps Inc** (United States, default
purchase tax code NONE: an overseas software subscription with no New
Zealand GST charged), **Kauri Supplies** (New Zealand, no default) and
**Rata Rentals** (New Zealand, a customer and supplier: default sales tax
code EXEMPT, default purchase tax code GST). Amounts exclusive of GST unless
stated.

| ID | What happens | Result |
| --- | --- | --- |
| EX16 | Migration 0049 on an organisation with existing contacts; a new organisation; Cloud Apps added with default "none" | Existing contacts: **no** default purchase tax code. Cloud Apps' is **NONE**, in the contact.created history. Foreign trade stays **off** for new organisations (decided 1 Oct 2026, as is common's Foreign Trade box is off until ticked) |
| EX17 | A new bill for Cloud Apps: 1 x 50.00 to 6010 | The line starts with **NONE** (not GST): GST **0.00**, total **50.00**. Approved: Dr 6010 50.00 / Cr 2000 50.00 |
| EX18 | A new bill for Kauri Supplies: 1 x 200.00 to 6010 | No default: the line starts with **GST** as before: GST **30.00**, total **230.00** |
| EX19 | On Cloud Apps' bill, account 6010 (usual code GST) and then the item SERVER (purchase code GST) are picked; the supplier is then changed to Kauri Supplies | The line stays **NONE** (the contact's default beats the account's and the item's). Changed to Kauri Supplies, it goes back to the usual **GST** |
| EX20 | On a bill for Cloud Apps, the line is changed by hand to GST (local support charged with GST): 1 x 100.00; the supplier is changed and back | Saves with **GST**: GST **15.00**, total **115.00**. A code chosen by hand stays when the supplier changes |
| EX21 | Cloud Apps' draft bill (1 x 50.00 NONE) is saved; its default is changed to GST; the draft is saved again and approved | The change is in the history (contact.updated, defaultPurchaseTaxCode NONE to GST). The draft keeps **NONE** and approves with GST **0.00**, total **50.00**. Only new lines start with **GST**. Clearing the default (blank) and setting NONE again over the API works |
| EX22 | Setting OLD (inactive), NOPE (no such code) and ZERO as Kauri Supplies' default; a new contact with OLD; Rata Rentals' sales and purchase lines | OLD is refused: "Tax code OLD is inactive, so it can't be a contact's default purchase tax code." (on a new contact too); NOPE: "There's no tax code NOPE."; **ZERO** is accepted (it's available on both; TAO7 refuses a sales-only code). A default that later became inactive can be kept but isn't used. Rata Rentals' sales lines start **EXEMPT**, its purchase lines **GST**; Cloud Apps' sales lines aren't affected by its purchase default |
| EX23 | Spend money to Cloud Apps from 1000: 50.00 inclusive, to 6010 | The line starts with **NONE**: GST **0.00**, total **50.00**: Dr 6010 50.00 / Cr 1000 50.00. On a foreign-currency bank line a standard-rated default (e.g. Rata Rentals' GST) isn't used, as those lines can't take it |
| EX24 | A supplier credit note (1 x 10.00), purchase order (1 x 600.00) and repeating bill (1 x 50.00 a month) for Cloud Apps | Their new lines start with **NONE** in the editors (the same rule) and save it: GST **0.00**, totals **10.00** and **600.00**, and the repeating bill's line **NONE** |
| EX25 | Foreign trade on. Wombat's invoice with a GST line: in the editor, as a draft, then approved | The warning shows in the editor and on the draft, but **not** on the approved invoice; **Export (Australia)** shows on all three (decided 1 Oct 2026) |

Tests: `tests/integration/supplier-tax.test.ts` (EX16-EX18, EX20-EX24) and
`tests/unit/supplier-tax.test.ts` (the purchase editors' starting code and
the warning: EX17-EX23, EX25; EX12 in `tests/unit/exports.test.ts` too).

### A contact's default account and tracking (examples SD1-SD3)

Stage 1 of the add-ons plan (5 Oct 2026). **other accounting software**: a contact's
"Purchase defaults" and "Sales defaults" hold an account, a tax rate and
tracking, used for new bill, spend money, invoice and receive money lines
for that contact. **ERP software**: a vendor's default expense account. So, next
to the default purchase and sales tax codes above:

- **Default purchase account** and **default purchase tracking** (one value
  per category), and **default sales account** and **default sales
  tracking**, all optional. The purchase account can be any active account a
  bill line can use, the sales account any active account an invoice line
  can use. Archived accounts and tracking values can't be chosen; one that's
  archived after it was set is kept but not used. Changes are in the
  contact's history. Not in the contacts CSV import and export (the default
  tax codes aren't either).
- **New lines start with** the defaults for their side: bills, supplier
  credit notes and spend money use the purchase defaults; invoices, sales
  credit notes and receive money use the sales defaults. Choosing the
  contact fills them into lines nobody has filled in yet (on a bill, a line
  with no account; on an invoice, a line with no item, description or
  price), and lines added afterwards start with them. Lines already filled
  in keep their account and tracking, so changing a draft's contact doesn't
  recode it. The GST code still comes from the contact's default tax code,
  or the usual default (TAO6). They're only a starting point: any line can
  be changed.
- **Bulk coding** (BK22) uses them too: a ticked line with no account, for
  all or its own, takes its contact's default account, GST code and tracking
  for its side (money out: purchase, money in: sales), in place of whatever
  GST code and tracking were chosen. When an account is chosen, the chosen
  GST code and tracking are used as now. With no account and no default
  it's refused as now ("Choose an account for this line").
- Bank rules don't use them: a rule's lines say their own account (BR1-BR10).

Setup: as BR1-BR10. Spark has default purchase account 6170, default
purchase tax code GST, and default purchase tracking Department Retail.

- **SD1** On a new bill, choosing Spark fills the empty first line with
  **6170**, **GST** and **Retail**, and an added line starts the same; so
  does a new spend money to Spark. Changing the line to 6120 and Wholesale
  is kept. A new invoice to Spark keeps the usual starting account (Spark
  has no sales defaults). On a draft bill whose line is already coded to
  6120, changing the contact to Spark leaves that line as it was.
- **SD2** Bulk coding the 3 Jun −230.00 SPARK line with no account and no
  contact chosen: the contact named like the payee is Spark, so the line
  takes 6170, GST and Retail: **Dr 6170 200.00 (Retail) / Dr 2100 30.00 /
  Cr 1000 230.00**, adding **230.00** to Box 11 and **30.00** to purchases
  GST. The same with 6120, GST and no tracking chosen for all uses those
  (Dr 6120 200.00 / Dr 2100 30.00 / Cr 1000 230.00, no tracking): the
  chosen account wins.
- **SD3** With 6170 archived, Spark's default account is kept but not used:
  choosing Spark on a new bill leaves the line with no account, and SD2 is
  refused with "Choose an account for this line". Choosing an archived account or tracking value as
  a default is refused, and a viewer can't change a contact (403).

### A tax code's "Available on" (examples not yet approved by the owner)

Built overnight (1 Oct 2026) after the owner asked us to "look into what ERP software
does and do that" (question 5 below). **ERP software**: the tax code record has
an **Available On** field, **Sales Transactions**, **Purchase Transactions**
or **Both**: most codes are for one side only, some for both And a supplier's default code must be available on purchases ("Setting Default Tax
Items on Vendor Records" and "Creating Alternative Tax Codes"). So:

- **Every tax code has "Available on": Sales, Purchases or Both.** Every
  existing code, and the starting NZ codes (GST 15%, Zero rated, Exempt, No
  GST), are **Both**: in New Zealand each applies to sales and purchases
  alike, so nothing changes until an admin chooses otherwise. A code added
  without a choice is Both. Migration 0050 adds it.
- **Admins choose it** when adding a code and can change it on the Tax codes
  screen (in the history as tax.code_created and tax.code_updated). Tax
  codes have no other edits yet, so this is the only change there. It
  **never changes saved documents**.
- **Sales lines** (invoices, credit notes, quotes, repeating invoices,
  receive money, project and CRM invoices) take only **Sales or Both** codes;
  **purchase lines** (bills, supplier credit notes, purchase orders,
  repeating bills, spend money, expense claim receipts) only **Purchases or
  Both**. Manual journals have no tax codes, so there's nothing to check.
  The refusal names the code and the side: "Line 1: tax code PUR is
  available on purchases only, so it can't be used on sales. Choose a tax
  code available on sales." It's checked where a line's code is checked
  today (being active and in effect): when a document is saved or approved,
  so an approved document is never checked again (voiding it works as
  before), but a draft with a code that's no longer available on its side
  can't be saved or approved until the code is changed (ERP software: "unable to
  select"). A repeating invoice or bill whose code is no longer available
  makes nothing on that date and keeps the reason, like any other document
  it can't make.
- **Pickers** in every editor list only the codes available on their side
  (a saved line's own code still shows, as "PUR (purchases only)", so it's
  clear why it will be refused). The starting code of a new line comes only
  from those codes: the first standard-rated one, an account's usual code
  (an account is used on both sides, so its usual code is used only on the
  side it's available on; elsewhere the line keeps its code), an item's
  code, or the contact's.
- **Defaults must match** (ERP software's rule for a vendor's default): a
  contact's **default sales tax code** must be Sales or Both and its
  **default purchase tax code** Purchases or Both (EX5, EX16); an item's
  sales tax code Sales or Both and its purchase tax code Purchases or Both;
  the **tax code for exports** (Settings › Exports) Sales or Both. **Bank
  rules** suggest receive money for money in (Sales or Both), spend money
  for money out (Purchases or Both), and a rule for either needs a Both
  code; cash coding and the reconcile screen list codes by each line's side.
  The database checks these settings too.
- **Changing "Available on" is refused while a setting uses the code on the
  side it would lose**, listing them (a contact's default, the tax code for
  exports, an item, a bank rule). ERP software instead lets a default become one
  that can't be selected; Tohyee refuses, so no setting quietly stops
  working (Tohyee's choice, the safer one). Drafts and repeating templates
  don't stop the change; they're refused when next saved or made.
- **GST return**: nothing new. A line counts by its code's category whatever
  the code's "Available on".

Setup as above: invoice basis, GST 15%; 1000 bank, 1100 Accounts
receivable, 2000 Accounts payable, 2100 GST, 4000 Sales, 6010 an expense
account. **Koru Ltd** (customer), **Kauri Supplies** (supplier) and **Cloud
Apps Inc** (supplier, default purchase tax code NONE, EX17). An admin has
added **PUR** "GST on purchases", standard-rated 15%, **Purchases**, and
**SAL** "GST on sales", standard-rated 15%, **Sales**. Amounts exclusive of
GST unless stated.

| ID | What happens | Result |
| --- | --- | --- |
| TAO1 | Migration 0050 on an organisation with tax codes; a new organisation; a code added without choosing; then an invoice and a bill coded GST | GST, ZERO, EXEMPT and NONE are **Both**, in existing and new organisations, and so is the added code. The invoice (1 x 100.00) has GST **15.00**, total **115.00**, and the bill (1 x 200.00) GST **30.00**, total **230.00**, as before |
| TAO2 | An invoice for Koru: 1 x 100.00 coded PUR; a bill from Kauri Supplies: 1 x 200.00 coded PUR, approved | The invoice is refused: "Line 1: tax code PUR is available on purchases only, so it can't be used on sales. Choose a tax code available on sales." The bill: GST **30.00**, total **230.00**: Dr 6010 200.00, Dr 2100 30.00 / Cr 2000 230.00 |
| TAO3 | SAL on a bill, supplier credit note, purchase order, repeating bill and expense claim receipt; PUR on a credit note, quote and repeating invoice; SAL on an invoice (1 x 100.00); PUR on a supplier credit note (1 x 10.00) | Each wrong-side line is refused the same way ("Receipt 1: tax code SAL is available on sales only, so it can't be used on purchases. …" on the claim). The invoice: GST **15.00**, total **115.00**; the supplier credit note: GST **1.50**, total **11.50** |
| TAO4 | Spend money from 1000 to Kauri Supplies, 115.00 inclusive, coded SAL, then PUR; receive money from Koru, 115.00 inclusive, coded PUR, then SAL | SAL on spend money and PUR on receive money are refused (spend money is purchases, receive money sales). PUR on spend money and SAL on receive money: net **100.00**, GST **15.00**, total **115.00** |
| TAO5 | Adding PUR (Purchases); adding a code with "Available on" "sometimes"; a bookkeeper, then an admin, changes EXEMPT to Sales over the API, and back to Both | PUR's tax.code_created history has availableOn **purchases**. "sometimes" is refused. The bookkeeper is refused (**403**); the admin's change is saved, with tax.code_updated {availableOn: both to sales} |
| TAO6 | Codes GST, ZERO, EXEMPT, NONE (Both), PUR, SAL and OLD (inactive): the editors' pickers and starting codes. Account 6200 Cleaning's usual code is PUR | Sales pickers list **GST, ZERO, EXEMPT, NONE, SAL**; purchase pickers **GST, ZERO, EXEMPT, NONE, PUR**. A sales draft's saved PUR line shows "PUR (purchases only)". With GST archived, new sales lines start **SAL** and purchase lines **PUR**. Picking 6200 on a bill line gives **PUR**; on an invoice line the line keeps its code |
| TAO7 | Koru's default sales tax code PUR; Kauri Supplies' default purchase tax code SAL, then PUR; ZPUR (zero-rated, Purchases) as the tax code for exports; item TOUR with sales tax code PUR, then SAL with purchase tax code PUR | "Tax code PUR is available on purchases only, so it can't be a contact's default sales tax code. Choose a code available on sales." (on a new contact too); SAL likewise as a purchase default; PUR is accepted for Kauri Supplies. "ZPUR is available on purchases only, so it can't be the tax code for exports. Choose a zero-rated code available on sales." TOUR with PUR as its sales code is refused; with SAL and PUR it's saved. The database refuses the wrong-side settings too |
| TAO8 | Bank rules coding to 4000: money out with SAL; money in or out with SAL; money in with SAL; money in or out with GST | Refused: "…so it can't be used on a rule for money out (spend money is purchases)." and "…for money in or out (that needs a code available on both)." Money in with SAL and either way with GST are saved. The database refuses a rule changed to the wrong side |
| TAO9 | Two invoices for Koru on 8 Jul 2026 coded GST: a draft 1 x 100.00, and 1 x 200.00 approved. An admin makes GST **Purchases**; the draft is saved again and approved; the approved one is voided; GST goes back to **Both** and the draft is approved | The draft can't be saved or approved: "Line 1: tax code GST is available on purchases only, so it can't be used on sales. …". The approved invoice is **unchanged** (GST **30.00**, total **230.00**, coded GST) and voids as before. Back on Both, the draft approves: GST **15.00**, total **115.00** |
| TAO10 | Making ZERO (the tax code for exports) Purchases; NONE (Cloud Apps' default purchase code) Sales; PUR (Kauri Supplies' default and TOUR's purchase code) Sales; SAL (TOUR's sales code, a money-in rule) Purchases; ZERO Sales | Refused: "Tax code ZERO can't be made available on purchases only while it's used for sales: the tax code for exports (Settings › Exports). Change those first."; "…NONE … used for purchases: Cloud Apps Inc's default purchase tax code…"; "…PUR …: Kauri Supplies' default purchase tax code; item TOUR's purchase tax code…"; SAL's lists item TOUR and the bank rule. **ZERO to Sales is accepted** (the export code is on the sales side). The database refuses a direct change too |
| TAO11 | A repeating invoice for Koru from 1 Aug 2026, monthly, 1 x 100.00 coded SVC (standard 15%, Both). SVC is made Purchases; the 1 Aug run; SVC back to Both; run again | The first run makes **nothing**; the template keeps "2026-08-01: Line 1: tax code SVC is available on purchases only, so it can't be used on sales. …". The second makes the invoice: GST **15.00**, total **115.00** |
| TAO12 | A new organisation, July 2026, invoice basis: an invoice 1 x 100.00 coded SAL and a bill 1 x 200.00 coded PUR, both approved; the July GST return | Box 5 **115.00**, Box 6 **0.00**, Box 7 **115.00**, Box 8 **15.00**, Box 11 **230.00**, Box 12 **30.00**: exactly as if both were coded GST |

Tests: `tests/integration/tax-available-on.test.ts` (TAO1-TAO5, TAO7-TAO12)
and `tests/unit/tax-available-on.test.ts` (the pickers, starting codes and
refusals: TAO2-TAO4, TAO6, TAO8).

### Not supported yet (refused rather than guessed)

- **Imports**: no import tax code (ERP software's "Tax Code for Imports" is for
  reverse-charge reporting, not in New Zealand's list), no reverse charge on
  imported services (IRD applies it only in limited cases), and no Customs
  GST on imported goods. Put the right code on the line by hand.
- **A default purchase tax code on expense claims, cash coding and bank
  rules**: expense claim receipts name their supplier as text, not a
  contact, and cash coding and bank rules keep the code they're given.
- **Deciding which services to non-residents are zero-rated**: IR375 has
  exceptions (e.g. services to a non-resident who's in New Zealand when they
  receive them). Tohyee only suggests the tax code for exports by country and
  warns; the person entering the line decides.
- **Checking the export evidence** (IRD's time limits for goods to leave New
  Zealand, customs export entries): not recorded.
- **Tax lookup by region** (ERP software's "Enable Tax Lookup on Sales and
  Purchases" by state or province): only the country is used.
- **"Available on" for opening balances**: invoices and bills brought in
  when converting existing books (IM13, IM17-IM20) record documents raised
  in the old system, so their codes aren't checked against Available on.
  Other tax code changes (renaming, archiving, rates) aren't on the Tax
  codes screen yet.

### Questions for the owner (exports), decided

All decided on 1 Oct 2026 (below).

1. Decided 1 Oct 2026 (following common practice, whose Foreign Trade box is off
   until ticked): Foreign trade stays **off** for every organisation to
   start with, new ones too.
2. Decided 1 Oct 2026 (following common practice, whose tax lookup uses the
   shipping address): the **delivery country beats the billing country**; a
   customer with no delivery country uses the billing country.
3. Decided 1 Oct 2026 (following the usual contact "Purchase defaults" tax
   rate): suppliers get a **default purchase tax code** (EX16-EX24). **No
   import or reverse-charge code**: ERP software's Tax Code for Imports is for
   reverse-charge reporting, which isn't in New Zealand's list, and IRD's
   reverse charge on imported services applies only in limited cases, so
   it's refused rather than guessed.
4. Decided 1 Oct 2026 (neither ERP software nor other accounting software has such a warning, so
   this is Tohyee's choice): the warning shows **only where lines can still
   be changed** (editors and drafts), not on approved documents; the
   Export (country) flag stays everywhere (EX25).
5. Decided 1 Oct 2026 following common practice ("look into what ERP software does and
   do that"): tax codes have ERP software's **Available on** (Sales, Purchases
   or Both), every existing and starting NZ code is Both, sales lines take
   Sales or Both codes and purchase lines Purchases or Both, a contact's
   defaults, items' codes, bank rules and the tax code for exports must be
   on their side, and saved documents never change (TAO1-TAO12). Where
   ERP software lets a default become unusable, Tohyee refuses changing a
   code's Available on while a setting uses it on that side, and lists them.
