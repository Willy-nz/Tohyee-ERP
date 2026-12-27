# Worked examples: Farming: general

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

Tests for some of these examples (the rest are named beside each example):

- `tests/integration/farm-benchmarks.test.ts` (FK1-FK4, not yet approved)

## Farming stage 2: fertiliser plans, applications and costs (FB1-FB8 approved by the owner)

Drafted 13 Oct 2026, before anything is built, as AGENTS.md asks. A
fertiliser **plan** is a budget and posts nothing. **Buying** fertiliser is
a bill, expensed when bought. **Applying** it is a
record on the paddock: quantity, nutrients and the paddock's share of the
cost for reports. It posts nothing, so the cost is never counted twice. The
spreading contractor's bill also posts once and is shared across paddocks
by hectares for reports only.

Setup: Kōwhai Dairies Ltd (GST registered, invoice basis, balance date 31
May). Paddock **12** has an effective area of **20.0 ha** (its mapped
boundary measures 21.3 ha; the farmer's effective area is what plans use).
Paddock **14** has **15.0 ha**. Product **Urea** (46% N) is a non-stock
item counted in tonnes. Supplier Southern Fertiliser Ltd; contractor Clutha
Spreading Ltd. Accounts (added to a farm's chart): 6310 Fertiliser and
lime, 6320 Fertiliser spreading; and 2100 GST, 2000 Accounts payable.

- **FB1 Areas.** Plans use a paddock's treated area, which starts as its
  effective area (20.0 ha for paddock 12), not the mapped area (21.3 ha).
  Both show, so a difference is visible. Nothing is posted.
- **FB2 A plan.** "Spring urea 2026", version 1, for September 2026:
  - Paddock 12: 20.0 ha × 100 kg/ha = **2.000 t**; 100 × 46% = **46 kg
    N/ha**, 920 kg N in all.
  - Paddock 14: 15.0 ha × 80 kg/ha = **1.200 t**; **36.8 kg N/ha**, 552 kg
    N in all.
  - Product 3.200 t at the quoted 780.00/t = **2,496.00**. Spreading
    quoted at 25.00/ha × 35.0 ha = **875.00**. Plan total **3,371.00**
    excluding GST.
  - Version 2 changes paddock 14 to 100 kg/ha: 1.500 t and 46 kg N/ha;
    product 3.500 t = 2,730.00; total **3,605.00**. Version 1 is kept.
    Nothing is posted.
- **FB3 Buying.** Bill from Southern Fertiliser, 1 Sep 2026: 3.5 t Urea at
  780.00 = 2,730.00 + GST 409.50 = **3,139.50**. Dr 6310 2,730.00, Dr 2100
  409.50, Cr 2000 3,139.50: expensed when bought. The bill line is linked
  to the plan, so the plan knows 3.5 t was bought at 780.00/t.
- **FB4 Applying.** On 12 Sep, 2.0 t is applied to paddock 12 (100 kg/ha,
  46 kg N/ha over 20.0 ha). On 15 Sep, 1.4 t goes to paddock 14
  (**93.3 kg/ha**, **42.9 kg N/ha** over 15.0 ha). Nothing is posted. Each
  application takes its cost for reports from the linked bills' average
  price (780.00/t): paddock 12 **1,560.00**, paddock 14 **1,092.00**.
  Without a linked bill, it uses the plan's quoted price, marked
  "quoted". 0.1 t (78.00) shows as bought but not applied yet.
- **FB5 Spreading.** Bill from Clutha Spreading: 35.0 ha × 25.00 = 875.00 +
  GST 131.25 = **1,006.25**; Dr 6320 875.00, Dr 2100 131.25, Cr 2000
  1,006.25. It's linked to both applications and shared by hectares for
  paddock reports only: paddock 12 **500.00**, paddock 14 **375.00**. It
  posts once.
- **FB6 Plan against actual** (version 2):

  | | Planned | Actual |
  | --- | ---: | ---: |
  | Urea | 3.500 t | 3.500 t bought, 3.400 t applied |
  | Product cost | 2,730.00 | 2,730.00 expensed (2,652.00 applied, 78.00 not yet) |
  | Spreading | 875.00 | 875.00 |
  | Paddock 12 kg N/ha | 46.0 | 46.0 |
  | Paddock 14 kg N/ha | 46.0 | 42.9 |
  | Paddock 12 cost | 2,060.00 | 2,060.00 (103.00/ha) |
  | Paddock 14 cost | 1,545.00 | 1,467.00 (97.80/ha) |

  The books show what was spent (6310 2,730.00, 6320 875.00). The paddock
  costs show what was applied where; the 78.00 not yet applied is on no
  paddock until it is.
- **FB7 Splitting a paddock.** On 1 Nov, paddock 14 is split into 14A (9.0
  ha) and 14B (6.0 ha). The 15 Sep application stays on paddock 14 at 15.0
  ha with its 1,467.00. The new paddocks start with no history, marked "was
  part of 14". Totals don't change.
- **FB8 What isn't done.**
  - Applying more than the linked bills bought shows a warning (it may have
    come from earlier purchases), and that extra is costed at the quoted
    price, marked "quoted". Nothing posts either way.
  - Importing the same applications file twice adds nothing the second
    time.
  - No rates are recommended, and nothing about nutrient loss or
    compliance is calculated.
  - Spreading fertiliser costs over later years for tax (s EJ 3, cited in
    a 2015 article and not checked against current law) is left to the
    tax return; Tohyee doesn't record that election.

Answered by the owner, 13 Oct 2026:
1. **Expense when bought** (not stock until applied). FB3, FB4, FB6 and
   FB8 were rewritten to match, and the owner approved them as written.
2. **Tax spreading:** left to the tax return for now.
3. **Spreading:** shared by hectares across paddocks, for reports only.
4. **Accounts:** two, 6310 Fertiliser and lime and 6320 Fertiliser
   spreading.

**Built** (13 Oct 2026, tenant migration 0134): `src/lib/farming/fertiliser.ts`.
`tests/integration/farming-fertiliser.test.ts` reproduces FB2-FB8 figure for
figure, and checks that no journal is posted by plans, links, applications or
spreading.

One rule isn't covered by these examples. An application with a spreading
bill linked to it can't be removed until the spreading is unlinked. Removing
it would otherwise move its share onto the other paddocks without anyone
choosing that.

## Farm benchmarks (FK1-FK4 chosen by Claude on 14 Oct 2026 when the owner said to keep going, not yet reviewed)

Tested in `tests/integration/farm-benchmarks.test.ts`. Nothing posts: this
reads the ledger for a financial year and divides by the year's physical
figures, as farm benchmarking does.

**Setup.** The year runs 1 Jun 2025 to 31 May 2026. Milk income (4000,
revenue) is 2,000,000.00. Expenses: Wages 6200 120,000.00, Animal health
6400 36,000.00, Depreciation 6300 50,000.00, Interest 6090 30,000.00.

- **FK1** Expense accounts are put in farm working expense (FWE) groups:
  6200 in Wages and 6400 in Animal health. Only grouped accounts are
  working expenses. Depreciation and interest aren't working expenses, so
  they're left out, and are listed as "not in a group" with their amounts
  so nothing is missed silently. Only expense accounts can be grouped.
- **FK2** The year's figures are entered: effective area 200 ha, peak cows
  milked 600, stock units 4,800, milk solids 240,000 kg. Any of them can be
  left blank. The active paddocks' effective area is offered as a starting
  point.
- **FK3** Per unit, rounded to the cent:

  | | Total | per kgMS | per ha | per cow | per su |
  |---|---:|---:|---:|---:|---:|
  | Gross farm revenue | 2,000,000.00 | 8.33 | 10,000.00 | 3,333.33 | 416.67 |
  | Wages | 120,000.00 | 0.50 | 600.00 | 200.00 | 25.00 |
  | Animal health | 36,000.00 | 0.15 | 180.00 | 60.00 | 7.50 |
  | Farm working expenses | 156,000.00 | 0.65 | 780.00 | 260.00 | 32.50 |
  | Operating surplus | 1,844,000.00 | 7.68 | 9,220.00 | 3,073.33 | 384.17 |

  Gross farm revenue is the year's revenue accounts. Operating surplus is
  gross farm revenue less farm working expenses.
- **FK4** A figure that isn't entered gives no per-unit column (shown as a
  dash), never a guess. With no milk solids entered, every per kgMS figure
  is empty.

## Farm-level reporting (FR1-FR8, written by Claude 21 Oct 2026 as is common practice it with tracking categories, not yet reviewed)

Tested in `tests/unit/farm-reporting.test.ts` and
`tests/integration/farm-reporting.test.ts`. Nothing posts. In other accounting software a farm
(or block) is a **tracking category** option, each income and expense line
is tagged with it, and the profit and loss is run by that category with an
"Unassigned" column; other accounting software never shares costs out by itself. Tohyee does the
same with its own tracking categories (TC1-TC10), which already go onto
every posted line. Separate legal entities stay separate organisations
with their own books; this is for several farms in one set of books.

**Setup.** FK's year, 1 Jun 2025 to 31 May 2026, with Advanced features
on. A tracking category **Farm** has values Home farm, Runoff (with Hill
block under it) and Head office. Farms **Home farm** and **Runoff**. Milk
income 4000: 1,500,000.00 tagged Home farm and 500,000.00 tagged Runoff.
Wages 6200: 80,000.00 Home farm, 30,000.00 Runoff, 10,000.00 Head office
(the manager, who works across both). Animal health 6400: 24,000.00 Home
farm, 10,000.00 Runoff and 2,000.00 Hill block. Depreciation 6300
50,000.00 and interest 6090 30,000.00, untagged. FK1's groups. The
organisation's figures are FK2's (200 ha, 600 cows, 4,800 su, 240,000 kg
MS).

- **FR1 Which category says the farm.** Under Farm › Benchmarks, Farm
  reporting, a bookkeeper chooses the tracking category (needs Advanced
  features on) and links each farm to one of its values. Values under a
  farm's value count for that farm (Hill block counts for Runoff). A value
  can be one farm's only, and can't sit under or above another farm's
  value (a line would count twice): linking Old block to Home farm or to
  Runoff › Hill block is refused. An archived value or one from another
  category can't be chosen. Changing the category unlinks every farm,
  recorded in the history. With no category, everything is Not allocated.
- **FR2 A farm's income and expenses** are the year's posted lines on
  revenue and expense accounts tagged with its value (or one under it).
  Gross farm revenue, working-expense groups (FK1), farm working expenses
  and operating surplus are worked out per farm exactly as FK3 does for
  the organisation.
- **FR3 Not allocated and the total.** Lines with no Farm tag, or a value
  no farm is linked to (Head office), are **Not allocated**, in their own
  column, never spread. The farms and Not allocated add up to the **total**,
  which is FK3 (and the profit and loss):

  | | Home farm | Runoff | Not allocated | Total |
  |---|---:|---:|---:|---:|
  | Gross farm revenue | 1,500,000.00 | 500,000.00 | 0.00 | 2,000,000.00 |
  | Wages | 80,000.00 | 30,000.00 | 10,000.00 | 120,000.00 |
  | Animal health | 24,000.00 | 12,000.00 | 0.00 | 36,000.00 |
  | Farm working expenses | 104,000.00 | 42,000.00 | 10,000.00 | 156,000.00 |
  | Operating surplus | 1,396,000.00 | 458,000.00 | -10,000.00 | 1,844,000.00 |

  The screen says the 10,000.00 has no farm and that each farm's surplus is
  before it. Depreciation and interest stay out (FK1).
- **FR4 Production and headcount per farm.** Each farm's own figures for
  the year are entered beside it: Home farm 150 ha, 450 peak cows, 3,600
  su, 180,000 kg MS; Runoff 50 ha, 150 cows, 1,200 su, 60,000 kg MS. A
  farm's per-unit amounts divide by **its own figures only**: Home farm's
  working expenses 104,000.00 are 0.58 per kgMS, 693.33 per ha, 231.11 per
  cow, 28.89 per su; Runoff's operating surplus 458,000.00 is 7.63 per
  kgMS, 9,160.00 per ha, 3,053.33 per cow, 381.67 per su (rounded half up
  to the cent, FK3). A farm figure that isn't entered gives a dash (FK4),
  never the organisation's figure or a share of it. Not allocated has no
  per-unit amounts. The total column's per-unit amounts are FK3's, from
  the organisation's figures. Organisation-wide amounts are never divided
  by one farm's area.
- **FR5 Sharing out a shared cost** is a journal, as is common: Cr 6200
  10,000.00 (Head office) / Dr 6200 7,500.00 (Home farm) / Dr 6200
  2,500.00 (Runoff), on 31 May 2026. Wages become Home farm 87,500.00,
  Runoff 32,500.00, Not allocated 0.00, total still 120,000.00. Tohyee
  doesn't share costs out by itself (by hectares or anything else).
- **FR6 Charging between farms** (Runoff grazing Home farm's heifers,
  20,000.00 agreed) is a journal on one account: Dr 6500 Grazing
  20,000.00 (Home farm) / Cr 6500 20,000.00 (Runoff). Home farm's grazing
  is 20,000.00, Runoff's -20,000.00, the total 0.00; with FR5, operating
  surplus is Home farm 1,368,500.00, Runoff 475,500.00, total 1,844,000.00.
  The books' totals don't change.
- **FR7 Which farms show.** Active farms linked to a value, and archived
  ones only if they have amounts in the year. Active farms that aren't
  linked are listed as not shown. Lines outside the year aren't counted.
- **FR8 Not included:** sharing costs out automatically; head counts from
  Livestock by farm (Livestock's locations aren't farms yet); a balance
  sheet or cash by farm; Home's money and performance figures by farm
  (they stay organisation-wide, labelled so).

## Farming: the farms each member works on (FMA1-FMA8, 21 October 2026: "Yes, assigned farms only"; the details are Claude's, not yet reviewed)

Tested in `tests/integration/farm-access.test.ts`. Not accounting: who sees
which farm's records. other accounting software has no farm records to compare; its nearest rule
(tracking categories don't limit what a user sees) doesn't apply, because
The owner asked for the opposite.

**Setup.** Kōwhai Dairies has two farms, **Home farm** and **Runoff**, each
with a paddock called 1. The owner is the owner, Rangi an admin, Mere a
bookkeeper working on Home farm, Aroha a bookkeeper (the accountant) given
all farms, and Tama a viewer not assigned yet.

- **FMA1 Who sees which farms.** Owners and admins see every farm. Viewers,
  bookkeepers and report viewers see the farms chosen for them under
  People and roles: "All farms", "Only the farms ticked", or "Not assigned
  yet". Not assigned yet means **no farms**: the safe default, so a new
  member doesn't see every property by accident. The screen warns, by
  name, about anyone not assigned. With fewer than two farms (archived ones
  count) there's nothing to keep apart and everyone sees the farm. Mere's
  farm list is Home farm; Tama's is empty; the owner's, Rangi's and Aroha's are
  both.
- **FMA2 Choosing.** Only owners and admins choose, and only for viewers,
  bookkeepers and report viewers ("Owners and admins see every farm" for
  anyone else). The choice is recorded in the history.
- **FMA3 Enforced on the server.** Every farm-scoped route refuses another
  farm's records as "not found", so a farm's existence isn't given away:
  paddocks, maps and boundaries, boundary imports, soil tests, samples and
  the soil summary, pasture readings, grazings and supplements, fertiliser
  plans and applications, and each record's removal. Mere asking for
  Runoff's paddock 1 gets "Paddock not found"; her own paddock 1 works.
  She can't add a farm (she couldn't see it). The farm selector on screens
  is only a convenience.
- **FMA4 Everywhere else farm records go.** Home's pasture, fertiliser and
  catch-up cards, the Farming API for apps (a key acts as its owner), and
  the AI's farm tools give Mere Home farm only.
- **FMA5 Things that cover every farm** need All farms: the farm notebook
  (it has no farm on each note) and Analytics' farm tables (`tohyee_farm_*`
  and tables shaped from them), which hold every farm's records. Mere
  doesn't see them; Aroha does. A soil test's notes and lab reports go with
  its farm.
