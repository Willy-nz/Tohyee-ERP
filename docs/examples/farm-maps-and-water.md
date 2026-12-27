# Worked examples: Farming: maps, water and virtual fencing

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

## Farming: map assets and measuring (MA1-MA6; built by Claude 5 Nov 2026 when the owner asked for the missing farm features, Claude's rules, not yet reviewed)

Records only.. Tested in `tests/unit/map-assets.test.ts`
and `tests/integration/map-assets.test.ts`.

- **MA1 Points.** Tama (farm staff on Home farm) adds "Trough in 12", a
  trough at 169.8045125, -46.1805267 (kept to six places: 169.804513,
  -46.180527), note "Ballcock sticks". A trough with no place, a kind
  "windmill" and a longitude of 200 are refused. Rangi (a viewer) sees it
  but can't add one; Tama can't see Runoff's.
- **MA2 Lines.** "Boundary fence" through (169.8, -46.18) twice, (169.801,
  -46.18) and (169.801, -46.181): the repeated point is dropped, and it's
  **188 m** long (77 m east, 111 m south). One point, or two the same, is
  refused, and a fence can't be changed into a gate.
- **MA3 Changed and removed.** Renamed "Trough, paddock 12" and moved: the
  note stays, and who changed it is kept. The fence removed is kept, marked
  removed by Tama, and is no longer on the map.
- **MA4 Distance.** 0.01° of latitude at 46° S is **1,112 m**; 640.4 m
  shows "640 m", 1,249 m "1.25 km".
- **MA5 Area.** Corners 0.001° apart (about 77 m × 111 m) close to **0.86
  ha**, shown as "8,5xx m² (0.86 ha)"; 12.344 ha shows "12.34 ha". Fewer
  than three corners is no area.
- **MA6 Layers.** Assets, rain gauges and tasks are told apart by their map
  ids, effluent by its blue, and everything else is a hazard.

## Farming: the AI setting up a farm's map (AIM1-AIM7 and FRN1; built by Claude 3 Dec 2026 when the owner asked for an AI tool to add paddocks and maps; following common practice, not yet reviewed)

Records only. A person's own AI can add paddocks, change one, give one its
boundary and add map assets, through the same services the screens use.
Tested in `tests/integration/ai-farm-map-tools.test.ts`.

- **AIM1 Adding paddocks.** On Home farm the AI adds three paddocks from a
  soil report in one go (`add_paddocks`): "8" with 6.20 ha, "13" with 7.85
  ha and "19" with no area yet. The farm then shows 3 paddocks and **14.05**
  effective ha. It's a "Make and post" tool, for bookkeepers and up, as the
  Paddocks screen is.
- **AIM2 All or none.** Adding "20" and "13" again is refused because the
  farm already has a 13, and 20 isn't added either: still 3 paddocks.
- **AIM3 A paddock with its shape.** "Lee" is added with corners 0.001°
  apart at 169.8, -46.18 (about 77 m × 111 m): its mapped area is **0.86
  ha**, and the boundary's source reads "From the farm map file". With no
  source given it reads "Given by the AI". A shape that isn't closed is
  refused.
- **AIM4 Changing one.** `update_paddock` renames "19" to "19 Top" and sets
  5.40 ha: the farm's effective area becomes **19.45** ha. Giving neither a
  name nor an area is refused.
- **AIM5 A boundary later.** `set_paddock_boundary` gives "8" the same
  0.86 ha shape: it has 1 boundary version, and a second call makes 2 (the
  first is kept). Its effective area stays 6.20 ha.
- **AIM6 Map assets.** `add_farm_map_asset` (a "Make drafts" tool, as farm
  staff can on the map) adds a trough "Trough in 8" at 169.8005, -46.1805.
  A trough with no place is refused.
- **AIM7 Renaming the farm.** `update_farm` renames "Home farm" to "Home
  block": its 5 paddocks and its notes ("Milking platform") stay. Renaming
  it to "Runoff", which another farm is called, is refused, and so is
  giving neither a name nor notes.
- **FRN1 Renaming on the screen.** Rename on the farm's card saves the new
  name. A change that doesn't give the notes, or whether the farm is in
  use, keeps them as they were: an archived farm renamed stays archived.
- **What isn't done.** Splitting, merging and retiring paddocks, changing
  or removing map assets, and adding or archiving farms stay with a person.
  The AI has no aerial picture to trace: it only saves shapes it's given.

