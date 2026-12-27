# Features: CRM

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **CRM** (built in):
  its **own app** at `/crm`, with its own top bar (Home, Contacts, Sales, Tasks, Dashboard, More and Settings, the last ones opening to grouped menus; a ☰ menu on phones), the same
  sign-in, organisations and roles. An **app switcher** (Accounting / CRM)
  beside the Tohyee name in both apps replaces the old CRM menu; it shows
  only while the CRM is on for the organisation, so people without it never
  see it. Old `/operations/crm/...` links redirect to the same pages under
  `/crm`. The CRM's **Home** shows the signed-in person's open opportunities
  (with a total per currency), their tasks due today or overdue, and the
  team's ten most recent calls, meetings and notes (CRM10, not yet approved by the owner), with **Pipeline**, **Conversion** and **Next actions** cards in a
  dashboard frame each person can customise (SD1-SD6), and a card for Shopify: connected stores with their last sync
  and error, or "Connect Shopify" for an admin; CRM › Settings ›
  Integrations opens Settings › Sales platforms. Companies are the contacts, which can now also be **prospects**; **people**
  at each company; **opportunities** with the organisation's own stages
  (starting with New, Screening, Meeting, Proposal, Won and Lost) on a drag-and-drop pipeline board, where a won one makes its draft invoice in
  one click (and makes a prospect a customer); an opportunity for a company
  in another currency is in it, amount and invoice (MC68, MC69), and the
  board totals each currency on its own; **tasks** with due dates and
  assignees; logged **calls, meetings and notes**; and a **timeline** per
  company that also shows its invoices, credit notes, bills and payments.
  People, opportunities, tasks and activities are never deleted (CRM1-CRM9).
- **CRM sales roles and teams**:
  **Sales rep** and **Sales manager** roles use the CRM and nothing else (no
  books, payroll, analytics or settings; anywhere else goes to the CRM, apart
  from their own profile). Everyone in sales sees every company and person
  (one address book) and the company's shared history, but a rep sees only
  the deals and tasks they own or are assigned, their own forecast, and
  activities other than those on someone else's deal; a manager also sees
  their teams'. Sales roles see no invoices, credit notes or payments on a
  company or deal, can't make an invoice or sales order from a won deal, add
  companies as prospects with their contact details only, and can add notes
  and files on a company. **CRM › Teams**: admins and owners make teams (a
  manager and members; one team each). Search finds only a sales person's
  CRM records. Viewers and up see every CRM record as before.
