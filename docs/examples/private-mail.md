# Worked examples: My mail

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

## My mail: an Owner's private copy of their own mail (PM1-PM30; built by Claude 20 Oct 2026 from, Claude's rules, not yet reviewed)

Not accounting: a private store of an Owner's own email, for them and
their own AI. other accounting and ERP software keep nothing like it, so the rules are
Claude's, following  as changed (The owner's mailbox also holds her another company's directorship mail, which must not come into Tohyee at all, not even privately, and the folder choice is to be set in one place).
; how it's protected is in `docs/PRIVATE-MAIL.md`.
Made-up organisation: Kōwhai Dairies, with the owner and Ana (Owners), Mere
(admin), Sam (bookkeeper, the accountant), Rob (report viewer) and Sid (a
server admin who's also an admin there). The owner's Gmail has the Inbox, her
labels **Farm**, **Farm/LIC** and **Directorships**, and Gmail's Sent,
Drafts, Spam and Trash. Nothing here has been tried with a real mailbox.

- **PM1 Turning it on.** the owner opens **My mail** from her user menu (only
  Owners see it) and connects her Gmail, reading back 365 days. It's the
  farm calendar's sign-in (read-only, the same sign-in address), and it
  works with Farming off. The mailbox shows "Not reading: tick folders"
  and **Keep a private copy of these emails for me and my AI** is ticked.
  Nothing is read until she ticks a folder: Sync now says so. Mere can't
  start one ("not found").
- **PM2 Only what she ticks.** **Choose folders** lists the Inbox and her
  labels, nested, then, for the private copy only, Sent, Drafts, Spam and
  Trash. She ticks **Farm**: the soil test results, her reply (also in
  Sent) are copied. The board papers in Directorships are never fetched,
  and nor are the spam or a draft labelled Farm: drafts, spam and trash
  are left out unless ticked. Ticking Spam and Drafts as well copies them
  at the next sync.
- **PM3 The first copy.** Nine emails in Farm since 19 Sep, one from 1 Aug
  (before the read-back date, never copied). Gmail is busy partway: four
  are copied and kept, and My mail shows the error. The next sync copies
  the other five; nothing is fetched or kept twice. My mail shows "All 9
  emails copied", "1 Oct 2026 to 9 Oct 2026", the read-back date and when
  it last synced. Each sync copies at most 300 emails and 200 MB of
  attachments, so a big mailbox shows "1,234 of 5,000 emails copied (24%)"
  and carries on every 15 minutes.
- **PM4 What isn't copied** is listed under each mailbox: folders not
  ticked; Gmail's Sent, Drafts, Spam and Trash unless ticked, and archived
  mail with no label; email before the read-back date; all but the newest
  10,000 in a bigger folder (with a warning); attachment files over 20 MB
  and linked Outlook items; pictures and formatting.
- **PM5 Attachments.** A fertiliser quote in Outlook's Inbox › Farm has
  Quote 4471.pdf (kept, downloads as the same file), a meeting invite (a
  linked item: name only, "open it in Outlook") and Plans.zip at 30 MB
  (too big: name and size only). The mailbox shows "3, 2 not kept".
- **PM6 Moves, unticking and deleting in the mailbox.** Unticking
  Directorships deletes at once what was copied only from it (as FC27).
  Her reply taken out of Farm (left only in Sent) is removed at the next
  sync; the board papers labelled Farm as well are copied then (as FC28).
  When she deletes the soil results in Gmail for good, and puts the lime
  recommendation in Trash, the next sync keeps both, shown "Deleted in
  Gmail; kept here", and the mailbox shows "Deleted in the mailbox, kept
  here: 2". Taking the lime recommendation out of Trash clears the mark.
  In Outlook, an email moved to Deleted Items is kept and marked; one moved
  to Board papers (not ticked) is removed. Unticking Farm still deletes
  everything from it, marked or not.
- **PM7 Nobody else.** Ana (an Owner), Mere, Sam, Rob, Sid and someone
  outside the organisation each get "not found" from every route: the
  list, connecting her mailbox's folders, the switch, disconnecting, Sync
  now, Delete imported history, searching, a conversation and an attachment's
  address. Ana's own My mail is empty. An AI key or a farm app key acting
  as the owner is refused too. Nothing readable is in the database: no
  subject, address, word, attachment name or file. The audit trail says
  "copy started" with no details, and a failed sync's log line names only
  the organisation.
- **PM8 Ownership never moves.** Ana makes the owner an admin: The owner can't read
  her copy now and it isn't synced; Ana still sees nothing. The database
  refuses to give the copy or its emails another owner. The owner an Owner
  again: hers again, and the next sync catches up. When Ana removes the owner
  from the organisation, the connection is deleted (as FC15) and the copy
  stays, readable by nobody; added back as an Owner, the owner sees it as
  "Disconnected: not copying", to delete or carry on.
- **PM9 Searching.** Whole words, every one: "paddock twelve" finds the
  results and her reply, newest first; "kowhai" and "KŌWHAI dairies" find
  the results ("Kōwhai" in its text); "p12" finds the attachment's name;
  "from:results@soillab.example" the lab's email and
  "to:results@soillab.example" her reply; "olse" finds nothing (not a
  whole word). Results come 50 at a time with **More**.
- **PM10 Reading.** Opening her reply shows the conversation oldest first:
  who it was from and to, the date, the text, the attachments and **Open
  in your mailbox**.
- **PM11 Downloading.** Soil results P12.pdf downloads as the same file.
  It's always a download, never opened inside Tohyee.
- **PM12 Off and disconnect.** With the switch off, nothing more is copied
  and what was copied stays. Disconnect stops syncing: it deletes the
  sign-in and folder choice (and the farm calendar's items from it) and
  keeps the imported history,
  "Disconnected: not copying". Connecting the same mailbox again carries on
  the same copy: only the email that arrived since is fetched.
- **PM13 Delete imported history** deletes every copied email, attachment
  and search token at once, after a warning that backups made before keep
  it, encrypted, until they age out (about 12 months). The mailbox and its
  connection carry on.
- **PM14 One connection with the farm calendar.** With Farming on, the owner
  connected the mailbox on the farm calendar, reading Farm. My mail shows
  the same mailbox and Farm. She turns the copy on and ticks Sent too: the
  farm calendar's list and mailbox still show only Farm, its check never
  reads Sent (the herd test the owner sent makes no calendar item), and saving
  folders on the farm calendar leaves Sent ticked for the copy. A mailbox
  connected only from My mail isn't on the farm calendar and isn't read
  for it.

- **PM15 Giving her AI the scope.** the owner has two AI keys here: "Claude for
  my mail" (Look only) and "Claude for the books" (Make and post). On My
  mail, Your AI, she ticks "Claude for my mail". The audit trail notes the
  key was allowed, with no details. "Claude for the books" can be ticked
  too (the owner's decision, 1 Dec 2026: an AI reads the farm's emails and
  records what's in them), with a warning beside it that text in an email
  could try to steer a key that can make changes; such a key can't change
  bank details or send money. Until 1 Dec 2026 only Look only keys could.
- **PM16 Nobody else's key.** the owner can't tick Ana's key, Ana (an Owner)
  can't tick the owner's, and Mere (an admin) gets "not found" for the list.
- **PM17 Asking her AI.** the owner's AI calls search_my_mail with "olsen
  paddock" and gets the soil test email with "Email "Soil test results
  paddock twelve" from Soil Lab <results@soillab.example>, 2026-10-10 (My
  mail message 1)", then read_my_mail gives its text, "The Olsen P for
  paddock twelve is 32." The directorship email was never copied, so
  there's nothing of it to find. Her Make and post key, Ana's key and
  Mere's key aren't offered the tools ("Unknown tool"). When Ana gives her
  own key the scope, it finds only Ana's own mail (none), and the owner's email
  is "not found".
- **PM17a Reading an attachment** (built by Claude 3 Dec 2026 when the
  owner asked for herd test files to be read from email; not yet
  reviewed). The herd test email has three attachments. read_my_mail lists
  each with an attachmentId, and read_my_mail_attachment gives "Herd test
  14 Oct.csv" as its text (two cows: 101 with 22.4 L and 102 with 18.0 L),
  the PDF summary as the file itself, and says the made-up .zip can't be
  opened. Excel workbooks come as text, sheet by sheet; PDFs and pictures
  over 5 MB aren't sent. Ana's key gets "not found" for it, and a key
  without the scope has no such tool. The AI is told that farm and
  business records in the mail go into Tohyee through their own tools, as
  the owner chose on 1 Dec 2026, and nothing else of it does.
- **PM17c Opening a zip** (built by Claude 4 Dec 2026 when the owner
  asked for zipped assessment reports to be read; not yet reviewed).
  "Assessment report.zip" holds Report.pdf and notes/Findings.csv.
  read_my_mail_attachment on the zip lists both files with their sizes;
  with `file: "notes/Findings.csv"` it gives the CSV's text, and with
  `file: "Report.pdf"` the PDF itself, or its words with `as: "text"`
  ("Overall Satisfactory"). A name that isn't in the zip is refused, and
  so is `file` on an attachment that isn't a zip. Nothing is unpacked to
  disk; a zip of more than 200 files, or a file in it over 30 MB, is
  refused.
- **PM18 Stopping.** When the owner is made an admin, her key loses the mail
  tools at once; made an Owner again, it has them again. Taking the tick
  off stops them for good.
- **PM19a Keeping a report with its record** (built by Claude 4 Dec 2026
  when the owner asked for assessment reports to be kept; not yet
  reviewed). "Claude for the books", a key that can make changes, calls
  attach_dairy_assessment_report with the dairy assessment and
  "Report.pdf" inside "Assessment report.zip": the PDF is attached to the
  assessment, marked as filed from private mail. Only the file is copied.
  The same idempotencyKey again adds nothing. A file from a folder in the
  zip keeps only its own name. A Look only key doesn't have the tool.
- **PM19 What it can do.** A Look only key with the scope has no write
  tools, and its mail tools run read-only. "Claude for the books" with the
  scope finds the soil test email and still has its own tools, such as
  create_contact.

### Filing an attachment into shared data (PM20-PM29; built by Claude 21 Oct 2026, Claude's rules, not yet reviewed)

The owner, 13 Oct 2026: "Nothing from email reaches shared data
automatically. The owner files an attachment (for example 'use this as a
soil test for paddock 12'), or sets up a rule they've approved (for example
'attachments from the soil lab'). Before anything is shared, the owner sees
a preview of exactly what will become visible to others. Filed items are
copies; the email itself stays private.". Made-up:
Kōwhai Dairies has Farming on and a farm, Home farm, with paddocks 12 and
14. The owner's copy holds an email from "Rangi at the lab
<rangi@soillab.example>", subject "Confidential results and your mortgage
question", with three attachments: Soil results P12.csv (pH and Olsen P for
samples 12, 14 and 99), Invoice 4471 Rangi.pdf and Board minutes.pdf.

- **PM20 Into the bills inbox.** the owner clicks **File…** on the invoice,
  chooses the bills inbox, renames it Invoice 4471.pdf and types the note
  "Lab invoice for the September tests". **Preview what others will see**
  shows: File "Invoice 4471.pdf (29 bytes)"; Where "The bills inbox,
  waiting for a bill to be made from it"; Added by her; How it arrived
  "Filed from a private email by you (nothing of the email is shared)";
  and her note. Stays private: the email's subject, sender, recipients,
  date and text; its other 2 attachments; the mailbox and folder; and the
  attachment's own name. Nothing is saved until **File it**. Then Sam (the
  bookkeeper) sees the item in the bills inbox, "Filed from a private email
  by the owner", with the note; no sender, subject or date, and none of
  "Rangi", "soillab", "mortgage" anywhere he can see, the audit trail
  included (it says "attachment filed" to the bills inbox).
- **PM21 As soil tests.** She files the CSV as soil tests on Home farm, lab
  "Made-up Labs". The preview is the soil import's own: lines 2 and 3
  (paddocks 12 and 14, 15 Aug 2026, two results each) are added; line 4,
  sample 99, isn't ("There's no current paddock 99 on this farm"); results
  are read from pH and Olsen P (mg/L); each test's source will be
  "Imported from Soil results.csv, filed from a private email"; and the file
  itself isn't shared, only the rows. A note is refused for an import. Sam
  sees the two tests with that source. Filing the same file again is
  refused in the preview ("already imported ... on <date>"), and the board
  minutes PDF can't be imported ("Only CSV or Excel (.xlsx) files can be
  imported. To keep a PDF or picture, attach it to a record instead").
- **PM22 The name.** The filed name is the attachment's own unless she
  types another, which must keep the ending (.pdf), with no slashes.
- **PM23 Onto a record.** She searches contacts for "soil labs", chooses
  Made-up Soil Labs Ltd and files the invoice with the note "Their
  September invoice". Sam sees the file on the contact marked "Filed from a
  private email", the note as an ordinary note, and the history "File
  added: Invoice 4471.pdf (29 bytes), filed from a private email".
- **PM24 Exactly what was previewed.** Changing the note or the name after
  the preview and filing anyway is refused: "What would be filed has
  changed since the preview. Check the preview again before filing." The
  same goes for an import whose rows changed (a paddock added, say).
- **PM25 Only the owner.** Mere (admin) and Sam get "not found" from every
  filing route: the Filing card, a preview, filing, the record search,
  making or deleting a rule, dismissing. Ana, another Owner, gets her own
  empty Filing card and can search records, but can't preview, file or
  touch the owner's rules or To file. An AI key acting as the owner is refused too.
- **PM26 A rule.** the owner adds a rule: from @SoilLab.example, named *.csv,
  to soil tests on Home farm, ticking "Also look at emails already copied".
  The rule shows as "Attachments from anyone at soillab.example named
  *.csv, to Soil tests on Home farm · 1 waiting", and To file lists Soil
  results P12.csv with the email's sender, subject and date (for her eyes
  only). Nothing has been shared. **Preview and file…** shows the same
  preview as PM21; filing it adds the two tests and moves it to Filed
  ("from a rule"). The rule's sender and pattern are encrypted in the
  database. A rule needs a sender or a pattern; "not an address" is
  refused. A new rule without the tick waits for new mail.
