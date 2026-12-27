# Worked examples: Projects, jobs and visits

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

Tests for some of these examples (the rest are named beside each example):

- `tests/integration/projects.test.ts` (PJ1-PJ13)
- `tests/unit/project-amounts.test.ts`: the project time and markup maths
  (PJ3-PJ7)

## Projects and time tracking (examples not yet approved by the owner)

Written overnight from common practice for project tracking; the owner hasn't approved them yet. A
**project** is work for one **customer**: a name, an optional **estimate**
(money, excluding GST) and an optional **deadline**. It is **In progress**
or **Closed**, and only the Close and Reopen actions change that. Projects,
their tasks, time and expenses **post nothing**; only the invoices made
from them do (as ordinary invoices, I1-I9).

- **Tasks** have a **charge type**: **hourly** (a rate per hour), **fixed
  price** (billed once, whole) or **non-chargeable** (never billed), and an
  optional estimate in hours and minutes. Tasks are archived, never deleted.
  A task's charge type, and a fixed task's price, can't change once
  something on it has been invoiced (an hourly rate can: what's invoiced
  keeps its amount).
- **Time entries**: a member, a date, a task, a **duration stored as whole
  minutes** (entered as hours and minutes, 1 minute to 24 hours) and a
  description. Bookkeepers enter their own time; admins and owners can also
  enter and change time for another member of the organisation.
- **Staff cost rates** (admins set them, per member, per hour, 0.00 if not
  set) give each entry its **cost**: minutes x cost rate / 60, rounded to
  the cent (half away from zero) per entry. The rate is copied onto the
  entry when it's entered, so a later change of rate doesn't change earlier
  entries. Costs are for profitability only and never post to the ledger.
