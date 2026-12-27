# Worked examples: AI connections

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

Tests for some of these examples (the rest are named beside each example):

- `tests/integration/ai-farm-workspace.test.ts` (AIW1-AIW9, not yet approved)

### Full access outside banking (approvals decided by the owner)

A Full access key can also do day-to-day accounting outside
banking, through the same services as the screens, so each action posts what
the screen would (credit notes CN1-CN9, supplier credit notes, overpayments,
purchase and sales orders, quotes, repeating documents, items, tracking, the
chart, budgets, fixed assets FA1-FA9, expense claims EC1-EC9). It never
deletes, voids, archives, switches off, pauses, disposes of an asset or rolls
back a depreciation run, and payroll, lock dates, GST filing, users, roles and
settings stay out. A document an approval rule covers is approved by people
only, as AW13.

Setup as AIB (owner, Full access key "Claude"); customer Koru Ltd with
INV-0001 (115.00, I1); supplier Kauri Supplies.

- **AIF1** Claude makes a credit note for Koru Ltd, one line 20.00 + GST on
  4000 (23.00), approves it (Dr 4000 20.00 / Dr 2100 3.00 / Cr 1100 23.00, as
  CN2) and applies 23.00 to INV-0001: INV-0001 has **92.00** due. Retrying
  each call with the same key does nothing more.
- **AIF2** A purchase order for Kauri Supplies of 500.00 + GST is approved by
  Claude (no rule covers it). With the rule "Over $1,000" for purchase
  orders, Claude's approve of a 1,150.00 one is refused: "This purchase order
  needs a person's approval (rule: Over $1,000)." (AW13).
- **AIF3** Claude adds item "CONSULT" (service, 150.00, 4000, GST) and an
  account 6125 "Fuel cards" (expense), then edits both. Sending `isActive:
  false` with an edit changes nothing: they stay active.
- **AIF4** With the FA1 type "Computer equipment" (1620, 1630, 6300, DV 50%),
  Claude registers the FA laptop typed in (cost 2,000.00, bought 10 May 2026)
  and runs depreciation to 31 May 2026, as FA3: Dr 6300 **83.33** / Cr 1630
  **83.33**. The preview before shows the same and posts nothing.
