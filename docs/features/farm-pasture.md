# Features: Farming: pasture, soil, weather and satellite

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Soil tests** (Farm, Soil tests, tenant migration 0136).
  - **What's kept:** each test is a sample on a paddock and date, with
    the lab, lab reference and depth. Results are kept as the lab
    reported them, units included and "<0.5" kept as written, with no
    conversions and no judgement of high or low.
  - **Importing:** a lab's CSV or Excel (.xlsx) file. The preview shows
    how each column was matched (paddock or sample name, date, lab
    reference, depth, or a result with its unit), and any of it can be
    changed before importing. The same file can't be imported twice.
  - **Entering by hand:** a test can be typed in instead.
  - **Lab reports:** the report is attached to the test as a file.
  - **Summary:** each current paddock's latest results and how long ago
    they were taken, with paddocks never tested flagged.
  - **Analytics:** results are copied as `tohyee_farm_soil_results`.
- **Fertiliser plans** (Farm, Fertiliser plans, FB1-FB8 approved by the owner, tenant migration 0134). Turning Farming on adds **6310
  Fertiliser and lime** and **6320 Fertiliser spreading**, unless those
  codes are already used.
  - **Products** record N, P, K and S as percentages by weight.
  - **Plans** are budgets and post nothing. A plan lists paddock, product,
    kg/ha, treated hectares (starting as the effective area) and quoted
    price a tonne, plus a spreading quote a hectare. Each change is saved as
    a new **version**, and earlier versions are kept.
  - **Bought:** fertiliser is expensed when its bill is approved. Approved
    6310 bill lines are linked to the plan, which posts nothing.
  - **Applied:** applications are entered or **imported** from a CSV
    (Paddock, Product, Date, Tonnes, optionally Treated ha). The import shows
    a preview first, and the same file can't be imported twice. Each
    application is costed at the linked bills' average price. Anything beyond
    what they bought uses the quoted price, marked "quoted", with a warning.
    An application can't be removed while a spreading bill is linked to it.
  - **Spreading:** a 6320 bill line is linked to the applications it
    covered and shared by hectares, for paddock costs only.
  - **Planned against actual** compares, for each product, tonnes planned,
    bought and applied, with cost expensed, applied and not yet applied. For
    each paddock it shows kg N/ha and cost (and cost a hectare).
  - No rates are recommended, and nutrient loss isn't worked out. Tax
    spreading (s EJ 3) is left to the tax return.
- **Pasture and feed** (PF1-PF8): Farming ›
  Pasture and feed records cover readings (typed, or imported from CSV or
  Excel with a preview), shows each paddock's growth and the farm's cover
  and feed wedge on a date, and records grazings (what was eaten, with
  covers before and after) and supplements fed in kg DM. Satellite and
  model readings are labelled as estimates. Records only.
- **Rainfall** (RF1-RF8, tenant migration 0246):
  Farm › More › **Rainfall**. A farm has rain gauges (named, with a note,
  optionally placed on the map as a blue "R"). Farm › Log › **Rain gauge**
  records the mm read that morning for the day before (the rain to 9 am,
  as official records do), with **No rain (0 mm)**, through the
  device's queue, so it works with no signal and is kept once. Readings can
  be changed and backdated, with who and when kept; bookkeepers remove one
  entered by mistake (kept). Rainfall shows this month, this season and the
  last 12 months, and a chart and table by month or season, each beside the
  same time last year, with how many days have a reading (a missing day is
  never counted as dry). Bookkeepers import a gauge's readings from CSV or
  Excel with a preview. In Analytics as `tohyee_farm_rainfall`; the AI has
  a read-only `rainfall` tool. No outside weather data is mixed in (the
  MetService forecast below is kept apart).
