# Features: Farming: maps, water and virtual fencing

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **LINZ for the AI: addresses, land parcels and aerial photos**
  (LZ1-LZ9, tenant migration 0327): with the organisation's own free LINZ
  Data Service key (Farming, **Property boundaries for your AI**; kept on
  the server and never shown again), a person's own AI can look up a
  street address (`linz_find_address`) and the land parcels at a place,
  near it or on a title (`linz_find_parcels`), and save a parcel's shape
  as a paddock. With the aerial photo key it can look at a photo of a
  place with the farm's paddocks drawn on it (`get_aerial_photo`), trace
  a paddock and draw the trace back to check it. Traced boundaries are
  first drafts for a person to check on the map. Nothing from LINZ is
  kept, and LINZ's attribution goes with every answer.
- **Renaming a farm** (FRN1): **Rename** on the farm's card in Farming, for
  bookkeepers and up. The farm keeps its notes, paddocks and history.
- **The AI setting up a farm's map** (AIM1-AIM7): a person's own AI can
  rename a farm (`update_farm`), add paddocks with their areas and boundaries (`add_paddocks`, several at
  once, all or none), rename one or change its area (`update_paddock`),
  give one a new boundary (`set_paddock_boundary`, earlier versions kept)
  and add troughs, gates, fences and the like (`add_farm_map_asset`). It
  only saves shapes it's given: it has no aerial picture to trace.
  Splitting, merging and retiring paddocks stay with a person.
- **Virtual fencing with openpasture and OpenCollar** (VF1-VF8, tenant
  migration 0324): Farm › More › **Virtual fencing**. An admin connects a
  farm to its own openpasture server (address and app token, checked before
  saving; the token kept encrypted). The page reads openpasture's herds,
  collars (outside, near the edge, quiet, low battery) and open alerts each
  time it opens, keeping none of it, and bookkeepers send paddock names and
  outlines to openpasture on a button press. Tohyee never starts a move,
  sets a fence, cues a collar or suggests where stock should go: that's done
  by a person in openpasture. The page says when openpasture is newer than
  the version Tohyee was checked with, and a weekly workflow runs a
  contract test against openpasture's newest release and reads OpenCollar's
  protocol changelog, opening an issue when either moves on. The AI has a
  read-only `get_virtual_fencing` tool.
- **Farm map assets and measuring** (MA1-MA6, tenant migration 0248): on Farm › Map, **Farm assets** puts troughs, gates,
  water points, sheds, bores, tanks, yards and culverts on the map as
  points, and fences, pipes, races and drains as lines (with their length),
  each with a name and note; removed ones are kept. **Measure** gives a
  tapped distance (m, km) or a drawn area (m², ha), saving nothing. Layer
  buttons turn hazards, effluent, assets, rain gauges, tasks and people on
  or off, remembered on the device.
- **Farm water: pipe sizing** (FW1-FW6, tenant migration 0317): Farm ›
  **Water** sizes a pipe as you type a flow (L/min), a length and a rise:
  for each polyethylene size it shows the water's speed, the friction and
  the pressure needed at the start (m and kPa), and suggests the smallest
  size that keeps the water at or under 1.5 m/s. A pipe's own inside
  diameter can be typed instead. Below, the farm's **mapped water pipes**
  are listed with their lengths from the map; farm staff give each a size,
  a flow and a rise, and it shows what that pipe does. A guide, not a
  design: bends, fittings and ring mains aren't counted. **How much the
  stock drink** (FW7) turns head counts into litres a day and the flow to
  keep up at the peak, and hands it to the sizer. **Match a pump**
  (FW8-FW10) takes points from a pump's chart and finds the flow it would
  push through a pipe. AI tools: `get_farm_water`, `size_farm_pipe`,
  `stock_water_demand` and `match_farm_pump` (all look only). The page adds 10% to
  the pipe's friction for **bends and fittings** unless changed (FW11),
  fills the head counts in **from the farm's mobs** (FW12, a best guess
  that can be changed), has a deer allowance, and lists the **metres of
  each pipe size** on the map (FW13).