## Farming: which devices keep farms for offline use (OFC1-OFC4; built by Claude 3 Dec 2026 when the owner said a desktop doesn't need offline and a laptop should be able to choose; not yet reviewed)

No money. Tested in `tests/unit/offline-this-device.test.ts`.

- **OFC1 Phones and tablets.** Mere's iPhone, an Android phone and an iPad
  keep the farms she can see by themselves, as before, and say "Ready
  offline" on the farm bar.
- **OFC2 Computers.** The office desktop (Windows, no touch), a Windows
  laptop with a touch screen and a Mac keep no farms and say nothing about
  offline use on the farm bar. Their farm pages need a connection.
- **OFC3 Turning it on for one computer.** On her laptop Mere opens the
  Offline page and chooses **Keep farms on this computer**: it then keeps
  them like a phone does. The choice stays with that browser on that
  computer: the office desktop is unchanged. **Stop keeping farms on this
  computer** turns it off and removes what was kept.
- **OFC4 Work waiting to be sent.** A record made on a computer while the
  connection dropped still waits and is sent when it's back, whether or
  not the computer keeps farms. Stopping never removes it.

## Farming: LINZ addresses, parcels and aerial photos for the AI (LZ1-LZ9; built by Claude 3 Dec 2026 when the owner asked for the AI to look at LINZ data and make a farm map from the aerial photos; not yet reviewed)

No money. The owner chose on 3 Dec 2026 that each organisation brings a
second free LINZ key, for the LINZ Data Service, and that Tohyee's server
may fetch aerial photos with the organisation's aerial photo key when a
person's own AI asks to look at a place. The maps people see still load
their photos straight from LINZ in the browser. LINZ is a pretend one in
the tests, with made-up keys and land: `tests/unit/linz-data.test.ts`,
`tests/unit/aerial-photo.test.ts` and
`tests/integration/ai-linz-tools.test.ts`.

