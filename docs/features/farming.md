# Features: Farming: general

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Farm benchmarks by farm** (Farm › Benchmarks, FR1-FR8, tenant migration 0182, not yet reviewed): as is common practice with tracking
  categories, a chosen tracking category carries the farm and each farm is
  linked to a value. The year's gross farm revenue, working expenses and
  operating surplus are split by farm, with **Not allocated** shown (never
  spread) and a total that is the organisation's benchmarks. Each farm's
  own hectares, cows, stock units and milk solids are entered for the year,
  and its per-unit amounts use only those. Shared costs and charges
  between farms are moved with journals. Needs Advanced features on.
- **Farms each member works on** (People and roles, FMA1-FMA8, tenant migration 0183, assigned farms only"):
  with two or more farms, viewers, bookkeepers and report viewers see and
  record only for their farms (or all farms if chosen); owners and admins
  see every farm. Not assigned yet means no farms, with a warning on the
  screen. Enforced on the server for every farming route, Home's farm
  cards, the shared farm calendar, farm apps and AI tools; the farm
  notebook and Analytics' farm tables need all farms.
- **Farms and paddocks** (Farm menu, tenant migration 0133): an optional module, part of Accounting, turned on in
  Settings, Modules. **Farms** hold **paddocks**. The farm selector supports
  multiple properties within one organisation. Maps, soil, pasture and
  fertiliser share the selected farm in the current browser tab, separately
  for each user and organisation. With multiple farms and no saved choice,
  the user chooses before working; an unavailable saved or linked farm never
  silently falls back to another one, and the page says so. With one farm
  there's no selector. Links can open a farm (`?farm=`); Home's pasture,
  catch-up and fertiliser lines use them. Boundary imports
  show their destination farm in the preview and import button, and an
  archived farm can't be imported into. Farm Home remains an all-farms overview:
  money, livestock and performance are organisation-wide, not separate books
  or farm profitability reports. **All farms compared** (Farm menu, and from the farm selector, PF9): each active farm's
  area, pasture cover with its reading dates and freshness, paddocks
  missing readings, and latest fertiliser plan, with links to that farm's
  records, and a total row worked from every paddock (not an average of
  averages). No money figures. A paddock's identity
  doesn't depend on its name, and its **effective area** (what plans use,
  FB1) sits beside its **mapped area**. The mapped area is worked out from
  its boundary, geodesically on WGS84 with GeographicLib, with no PostGIS.
  Boundaries are versioned GeoJSON; the newest is current and earlier ones
  are kept. **Splits and merges** retire the old paddocks on a date and link
  the new ones to them, so history keeps its own areas (FB7); a retired
  name can be used again. **Importing** a GeoJSON file shows a preview first:
  paddocks are matched by name; new names add paddocks; a changed shape
  adds a boundary version; shapes that cross themselves, aren't closed or
  are in NZTM metres are skipped with the reason. The same file can't be
  imported twice. The **map** draws the paddock outlines to scale, north
  up. With an organisation's own free **LINZ Basemaps key**, **aerial
  photos** show under the outlines. An owner or
  admin adds it in three steps on the farm **Map** (All settings › **Aerial photos for farm maps** opens it there; also on Farms and paddocks): open LINZ Basemaps, copy its API Key box,
  paste it. Tohyee checks it straight away by loading one photo in the
  browser and says "Aerial photos are on" or what went wrong. Tohyee keeps
  the day the key was saved; from day 80 of a standard key's 90 owners and
  admins are reminded on Farm Home. When photos stop
  loading, the map says so and shows the same three steps. Without a key,
  maps show the outlines on a plain background with "Add aerial photos
  (free, 1 minute)". The browser loads photos straight from LINZ, with
  LINZ's attribution; Tohyee's server never keeps them, and fetches one
  only when a person's own AI asks to look at a place (LZ6). Phones
  keep each farm's area (zoom 14-18, capped) for use without a signal (see
  docs/MOBILE-APP.md). Photos can be switched off on the map. In **Analytics**, while Farming is on, the books copy
  also carries these tables, row for row as recorded:
  - `tohyee_farm_paddocks` (with each one's current boundary as GeoJSON)
  - `tohyee_farm_fertiliser_products`
  - `tohyee_farm_fertiliser_plan_lines` (every version)
  - `tohyee_farm_fertiliser_applications`
  - `tohyee_farm_fertiliser_bill_links` (bill id and line, to join
    `tohyee_bill_lines`)
  - `tohyee_farm_soil_results`

  Tapping a paddock shows its soil tests and fertiliser applications.
  **Drawing**: a paddock is drawn on the map by tapping its
  corners, or redrawn from its panel, with pan, zoom and "My location".
  Outlines that cross themselves are refused, and overlaps with other
  paddocks are warned about. **Importing** also reads KML and KMZ (Google
  Earth) and zipped shapefiles. Shapes in NZTM2000 are converted, and
  other projections are refused with a plain message.
- **Co-op shares** (Farm, Co-op shares, tenant migration 0172, examples CSR1-CSR10, not yet reviewed). A register of
  the farm's shares in co-ops (Fonterra, Ballance, Ravensdown, Silver Fern
  Farms and the like), one line per co-op and share class.
  - **What's kept:** each movement (brought forward, bought, issued
    without payment, sold or surrendered, adjustment) with its date,
    quantity, value and source statement; and each dividend (with
    imputation credits), rebate and retention, kept apart from the shares
    and from each other.
  - **The register for a year:** each holding's opening quantity and
    value, the year's movements, the closing quantity and value, and the
    year's dividends, rebates and retentions. A holding can never go below
    no shares or no value.
  - **Statements:** the co-op's statements are files on the holding, and
    each entry names its statement, its file, or both.
  - **Year-end pack:** the register and the year's statements go in it.
  - **Not built:** ledger links or proposed postings, a Fonterra share
    standard calculator, and share valuation.