- **AIF5** A Make and post key can read credit notes, quotes, items and the
  rest, but every tool here that changes anything is refused, and so is
  reading expense claims (people's own spending).
- **AIF6** A refund of 23.00 paid to Koru Ltd for a second approved 23.00
  credit note, from 1000, posts Dr 1100 23.00 / Cr 1000 23.00 (as CN8).
- **AIF7** (as the asset types page does; not yet reviewed)
  With no asset types set up, Claude adds "Plant" (1640, 1650, 6300, SL 20%)
  with create_fixed_asset_type and renames it "Plant and machinery" at 25%
  with update_fixed_asset_type. The page's checks apply: the accumulated
  depreciation account can't be the asset account, the expense account must
  be an expense account, a rate is needed unless there's no depreciation,
  names are unique, and accounts can't change once the type has assets. It
  can't archive a type. A Make and post key can't use either tool, and a Full
  access key whose owner is now an admin works as Make and post. Audited as
  the page's changes are.
- **AIF8** (the Income tax page's rules, ITX11 and ITX14)
  Claude registers a new machine costing 100,000.00, bought 1 May 2025 and first available 1 June 2025, with
  taxDetails SL 20%, new, Investment Boost: the answer shows the 2026 income
  year's boost **20,000.00** and depreciation **13,333.33** (ITX14 for 10
  months). Investment Boost is refused, and nothing is registered, when the
  asset isn't ticked as new, was first available before 22 May
  2025, or is low-value or not depreciable. update_fixed_asset changes tax
  details with taxDetails.version from get_fixed_asset; fields left out keep
  what's saved.
- **AIF9** With the machine and a new 2,500.00 desk (DV 25%
  from July 2025, boost then turned off), the 2026 workpaper has Investment
  Boost **-20,000.00** and tax depreciation **-13,802.08** (13,333.33 +
  468.75). get_fixed_asset and list_fixed_assets show taxDetails to owners
  and admins only.

## The AI's farm workspace (AIW1-AIW14; AIW1-AIW9 chosen with the owner on 14 Oct 2026, AIW10-AIW14 by Claude on 19 Oct 2026; not yet reviewed)

Tested in `tests/integration/ai-farm-workspace.test.ts`. The owner chose: people
bring their own AI, chatting in its own app; the AI organises messy data its
own way and suggests livestock movements for a person to accept; staff pay is
shown only to someone with payroll access. Nothing here posts to the books.

- **AIW1** The farm notebook keeps notes by category (history, goals,
  people, how we farm, places and paddocks, other). People and the AI add
  and edit them; notes the AI writes are marked "Written by AI". Only people
  archive notes.
- **AIW2** A look-only AI key reads the notebook but can't add to it; a
  "Make drafts" key can.
- **AIW3** People drop in files as they come (CSV, TSV, text, JSON, Excel;
  up to 10 MB). Other kinds are refused with what to save them as.
- **AIW4** The AI reads a file as text. An Excel workbook comes as
  "## Sheet: name" then CSV, with dates as YYYY-MM-DD. Long files are read
  in parts.
- **AIW5** The AI makes its own tables with typed columns (text, number,
  date, boolean) and fills them. A row that doesn't fit is refused (a date
  "1 Aug", or a column that isn't there), so the table stays clean.
- **AIW6** Queries total by up to three columns (dates by day, month or
  year), with filters. Sums are exact: calves of 32.5, 35.25 and 30.1 kg
  total **97.85**, not a floating-point near miss.
- **AIW7** The AI's reports are Analytics reports:
  its tables are in Analytics as `tohyee_ai_<name>` and it builds over them
  with create_analytics_dashboard. The older dashboards (up to 12 tiles over
  the AI's tables) can still be read and moved to Analytics, but an AI can
  no longer make or change one: save_ai_dashboard is gone.
- **AIW8** Livestock movements the AI finds are suggestions, with the
  evidence. Nothing is recorded until a person accepts one; accepting
  records it like any movement, with the same checks, and it counts in the
  head count and valuation. A suggestion is accepted or declined once.
- **AIW9** Staff: every AI sees names, jobs, start and finish dates and who
  people report to. Pay (basis, salary, hourly rate, hours) is included only
  when the person whose AI key it is has payroll access in Tohyee. IRD
  numbers, bank accounts and dates of birth are never given out.

- **AIW10 Which farm.** The soil, fertiliser and pasture tools take a
  farm; with only one active farm the AI can leave it out. With two or
  more, it's told to say which (list_farms_and_paddocks lists them).
- **AIW11 Soil tests and fertiliser, read only.** The AI reads soil tests
  as the lab reported them (each paddock's latest and the tests
  themselves), the fertiliser products, the plans and one plan's versions,
  purchases, applications and plan against actual. It's told Tohyee
  doesn't judge results high or low, and to leave agronomic advice to the
  farm's adviser.
- **AIW12 Working out an application, saving nothing.** Given a product,
  a paddock (its effective hectares) or hectares, a rate and optionally
  prices, the AI gets FB2's sums: paddock 12, 20.00 ha of urea (46% N) at
  100 kg/ha, 780.00/t, spreading 25.00/ha: **2.000 t; 46.0 kg N/ha; 920.0
  kg N; product 1,560.00; spreading 500.00; total 2,060.00**. 15 ha at 80
  kg/ha with no prices: **1.200 t, 36.8 kg N/ha, 552.0 kg N**, no costs.
  The answer says nothing was saved. Tohyee never suggests a rate.
- **AIW13 Pasture.** The AI reads the farm's cover on a date (PF3, PF4),
  the readings, grazings and supplements fed, with estimates marked.
  Paddock 12 (20.0 ha) at 2,500 measured and 14 (15.0 ha) at 1,900 by
  satellite: **2,243 kg DM/ha, 78,500 kg DM, 1 estimate**.
- **AIW14** With Farming off, the tools say so.

### Changes in equity layouts (CEL1-CEL5, as on cash flows; the details are Claude's calls, not yet reviewed)

Tested in `tests/integration/equity-layouts.test.ts`. Owner funds in
**500.00** on 1 Jul 2025 (the year before). In the year to 31 Mar 2027:
owner funds in **3,000.00**, sales **8,000.00** and accounting fees
**1,500.00** (all through the bank) and drawings **1,200.00**. The
standard statement: equity at the start **500.00**; net profit
**6,500.00**; owner funds introduced **3,000.00**; owner drawings
**(1,200.00)**; equity at the end **8,800.00**, which is the balance
sheet's.

- **CEL1** A layout is rows in order: headings, and groups of the
  statement's lines (net profit, or an equity account's movement), shown
  as one line or with their lines under them, between equity at the start
  and equity at the end. Example: "Profit for the year" (net profit)
  **6,500.00**, then "Owner contributions (net)" (owner funds and
  drawings) **1,800.00**. Equity at the start is still **500.00** and at
  the end **8,800.00**.
- **CEL2** Nothing is lost: a line the layout doesn't place shows on its
  own line after the layout's rows, in the standard order. A layout with
  only "Profit" still shows owner funds **3,000.00** and drawings
  **(1,200.00)**, and **8,800.00** at the end.
- **CEL3** A line can be placed once. Placing it twice, an account that
  doesn't exist, or one that isn't an equity account is refused when the
  layout is saved.
- **CEL4** A hidden group isn't shown but still counts. A row's note shows
  under it; a text block prints where it is. Equity at the start and at
  the end can be renamed but are always there, and the end is always the
  start plus every line.
- **CEL5** Set as default layout makes Reports › Changes in equity and the
  annual financial statements' statement of changes in equity use it,
  this year and last year, with Edit layout beside it. A changes in equity
  custom report saved as a list (CRS1) stays a list and can't be the
  default layout.
- **CEL6** (following common practice, not yet reviewed) The same on
  Changes in equity: "Drawings" dragged from the group Owners to another
  group, or sent with "Move to", moves in one step with its amount
  unchanged, and equity at the end doesn't change.

### Shopify sales when sent (SWS1-SWS9, 10 Nov 2026: "we are including sales in sales that have not been sent")

The owner chose: invoice when paid (so GST is counted then, as the GST Act's
time of supply is the earlier of the invoice and the payment), with what
hasn't been sent held in Income in advance until Shopify marks it sent,
line by line. Tested in `tests/integration/sales-when-sent.test.ts`. The
details are Claude's calls, not yet reviewed.

Setup: Glenmore Ltd as in SPC11 (GST registered, prices include GST,
clearing account 1010, sales 4000, shipping 4000), with **Sales when
sent** on and Income in advance **2350** (a current liability). Order
, paid on 1 Nov: Paw pendant (a stock item, average cost **20.00**)
**115.00**, Impression kit (a non-stock item) **23.00** and shipping
**11.50**; total **149.50**.

- **SWS1** Paid: the invoice is dated 1 Nov for **149.50** with GST
  **19.50**, so the GST return for 1 Nov counts it as before. Its lines
  for things to be sent go to **2350**, not sales, and carry no item, so
  no stock moves yet: pendant **100.00**, kit **20.00**, shipping
  **10.00**. Sales is **0.00**.
- **SWS2** The kit is sent on 3 Nov (a Shopify fulfilment with the kit's
  line): Dr 2350 **20.00** / Cr 4000 **20.00**, dated 3 Nov. Shipping
  counts with the first thing sent: Dr 2350 **10.00** / Cr 4000
  **10.00**. 2350 holds **100.00**.
- **SWS3** The pendant is sent on 20 Nov: Dr 2350 **100.00** / Cr 4000
  **100.00**, and one pendant comes out of stock at its average cost,
  Dr cost of goods sold **20.00** / Cr inventory **20.00**, both dated
  20 Nov. 2350 is back to **0.00**.
- **SWS4** Part of a line: two pendants (**230.00**, **200.00** net),
  one sent: **100.00** to sales and one out of stock; the second later
  takes the rest, **100.00**. A line that doesn't need shipping (Shopify
  says so) is sales when paid, as before.
