# Features: Spreading: prepayments and accruals

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Spreading** (Accounting, Month end; SW1-SW25 accepted by the owner
  24 Nov 2026, SW26-SW30 not yet reviewed): one worksheet in place of the spreadsheet
  for costs **paid in advance**, **income in advance**, costs **not billed
  yet** and income **not invoiced yet**. Each kind has one balance sheet
  account, set when an admin turns it on (1200 Prepayments, and Accrued
  income, Income in advance and Accrued expenses, added if missing). A
  bookkeeper adds an item (what, the amount without GST, the income or
  expense account) and how to spread it: evenly by month, by days, all in
  one month, their own amounts, or when it's done. A grid shows a row an
  item and a column a month. **Month end** previews a kind's month and posts
  it as one journal on the month's last day; months go in order, a locked
  month is refused and never moved, and the latest month can be undone with
  the exact reversal. An accrual is marked when its bill or invoice arrives,
  and what it came to over or under goes in that month. Ending early moves
  what's left into one month. Each tab says whether the worksheet matches
  its account in the ledger. **Spread this** (SW15-SW17) on an approved bill
  or invoice puts a line on the worksheet without recoding it: one journal
  on the bill's or invoice's date moves the line's amount without GST to
  Prepayments or Income in advance, the line's tracking goes on each month's
  journal, removing the item before a month has posted reverses the move,
  and the bill or invoice can't be voided while its line is there. The
  same button is on a spend or receive money transaction (**Spread**,
  SW19). A bill, invoice or bank line can instead be marked as the one an
  accrual was waiting for (SW20), which can be undone until its difference
  has posted (SW21). An item added after some of its months have posted has
  those months caught up in the next month to post (SW18). With Sales when
  sent holding in the same Income in advance account, the orders paid and
  not sent yet show as one line and are counted in the check (SW22). **Books
  kept in other software** (SW23, an admin's tick box): the worksheet runs on
  its own, shows what it holds instead of checking this ledger, and each
  month's journal downloads as a CSV file; in either mode the worksheet
  downloads as a file and items can be brought in from one, all or none.
  A tab that's out has **See what's behind it** (SW24): the entries coded
  to its account from outside the worksheet beside what the worksheet
  expects there. An AI key can read the worksheet, preview a month and
  list a bill's lines, and at Make and post add an item, post a month, end
  an item early and mark one done or arrived; undoing a month or an
  arrival and removing an item need Full access and confirm first.
  An item can carry **tracking and custom fields** (SW25): chosen when
  it's added or with Spread this (which starts from the line's own
  tracking), changed later with Tracking on its row for the months not yet
  posted, and put on the income or expense line of each month's journal.
  The journal's own custom fields are filled in on Month end. A required
  tracking category stops a month until the item has one, and the preview
  names the item. A **Suggested** card (SW26-SW28, tenant migration 0309)
  lists what Tohyee noticed: bill, invoice and bank lines whose words say
  they cover more than a month ("1 Dec 2026 to 30 Nov 2027", "annual",
  "12 months"), with the dates it read, and suppliers who billed an
  expense account in each of the last three months and haven't this
  month, with the average. Nothing is added until someone presses Add;
  "Not this one" keeps a suggestion away. AI keys read and dismiss them.
  **Change** on a row (SW29, SW30) moves an item's last day, and on an
  accrual changes the amount still to come; posted months stay as they
  are and what's left is spread again over the months still to come.
