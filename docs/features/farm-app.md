# Features: Farming: the Farm app

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Offline use is for phones and tablets** (OFC1-OFC4): a computer no
  longer keeps farms for offline use by itself. A laptop that leaves the
  office can turn it on from Farm › More › Offline (**Keep farms on this
  computer**), for that computer only.
- **Farmer-friendly farm pages, step 1**: farm
  pages open on the farm you last worked on (remembered for you on the
  server, on any device, and forgotten when that farm is taken off you or
  archived). Pasture readings, grazings and supplements load from the
  server a page at a time (25, then Show more) with From, To and paddock
  filters; the farm's cover, feed wedge and supplements by month are worked
  out on their own, so paging never changes them. A record sent for one
  farm with a paddock from another is refused, so switching farms can't put
  it on the wrong farm. On a phone, paddocks, the feed wedge, readings,
  grazings, supplements and latest soil tests are one line each that opens;
  Remove sits apart and asks first; buttons and fields are at least 44px.
  Plainer words: "Paddock area", "Farm costs" (with FWE as a hint),
  "Changes" for fertiliser plans; internal codes are gone from farm pages.
  The Farming API's readings and the AI's farm lists use the same pages.
- **Farm staff**: a **Farm staff** role under
  People and roles records field work (cover readings, grazings and days
  out, supplements fed, soil samples) and reads paddocks, pasture, soil and
  the farm calendar, on the farms an owner or admin chooses for them, and
  nothing of the books: journals, contacts, reports, exports, search, money
  on farm pages, the notebook and the AI are all refused on the server. Their
  top bar has the Farm menu's field pages only. Farm app keys work for them,
  on their farms. Removing a record stays with bookkeepers and up.
- **The farmer's workspace** (now the Farm app): Farm › Today (`/operations/farm`) has **Today · Map · Log · Safety · More**, as
  tabs along the bottom of a phone. The farm being worked on stays at the
  top. **Today** has today's and the next few days' jobs from the farm
  calendar, the mobs in now, a compact map that opens to its full height,
  and the farm's app tiles. **Map** colours paddocks by days since grazed
  or by the cover reading's age, with a key, and a list of every paddock;
  tapping one opens its card (cover and how old it is, mob, last grazed,
  recent records, Add cover and Mob in or out). **Safety** is a placeholder
  until farm health and safety. **More** has every table under
  Details, and year-end and setup. Farm staff land on Today. **App tiles**
  (a name and an address) are added by admins on Farm apps, now headed
  Manage integrations for the keys; a tile never holds a key (tenant
  migration 0187). Paddock numbers on the map stay readable on a phone.