- **LZ1 The key.** Aroha (owner) pastes the organisation's LINZ Data
  Service key ending "cdef" on the Farming screen. A bookkeeper can't save
  one, and "not a key!" is refused. Afterwards every screen is told only
  that a key is saved, when, and its last four characters: the key itself
  never leaves the server. Removing it stops the lookups ("There's no LINZ
  Data Service key saved").
- **LZ2 An address.** The AI asks for "405 Example Burn Road" and gets
  "405 Example Burn Road, Sampleton" at 169.8005, -46.1805, up to 20
  matches. Only letters, numbers, spaces and , . ' / - go into the
  question to LINZ: "x%' OR 1=1 --" is refused.
- **LZ3 Parcels.** At a place, within up to 3,000 m of it, or on a title
  number ("OT19C/115"), up to 60 parcels.
- **LZ4 What comes back.** "Lot 2 DP 12345", Fee Simple Title, Otago,
  title OT19C/115, **0.86 ha** measured from its shape (corners 0.001°
  apart), with the shape in longitude and latitude whichever way round
  LINZ sent the pairs. A parcel whose shape isn't closed comes back with
  its description and the problem, and no shape. LINZ doesn't say who
  owns a parcel: the AI is told to check with the person which are
  theirs.
- **LZ5 When LINZ won't answer.** A refused key, too many requests, an
  answer that isn't a list, and no connection are each said in a plain
  sentence that never repeats the key. A request LINZ turns down (it
  answers 400) also gives LINZ's own reason, such as *Illegal property
  name: full_address*: at most 300 plain characters, with the key taken
  out wherever it appears, and the same words noted in the server's log.
- **LZ6 A photo.** With the aerial photo key saved, the AI asks for a
  photo around a place at zoom 16, 3 tiles across: 768 × 768 pixels, about
  **1.66 m** a pixel at 46° south (about 1.27 km across), with the
  longitude and latitude of its edges and corners so a pixel can be turned
  into a place. Zoom is 10 to 20; 2 tiles across gives 512 pixels. With
  no aerial photo key: "Aerial photos aren't set up".
- **LZ7 What's drawn.** The farm's mapped paddocks are drawn in yellow,
  and a shape the AI gives is drawn in red, so it can check a boundary it
  traced before saving it. Where LINZ has no photo the tile is grey, and
  the answer says how many.
- **LZ8 A key that's run out.** LINZ's "invalid key" answer becomes "LINZ
  refused the aerial photo key: it has probably run out".
- **LZ9 Saving.** The AI saves "Lot 2" with the parcel's shape and source
  "LINZ parcel Lot 2 DP 12345": 0.86 ha mapped. A boundary it traced from
  a photo is saved with source "Traced by the AI from the aerial photo:
  check it", and it tells the person to check it on the map.
- **What isn't done.** Nothing from LINZ is kept. Tohyee doesn't work out
  which parcels make up a farm, or trace paddocks itself: the person's AI
  does, and a person checks. LINZ's parcels aren't for defining legal
  boundaries, and every answer says so.

## Farming: water pipes (FW1-FW6; built by Claude 26 Nov 2026 when the owner asked for a pipe sizer in farming, following common engineering practice, not yet reviewed)

No accounting: estimates only, nothing posted. Farm › Water sizes a pipe
and shows what each mapped water pipe does. Friction is Darcy-Weisbach with
the Colebrook-White friction factor (64/Re under Re 2,000), water at 15 °C,
wall roughness 0.007 mm for polyethylene. Bends, valves and fittings aren't
counted, and the screen says it's a guide, not a design. Tested in
`tests/unit/farm-water.test.ts` and `tests/integration/farm-water.test.ts`.

- **FW1 Speed and friction.** 110 L/min through 450 m of pipe with a
  40.8 mm hole, on the flat: the water moves at **1.40 m/s** and loses
  **5.28 m in each 100 m**, **23.7 m** over the length. That's the pressure
  needed at the start: 23.7 m, **232 kPa** (1 m of water is 9.80665 kPa).
- **FW2 Rise and fall.** The same pipe climbing 20 m needs 23.7 + 20 =
  **43.7 m** (429 kPa). Falling 40 m it needs none: 23.7 − 40 = −16.3, shown
  as **16.3 m to spare** at the far end. The friction is the same either
  way.
- **FW3 Bigger flow, smaller pipe.** Over 100 m, 110 L/min in the 40.8 mm
  pipe loses 5.3 m. At 220 L/min it loses **18.5 m** (about three and a
  half times) at 2.80 m/s, marked **Fast**. In a 26.2 mm hole, 110 L/min
  loses **45.3 m** at 3.40 m/s. 1 L/min is laminar and loses nothing worth
  showing. A missing figure, a hole under 5 mm or over 1,000 mm, or a rise
  over 2,000 m gives no answer.
- **FW4 The hole from the outside size.** Polyethylene pipe is sold by its
  outside diameter and its wall (SDR, outside ÷ wall thickness), so the
  hole is about outside − 2 × outside ÷ SDR: 50 mm SDR 11 is **40.9 mm**,
  63 mm SDR 11 is 51.5 mm, 63 mm SDR 17 is 55.6 mm, 32 mm SDR 13.6 is
  27.3 mm. A maker's table can differ a little, so a person can type their
  pipe's own inside diameter instead.
- **FW5 Every size, and a suggestion.** For 110 L/min over 450 m on the
  flat in SDR 11: 40 mm runs at 2.18 m/s and loses 69.3 m; **50 mm** runs
  at 1.40 m/s and loses 23.5 m; 63 mm runs at 0.88 m/s and loses 7.7 m. The
  suggestion is the smallest size at or under **1.5 m/s**: 50 mm. 5,000
  L/min has no suggestion in the list (up to 160 mm). Sizes over 6 m/s
  aren't shown.
- **FW6 The farm's own pipes.** Home farm's map has "Main to the back
  paddocks" (about 531 m) and "Spur to 14", a trough and a tank. Water
  lists the two pipes with their map lengths and the total, counts 1 trough
  and 1 tank, and leaves the fence out. Tama (farm staff) gives the main a
  40.8 mm hole, 110 L/min and a 12 m rise: 1.40 m/s, 5.28 m per 100 m over
  the map's length, plus the 12 m. (Since FW11 a tenth is added for
  fittings: 5.80 m per 100 m.) A size with no flow shows nothing worked
  out; an empty box clears a figure. A trough can't have a size, "wide" and
  2 mm are refused, Rangi (a viewer) can look but not change, and Tama
  can't see or change Runoff's pipe.

**Stock water and pumps (FW7-FW10; built by Claude 26 Nov 2026 when the
owner asked for them, following common practice, not yet reviewed).** No
accounting, and nothing saved. Tested in
`tests/unit/farm-water-demand.test.ts`.

