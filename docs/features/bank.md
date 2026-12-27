# Features: Bank reconciliation

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Several logins per bank feed** (BK30-BK37 approved by the owner 8 Oct 2026, tenant migration 0112): Akahu, SimpleFIN, Stripe,
  PayPal and Wise each take any number of named logins (say the owner's ANZ login and Wilfred's BNZ login). Linking lists every login's accounts as
  "login · account", each account syncs with its own login's tokens, a
  login whose tokens are refused says so without affecting the others, new
  tokens carry its accounts on, and removing a login stops only its feeds.
  Stripe, PayPal and Wise allow one link per currency per login.
- **Feed health**:
  - A feed that hasn't tried to sync for 2 days shows "not syncing" on its
    account, and the top bar says how many have stopped. That usually
    means the server was off or its sync job isn't running.
  - "Needs reconnecting" now counts failed SimpleFIN, Stripe, PayPal and
    Wise feeds as well as Akahu's.
  - Other stopped connections (shops, payment checks, statement file and
    bills mailboxes, a member's own mailboxes) each have a line in the top
    bar too, for the people who can put them right (CON1).
  - There's no re-authorisation link: Akahu feeds use tokens an admin
    pastes in.
- **Bank accounts and reconciliation**. Bank and credit card accounts (any
  number, any bank) with a statement balance, the balance in Tohyee and a
  count of lines to reconcile. Statements come in as files (CSV and Excel
  with column mapping that's remembered per account, OFX/QFX/QBO, QIF,
  CAMT.053 and MT940; up to 10 MB) or through an **Akahu bank feed** (NZ),
  which can bring in history from a chosen start date (as far back as Akahu
  and the bank allow) and then syncs in the background, re-reading the last
  30 days so late-settling transactions arrive; lines deleted from any API
  feed stay deleted (BK29); an account Akahu has lost its bank connection to
  shows as failed (BK47). **Automatic
  statement files**: for banks without a feed, each account can read new
  statement files by itself from a folder inside the organisation's bank
  files folder (chosen by a server admin) or from a mailbox folder or Gmail
  label (the admin's own CRM mailbox, or IMAP with an app password), every
  6 hours by default (1-24) or with Check now. Each file is imported as if
  by hand, read again only when it changes; CSV and Excel files must match
  the columns of the last file imported by hand, or they wait (examples BF1-BF13); a check says when files are left for the next one, and which rows it left out for having no date. **SimpleFIN bank feeds** for overseas
  accounts (mostly US banks): the organisation connects its own SimpleFIN
  Bridge account with a setup token, links each account (its currency must
  match, so USD accounts work), chooses the bank's time zone, and transactions
  come in every 6 hours or with Sync now, within the Bridge's 24 requests a
  day (examples SF1-SF10). **Stripe as a bank feed**:
  the organisation's Stripe balance becomes a bank account (e.g. 1050
  Stripe), connected with a read-only restricted key; each charge comes in at
  its full amount, with Stripe's fees and any tax on them as separate lines,
  and refunds, disputes and payouts as Stripe reports them, so charges match
  invoices and payouts reconcile as transfers (examples ST1-ST10). **PayPal as a bank feed**, the same way: the live REST app's client
  ID and secret (stored encrypted; PayPal has no read-only credentials, which
  the screen says), each completed payment with its fee as a separate line,
  refunds, chargebacks, holds, currency conversions and withdrawals as PayPal
  reports them, reading back 30 days and to any payment still pending (examples PP1-PP11). **Wise as a bank
  feed**: each currency balance of the organisation's Wise business account
  (based in NZ, Australia, the US, Canada, Singapore or Malaysia), connected
  with a personal API token stored encrypted, with Wise's fees split onto
  their own lines when Wise's running balance confirms them (examples WI1-WI10). Duplicates are
  skipped; lines that look like a file-and-feed duplicate are flagged. Each
  line is reconciled by matching what's already posted (within 60 days),
  paying invoices or bills, creating spend or receive money (with GST), or a
  transfer between accounts; lines can be excluded, unreconciled and imports
  deleted. A **transfer is suggested** when another of your accounts has an
  unreconciled line for the opposite amount within 2 days, in the same
  currency. Choosing it saves the transfer and reconciles both lines at once
 . **Bank rules** fill in spend or receive money for lines that
  meet their conditions (all or any of: payee, description, reference and
  other text *contains*, *equals* or *starts with*; amount *equals*, *at
  least*, *at most* or *between*), with a chosen contact or the contact named
  like the payee, and one or more lines: fixed amounts first, then the rest
  split by percentages, each with its own account, GST code and tracking
  (examples BR1-BR10). Rules only suggest; nothing posts
  until OK. Each organisation sets up its own Akahu personal app (with its own
  bank logins) and an organisation admin enters its tokens, which are checked
  with Akahu and stored encrypted. See examples BK1-BK16. **Guided Akahu
  setup** (BK38-BK42, tenant migration 0217): from
  the Akahu bank feeds card, one step at a time: connect (tokens checked and
  the login saved), choose accounts (each Akahu account into an existing bank
  or credit card account, or one added on the spot), start date, check, then
  link and run the first sync, showing what each account brought in. Each
  login on the card shows its own status (Needs new tokens, Accounts need
  linking with a **Link bank accounts** button, Ready to sync, Last sync
  failed, Last sync succeeded), when Akahu last accepted its tokens, its
  schedule, its last successful sync, and each linked account's last result
  ("Nothing new" apart from "Not synced yet") and lines brought in.
  Existing links are never replaced. **Personal and mixed-use accounts**
  (MU1-MU14, tenant migration 0221): an admin
  marks a card or account as mixed use or personal in a guided setup. Its
  lines are reviewed (business, private, split, or a refund) instead of
  reconciled; a business part posts spend money and an owner journal, so the
  account's balance in the books stays 0.00 and the personal debt never
  becomes a business liability. GST is claimed only on the business part,
  with the receipt ticked (or, for an AI, evidence). Undo voids on the line's
  date. A personal account's lines come in private. Several lines can be
  marked private at once; an AI with Full access can review (one at a time or
  as a batch) and undo its own reviews. **One-click
  matching** (like the usual OK): a line whose only exact-amount candidate (a
  posted transaction on the account, or an invoice or bill due) isn't wanted
  by another line, or that only a bank rule fits, shows the suggestion
  highlighted with an **OK** button, and **OK all confident matches** does
  them all, each line on its own, reporting what failed and why (examples BK17-BK19, not yet approved by the owner). The **bank reconciliation report**
  (Reporting, and linked from each account) shows, as at a date, the
  statement balance (from the bank's running balances or the feed's
  balance), the balance in Tohyee, statement lines not yet in Tohyee and
  transactions in Tohyee not yet on the statement, with the arithmetic and a
  warning when they don't fully explain the difference; it prints or saves as
  PDF (examples BK20, BK21, not yet approved by the owner). **Bulk coding**
  ("cash coding"): tick several lines to reconcile and give them an account,
  GST code and optionally a contact, description and tracking, for all of
  them or line by line; each becomes its own spend or receive money
  reconciled to its line, exactly as if done one at a time, each in its own
  transaction, and the result says which lines were done and why any weren't
  (examples BK22, BK23, not yet approved by the owner). **Small differences**:
  when matching a line or paying invoices or bills from it and the amounts
  differ slightly (a merchant fee taken off a deposit), the difference can be
  recorded in the same step as an adjustment to a chosen account, with an
  optional GST code: spend or receive money for the difference, reconciled
  with the payment or match so the line ties exactly, while the invoice or
  bill is still paid in full (examples BK24, BK25, not yet approved by the owner).
  **One transaction on several lines**: when the bank shows one posted
  payment or deposit as two or more lines, the lines can be reconciled
  together against it ("Part of one transaction"), each to its part; they
  must add up to it exactly (no adjustment), nothing is posted, and
  unreconciling any of them unreconciles them all. One-click OK never
  suggests one, and the reconciliation report counts only the part on lines
  by its date (examples BK26-BK28, not yet approved by the owner).
  **Unreconcile selected and batches** (examples BB1-BB7): on the Statement lines tab, tick reconciled lines and choose
  "Unreconcile selected…"; a preview shows what will be unreconciled (a
  split's other lines with it; a transfer's other side stays reconciled and
  says so) and which lines are left alone and why (locked period, not
  reconciled). Nothing is posted or voided. The **Batches** tab lists every
  batch on the account (an AI's bulk_reconcile, Unreconcile selected, undos)
  with each line's outcome: done, refused (with why), not started, or
  outcome unknown (the server stopped while doing it). **Resume** carries on
  with the original keys, so nothing is done twice; **Undo batch…** (for an
  AI's batch of reconciliations, after a preview) unreconciles its lines,
  with the other side of a transfer, and voids the spend or receive money
  and transfers it posted on the line's date. Payments stay. Bookkeepers
  and above.
  **Bank coding proposals** (examples BCP1-BCP8): an AI with a "Make drafts" key or above proposes coding for
  unreconciled lines (propose_bank_coding); nothing posts. The **Proposals**
  tab shows each proposal with totals by account and GST, a filter
  (including "Needs a look") and CSV export. Bookkeepers edit, reject or
  approve rows or a selection; approving posts as cash coding does, as a
  batch that can be resumed. Rows whose line changed since are marked stale
  and left alone; lock dates and GST are checked again. An AI can't approve.
  **Foreign-currency bank and card accounts** (following common practice, as the owner decided): every posting keeps the foreign amount, the NZD amount and the
  rate; statement files are imported in the account's currency (a file in
  another currency is refused); each line shows its NZD value at the last
  rate used for that currency (filled in, changeable); spend and receive
  money (zero-rated, exempt or no GST), matching, one-click OK, bulk coding
  and the reconciliation report work in the account's currency with NZD
  beside it; transfers to and from NZD accounts take both amounts, money
  leaving at its carrying value with the difference a realised gain or loss
  (7020); an account with postings from before gets its foreign balance
  entered once as at a date; revaluation uses the stored foreign balance
  (examples FXB1-FXB11, not yet approved by the owner).