- **SWS5** Refunded before it's sent: the credit note's line for the
  pendant goes to **2350** with no item (it was never taken out of stock):
  Dr 2350 **100.00**, Dr GST **15.00**, Cr 1010 **115.00**. The pendant
  then has nothing left to send, so nothing more happens to it. A refund of
  something already sent is as SPC14.
- **SWS6** Part refunded before it's sent (a **57.50** goodwill refund on
  the unsent pendant): the credit note line, **50.00**, goes to 2350, and
  when the pendant is sent the **50.00** left goes to sales.
- **SWS7** Whatever's left: when a line has nothing left to send, anything
  still held for it goes to sales (or back), so 2350 always clears.
- **SWS8** Sent before it's paid: the sale counts on the invoice date. A
  cancelled fulfilment counts for nothing (one cancelled after it was
  counted is reversed: SPF13). A fulfilment is counted once.
- **SWS9** Only orders brought in while Sales when sent is on are held.
  Turning it off leaves orders already held to be counted when sent.
  Journals it posts say they came from Shopify and can't be corrected by
  hand. Not for WooCommerce yet.
- **SWS10** Shopify never marked it sent (10 Nov 2026: "if it is an old order and shopify is wrong we should be able to say it has been sent and finished"): a bookkeeper chooses **Mark as sent** on an order still
  held, with the day it went. Everything left to
  send counts as sent that day, as a fulfilment would: Dr 2350 **130.00** /
  Cr 4000 **130.00** and one pendant out of stock at **20.00**. The sync log
  and audit trail say who marked it. A fulfilment Shopify records later
  finds nothing left and counts for nothing. An order not yet invoiced, or
  holding nothing, can't be marked.
