# Worked examples: Farming: pasture, rain and weather

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

### Modelled pasture cover from satellite greenness (MCV1-MCV8; the details are Claude's, not yet reviewed)

Tested in `tests/unit/vegetation-cover-fit.test.ts` and
`tests/integration/vegetation-cover.test.ts`. Made-up farm "Home farm",
paddocks 1-4, clear satellite dates 10 Jan, 12 Apr, 15 Jul and 20 Oct 2026,
greenness 0.40, 0.55, 0.70 and 0.85 on every date. Plate-meter readings are
500 + 3000 × greenness, give or take 20 or 40 kg DM/ha.

- **MCV1 The line.** Least squares, exact decimals: cover = intercept +
  slope × greenness. Readings of 2,000 at 0.50 and 2,600 at 0.70 give
  500 + 3000 × greenness. An estimate is rounded to the nearest 10 and never
  below 0.
- **MCV2 Pairs.** A plate-meter (or other measured) reading and the clear
  view of the same paddock closest in time, at most 3 days apart: paddock
  1's reading on 12 Jan pairs with the 10 Jan picture. Left out: an eye
  estimate, a reading 5 days from any picture, and a reading after a
  grazing between it and the picture. 16 pairs.
- **MCV3 Checked on dates it wasn't fitted on.** Each date is left out and
  predicted from the other three: off by **34** kg DM/ha on average, bias
  **0**, 9 in 10 within **50**. Also by season, and, with another farm's
  readings, fitted on them and checked on this farm (a farm reading 300
  higher shows bias +300).
- **MCV4 Not offered too soon.** Under 12 pairs or 4 dates: "So far: 12 on
  3", no line.
- **MCV5 Seasons** as New Zealand counts them: Dec-Feb summer, Mar-May
  autumn, Jun-Aug winter, Sep-Nov spring.
- **MCV6 Estimates.** With the line on, paddock 3 (greenness 0.70) shows
  **2,600 kg DM/ha (2,550-2,650)**, the band being the 9-in-10 error.
  Greenness outside 0.40-0.85 is flagged as outside what it was checked on.
  Only clear views get one. No pasture reading is added or changed.
- **MCV7 Turned on by a person.** Owners and admins choose the average
  error they'll accept (10 to 3,000 kg DM/ha): 30 is refused ("off by 34 kg
  DM/ha on average, more than the 30 you chose"), 300 turns it on. The line
  is saved as checked, with who and when. Farm staff can see the check but
  not turn it on.
- **MCV8 Off.** Turning it off removes the estimates; the line stays on
  record with who turned it on and off.
- **MCV9 With the weather** (12 Nov 2026: "rainfall is important").
  Six clear dates from 20 Jul to 31 Oct, each with known rain in the 14 days
  before (0 to 100.8 mm); cover = 500 + 3000 × greenness + 20 × that rain.
  The card compares greenness alone with greenness and rain (and with
  temperature too) on the same 24 readings and left-out dates; rain is
  closer, so it's used: the line is 500 + 3000 × greenness + 20 × rain. On
  31 Oct (50.4 mm in the 14 days before) paddock 3 (0.70) is **3,610**. When
  rain makes no difference, greenness alone stays. Under 12 readings with
  their weather known on 4 dates: not compared.

### Each farm's daily rain and temperature from MetService (FW1-FW8, 12 Nov 2026: "use MetService and their history"; the details are Claude's, not yet reviewed)

Tested in `tests/unit/weather-history-rules.test.ts` and
`tests/integration/farm-weather-history.test.ts`. Made-up farm, forecasts
and readings. Not tried against MetService's live service.

- **FW1 Only with the records switches.** Daily weather is worked out only
  while MetService forecasts are on, records are kept and combining them
  with farm data is allowed (Settings › Weather). Otherwise
  Farm › Rainfall says which is off, and nothing is fetched or worked out.
- **FW2 From the forecasts kept.** For each hour of a finished New Zealand
  day (midnight to midnight), the forecast fetched latest at or before it,
  else the earliest after it. 1 Nov 2026: a forecast fetched 30 Oct says
  1.0 mm/h, one fetched 31 Oct 17:00Z says 0.5 mm/h: 6 hours from the first
  and 18 from the second, **15.0 mm**. Rain is the hours' total;
  temperature their average. Hours with no value aren't counted, and the
  day says how many it had ("10 of 24 hours"). Today isn't worked out.