- **FW7 What the stock drink.** Litres a head a day start from the
  allowances regional plans use for stock water (the Canterbury figures):
  milking cows 70, dry dairy cows 45, beef cattle 45, calves 25, ewes with
  lambs 15, other sheep 6, lambs 2, horses 35 (and deer 20, FW12). Each can be changed. 300
  milking cows drink 300 × 70 = **21,000 L** a day. Stock drink most of it
  in a few hours: over five hours that's 4,200 L an hour, **70 L/min**
  (14 L a cow an hour, the dairy welfare code's recommended best practice
  for peak supply). Spread over 24 hours, as a tank filling all day, it's
  14.6 L/min. With 80 calves and 1,200 sheep as well: 21,000 + 2,000 +
  7,200 = **30,200 L**, 100.7 L/min at the peak. Over four hours instead,
  the cows alone need 87.5 L/min. No stock, a minus head count or hours
  over 24 gives no answer.
- **FW8 A pump and a pipe.** A pump's chart gives 62 m at 20 L/min, 55 m at
  60, 42 m at 100 and 22 m at 140. The pipe is 450 m with a 40.8 mm hole,
  climbing 12 m, with 10 m wanted at the far end. At 100 L/min the pipe
  loses 20.0 m to friction, so it needs 20 + 12 + 10 = 42 m, which is what
  the pump gives there: they meet at **100 L/min and 42 m**, 1.27 m/s. With
  nothing wanted at the end they meet further along: more flow, less head.
  Between typed points the pump's curve is a straight line.
- **FW9 No meeting point.** Climbing 60 m, the pipe needs 71.2 m even at
  20 L/min and the pump gives 62: **the pump can't do it**. Through 100 m
  of 90 mm pipe on the flat, the pipe needs 0.2 m at 140 L/min and the pump
  still gives 22: the answer is **past the last point**, so it says "more
  than 140 L/min" and asks for points further along the chart. Nothing is
  guessed beyond the first and last point.
- **FW10 What it needs.** Two or more points (up to 12), each at its own
  flow, with head that falls as flow rises. One point, a rising curve, a
  zero flow or a pipe the sizer wouldn't accept gives no answer. The pump's
  points are remembered on the device, not saved to the farm.

**Fittings, mobs, deer and materials (FW11-FW13; built by Claude 26 Nov
2026 when the owner asked for them, following common practice, not yet
reviewed).** Tested in `tests/unit/farm-water-demand.test.ts` and
`tests/integration/farm-water.test.ts`.

- **FW11 Bends and fittings.** Bends, tees, valves and joiners lose
  pressure too. Without a list of them, a usual estimate is to add a tenth
  to the pipe's friction, so the page starts at **10%** (0% or 20% can be
  chosen, and the choice is remembered on the device and used for the
  sizer, the pump matcher and the mapped pipes). FW1's pipe loses 23.7 m on
  its own and **26.1 m** with 10% (5.80 m per 100 m, 256 kPa); the speed
  doesn't change. The allowance is on the friction only: at 20% with a
  12 m rise it's 28.5 + 12 = 40.5 m. FW8's pump then meets the pipe a
  little lower, at **97.2 L/min and 42.9 m**. A mapped pipe's saved figures
  (FW6) are worked out with the 10%. FW1-FW10's figures above are the pipe
  alone.
- **FW12 Head from the farm's mobs.** "Fill in from this farm's mobs" puts
  the farm's active mobs into the stock water classes as a best guess from
  each mob's kind and class: dairy mixed-age cows and rising two-year
  heifers as milking cows, other dairy cattle over a year as dry cows,
  rising one-year cattle as calves, other beef cattle as beef, ewes as ewes
  with lambs, other sheep as other sheep, all deer as deer. It can't know
  whether cows are milking or ewes have lambs at foot, so they take the
  bigger allowance. Goats and pigs have no allowance and are left out,
  with their head said. 280 cows, 60 R2 heifers, 70 R1 heifers, 6 bulls,
  400 ewes, 150 hoggets, 90 hinds, 40 R2 steers and 12 weaner pigs become
  340 milking, 6 dry, 40 beef, 70 calves, 400 ewes with lambs, 150 other
  sheep and 90 deer (12 left out): **36,320 L** a day. Deer are 20 L a
  head, the deer industry's drought advice for an adult red stag. Every
  head count can be changed, and only the chosen farm's mobs are counted.
- **FW13 Pipe by size.** The mapped pipes' lengths added up by inside
  diameter: 642 m and 120 m of 40.8 mm and 193 m of 26.2 mm, with 75 m not
  yet sized, lists 26.2 mm: 193 m (1 pipe), 40.8 mm: **762 m** (2 pipes),
  no size yet: 75 m (1 pipe). Map lengths, with nothing added for slope,
  joins or offcuts, and the screen says so.