- **SWS11** Sales › To send (10 Nov 2026: "we need to see live"):
  every Shopify order not yet fully sent, oldest first, with its customer,
  invoice and total. Not sent or part sent comes from Shopify's own status
  (so it shows with Sales when sent off too), or from what's held when it's
  on, with the amount held, the total held and Mark as sent (SWS10). A
  sent or cancelled order isn't listed.

### Sales when sent for orders invoiced without it (SWS12-SWS14; the details are Claude's, not yet reviewed)

Tested in `tests/integration/sales-when-sent.test.ts`.  as in SWS1:
pendant (stock) 100.00 + GST, kit 20.00 + GST, shipping 10.00 + GST.

- **SWS12** An order whose sales order was made before Sales when sent was
  on (placed 1 Nov, unpaid) and is invoiced after it's on (paid 2 Nov): the
  invoice is as before (149.50, all to 4000 Sales, the pendant's stock off,
  cost of goods sold **20.00**), and one journal on the invoice date moves
  what's to be sent, **130.00**, from Sales to Income in advance. Sending
  the pendant on 3 Nov moves **110.00** back (the pendant and, with the
  first thing sent, the shipping), with no more stock off: held **20.00**.
- **SWS13** An order invoiced in full to sales while it was off, not yet
  fully sent: turning it on doesn't change it. Settings › Revenue
  recognition lists such orders (order, invoice, date, Shopify's status,
  total) with **Apply Sales when sent to these orders**. Applying marks
  them; the next sync holds what each still has to send, in one journal per
  order on its invoice date, logged against its invoice. The invoice and
  its payment don't change (it may be in a payout already).
- **SWS14** What Shopify had already sent stays in sales and isn't counted
  again; the shipping is held only if nothing has been sent.  with the
  pendant sent on 1 Nov: **20.00** (the kit) is held; when the kit is sent
  on 4 Nov it moves back, and sales are **130.00** again.

### Archived orders in To send (SWS15; the details are Claude's, not yet reviewed)

- **SWS15**  (not sent) (not sent) are on Sales › To send.
  In Shopify  is archived is fulfilled, both without
  Shopify's "changed since" search returning them again. At the next sync
  Tohyee reads every order still on To send again (up to 25 a sync, the
  longest unread first), so  goes as sent goes as archived:
  To send is empty. Brought back from Shopify's archive,  is listed
  again. With sales when sent on,  is held in Income in advance and
  then archived in Shopify: it **stays listed** with what's held, so a held
  amount is never hidden; Mark as sent still clears it (SWS10). Nothing
  posts.