- **FW3 MetService's own history.** Once a day, each pinned farm's last 5
  days are fetched (MetService includes 5 days of recent history; it uses
  API units) and kept like any forecast, so a day the server missed is
  still filled. A second run the same day doesn't fetch again.
- **FW4 Your gauge first.** A day with a gauge reading uses the farm's
  gauges' average (9.5 mm), with MetService's beside it (12.0 mm); else
  MetService's. Farm › Rainfall shows the last 30 days: rain, where it came
  from, and the average temperature, with "This data was provided by
  MetService Limited."
- **FW5 For modelling** (MCV9), a MetService day counts only with at least
  20 of 24 hours; "rain in the 14 days before" a date is unknown if any of
  those days is.
- **FW6** Worked out a month at a time, each day replaced as newer
  forecasts or history arrive (the last week is worked out again each run).
- **FW7** Nothing is posted to the books.
- **FW8** `TOHYEE_FARM_WEATHER_SCHEDULER=off` stops the worker.

## Farming stage 4: pasture and feed records (PF1-PF8; chosen by Claude 19 Oct 2026 when the owner said "Yea do those", not yet reviewed)

Records only: nothing here posts to the books, judges whether a cover is
high or low, or recommends a grazing or feeding plan. Supplements bought are
bills as now; feeding them out is recorded here without moving stock. Tested
in `tests/unit/pasture.test.ts` and `tests/integration/pasture.test.ts`.

- **PF1 A cover reading** is a paddock, a date, the cover in kg DM/ha (a
  whole number from 0 to 20,000) and how it was got: plate meter, visual,
  other measurement, satellite or model. Satellite and model readings are
  **estimates** and are labelled so everywhere. A plate meter's clicks
  aren't converted (that needs an equation for the pasture type); type the
  cover the meter or app gives.
- **PF2 Growth** between two readings of a paddock by the same method, with
  no grazing in between: 2,100 on 1 Sep and 2,450 on 15 Sep is 350 ÷ 14 =
  **25.0 kg DM/ha/day** (rounded half up to one place). A grazing that
  overlaps the days between, or readings by different methods (a plate
  meter and a satellite), give no growth figure, and the screen says why.
  A fall with no grazing shows as negative growth.
- **PF3 Farm cover on a date** uses each active paddock's latest reading on
  or before that date. Paddock A 10.00 ha at 2,500; B 5.00 ha at 1,900; C
  8.00 ha with no reading: average **2,300 kg DM/ha** ((25,000 + 9,500) ÷
  15.00, rounded to the kg), **34,500 kg DM** in total, and "C has no
  reading". The area is the effective hectares, or the mapped hectares when
  none are typed; a paddock with neither is left out and named. The oldest
  reading used, and how many are estimates, are shown beside the average.
- **PF4 Feed wedge:** the paddocks with a reading, highest cover first (A
  2,500, B 1,900), each with its reading's date and method. No target line
  is drawn: that's a feed plan, and Tohyee doesn't make one.
- **PF5 A grazing** is a paddock, a mob (its name, and head if known), the
  day in and the day out (blank while still in), and optionally the covers
  before and after. Milkers, 220 head, on paddock A (10.00 ha) 3 Sep to 4
  Sep, 2,800 before and 1,600 after: **1,200 kg DM/ha eaten, 12,000 kg DM**
  in total, **54.5 kg DM a head** for the grazing (rounded to one place).
  Without both covers, nothing is worked out. A day out before the day in
  is refused, and so is a second open grazing on the same paddock.
- **PF6 Supplements fed** are a date, a feed name, a quantity and unit (kg
  DM, kg as fed, tonnes as fed, bales or other), and optionally which
  paddock and mob, and the kg DM. Quantities aren't converted: a quantity
  in kg DM is its own kg DM; anything else counts only when its kg DM is
  typed. August: 20 bales baleage (kg DM typed 4,000), 2,000 kg DM of PKE,
  10 bales hay (no kg DM): **6,000 kg DM** fed, and "10 bales hay not
  counted: no kg DM".