- **FMA6 The farm calendar.** Members' own calendars stay private (FC1). An item someone shares with the team shows for Mere only
  if it's for Home farm or has no farm. She can't put her own items under
  Runoff.
- **FMA7 Leaving.** A member who leaves the organisation loses their farm
  choices with everything else.
- **FMA8 Not changed:** money, accounting reports, benchmarks and Home's
  money and performance figures (they follow the member's role, as
  before); livestock (its locations aren't farms); co-op shares (the
  organisation's). Analytics report emails go to whoever they're addressed
  to.

## Farming stage 5: the Farming API for people's own apps (FA1-FA8; chosen by Claude 19 Oct 2026 when the owner said "Yea do those", not yet reviewed)

A small, versioned API (`/api/farm-apps/v1`) so an app someone builds,
often with an AI, can read farm data and record field work without
touching the accounting core. Nothing in it posts to the books. Tested in
`tests/unit/farm-app-keys.test.ts` and `tests/integration/farm-apps.test.ts`.

- **FA1 App keys.** Each person makes their own app keys for one
  organisation on Farming › Apps: a name and the scopes it needs, from
  **read farm** (farms, paddocks and their shapes), **read soil** (soil
  tests and samples), **read pasture** (cover and readings), **record soil
  samples** and **record pasture readings**. The key (`tohyee_app_…`) is
  shown once; only its SHA-256 is kept. At most 10 active keys a person.
  An app key never reaches the books, payroll, contacts or the AI tools,
  and an AI key never works on this API.
- **FA2 Roles.** Read scopes need any role that sees Farming; recording
  needs the bookkeeper role or higher, both when the key is made and each
  time it's used. A bookkeeper made a viewer keeps their key, but it can
  only read. A key stops working when its owner leaves the organisation,
  their login is turned off, or it's revoked.
- **FA3 What's recorded** is marked with who and which app: "The owner, via app
  'Soil sampler'". Records are the same as on the screens and can be
  removed there.
- **FA4 Soil samples** are what someone took in the field, before the lab
  results come back: a paddock, the day, a sample name, the depth, where
  it was taken (latitude and longitude, optional) and a note. They show on
  Soil tests under "Samples taken". A sample on a retired paddock, or a
  latitude or longitude that isn't one, is refused.
- **FA5 Paddocks due for testing** isn't a rule in Tohyee: the API gives
  each paddock's latest test date (and none for never tested), and the app
  decides what "due" means, saying so to its user.
- **FA6 Pasture readings** recorded by an app follow PF1 (whole kg DM/ha,
  a method) and show on Pasture and feed.
- **FA7 Apps on other sites.** The API answers browsers from any site
  (CORS), because a key, not a cookie, is what lets an app in: the
  signed-in session never works on it. 120 requests a minute per key;
  too many wrong keys from one address and it's told to wait, as for AI
  keys.
- **FA8 The contract** is described at `/api/farm-apps/v1/openapi.json`
  (OpenAPI 3.1), with a guide in `docs/FARM-APPS.md` and a working sample,
  the soil sampling app in `examples/farm-apps/soil-sampling/`. A breaking
  change gets a new version (`v2`); `v1` keeps working until it's retired
  with notice.

## Farming: the co-op share register (CSR1-CSR10; Codex, delegated by owner, 20 October 2026, not yet reviewed)

From the answer to item 15 in: a factual register and
reconciliation first, with no automated Fonterra minimum-share
calculator. Built by Claude on 20 Oct 2026. The prefix is CSR because CS1-CS3
are custom segments. Nothing here posts to the ledger: the register holds what
the co-ops' statements say, adds it up and checks it never goes below
nothing. Tested in `tests/integration/coop-shares.test.ts`.

**Setup.** A farming organisation whose financial year ends 31 May. The
year is 1 Jun 2025 to 31 May 2026. Two holdings:

| Date | Holding | Entry | Shares | Value | Source statement |
|---|---|---|---:|---:|---|
| 31 May 2025 | Fonterra co-operative shares | Brought forward | 120,000 | 660,000.00 | 2025 financial statements |
| 15 Sep 2025 | Fonterra co-operative shares | Bought | 10,000 | 55,800.00 | Share purchase confirmation |
| 20 Mar 2026 | Fonterra co-operative shares | Sold (entered as 5,000 and 27,500.00) | -5,000 | -27,500.00 | Share surrender statement |
| 31 May 2025 | Ravensdown ordinary shares | Brought forward | 2,000 | 2,000.00 | 2025 financial statements |
| 30 Sep 2025 | Ravensdown ordinary shares | Issued without payment | 1,500 | 1,500.00 | Rebate statement Sep 2025 |

Payments, kept apart from the shares:

| Date | Holding | Kind | Amount | Imputation credits |
|---|---|---|---:|---:|
| 15 Oct 2025 | Fonterra | Dividend | 18,000.00 | 7,000.00 |
| 15 Apr 2026 | Fonterra | Dividend | 12,000.00 | 4,666.67 |
| 30 Sep 2025 | Ravensdown | Rebate | 4,500.00 | |
| 30 Sep 2025 | Ravensdown | Retention | 750.00 | |

- **CSR1 A holding.** One per co-op and share class (Fonterra co-operative
  shares; Ravensdown ordinary shares). A second active "fonterra /
  CO-OPERATIVE SHARES" is refused (case doesn't matter). Farming must be on.
  Bookkeepers and up add and remove; viewers read.
- **CSR2 Opening.** The opening quantity and value are everything dated
  before the year starts. Fonterra opens the year at 120,000 shares and
  660,000.00; Ravensdown at 2,000 and 2,000.00. A brought-forward balance is
  how a register starts: one per holding, dated on or before every other
  movement (a second one, or a purchase dated before it, is refused). Date
  it the day before the first year entered, so it's that year's opening.
- **CSR3 Movements and closing.** The year's movements are listed with
  date, type, quantity, value and source statement. A sale is entered as
  positive numbers and shown negative. Closing is opening plus the year's
  movements: Fonterra 120,000 + 10,000 - 5,000 = 125,000 shares and
  660,000.00 + 55,800.00 - 27,500.00 = 688,300.00. Ravensdown 3,500 and
  3,500.00. In total, opening value 662,000.00 and closing value 691,800.00.
  A purchase on 10 Jun 2026 isn't in this year's closing, and next year
  opens at this year's closing (Fonterra 125,000 and 688,300.00). Quantities
  are summed only within a holding, never across co-ops.
- **CSR4 Never below nothing.** Selling 130,000 Fonterra shares on 1 Aug
  2025 is refused (it holds 120,000 then). So is a sale whose value would
  take the holding's value below nothing. Removing a purchase that a later
  sale relies on is refused the same way. The check runs in date order over
  every movement, not just the year shown.
- **CSR5 Source statements.** Every movement and payment names its source:
  a reference ("Fonterra dividend statement Oct 2025"), a file attached to
  the holding (stored as the holding's files, like any record's), or both.
  With neither, it's refused. A file from another holding, or one that's
  been removed, can't be chosen. A file removed later still shows its name,
  marked removed.
- **CSR6 Dividends, rebates and retentions apart.** Each is its own kind
  and total, and none changes the shares' value. For the year: dividends
  30,000.00 with imputation credits 11,666.67; rebates 4,500.00; retentions
  750.00. Imputation credits are only on dividends: on a rebate they're
  refused. An amount must be above zero.
- **CSR7 A rebate paid in shares.** Ravensdown's 4,500.00 rebate is a
  rebate; the 1,500 shares it issued are a separate "issued without
  payment" movement at the value the statement shows (1,500.00). They're
  entered separately and not linked, so the register doesn't decide how the
  rebate is split between cash, shares and retention. That's the co-op's
  statement and the accountant's call.
- **CSR8 Mistakes.** A movement or payment entered by mistake is removed;
  it's kept in the history but drops out of the register. A holding can
  only be removed when it has no movements or payments left. Once removed,
  the same co-op and class can be added again.
- **CSR9 In the year-end pack.** When farming is on and there's a holding,
  the year-end pack has "Co-op shares.csv": a Shares table (each holding's
  opening, the year's movements, closing, then total opening and closing
  value) and a "Dividends, rebates and retentions" table (each payment, with
  totals for each kind). The files that the year's entries name are in a
  "Co-op share statements" folder, each name starting with its file number
  so two statements with the same name don't clash. A removed file isn't
  included. No farming, or no holdings: neither is in the pack.
- **CSR10 Not built.** No ledger links or proposed postings (they need their own worked examples and tests first). No calculator
  for how many Fonterra shares a farm must hold (the share standard): its
  rules have changed over time and aren't verified, so it's deferred. Tohyee
  doesn't value shares (values are as entered, usually cost) or work out
  the tax on dividends, rebates or retentions.

## Farming: farm team tasks (FT1-FT7; built by Claude 5 Nov 2026 when the owner asked for the missing farm features, Claude's rules, not yet reviewed)

Records only: nothing posts to the books.. Tested in
`tests/unit/farm-tasks.test.ts` and `tests/integration/farm-tasks.test.ts`.

- **FT1 Who a task can be for.** Home farm and Runoff; Tama is farm staff
  on Home farm, Mere on Runoff, Rangi a viewer. A Home farm task can be for
  Aroha (The owner) or Tama, not Mere (not on the farm) or Rangi (can't
  tick tasks off). A paddock from Runoff, or a repeat "daily", is refused.
  Tama adds "Check the trough", from Mon 2 Nov 2026, every week, for Tama,
  paddock 12, pinned on the map. Rangi can't add tasks; Mere can't see
  Home farm's.
- **FT2 Cancelled.** Tama adds "Spray thistles" but can't cancel it
  ("Cancelling a task needs the bookkeeper role or higher"); he can still
  change its note. Aroha (The owner) cancels it: it's kept under Cancelled,
  out of To do, and can't be marked done until a bookkeeper or above opens
  it again (Tama can't). The owner, 5 Nov 2026.
- **FT3 A one-off** is due on its day until done, then it's under Done.
- **FT4 Done.** On Thu 5 Nov, "Check the trough" is overdue (due 2 Nov).
  Tama marks it done for 2 Nov: it's due Mon 9 Nov ("this week"). Sent
  again (a phone's queue), nothing more is kept. Done "for 16 Nov" is
  refused: "This task is now due 2026-11-09". A weekly task done late for
  23 Nov is next due 30 Nov (9 and 16 Nov aren't owed). A monthly task
  from 31 Jan is due 28 Feb, then 31 Mar.
- **FT5 Undo.** Undoing the 2 Nov Done makes it due 2 Nov again; the Done
  is kept with who undid it.
- **FT6 Calendar.** From 5 to 30 Nov: "Move the bull" (Runoff, due 1 Nov,
  not done) on 5 Nov marked overdue; "Check the trough" on 9, 16, 23 and
  30 Nov. Tama, on Home farm only, sees only "Check the trough".
- **FT7 Reminders.** Mere's Android reminders include "Task: Move the
  bull" (told about today, as it's overdue), opening Tasks on Runoff;
  Tama's include "Task: Check the trough". Tasks for nobody in particular
  remind nobody.
- **FT9 Categories (built by Claude 26 Nov 2026 when the owner asked for
  them, not yet reviewed).** A task can have one category, the kind of job
  in the farm's own words, up to 40 letters. Tama adds "Strain the boundary
  fence" with "  Fencing   and gates ": it's kept as **Fencing and gates**
  (spaces tidied, so the same words match another day). A task without one
  has none. Adding a note keeps the category; changing it to "Maintenance"
  keeps the note and the title; an empty category clears it. The form
  offers the categories already on the farm's tasks, and the list can be
  narrowed to one. 41 letters is refused, and Rangi (a viewer) can't set
  one. Nothing is posted.

## Farming: the fuel excise refund (FUEL1-FUEL12; from NZTA's fuel excise duty refunds page, the Land Transport Management (Apportionment and Refund of Excise Duty and Excise-Equivalent Duty) Regulations 2004 and MBIE's table of fuel duties, read by Claude 21 Nov 2026; following common practice, not yet reviewed)

Works out the refund of excise duty and GST on petrol used off the road, for
NZTA's quarterly MR70 claim. It doesn't post anything or send the claim.
Tested in `tests/unit/fuel-refund.test.ts` and
`tests/integration/fuel-refund.test.ts`.

- **FUEL1 What's refunded.** Petrol used off the road, or in an exempted
  vehicle (the regulations' farm vehicles: those used on a road only for, or
  only between parts of, the owner's farming), is refunded at the rate in
  the regulations: **80.5276 cents a litre**. That's petrol excise duty of
  70.024 cents plus GST on it. Diesel carries no excise duty, so it's never
  refunded. LPG and CNG aren't covered here.
- **FUEL2 Petrol and diesel from the books.** For a quarter, Tohyee lists
  every line of an approved bill or a spend money transaction dated in the
  quarter that's coded to an account whose name has "fuel", "petrol" or
  "diesel" in it, or whose description says petrol or diesel. Voided ones
  are left out.
  - A description with "petrol", "unleaded", "ULP", "91" or "95" (as a
    grade) is petrol.
  - One with "diesel" or "DSL" is diesel.
  - Anything else on a fuel account, or a line that says both petrol and
    diesel, is "Not sure": it counts as neither until someone picks. For a
    line with both, mark it petrol and type only the petrol litres.
  - The farmer can change what any line is, or mark it not fuel.
- **FUEL3 Litres.**
  - Litres written in the description ("400L", "400 litres") are used.
    A comma counts only as thousands: "1,250 L" is **1,250.00**, "10,000L"
    is **10,000.00** and "1,250.5 litres" is **1,250.50**. "45,50 L" isn't
    a thousands comma and "0 L" is no figure, so neither is used. For
    1,250 L all used off the road the refund is **$1,006.60**.
  - Otherwise, when the quantity is more than 1, the quantity is taken as
    the litres (fuel bills are usually litres × price per litre).
  - Otherwise the litres are blank and must be typed.
  - Typed litres always win.
  - A petrol line with no litres stops the claim being worked out.
- **FUEL4 Petrol bought without a line in the books.** Petrol on a fuel card
  statement or bought personally can be added by hand: date, description and
  litres.
- **FUEL5 Bulk tanks.** Petrol used = petrol in the tank at the start of the
  quarter + petrol bought − petrol in the tank at the end. The start is last
  quarter's end, unless typed. With no tank, both are nil. Start 200 L,
  bought 1,000 L, end 300 L: **900 L used**. If more is in the tank at the
  end than could have been there, the claim isn't worked out.
- **FUEL6 Splitting by usage.** The farm lists what uses petrol: quad bikes,
  motorbikes, side-by-sides, tractors, generators, pumps, chainsaws and
  other small engines, and road vehicles. Each one says whether it's
  licensed for general use on the road and isn't an exempted farm vehicle.
  For each quarter the farmer gives each one's share of the petrol used, in
  per cent (from the logbook or tank records), starting from last quarter's
  shares.
  - Shares for things not licensed for the road are claimed; road vehicles'
    shares aren't.
  - Shares can't add up to more than 100%. Under 100%, the rest isn't
    claimed, and Tohyee says so.
- **FUEL7 The refund.** 900 L used; quad bikes 60%, generator 10%, ute
  (licensed for the road) 30%:
  - Off-road petrol: 900 × 70% = **630 L**.
  - Refund: 630 × $0.805276 = **$507.32**, of which GST is $507.32 × 3/23 =
    $66.17 and excise duty $441.15.
  - Litres are to 2 decimal places, money to the cent.
- **FUEL8 Diesel shown, not claimed.** Diesel lines are listed with their
  litres so the split between petrol and diesel can be checked. They aren't
  in the claim.
- **FUEL9 When to claim.**
  - Quarters end 31 March, 30 June, 30 September and 31 December.
  - A claim is due within three months after the quarter ends (30 June for
    the March quarter). After that, NZTA takes 10% off.
  - A quarter that ended more than two years ago can't be claimed.
  - Tohyee shows the due date and warns when it's late or too old.
- **FUEL10 Registering.** NZTA needs the claimant registered before the
  first claim. Tohyee says so and doesn't record it.
- **FUEL11 In the books.** The refund includes GST on the excise. Following
  common practice, the refund received is coded back to the fuel account
  with GST at 15%, so the GST already claimed on that part of the petrol is
  paid back. Tohyee shows this and doesn't post anything. That's only for
  a GST-registered organisation that claimed GST on the petrol; others code
  it with no GST (TXF5).
- **FUEL12 What it doesn't do.**
  - The ACC levy on petrol.
  - LPG and CNG.
  - Regional fuel tax.
  - Diesel road user charges refunds.
  - Lodging the MR70.

## Farming: the farm timeline, grazing history import and farm words (TL1-TL5; built by Claude 5 Nov 2026, common NZ practice, not yet reviewed)

Nothing here posts or changes a head count. Tested in
`tests/integration/farm-timeline.test.ts`.

- **TL1 One list.** Ewes added 1 Jun into A, moved to B 10 Jun, weighed
  68.5 kg 11 Jun, drenched 12 Jun, scanned 140% 20 Jun, 10 sold 25 Jun; a
  typed "Cattle" grazing in C 5-15 Jun; A sprayed 22 Jun with 7 days'
  grazing withholding: nine lines, newest first, the spray saying "not
  safe to graze for 7 days".
- **TL2 Filters.** The Ewes alone: their six. Paddock A: the spray, the
  move out of A and the Ewes added into A. Paddock B, treatments only: the
  drench given while the Ewes were in B. The latest 3: three lines and
  "more".
- **TL3 Grazing history.** Steers (a mob record) A 1-10 Mar and B 10-20
  Mar become two "moved" events; Steers in C 15-25 Mar overlaps B and is
  refused. Typed "Heifers" in C 1-5 Mar is kept; a second Heifers row in
  C 4-8 Mar overlaps it and is refused. A paddock not on the farm, or a
  row with no day out, is refused with its reason.
- **TL4 No head count change.** After the import Steers still have 50
  head and aren't in a paddock now; the file can't be imported twice.
- **TL5 Farm words.** "Herd" for mob, "Milkers" for mixed-age dairy cows
  and "Shift" for move show on the screens only; the mob's class is still
  mixed-age cows. An unknown word is refused; a blank goes back to the
  standard word; only admins change them.

## Operations and farm fixes (OPF1-OPF6; 25 Nov 2026; following common practice, not yet reviewed)

Made-up examples. A job for "Harbour Bakery" (Wilfred is the staff member,
as JV1-JV9), and a farm with two blocks, Home and Runoff.

- **OPF1 Visit times don't depend on the server's time zone.** Wilfred
  starts a visit at 8:00 on Thu 15 Oct 2026 (NZ daylight time) and finishes
  at 11:30. That's **210 minutes**, confirmed as 3 h 30 m dated 15 Oct,
  whether the PostgreSQL server runs in UTC or in New Zealand time. A finish
  at or before the start is refused ("A visit finishes after it starts"), in
  the morning and the afternoon alike. Visit times are read back as UTC
  instants (for example 2026-10-14T19:00:00.000Z), and Home's Jobs card
  counts a visit by its New Zealand day. The person on site signs once the
  visit has started or finished, and only once: a cancelled or not-yet-
  started visit can't be signed for, and a second signature is refused
  ("already signed for by Mere"). Once a visit is finished its checklist
  stays as it was at Finish, so "finished with items open" stays true;
  anything done later goes in a note. Nothing is posted.
- **OPF2 One unit per product's count.** Teat sealant is counted in "each":
  48 received, then counted at 40. "Received 2 L" is refused: "Teat sealant
  is counted in each. Enter it in each." On hand stays 40 each, and a later
  treatment of 8 each brings it to **32 each**. A product counted in litres
  takes L or mL (5 L received, 500 mL used: **4.5 L**); one in kg takes kg
  or g. The first stock entry sets the unit (a later entry in another unit
  can't re-base it). An older entry in another unit, saved before this
  check, isn't dropped: it's listed as not in the amount on hand, and a
  count sets it right. Small amounts aren't rounded away: 0.4 mL is
  0.0004 L. Moving 1 L of oral drench from Home onto Runoff's "Oral drench",
  counted in kg, is refused: one count can't add litres to kilograms.
  A treatment on Home can't take stock off a product kept on Runoff.
  Records only; nothing is posted.
- **OPF3 Sent twice, recorded once.** "Received 5 L" sent from a phone, and
  sent again because the reply was lost, is one entry: on hand 5 L, not
  10 L. The same for a move of 2 L to Runoff: Home 3 L, Runoff 2 L. The
  same id sent with different details is refused and nothing changes. Two
  entries sent without an id (two real deliveries) are two entries. Adding
  "Oral drench" to Home's cabinet when Home's register already has one is
  refused; a resend of the same add is the same product. Medicine stock
  entries and moves go through the device's queue like other farm work, and
  the Medicines page opens with no signal.
- **OPF4 Treatments from Log take stock off.** On Log, a treatment of 200
  head with Oral drench picked from the cabinet, 4 L used, given at 7:30,
  takes 4 L off the cabinet (5 L to **1 L**) and counts withholding
  from 7:30, the same as recording it on Mobs. A product typed instead of
  picked is kept on the treatment only, as before.
- **OPF5 An expired quote isn't accepted by signing.** A quote dated 5 Jan
  2026, valid until 31 Jan 2026, can't be sent to accept online after 31 Jan:
  "QU-0007 expired on 31 Jan 2026. Copy it to make a new quote with a new
  expiry date, then send that." A quote valid for 5 more days is sent with a
  link that works for 6 days (to the end of its last day), not the usual
  30; one with no expiry date keeps the usual 30. If a link sent earlier is
  signed after the expiry date, signing doesn't accept the quote: "expired
  on 31 Jan 2026, so it can't be accepted now. Ask the business for a new
  quote." Nothing is posted. (Whether a business may choose to honour an
  expired quote anyway is left for the owner; today it copies the quote.)
- **OPF6 A report that may need notifying isn't left with the reporter.** A
  farm worker reports "Crushed in the yard" on Home farm and answers yes to
  the hospital question. The organisation's owners and admins (not the
  reporter) are each emailed once: the report's title, farm and date, and
  WorkSafe's number (0800 030 040), never the restricted injury details.
  Until someone records telling WorkSafe, or closes it, the report is first
  on Today for the people who keep the safety registers ("WorkSafe?").
  Closing it with no notice recorded asks first ("Close it anyway, because
  it didn't need notifying?"), and the report keeps that it was closed with
  no WorkSafe notice recorded. The hospital question now asks what s 23(1)(b)
  of the Health and Safety at Work Act 2015 asks: whether the injury or
  illness needed, or would usually need, admission for immediate treatment,
  even if they didn't go; the serious-injury question names infections
  caught through work, such as leptospirosis. Tohyee still never tells
  WorkSafe itself, and doesn't decide whether an event is notifiable.