### Covers from paddock photos (AIW15-AIW19, by Claude on 30 Oct 2026; not yet reviewed)

Tested in `tests/integration/pasture-photos.test.ts` and
`tests/unit/pasture-photo-calibration.test.ts`. Nothing here posts to the
books. The figures are made up.

- **AIW15 Looking.** A Look only key lists the photos with no estimate on
  its person's farms (an owner's sees every farm, an assigned viewer's only
  theirs) and gets one as an image. It isn't given where the phone was or
  any reading. A photo on another farm is "not found".
- **AIW16 Proposing.** Only a Make drafts key (and a bookkeeper or higher)
  proposes: paddock 8's photo, **2,100 kg DM/ha, fairly sure, "Even
  ryegrass about 8 cm, some clover"**. It's a proposal, not a reading:
  readings don't change. One per photo; the same idempotency key finds the
  first; over 20,000 is refused.
- **AIW17 A person decides, once.** Changed to **2,350**: a reading of
  2,350 dated the photo's day, method "AI estimate from a photo, not
  measured", counted as an estimate, its source saying the AI proposed
  2,100. Accepted as proposed: a reading at the AI's figure. Declined (with
  an optional reason): no reading. Paddock 7's photo was taken with a plate
  meter reading of 2,450, so its estimate (2,250) can only be **kept for
  comparison**, not made a second reading. A decision can't be changed.
- **AIW18 Beside other readings.** Paddock 7: photo estimate 2,250; plate
  meter 2,450 the same day; satellite 2,000 two days later. Within 2 days:
  "Photo estimates were **200 kg DM/ha lower** than plate meter readings on
  average, over 1 check within 2 days", and **250 higher** than satellite.
  Within the same day, only the plate meter. Declined estimates are left
  out; nothing is adjusted.
- **AIW19 The sums.** Three checks within 2 days, differences −400, −101
  and +150: average **−117** (−351 ÷ 3), average size **217** (651 ÷ 3,
  half up to the kg), range 400 lower to 150 higher. Each estimate takes the
  nearest reading of each method; on a tie, the one on or before the photo,
  then the latest recorded.

### Photos left for the AI (AIW20-AIW21, by Claude on 9 Dec 2026; following common practice, not yet reviewed)

An AI app's own workspace often can't reach the Tohyee server, so it can't
send a photo it holds. A person leaves the photos in Files for the AI
instead, and the AI looks at each one there.