- **Quick logs and the farm walk**: the Log tab
  records a mob in, a mob out, a cover reading or feed, one question a
  screen with today and the paddock or mob filled in where known, then a
  check before saving. **Farm walk** goes paddock by paddock with a big
  number box, saving each reading on the phone as it's typed, so closing
  the app and coming back carries on where it was. Every record is kept on
  the phone first (Saved on this phone), sent when there's a signal
  (Synced), or marked Needs attention if Tohyee refuses it or it keeps
  failing (kept and tried again hourly until it goes or the person lets it
  go; it doesn't hold up the others); it's never sent to another farm or written over another person's record. A record changed
  or added while another is being sent is kept and sent as it is now
 . If the phone's storage is full or blocked, it says **Not
  saved on this phone** with a warning to keep the page open, sends it
  straight away, and has **Try saving on this phone again**. Each carries
  its own operation id (tenant migration 0188), so sending it twice makes
  it once. The pages themselves still need a signal to open: there's no
  offline app yet. Not kept in
  Tohyee yet: rainfall, photos and voice notes, treatments, births and
  deaths. (Rainfall is kept now: see Rainfall above.)
- **Tractor and spreader mode** (tenant migration 0197): Farm › Map › **Tractor mode** (also under More). Choose
  spreading, spraying, mowing or other work, the paddocks (or none, an
  **Unassigned paddock** job) and the equipment, whose working width and
  implement offset are saved as dated versions. **Start** opens a
  full-screen map (portrait phone or landscape tablet) with the GPS
  accuracy, a big **Working ON/OFF** separate from recording, **Pause**,
  **Finish**, follow and recentre, north up, the estimated worked area,
  overlap and share of the paddocks, and Safety's hazards and no-go zones as
  a reminder. It records only while Tohyee is on screen, keeping the screen
  awake where the browser allows, and says **NOT RECORDING** when the screen
  went off, GPS was lost or weak, or location permission was removed. Each
  GPS fix is kept on the device as it comes; Carry on picks a job up after
  Tohyee closed. Coverage is worked out from the width swept with Working
  ON, overlapping passes counted once, clipped to the paddocks, with GPS
  gaps, jumps and standing still shown as gaps, not invented coverage.
  **Finish** shows the map and numbers, takes the product, rate and
  quantity (marked entered, not measured) and sends the job through the
  device's one queue, with the same statuses as other work kept on the
  device; sending twice makes it once. With no
  connection the map's hazards can come from the farm's offline copy,
  with its age. On the website each job shows the track against the
  worked footprint, what happened when, the settings used, links to a
  fertiliser plan or a chemical, re-clipping to chosen paddocks,
  withdrawal, and **GeoJSON**, **GPX** and plain-text **Summary** exports.
  Everything says it's a phone GPS estimate, that Working ON/OFF is the
  operator's switch and that entered values aren't measured. Every change
  to a job's details is kept as a version with who, Tohyee's time and,
  for a correction (the wrong units, quantity or product), why; the
  **History** card and every export show earlier → new values. **Working
  was left ON?** marks a time as not working: the estimate leaves it out,
  the track stays as recorded. Jobs changed before this show "Earlier
  edits not recorded" (tenant migration 0205).
  Nothing posts to the books. Not tried in a real paddock or on a real
  phone yet.
- **Farm as its own app, from real phone use**: **Farm** is an app beside Accounting, CRM and
  Analytics (the app switcher, the phone menu and Ctrl K). Its top bar is
  Today, Map, Log, Safety, Effluent and More. Farm staff have Farm only.
  Permissions are unchanged; farm pages keep their addresses. The **Farm
  tabs** (Today · Map · Log · Safety · More) come from the farm pages'
  shared layout, so they're on every farm page: direct links, reloads,
  pages opened offline, and Farms and paddocks, Pasture, Soil and the
  calendar too. The page's tab is marked, the chosen farm stays, and pages
  leave room for the tabs and the phone's own bar. **More** shows
  the farm's pages the way a phone shows its apps: a grid of pictures with
  their names underneath, under the Farm menu's own headings (Paddocks and
  feed, Stock, Weather, Jobs and records, Year end and money, Apps and this
  device), Effluent first. The phone's ☰ menu draws Farm's More the same way.
  Both come from the one Farm menu, so a page added to it appears in each.
  **Mobs**, **Tasks** and **Rainfall** open with the same dark panel as the
  medicine cabinet (`FarmHero`): the farm's name, a few figures, and the
  page's own tiles to tap. Mobs shows each mob with its head, class and
  paddock (amber when it's in no paddock, red while a withholding is in
  force); Tasks shows what's overdue or due today; Rainfall shows each
  gauge's last reading (amber when it hasn't been read for a week).
  **Animals** shows the tagged animals in each mob beside the mob's head
  (tapping a mob lists its animals), and **Soil tests** shows the eight
  newest results with how many paddocks have been tested. Each tile has a
  small picture drawn in code (`farm-hero-art.tsx`): a gauge that fills to
  the reading, a pen with a dot per fifty head, an ear tag in the mob's tag
  colour, a pinned note, a soil core. **Pasture and feed** opens with the
  feed wedge drawn as a chart (a bar per paddock, highest cover first, the
  average as a dashed line), and **Fertiliser plans** shows each plan as a
  tile to open. **Weather** opens with a tile for each of the next seven
  days (high, low, rain, wind and the day's pictures; red while a frost or
  heavy-rain warning stands) over a chart of the next 48 hours' temperature
  and rain. **All farms compared** shows each farm's cover as a tile, amber
  when its last farm walk is over 14 days old. **Water** shows the farm's
  mapped pipes as tiles; tapping one sizes it, as the list below does. The
  water sums themselves are unchanged. They are first drafts; issue #121
  tracks better artwork and the pages still without a panel. The lists,
  forms and what they record are unchanged. **Safety** has a labelled
  **Emergency details** area (address, entrance, contacts to tap, 111 as a
  phone link); the large Call 111 button is gone. **Get Tohyee on this
  device** picks the steps for the browser it's opened in (Safari,
  Chrome, Edge, Samsung Internet, Firefox, Opera; iPhone, Android,
  computer), says it's a web app (the Android APK is offered beside it), says honestly where a
  browser can't install, and lists every other browser's steps. **Use my
  location** is on every map (farm map, paddocks, hazards, effluent,
  tractor mode's start): not asked, allowed, blocked, unavailable or timed
  out; accuracy; after a block, that browser's steps and **Check again**.
  It only moves the map on this device. **Tractor mode** says "Limited —
  keep Tohyee open and your screen unlocked while recording…" before
  Start and beside its controls (in a browser; the Android app says what it does instead). Not built here: farm members on the map
  (separate work). Checked in Chromium only; not on real
  phones, and not in a real Firefox or Safari.
- **Farm members on the map** (tenant migration 0207; not yet reviewed by the owner): on Farm › Map, **People on the
  map** lists who has chosen to share their location with that farm and
  draws them as initials avatars with an accuracy circle (no profile photos
  in Tohyee yet). **Share my location…** shows a short privacy notice, then
  shares for 1-12 hours (4 by default) until a time it states. Only while
  Tohyee is open on the phone (no background or locked-screen sharing).
  Every farm page shows a Sharing banner with **Stop sharing**. Markers
  updated in the last 5 minutes are solid ("Updated 2 min ago"); older ones
  are grey and dashed ("Last known 12 min ago (not live)"), and everything
  is "not live" for someone offline; a fix over 100 m out is drawn as an
  area, and one over 2 km isn't kept. Only members who work on that farm
  see it, enforced on the server; other farms and
  organisations are not found. Only the latest position is kept, deleted
  when sharing stops or ends and never kept beyond 24 hours; it isn't in
  backups, exports, Analytics or the offline pack. An AI app connected by
  someone who works on the farm can look up who's sharing and their latest
  position (`farm_people_locations`; the owner's decision), and the notice
  says so. Sharing started under the earlier notice, which said AI tools
  couldn't, was ended (migration 0346), and a page still showing an older
  notice can't start sharing until it's reloaded. Starting and
  stopping are in the audit trail, positions aren't.
