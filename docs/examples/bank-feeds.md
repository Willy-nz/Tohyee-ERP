# Worked examples: Bank feeds and statement files

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

The feeds follow on from "Bank accounts, statements and reconciliation" in
[bank.md](bank.md), which has its set-up.

"Several bank feed logins per organisation" is part of "Issues #180-, 8 Oct
2026", whose introduction (when the owner approved it, and with what answers)
is in [gst.md](gst.md).

### Bank feeds (Akahu)

Bank feeds come from Akahu (NZ open finance). Each organisation sets up its
own Akahu **personal app** at my.akahu.nz with its own bank logins, and an
organisation admin enters the app's App ID token and user token in Tohyee.
The tokens are checked with Akahu before they're saved, stored encrypted
(with the server's `TOHYEE_SECRET_KEY`) in the organisation's own database,
and never shown again. An admin then links each Akahu account to one of the
organisation's bank or credit card accounts, with a start date for the
history to bring in.

- Syncing reads settled transactions only (pending ones wait until they
  settle) from 30 days before the last line it brought in, but never before
  the start date, so a transaction that settles late under its original date
  still comes in. Lines already there are skipped by Akahu's id,
  and so are lines someone deleted. The first time, it reads from the start date, as far back as
  Akahu and the bank allow. Network calls
  happen outside database transactions; each account's lines are then added
  in one transaction.
- Akahu's amount is signed the same way as statement lines (negative is money
  out). Akahu sends amounts and balances as numbers; each is read exactly
  and must be whole cents (1.005 makes the sync fail with the reason rather
  than being rounded). Its date is converted to the New Zealand date. Particulars, code,
  reference and the merchant name come across when Akahu has them.
- Accounts sync on a schedule (every 6 hours by default, 1-24 per
  organisation) and on demand. A failed sync keeps the error on the account
  and changes nothing. Saving new tokens replaces the old ones and linked
  accounts carry on; removing them stops syncing until tokens are saved
  again.

- **BK15** An Akahu account linked to 1000 with a start date of 1 May 2026
  returns two settled transactions (-46.00 on 21 May, +115.00 on 20 May) and
  one pending: two lines are added with Akahu's ids. Syncing again adds none.
  A +115.00 line on 20 May already imported from a CSV is flagged as a
  possible duplicate of the feed line.
- **BK16** Akahu's balance for the account is kept as the statement balance
  with its date, shown next to the ledger balance.
- **BK29** (for every API feed) An Akahu account linked to
  1000 with a start date of 20 May 2026. The first sync brings in +0.10 on
  4 Jun and +0.20 on 5 Jun, read exactly from Akahu's numbers 0.1 and 0.2; the
  next brings in -46.00 on 20 Jun. The first import is deleted. A -230.00
  card purchase dated 10 Jun then settles late. The next sync reads from 21
  May (30 days before 20 Jun; Akahu is asked from 19 May 00:00 UTC to cover
  the time zone): the 10 Jun line is added, and the deleted 4 and 5 Jun
  lines are not brought back. Lines from files are different: deleting an
  OFX import and importing the file again by hand brings its lines back
  (BK12, BF6).
- **BK47** (following common practice, not yet reviewed) Akahu still answers
  for 1000 but says the account is **inactive**: it has lost its connection
  to the bank. It gives one line that hadn't come in yet, -12.50, and a
  balance of 900.00. The line is saved, the feed shows as failed with
  "Reconnect it at my.akahu.nz", the top bar counts it, and the statement
  balance stays 1,000.00 at its earlier date. Once it's active again the
  next sync takes the 900.00.
- **BK48** (following common practice, not yet reviewed) A balance is dated
  when Akahu got it from the bank, not when Tohyee asked. If Akahu last heard
  from the bank 5 days ago, the feed shows as not syncing although every sync
  worked; at 3 days (a long weekend) it doesn't.

### Automatic statement files: a folder and a mailbox per bank account

Stage 1b, part 1, of the add-ons plan (5 Oct 2026). Most banks have no
API Tohyee can use, but nearly all can email a statement file on a schedule
or save one where Tohyee can read it. Like the OCA bank-statement-import
modules for open-source ERP software, each bank account can have **feeds** that bring in
statement files by themselves, read by the same importers as a file chosen
by hand (CSV, Excel, OFX, QIF, CAMT.053 and MT940, BK1-BK3), with the same
duplicate rules. Akahu stays a feed of its own (BK15, BK16). Nothing is
posted: lines arrive unreconciled, exactly as an import by hand.

- **A folder feed** reads one subfolder of the organisation's **bank files
  folder**. As with Analytics folders, a server admin chooses
  each organisation's bank files folder (server app, command line or web),
  so an organisation can't point Tohyee at other folders on the server. An
  admin of the organisation then links a bank account to one subfolder of it
  (for example `ANZ business`, where the bank's scheduled export or a
  OneDrive sync puts its files). Tohyee only reads: files are never moved,
  changed or deleted.
- **A mailbox feed** reads one mailbox folder or Gmail label, through the
  admin's own mailbox connected in the CRM (Gmail or Microsoft), or IMAP
  with an app password (stored encrypted), the same connections report
  emails use but kept with the feed, so it doesn't
  need Analytics. Statement files attached to the messages there are imported; other
  attachments (PDFs, images) are ignored. Mail is never changed. Tohyee
  doesn't give out email addresses of its own (there's no relay): set a rule
  in the mailbox to file the bank's emails into that folder or label.
- **When:** every feed is checked every 6 hours by default (1 to 24, as the
  Akahu feed), and with **Check now**. Each check takes every file (or
  attachment) it hasn't seen before, oldest first.
- **Seen before** means the same file name with the same contents (SHA-256)
  in that feed, or the same message and attachment name in that mailbox. A
  bank that overwrites one file (`statement.csv`) every day is read again
  whenever its contents change, and the duplicate rules (BK2) keep lines
  already on the account out, so only new lines are added.
