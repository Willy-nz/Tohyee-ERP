# Features: Analytics

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Analytics: the books' codes in words**. In the books'
  tables, account types show as the chart of accounts names them (Bank,
  Current liability, Fixed asset, Other income, Revenue ...), account
  classes as Assets, Liabilities, Equity, Income and Expenses, and
  invoice and bill statuses as Approved and Voided: in tiles, tables,
  pivots, chart groups, slicers, filters and the AI's answers. The data
  keeps the code, so filters and saved reports work as before.
- **PowerPoint add-in for Analytics** (core migration 0019; docs/POWERPOINT-ADDIN.md). A content add-in, like Power
  BI's: a live, interactive Analytics report page (or one tile) on a slide,
  with its dates and slicers, click-to-filter, drill-down, tooltips and page
  tabs, while editing and in the slide show. Everyone viewing the slide
  signs in to Tohyee themselves (password and two-step, or Google, in Office's sign-in window; the OAuth, with its own read-only audience) and sees only what they can see in Analytics (a report viewer
  only reports shared with them). Someone who can't sign in sees the
  picture saved the last time someone signed in looked at it, with "Sign
  in to see live data". What the slide shows (organisation, report, page or
  tile, filters pane on or off, keep a picture) is saved in the
  presentation; tokens never are. Slide toolbar: Refresh, Show/Hide
  filters, Open in Tohyee, Change, Sign out. It only reads: no editing,
  sharing, pinning or exports, never a typed question. Settings › PowerPoint
  add-in (admins) downloads the manifest and explains installing it for
  yourself (Upload My Add-in) or for everyone (Microsoft 365 Integrated
  apps); only with https remote access. Sign-ins are listed under Your
  account › Connected apps and can be signed out. **Not yet tried in real
  PowerPoint** (Windows, Mac or web): built from Microsoft's docs and tested
  in Chromium with Office.js stubbed.
- **Reports in other apps.** An app the person allows can show the Analytics
  reports they can open, on the same terms as the PowerPoint add-in: it
  reads saved reports and their figures as them (a report viewer only
  reports shared with them), never a typed question, the tables or the
  books, and changes nothing. It asks for `<remote>/api/office` when it
  signs in; the screen says it isn't Tohyee's own app and where it goes
  back to. It's listed under Your account › Connected apps, where it can be
  signed out, and the person gets an email when it's allowed. Needs https
  remote access. There's nothing to switch on.
- **Analytics, step 1: A module
  switched on per organisation, with its own app at `/analytics`. A server
  admin chooses each organisation's folder on the server (server settings ›
  Analytics folders, or `analytics folder` on the command line). Admins set
  up a CSV or Excel (`.xlsx`) file from it: for Excel, Tohyee shows the sheet
  names and previews the selected sheet (first by default); it shows the
  headings, its guess at each type and the first values, and they confirm each
  column (money loads as exact decimals). An Excel source loads one sheet,
  stored on the source; dates and formula results load as Excel shows them
  and numbers as written (0.1 + 0.2 loads as 0.30). Excel files are streamed
  and capped at 50 MB with ZIP-bomb checks; old `.xls`, `.xlsm`, workbooks
  with macros and password-protected files are refused with a reason. Each organisation's loaded data is one DuckDB file in
  `TOHYEE_ANALYTICS_DIR`; a load swaps the table in only when it succeeds.
  Sources reload nightly after 04:00 and on demand, and every load is
  recorded. Tested with a made-up 1M-row CSV (about a second to load).