- **PM27 After a sync.** With a rule for *.pdf to the bills inbox, a new
  email with Statement.pdf arrives; after the next sync it's in To file and
  not in the bills inbox. **Not this one** takes it off, and later syncs
  don't bring it back.
- **PM28 Copies stay.** After filing the invoice and the soil tests, the owner
  deletes her imported history. The inbox item (with its file) and the two
  soil tests stay; her list of what she filed, her rules and To file go
  with the copy.
- **PM29 Only while an Owner.** Made an admin, the owner can't file (even with a
  preview she'd already seen): "not found". Made an Owner again, she can.

Not included: making the bill itself while filing (the inbox's usual step
does it); choosing the soil or pasture import's columns from My mail (the
import's guess is used; the import page is there for a file that needs
choices); notes with imports; rules that file without asking; attachment files through the AI. Tests:
`tests/integration/private-mail.test.ts` (PM1-PM3, PM5-PM14),
`tests/integration/private-mail-ai.test.ts` (PM15-PM19, PM17a-PM17c, PM19a),
`tests/integration/private-mail-filing.test.ts` (PM20-PM29),
`tests/unit/private-mail.test.ts` (PM3, PM4, PM9, encryption, and that
nothing else names the private tables) and
`tests/unit/private-mail-filing.test.ts` (PM21, PM22, PM26).