- **CSV and Excel files are read with the account's saved column layout**
  (BK1), so the first file of a kind has to be imported by hand once. A file
  whose columns don't match the saved layout is **not imported**: it's
  listed as "Columns don't match the last file imported by hand" and tried
  again only if it changes. (A file chosen by hand works out a fresh
  layout; an automatic one doesn't guess.)
- A file that can't be read (empty, too large, an old .xls, rows that don't
  read) is listed with the reason and tried again only if it changes. A
  file with **no new lines** is recorded as seen, adds no import, and shows
  "0 new lines".
- Each file that adds lines is an **import** like one by hand, marked with
  its feed and file name, so it can be deleted (BK12) as now. Deleting it
  doesn't make the feed bring it back: the file is still seen.
- A file in a currency other than the account's is refused (FXB10). Files
  don't say which account they're for (Tohyee doesn't store bank account
  numbers), so linking the right subfolder or label is up to the admin.
- Admins set up and change feeds; anyone who can see the account sees each
  feed's last check (time, files read, lines added, problems). Changes are in
  the audit history.

Setup: as BK1 (1000 Business bank account, its column layout saved by the
BK1 import), dates in June 2026. The server admin has chosen `D:\BankFiles\
Koru Co` as the organisation's bank files folder; an admin links 1000 to its
subfolder `ANZ business`.

- **BF1** `anz-2026-06-01.csv` arrives with three lines:

  ```
  Date,Amount,Payee,Particulars,Code,Reference
  01/06/2026,-46.00,Z ENERGY,,,
  01/06/2026,-4.50,CAFE,,,
  01/06/2026,115.00,KORU LTD,INV-0007,,
  ```

  The next check imports it: **3** new unreconciled lines, one import
  marked "Folder feed · anz-2026-06-01.csv". Nothing is posted.
- **BF2** The next day `anz-2026-06-02.csv` holds the 1 Jun lines again plus
  `02/06/2026,-69.00,CALTEX,,,`. The check adds **1** line. A check with no
  new files reads nothing.
- **BF3** The bank overwrites `statement.csv` each day. On 3 Jun it holds the
  02/06 line and `03/06/2026,-11.50,Z ENERGY,,,`; the check adds **1**. On
  4 Jun it's the same file again, unchanged: not read. On 5 Jun it has a
  05/06 line added: read again, **1** added. Two identical lines on one day
  in a file (two `-4.50 CAFE` on 05/06) add **2** the first time and **0**
  after, as BK2.
- **BF4** `anz-export.csv` with the columns `Date,Details,Debit,Credit` (not
  the saved layout) isn't imported: it's listed "Columns don't match the last
  file imported by hand". Importing it once by hand saves the new layout;
  the next file with those columns is read by the feed.
- **BF5** `june.ofx` holds the same three 1 Jun transactions, each with the
  bank's FITID. As in BK3, a line from another kind of file that matches a
  line already on the account on date and amount is **added but flagged
  possible duplicate**: the check adds **3** flagged lines, to be excluded
  or matched (BK12). The same OFX file saved again under another name adds
  **0** (the FITIDs are on the account). An empty file and a `.xls` file are
  listed with "The file is empty." and "Older Excel files (.xls) aren't
  supported…", and tried again only when they change.
- **BF6** Deleting BF2's import removes its 1 line (none reconciled, BK12);
  the next check doesn't bring `anz-2026-06-02.csv` back. Its lines come back
  by importing the file by hand.
- **BF7** (mailbox) An admin links 1000 to the label `Bank/ANZ` of the CRM
  Gmail mailbox. A message there has `anz-2026-06-06.csv` (one new line,
  `06/06/2026,-230.00,KAURI SUPPLIES,,,`) and `statement.pdf`. The check
  imports the CSV (**1** line, marked "Mailbox feed · anz-2026-06-06.csv")
  and ignores the PDF. Checking again reads nothing new. A forwarded copy
  of the same message (a new message, the same file) adds **0** lines (BK2).
- **BF8** A check that fails (the folder can't be read, or the mailbox's
  sign-in has expired) adds nothing, keeps the files for next time, and
  shows the reason on the account; the next check after it's fixed reads
  them.
- **BF9** Only admins can link, change or remove a feed; a bookkeeper can
  press Check now; viewers see the last check. A subfolder outside the bank
  files folder (`..\Other Co`) is refused. With no bank files folder chosen
  by a server admin, folder feeds can't be set up and the page says to ask
  them.
- **BF10** Removing a feed keeps every import it made and what's been seen,
  so linking the same subfolder again doesn't import old files twice.
- **BF11** (following common practice, not yet reviewed) An IMAP mailbox
  gives the same kinds of file as a Gmail one. A message in its Inbox has
  `K-200.pdf` and `june.ofx` with two lines (-46.00 Z ENERGY, 115.00 KORU
  LTD): the check imports **2** lines and ignores the PDF. Before this only
  spreadsheet and text files were seen there, and the message was marked
  read. After the update (tenant migration 0350) each IMAP message that gave
  no lines is read once more; one that did, and every Gmail and Microsoft
  message, isn't. A line already in the account is still recognised (BK2).
- **BF12** (following common practice, not yet reviewed) A folder has 202
  dated files nobody moves away. A check reads at most **200** new files,
  oldest first, and says "2 more files wait for the next check", which reads
  them. Files already read are passed over first, so the 203rd is read as
  soon as it arrives.
- **BF13** (following common practice, not yet reviewed) `missing-date.csv`
  has `02/07/2026,-5.00,PARKING`, then `,-46.00,Z ENERGY` with no date, then
  `Total,-51.00`. The 5.00 line is added. The total is passed over, as the
  whole of a cell says it's a total or a balance. The 46.00 can't be added
  without a date, so the file's result and the preview by hand both say "1
  row has an amount but no date, so it was left out (row 3: -46.00 Z
  ENERGY)", and the feed says a row was left out.

**Questions for the owner (automatic statement files), decided**:
1. Every 6 hours by default, 1 to 24 as Akahu: **yes**.
2. CSV and Excel files with different columns wait for a person (BF4);
   Tohyee doesn't guess: **yes**.
