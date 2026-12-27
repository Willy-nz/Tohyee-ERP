# Features: The look, menus, search and Home

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **The look (2026 redesign, 4 Oct 2026):** a simpler top bar where each menu opens a short grouped panel, one **apps launcher** button (Accounting, CRM, Analytics), one **+ New** button for every "New …" action, a **search / command palette (Ctrl+K)** for any screen, an **AI** item, a **notices bell** for non-blocking warnings, light and dark themes that follow the computer (switch in the user menu), the Inter font with tabular figures, and a short fade between pages. Reports and printed documents stay on white paper.
- **Menus**: Home, Sales, Purchases, Banking, Payroll, Reports, Accounting,
  Tax and Settings across the top (Contacts under Sales/Purchases), each opening to its overview, lists and settings; a ☰ menu with
  every page until someone has. **Managed backups**: a
  **Backups** page in Server settings (and a Status card in the server app)
  shows the latest backup and its age, when the newest files were last read
  back and checked again (weekly, or **Check backups now**), off-site as
  **not verified** (Tohyee can't see OneDrive uploads; the server app warns
  when OneDrive isn't running), the space used and free, and what needs
  attention or isn't proven, with no "safe" badge. Each file's SHA-256 is
  recorded; a file changed, replaced or deleted afterwards fails the check.
  Damaged files are never counted towards or deleted by pruning; a missing
  folder or a disk that's clearly too full fails the backup at once with a
  message saying what to do, keeping the older backups. **The recovery kit**
 : backups are encrypted with a recovery key of their own
  (format 2), kept apart from the server's live secrets; the kit is that
  key alone, as a recovery code or a passphrase-protected recovery file
  (optional random name, said to be a convenience only), got with the
  password again and checked by giving it back, per key version. A new
  recovery key can be made; older backups keep opening and the status says
  which earlier kit to keep until when. The recovery kit is the only way in:
  the older backup key and the first backup format were removed before anyone
  used Tohyee. **Restore on this computer**: a
  wizard finds backups in any folder (OneDrive, a USB drive), takes the
  recovery code or file, checks the whole backup and its version first,
  restores as a new organisation (keeping its ID on a replacement
  computer), re-encrypts stored secrets for this computer, and starts the
  copy with its automatic jobs paused until a server admin turns them on.
  **Recover people** brings users, passwords, two-step sign-in and
  memberships back from a server backup with their own IDs, so private
  mail stays its owner's, with their Sign in with Google links (a Google account already linked to another login here is reported and left there). **Test a restore** proves the newest backups
  restore, in a scratch database. An interrupted restore is cleaned up.
  Design: `docs/BACKUP-RECOVERY.md`.
- **Menus**: Home, Sales, Purchases, Banking, Payroll, Reports and Accountant
  across the top (Contacts under Sales/Purchases; Tax and Accounting under
  Accountant), each opening to its overview, lists and settings; a ☰ menu with
  the same sections on phones, where line editors stack each line's fields.
  Long columns have grey sub-headings so each group is two to six links, and
  settings live on an **All settings** page of cards (Settings › All settings)
  with the five most used left in the menu. Page titles
  use the interface font and Home has a compact header with no picture
 . Fields in a row line up by their controls, so help
  and error text under one doesn't move the others.
  **Home** is now one page dashboard: four tiles (Cash in bank; Money owed to
  you; Bills to pay with due-this-week; Next GST return), net profit by month,
  a To do card and recent activity. With Farming on, Home is the **farm
  Home** (FH1-FH8): this week on the farm (private to
  you) and Needs checking, stock by class with AI suggestions waiting,
  pasture cover, growth and supplements, fertiliser planned against applied,
  farm working expenses per unit against last season, a small Money card and
  the farm notebook. Each card links to its page, and empty cards are hidden.
  Customise turns cards on and off and orders them, per person, with
  Analytics tiles pinned alongside (up to 10). It also has **Records to
  catch up on** (old farm walks, unmeasured paddocks, missing season
  figures, bank lines to reconcile, stock suggestions and your own calendar
  items to check) and **Cash this season** (month ends from the bank, then the cash flow forecast to the season's end; FH9-FH11). Not
  yet: production and income, FWE against budget and soil tests due.
  **Starting dashboards** (HD1-HD5): sales
  reps and managers start on the CRM Home, farms on the farm Home and
  everyone else on the owner's Home, each with starting cards for their
  kind; your own Customise always wins, and **Go back to the starting
  cards** undoes it. Bills to pay and Needs attention show overdue bills,
  and Home offers Jobs and Sales pipeline tiles. No practice manager
  dashboard.
- **Pinned Analytics tiles**. "Pin to page" on a
  dashboard tile puts it on Home, next to or in place of the default tiles
  (still four at most); Customise lists both. A pinned tile shows the saved
  question with the dashboard's own dates (a key figure, a small chart or a
  table's first rows), has a dashed edge and "From <dashboard name>", and
  opens the dashboard. Access is checked every time the page loads: report
  viewers can only pin dashboards shared with them, and a pin from a deleted
  or unshared dashboard or tile drops off, as all pins do while Analytics is
  off.
- **Keyboard entry**. Date fields in invoices, bills,
  journals, quotes, orders, credit notes, payments, expense claims and bank
  pages take dates typed day first or in shorthand:
  - 14/10/2026, 14/10, 1410, 141026
  - "t" for today
  - +14 or -3 days, +2w
  - +20m for the 20th of the following month
  A due date counts from its document's date. The calendar button still
  opens the browser's date picker. **Ctrl/Cmd+Enter** clicks the form's
  main button (Save, or Post on a journal). **Enter** in a line table moves
  to the next field instead of saving the form.
- **Search everything**. Ctrl K finds records as well as
  pages: contacts, invoices, bills, credit notes, quotes and orders, payments,
  bank lines, journals, items, accounts, fixed assets and CRM records. Search
  by name, number, reference, amount or date, narrow it with chips or "inv",
  "bill" and "c:" prefixes, and see your recently opened records when the box
  is empty.
- **Shorter help text with an (i) for more**.
  Long help paragraphs on about 70 screens and panels (settings and email
  setup, banking, invoices and bills, inventory, tax and payroll, farm,
  analytics, CRM, my mail and the AI page) now show a short line, with a
  small (i) button beside it that opens the rest. It opens by tap, click,
  Enter or Space, closes with Escape or a tap elsewhere, stays on screen on
  a phone, and printing shows the full text. Warnings, things that can't be
  undone and who-can-see-this notices still show in full.