- **AIW20 Looking at a photo.** Jess leaves dog.png in Files for the AI.
  read_ai_upload answers with the file's details and the picture itself, so
  a Look only AI can see it. The AI works out where it belongs (an order
  number in the shot, the note typed with it, or the person's word) and puts
  it there by the same id: add_workshop_job_photos' uploadId for a workshop
  job, add_analytics_image's for a report. big.png, a little over 5 MB, is
  refused: "big.png is 5.0 MB: pictures over 5 MB can't be looked at here.
  It can still be attached by its uploadId". Looking changes nothing: the
  file stays in the list until a person removes it.
- **AIW21 A camera photo goes up smaller.** Picking wax.jpg (4.2 MB,
  4032 × 3024) on the Files for the AI screen sends a JPG copy 1600 × 1200,
  as farm photos are sent. A JPG of 1 MB or less, and any PNG, goes up as it
  is. Picking 40 at once shows "Adding 3 of 40…" as they go.

### Photos shared from the Android app (AIW22-AIW24, by Claude on 15 Dec 2026 when the owner said "Do an android version"; following common practice, not yet reviewed)

Tested in `tests/unit/native-share.test.ts`, and on an emulator by
`.github/workflows/android-app.yml`. Not yet tried on a real Android phone.
The iPhone's Share Sheet shortcut sends photos with a key; the Android app
is already signed in, so it needs none.

- **AIW22 Share › Tohyee.** In her phone's gallery Jess selects 3 photos of
  wax impressions and taps Share › Tohyee. Tohyee opens on the page she was
  on and asks "Add 3 photos to Files for the AI? They go to Glimmers By
  Jess." She types "order 1263" and taps Add them: "Sending 2 of 3…", then
  "3 photos added to Files for the AI in Glimmers By Jess." Each is in
  Files for the AI with the note "order 1263", named
  shared-20261215-101502-1.jpg to -3.jpg, sent as the Files screen sends a
  picked photo (AIW21). No job is changed: she or her AI attaches each one
  afterwards (AIW20). Not now deletes the app's copies and adds nothing.
- **AIW23 What the app takes.** Only pictures, only from another app, at
  most 20 a share and 25 MB each. Sharing 23 photos offers 20 and says "3
  items were left out". A JPG or PNG is kept as it is; a HEIC or WebP photo
  is saved as a JPG (Android 9 or later; on Android 7 and 8 it's left out).
  Tohyee isn't offered when text, a PDF or a video is shared. The app asks
  for no storage permission: Android lends it each picture for the share.
  A page can't point the app at a file.
- **AIW24 Who and where.** The photos go to the organisation that's open,
  under the person's own sign-in, by the Files screen's own route, so the
  same rule applies: bookkeepers and above. A viewer sees "Only bookkeepers
  and above can add files for the AI in Glimmers By Jess." and nothing is
  sent. If the second of 3 fails (no signal), the first stays added, and
  Try again sends the other 2, not all 3. Shared before signing in, or
  before an address is saved, the photos wait in the app until a signed-in
  page asks for them; closing the app drops them.

## The AI's Analytics reports (AIA1-AIA9, by Claude on 5 Nov 2026 when the owner said "Yes buddy you can do it. You are ai and you know what you need."; not yet reviewed)

Tested in `tests/integration/ai-analytics-dashboards.test.ts` and
`tests/unit/analytics-dashboard-history.test.ts`. Nothing here posts to the
books. The sales are made up: Otago 2 at 10.00 on 5 March and 1 at 0.20 on
1 April, Canterbury 1 at 0.10 on 9 March.

- **AIA1 Seeing the tables.** A Look only key lists the Analytics tables
  the person can use, each with where it comes from ("File: Sales", Tohyee
  books, Shopify, Google Analytics and so on), its fields with their types,
  and its saved values. The first page has a short guide: what each chart
  needs, the filter tests for each kind of field, the date choices.
- **AIA2 Asking a question.** Sales by region (quantity times price) is
  **Otago 20.20, Canterbury 0.10**, exact. With the dates 1 to 31 March on
  the order date: **Otago 20.00, Canterbury 0.10**. Adding up a text field
  is refused: "region isn't a number". Nothing is saved.
- **AIA3 Making a report.** A Make drafts key makes "Sales" with Sales by
  region (bars) and Orders (a key figure: **3**). It's under Analytics ›
  Reports for everyone who can see reports, saved as the key's owner.
- **AIA4 A broken tile is refused.** A tile grouped by a field that isn't
  there ("colour") is refused: "Sales by month: Group by: there's no
  column called colour. Nothing was saved." So is a pie with two values. No
  report is made.
- **AIA5 Changing a report.** The AI adds Sales by month first, renames
  Sales by region and makes it full width. Only the tiles it adds or changes
  are run. It names the version it read; if someone has saved since, it's
  refused and told to read the report again.
- **AIA6 Edit history.** Each save is kept: version 1 "Made the report with
  2 tiles" and version 2 "Added "Sales by month"; Changed "Sales by region
  (all time)"", both "via AI key "owner-drafts"" and marked as made through
  the AI.
- **AIA7 Putting a version back.** A person opens History and puts version
  1 back. It's saved as version 3, "Put back version 1", by them (not
  through the AI): the report has Sales by region and Orders again. A
  person's own save is kept the same way ("Renamed to "Sales report"").
- **AIA8 Who sees what.** A Look only key can't make or change reports. A
  member who works on one farm can't ask the farm tables a question or put
  them on a report. Another organisation's reports and sales (Waikato,
  495.00) never show. With Analytics off, the tools aren't offered and say
  why. The AI never deletes a report, takes a tile off, or changes sharing,
  sources, folders, slicers, pages or images.