- **Analytics, step 3: dashboards** (tenant migration 0083). Dashboards at
  `/analytics` (data sources moved to `/analytics/sources`). Each tile asks
  one question of a loaded table: group by a column (dates by day, week,
  month, quarter or year), one to six values (total, average, smallest,
  largest, count, count of different values; a total can multiply two
  columns, e.g. quantity x unit price), optional "and last year", filters,
  order and top N. Shown as columns, bars, line, area, columns and line,
  pie, donut, a key figure or a table (ECharts, from PR , with the checked series colours `--chart-1` to `--chart-8`; every chart in Tohyee shares one theme, `src/lib/charts/theme.ts`). A dashboard has a date
  range and slicers (tick boxes) that apply to every tile. Totals stay
  exact (DuckDB decimals, shown from their text); column and value names
  are checked against the table and typed values go in as parameters.
  Negative money shows as -$27.00, and a value's label follows its column
  and calculation until someone types their own. Sources
  and columns have plain names grouped by source (the real name in a
  tooltip), Yes/No columns show Yes and No, and Dates offers presets from
  This month to This financial year (from the balance date) and All time,
  which a dashboard can keep so it moves with the calendar.
  Tile filters also have is one of / is not one of (ticked from the
  column's values), is blank / is not blank, between, in the last N days
  or months, this or last financial year, and "or" groups.
  Bookkeepers and up make dashboards; everyone in the organisation can see
  them. Tried with the made-up 1M-row CSV: a five-tile dashboard opens in
  about 3 seconds. Analytics also copies Tohyee's books and CRM, shares
  dashboards with report viewers and supports shaping.
  Pivot tiles have one to five row fields, an optional column field and
  exact sum/count/average/minimum/maximum values, with date groups by month,
  quarter or year. DuckDB returns the cells and subtotals without sending raw
  source rows to the browser; results above 2,000 cells ask for more filtering
  or grouping. Subtotals and totals are worked out by DuckDB, so they equal
  their rows exactly. Cells drill into up to 500 matching rows showing only
  the tile's own fields. Shared report viewers can see, drill and export only
  saved pivots on dashboards shared with them. The read-only grid is an
  accessible HTML table; CSV and Excel exports use the standard report
  export.
- **Analytics: database sources** (tenant migration 0166). Under Analytics › Data sources › Add data source, admins and owners
  can connect a **Microsoft SQL Server**, **PostgreSQL** or **MySQL**
  database: server, port (or SQL Server instance), database, user, password
  and encryption (none, encrypted without checking the certificate, i.e.
  SQL Server's "trust server certificate", or encrypted and checked). The
  connection is tested before it's saved; the password is encrypted with
  the server's key and never shown again, and changing the server, database
  or user needs it typed again. Then pick a table or view, or write one
  SELECT query, preview its columns and first 20 rows, confirm each
  column's type (exact decimals load as Money or Number, dates, date-times
  in local time, yes/no; binary data isn't loaded), and load it into the
  organisation's own analytics copy. Database sources reload nightly after
  04:00 and on demand, with the same load history as files, and don't need
  an analytics folder. Tohyee only reads: typed queries must be a single
  SELECT and are checked; PostgreSQL and MySQL queries run in read-only
  transactions; every query has a time limit (30 seconds for a preview, 10
  minutes for a load, `TOHYEE_ANALYTICS_DATABASE_SECONDS`), and a source
  has a row limit (1,000,000 by default, up to 5,000,000) past which the
  load fails rather than loading part of the data. The screens recommend a
  read-only database user. Tohyee's own databases can't be connected to.
  PostgreSQL is tested against a real server; **MySQL and SQL Server are
  only tested with stand-in drivers and haven't been tried against a real
  server yet.**
- **Analytics: calculated values, saved values and templates** (examples BM1-BM4, tenant migration 0165). A chart can add a
  calculated value, a formula over its other values such as
  `[Sales] - [Costs]` or `[Sales] / [Units]`, worked out in exact decimals.
  Any value can be saved on its data source for other charts, and the books
  copy has built-in values: Sales, Cost of sales, Gross profit, Gross
  margin %, Other income, Operating expenses, Net profit, Accounts
  receivable, Accounts payable, Cash in bank and Days to get paid. A new
  report can start from a template: Business overview, Sales & customers,
  Profit & loss, CRM pipeline or Farm.
- **Analytics: Google Analytics for websites** (examples GA1-GA8, tenant migration 0167). In Data sources › Add data
  source › Google Analytics, an admin signs in with Google (the
  organisation's Google app from Settings › Email, read-only Analytics
  access), chooses a GA4 property, and Tohyee loads five daily tables:
  website by day (visitors, new visitors, sessions, engaged sessions, page
  views, engagement rate, key events, revenue), traffic sources (channel,
  source, medium), pages, countries and devices. 13 months of history by
  default (1 to 60), nightly and by Refresh now, in the load history.
  Google's quota limits, a disabled API and an expired sign-in each get a
  plain message, and a failed load keeps the last copy. Disconnect deletes
  the sign-in and the loaded tables. A **Website** report template puts
  visitors, sessions, top pages, channels and devices beside invoiced
  sales. Setting up: in the Google app's Cloud project, enable the Google
  Analytics Data API and Admin API, add the `analytics.readonly` scope to
  the consent screen and `/api/analytics/google/callback` to the redirect
  URIs; while the app is in Testing, Google ends sign-ins after 7 days.
  Tested with canned Google responses only, not a real GA4 property.
- **Analytics: Google Search Console for websites** (examples GSC1-GSC9, tenant migration 0210). In Data sources ›
  Add data source › Google Search Console, an admin signs in with Google
  (the same Google app and return address as Google Analytics, asking only
  to read Search Console), chooses one verified property (a whole domain
  or a URL prefix) and a search type (web by default), and Tohyee loads
  five daily tables: website search by day, search queries, pages,
  countries and devices, each with clicks, impressions, click rate and
  average position (explained in plain words). The first load goes back
  16 months, as far as Google keeps; after that each load (nightly, or
  Refresh now) fetches only new days and the newest days again, which are
  marked "may still change" because Google is 2-3 days behind and still
  counting them; a report's freshness line says from which day. Google's
  limits are waited out and retried; if they last, the whole days already
  read are kept and the next load carries on. Disconnecting deletes the
  sign-in and the tables. A **Website search** report template shows
  clicks and impressions over time, top searches and pages, searches shown
  a lot but rarely clicked, countries and devices. A help page explains
  adding and verifying a site in Search Console (DNS for a domain, or the
  meta tag in a Shopify theme's `theme.liquid`), submitting Shopify's
  `/sitemap.xml`, and why a new property has no data for a few days. In
  Google Cloud, enable the Google Search Console API and add the
  `webmasters.readonly` scope. Tested with a fake Google only; it hasn't
  been tried with a real Search Console property.
- **Analytics: YouTube** (examples YT1-YT8, tenant migration 0365). In Data sources › Add data source ›
  YouTube, an admin signs in with the Google account that owns the channel
  (read-only) and chooses it. Two tables load nightly and by Refresh now:
  YouTube by day (views, watch time, average view length, likes, comments,
  shares, subscribers gained and lost, about 13 months) and YouTube videos
  (the newest 1,000 with their totals so far). Days are Pacific time and the
  newest 2 to 3 aren't there yet. It doesn't say which videos are Shorts. In
  the Google app's Cloud project, enable the YouTube Data API v3 and the
  YouTube Analytics API and add the `youtube.readonly` and
  `yt-analytics.readonly` scopes. Tested with a fake Google only; not tried
  with a real account.
- **Analytics: Google Ads campaign types** (example GADS9). Google Ads by campaign has a
  campaign type, so video campaigns ("Video (YouTube)") can be told from
  Search, Shopping and the rest. Performance Max and Demand Gen aren't
  counted as YouTube. Not tried with a real account.
- **Analytics: Meta (Facebook and Instagram)** (examples META1-META10, tenant migration 0211). In Data
  sources › Add data source › Meta, an admin first follows **Set up Meta**,
  a guided page: make a free Meta app (type Business), add Facebook Login
  for Business and Instagram (API setup with Facebook login), paste the
  exact return address it shows, and save the App ID and secret (stored
  encrypted). Development mode is fine for your own Page and Instagram:
  no Meta review. **Check setup** asks Meta about each part and says what
  to fix, including making Instagram a professional account linked to the
  Page. Then **Connect Meta** asks only for read permissions (ads only if
  ticked), the admin picks the Page (its Instagram comes with it) and
  optionally an ad account, and Tohyee loads eight tables: Page by day
  (followers, new and lost, views, reach, engagements), Page posts,
  Instagram by day (reach, views, accounts engaged, interactions, likes,
  comments, saves, shares, profile link taps, follows, unfollows),
  Instagram follower totals (from the first load), Instagram posts and
  reels, and ads by campaign and day in the ad account's currency (spend
  exact to the cent, impressions, reach, clicks, link clicks, results),
  the same by ad, and which Instagram post each ad was made from
  (`meta_ads_posts`, with the same ads permission). Instagram posts keep the
  whole caption too; after the update that brought it, the next nightly load
  or Refresh now reads every post once more, so it takes longer. Nothing
  needs connecting again.
  Only metrics Meta lists now are used: Instagram impressions became
  views. The first load goes back as far as Meta keeps (2 years for the
  Page and posts, 90 days for Instagram, 13 months of ads); after that
  only new days and the last two again (marked "may still change"), posts
  from the last 28 days, and ads from the last 7. Meta's limits are waited
  out, and when Meta says to wait longer Tohyee stops and carries on next
  time. When Meta ends the sign-in (a password change, about 60 days, the
  app removed) loading stops with a plain warning and one Connect again
  button that keeps everything. A **Social media** report template shows
  followers over time, reach and engagement by week, top posts and, with
  ads, spend against clicks. Read-only; tested with a fake Meta only, not
  yet tried with a real Meta account.
- **Analytics: TikTok ads** (examples TTK1-TTK9, tenant migration 0366). In
  Data sources › Add data source › TikTok ads, an admin follows **Set up
  TikTok**: register as a TikTok developer, make an app with only Reporting
  and Read Ad Account Information ticked, paste the return address it shows,
  wait for TikTok to approve both, and save the App ID and Secret (stored
  encrypted). Then **Connect TikTok** and choose the ad account. One table,
  `tiktok_ads_daily`: each ad each day in the account's currency and time
  zone, with campaign, ad group, spend, impressions, clicks, conversions and
  video views. 13 months the first time, then the new days and the last 32
  again ("may still change"), nightly or by Refresh now. A failed load keeps
  the last data and says why. **Check setup** says what to fix. Read only.
  Not built: views of the account's own unpaid videos, which TikTok gives only
  after a separate application. Tested with a fake TikTok only, not tried with
  a real account.
- **Analytics: safe report editing** (tenant migration 0178). While a report is being edited, every change (adding,
  changing, moving, duplicating or removing tiles, pasting a format, the
  theme, dates, slicers, name and description) goes into a draft that only
  **Save** or **Save and view** saves; viewers keep seeing the report as
  last saved. The toolbar says whether everything is saved. **Undo** and
  **Redo** (also Ctrl+Z and Ctrl+Shift+Z or Ctrl+Y) step back and forward
  through this session's changes, each named ("Undo remove Sales"), and
  **Discard changes** goes back to the saved report (and can itself be
  undone). Closing the tab or following a link with unsaved changes asks
  first. Every saved report has a version: a save from an older version
  (someone else saved in the meantime) is refused, saying who saved and
  when, and offers **Save mine as a copy** or **Reload the saved report**;
  a refused or failed save keeps the draft.
- **Analytics: values that say what they mean** (examples MD1-MD6). Each value in the chart editor has "What it
  means": what a row is, how it's added up, its unit, movement or balance,
  its date, blanks and zero, and totals. A table's totals row works
  calculated values and averages out from the totals (10/100 and 90/300
  total 25%). Amounts in different currencies are never added together
  (blank, with a note, where they'd mix). A value can be a balance recorded
  on each date, using the latest in each period rather than adding dates
  up. A shaped table's Merge is refused when it would repeat rows or
  numbers, and the preview says how many rows had no match.
- **Analytics: quick calculations** (examples QC1-QC8). Each value on a grouped chart or table has **Show as**: running
  total, % of total, % of row or of column (with a second grouping or in a
  pivot), rank, difference or % change from the previous period, or a
  moving average. They're worked out over every group the filters leave
  (before Top N), shares of the value worked out again for the whole, with
  missing periods blank rather than 0; "What it means" says what each is of.
- **Analytics: year to date and last year** (examples TI1-TI5). Each value with a date has **Over**: financial year
  to date, financial quarter to date, month to date or the last 12 months,
  by the organisation's balance date. A key figure or a table by account
  shows it to the To date, with "and last year" the same dates a year
  before (29 February becomes 28 February); a chart by month shows each
  month's year to date, starting again each financial year.
- **Analytics: calculated fields on a data source** (tenant migration 0184, examples CF1-CF6). Under a chart's
  data source, **Calculated fields on this data source** adds a formula
  worked out on each row (IF, CASE, comparisons, text and date functions,
  financial year and quarter, arithmetic), saved on the table for every
  report. Its kind is checked before it's saved; changing one changes every
  report using it, and removing or renaming one in use is refused.
- **Analytics: what-if parameters and switches**. A report can have sliders (Parameter settings in edit mode) whose
  number formulas use as @name, e.g. `[Sales] * (1 + @growth)`. A tile can
  let the reader show one of its values at a time, or group it by other
  fields its author chose (Interactions tab). Only the report's own steps
  and choices are accepted from readers.
- **Analytics: related tables** (tenant migration 0185, examples RL1-RL5). Under a chart's data source, **Related
  tables** relates each row of the chart's table to one row of another
  (invoice lines to their contact or item), so its fields can be used as
  `customer.region` and the like. It's checked on the data each time:
  a table with two rows for one match is refused (amounts would count
  twice), a related table's numbers aren't added up, and rows with no match
  are counted in a note. Blending isn't built.
- **Analytics: field settings** (examples FS1-FS3). Under a chart's data source, **Field settings** sorts a field
  by another column (month names by month number), says how it's added up
  when chosen, gives it a default number format, and puts it in a folder
  with a description in the field list.
- **Analytics: one access check for every output**.
  The access contract in [ANALYTICS-STUDIO.md](../ANALYTICS-STUDIO.md) lists how
  figures, tooltips, totals, drill-through rows, slicer values, CSV and
  Excel, pinned tiles and addresses all use the same server-side check. A
  report viewer's slicer now lists only values in the rows the report's
  tiles read, not the whole column.
- **Analytics: how fresh a report is**. Under a
  report's dates, each source says when it was last refreshed and the
  latest date in its data; a failed refresh shows as a warning that the
  report still has the last good data, and sources refreshed at different
  times are pointed out.
- **Analytics: dashboard layout**. Tiles can be a
  quarter, a third, a half, two-thirds or the full width of a row, and
  charts Small, Medium or Large. In edit mode, tiles can be dragged into
  place (the arrows still work from the keyboard), duplicated, or clicked
  to open, and **+ Add text** adds a heading with notes to split a
  dashboard into sections (**+ Add item** adds an image, shape or button). Up to 100 tiles over all
  its pages; only the open page's tiles are loaded.
- **Analytics: more Prepare data steps**. Analytics › Prepare data has ten more steps, named as in Power
  Query: Pivot column, Unpivot other columns, Fill down or up, Replace
  values, Remove duplicates (choosing the columns that make a duplicate),
  Conditional column (if, else if, otherwise), Date parts (year, quarter,
  month, month name, ISO week, day, day of the week, day name, and the
  financial year and its quarter from the organisation's balance date),
  Sort rows, Index column and Custom column (a formula over number
  columns, worked out exactly). The new steps have forms (the older ones
  still edit as settings), each step shows the rows after it and the
  change from the step before, and steps can still be moved, edited and
  removed. Existing shaped tables build as before.
- **Analytics: zoom on time charts**. Column,
  line and area charts can have a zoom slider along the bottom axis
  (Interactions tab), with the mouse wheel or a pinch too.
- **Analytics: bookmarks and page buttons**.
  A report can keep bookmarks (a page, dates, slicer choices and hidden
  tiles), opened from the Bookmarks row or a button. Buttons can go to a
  page, open a bookmark, go back, or reset to the report's default.
- **Analytics: slicer styles, page filters and a tile's own dates**. Slicers can be tick boxes, search and tick,
  a drop-down, buttons, a number range, a date range, relative dates or two
  levels (e.g. region then town), in three sizes, on every page or chosen
  pages; number and date columns can be slicers. A page can have its own
  filters (Page settings › Filters on this page), and a chart can keep its
  own dates (Dates for this chart), noted under its title.
- **Analytics: clicks, drill-down and drill-through**. Clicking a group on a chart or table (or choosing it
  from the chart's **Choose a group** list) filters the page's other tiles,
  or highlights the group on tiles grouped the same way; each tile's
  Interactions tab sets Filter, Highlight or No change for each other tile.
  Charts can drill down by financial year, quarter, month and day (or
  calendar years, or other fields), with **Drill down on click**, **↑ Up**
  and **Next level for all**. A page marked as a drill-through page opens
  filtered to a chosen group, with **← Back**. A bar above the tiles shows
  what the page is filtered by, with Clear and **Reset to default**. None of
  this can show a report viewer anything the report's tiles don't.
- **Analytics: report pages**. A report can
  have up to 12 pages, shown as tabs under its dates. In edit mode, **+ Add
  page** and **Page settings** (name, width, background, hide from the
  tabs, move earlier or later, remove). Links can open a page (`?page=`).
  Reports without pages look as they always have.
- **Analytics: a simpler chart panel**. The
  selected chart's panel has **Data**, **Style** and **Interactions** tabs,
  showing only the settings that apply to its chart type. Each Style
  section and each value's number format says whether it's **changed on
  this chart**, comes from **this report's default** for the chart type, or
  from **the theme**, with a **Reset** for just that setting (or for the
  default). Specialist chart types are under **More chart types…**, and
  reference lines, trend lines and projections, colour rules, gridline
  styles and log scales under **Show advanced settings** (shown anyway
  when a chart uses them). In edit mode, tiles can be chosen (**Select**)
  and given the **same width** or **same height**, made to **share a row**
  (two halves, three thirds or four quarters) or have their **heights lined
  up** across a row, all from the keyboard.
- **Analytics: New Zealand maps**. A
  **filled map** colours New Zealand's regions or districts and cities by a
  value, e.g. sales by region; names are matched however they're spelt
  (macrons, "Region", "District" and so on), and names that aren't on the
  map are listed under it. A **map with points** puts a dot at each
  latitude and longitude, sized by a third value if you like. The
  boundaries come with Tohyee (Stats NZ, CC BY 4.0), so no outside map
  service is used.
- **Analytics: text and headings changed beside the report**. **Edit text** on a text box (or clicking it) opens a
  small editor beside the report, which stays in view, and the box shows
  each change as a draft as it's typed. Labelled buttons do bold, italic,
  links and lists, with a text size, alignment and **Text colour** (the
  theme's colours, any other colour, and Reset to theme), on the chosen
  words or the whole box. Clicking a chart's heading changes its words
  and colour the same way, without touching the chart's data. **Save**
  saves the report; **Cancel** drops the draft, and a new box that's
  cancelled is never added. Leaving with unsaved text asks: Save and
  leave, Discard and leave, or Keep editing. **Discard and view** leaves
  editing without saving.
- **Analytics: a profit and loss follows the page's dropdown**. Add a dropdown (slicer) on a tracking category, such as
  Location, and a draft profit and loss on the page shows just the chosen
  values and everything under them, as Reports' own tracking filter does.
  A dropdown on **Salesperson** does the same for a
  salesperson's invoices and credit notes; costs with no salesperson are
  left out. Published reports, reports already filtered in Reports, and
  balance sheets stay as they are, and say so.
- **Analytics: text, images, shapes and buttons**. **+ Add text** and **+ Add item** add these to a report.
  **Text** can use **bold**, *italic*, links, lists and values from the
  data, e.g. "Sales this month: {Sales}", worked out over the report's
  dates and slicers; whatever is typed always shows as text, and only web
  and email links become links. An **image** (JPG or PNG, up to 5 MB) is
  stored with the report and only people who can see the report can see
  it. A **shape or line** (rectangle, rounded, circle, line or arrow) uses
  the report's theme colours unless others are chosen. A **button** resets
  the report's filters; going to another page and opening a bookmark will
  come with report pages and bookmarks.
- **Analytics: pivot table (matrix) improvements**. A pivot can have up to three column fields nested inside each
  other (e.g. year, then channel), with a total for each outer column; rows
  can be laid out stepped (one indented column, each group's total as its
  heading, as is common' matrix) or a column per field as before; each
  group opens and closes (+ / −, with Open all and Close all), and the
  report can choose how many levels are open to start with. Clicking a
  cell under nested columns opens that cell's rows, and exports name each
  column by its whole path.
- **Analytics: small multiples**. A column,
  bar or line chart can show "One small chart for each" value of a second
  field, e.g. a chart per region: every small chart has the same groups
  along the axis and the same value scale, one legend above them all, and
  up to 6 charts (2 to 12 can be chosen). Past that the smaller ones are
  added together exactly as "Other" when the values are totals or counts;
  averages and other values that can't be added are left out, and the
  card says so. Pinned tiles show up to four.
- **Analytics: treemap, heat map, calendar heat map and Sankey**. A **treemap** shows each group as a box sized by
  its total, optionally split into a second grouping ("Inside each box"),
  groups in the theme's colours in order. A **heat map** puts the groups
  across and a second grouping down, each cell coloured on one blue scale
  (or orange-grey-blue when amounts are both sides of zero), with the
  scale under it. A **calendar heat map** colours each day of up to the
  three latest years with data. A **Sankey** diagram shows each group
  flowing to the values of a second grouping ("Flows to"), widths by
  total. Totals are added exactly; treemaps and Sankeys leave out amounts
  of zero or less, which have no size.
- **Analytics: scatter and bubble, histogram and box plot**. A **scatter** chart puts each group at its first
  value across and its second up; a third value makes it a **bubble**
  chart (bubble area in proportion), with an optional straight trend line
  and names by the dots. A **histogram** counts how many groups' value
  falls in each range: bins chosen automatically (round widths), by number
  or by width, worked out exactly so a value on an edge is always in the
  bin it starts. A **box plot** shows the spread of a value: quartiles as
  a spreadsheet's QUARTILE.INC, whiskers to 1.5 box heights and dots
  beyond. With "Each box is made of" (a second grouping, e.g. boxes by
  region made of their customers' totals) there's a box per group;
  without it, one box of every group's value.
- **Analytics: waterfall, funnel, gauge and bullet chart**. New chart types in the chart editor. A **waterfall**
  (a P&L bridge) moves a running total up and down group by group, added
  exactly in decimals, and ends with a total bar (named as you like, or
  left off), with rises, falls and the total in their own colours and thin
  lines joining the bars. A **funnel** draws its stages in the tile's
  order with each stage's share of the first stage or the one before. A
  **gauge** shows one total on a dial from 0 (or a chosen minimum) to a
  chosen maximum, or twice the value, with a target from a second value or
  a typed number. A **bullet chart** shows each group's value as a thin
  bar over grey bands at percentages of its target (60% and 80% unless
  changed), with the target as an upright line. All four use the report's
  theme and the Format panel: number formats, data labels, colours (any
  hex, per group, colour rules), axes and gridlines where they have them,
  tooltips, the card and title. Copying a format or a chart type default
  leaves out a gauge's range and the targets.
- **Analytics: key figure formatting**. Under
  Key figure › Number style: the number's size (small to extra large, or
  exact pixels), colour, alignment, weight and the value's name above or
  below; colour by rules on the value (e.g. green at 1,000 or more) or by
  the comparison (green for good news, red if not); an arrow or dot by the
  number; the trend as a line, area or columns in any colour; and every
  value as its own number in one card.
- **Analytics: richer key figures**. A key
  figure can compare with the previous period (the same length before the
  dashboard's dates), the same period last year or a target, showing the
  change as an amount and a percentage with an arrow, Up or Down, and green
  or red ("Down is good" for costs). An optional trend by month sits under
  the number, and the number has its own format with words before or
  after it. Pinned key figures show the same.
- **Analytics: conditional formatting and table styles**. Tables and pivots can colour each value's cells (background
  or text) by a two- or three-colour scale, rules (e.g. red below zero) or a
  field holding colours, and show data bars and icons (arrows or shapes).
  Charts can colour columns and dots by rules, e.g. red below a target.
  Table and pivot style: header colours, banded rows, gridlines, text size,
  column width, word wrap, a totals row (added exactly) or the grand total,
  totals bold or shaded, and subtotals per level.
- **Analytics: report themes, chart type defaults and the format painter**
  (tenant migration 0176). In a report's
  edit mode, **Theme** chooses the report's look: Tohyee (the default, and
  what every chart outside Analytics keeps), Harbour, Kōwhai, Bush, Bright
  or Strong contrast (each checked for colour-blind readers in light and
  dark), or one of the organisation's own. The theme editor sets up to 12
  chart colours (any hex) for light and dark (or works dark out from
  light), page and card backgrounds, text colours, a font from a safe
  list, text sizes, and the cards' corners, border, shadow and padding,
  with a live preview and colour checks that warn but don't block. Themes
  are saved for the whole organisation, export to a JSON file and import
  from one. "Set as default for columns in this report" (any chart type)
  makes every chart of that type in the report start from that look, and
  **Copy format** / **Paste format** copies a chart's look to others.
- **Analytics: formatting each chart**.
  The Format section now also has: title and subtitle styling (size,
  weight, italic, colour, alignment, a colour behind the title); the card's
  colour and transparency, border colour and width, corners, shadow and
  padding; any colour for a value or a group, with Reset to the theme;
  data label size, colour, own number format and which labels show (a pie
  can show its name, value and percentage in any mix); axes shown or
  hidden, text size, colour, angle, reversed, the value axis's own number
  format and step, label interval and a date range for the group axis; the
  legend in any side or corner, with a size and title; dashed or dotted
  gridlines in a chosen colour and a plot area colour; tooltips off, with a
  total, and values left out of the tooltip or shown only there; reference
  lines (a value, target, average, median, lowest, highest, percentile or a
  shaded band); a trend line and a linear projection per value (oldest first, with missing periods shown as gaps; not the cash flow forecast); column
  thickness, gaps and square ends; each line's width, style, step and dots.
  Chosen colours get a dark version in dark mode, and the editor warns
  when one fails the colour checks.
- **Analytics: chart formatting and a second axis**. The chart panel has a Format section with a live
  preview and Reset to default: colour sets (Tohyee, Tohyee blues, Orange
  first, Green first; all checked for colour-blind readers in light and
  dark), a colour per value, a colour for each group, red when below zero,
  data labels, the legend (automatic, shown or hidden; top, bottom or
  right), axis titles, gridlines, lowest and highest, start at zero and log
  scale, a number format per value (dollars, percentage or plain; decimal
  places; short or full; thousands separator), stacked and 100% stacked,
  smooth lines and dots, a donut's total in the middle, and the card's
  title, subtitle, background and border. Columns and line, Line and Area
  can put each value on a left or right axis (the right with its own scale
  and format), and Columns and line can show each value as columns or a
  line.
- **Analytics, step 2: the books and CRM** (examples AB1-AB10). Each organisation's ledger lines, invoices, bills, contacts, items and
  (with the CRM on) companies, opportunities and activities are copied into
  its analytics every night and by Refresh now, as the same data with the
  ledger's signs; dashboard values can be shown the other way round. Pay run
  lines are copied without names. With the CRM on, also leads, campaigns
  and their members, sequences and enrolments, sales emails (without
  addresses, subjects or words), deal products and tasks, each with a plain
  name (AB11).
- **Analytics: sharing with clients** (tenant migration 0085, core migration 0006). A new "Report viewer" access for clients: they sign
  in like anyone else and see only the Analytics dashboards shared with them
  (Share, in a dashboard's edit mode, for bookkeepers and up), using that
  dashboard's slicers and dates. They can't see the books, the data tables or
  anything else in the organisation.
- **Analytics, step 6: shaping** (tenant migration 0087). Under Analytics ›
  Shaping, admins can save ordered, repeatable steps against a loaded
  CSV or `tohyee_*` table: filter, keep/remove or rename columns, change
  types, split or unpivot, group and aggregate, calculate a number or joined
  text column, merge with another loaded table, or append by column name.
  The selected step previews up to 100 rows. Output tables are rebuilt after
  a dependent source/books load or on demand; a failed rebuild leaves the
  previous output in place, with its result recorded in load history.
- **Analytics, step 5: report emails** (tenant migration 0088). Admins and owners configure their own CRM-connected Gmail or
  Microsoft mailbox, or IMAP with an encrypted app password, in Analytics
  › Data sources. Choose a folder or label and set a mailbox rule to file
  reports there. Checks save CSV, TSV, TXT and Excel (`.xlsx`) attachments,
  or flat CSV/TSV files extracted from ZIPs, in the source folder, replacing
  matching names with the newest receipt (or, as an archive, keeping every
  file dated).
  Mailboxes are checked each night before the reload, or with Check now. PDFs (including BI tools
  reports), `.xls`, and `.xlsm` files aren't accepted, and `.xlsx` files
  with macros or a password are refused. Limits are 25 MB
  per attachment and 100 MB per check, including ZIP and Excel workbook
  expansion. Message IDs prevent repeat saves, and the job records files saved and errors. Checks
  run every 15 minutes while the server runs, or by Check now. Google and
  Microsoft permissions cover the whole mailbox, although checks read only
  the chosen folder; mail is never moved, marked, labelled or deleted.
  Microsoft 365 does not support IMAP passwords: use its CRM connection.
  Provider and IMAP tests use mock mail; live GA4/Google Ads sends have not
  been verified.