### How far back My mail reads (PM30; built by Claude 1 Dec 2026, following common practice, not yet reviewed)

- **PM30 Years, or everything.** When connecting a mailbox on My mail, the
  Owner chooses how far back to copy: the last 3 months, the last year, 2,
  5 or 10 years, or Everything (100 years back). Connected on 19 Oct 2026
  with "The last 10 years", an email from March 2018 in a ticked folder is
  copied, and one from 2015 isn't. With Everything, an email from 2009 is
  copied and the page says it reads back to "Everything". Each ticked
  folder is still copied up to its newest 10,000 emails. The choice is
  made when the mailbox is first connected; connecting it again keeps the
  first choice. The farm calendar still reads back at most 365 days: 400
  is refused there ("Read back between 30 and 365 days.") while My mail
  takes up to 36,500 and refuses 36,501. Test:
  `tests/integration/private-mail.test.ts` (PM30).
- **PM31 Outlook emails that move** (following common practice, not yet
  reviewed; not tried with a real mailbox). An Outlook email's ordinary id
  changes when it's moved, so Tohyee now asks for the one that doesn't.
  Three emails were copied before that. The first is still where it was: its
  fixed id is added. The second was moved to another ticked folder: it's
  recognised by its conversation, time and exact text, and isn't copied
  twice. The third was moved to a folder that isn't ticked: its old id leads
  nowhere, which doesn't prove it was deleted, so it stays, unmarked and
  readable, until the owner deletes it or it turns up in a ticked folder.
  The encryption isn't touched. From then on a move out removes the email
  (PM6), and one Outlook no longer has is marked deleted when two syncs in a
  row, at least 10 minutes apart, say so.