- **The AI fills a farm in from its papers**: a lab's soil test results
  (`record_soil_test`, as reported, one call a sample, refused when that
  paddock, day and lab reference is already saved), mobs already on the
  farm (`add_mob`, which changes nothing in the books' livestock count),
  animals by tag (`add_animals`, all or none, so herd tests can match
  them), and, for owners and admins after a preview, the first year's
  opening livestock (`set_livestock_openings`). Each calls the service
  its screen calls.
- **Farm team tasks** (FT1-FT7, tenant migration 0247): Farm › More › **Tasks**. A task has what needs doing, a due day,
  and optionally who it's for (someone on that farm's team), a repeat
  (weekly, 2-weekly, 4-weekly, monthly), a paddock, a map pin (an amber "T"
  on the Map) and a note. Done and Undo keep who and when; a repeating task
  moves to its next date. Today has a Tasks card with Done (works with no
  signal), the farm calendar shows the next 30 days, and the person it's
  for gets reminders in the Android app with their safety actions.
  Only bookkeepers and up cancel a task; cancelled tasks are kept.
  A task can only be given to someone whose access is current; an open task for someone whose access has ended or not
  started shows **Needs reassigning** on Tasks, Today and the calendar,
  and stays theirs until someone changes it.
 A task can also have a **category** in the farm's own words (FT9, tenant migration 0318), offered from the ones already in use, and the list can be narrowed to one.
- **Farm timeline, grazing history import and farm words** (TL1-TL5, tenant migration 0236; common NZ practice, not yet
  reviewed): Farm › More › Farm timeline lists moves, sales and other mob
  events, treatments, weights, breeding records and sprays in one list,
  filtered by mob, paddock, kind and dates. Grazing history imports from
  CSV or Excel (mob records' rows become their moves; no head count
  changes). Admins can rename farm words (mob, actions, kinds and classes)
  for the screens only. The AI reads mobs, treatments and the timeline
  (list_mobs, list_animal_treatments, farm_timeline).
- **The AI reads farm data** (AIW10-AIW14): a connected AI
  can read soil tests, fertiliser products and plans, pasture cover,
  readings, grazings and supplements fed, and work out a proposed
  fertiliser application's tonnes, nutrients and cost without saving it.
- **Farm apps and the Farming API** (FA1-FA8): Farm › Farm
  apps makes keys for people's own apps, with scopes to read farms, soil
  and pasture and to record soil samples and pasture readings, through
  `/api/farm-apps/v1` (OpenAPI 3.1). A sample soil sampling app is in
  `examples/farm-apps/soil-sampling`, and soil samples taken in the field
  show on Soil tests. Guide: [FARM-APPS.md](../FARM-APPS.md).