- **PF7 Importing readings** from a CSV or Excel file (columns for paddock,
  date, cover and optionally method; the method for the whole file can be
  chosen instead) shows a preview first. A paddock is matched by its
  current name on the farm; a row with an unknown paddock, a date that
  isn't one, or a cover that isn't a whole number from 0 to 20,000 is shown
  with its error and skipped. The same file can't be imported twice.
- **PF8 Who and where.** Anyone in the organisation sees pasture records;
  bookkeepers and above add, import and remove them (as soil tests). A
  record entered by mistake is removed, and kept for the history. They're
  copied into the analytics database as `tohyee_farm_pasture_readings`,
  `tohyee_farm_grazings` and `tohyee_farm_supplements`.
- **PF9 All farms compared** (added by Claude 21 Oct 2026, Claude's rule kept to PF3's arithmetic, not yet reviewed; other accounting software has nothing like it, and it works as a BI tools table with a total row does when the total is recalculated from the rows' detail, not by averaging the rows). Farm ›
  All farms compared lists each active farm on a date: paddocks, effective
  and mapped hectares, cover (PF3), the newest and oldest readings used,
  how many paddocks have no reading or no area, and its latest fertiliser
  plan with tonnes applied and planned; each links to that farm's records.
  **Home farm**: A 10.00 ha at 2,500 (15 Oct), B 5.00 ha at 1,900 (20 Oct),
  C 8.00 ha no reading: **2,300** over 15.00 ha, newest reading 20 Oct.
  **Runoff**: A 40.00 ha at 2,000 (1 Sep), B 2.00 ha no reading: **2,000**
  over 40.00 ha, newest 1 Sep, flagged as 51 days old (more than 14 days,
  as Home's catch-up list). **All 2 farms**: (34,500 + 80,000) ÷ 55.00 =
  **2,082 kg DM/ha** (not 2,150, the average of the two averages), 114,500
  kg DM, 2 paddocks with no reading, readings from 1 Sep to 20 Oct, 1 of 2
  farms not walked in the last 14 days. Areas and fertiliser tonnes are
  added; farms without a plan are counted. A farm with no readings shows
  "No readings", never 0. Archived farms aren't included. Money isn't
  shown: that waits for the farm reporting rules. Tested in
  `tests/unit/farm-comparison.test.ts` and
  `tests/integration/farm-comparison.test.ts`.

## Farming: rainfall (RF1-RF8; built by Claude 5 Nov 2026 when the owner asked for the missing farm features, Claude's rules, not yet reviewed)

Records only: nothing posts to the books, and Tohyee fetches no outside
weather.. Tested in `tests/unit/rainfall-rules.test.ts`
and `tests/integration/rainfall.test.ts`.

- **RF1 Gauges.** Home farm has "Cowshed" (placed at 170.5, -45.87) and
  "Hill". A second "cowshed" on the farm is refused. Hill is retired: it
  keeps its readings, isn't offered on the Log, and a reading for it is
  refused ("Hill is retired").
- **RF2 A day's reading.** A reading is for the rain day, the day before the
  9 am reading: read on the morning of 5 Nov 2026, it's
  4 Nov's rain, and the Log says "Rain to 9 am today, recorded for
  Wednesday 4 Nov". On 5 Nov the latest rain day is 4 Nov: 5 Nov and 6 Nov
  are refused. Cowshed, rain day 3 Nov 2026, 12.5 mm, sent by farm staff
  from a phone with an operation id. Sent again with the same id, the first
  reading comes back and nothing new is kept; the same id with 13 mm is
  refused. A second reading for Cowshed on 3 Nov is refused ("Cowshed
  already has 12.5 mm on 2026-11-03. Change that reading instead."). Millimetres: "12" is 12.0, "4.5 mm" is 4.5,
  1.25 (two places), -1 and 2,000.1 are refused. A dry day is 0, typed.
- **RF3 Changed and removed.** The 3 Nov reading changed to 2 Nov, 14.0 mm,
  note "Overflowed a bit": it shows who changed it and when, and the audit
  log keeps 12.5 as before. Farm staff can't remove a reading; a bookkeeper
  removes a 99 mm typo on 30 Oct, which is kept marked removed, and 30 Oct
  is free for 2.0 mm.
- **RF4 Who sees what.** Farm staff see and record for their farms' gauges
  only; another farm's gauge is "not found".
- **RF5 Totals beside last year.** Readings 1 Nov 2025 10.0, 20 Nov 2025
  40.0, 10 Jan 2025 11.0, 10 Jan 2026 22.0, 30 Oct 2026 2.0, 2 Nov 2026
  14.0; today 5 Nov 2026. **This month** 14.0 mm (1 of 5 days read) against
  **10.0 mm** for 1-5 Nov 2025 (20 Nov 2025 is later in the month, so not
  counted): "4 mm more than last year". **Last 12 months** (6 Nov 2025 to
  5 Nov 2026) **78.0 mm** (40 + 22 + 2 + 14) against **21.0 mm** (6 Nov 2024
  to 5 Nov 2025: 11 + 10). By month, Oct 2026 is 2.0 mm. A day with no
  reading isn't counted as dry; each total says how many days were read.
- **RF6 Seasons.** New Zealand's: spring Sep-Nov, summer Dec-Feb, autumn
  Mar-May, winter Jun-Aug. 15 Jan 2027 is in "Summer 2026-27" (1 Dec 2026 to
  28 Feb 2027). From RF5, Summer 2025-26 is **22.0 mm** against **11.0 mm**
  for Summer 2024-25. Spring 2026 so far runs 1 Sep to 5 Nov 2026. A year
  before 29 Feb 2028 is 28 Feb 2027.
- **RF7 Import.** A CSV with "Date,Rainfall (mm)": 01/11/2025 10,
  2025-11-20 40.0, 02/11/2026 5, 2026-01-10 22, 2026-01-10 1, 2025-01-10 11,
  03/03/2026 lots, 2026-03-04 (blank). Preview: 4 to import, 4 skipped (row
  4: Cowshed already has 14.0 mm that day; row 6: the day is in the file
  twice; row 8: "lots" isn't millimetres; row 9: no figure). Importing
  keeps the 4, on the dates in the file as they are (not moved a day: a
  file's dates should already be rain days); the same file again is
  refused. A row dated today or later is skipped.
- **RF8 Elsewhere.** The AI's read-only `rainfall` tool gives each gauge's
  totals (RF5-RF6), or the day readings for a date range. Analytics has
  `tohyee_farm_rainfall` (a row a reading, removed ones left out): RF1-RF7
  sum to 99.0 mm over 6 readings for Cowshed.

## Farming: MetService weather forecast (WX1-WX13; built by Claude 5 Nov 2026 when the owner asked for MetService forecasts with each farm's own key, Claude's rules, not yet reviewed)

Records only: nothing posts to the books.. MetService's
API hasn't been tried live from Tohyee: these use the made-up forecast
(`TOHYEE_WEATHER_PROVIDER=fake`). Tested in
`tests/unit/weather-forecast-rules.test.ts` and
`tests/integration/weather-forecast.test.ts`.

- **WX1 Setup and credit.** Only admins see Settings › Farm › Weather
  (MetService); a viewer or farm staff is refused, and so is anyone from
  another organisation. The setup carries on at the step it was left on.
  MetService's credit, "This data was provided by MetService Limited.",
  sits right under each table of forecast numbers, in the same size type.
- **WX2 Key and units.** Aroha pastes her key: it's kept encrypted, and no
  answer, audit entry or browser page has it again. One farm with rain,
  temperature and wind (speed and direction: 4 variables) refreshed every
  3 hours: 4 units a refresh, 8 refreshes, 32 units a day, 960 in 30 days.
  Two farms with rain only, every 12 hours: 4 a day. Frost risk needs no
  extra variable. A test costs 1 unit.
- **WX3 A refresh.** The next 7 days hour by hour from the hour now is in
  (168 values a variable), for the farm's pin. 275.15 K is 2.0 °C, 5 m/s
  is 18 km/h, 1.26 mm/h is 1.3 mm, a value flagged noData is shown as a
  dash. Only the chosen things are kept, and only the latest forecast: a
  second refresh replaces it (one row a farm).
- **WX4 Days.** New Zealand days: 6 November starts 11:00 UTC on the 5th.
  The day's rain is the hours' total; low, high and strongest wind and gust
  are shown. The card shows the next 48 hours every 3 hours and 7 days; the
  Weather page shows every hour.
- **WX5 Warnings** (worked out from the numbers, said not to be
  MetService's official warnings): frost risk when the air is forecast at
  2.0 °C or below ("Frost risk: down to -0.5 °C."); heavy rain at 25 mm in
  a day ("Heavy rain: 26.0 mm in the day.") or 10 mm in an hour. 2.1 °C
  and 24 mm aren't flagged.
- **WX6 Age.** Refreshing every 3 hours, a forecast fetched at 8:00 is
  current at 12:00 and "Out of date" after 12:00. At 24 hours old it's no
  longer shown and the clean-up deletes it. With no connection the page
  shows what it loaded, with its age; nothing is saved on the device.
  Refresh (bookkeepers and up) is refused within 15 minutes of the last.
- **WX7 Problems.** 401 is a refused key ("MetService didn't accept the
  key…"): the kept forecast is deleted and refreshing stops. No units left
  (402, or 403/429 mentioning units, quota, limit or credit: not yet tried
  against the live service) and "not allowed" stop refreshing too, so
  nothing more is charged, until a test says Connected. A rate limit or an
  outage is tried again at the next refresh. Removing the key deletes the
  kept forecast.
- **WX8 Records, with acknowledgement.** Off: two refreshes keep 0 records.
  An admin acknowledges responsibility for complying with MetService's terms
  and enables records without a permission date, reference or uploaded file.
  Missing/false acknowledgements and non-admin requests are refused. The
  acknowledgement, actor and time are audited; no permission evidence is
  invented. Two more refreshes keep 2 records (and still 1 latest forecast).
- **WX9 Combining** needs the feature switch, "Use records in comparisons,
  Analytics and AI", which needs records enabled. Until then
  Forecast vs your rain gauge, Analytics' `tohyee_farm_weather_forecasts`
  and the AI's `weather_forecast_records` are refused or empty. With it:
  a rain day (9 am to 9 am, as a gauge is read) compares the gauge's
  reading with the forecast for it from the last record fetched before
  9 am that day; 8.5 mm read against 5.0 mm forecast is "+3.5". A record
  that doesn't cover all 24 hours gives no forecast for the day. Each
  Analytics row and the AI's answer carry the credit.
- **WX10 Turning records off** asks whether to delete them, and deletes
  by default (2 records gone, in the audit log); combining goes off, the
  Analytics table goes, and refreshes keep no more records. Keeping them
  for now is a choice, with "Delete them now" offered after.
- **WX11 Backups.** With 1 latest forecast and 2 records kept, a backup has
  the forecast table empty and both records.
- **WX12 Pictures** (24 Nov 2026; the owner asked Claude to suggest what's
  windy on a New Zealand farm and agreed to 40 and 60 as a setting for each
  farm). Each day in the week's table shows a picture with its word: Frost
  at 2.0 °C or below (as WX5), Rain from 1.0 mm in the day, and Windy once
  the day's strongest wind reaches the farm's "Windy from" figure, or its
  strongest gust reaches half as much again. The figure is 40 km/h unless
  an admin changes it for the farm (10 to 150): 39 isn't windy and 40 is;
  with gusts fetched, 59 isn't and 60 is. An exposed farm set to 55 doesn't
  call 45 windy, and counts gusts from 83. Changing the figure keeps the
  pin and the kept forecast. It means a windy day, not a limit for
  spraying. Frost and heavy rain warnings carry their picture too.
- **WX13 Sun and cloud** (24 Nov 2026; the owner asked for the pictures to
  be finished; the cut-offs are Claude's, not yet reviewed). **Cloud** is a
  fifth thing to fetch (MetService's `cloud.cover`, a percentage), off
  until an admin ticks it: one more unit a farm at each refresh, so rain,
  temperature, wind and cloud for one farm is 5 units a refresh, 40 a day
  every 3 hours. A day's cloud is the average through the daytime, 7 am up
  to 7 pm: clear by day and overcast all night is 10%, not 55%. With only
  night hours left in today, it has no sky picture. A day with no Rain picture
  leads with the sky: **Sunny** up to 25%, **Cloudy** from 75%, and **Some
  cloud** between (the sun and the cloud together): 25 is Sunny, 26 and 74
  are Some cloud, 75 is Cloudy. Rain says enough about the sky, so a wet
  day shows Rain alone. The hour-by-hour table has a Cloud (%) column.
  Without cloud fetched, nothing about it is kept or shown.