3. A server admin chooses each organisation's bank files folder, as for
   Analytics, and organisation admins pick subfolders of it (BF9): **yes**
  .

Tests: `tests/integration/bank-file-feeds.test.ts`; BF11:
`tests/integration/imap-bills-and-bank-files.test.ts`. BK47-BK48:
`tests/integration/akahu-lost-connection.test.ts`.

Not supported yet (refused rather than guessed): zipped statement files;
Tohyee's own email addresses (no relay); checking a file's account number
against the bank account; moving or deleting files after reading them.

### SimpleFIN bank feeds

Stage 1b, part 2, of the add-ons plan. SimpleFIN is an open protocol
(simplefin.org/protocol.html). Its **SimpleFIN Bridge** reaches banks through
an aggregator; Actual Budget uses it. The owner won't run a relay, so each
organisation pays for and sets up its **own** Bridge account (US$1.50 a
month or US$15 a year, as the Bridge says on 5 Oct 2026), the way each
organisation has its own Akahu app (BK15). Like Akahu, it's a feed: lines
arrive unreconciled and nothing is posted.

How it works (checked against the protocol page, the Bridge's developer
guide and its public demo on 5 Oct 2026):

- In the Bridge, the organisation connects its banks and makes a **setup
  token**. An admin pastes it into Tohyee once. Tohyee claims it (the token
  works only once) and keeps the **access URL** it gets back, encrypted like
  Akahu's tokens. One SimpleFIN connection per organisation.
- The admin links a SimpleFIN account to a Tohyee bank or credit card
  account with a start date, as BK15. One account can't be linked twice.
- **Currency:** each SimpleFIN account says its currency (ISO code). It must
  be the Tohyee account's currency: the base currency, or the account's own
  currency for a foreign-currency account (FXB10). Unlike Akahu, a USD
  account in a NZD organisation can link to a USD bank account.
- Each transaction has an `id`, a `posted` time, an `amount` (money in is
  positive) and a `description`, and may have a `payee`, a `memo` and
  `pending`. A line gets the description, the payee and the memo (as its
  particulars). **Pending transactions are left out** until they post, as
  BK15. Lines carry `simplefin:<account id>:<transaction id>`, because the
  demo reuses the same transaction id in two accounts.
- **The date:** `posted` is a moment in time, not a date (the demo's are at
  08:00 and 16:00 UTC). A line's date is that moment's date **in the time
  zone chosen when the account is linked**, defaulting to the organisation's
  own (Pacific/Auckland). For a US bank choose its zone (e.g.
  America/Los_Angeles); see question 2.
- **The Bridge's limits:** at most 90 days per request and 24 requests a
  day (its developer guide), with some allowance while setting up. One sync
  asks for every linked account in one request, in 90-day pieces from the
  start date the first time, then from 10 days before the last line (late
  postings are caught, and lines already here are skipped, BK2). Syncs run
  every 6 hours by default (1 to 24, as Akahu) at a minute picked at random
  per organisation, as the guide asks. **Sync now** is refused, saying when
  it can run, once Tohyee has made 20 requests in the last 24 hours, leaving
  room for the schedule.
- The account's `balance` with its `balance-date` is kept as the statement
  balance (BK16).
- Problems the Bridge reports (`errlist`, e.g. a bank that needs signing in
  again) are shown on the connection and on each affected account. Lines
  the Bridge did return are still added.

Setup: as BK1, base currency NZD, 1000 Business bank account and a USD bank
account 1020 (FXB setup). The organisation's Bridge connects "Chase" with
two accounts, `ACT-1` Checking (USD) and `ACT-2` Savings (USD).

- **SF1** An admin pastes a setup token. Tohyee claims it, stores the access
  URL encrypted and lists the two accounts with their names, currencies and
  balances. Pasting the same token again is refused: "This setup token has
  been used. Make a new one in SimpleFIN Bridge." Nothing is posted; the
  audit history says who connected.
- **SF2** Linking `ACT-1` (USD) to 1000 (NZD) is refused: "SimpleFIN says
  this account is in USD; 1000 is in NZD." Linking it to 1020 (USD) with a
  start date of 1 Sep 2026 and the zone America/Los_Angeles works.
- **SF3** The first sync gets, for `ACT-1`:
  `{id "T1", posted 1788336000, amount "-10.00", description "Fishing bait",
  payee "John's Fishin Shack", memo "JOHNS FISHIN SHACK BAIT"}`,
  `{id "T2", posted 1788364800, amount "-130.00", description "Grocery store"}`
  and `{id "T3", amount "-20.00", pending true}`. Two lines are added to
  1020 in USD: -10.00 dated **2 Sep 2026** (01:00 in Los Angeles) and
  -130.00 dated **2 Sep 2026** (09:00 in Los Angeles; it would be 3 Sep in
  Pacific/Auckland). T3 isn't added. Syncing again adds none.
- **SF4** Next day T3 posts as `{id "T3", posted 1788451200, amount
  "-20.00"}`: the sync adds it (3 Sep). A transaction the bank changes after
  it posted (same id, new amount) is not changed: lines are kept as first
  received, as with Akahu (BK15), and the new amount isn't added twice.
- **SF5** A start date of 1 Jan 2026 on 5 Oct 2026 is 277 days back: the
  first sync makes 4 requests (90 + 90 + 90 + 7 days). A bank that has less
  history returns less; Tohyee adds what it gets and says from which date.
- **SF6** The Bridge's balance for `ACT-1`, "25401.15" dated 5 Oct 2026 00:00 UTC, is kept
  as 1020's statement balance (USD 25,401.15) with its date, shown next to
  the balance in Tohyee (FXB7).
- **SF7** A USD CSV for 1020 imported before linking had -10.00 on 2 Sep. The
  feed's -10.00 on 2 Sep is added and flagged as a possible duplicate (BK3,
  BK15), to be excluded or matched.
- **SF8** The response has `errlist: [{code "con.auth", msg "Chase needs you
  to sign in again", conn_id "CON-1"}]`. The connection and 1020 show
  "SimpleFIN: Chase needs you to sign in again (fix it in SimpleFIN
  Bridge)". Lines returned for other connections are added; 1020's last
  sync is marked failed.