- **AIA9 Refreshing the data.** A new sale (Canterbury 3 at 1.00) is added
  to the file. The owner's AI refreshes the report's sources: Sales,
  **4 rows**, with when it started and finished, and Canterbury is now
  **3.10**. The report's freshness shows the same finish time. A table
  nothing loads is skipped with the reason. A bookkeeper's AI can't refresh
  (owners and admins only, as in Tohyee). A source already loading is
  refused, "That source is already loading.", and nothing starts. The
  source's settings are unchanged.

## AI: a person approves voids, deletes and roll-backs (AIH1-AIH7; built by Claude 14 Nov 2026, neither other accounting software nor ERP software has an equivalent, the details are Claude's, not yet reviewed)

At Full access an AI voids, deletes, removes and rolls back in two calls: the
first shows what it acts on, the second (with the hash from the first) does
it. An owner can have a person approve the second step.

Made-up invoice: INV-0042 to Aroha Made-up, 100.00, approved.

- **AIH1** Off (as every organisation starts): the AI previews INV-0042,
  calls again with the hash, and the invoice is **voided**. Nothing changes
  from before.
- **AIH2** An owner turns on "A person approves the AI's voids, deletes and
  roll-backs". The AI previews INV-0042 and calls again with the hash. The
  invoice stays **approved**. The AI is told it is waiting for a person, and
  the AI page shows "Void an invoice" with the same preview (INV-0042,
  100.00, approved), who asked and through which key. Asking again is the
  same request, not a second one. Bookkeepers and up see a notice in the top
  bar.
- **AIH3** A bookkeeper clicks Approve. The invoice is **voided** on the date
  the AI gave, by the bookkeeper (the history shows them, through the AI
  key, approved in Tohyee). The AI, asking again, is told it was approved and
  gets the tool's own answer. A viewer can't approve or decline.
- **AIH4** Declined: INV-0042 stays **approved**, and the AI, asking again, is
  told it was declined and not to ask again unless the person says so.
- **AIH5** Someone voids INV-0042 on the screen before the request is
  approved. Approving then does nothing: the tool's own check sees it has
  changed, the request shows "Couldn't be done", and nothing is posted.
- **AIH6** Previews, and everything that isn't a void, delete, removal or
  roll-back, go ahead as always. An AI discarding its own unposted draft
  journal has no second step and isn't held. Turning the setting off puts
  AIH1 back; a request already waiting can still be approved or declined.
- **AIH7** (following common practice, not yet reviewed) What the person sees
  is the record and everything the AI asked for, in words. Books locked to
  31 May 2026, and the AI asks to unlock them: "Lock date: 31 May 2026 → no
  lock date, so every period is unlocked", with its reason. A payment, refund
  or application shows its own date and amount as well as the document it's
  on; selling an asset shows its proceeds. A request that can't say what it
  acts on isn't left for a person: the AI is told a person can do it in
  Tohyee.

## AI agent accounts (AGT1-AGT14; built by Claude 13 Dec 2026 for issue #222: a separate account for an AI on its person's own email address, not the person's account, is the owner's; the details follow common practice, not yet reviewed)

Wiremu Kelly (wiremu@example.co.nz) is an Owner. Jade Tane is a bookkeeper.