- **Expenses** are **linked, not re-posted**: an approved bill's line, an
  approved expense claim's receipt or a spend money line is linked to a
  project with its cost **excluding GST** (the line's net amount), a
  **chargeable** flag and an optional **markup %**. Only lines coded to
  expense or direct cost accounts count (PJ13); a fixed asset bought or a
  prepayment isn't a project cost. A line can be on one
  project at a time. Its **charge** is cost x (100 + markup) / 100, rounded
  to the cent. Stock lines (the inventory account) aren't linked: stock is
  costed when it's sold. While linked, the bill, claim or spend money can't
  be voided (the database refuses); remove the link first (only while it
  isn't invoiced).
- **Unbilled** means: time on hourly tasks, fixed price tasks (not archived)
  and chargeable expenses that aren't on an invoice that isn't voided, and
  haven't been written off.
- **Invoice**: the chosen unbilled items become one **draft sales
  invoice** for the project's customer, to one revenue account and tax code
  chosen when invoicing (tax exclusive; no tax code means no tax), due by the
  customer's payment terms unless a due date is given. Lines, in this
  order: per hourly task, its chosen time at the task's current rate (the
  quantity is the hours when they're exact to 4 decimal places, else 1 at
  the amount, minutes x rate / 60 rounded to the cent); per fixed task, 1 at
  its price; per expense, 1 at its charge. Each item is linked to the
  invoice so it can't be invoiced twice (the database refuses). **Voiding**
  the invoice, or **deleting** the draft, makes its items unbilled again.
  The draft can be edited like any invoice; its items stay linked to it.
- **Closing** is refused while anything is unbilled or a project invoice is
  still a draft, unless the unbilled items are **written off** as part of
  closing (they're then never billed, and stay written off if the project
  is reopened). A closed project takes no new tasks, time, expenses or
  invoices, and its invoices can't be voided or deleted until it's reopened
  (the database refuses all of these).
- **Profitability** per project: **invoiced** (the approved project
  invoices' totals excluding GST), **costs** (linked expenses at cost plus
  time at cost), **profit** (invoiced less costs), what's **on draft
  invoices**, **unbilled** time, fixed prices and expenses, **written off**,
  and the **estimate** against invoiced plus unbilled; per task, estimated
  against actual hours. The **time report** lists entries in a date range,
  by person, project and task, with hours and cost.
- A project is in its **customer's currency**: for a customer in another
  currency, its rates, prices, estimate and invoices are in it, while costs
  and profit stay NZD (MC61-MC70).

Setup (GST 15%): customer **Harbour Cafe** (payment terms 20th of the
following month), supplier **Paw Supplies**; members the owner (owner), Aroha
and Sam (bookkeepers) and a viewer. The owner sets **staff cost rates**: The owner
**40.00**, Aroha **30.00** an hour (Sam none). Project **Cafe rebrand** for
Harbour Cafe, estimate **2,000.00**, deadline 31 Aug 2026, with tasks
**Design** (hourly, **90.00**, estimate 10 h), **Photography** (fixed price
**600.00**) and **Admin** (non-chargeable).

| Date | Who | Task | Time | Minutes | Cost |
| --- | --- | --- | --- | ---: | ---: |
| 1 Jul 2026 | the owner | Design | 2 h 30 min | 150 | 100.00 |
| 2 Jul 2026 | Aroha | Design | 1 h 15 min | 75 | 37.50 |
| 3 Jul 2026 | the owner | Admin | 45 min | 45 | 30.00 |
| 3 Jul 2026 | Aroha | Photography | 4 h | 240 | 120.00 |

| Expense | Account | Net (cost) | Chargeable | Markup | Charge |
| --- | --- | ---: | --- | ---: | ---: |
| Bill PS-300, 4 Jul, "Printing of menus" 200.00 + GST | 6140 | 200.00 | yes | 10% | 220.00 |
| Aroha's claim, 5 Jul, Z Energy "Fuel to shoot" 69.00 incl. GST | 6120 | 60.00 | no | | |
| Spend money, 6 Jul, "Props" 46.00 incl. GST | 6070 | 40.00 | yes | 0% | 40.00 |

- **PJ1** Creating Cafe rebrand posts nothing; it's **In progress** and
  listed under Harbour Cafe. Refused: a contact that isn't a customer, an
  archived customer, no name, an estimate of -1.00 or 1.005, a status
  typed in (there's no such field; only Close and Reopen change it). A
  retry with the same key returns the same project; the same key with a
  different name is refused. Projects can't be deleted (the database
  refuses).
- **PJ2** Tasks: Design stores rate 90.00 and an estimate of **600**
  minutes (10 h). Refused: an hourly task with no rate, a non-chargeable
  task with a rate, a fixed price of 600.005 or 0.00. Archiving Admin keeps
  it (deleting is refused by the database) and new time on it is then
  refused; its existing time still counts.
- **PJ3** Time: The owner's 2 h 30 min is stored as **150** minutes with cost
  rate 40.00 and cost **100.00**; Aroha's 1 h 15 min, **75** minutes, cost
  **37.50**. Refused: 0 minutes, 24 h 1 min, 1.5 minutes, a date that isn't
  a date, a task from another project. Aroha (bookkeeper) can't enter or
  change time for the owner, or set cost rates; the owner (owner) can enter time for
  Aroha, but not for someone who isn't a member. Sam's time costs **0.00**
  (no rate). After the owner changes her rate to 50.00, her earlier entry still
  costs 100.00 and a new 1 h entry costs 50.00. No journal is posted.
- **PJ4** Expenses: linking the bill line, the receipt and the spend money
  line gives costs **200.00**, **60.00** and **40.00** (excluding GST) and
  charges **220.00** (10% markup) and **40.00**; the fuel isn't chargeable.
  Refused: a line of a draft bill, the same line on a second project (the
  database refuses too), a receive money line, a stock line (1400), a markup
  of -5 or 10.001. Voiding bill PS-300 while it's linked is refused (the
  database refuses); after removing the link it can be voided. Linking
  posts nothing.
- **PJ5** Unbilled after PJ3 and PJ4: Design 225 minutes (3 h 45 min) x
  90.00 / 60 = **337.50**, Photography **600.00**, expenses **260.00**
  (220.00 + 40.00): **1,197.50** in all. The Admin time and the fuel are
  costs only.
- **PJ6** Invoicing everything unbilled on 10 Jul 2026 to 4000 with GST
  makes a **draft invoice** for Harbour Cafe, due **20 Aug 2026** (its
  terms), with lines "Design (3 h 45 min)" 3.75 x **90.00** = **337.50**,
  "Photography" 1 x **600.00**, "Printing of menus" 1 x **220.00**, "Props"
  1 x **40.00**: subtotal **1,197.50**, GST **179.63** (50.63 + 90.00 + 33.00
  + 6.00, per line), total **1,377.13**. Nothing is posted until it's
  approved, which posts Dr 1100 **1,377.13** / Cr 4000 **1,197.50** / Cr
  2100 **179.63** as for any invoice. Unbilled is then **0.00**; invoicing
  any of those items again is refused ("already on invoice"), and the
  database refuses linking them twice. The same request retried with the
  same key returns the same invoice; the same key with other items is
  refused. Invoicing nothing, a non-chargeable task's time, or a fixed
  price task's time (the price is billed, not the time) is refused.