Left out for now, and said so: ring mains and branches fed from two ends,
fittings counted one by one, working the rise out from the land, pumps in
series or parallel, suction lift, and troughs, valves and fittings in the
materials list.

## Virtual fencing with openpasture and OpenCollar (VF1-VF8; built by Claude 30 Nov 2026, following common practice, not yet reviewed)

A dairy farm in South Otago runs a herd of 120 milkers on OpenCollar
collars, with openpasture on a computer in the farm office at
`http://192.168.1.20:7878`. The owner wants Tohyee to work with
openpasture and OpenCollar for virtual fencing. Tohyee is the record book
beside openpasture: it reads what openpasture knows and sends it paddock
shapes when a person presses a button. It never starts a move, sets or
changes a fence, cues a collar, or suggests where or when stock should go;
those are done by a person in openpasture. NZ animal welfare and radio
rules for the collars are the farmer's and the collar's, not Tohyee's.

- **VF1 Connecting.** An admin opens Farm › More › Virtual fencing, types
  openpasture's address and its app token (`openpasture token` prints it)
  and presses **Check and save**. Tohyee asks openpasture for its version
  and its farm with that token; only when both answer is anything saved.
  The token is kept encrypted, so the server needs its secret key. The
  address is http or https with a host and port only; local addresses are
  fine (openpasture usually runs on the farm's own network), link-local
  ones (169.254.x.x) aren't. The Tohyee server itself needs a server admin
  to allow **This computer** under Connections from organisations, and turning
  off **The local network** there applies here too. A wrong token: "Not saved. openpasture didn't
  accept the token…". Changing the address later forgets what was sent to
  the old one (VF4) and needs the token again; at the same address, leaving
  the token empty keeps the saved one.
- **VF2 Reading.** Each time the page opens, or **Read again** is pressed,
  Tohyee reads openpasture's herds, collars and open alerts. Nothing of it
  is kept in Tohyee. If openpasture can't be reached, the page says why and
  still shows the paddocks.
- **VF3 Herds and collars.** Each herd shows its collars and how many are
  outside the fence, near the edge, quiet (not heard from for 30 minutes)
  and low on battery (under 20%). Collars put away in openpasture (charging,
  on the shelf, in for repair) aren't counted. With 6 collars in Milkers, 1
  outside and 1 at 15% battery: Collars 6, Outside 1, Low battery 1.
  Collars from openpasture's collar simulator say "pretend".
- **VF4 Sending paddock shapes.** Each current paddock shows whether
  openpasture has it: Not sent, Up to date, Changed since sent (its shape
  or name changed in Tohyee after it went), Gone from openpasture, No shape
  yet, or In more than one piece. A bookkeeper or above presses **Send all
  not up to date**, or ticks some and sends those. Paddock 7 not sent →
  added in openpasture with its name and outline, then Up to date. Only the
  name and outline go.
- **VF5 What isn't sent.** A paddock with no shape is skipped ("It has no
  shape on the map yet."). A paddock in two pieces is skipped:
  openpasture takes one outline a paddock, so it's split in Tohyee first.
- **VF6 Changed and gone.** Paddock 7's boundary redrawn in Tohyee → Changed
  since sent; sending updates the same paddock in openpasture. Paddock 7
  deleted in openpasture → Gone from openpasture; sending adds it again.
  When openpasture can't be reached, or won't take the token, the first
  paddock says why and the rest aren't tried; nothing is marked as sent
  that didn't go.
- **VF7 Disconnecting.** An admin presses **Disconnect**: Tohyee forgets the
  address, the token and what was sent. openpasture and its paddocks are
  left as they are.
- **VF8 Keeping up with openpasture and OpenCollar.** Tohyee records the
  openpasture release and the OpenCollar protocol changelog entry it was
  last checked with (openpasture 0.2.2; protocol 2026-11-03). The page says
  when the connected openpasture is newer or older than that. Each week a
  GitHub workflow runs Tohyee's contract test against the newest openpasture
  release with its collar simulator, and reads OpenCollar's newest protocol
  changelog entry; when either has moved on, or the test fails, it opens an
  issue so Tohyee is checked and updated for it.

Tests: `tests/unit/virtual-fencing.test.ts` (VF1, VF3, VF5, VF8),
`tests/integration/virtual-fencing.test.ts` (VF1-VF7, against a fake
openpasture), `tests/contract/openpasture.test.ts` (against a real
openpasture; runs only in the weekly workflow).

Not built yet: linking Tohyee mobs and animals to openpasture's herds and
collars, and keeping moves as farm records.