- **AGT1 An account of its own.** Wiremu connects Claude. Claude gets an
  agent account that belongs to Wiremu: its own login record, its own
  name, "Claude (AI agent of Wiremu Kelly)", and its own address-shaped
  label, wiremu+claude@example.co.nz (Wiremu's address with "+claude";
  "-2" is added when that's taken). It needs no mailbox: Tohyee never
  sends to that label, and anything meant for it goes to Wiremu (AGT4).
  It has no password, two-step sign-in, passkey or Google sign-in, and
  the database refuses a session or setup link for it, so nobody can
  sign in as it. Its address at the sign-in page gets the same answer as
  one nobody has. It can't be a server admin.
- **AGT2 Whose it is.** A person makes agent accounts only for themself,
  up to 20, each with its own name (40 characters at most). Only they can
  rename one or turn it off. Server admins' Users list shows people, not
  agent accounts.
- **AGT3 What works as it.** A key made on the AI page, and an AI app
  that signs in, each work as one agent account: one Wiremu already has,
  or a new one named after the key or app. The key is still Wiremu's: it
  works only while his login is on and he's a member, and his password or
  two-step reset ends it, as before. One app sign-in for several
  organisations is one agent account in all of them.
- **AGT4 A member with its own role.** The agent account joins each
  organisation its key or sign-in is for, with Wiremu's role then
  (Owner). It shows in People and roles as "AI agent", working for
  Wiremu, and an owner or admin can change its role or give it
  time-limited access like anyone's. It never works above its person's
  role now: Jade's agent account raised to Owner still works as a
  bookkeeper. It doesn't count as the owner an organisation must keep, it
  isn't an approver, signer or someone to give a task or timesheet to,
  and its address can't be invited.
- **AGT5 When it works.** Only while its person's login is on and they're
  a member with access now, the agent account is on, and it's a member
  with access now. The level chosen (look only, make drafts, make and
  post, full access) is capped by the role in AGT4.
- **AGT6 History.** What it does is recorded as the agent account (its
  own user and address), with "via AI key ..." or "via AI app ..." as
  before. Wiremu's own work stays Wiremu's.
- **AGT7 Its own things, and two that follow its person.** It isn't its
  person: it has payroll access only if an admin gives it, and its own
  chat spaces and tasks. Two things follow its person: their private
  mail, only when they're an Owner and gave that key the mail scope
  (PM15), and the farms they can see (it never sees a farm they can't).
- **AGT8 Nobody approves their own.** Jade submits an expense claim.
  She can't approve it, and neither can her agent account; Wiremu's agent
  account can. The same both ways for a pay run when the approver must
  differ, and for approval rules: what an agent account submitted or
  made, its person can't approve.
- **AGT9 Stopping it.** Turned off by its person, every key and sign-in
  that works as it stops at once, in every organisation; turned on, the
  ones not revoked work again. Security lockdown instead turns it off,
  revokes all of its keys and app connections, and expires unused OAuth
  authorisation codes. Turning it on again does not revive those credentials;
  its person must reconnect. MCP rechecks access around each batch step and
  before returning tool output. This is not an atomic cross-database commit
  fence, and already committed work or external effects cannot be recalled.
  Removed from an organisation in People and
  roles, its keys and sign-ins there are revoked for good. When its
  person is removed from an organisation, it's removed too.
- **AGT10 Keys made before.** A key or sign-in made before agent accounts
  still works as the person, and the AI page says "Works as you" with
  "Give it its own account". That moves it (an app's sign-in in every
  organisation it reaches) to an agent account named after it, with the
  person's role, so what it can do stays the same; from then on its work
  is recorded as the agent account. Earlier history stays the person's.
  The API still makes a key that works as the person when no agent
  account is sent; the AI page and the sign-in screen always send one.
- **AGT11 Renaming.** Renamed to "Night shift", it shows as "Night shift
  (AI agent of Jade Tane)". Its address-shaped label stays
  jade+switch@example.co.nz, so its history stays its own. If its person
  is renamed, its name keeps the old one until it's renamed.
- **AGT12 Mail.** Mail Tohyee would send to an agent account's label (a
  notice, an alert) goes to its person's address.
- **AGT13 Bringing people back from a server backup** brings people, not
  agent accounts: their keys and sign-ins don't come back either, and a
  new agent account is made when their person connects their AI again.
- **AGT14 Not built.** Locking an agent account automatically when it
  behaves like a stolen key (issue #223), an agent account's own
  per-action permissions beyond its role and level, and moving every old
  key in one go.

Tests: `tests/unit/ai-agent-names.test.ts`,
`tests/integration/ai-agent-accounts.test.ts` (AGT1-AGT5, AGT8-AGT12; the
pay run and approval-rule halves of AGT8 are not tested),
`tests/integration/ai-oauth-organisations.test.ts` (an app's sign-in),
`tests/integration/private-mail-ai.test.ts` (AGT7's mail). AGT7's farms
and AGT13 are not tested.
