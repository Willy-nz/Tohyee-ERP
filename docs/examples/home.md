# Worked examples: Home

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

"Connections that stop" is part of "The remaining add-on stages, 8 Oct 2026",
whose introduction (when the owner approved it, and the set-up) is in
[projects.md](projects.md).

Tests for some of these examples (the rest are named beside each example):

- `tests/integration/home.test.ts` (H1-H4)

### Home

Home shows a card for each bank account, money owed to you, bills to pay and
the next GST return. It's worked out whenever it's opened, posts nothing, and
viewers can see it. "Today" is the date in the business time zone
(Pacific/Auckland unless `TOHYEE_TIME_ZONE` says otherwise).

- **H1** Bank accounts: one card for each active bank or credit card account,
  with its balance in Tohyee (the ledger), its statement balance if any, and
  "Reconcile N items" for its unreconciled statement lines (excluded lines
  don't count), "No statement yet: import one" when no statement has been
  imported or synced (2 Oct 2026: it used to say "All reconciled" then), or
  "All reconciled". Archived accounts aren't shown.
- **H2** Money owed to you, on 1 Jun 2026: INV-0001 (115.00, due 20 Jun,
  50.00 paid) and INV-0002 (230.00, due 10 May, nothing paid): owed
  **295.00** on **2** invoices, of which **230.00** on **1** invoice is
  overdue (due before today; an invoice due today isn't overdue). Drafts,
  voided invoices and paid invoices don't count. Credit applied (CN3) and
  overpayment credit applied (OP2) lower what's owed; credit that hasn't been
  applied yet doesn't.
- **H3** Bills to pay works the same way for approved bills, less supplier
  payments and supplier credit applied: B1 (230.00, due 30 Jun, 115.00 paid)
  and B4 (135.00, due 20 May): **250.00** on **2** bills, **135.00** overdue
  on **1**.
- **H4** Next GST return: the period straight after the latest filed return,
  by the GST period setting (GP3), or without one the same length. With Feb-Mar 2026 filed (no setting), it's **1 Apr - 31 May 2026**,
  with Box 15 worked out as the GST return would on the organisation's basis,
  with no adjustments (G1 gives **-15.00**, a refund). If no GST return has
  been filed in Tohyee, Home says so and links to the GST return instead of
  guessing the period. If the GST return can't be worked out (e.g. a
  standard-rated line at another rate, G9), Home shows why.

### The farm Home (FH1-FH8; built by Claude 20 Oct 2026 from, Claude's rules, not yet reviewed)

Issue : for farm clients, Home should be a farm dashboard. other accounting software has no
farm Home, so this follows the usual Home for look (cards, Customise and Hide)
and the issue for what's on it. Every figure comes from a record Tohyee
already keeps; nothing is typed in for the dashboard and nothing posts.
Made-up farm: **Home block**, paddocks **12** (20 ha) and **14** (15 ha),
March year end, the owner (owner) and Mere (admin), on Tue 20 Oct 2026.

- **FH1 Which Home.** With Farming on, Home is the farm Home. Otherwise
  it's the Home above (H1-H4). **Business overview** at the bottom opens
  that Home for a farm too, with **Back to the farm Home**.
- **FH2 This week on the farm.** Today and the next six days of the farm
  calendar, as the person looking sees it: The owner's own
  "Drench the calves, Wed 21 Oct 7am", and Mere's shared "Pick up drench,
  Thu 22 Oct". Not Mere's own unshared errand, and nothing from the owner's
  email for Mere. Also "N items need checking" (their own). At most 8 items,
  open or cancelled (moved and hidden ones aren't shown). It's marked
  **Private to you**.
- **FH3 Stock.** With Livestock on: head now by class (the income year's
  closing so far, from the head count, LV1), largest first. 300 cows less 2
  deaths is **298**, and 75 R1 heifers in the opening are **75 R2
  heifers** after ageing on 1 April (**373** head). Also how many movements
  were recorded this year (**1**), and how many AI-suggested movements are
  waiting for someone to accept or decline (**1**, linking to Livestock).
- **FH4 Pasture and feed.** For each active farm with a reading or
  supplements: the farm's cover today (PF4), **2,300** kg DM/ha
  (12 at 2,600 and 14 at 1,900, area-weighted), total **80,500** kg DM. The
  highest and lowest paddocks (the ends of the feed wedge). Growth
  area-weighted over paddocks whose latest growth (PF2) ended in the last 30
  days: 12 went from 2,000 on 30 Sep to 2,600 on 10 Oct, **60.0** kg
  DM/ha/day (14 has one reading, so no growth). Supplements fed this month
  and last month in kg DM (June's aren't shown).
- **FH5 Fertiliser and farm performance.** Fertiliser: each active farm's
  latest plan, its latest version against what was applied (FB6): planned
  **2.000 t**, applied **2.000 t**; planned **$2,060.00** (product and
  spreading), spent **$1,560.00** (product at the quoted price, FB4, plus
  any linked spreading). Farm performance: the last finished season's farm
  working expenses, and per kg MS, hectare, cow and stock unit where those
  figures are entered (FK2), against the season before. Wages of
  $120,000 with 240,000 kg MS and 200 ha: **$0.50/kg MS**, **$600.00/ha**;
  the year before $100,000 with 200,000 kg MS, **$0.50/kg MS**. It shows
  only once some expense accounts are grouped as working expenses (FK1).
- **FH6 Empty cards are hidden.** A card with nothing to show isn't shown,
  rather than showing zeros: no calendar items or Needs checking; Livestock
  off or no stock; no readings or supplements; no plan; no working
  expenses; no notes. Money is hidden when cash, bills, money owed and the
  GST estimate are all nil. With nothing at all, the farm Home says what to
  use to fill it.
- **FH7 Customise and Hide.** As on Home: **Customise** turns cards on or
  off and moves them up or down, and **Hide** hides the dashboard. It's per
  person, and saved like Home's. The farm Home shows up to
  10 cards (Home shows 4), so Analytics tiles can be pinned to it with
  **Pin to page** (offered only when Farming is on). Everyone on a farm
  starts with the same cards in the same order (HD3).
- **FH8 Money and the notebook.** Money: cash in bank, bills to pay (and
  how many are due this week), money owed to you and the GST estimate,
  worked out as Home does (H2-H4). The farm notebook: the latest three
  goals and the latest three other notes. Each card links to its full page
  (calendar, Livestock, Pasture, fertiliser plan, Farm benchmarks, Banking,
  notebook).

Not built, as Tohyee has no records for them yet: **production and
income** (kg MS to date against last season and budget, payout forecast):
milk solids are only entered once a year for benchmarks. **FWE against
budget**: budgets aren't grouped as working expenses. **Paddocks with a soil
test due**: soil tests deliberately have no "due" rule. **Income tax due**
on the Money card. **Different farm cards per role** (owner, farm staff,
accountant): Tohyee's roles (owner, admin, bookkeeper, viewer) don't say
who's farm staff and who's the accountant, so everyone on a farm starts with
the same cards (HD3) and changes them with Customise. No card shows payroll figures (pay
runs, pay rates or wages per person). Farm performance uses the ledger's
expense totals, as Farm benchmarks does for any viewer.

Added 20 Oct 2026 (Codex, delegated by owner, not yet reviewed), same farm and date:

- **FH9 Records to catch up on.** What's missing or out of date, each with
  the page that fixes it. Home block's latest walk was 10 Oct: on 20 Oct
  that's 10 days, fine; on **30 Oct** it's **20 days**, more than 14, so
  "Home block: last farm walk 10 Oct 2026, 20 days ago" (Add readings). A
  new paddock **16** with no reading: "1 paddock has no cover reading". A
  farm with no readings at all isn't listed (it may not do farm walks). Also
  a finished season with working expenses but none of kg MS, hectares, cows
  or stock units; bank lines to reconcile; feeds to reconnect; the **1**
  AI-suggested stock movement waiting; and the person's own calendar items
  needing checking.
- **FH10 Cash this season.** A made-up farm with a March year end and two
  bank accounts (1000 and a call account 1010). $50,000 in on 15 Mar 2026,
  so the season (1 Apr 2026 - 31 Mar 2027) opens at **$50,000**. Milk
  income $30,000 on 10 May; $20,000 moved from 1000 to 1010 on 20 May
  (netted in its journal, so neither in nor out); fertiliser $12,000 on
  5 Oct; $1,000 dated 25 Oct (after today, not yet counted). Month ends:
  April **$50,000**, May **$80,000** (in $30,000), ... October so far out
  **$12,000**, **$68,000**. Then the cash flow forecast: a $100,000 winter
  feed item on 15 Jan 2027 takes January's month end to **-$32,000**, the
  lowest expected, and the first month below zero is **January**. Credit
  cards are left out, as Cash in bank does. Nothing in the bank, moved or
  expected hides the card (FH6).
- **FH11 Private items stay private.** A calendar item of Mere's that
  needs checking counts on Mere's records to catch up on (1) and never on
  The owner's, through the screen's figures or the route.

Tests: `tests/integration/farm-home.test.ts` (FH1-FH11),
`tests/unit/dashboard-tiles.test.ts` (FH7) and
`tests/unit/dashboard-pages.test.ts`.

### Starting dashboards by kind of person (HD1-HD5; Codex, delegated by owner, 20 October 2026, not yet reviewed)

Issue : default dashboards for the owner, sales and farming
(not the practice manager: The owner, "Dont do practice manager"). Tohyee's
roles don't say who's sales or farm staff, so the rule goes by what Tohyee
knows. other accounting software's Home is one layout for everyone, so this is
our own rule. Made-up people: The owner (owner), Vic (viewer), Ruby and Otto
(sales reps).

- **HD1 Which dashboard.** A sales rep or manager gets the CRM's Home (the
  sales dashboard), even with Farming on; with Farming on everyone else gets
  the farm Home; otherwise the owner's Home. Ruby's Home's and farm Home's
  preferences are refused (403).
- **HD2 Home's tiles.** Cash in bank, Owed to you, Bills to pay, then Next
  GST return when registered for GST. Not registered: Jobs if any project
  is a job, else Sales pipeline with the CRM on, else still the GST card.
  Bills to pay shows overdue bills in red, and Needs attention lists them
 .
- **HD3 The farm Home's cards.** This week on the farm, Records to catch up
  on and Cash this season first, then stock, pasture, fertiliser, farm
  performance, money and the notebook, for every role.
- **HD4 The CRM Home's cards.** Ruby (a rep) starts with Next actions and
  her own opportunities; a manager, and the owner, with Pipeline and Conversion.
- **HD5 Your own choice wins.** the owner saves Bills, Cash, Owed, GST on Home.
  When GST registration is turned off, Vic starts with Sales pipeline
  (the CRM is on) but the owner keeps her four. Customise says the starting
  cards' rule, and **Go back to the starting cards** removes the owner's choice,
  so she gets Sales pipeline too. Ruby's saved CRM Home is hers alone; Otto
  keeps the starting cards.

Tests: `tests/unit/dashboard-defaults.test.ts` (HD1-HD4) and
`tests/integration/home-defaults.test.ts` (HD2, HD4, HD5).

### The CRM Home as a sales dashboard (SD1-SD6; Codex, delegated by owner, 20 October 2026, not yet reviewed)

. Ruby and Otto are sales reps; the owner is the owner. Harbour Vets
is a made-up prospect. Today is the day the test runs.

- **SD1 Pipeline.** Open opportunities by stage: Ruby's Keyrings ($600,
  Proposal) and Collars ($400, Meeting) are **2** for **$1,000**; the owner sees
  Otto's tags ($900) as well: **3** for **$1,900**. Each stage links to the
  pipeline; the sales dashboard shows the opportunities behind each figure.
  Amounts in other currencies are listed beside, never added.