- **PJ7** Durations that aren't exact hours to 4 decimal places: 10 minutes
  of Design is invoiced as "Design (10 min)" 1 x **15.00** (10 x 90.00 /
  60); 12 minutes as 0.2 x 90.00 = **18.00**.
- **PJ8** Deleting PJ6's draft invoice makes all **1,197.50** unbilled
  again. Invoiced again, approved and then voided on 15 Jul, the items are
  unbilled again and can be invoiced a third time. While on an invoice that
  isn't voided, a time entry can't be changed or removed and an expense's
  markup, chargeable flag or link can't be changed (the database refuses
  them too); after the void they can.
- **PJ9** Profitability. Before invoicing: invoiced **0.00**, costs
  **587.50** (time **287.50** + expenses **300.00**), profit **-587.50**,
  unbilled **1,197.50**. With PJ6's draft: **1,197.50** on draft invoices,
  invoiced still 0.00. Once approved: invoiced **1,197.50**, profit
  **610.00**, unbilled **0.00**; estimate **2,000.00** against invoiced plus
  unbilled 1,197.50, **802.50** left. Design: estimated 10 h, actual **3 h 45
  min**.
- **PJ10** Closing: refused while 1,197.50 is unbilled, and while the
  project invoice is a draft; once it's approved the project closes. A
  closed project refuses new tasks, time, expenses and invoicing, and
  voiding its invoice is refused until it's reopened (the database refuses
  all of these). Reopened, 30 minutes more Design (**45.00**) is entered;
  closing is refused, then closing **with write-off** closes it and marks
  that entry written off: unbilled **0.00**, written off **45.00**, its cost
  (15.00 at Aroha's rate) still counts. Reopened again, the entry stays
  written off and invoicing it is refused.
- **PJ11** Time report for July 2026: The owner **3 h 15 min** (195 minutes,
  cost 130.00), Aroha **5 h 15 min** (315 minutes, cost 157.50); by task
  Design 3 h 45 min, Photography 4 h, Admin 45 min; total **8 h 30 min**,
  cost **287.50**. For 1-2 Jul only: 3 h 45 min. Filtered to Aroha: 5 h 15
  min. A removed entry isn't listed.
- **PJ12** A viewer can list and open projects and run both reports but
  can't create, change or invoice anything (403). Every command that creates
  something is idempotent. Across PJ1-PJ11 the only journals are the bill's,
  the claim's, the spend money's and the approved invoices' (and their
  voids).