- **SF9** An amount with more than 2 decimal places (`"-1.005"`), a missing
  amount or a currency that isn't the account's makes that one transaction
  skipped and listed with the reason; the rest of the sync goes ahead.
- **SF10** Disconnecting deletes the stored access URL and unlinks every
  account. Lines and their reconciliations stay; nothing posted changes.
  Connecting again with a new token and relinking adds no line twice (the
  ids are the same).

Only admins connect, link, unlink and disconnect; bookkeepers press Sync now;
viewers see the last sync, as BK15.

Tests: `tests/integration/bank-simplefin.test.ts`.

**Questions for the owner (SimpleFIN), decided**:
1. Offer SimpleFIN for organisations with US or other overseas accounts; NZ
   banks stay with Akahu (the Bridge's own pages don't list countries, and
   Tohyee hasn't checked which NZ or Australian banks it reaches).
2. A line's date is the `posted` moment's date in a time zone chosen per
   linked account, defaulting to the organisation's (SF3).
3. Lines are kept as first received when the bank changes a posted
   transaction (SF4), as with Akahu.
4. Sync now is refused after 20 requests in 24 hours (the Bridge allows 24).

Not supported (refused rather than guessed): pending transactions,
investment holdings (the demo returns them; they're ignored), custom
currencies (SimpleFIN allows a URL instead of an ISO code), and checking
SimpleFIN account numbers against Tohyee's.

### Stripe as a bank feed

Stage 1b, part 3, of the add-ons plan. Like the usual Stripe feed, an
organisation's **Stripe balance is a bank account in Tohyee** (e.g. 1050
Stripe), and everything that changes the balance arrives as statement lines:
charges, Stripe's fees, refunds, disputes and payouts to the bank. Nothing
is posted. Lines are reconciled as any others: a charge matched to the
invoice it paid (BK4, one-click matching BK17), fees coded with a bank rule,
a payout reconciled as a transfer to the bank account the money landed in.
Taking invoice payments through Stripe (Checkout, payment links) is stage 4,
not this.

How it works (checked against Stripe's API reference on 5 Oct 2026):

- The organisation creates a **restricted API key** in its own Stripe
  dashboard with read access only, and an admin pastes it into Tohyee. It's
  checked with Stripe, then stored encrypted. One Stripe connection per
  organisation. See question 1.
- Stripe keeps a balance per currency. The admin links each balance currency
  to a Tohyee bank account in that currency (usually just NZD to 1050).
- Tohyee reads Stripe's **balance transactions**
  (`GET /v1/balance_transactions`). Each has a gross `amount`, a `fee` and
  its breakdown `fee_details` (types `stripe_fee`, `application_fee`,
  `payment_method_passthrough_fee`, `tax`, `withheld_tax`), a `net`, a
  `currency`, a `type` (`charge`, `refund`, `payout`, `adjustment`,
  `stripe_fee`, ...), a `created` time and a `status` (`pending` or
  `available`). Amounts are in cents (the currency's smallest unit).
- **Each balance transaction becomes one line for its gross amount, plus one
  line for each kind of fee**, so fees can be coded separately, the way other accounting software
  shows them. Lines carry `stripe:<transaction id>` (and `:fee`, `:tax` for
  fee lines). Every balance transaction is brought in, whatever its type, so
  the lines always add up to the change in Stripe's balance.
- **Foreign cards:** Stripe converts the charge into the balance currency
  before it reaches the balance. The line is in the balance currency, and
  its description says the original amount and Stripe's rate.
- **Dates:** a line's date is the `created` time's date in the
  organisation's time zone (question 4). Pending transactions come in when
  created (question 2).
- The statement balance is Stripe's balance for that currency (`GET
  /v1/balance`: available plus pending).
- Syncs run every 6 hours by default (1-24) and with Sync now. Each asks for
  transactions created since a day before the last line; lines already here
  are skipped (BK2).

Setup: base currency NZD, 1000 Business bank account (Akahu feed), a new bank
account 1050 Stripe (NZD), Koru Ltd with INV-0010 for 115.00 due.

- **ST1** An admin pastes a restricted key `rk_live_...` with read access.
  Tohyee checks it with Stripe (it can read the balance), stores it
  encrypted and shows the balance currencies: NZD. A full secret key
  (`sk_live_...`, which can move money) is refused: "Use a restricted key
  with read access only." The audit history says who connected.
- **ST2** Linking the NZD balance to 1000 is allowed (both NZD), but the
  admin links it to 1050. Linking it to a USD account is refused: "Stripe's
  balance is in NZD; 1020 is in USD."
- **ST3** Koru Ltd pays INV-0010 by card on 1 Oct 2026 at 10:15. Stripe's
  balance transaction: `{id "txn_1", type "charge", amount 11500, fee 341,
  fee_details [{type "stripe_fee", amount 341}], net 11159, currency "nzd",
  created 1 Oct 10:15 NZDT, status "pending", description "Payment for
  INV-0010"}`. Two lines on 1050, both 1 Oct: **+115.00** "Payment for
  INV-0010" (`stripe:txn_1`) and **-3.41** "Stripe fees" (`stripe:txn_1:fee`).
  The +115.00 line can be matched to INV-0010 with OK (BK17). Syncing again
  adds none.
- **ST4** A US customer pays USD 50.00. Stripe converts it at 1.70:
  `{id "txn_2", type "charge", amount 8500, fee 305, currency "nzd",
  exchange_rate 1.7}`. Lines: **+85.00** "Charge (USD 50.00 at 1.7)" and
  **-3.05** "Stripe fees". The line is NZD; there's no foreign amount to
  revalue, because Stripe already converted it.
- **ST5** INV-0010 is refunded in full on 3 Oct: `{id "txn_3", type
  "refund", amount -11500, fee 0}`. One line, **-115.00**. Stripe doesn't
  give back the 3.41 fee in this example (it shows `fee 0` on the refund),
  so no fee line.
- **ST6** A customer disputes the txn_2 charge on 6 Oct: `{id "txn_4", type
  "adjustment", reporting_category "dispute", amount -8500, fee 2500}`. Lines:
  **-85.00** "Dispute" and **-25.00** "Stripe fees". If the dispute is won,
  a later `{type "adjustment", reporting_category "dispute_reversal", amount
  8500, fee 0}` adds **+85.00**. Whatever Stripe charges or returns is what
  comes in; Tohyee doesn't work fees out itself.
- **ST7** A charge on 7 Oct whose fee includes tax: `{id "txn_5", type
  "charge", amount 10000, fee 345, fee_details [{type "stripe_fee", amount
  300}, {type "tax", amount 45}]}`. Lines: **+100.00**, **-3.00** "Stripe
  fees" and **-0.45** "Tax on Stripe fees" (`stripe:txn_5:tax`). Tohyee doesn't decide whether that tax is GST you can
  claim: you code the line (Stripe's NZ help says GST applies to "certain"
  Stripe fees and sends a monthly tax invoice for it; see question 3).
- **ST8** Stripe pays out on 8 Oct: `{id "txn_6", type "payout", amount
  -5000, fee 0}`. Line on 1050: **-50.00** "Payout to bank". The Akahu feed
  brings **+50.00** "STRIPE" into 1000 the next day. The two are
  reconciled as one transfer from 1050 to 1000 (BK transfers), so the
  payout isn't counted as income twice.
- **ST9** After ST3-ST8 (the dispute not yet decided), the eleven lines on
  1050 add up to 115.00 - 3.41 + 85.00 - 3.05 - 115.00 - 85.00 - 25.00 +
  100.00 - 3.00 - 0.45 - 50.00 = **15.09**, the change in Stripe's NZD
  balance (each transaction's `net` added up: 111.59 + 81.95 - 115.00 -
  110.00 + 96.55 - 50.00 = 15.09). Stripe's own balance (available plus
  pending) is kept as 1050's statement balance, so the bank reconciliation
  report (BK20) shows any gap.
- **ST10** Disconnecting deletes the stored key. Lines and reconciliations
  stay. Connecting again (a new key) and relinking adds no line twice: the
  ids are Stripe's.

Only admins connect, link, unlink and disconnect; bookkeepers press Sync now;
viewers see the last sync, as BK15.

**Questions for the owner (Stripe), decided**:
1. Only **restricted keys** are accepted; full secret keys (`sk_...`) are
   refused, since they could move money. The exact permission names for
   reading balance transactions haven't been checked with a real account.
2. **Pending** transactions come in when they're created.
3. The **tax part of Stripe's fees** is its own line (ST7) and the GST code
   is left to the person reconciling it.
4. A line's date is the `created` time's date in the **organisation's time
   zone**.

Each link also has a first date to bring in, as Akahu's (BK15).

Tests: `tests/integration/bank-stripe.test.ts`.

Not supported (refused rather than guessed): taking payments (stage 4),
Stripe Connect platform fees paid to you as a platform, Stripe Issuing
cards, and looking up each charge's customer name (one more request per
charge; the description is used instead).

### PayPal as a bank feed

Stage 1b, part 4, of the add-ons plan. As with Stripe (ST1-ST10), an
organisation's **PayPal balance is a bank account in Tohyee** (e.g. 1060
PayPal), and everything that changes it arrives as statement lines:
payments received, PayPal's fees, refunds, chargebacks, currency
conversions and withdrawals to the bank. Nothing is posted. Taking invoice
payments through PayPal is stage 4, not this.

How it works (checked against PayPal's Transaction Search API specification,
`paypal/paypal-rest-api-specifications` on GitHub, and its transaction event
code reference, on 5 Oct 2026):

- The organisation creates a REST app in its own PayPal developer dashboard
  (live, not sandbox), turns on Transaction Search for it, and an admin
  pastes its **client ID and secret** into Tohyee. Tohyee gets a token with
  them (OAuth client credentials), checks it can read the balances
  (`GET /v1/reporting/balances`, scope `reporting/balances/read`), and
  stores the secret encrypted. One PayPal connection per organisation. The
  secret can also send payments through other PayPal APIs; PayPal has no
  read-only key like Stripe's, so this is the only way (see question 1).
- PayPal keeps a balance per currency. The admin links each currency to a
  Tohyee bank account in that currency (usually NZD to 1060; a USD balance
  to a USD account).
- Tohyee reads `GET /v1/reporting/transactions` (scope
  `reporting/search/read`, `fields=all`), at most **31 days per request**
  (PayPal's limit), for each linked currency. PayPal says a transaction can
  take **up to three hours** to appear, and keeps three years.
- Each transaction has a `transaction_id`, a five-character
  `transaction_event_code` (`T0006` checkout payment, `T0007` standard
  payment, `T01xx` fees, `T0200` currency conversion, `T0400` withdrawal to
  a bank, `T1107` refund, `T1201` chargeback, `T15xx` holds), a gross
  `transaction_amount`, a `fee_amount`, a `transaction_status` (`S`
  completed, `P` pending, `D` denied, `V` reversed), a
  `transaction_initiation_date` in **the PayPal account's own time zone**,
  and may have `transaction_subject`, `invoice_id` and the payer's name.
- **Each transaction becomes one line for its gross amount and, when there's
  a fee, one line for it**, as Stripe (ST3). Charged fees are debits and
  refunded fees credits (PayPal's event code reference); the line keeps
  PayPal's sign. Lines carry `paypal:<transaction id>` (and `:fee`). The
  line's payee is the payer's name, its description the subject (or what
  the event code means), its reference the `invoice_id`.
- **Dates:** the date part of `transaction_initiation_date`, as PayPal
  expresses it (the account's own time zone, as on PayPal's statements).
- **Pending and denied** transactions are left out until PayPal completes
  them (question 2). Reversed ones (`V`) are kept: the reversal comes as
  its own transaction.
- The statement balance is PayPal's `total_balance` for that currency.
- Syncs run every 6 hours by default (1-24) and with Sync now, from three
  days before the last line (PayPal's delay), skipping lines already here
  (BK2).

Setup: base currency NZD, 1000 Business bank account (Akahu feed), 1060
PayPal (NZD), 1070 PayPal USD (USD), Koru Ltd with INV-0011 for 115.00 due.

- **PP1** An admin pastes the client ID and secret. Tohyee gets a token,
  reads the balances (NZD 0.00, USD 0.00) and stores the secret encrypted;
  the client ID is shown, the secret never. A wrong secret is refused with
  PayPal's message. A sandbox app's credentials are refused: "Use the live
  app's client ID and secret."
- **PP2** NZD links to 1060 and USD to 1070. Linking NZD to 1070 is refused:
  "PayPal's balance is in NZD; 1070 is in USD."
- **PP3** Koru Ltd pays INV-0011 on 1 Oct 2026:
  `{transaction_id "1AB", transaction_event_code "T0006",
  transaction_initiation_date "2026-10-01T10:15:00+1300",
  transaction_amount {NZD "115.00"}, fee_amount {NZD "-4.12"},
  transaction_status "S", invoice_id "INV-0011", payer "Koru Ltd"}`. Lines
  on 1060, 1 Oct: **+115.00** (payee Koru Ltd, reference INV-0011) and
  **-4.12** "PayPal fees". The +115.00 can be matched to INV-0011 with OK
  (BK17).
- **PP4** A full refund on 3 Oct: `{T1107, transaction_amount "-115.00",
  fee_amount "3.82"}`. Lines: **-115.00** "Refund" and **+3.82** "PayPal
  fees" (PayPal returned part of the fee). Whatever PayPal returns is what
  comes in.
- **PP5** USD 200.00 is converted to NZD on 4 Oct: PayPal gives two
  `T0200` transactions, `-200.00 USD` and `+320.00 NZD`. 1070 gets
  **-200.00** and 1060 **+320.00**, each "Currency conversion". They reconcile as one
  transfer between 1070 and 1060 with both amounts (as FXB transfers).
- **PP6** A chargeback on 6 Oct: `{T1201, "-60.00"}` and PayPal's chargeback
  fee `{T0106, "-20.00"}` as its own transaction. Lines: **-60.00**
  "Chargeback" and **-20.00** "Chargeback fee".
- **PP7** A withdrawal to the bank on 8 Oct: `{T0400, "-100.00"}`. Line on
  1060: **-100.00** "Withdrawal to bank"; the Akahu feed brings **+100.00**
  into 1000; they reconcile as one transfer (as ST8).
- **PP8** An eCheck payment `{T0006, "50.00", status "P"}` isn't brought in.
  When PayPal completes it (`S`), the next sync adds it, dated as PayPal
  dates it. A denied one (`D`) never comes in.
- **PP9** The lines on 1060 after PP3-PP7 (115.00 - 4.12 - 115.00 + 3.82 +
  320.00 - 60.00 - 20.00 - 100.00 = **139.70**) are the change in PayPal's
  NZD balance; PayPal's `total_balance` is kept as the statement balance, so
  the bank reconciliation report (BK20) shows any gap.
- **PP10** Disconnecting deletes the secret. Lines stay. Connecting again and
  relinking adds no line twice: the ids are PayPal's.
- **PP11** (following common practice, not yet reviewed; not proven against
  a real PayPal account) An 80.00 eCheck starts on 10 Oct and is still
  pending at the next sync; by the time it clears, 1060's newest line is
  1 Dec. Each sync reads back 30 days (to 1 Nov), and also to the oldest
  payment it has seen pending, so the 80.00 comes in dated 10 Oct. After
  that the syncs read back 30 days again. One still pending after 180 days
  is let go. PayPal's documents don't say whether its date filter goes by
  when a payment started or when it changed; this covers both, as long as
  PayPal keeps the payment's id when it clears.

Only admins connect, link, unlink and disconnect; bookkeepers press Sync now;
viewers see the last sync, as BK15.

**Questions for the owner (PayPal), decided**:
1. The client secret is accepted although PayPal has no read-only
   credentials: stored encrypted, used only for Transaction Search and
   balances, and the connect screen says so plainly.
2. Pending and denied transactions are left out until PayPal completes them
   (PP8).
3. Holds come in like everything else, so the lines add up to PayPal's
   balance.
4. Lines are dated as PayPal dates them (the PayPal account's own time zone).

Each link also has a first date to bring in, as Akahu's (BK15).

Tests: `tests/integration/bank-paypal.test.ts`.

Not checked with a real PayPal account: the sign PayPal uses on
`fee_amount` (its reference says charged fees are debits), whether
Transaction Search is on by default for a new app, and how the sandbox is
told apart (Tohyee would use PayPal's live API address only).

Not supported (refused rather than guessed): taking payments (stage 4),
PayPal Here card readers' settlement details, and PayPal accounts the
organisation doesn't own (partner access).

### Wise as a bank feed

Stage 1b, part 5, the last of the add-ons plan's bank feeds. Each
currency balance in an organisation's **Wise business account** is a bank
account in Tohyee (e.g. 1080 Wise NZD, 1090 Wise USD), and Wise's balance
statement for it arrives as statement lines: money received, card payments,
transfers out, conversions between currencies, and Wise's fees. Nothing is
posted.

How it works (checked against Wise's API reference and its personal API
token guide, docs.wise.com, on 5 Oct 2026):

- An admin creates a **personal API token** in the organisation's own Wise
  business account (Your account → Connect and manage apps → API tokens)
  and pastes it into Tohyee, which stores it encrypted. Wise lets balance
  statements be read with a personal token only for accounts **based in the
  US, Canada, Australia, New Zealand, Singapore or Malaysia**; elsewhere
  (the EU and UK) it needs signing Tohyee can't do with a personal token, so
  those accounts are refused with Wise's reason. The same token can also
  create and fund transfers (Wise has no read-only token); see question 1.
- Tohyee lists the token's business profile (`GET /profiles`) and its
  currency balances (`GET /profiles/{id}/balances?types=STANDARD`), and the
  admin links each currency to a Tohyee bank account in that currency.
- Tohyee reads each linked balance's statement
  (`GET /profiles/{id}/balance-statements/{balanceId}/statement.json`), at
  most 469 days per request (Wise's limit). Each transaction has a `type`
  (`DEBIT` or `CREDIT`), a `date` (UTC), an `amount` (negative for debits),
  `totalFees`, `details` (its kind: `CARD`, `CONVERSION`, `DEPOSIT`,
  `TRANSFER`, `MONEY_ADDED`, `DIRECT_DEBIT`, `BALANCE_INTEREST`, ...; a
  description; the sender's name and payment reference for money received;
  the merchant for card payments; amounts and rate for conversions), a
  `runningBalance` after it, and Wise's unique `referenceNumber`.
- **Each transaction becomes a line, and its fee its own line** (question 3),
  when Wise's running balance confirms how: if the balance moved by the
  amount, the amount includes the fee, so the line is the amount less the
  fee; if it moved by the amount less the fee, the line is the amount as
  given. Either way the fee line is the fee and the lines add up to what
  Wise took from or added to the balance. Each line keeps Wise's running
  balance. Lines carry
  `wise:<referenceNumber>` (and `:fee`). The payee is the sender's name or
  the merchant, the reference the payment reference.
- **Dates:** the transaction's date in the organisation's time zone
  (question 4).
- The statement balance is Wise's balance for that currency.
- Syncs run every 6 hours by default (1-24) and with Sync now, from three
  days before the last line, skipping lines already here (BK2).

Setup: base currency NZD, 1080 Wise NZD (NZD), 1090 Wise USD (USD); Acme Inc
owes USD 500.00 on INV-0012; Kauri Supplies is owed 400.00 on bill B7.

- **WI1** An admin pastes the token. Tohyee reads the business profile and
  its balances (NZD, USD), stores the token encrypted, and never shows it
  again. A token for an account based outside those six countries is
  refused when the first statement is read, with Wise's message and what it
  means.
- **WI2** NZD links to 1080, USD to 1090; NZD to 1090 is refused: "Wise's
  balance is in NZD; 1090 is in USD."
- **WI3** Acme pays INV-0012 into the USD account details on 1 Oct 2026:
  `{type CREDIT, amount USD 500.00, totalFees 0.00, details {type DEPOSIT,
  senderName "ACME INC", paymentReference "INV-0012"}, referenceNumber
  "DEPOSIT-111"}`. One line on 1090: **+500.00** (USD), payee ACME INC,
  reference INV-0012, matchable to INV-0012 (BK17).
- **WI4** USD 300.00 is converted to NZD on 2 Oct: the USD statement has
  `{DEBIT, amount -300.00, totalFees 2.25, details {CONVERSION, sourceAmount
  USD 300.00, targetAmount NZD 489.12, fee USD 2.25, rate 1.6427}}` and the
  NZD statement `{CREDIT, amount 489.12}`. Lines: 1090 **-297.75** "Converted
  USD to NZD" and **-2.25** "Wise fees"; 1080 **+489.12**. The -297.75 and
  +489.12 reconcile as one transfer with both amounts (FXB transfers); the
  fee is coded to bank fees.
- **WI5** A card payment in NZD on 3 Oct: `{DEBIT, -46.00, details {CARD,
  merchant {name "Z Energy"}}}`. Line on 1080: **-46.00**, payee Z Energy.
- **WI6** A card payment abroad on 4 Oct: AUD 20.00 charged to the NZD
  balance as `{DEBIT, -22.45, totalFees 0.20, exchangeDetails {forAmount AUD
  20.00}}`. Lines: **-22.25** "Card payment (AUD 20.00)" and **-0.20** "Wise
  fees".
- **WI7** Bill B7 is paid by Wise transfer on 6 Oct: `{DEBIT, -404.10,
  totalFees 4.10, details {TRANSFER, description "To Kauri Supplies"}}`.
  Lines: **-400.00** (matchable to B7) and **-4.10** "Wise fees".
- **WI8** If Tohyee can't confirm it (the first transaction it reads has no
  earlier running balance to compare with, or neither way adds up), the
  amount comes in as one line, with no fee line, and the line says "Wise fee
  0.20 not split: Wise's running balance couldn't confirm it", so someone
  checks it against Wise. (Corrected after approval, 5 Oct 2026: as first
  written, WI8 said the lines would still add up to Wise's balance, which
  isn't so if Wise's amount leaves the fee out; the running balance now
  settles both cases.)
- **WI9** After WI3-WI7, 1080's lines are 489.12 - 46.00 - 22.25 - 0.20 -
  400.00 - 4.10 = **16.57** and 1090's 500.00 - 297.75 - 2.25 =
  **200.00**, each the change in that Wise balance, which is kept as the
  statement balance.
- **WI10** Disconnecting deletes the token. Lines stay. Connecting again and
  relinking adds no line twice: Wise's reference numbers are the same.

Only admins connect, link, unlink and disconnect; bookkeepers press Sync now;
viewers see the last sync, as BK15.

**Questions for the owner (Wise), decided**:
1. The personal token is accepted although it isn't read-only: stored
   encrypted, used only to read profiles, balances and statements, and the
   connect screen says so plainly.
2. Only accounts based in the US, Canada, Australia, New Zealand, Singapore
   or Malaysia; others are refused with Wise's reason.
3. Wise's fee is split onto its own line when the running balance confirms
   how (WI4, WI6, WI7), and left in one line with a note when it can't
   (WI8).
4. Lines are dated in the organisation's time zone.

Each link also has a first date to bring in, as Akahu's (BK15).

Tests: `tests/integration/bank-wise.test.ts`.

Not supported (refused rather than guessed): Wise savings ("jars") balances,
Wise accounts based outside the six countries above, and sending or funding
transfers from Tohyee.

### Several bank feed logins per organisation

This goes against an earlier decision. gives each organisation one connection per provider, and
today saving new Akahu tokens replaces the old ones. SimpleFIN, Stripe,
PayPal and Wise each have one connection too. (one feed per
account) would stay.

Setup: Glenmore has two Akahu personal apps: **the owner's ANZ login** and
**Wilfred's BNZ login**. Account 1000 is linked to the owner's ANZ cheque account,
and 1010 to Wilfred's BNZ savings.

- **BK30** Adding Wilfred's BNZ login doesn't replace the owner's: Bank feeds
  lists both, each with its own name, token hint and sync hours. A name is
  required and can't be used twice.
- **BK31** Linking 1010 lists the accounts from both logins, each shown as
  "login name · account name" (for example "Wilfred's BNZ login · BNZ Savings"). The link remembers which login it came from.
- **BK32** Each account syncs with its own login's tokens. Syncing 1000
  never uses Wilfred's tokens.
- **BK33** Akahu refuses Wilfred's tokens (401). 1010 shows "Wilfred's BNZ login
  needs new tokens", and so does that login's row under Bank feeds. 1000
  keeps syncing. Nothing is retried with the owner's tokens.
- **BK34** New tokens saved for Wilfred's BNZ login: 1010 carries on from where
  it stopped (BK29's 30-day re-read covers the gap). If the new tokens can't
  see 1010's Akahu account, 1010 shows "This account isn't in Wilfred's BNZ
  login any more" and stays unlinked from syncing until it's linked again.
- **BK35** Removing Wilfred's BNZ login stops 1010's feed and keeps its lines.
  The owner's login is untouched.
- **BK36** A joint account visible in both logins can still be linked to
  only one Tohyee account. The second link is refused,
  naming the account it's already linked to.
  - **Different ids** (added 14 Oct 2026): if the two logins give the
    joint account different Akahu ids, it's still recognised by the bank
    account number Akahu reports. A 2- or 3-digit NZ suffix (…-00 or …-000)
    counts as the same account. The second link is refused with "Bank
    account 03-0123-0456789-000 is already linked to 1040 Westpac joint
    through Akahu. A joint account only needs linking once." Unlinking the
    first frees the number.
- **BK37** Upgrading: the existing connection becomes a login called
  "Akahu", and every existing link points to it. Nothing needs to be
  entered again.

#### Guided Akahu setup and feed statuses (following common practice, not yet reviewed)

other accounting software's bank feed setup was followed: connect the bank, then
for each account choose an existing bank account or add one, then a start
date. Nothing here posts; lines arrive unreconciled. Made-up tokens and
accounts; tests: `tests/integration/akahu-guided-setup.test.ts`.

Setup: Akahu shares an everyday account (01-0123-0456789-00), a Visa card
$25.50 in credit and a term deposit with no transactions. Tohyee has 1901
Everyday, 2901 Visa card and 1902 Old savings.

- **BK38** Tokens Akahu refuses (401) or a missing permission (403) save
  nothing and say what to check. Good tokens save the login and its "tokens
  accepted" time; with nothing linked the card says **Accounts need
  linking** with **Link bank accounts**. A login sharing no accounts lists
  none and keeps its own status.
- **BK39** Linking Everyday to 1901 and Visa to 2901 from 1 Sep 2026 links
  both or neither. Two Akahu accounts into one Tohyee account, an account
  Akahu no longer shares, or the term deposit (no TRANSACTIONS attribute)
  are refused. Linked, not yet synced: **Ready to sync**.
- **BK40** The first sync brings in 2 lines for each. Each account keeps its
  last successful sync and "2 new lines"; the login says **Last sync
  succeeded**. 2901's statement balance is +25.50: Akahu signs a card
  negative when money is owed, so a card in credit stays positive.
- **BK41** Syncing 1901 again adds nothing ("Nothing new", 2 already here),
  which isn't the same as never synced. One new transaction later comes in
  once. A failed sync shows Akahu's message and keeps the last success; it
  doesn't mark the tokens refused.
- **BK42** Existing links aren't replaced: 1901 can't be linked to the Visa
  while its Everyday feed works ("Stop that feed first"), and Everyday can't
  also go into 1902.

Answered by the owner, 8 Oct 2026: several logins for **every** API feed
(Akahu, SimpleFIN, Stripe, PayPal and Wise), replacing's "one
connection per provider"; Stripe, PayPal and Wise's one-balance-per-currency
rule becomes per login. Approved with the suggestions: every organisation
admin can see and remove each login. As built:

- The first login can be left unnamed and is called after the provider
  ("Akahu"), as an existing connection is (BK37); every other login needs
  its own name.
- Saving new tokens for a login changes that login's tokens in place, so
  its links carry on (BK34); before, saving replaced the connection.
- BK33: the account's message is "Wilfred's BNZ login needs new tokens."
  followed by Akahu's own reason. The scheduled sync skips a login that
  needs new tokens until they're saved.
- BK35: removing a login unlinks its accounts (their Akahu details are
  cleared); before, accounts stayed linked but couldn't sync.
- With several logins, anything that acts on one login (sync now,
  disconnect, linking, new tokens) has to say which; with one login it
  works as before.
- Online payments (Pay now on invoices) use the first Stripe or PayPal
  login connected, and its linked balance; disconnecting another login
  leaves them alone.
- SimpleFIN's daily request limit is still counted for the organisation
  as a whole, across its logins (the safe reading: not checked whether the
  Bridge counts per access URL).
- Not checked: whether one Akahu personal app can hold more than one
  person's logins (Akahu's terms); Tohyee doesn't depend on it.

## Statement files from email whose sender can't be confirmed (SEC1)

Dated 25 Nov 2026. Following common practice, not yet reviewed. Tested in
`tests/integration/bank-file-feeds.test.ts` (BF7).

- **SEC1** Bank account 1000 has a mailbox feed (BF7). An email in its label
  says it's from `statements@bank.example` and has `anz-2026-06-09.csv`
  with one line, a receipt of $500.00. The receiving mail service's check
  of the sender (its Authentication-Results header) didn't pass, or there
  wasn't one. The file isn't read and no statement lines are added. The
  feed's last-check details list the file as not imported and say why, so a
  person can download it and import it by hand if it really is from the
  bank. An email whose sender the mail service confirmed (DMARC passed, or
  a DKIM signature from the sender's own domain passed) is read as before.