- **MetService weather forecast** (WX1-WX13, tenant migrations 0257, 0260, 0261 and 0307): each organisation uses its own MetService key.
  Settings › Farm › **Weather (MetService)** (admins) walks through what it
  costs (MetService's API units, paid to MetService), getting a key, pasting
  and testing it, each farm's pin (the middle of its paddocks to start),
  what to fetch (rain, temperature, wind, gusts, cloud) with a units estimate, and
  turning it on. Today has a **Weather forecast** card (the next 48 hours
  and 7 days, frost and heavy rain flags, when it was updated) and More has
  a **Weather** page by the hour; both carry "This data was provided by
  MetService Limited." Each day in the week shows a picture with its
  word: **Frost**, **Rain** (from 1 mm) and **Windy**, from each farm's own
  "Windy from" figure (40 km/h unless an admin changes it; gusts count at
  half as much again). Ticking **Cloud** in what to fetch (one more unit a
  farm at each refresh) adds **Sunny**, **Some cloud** and **Cloudy**, from
  the day's average cloud between 7 am and 7 pm, on days with no rain
  picture. Refreshed every 3 hours by default; a refused key or
  no units left stops refreshing. Only the latest forecast is kept (24
  hours at most), never offline or in backups. An admin can enable forecast
  records after acknowledging responsibility for compliance with MetService's
  terms, without permission paperwork. A second switch enables rain-gauge
  comparisons and access in Analytics
  (`tohyee_farm_weather_forecasts`) and the AI (`weather_forecast_records`).
  Not yet tried against MetService's live service.
- **Satellite vegetation: the pipeline** (tenant migration 0253; docs/SATELLITE-VEGETATION.md): optional, free Sentinel-2
  pictures of a farm's paddocks from the organisation's own Copernicus
  account, worked into greenness (NDVI) a paddock: mean and median, clear
  pixels and clear share, tied to the paddock boundary version used. Cloud
  and shadow are missing, never zero; small and narrow paddocks are
  flagged. One quiet worker checks each farm about once a day, with
  idempotent jobs, checkpoints, retries, and pauses at the monthly budget,
  the storage limit or a full disk. Pictures are files on the data disk
  with a retention; the numbers stay. A "Test one farm" measure for the
  pilot. Greenness, not feed: no kg DM/ha. The Copernicus connection is
  not yet tried against the live service; made-up demo pictures stand in
  for tests and the demo farm.
- **Satellite vegetation: setup and the map**: Farm ›
  Map › Satellite vegetation walks owners and admins through it one step a
  screen (the free Copernicus account, the OAuth client, Test connection,
  a farm and its boundaries, Test one farm with a preview, the budget,
  turning it on), saving progress. The farm map gets Aerial / Vegetation /
  Change, the capture date and other dates, a fixed legend with missing
  coverage striped grey, the greenness note and the Copernicus
  attribution; a tapped paddock shows its numbers and trend. The help is in
  docs/SATELLITE-VEGETATION.md.
- **Satellite vegetation: farms, offline, Analytics and the AI**: an overview of every farm you can see; the
  latest clear picture and up to 3 earlier ones (2 MB at most) and each
  paddock's trend in the offline map pack; `tohyee_farm_paddock_greenness`
  in Analytics (members who see every farm); and a read-only
  `paddock_greenness` AI tool with acquisition time, clear share and
  uncertainty, which never converts greenness to kg DM/ha. Not built:
  Wi-Fi-only downloads (browsers can't reliably tell) and pasture cover
  estimates (a separate piece of work).
- **Paddock photos and covers from photos** (tenant migration 0209): a cover reading on the Log, each paddock on a
  farm walk, and a new **Paddock photo** button (also **Add photo** on a
  paddock's card) take photos of the paddock. Each is a compressed copy with
  the phone's time and, if asked, where the phone was, kept through the
  device's queue like safety photos, so it waits without a signal and is
  kept once however often it's sent. A photo taken with a reading is linked
  to it whichever reaches Tohyee first. Every paddock card has a **Photo
  diary**: its photos by the day taken, beside that day's readings, each
  marked Measured or Estimate. Photos are seen and added like cover
  readings (farm staff and bookkeepers add, viewers look, on their own
  farms); a bookkeeper can remove one (hidden and kept).
  The person's **own AI** (an AI key or connected app) can list photos
  waiting for an estimate (`list_pasture_photos_awaiting_estimate`), look
  at one (`get_pasture_photo`, the image, up to 3.5 MB), and with **Make
  drafts** propose a cover in kg DM/ha with how sure it is and why
  (`propose_pasture_cover_estimate`). The AI isn't given where the phone
  was or any reading. A proposal is shown as **AI estimate from a photo,
  not measured** on Pasture and feed › **Covers from photos** until a
  person accepts it as a reading, changes it first, keeps it beside the
  photo's own reading for comparison, or declines it; each decision is kept
  with who and when, and is made once. An accepted one is a reading by the
  method "AI estimate from a photo, not measured", counted as an estimate.
  Tohyee itself calls no AI and sends photos nowhere; with no AI connected
  the card says how to connect one, and covers are entered by hand.
  **Photo estimates beside other readings** shows, per farm and by method
  (plate meter, satellite, imports...), how far the AI's own figures were
  from other readings of the same paddock within 0-7 days (2 by default)
  over the last year: the average, the range and the count, in neutral
  words. It never adjusts an estimate. There's no Pasture.io connection
  yet: its readings can come in through the reading import.
