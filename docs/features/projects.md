# Features: Projects, jobs and visits

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Projects and time tracking** (Sales; PJ1-PJ13, not yet approved by the owner), like project tracking in other accounting software: a **project** for a customer with an optional
  estimate and deadline, **In progress** or **Closed** (only by closing and
  reopening). **Tasks** are hourly (a rate), fixed price or non-chargeable,
  with an optional estimate in hours, archived never deleted. **Time** is
  entered in hours and minutes and kept as whole minutes, by each member
  for themselves (admins can enter it for another member); admins set each
  member's **staff cost rate**, copied onto their time as its cost.
  **Expenses** are linked from approved bill lines, expense claim receipts
  and spend money lines coded to expense or direct cost accounts (PJ13) at
  cost excluding GST (never re-posted), chargeable
  or not, with an optional markup; while linked, their document can't be
  voided. **Invoice** makes a draft sales invoice from the ticked unbilled
  items (time grouped per task at its rate, fixed prices, expenses with
  markup) to one income account and tax code, and links each item so it
  can't be invoiced twice; voiding the invoice or deleting the draft makes
  them unbilled again. **Closing** is refused while anything is unbilled or
  on a draft invoice, unless the unbilled items are written off; a closed
  project takes nothing new and its invoices can't be voided until it's
  reopened. **Project profitability** (invoiced less expenses at cost and
  time at cost, draft invoices, unbilled, written off, estimate left) and
  the **time report** (by person, project and task for a date range) are
  under Reporting. Projects post nothing; only their invoices do. A timer,
  deposits and progress billing aren't built. A project is in its
  **customer's currency** (built overnight 1 Oct 2026 following common practice, MC61-MC70 not yet approved by the owner): for a USD customer its rates, prices,
  estimate and invoices are in USD (at a rate for the invoice's date), while
  staff and expense costs and profit stay NZD; its expenses are costs only.
- **Jobs and visits** (Sales, Jobs; JV1-JV9 approved by the owner, tenant migration 0129): a **job** is a project
  with a site address, a contact on site, a checklist and an optional
  service interval. **Visits** are booked for a member on a task and shown
  on the **job calendar** (by week, everyone or one person); overlaps are
  flagged. **My visits** on a phone: Start and Finish fill in the hours,
  which the person confirms into project time; checklist ticks record who
  and when, finishing with open items asks first; photos and the signature
  image are files on the visit, with who signed. **Materials** (items) go on
  the project invoice as item lines, so stock and cost of sales move when
  it's approved; unbilled materials stop a job
  closing unless written off. **Services due** show on the Jobs page. Visits
  download as an .ics calendar file (one way); the CRM's calendar connection
  is read-only, so they aren't pushed to it. Not built: adding visit photos
  to the invoice email straight from the visit.