- **CRM leads**: CRM › Leads, for enquiries before
  they're customers: typed in or imported from a
  CSV or Excel file (duplicates of open leads skipped), owned by whoever adds
  them, worked (new, working, unqualified with a reason) and converted into a
  company (a new prospect or an existing one), a person and optionally an
  opportunity, keeping their calls, notes and tasks. Leads show in search,
  scoped like deals for sales roles. Leads also arrive from a **web form**
  on the business's own website (HTML to paste, a hidden trap field and
  limits per sender against spam) and from a **mailbox folder or label**
  (each email once; one from an open lead adds a note to it), unassigned and
  "to review".
  **CRM custom fields** (as is common's): the organisation's own fields
  on companies (contact fields used on prospects), people and
  opportunities, with the same types, required fields, defaults and
  archiving as other custom fields, in named, ordered **sections** per kind
  of record (shown as groups that can be collapsed on the company page and
  the people and opportunity forms; sections only group fields, they don't
  hide them). Fields shown in lists are columns on the Companies and People
  lists and lines on the pipeline cards, and changes are in each record's
  history. Prospects only get the fields an admin turns on for prospects;
  existing customer fields, required or not, stay off them. They need only
  the CRM switch, not Advanced reporting;
  accounting fields still need Advanced reporting, and with it off behave
  as before. A field that's already somewhere can be changed while one of
  its places is switched on, so customer fields can still be changed with
  the CRM off. They never change an amount, account, stage or the invoice
  a won opportunity makes (CRMF1-CRMF12, not yet approved).
  **Record types and page layouts** (CRM software's record types and page
  layouts, ERP software's custom forms): an admin sets up, in CRM › Record
  types, several kinds of company, person and opportunity (like "Standard
  account" and "Funding body"), one the default for each kind. Every record
  has one; existing records got the default, "Standard". Each type's page
  layout says which standard and custom fields show, in which sections and
  order, and which are required or read-only on that type. Required fields
  are checked by the server on every save of a record of that type (even a
  stage move), so a field can be required on one type and not another;
  read-only fields can be changed only by admins and owners. Changing a
  record's type is in its history and needs the new type's required fields
  filled in. Types are archived, never deleted (CRT1-CRT13, not yet approved by the owner).
  **Record page** for companies, people and opportunities (after
  CRM software's Lightning record page): a header with the name, record type
  (changeable by bookkeepers and up) and key fields; a **Details** tab
  showing the layout's sections, which collapse, with a pencil on each
  field the person may change for inline edit (viewers read only); a
  **Related** tab with people, opportunities, invoices, credit notes, tasks
  and notes and files, each with its count and "View all"; and an
  **Activity** panel with "Upcoming & overdue" tasks and planned meetings,
  then past activity grouped by New Zealand month (the timeline), and
  buttons to log a call, a meeting or a note and to add a task. On phones
  the panel goes below the tabs. Not built: CRM software's "Follow", and
  cases, contracts and assets (Tohyee has none).
  **Opportunity stages and forecasts** (after CRM software; CRMS1-CRMS11, not yet approved by the owner): an admin sets up, in CRM ›
  Stages, the organisation's stages in order, each with a type (Open,
  Closed won, Closed lost), a default probability and a forecast category
  (Pipeline, Best case, Commit, Closed, Omitted); the old six stages are
  the starting ones (New 10%, Screening 20%, Meeting 50%, Proposal 75%, Won
  100% Closed, Lost 0% Omitted), so nothing saved changed. Stages are
  archived, never deleted (their opportunities stay); one active stage of
  each type always stays; a stage's type can't change while opportunities
  are in it. Whatever it's called, a Closed won stage is what makes the
  invoice and what's not "open". **Sales processes**: each opportunity
  record type can use a chosen list of stages. Each opportunity has a
  **probability** and **forecast category** (the stage's, changed by
  bookkeepers within the stage type's rules) and a **weighted amount**
  (amount × probability, rounded half up), shown on cards and the record
  page, and a **Stage history** related list (each change of stage, amount,
  probability, category or close date, with who and when). **Forecasts**
  (CRM › Forecasts): by expected close month or financial-year quarter, per
  owner and currency (never added together), CRM software's cumulative
  Closed, Commit, Best case and Open pipeline, the weighted pipeline, and
  each figure opens its opportunities; admins set **quotas** per owner per
  month (base currency) and see attainment. **Team forecasts**
 : each sales team's figures added up with its quotas; a
  team manager (or an admin) can adjust a member's Commit or Best case with
  a reason, shown next to the deals' own figure, with every change kept;
  and a person, a team's manager or an admin can submit a period's
  forecast, kept as it was to compare with now. Not built: converting
  currencies in forecasts (kept apart) and quotas by
  quarter or in other currencies.
  **Email and calendar sync**: each member connects their own Gmail or
  Microsoft 365 mailbox (read-only unless they allow sending; through the organisation's own Google or Microsoft app, tokens encrypted); every 15 minutes Tohyee keeps only the
  emails and meetings with known people, companies and open leads (subject and a short preview, never full bodies or attachments; leads' since) and shows them on timelines and lead pages,
  with each mailbox choosing whether the team sees subjects or only that
  something happened (MAIL1-MAIL9). A mailbox stops being read when its
  owner's access ends, and its tokens are deleted when they leave (MAIL11).
- **CRM duplicates**: CRM › Duplicates suggests
  companies with the same name (ignoring case, accents, punctuation and
  endings like Ltd), email or phone, and people with the same email or the
  same name at the same company. A company with no accounting records can
  be merged into the other (its people, deals, tasks, activities and
  converted leads move across; it's archived and says where it went); two
  that both have accounting records are only linked as the same customer,
  shown on each company's page. People merge within their company. Adding
  a company or a lead warns about similar companies, people and open leads.
  Merging needs the bookkeeper role or higher; anyone who changes CRM
  records can mark a pair as not duplicates.
- **CRM bulk reassignment**: CRM › Settings ›
  Reassign records moves leads, companies, open deals (closed ones if
  ticked), open tasks and active sequences from one person (or someone who
  has left, or nobody) to another, after listing every record that will
  move so any can be unticked. Admins and bookkeepers move anyone's; a sales
  manager only within their teams; reps can't. Each record moved shows it
  in its history, and the page lists recent moves.
- **CRM follow-up rules**: CRM › Follow-ups,
  for admins and owners. Rules make a task for the right person when a new
  lead arrives (its owner, or each sales team manager if nobody owns it), a
  deal reaches a chosen stage (its owner, due N days later), an open deal
  goes quiet for N days (a reminder for its owner, once per quiet spell),
  a task is N days overdue (the assignee's team manager), or a renewal is N
  days away (the deal's owner). Rules are checked
  every 15 minutes or with Run now, and the page lists what each run did.
  Each event makes its task once, even if a check runs twice. Reminders stay
  in Tohyee; nothing is emailed.
- **A friendlier CRM Home and lead page** (CH1-CH10, following common practice, not yet reviewed): Home opens with tiles for open
  leads, chats to link, open opportunities and tasks due, with + Lead,
  + Person, + Opportunity and + Task; empty cards don't show, and an empty
  CRM shows where to start. The leads list shows email and source, with
  its setup folded away. A lead's page has Make a customer, Not a fit,
  tappable contact details and a notes box that logs calls and meetings.
  Companies opens on customers and prospects (suppliers a choice away);
  Companies, People and Leads stack into blocks on a phone (CH8-CH10).
- **CRM: Instagram and Facebook messages** (SM1-SM12, tenant migration 0321, following common practice, not yet reviewed): CRM ›
  More › Instagram and Facebook messages lists the Page's and its
  Instagram account's conversations, read only, through the Meta
  connection (connected with **Also bring in messages** ticked). Meta sends
  each new message to the organisation's webhook address (checked against
  the Meta app's secret) and Tohyee reads changed conversations every five
  minutes, keeping each message once; unsent messages lose their words.
  Who sees them is a setting (owners and admins, or everyone in the CRM).
  A conversation links to a person or lead, or starts a lead (source
  Instagram or Facebook). The AI can list and read them, marked as outside
  text. Tested with a fake Meta only, not yet with a real account.
- **The CRM for a connected AI** (CAI1-CAI8, tenant migration 0322, following common practice, not yet reviewed): list and
  read people and leads; add and change leads (or mark them unqualified),
  add and change people (a Shopify customer by their contact, never twice
  by email), note calls, meetings and notes, link conversations or start
  leads from them, at "Make drafts"; archive a person at "Full access"
  after showing who. The person's own CRM role and lead scope apply.
- **CRM sales emails**: each person can allow
  sending from their own connected Gmail or Microsoft 365 mailbox (a second
  sign-in that adds sending), then use **Send email** on a lead, a person or
  a deal's point of contact. Admins write **email templates** with merge
  fields ({{first_name}}, {{company}}, {{my_name}} and others); the sender
  checks and edits the words, and nothing goes until they press Send. Plain
  text only, logged as a note on the record. People and leads can be marked
  **Don't email**, and are then never sent one. A retry never sends twice;
  one that may have gone is shown as "check your Sent folder" and isn't
  retried.
- **CRM sequences**: admins set out steps
  (email from a template, call, or task) on days from the start; a lead,
  person or deal is added to one from its page, and each step becomes a
  task on its day for the owner. Nothing is sent by itself. It stops when
  they reply, a lead is unqualified or converted, a deal is won or lost, or
  someone stops it; email steps are skipped for people marked "Don't
  email".
- **CRM replies**: when a lead or person replies to a
  sales email (sent in the 30 days before) or while in a sequence, their
  owner gets one task, "Reply from …", due today, checked straight after
  each mail sync; the sequence stops as before. One task per email or
  sequence answered, never two for the same reply. Tested with pretend
  Gmail only, not real Gmail or Microsoft 365.
- **CRM campaigns**: CRM › Campaigns, for
  events, adverts, emails and the like, with dates, a budget and an actual
  cost (for reports only). Each lead and deal has one source campaign
  (set by hand, by a web form or lead mailbox tied to the campaign, or on
  import; a deal from a lead keeps it), so won revenue is counted once.
  Members are added from the Leads list in bulk or from a lead's or
  person's page, and move from added to sent (emailed) to responded
  (replied). Each campaign's page shows leads and deals from it, won and
  open amounts per currency, and cost per lead and per won deal.
- **CRM sales dashboard**: CRM › Dashboard,
  by month or quarter: lead conversion, win rate and won amounts, sales
  cycle (average and median days), open deals by stage with how long
  they've been there, activity per person, quota attainment and campaign
  results. A sales rep sees their own; deal counts open the deals.
- **CRM account plans and renewals**: a
  company's Related tab has an account plan (where things stand, goals with
  target dates, the part each of its people plays in buying, plus its
  renewals, open deals and open tasks as next steps). A deal and its
  products can have renewal dates, and a follow-up rule reminds the deal's
  owner N days before, once per deal and date.
