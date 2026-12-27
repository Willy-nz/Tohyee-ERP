# Features: Bills, supplier payments and expense claims

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Repeating bills** (Purchases; RB1-RB12, not yet approved by the owner), like
  other accounting software's repeating bills and made by the same scheduler as repeating
  invoices: a template with a supplier and bill lines (items fill the
  supplier's price; stock items need a Location once locations are in use),
  a supplier invoice number pattern with {date}, {month} or {n} so each
  bill's number is its own, or no pattern, so each bill is a draft without
  a number to complete from the real invoice (RB11), a due date rule (the
  supplier's payment terms, N days after the bill date, N days after the
  end of its month, or day N of the following month), every N weeks or
  months, and each bill saved as a draft or approved. The hourly job and "Run now" make each
  date's bill once, catching up missed dates; a number the supplier already
  has stops the template at that date with the reason. Pause, resume and
  end; a history of the bills made, linked both ways. Nothing is paid
  automatically.
- **Expense claims** (Purchases; EC1-EC12), like
  other accounting software's older expense claims: a member enters the receipts they paid for
  themselves (date, supplier, description, account, tax code, amount
  including GST, optional tracking) and attaches the receipts as files;
  submits the claim; a bookkeeper or admin approves it (not their own,
  unless they're an admin or owner), which posts Dr each expense account
  and GST / Cr **Expense claims payable** (2010, a new system account) on
  the claim date, or declines it back with a reason. Paying it (in full or
  in parts, from a bank account) clears the liability and matches in bank
  reconciliation; payments and unpaid approved claims can be voided (exact
  reversals). Locked periods apply. The GST return counts claims like
  bills (receipts with no tax code are left out). **Mileage** (MI1-MI7): a claim can have mileage lines (date, from, to,
  purpose, kilometres, vehicle type, account, 6120 by default) paid at IRD's
  kilometre rates with no GST: tier 1 for the first 14,000 km of the
  person's mileage per vehicle type in the income year, tier 2 after that,
  with the working shown on the line. **Kilometre rates** (Settings) are per
  income year and vehicle type; Tohyee starts with IRD's 2025-26 rates,
  admins enter later years, and a year an approved claim used can't change.
  Without the line's year's rates, the latest are used and the line says so.
  An admin can choose a draft line's tier. Batch payments and a submit-only
  role aren't built.
- **Bills** from suppliers in the base currency (or the supplier's currency, MC10): drafts that can be edited and
  deleted, with the supplier's invoice number (a supplier can't have two bills
  that aren't voided with the same number, ignoring case and spaces; a draft
  can wait for it, approving needs it, B9),
  tax-exclusive, tax-inclusive or no-tax amounts and GST worked out and
  rounded per line as on sales invoices. Approving posts Dr each line's
  account and GST / Cr accounts payable on the bill date, and voiding posts
  the exact reversal on the void date. Period locks apply; approving and
  voiding are idempotent. See examples B1-B8. **Likely duplicates** are
  warned about on the bill (DU1-DU5): the same supplier
  and total within 7 days, or another supplier with the same invoice number
  and total. Approving one asks "Approve anyway?" and the history notes it;
  a connected AI can't approve past a warning.
- **Bills inbox** (Purchases, `/operations/bills/inbox`; BI1-BI8, tenant migration 0097): supplier
  bills and receipts (PDF, JPG, PNG, HEIC) waiting to be entered, uploaded
  several at a time or read from a **mailbox folder or Gmail label** (an
  admin's own CRM mailbox or IMAP, every hour or with Check now, each email
  once, with its sender and subject). **Make bill** opens a new draft with
  the file beside it and attaches it when saved; files that aren't bills are
  removed with a reason. The same file arriving twice says where it went
  before. **The organisation's connected AI** (with a "Make drafts" key) can
  list the inbox, read each file and make the draft bill from it, which a
  person then checks and approves; Tohyee itself reads no documents (no OCR).
- **Supplier payments** against one approved bill at a time: recording a
  payment posts Dr accounts payable / Cr the bank account on the payment date,
  and voiding it posts the exact reversal on the void date. A bill's amount
  due and paid status (unpaid, part paid, paid) are worked out from its active
  payments, and the bill list can show just the bills awaiting payment.
  Overpayments are refused, and a bill with active payments can't be voided.
  Period locks apply; recording and voiding are idempotent. See examples
  SP1-SP8.
- **Payments for several bills** ("Pay bills" under Purchases): the same for
  one payment to a supplier (Dr accounts payable per bill / Cr bank once). The
  amounts must add up to the payment exactly, since supplier overpayments
  aren't built. See examples SMP1-SMP6.