- **SD2 Conversion.** Last and this quarter of the financial year: leads
  converted of those added, won of those closed (win rate) and the amount
  won, defined as the sales dashboard does.
- **SD3 Next actions: tasks.** Ruby's "Chase the PO" on Keyrings, due
  yesterday, is listed as overdue and links to Keyrings. Otto's task due
  today is his alone.
- **SD4 Next actions: opportunities.** Keyrings' close date was 3 days ago:
  **past its close date**. Collars has no task still to do: **no next
  step**. The owner owns none, so she has no next actions. Five of each are
  listed, with the count.
- **SD5 Customise.** As the farm Home: cards on or off and up or down, per
  person, up to 8, and Hide.
- **SD6 Home's Jobs and Sales pipeline tiles.** Jobs: open jobs (not
  closed), those whose next visit is in the next seven days, those with
  none booked, and services due (JV8). Sales pipeline: SD1's open amount
  and this quarter's win rate.

Tests: `tests/integration/home-defaults.test.ts` (SD1, SD3, SD4) and
`tests/unit/dashboard-defaults.test.ts` (SD6 Jobs).

### Connections that stop (CON1; following common practice, not yet reviewed)

- **CON1** Every connection that has stopped and needs a person has one line
  in the top bar, and nothing is emailed. Shopify is paused after three
  failures, the Stripe, PayPal and GoCardless payment checks fail, 1000's
  bank files folder and a mailbox feed can't be read, and neither can the
  bills inbox's mailbox: a bookkeeper sees those **7** lines, each linking to
  its screen, and a viewer sees none. A mailbox new leads come from is said
  to admins; a member's own CRM or farm calendar mailbox only to them. A
  stopped private copy (My mail) is said only to its owner: another owner
  sees nothing at all about it. A module that's off says nothing, and a line
  goes when its connection works again. Bank feeds by API and failed
  collections keep their own counted lines.