- **PJ13** Only lines coded to a **profit and loss cost account** (the
  expense class: expense, direct costs and depreciation types) are project
  expenses. Bill PS-302 from Paw Supplies on 8 Jul 2026 (approved) has
  "Laptop for design work" **1,500.00** + GST to **1620 Computer
  equipment** (a fixed asset), "Design software" **50.00** + GST to 6040
  and "Courier for proofs" **30.00** + GST to 5100 (direct costs); spend
  money on 8 Jul pays "Insurance paid ahead" 115.00 incl. GST to **1200
  Prepayments**. "Add to project" offers only the software and the courier.
  Linking the laptop is refused ("That line is coded to 1620 Computer
  equipment, a fixed asset account, not an expense. Only lines coded to
  expense or direct cost accounts can go on a project.") and so is the
  prepayment (1200, a current asset); nothing is linked. The software then
  links at cost **50.00** and the courier at **30.00**. (Stock on 1400 is
  refused with its own reason, PJ4; GST, bank and accounts payable can't be
  on these lines at all.) Lines already linked before this rule stay linked.

### Not supported yet (refused rather than guessed)

- **Deposits and progress billing**, invoicing part of a fixed price, and
  invoicing time at a per-person rate (the task's rate is used).
- A **start/stop timer**: time is entered as hours and minutes.
- Undoing a **write-off**, or writing items off other than when closing.
- Linking **draft bills**, supplier credit notes, purchase orders, manual
  journals, receive money or stock lines to projects. (Projects in a
  customer's other currency are built, MC61-MC70, but their expenses are
  costs only, MC63, and currencies without cents are refused, MC70.)
- **Tracking the project in the ledger**: a project isn't a tracking or
  custom segment value, and linking an expense doesn't change its posted
  lines (posted history is append-only). Organisations that want the
  ledger split by project can add a "Project" custom segment (CS1) and tag
  lines themselves.
- Notes and files on projects; time entries for people who aren't members
  of the organisation (e.g. contractors without a login).

### Questions for the owner (projects), decided

The questions asked, and their answers, are kept below.

- Invoice lines for time: the quantity is the hours when they're exact to 4
  decimal places, else 1 line at the amount (PJ7). Would you rather Tohyee
  round time to 6 or 15 minutes when invoicing, as some firms do?
- Should staff who only record time (no bookkeeping) get a "time only"
  role? As built, entering time needs a bookkeeper.
- Is closing with write-off the right way to finish a project with
  unbilled work, and should a write-off be undoable when it's reopened?
- Should invoiced income include credit notes against project invoices
  (not linked yet), and should profitability be for a date range rather
  than the project's life?
- Should a project automatically tag its invoice lines with a "Project"
  custom segment value, so the profit and loss can be split by project?
- Projects and opportunities in another currency (MC61-MC70, following
  ERP software): should expenses be chargeable on a USD project, and if so
  converted at which rate (the bill's, the invoice's, or a fixed one)? As
  built they're costs only (MC63).
- A won opportunity for a company in another currency makes a zero-rated
  (ZERO) draft invoice (MC69), since standard-rated GST isn't built for
  foreign-currency documents (multi-currency question 1). Right for your
  overseas customers, or would you rather it had no GST code until someone
  picks one?
- A customer's currency can't change once it has any project or
  opportunity, even a lost one or an empty project (MC61, as quotes do,
  MC25). Should it be allowed while they have nothing on them?
- Projects in currencies without cents (JPY, XPF) are refused (MC70). Needed?

## The remaining add-on stages, 8 Oct 2026

 The owner approved them on 8 Oct
2026 with the suggested answers ("Ok"), recorded after each part's
questions. Order: check Shopify against the real store first, then GoCardless, then jobs and rosters. Glenmore by the owner
(NZD, GST registered, invoice basis) is the organisation throughout.

### Jobs and visits inside Projects (stage 8)

One workflow for both apps (the audit's suggestion and the owner's 5 Oct answer 4): a **job** is a project with a site address, and its **visits** are on a
calendar. Setup: Koru Cafe (customer), job "Install display cabinet" at
12 Princes Street, Dunedin; Wilfred is the staff member, staff cost rate
40.00/hour; task "Labour" at 90.00/hour; item "Cabinet hinge" (stock,
average cost 6.00, sells for 12.00 + GST).

- **JV1** Making a job: a project with "This is a job" ticked, the site
  address and a contact person on site. Jobs list shows only jobs, with
  their next visit. Nothing is posted.
- **JV2** Scheduling: a visit on Tue 13 Oct 2026, 9:00-11:30, assigned to
  Wilfred. It shows on the jobs calendar (day, week, by staff member). Two
  visits for Wilfred that overlap are allowed but flagged "Wilfred is booked
  twice 10:00-11:30". Nothing is posted.
- **JV3** Dispatch: on the day Wilfred opens "My visits" on his phone, taps
  **Start** at 9:04 and **Finish** at 11:20. That's 2 h 16 m of project
  time on "Labour" for Wilfred (as PJ time entries), cost 2.2667 x 40.00 =
  **90.67**, chargeable at 90.00/hour = **204.00**. Nothing is posted until
  it's invoiced (as PJ).
- **JV4** Materials: Wilfred adds 4 x Cabinet hinge used on the visit. Stock
  moves out when the job is invoiced, not before (as ST1: cost of sales
  posts on the invoice): 4 x 12.00 = 48.00 + 7.20 GST on the invoice; Dr
  5000 Cost of sales 24.00, Cr 1400 Stock 24.00 on approval.
- **JV5** Checklist: the job has the checklist "Install" (Measure, Fit,
  Clean up, Customer walkthrough). Each tick records who and when. Finishing
  a visit with unticked items asks "Finish anyway?" and records the answer.
- **JV6** Photos and signature: Wilfred attaches two photos and the on-site
  contact signs on screen. They're kept with the visit (as record
  attachments, in the organisation's own database and backups) and can be
  added to the invoice email.
- **JV7** Invoice from the job: the project invoice (PJ) brings in the
  labour (204.00), the hinges (48.00) and any chargeable expenses: total
  252.00 + 37.80 GST = **289.80**.
- **JV8** Service reminder: the job has "every 12 months from the last
  visit". On 13 Oct 2027 a reminder appears under Jobs, "Koru Cafe: annual
  service due", with a button to book a visit. No text message (decision on
  5 Oct); an email to the customer only if the owner wants it (question 3).
- **JV9** Calendar sync: Wilfred's visits appear in his Google or Microsoft
  calendar through the CRM's existing calendar connection (one way, Tohyee
  to calendar). Moving the event in Google doesn't move the visit.

