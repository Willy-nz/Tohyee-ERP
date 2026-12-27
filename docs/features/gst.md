# Features: GST

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **GST audit report** (Tax; GA1-GA4, not yet approved): for a GST period
  on the organisation's basis, or a filed return as filed, every document
  behind Box 5, 6 and 11, the Box 9 and 13 adjustments and the lines left
  out, grouped from the GST return's own lines so each list adds up to its
  box to the cent. Each of these five reports has "Print or save as PDF".
- **Not registered for GST** (NR1-NR8): Settings › GST has **Registered for GST** with optional
  "Registered from" and "Registration ended" dates. On a date the
  organisation isn't registered, only No GST codes can be used on sales,
  purchases, expense claims and bank lines, items don't add their GST code,
  new documents start with No GST amounts, documents print as **Invoice**,
  and the Shopify and WooCommerce postings leave GST out. While not
  registered the GST return and GST audit leave the menus, and period close
  shows the GST check as not applicable. The last return before
  deregistering lists the fixed assets still held as a reminder. Approved
  documents never change; dates that would leave GST in the books outside
  the registration are refused.
- **Confirmed GST registration** (GSR1-GSR10, following common practice, not yet reviewed): a new
  organisation is created with an answer to "Is it registered for GST?"
  (yes, no, or not sure yet: no GST until confirmed). Settings › GST asks
  until someone confirms, and records who and when. While unconfirmed but
  set as registered, Shopify and WooCommerce orders wait and the AI can't
  choose GST codes on bank lines; the store setup only suggests 15% → GST
  for a confirmed registration. Changing registration lists the months
  with entries it reaches and needs the person to say they'll correct
  them; nothing posted is rewritten. MCP's `get_organisation` reports the
  same status. AI bank coding needs `gstEvidence` for registered
  organisations; `supplier_registered` (GSR10a, tenant migration 0334)
  lets the AI claim GST on its own judgement that the supplier charges
  it, except on mixed-use and personal accounts.
- **GST basis** setting (invoice, payments or hybrid), used by the GST
  return.
- **GST filing frequency** setting (monthly, two-monthly ending in odd or
  even months, or six-monthly ending in a chosen pair of months), like
  ERP software's tax periods: the GST return opens on the next period, and Home
  and the period close use it (GP1-GP6, not yet approved by the owner).
- **GST return** (NZ GST101A, boxes 5-15) on the invoice, payments or hybrid
  basis, for 1, 2 or 6 whole calendar months, under Reports. For a period
  with no GST registration it says so instead of showing boxes of zeros
  (it isn't a nil return, and it can't be marked as filed); a period the
  registration starts or ends in, or one whose registration isn't
  confirmed, shows a warning. The AI's gst_return says the same
  (`registration`, `notRegistered`, GSR11-GSR14). Worked out from
  sales invoices, sales credit notes, bills, supplier credit notes and spend
  or receive money. On the invoice basis each document counts on its own
  date when approved and the other way on its void date; on the payments
  basis it counts when paid, credited or refunded, each line in proportion;
  the hybrid basis counts sales the invoice way and purchases the payments
  way; spend and receive money count on their date on every basis (examples
  G1-G22). Drafts, manual journals, stock movements and FX revaluations
  never count. After a change of basis the next return suggests IRD's IR546
  adjustment for debtors and creditors, added with one click. Changing to the
  payments basis is refused while foreign-currency sales are open (MC84). Lines go into boxes by their tax code's category
  (standard, zero rated, exempt, out of scope), and every box can be opened
  to see its lines. GST on transactions is shown next to Box 8 and Box 12 for
  information (the difference is rounding). Box 9 and Box 13 adjustments are
  entered with a description. "Mark as filed" (admins) stores the period,
  basis, adjustments, every box and the counted lines, and is idempotent;
  filed returns can't be changed or deleted and can't overlap (the database
  refuses). A period that hasn't ended can't be marked as filed (G8a), and
  one that isn't the filing setting's own period is asked about first
  (G8b). A filed return shows its stored figures and "Changed since
  filed", box by box, if documents in its period were approved or voided
  afterwards. Standard-rated lines at a rate other than 15% are refused. See
  examples G1-G9.
- **GST late claims** (examples LG1-LG7, tenant migration 0084), as is common's: anything approved or changed after a return
  was filed but dated in its period is offered in the next return, counted
  in the ordinary boxes unless unticked, with "IRD says ..." notes for
  purchases more than 2 years old and changes over $1,000. Filed returns
  list what later returns claimed for them. An entry dated before a change of
  GST basis and made after it counts once, on the new basis; one Tohyee can't
  be sure of is listed and left out (G23-G25).
- **GST periods with no return** (examples LG8-LG12, tenant migration 0353):
  the GST return and period close list earlier periods with no return in
  Tohyee. Nothing in them is claimed until an admin says each was filed
  outside Tohyee (nothing claimed) or missed (offered as late claims). Every
  answer is kept.
- **Final GST return** (NR9): suggests the GST on money customers still
  owe and suppliers are still owed, only where it hasn't counted yet.
- **Second-hand goods** (examples SHG1-SHG6, tenant migration 0354): a draft
  bill from a seller who isn't registered for GST can be marked, with their
  address; its GST counts when and as it's paid, on every GST basis. Limits
  on buying from associated persons aren't worked out.