Test: `tests/integration/connections-needing-attention.test.ts`.

Questions for the owner:
1. Collect every invoice for a customer with an authority automatically on
   its due date, or only invoices ticked for it?
2. After a failure, retry automatically (GoCardless can retry) or leave it
   to a person?
3. Is GST on GoCardless fees claimable (does their NZ invoice show GST)?
   Not checked; the draft posts the fee without GST until known.
4. GoCardless gets the fees as a separate report; is it acceptable for the
   payout (GC5) to be matched by hand at first?

Answered (8 Oct 2026, the suggestions): 1, every invoice of a customer with
an active authority is collected on its due date, with a "don't collect
this one" tick on the invoice; 2, no automatic retry: a failure shows on the
invoice and Home with "Try again"; 3, not known, so fees are posted without
GST until a GoCardless invoice shows otherwise; 4, not discussed (the draft
stands).

Built 8 Oct 2026 (tests/integration/gocardless.test.ts, against a pretend GoCardless only). How the examples came out:
- GC1 is per organisation, not "for chosen customers": a customer is chosen
  by having an active authority (answer 1). Turning it on needs the
  clearing account (a NZD bank account, e.g. 1070), the payout bank account
  (e.g. 1000) and the fees account (an expense account, e.g. 6020).
- GC3: a collection is asked for when the invoice is due within three days,
  for its due date (or GoCardless's earliest possible date, if later).
- GC6: the reason shown is the payment's status ("GoCardless says it
  failed.", or a chargeback); GoCardless's own reason, such as insufficient
  funds, is in its events, which Tohyee doesn't read yet. Failures show on
  the invoice, in the top bar and in Settings › Online payments.
- GC9: a collection GoCardless has already sent to the bank can't be
  cancelled; the invoice then says so, and any difference is refunded in
  GoCardless.
- GC5 is posted by Tohyee from GoCardless's paid payouts; the 113.85 bank
  line is matched to that journal by hand when reconciling (question 4).