Questions for the owner:
1. Should a visit's Start/Finish make project time by itself (JV3), or
   should Wilfred confirm the hours first?
2. Materials (JV4): out of stock when invoiced (as now), or when used on the
   visit?
3. Service reminders (JV8): a reminder in Tohyee only, or also an email to
   the customer?
4. Calendar sync (JV9): one way is drafted; is two-way needed?
5. Is a staff member who isn't a Tohyee user (no login) assigned to visits,
   or does everyone on the calendar need a login?

Answered (8 Oct 2026, the suggestions): 1, Start/Finish fill in the hours
and the staff member confirms them before they count; 2-5 not discussed
yet, so the draft stands until they are.

Answered (12 Oct 2026):
2. **Materials:** stock goes out when the job is invoiced (JV4 as drafted).
3-5. **No preference**, so the suggestions stand:
   3. Service reminders are in Tohyee only.
   4. Calendar sync is one way.
   5. Everyone on the calendar is a Tohyee user, because project time is
      kept per user (PJ).

#### Built: how JV1-JV9 came out

Tests: `tests/integration/jobs-visits.test.ts`..

- **JV1:** "This is a job" with a site address (required) and a contact
  on site, on the project's page. Sales > Jobs lists only jobs, with the
  next and last visit. Nothing is posted.
- **JV2:** visits are booked on a job's page for a member and a task
  (hourly or non-chargeable). Sales > Job calendar shows a week by day,
  for everyone or one person. Overlaps are saved and flagged on both
  visits, "Wilfred is booked twice 10:00-11:30" (the person's name, or their
  email without one).
- **JV3:** "My visits" lists today's, coming-up and finished-but-not-
  confirmed visits. Start 9:04 and Finish 11:20 fill in 136 minutes;
  Confirm hours makes the time entry for Wilfred on Labour, dated the start
  day: cost **90.67**, unbilled **204.00**. The minutes can be changed
  when confirming. Only the visit's own person or an admin works it.
- **JV4:** materials are items on the job (any item but a service),
  priced at the item's sale price unless another is typed. Nothing moves
  until invoiced. One not yet invoiced can be taken off; an invoiced one
  can't until its invoice is voided or deleted.
- **JV5:** checklist items are set on the job; each tick records who and
  when. Finishing with unticked items asks "Finish anyway?" and the visit
  records that it finished with open items.
- **JV6:** photos and the signature image are files on the visit (the
  usual notes, files and history panel); "Signed by" records the name and
  time. Not done: adding them to the invoice email from the visit; they
  can still be attached to the invoice by hand.
- **JV7:** the project invoice lists the job's materials beside time,
  fixed prices and expenses. Each is an item line (the item's income
  account), so approving posts Dr 5000 24.00, Cr 1400 24.00 as ST1:
  252.00 + 37.80 GST = **289.80**.
- **JV8:** "Services due" on the Jobs page, from the day the interval
  after the last finished visit is reached, until another visit is
  booked: "Koru Cafe: annual service due" on 13 Oct 2027, with "Book a
  visit". In Tohyee only.
- **JV9 (differs from the draft):** a calendar file (.ics) download of the
  next 90 days' visits, for everyone or one person, to add to Google or
  Microsoft calendar. One way, as drafted. It isn't sent through the
  CRM's calendar connection, because that connection only reads calendars
  today; pushing visits through it would need write access added first.
- **Closing a job:** materials not yet invoiced stop it closing, like
  other unbilled items. "Write off unbilled and close" takes them off the
  job (their stock never went out).
