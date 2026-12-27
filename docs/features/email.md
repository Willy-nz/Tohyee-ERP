# Features: Email

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Server email** (Gmail or other SMTP, password encrypted) for security
  alerts and two-step reset links, with a test button.
- **Emailing documents**: invoices, credit
  notes, quotes, purchase orders and customer statements are emailed from
  **each organisation's own email account** (Settings > Email, admins:
  **Microsoft 365 / Outlook (sign in)**, decided with the owner 30 Sep 2026 since
  Microsoft is retiring password SMTP: the organisation registers its own
  Microsoft app once (shared with the CRM's mail sync), an admin clicks
  **Connect Microsoft account** and signs in to the mailbox, which then sends
  for the organisation through Microsoft Graph with the Mail.Send permission,
  showing the connected address, with Disconnect; **Google / Gmail (sign
  in)** (1 Oct 2026), the same for a Gmail or Google Workspace mailbox: the
  organisation's own Google OAuth client (shared with the CRM's mail sync),
  **Connect Google account**, only the gmail.send permission (plus the
  account's address), the message written by the same composer as SMTP and
  sent through the Gmail API (35 MB at most; bigger is refused with a plain
  message), with plain-English errors for access withdrawn, the permission
  unticked, a Workspace admin blocking the app and Gmail's daily limit; the
  settings help explains Google's "unverified app" screen (checked against
  Google's documentation on 1 Oct 2026: gmail.send is a sensitive, not
  restricted, permission; Internal apps for Workspace need no verification;
  for personal Gmail, an External app published In production works
  unverified for up to 100 people, while Testing ends the connection after 7
  days; not yet tried with a real Google app); or **SMTP**: Gmail or
  Google Workspace with an app password, Microsoft 365 with Authenticated
  SMTP, or any SMTP server on port 25, 465, 587 or 2525 at a public
  address (a mail server on the Tohyee server or its local network needs a
  server admin to turn on "Allow local mail relay"); from name, from address, reply-to; the password
  and tokens encrypted with TOHYEE_SECRET_KEY and never sent back to the
  browser; a **Send test email** button). Emails are **HTML** with the
  organisation's **logo** (Settings: PNG or JPEG up to 512 KB, stored in
  the organisation's database so backups have it; embedded in the email,
  never a remote image), the message as paragraphs, a box with the
  document's number, total and due date, and the organisation's contact
  details, plus the plain text for mail clients that want it; templates stay
  plain text with placeholders. The logo is also top left on the PDFs and
  print pages. Each document has an **Email** card
  (bookkeepers and above send; everyone sees the history): To (the contact's
  email and its primary person's), Cc, subject and message from the
  organisation's **templates** (editable in Settings > Email, with
  {contact}, {number}, {total}, {amount due}, {due date}, {organisation} and
  so on), and the PDF's name. The PDF is written on the server with the
  same figures as the print page (pdf-lib, pure JavaScript, so it works on
  the Windows install). Sending is a background job: an email is **Sent**
  only when the SMTP server accepted it (its message id is kept); a busy or
  unreachable server is tried again after 1, 5 and 30 minutes; a wrong
  password or refused address fails straight away with the reason in plain
  English, and **Send again** is offered. Each email is recorded in the
  document's history (the contact's for statements) with who asked, when
  and to whom. Only approved invoices and credit notes, finalised quotes and
  approved purchase orders can be emailed. **Statements** go to one customer,
  or to **every customer with a balance** (a preview shows who gets one and
  at which address, and who is skipped for having no email address; then a
  result per customer). Limits: 100 emails an hour and 500 a day per
  organisation. Addresses are plain `name@domain` only and line breaks are
  taken out of subjects, so nothing typed can add a header; the only
  attachment is the document's own PDF; internal notes are never included.
  Not built: attachments over 3 MB through Microsoft
  (Graph's upload sessions), and tracking whether the email was opened
  (never: no tracking pixels).
- **Settings › Email, step by step**: Account and Templates are separate tabs. Setting up the
  account is a guided setup like the shop's (provider, app details or
  server, sign in or account, test email, done), each step saving only when
  its own action works, with a badge on the step that needs a Microsoft 365
  or Google admin. Once set up, it's one summary line ("Sending as … via
  Microsoft 365 · Connected") with Send test email, Change and Disconnect
  (asks first). Templates are a list with each subject on one line; each
  opens on its own page with placeholder buttons that insert at the cursor,
  a preview with made-up values, and Reset to Tohyee's template.
