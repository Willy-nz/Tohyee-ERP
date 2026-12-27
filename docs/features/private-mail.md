# Features: My mail

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **My mail: a private copy of an Owner's own mail** (user menu › My mail; 250, PM1-PM31, tenant migrations 0168, 0169, 0180 and 0352, not yet reviewed; not tried with a real mailbox): an Owner of any
  organisation keeps a copy of their own Gmail or Microsoft mail, from the
  folders or labels they tick on the farm calendar's one connection and
  folder choice (nothing until they tick one; drafts, spam and trash only
  if ticked, and never for the farm calendar), read-only,
  back to the read-back date. A first copy that resumes, with progress,
  dates covered, last sync and errors; then a sync every 15 minutes, with
  emails moved out of the ticked folders dropped and moved in copied;
  emails deleted in the mailbox are kept, marked (an archive).
  Search (whole words, from: and to), conversations, and attachments to
  download (files over 20 MB keep their name only). Only that Owner can
  read it, through one access layer: everyone else, admins, other Owners,
  accountants, server admins and app keys included, gets "not found", and
  ownership never moves. Encrypted in the database with a key of its own,
  wrapped with the server's key; docs/PRIVATE-MAIL.md says what that does
  and doesn't protect against. Off, Disconnect (keeps the history) and
  Delete imported history are separate. Since PM15-PM19 (tenant migration 0169): the Owner can let their own Look only AI
  keys search and read it over MCP (search_my_mail, read_my_mail), citing
  each email; no other key is offered the tools. Since PM20-PM29
  (tenant migration 0180): **File…** on an attachment
  files a copy into the bills inbox, a soil test, pasture reading or
  fertiliser application import, or an existing record's files, after a
  preview of exactly what others will see and what stays private (each
  feature's own import preview and checks; refused if anything changed
  since). Filed copies say "filed from a private email" and carry nothing of
  the email. Rules (sender or @domain and/or a file name pattern) put
  matches in **To file** for the Owner to confirm one by one. Not yet:
  making the bill while filing, choosing import columns from My mail, rules
  that file without asking.
- **Zips in My mail** (PM17c): `read_my_mail_attachment` lists the files
  in a zipped attachment and reads one of them (`file`), the same way as
  any other attachment.
- **Big PDFs in My mail, a part at a time**: `read_my_mail_attachment`
  reads a PDF of any size as its words (`as: "text"`, page by page, in
  parts) or a few pages at a time as a smaller PDF (`pages: "2-5"`). A
  whole file is now sent only up to 2 MB, because an AI app's connection
  stalled on files of about 4 MB.
