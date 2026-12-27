# Worked examples: Farming: mobs, animals and treatments

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

## Farming: mobs and the livestock head count (MOB1-MOB10; built by Claude 5 Nov 2026, common NZ practice, not yet reviewed)

A mob is a group of one IRD class on a farm. Where it is
comes from its grazing. Head changes the books count by (sold, died, born,
bought, class change) are livestock movements, so the head count is kept
once. Tested in `tests/integration/farm-mobs.test.ts` and
`tests/unit/farm-mobs.test.ts`.

- **MOB1 A mob already on the farm.** "Milkers", dairy cattle, mixed-age
  cows, 200 head, into paddock A on 1 Jul 2026: a mob and a grazing in A
  from 1 Jul. **No livestock movement**: the cows are in the opening
  position or counted already.
- **MOB2 A move is a grazing out and in.** Milkers to paddock B on 4 Jul:
  A's grazing gets a day out of 4 Jul and B gets a grazing from 4 Jul,
  both the mob's. A move dated before the mob went into A is refused.
  Two mob records can share B: the map shows "Milkers + Bulls" and 204
  head. A paddock with a grazing typed with only a mob name can't take a
  mob, and a typed grazing can't go into a paddock with a mob in it.
- **MOB3 A sale.** Livestock on from 1 Jun 2026 with 300 mixed-age cows
  in the opening. Milkers (300) sell 20 for $36,000.00 excl. GST on 10
  Aug: a **sale movement of 20 mixed-age cows, $36,000.00**, linked to the
  mob's event, and the mob has 280. Sent again with the same operation
  id: nothing new. The same id with 21 head: refused.
- **MOB4 Deaths.** 2 die on 12 Aug: a **death movement of 2**; the mob has
  278. Farm staff can record deaths but not sales.
- **MOB5 Births.** Births only go into a youngest class: a calves mob
  (rising one-year heifers, 30 born, added 15 Aug as "born") makes a
  **birth movement of 30**, and 12 more born on 25 Aug **another of 12**.
  Births on the mixed-age cows are refused.
- **MOB6 Ageing, and a class change** (corrected 27 Dec 2026 to fit LV1;
  following common practice, not yet reviewed). A mob's class says what its
  animals will be at balance date, as the books' does, and moves up when
  the books' does: at the start of the income year, with **no movement**.
  - In-calf heifers, rising two-year, 60 head: rising two-year until 31 May
    2027 and mixed-age cows from 1 Jun 2027, on the mob and in the books,
    with nothing to record. The year's head count for mixed-age cows:
    opening 300, sold 20, died 2, closing **278**; rising two-year heifers
    closing **60**; rising one-year heifers births **42**.
  - A real change of class is recorded: 2 rising two-year steers and bulls
    kept as breeding bulls on 1 Sep make a **reclass movement of 2**.
  - Two years of LV1's herd: 370 cows, 75 rising two-year heifers and 80
    calves born in August 2025. On 1 Jun 2026 the mobs and the books both
    show **445 mixed-age cows and 80 rising two-year heifers**. Changing
    the heifers' class then is refused ("That's the class it's in now").
    Before, the mob still said rising two-year, and changing it made the
    books **520 and 5**; reversing that class change puts both right.
  - A sale on 30 May entered in June is of rising two-year heifers, what
    they were that day.
  - Mixed-age ewes move in part, by the year's split (LV1), so a mob of
    them stays until someone says which moved. The split moved 200 of 500:
    changing a mob of 200 to rising five changes **the mob only**; the whole
    500 is refused ("Split 200 off first"); another 50 is a movement of 50.
  - With Livestock never set up there's no yearly ageing: the class is
    changed by hand. A mob added as already on the farm has the class typed
    from the day it's typed; bought or born, from the day they came.

  Tested in `tests/integration/farm-mob-classes.test.ts` too.
- **MOB7 Linking a movement already recorded.** A sale of 15 mixed-age
  cows for $27,000.00 on 10 Aug is in Livestock (from an invoice). The
  mob's sale links it: **no second movement**, the mob loses 15, and the
  year shows 15 sold. A different head or date is refused, and so is
  linking the same movement twice.
- **MOB8 Weights and gain.** Steers weighed 412.0 kg average on 1 Sep and
  436.0 kg on 1 Oct: **+24.0 kg over 30 days, 0.80 kg a day**. A split
  of 30 into "Steers 2" leaves 50; merging it back gives 80 and closes
  Steers 2 (and its grazing). Mobs of different classes can't merge.
- **MOB9 A typed mob name becomes a mob record.** "Hoggets" in A 1-5 Jul
  (400) and "hoggets" in B from 5 Jul (390): a mob of 390 ewe hoggets in
  B, and both grazings become its.
- **MOB10 Stocking rate.** A 10.00 ha, B 5.00 ha, C 8.00 ha. 30 mixed-age
  dairy cows (8.0 SU) in B, 120 mixed-age ewes (1.0) in A and 5 rams
  (0.8) not in a paddock: B **240.0 SU, 48.0 SU/ha, 6.0 head/ha**; A
  120.0 SU, 12.0 SU/ha; the farm **364.0 SU on 23.00 ha, 15.8 SU/ha, 6.7
  head/ha**. 20 head on a typed grazing in C aren't counted, and said.
  With the cows' factor changed to 7.3, the farm is 343.0 SU.

## Farming: correcting a mob's head count change (MOB11-MOB14, built by Claude 5 Nov 2026, common NZ practice, not yet reviewed)

Tested in `tests/integration/farm-mob-corrections.test.ts`.

- **MOB11 Reversing a sale.** 100 mixed-age cows in the books and in
  "Milkers". Selling 10 from the mob makes a sale movement of 10: books 90,
  mob 90. Voiding that movement on its own is refused ("Reverse the sale on
  Milkers instead"): books and mob stay at 90. Reversing the sale on the
  mob, with a reason, voids the movement ("Mob sale reversed: …") and adds
  a "reversed" event of +10: **books 100, mob 100**, and the sale is still
  in the mob's history. A second reversal is refused.
- **MOB12 Invoice and bill links.** A sale of 10 linked from an approved
  invoice line, and a purchase of 5 from a bill line, each linked to the
  mob: voiding either movement alone is refused. Reversing both on the mob
  voids both and puts the mob back to 100; the invoice line can be linked
  again.
- **MOB13 After the mob changed.** Milkers sold 10, then split 30 off as
  "Culls": the reversal asks which mob, refuses one of another class, and
  puts the 10 into Culls (40; Milkers stays 60; books sold 0). A mob that's
  closed (all sold) and a mob that's moved since also ask which mob.
- **MOB14 A linked class change.** A movement of 40 breeding bulls to
  rising three-year and older steers and bulls: a mob reclass to mixed-age
  cows linking it is refused through the API (400, nothing changed); to the
  movement's own class it's accepted and no second movement is made.

## Farming: treatments, withholding and product stock (TRT1-TRT13; built by Claude 5 Nov 2026, common NZ practice, not yet reviewed)

Records only: nothing posts. Withholding periods are what the person typed
from the product's label; Tohyee never supplies one. Tested
in `tests/integration/farm-treatments.test.ts` and
`tests/unit/farm-treatments.test.ts`.

- **TRT1 Safe for slaughter** (corrected 27 Dec 2026; following common
  practice, not yet reviewed: Tohyee doesn't know how each processor counts
  days, so it takes the later answer). Milkers (200) treated on 1 Oct 2026
  with a meat withholding of 14 days. No time given: counted from the end
  of 1 Oct, so **16 Oct**, all of which is safe. Given at 5:00 pm: **5:00 pm
  on 15 Oct**, shown with the time, and still withheld on 15 Oct. When
  clocks go back inside the period, the same time of day is kept, not an
  hour earlier. A blank withholding is "not entered" (TRT10), and nil is 0.
- **TRT2 Milk safe from, with no time given.** 96 hours from 1 Oct:
  counted from the end of 1 Oct, **6 Oct**, shown "from end of day, no time
  given". 36 hours: 4 Oct. Nil (0): 1 Oct.
- **TRT2a Milk safe from a time given**. Given at 7:30
  am on 1 Oct with 96 hours: **7:30 am on 5 Oct**, shown "from 7:30 am".
  6:00 pm on 1 Oct with 36 hours: 6:00 am on 3 Oct. The time is the farm's
  local time and the hours are real hours, so 8:00 am on 26 Sep 2026 plus
  48 hours, across the start of daylight saving, is 9:00 am on 28 Sep. The
  register shows the time given and which way the milk date was counted.
- **TRT3 Withholding follows the animals.** Treated 1 Oct with 28 days: 20
  split off on 5 Oct as "Culls" carry **30 Oct**, and so does the mob they
  merge into on 6 Oct. A mob split off before 1 Oct doesn't. 20 treated on
  1 Dec with 60 days, sold on 5 Dec and the sale (or their death) reversed
  into Milkers on 6 Dec: Milkers carries **31 Jan 2027**.
- **TRT4 Warn, don't block.** Selling 5 of that mob on 10 Oct is saved,
  with "Warning: … within a withholding period (safe for slaughter from
  2026-10-30)".
- **TRT5 A sprayed paddock.** A spraying job on paddock B finished at
  23:30 UTC on 1 Oct (2 Oct in New Zealand), with 14 days from the label:
  B is **not safe to graze until 16 Oct**, on the map, its card and the
  paddock list. A move into B on 10 Oct is saved with a warning. From 16
  Oct the flag is gone. A new figure (7 days) replaces it (9 Oct).
- **TRT6 Audit files.** The treatment register and the stock movement
  history download as CSV and PDF for a date range. The register's row:
  date, mob or animals, head, product, batch, dose, quantity used, reason,
  given by, meat withholding (days), safe for slaughter from, milk
  withholding (hours), milk safe from, recorded by.
- **TRT7 Product stock.** Drench X in the chemical register: 5 L received
  on 20 Sep; a treatment used 250 mL (0.25 L) on 1 Oct; a spray job
  declared 2 L on 3 Oct: **2.75 L on hand**. 3 doses on 2 Oct can't come
  off litres: listed, not taken off.
- **TRT8 A count resets stock.** Counted 3 L on 4 Oct, then 500 mL used on
  5 Oct: **2.5 L**, counted 4 Oct.
- **TRT9 Given by tag** (TRT9-TRT12 added 27 Dec 2026; following common
  practice, not yet reviewed; tested in
  `tests/integration/farm-withholding.test.ts`). 104 was in Milkers on 20
  Dec and moved to Dry cows on 22 Dec. A treatment of "104" on 20 Dec with
  30 days, recorded afterwards with no mob: both mobs, and any it goes to
  later, carry **20 Jan 2027**, and selling 104 on 23 Dec warns. "104, 999"
  is saved and says "No animal on this farm's register matches 999"; until
  its period ends, a sale or farm move from the farm says to check. Tags
  are matched to the animal that had them on that farm that day.
- **TRT10 A blank withholding isn't nil.** Milkers treated with Pour-on on
  20 Dec, both periods blank. The mob shows "not entered for Pour-on on 20
  Dec (meat and milk)", and a sale or farm move warns "The withholding
  wasn't entered for Pour-on on 2026-12-20 (meat and milk), so check the
  label." A blank meat period always warns. A blank milk period on its own
  warns for dairy cattle and dairy goats only. It stops after 1,000 days,
  the longest period Tohyee takes.
- **TRT11 An animal's page after a farm move.** 104 is treated on Home,
  then moves to Runoff: its page still lists both treatments, "on Home", and
  its dates. Runoff's other 104, treated in October and since dead, isn't
  mixed up with it. Someone who can't open Home sees the dates and "2 on
  farms you can't open".
- **TRT12 However many moves.** After 300 daily moves each way between
  Hospital and Milkers, a cow treated in Hospital on 20 Nov with 60 days
  joins Milkers on 21 Nov: Milkers carries **20 Jan 2027**. 60 daily drafts
  from Springers through Colostrum to Milkers, treated in Springers on 18
  Jul with 60 days: Milkers carries **17 Sep**. A chain of 25 farms is
  followed to its start. There is no limit that could cut it short.
- **TRT13 A changed tag keeps its treatments** (added 28 Dec 2026; following
  common practice, not yet reviewed; tested in
  `tests/integration/farm-withholding.test.ts`). 104 is treated on 20 Dec
  with 30 days, then retagged 105 on 22 Dec. Its page and its mob still say
  **20 Jan 2027**, and so do they after another tag change, a changed or
  removed EID or a farm move. A new 104 from 23 Dec doesn't get the
  treatment, even one dated 20 Dec but recorded later; a treatment of "104"
  on 24 Dec is the new one's. A tag put right after the treatment was
  recorded still finds it. A tag no animal had is reported, never guessed.
  Changes made before this come from the audit log, except the first change
  to an animal that came in from a file, whose old tag wasn't logged.

## Farming: the medicine cabinet (MED1-MED10; built by Claude 21 Nov 2026 when the owner asked for a picture of the medicines on hand on each farm; following common practice, not yet reviewed)

Records only: nothing posts. It builds on product stock (TRT7-TRT8): the
cabinet's products are the farm's chemical register entries, and the
withholding periods stay what the person types from the label (Tohyee
never supplies one). Tested in `tests/unit/farm-medicines.test.ts` and
`tests/integration/farm-medicines.test.ts`.

- **MED1 The cabinet.** Each farm has its own cabinet: the products in
  that farm's chemical register that someone has put in it, each with a
  kind (MED2). The shelf shows each one with its picture, the amount on
  hand in its unit, and a badge (MED6, MED7). Products not in the cabinet
  (sprays, fuel) stay in the chemical register and product stock as before.
- **MED2 Kinds and the starter lists.** The kinds are generic, not brands:
  - mastitis tubes, dry cow therapy, teat sealant;
  - injectable antibiotic, anti-inflammatory;
  - calcium and magnesium, energy drench for ketosis;
  - oral drench, pour-on, injectable drench;
  - lice and flystrike treatment, vaccine;
  - vitamin and mineral injection, mineral bolus;
  - bloat treatment, scour treatment and electrolytes;
  - footrot and footbath, eye treatment, wound spray;
  - reproduction products, teat spray;
  - other.

  "Start from the common list" offers the kinds usual for a dairy farm, or
  for a sheep farm, all ticked. Each one kept becomes a product named after
  its kind, for example "Dry cow therapy", with no withholding periods and
  nothing in stock. The farmer renames it to the product they use.
  - Dairy: mastitis tubes, dry cow therapy, teat sealant, injectable
    antibiotic, anti-inflammatory, calcium and magnesium, energy drench,
    oral drench, pour-on, vaccine, vitamin and mineral injection, mineral
    bolus, bloat treatment, scour treatment and electrolytes, footrot and
    footbath, eye treatment, wound spray, reproduction products, teat spray.
  - Sheep: oral drench, injectable drench, lice and flystrike treatment,
    vaccine, vitamin and mineral injection, mineral bolus, injectable
    antibiotic, anti-inflammatory, footrot and footbath, eye treatment,
    wound spray, scour treatment and electrolytes, calcium and magnesium,
    energy drench.

  A kind already in the farm's cabinet isn't added twice.
- **MED3 Pictures.** Each kind has a drawing that Tohyee draws: a tube, a
  vial, a bottle, a bag, a drench pack, a pour-on pack, a jerry can, a
  bolus, a sachet, a spray can or a box. The farmer can take a photo of
  their own product to use instead, and remove it to go back to the drawing.
  Brand packaging photos aren't supplied.
- **MED4 Taking it off.**
  - A treatment takes off the quantity it used (TRT7).
  - "Used" takes off what was used without a treatment record, such as teat
    spray or the footbath: Teat spray, 20 L received on 1 Nov, 5 L used on
    8 Nov: **15 L on hand**.
  - Thrown out takes it off too (TRT7).
- **MED5 Moving it between farms.** 2 L of Oral drench moved from Home to
  Runoff on 10 Nov:
  - Home goes down 2 L ("Moved to Runoff").
  - Runoff's Oral drench goes up 2 L ("Moved from Home").
  - If Runoff has no product with that name, it's added to Runoff's
    chemical register and cabinet, with the same kind and unit.
  - Moving more than is on hand is refused, and so is moving to the same
    farm.
- **MED6 Running low and out.** A reorder level is set in the product's
  unit. On hand at or below it: "Running low". Nil or less: "Out". On hand
  less than nil (more used than recorded) shows "Count it": treatments still
  take it off.
- **MED7 Expiry.** The soonest expiry date of stock received since the last
  count, or the count's own expiry if typed, is shown. Before today:
  "Expired". Within 30 days: "Expires soon". Received 1 Oct expiring
  15 Dec, looked at on 21 Nov: "Expires soon (15 Dec)". Stock that's Out
  shows no expiry.
- **MED8 Units.** Tubes, boluses and packs are counted as "each"; doses as
  "doses"; liquids and powders as L or kg (mL and g counted as L and kg).
  A use in a unit that can't come off the product's unit is listed, not
  taken off (TRT7).
- **MED9 Taking a product out of the cabinet.** Only the cabinet entry
  goes: its stock history and treatments stay, and it's still in the
  chemical register.
- **MED10 Who can do what.** Anyone who can see the farm sees its cabinet.
  Recording stock is for people who record farm work. Adding products and
  starter lists, photos, reorder levels and taking products out are for
  people who record safety (the chemical register).

## Farming: breeding records and rotation planning (BR1-BR6; built by Claude 5 Nov 2026, common NZ practice, not yet reviewed)

Records only: nothing posts or judges. Tested in
`tests/integration/farm-planning.test.ts` and
`tests/unit/farm-planning.test.ts`.

- **BR1 Mating.** 520 ewes mated to the rams from 1 Apr 2026, out 15 May:
  births from about **26 Aug** (147 days). Dairy cows mated from 20 Oct:
  about 30 Jul 2027 (283 days).
- **BR2 Scanning.** 500 scanned: 30 empty, 250 singles, 210 twins, 10
  triplets: 250 + 420 + 30 = 700 foetuses, **140%**; per ewe mated (520),
  **135%**. Numbers that don't add up to the head scanned are refused.
- **BR3 Pregnancy test.** 188 in calf of 200 tested: **94.0%**. Cattle
  aren't scanned for numbers, and sheep aren't pregnancy tested here.
- **BR4 AI.** 180 inseminated to a bull code, with the technician.
- **BR5 A planned round.** Round 30 days over A 10 ha, B 5 ha, C 15 ha
  from 1 Nov: **A from 1 Nov for 10 days, B from 11 Nov for 5, C from 16
  Nov for 15**. Moving the mob to A on 1 Nov ticks A off, and B is next.
  Planning again (C then B, 20 days, from 5 Nov) cancels the rest: C 15
  days from 5 Nov, B 5 from 20 Nov.
- **BR6 Days since grazed against the round.** Last grazed 18 Oct, 25-day
  round, on 5 Nov: "18 of 25 days". Last grazed 1 Oct: "35 days since
  grazed (round 25)".

## Farming: animals, weights and the head count (AN1-AN9; built by Claude 5 Nov 2026, common NZ practice, not yet reviewed)

The mob's head is the one count. Tagging changes no
head and no livestock movement; sales and deaths of tagged animals go
through the mob's own steps. Tested in `tests/integration/farm-animals.test.ts`
and `tests/unit/farm-animals.test.ts`.

- **AN1 An animal.** Cow 214, dairy cattle, EID 982000123456789, female,
  Friesian, born 1 Aug 2021. A second animal tagged 214, or another with
  that EID, on the farm is refused. Calf 301 with dam "214" typed links to
  cow 214.
- **AN2 Tagging changes no head.** Milkers (3 mixed-age cows) with 214,
  301 and 302 tagged in: still 3 head, **3 of 3 head tagged**, and **no
  livestock movement**. A fourth tag into Milkers is refused: record more
  head on the mob first. A sheep can't go in a dairy mob.
- **AN3 N of M.** The mob's line and card say "3 of 3 head tagged".
- **AN4 A sale or death of tagged animals.** Livestock on, 300 mixed-age
  cows in the opening. Milkers, 10 head with tags 11, 12 and 13, sell 8
  for $14,400.00 on 10 Aug: with no tag chosen it's refused (2 head would
  be left with 3 tagged); with 11 chosen it's **one sale movement of 8**,
  the mob has 2 head and 2 tagged, and 11 is sold on 10 Aug. A count to 1
  is refused (2 tagged). A death of 1 naming 12 marks 12 dead; the year
  shows **8 sold and 1 died**. Choosing 2 tags for 1 head is refused, and
  so is the last head going while 13 is still in the mob. 12 can't be set
  dead on its own: record the death on the mob.
- **AN5 Moving tagged animals.** Herd 1 (5) with 21 and 22, Herd 2 (4), both
  mixed-age cows. 21 moves to Herd 2 on 5 Jul: **Herd 1 has 4 and Herd 2
  has 5; no livestock movement**. Moving 22 to the rising two-year heifers
  is refused (another class). Correcting 22 into Herd 2 and back changes no
  head. Splitting 2 from Herd 2 into Herd 3 with 21 chosen: Herd 2 has 3
  and none tagged, Herd 3 has 2 with 21. Merging Herd 3 into Herd 1: 6
  head, 2 tagged. 21's mobs: Herd 1 (tagged, moved out), Herd 2 (moved in,
  split out), Herd 3 (split in, merged out), Herd 1 (merged in, now).
- **AN6 Missing.** S3 missing on 20 Aug stays in Steers, counted, until a
  death, sale or count; found puts it back on farm.
- **AN7 A weigh session from tags.** Steers: S1 412.0, S2 430.5 and S3
  401.0 kg on 1 Sep: the mob's weighing is **414.5 kg average of 3**
  (1,243.5 / 3). On 1 Oct quick entry weighs S1 436.0 and S2 451.0, then
  Finish: **443.5 kg average of 2, +29.0 kg over 30 days**. Sent again,
  quick entry's weight isn't kept twice; a second Finish finds no tag
  weights left.
- **AN8 Gain per day.** S1 412.0 on 1 Sep and 436.0 on 1 Oct: **+24.0 kg
  over 30 days, 0.80 kg a day**.
- **AN9 Importing animals.** Ewes, 3 head. A file of E1-E5 for the Ewes mob:
  E1, E2 (dam E1, in the file) and E3 (dam X9, not on the register) import,
  tagged into Ewes, which keeps **3 head, 3 tagged**; E4 is refused (no
  untagged head left) and E5's sex "Q" isn't known. X9 is kept as typed.
  The same file again is refused.
- **AN10 A reversed sale or death** (added 27 Dec 2026; following common
  practice, not yet reviewed). Milkers, 50 head with 104, 105 and 106
  tagged. 104 is sold on 1 Dec and the sale reversed on 3 Dec: Milkers has
  **50 head and 3 tagged**, and 104 is on the farm, in Milkers again from 1
  Dec, as it never left. Reversing it again is refused. 105 and 106 die on
  5 Dec and a new cow is tagged 106 on 6 Dec; reversed into Dry cows on 7
  Dec, 105 is in Dry cows from 7 Dec and the old 106 is left dead: "106
  wasn't put back on the register: its tag or EID is on another animal
  now." One already in another mob when its sale is reversed stays where it
  is, and is named. Tested in `tests/integration/farm-withholding.test.ts`.

## Farming: body condition scores and AI suggestions (BCS1-BCS8; built by Claude 5 Nov 2026, common NZ practice, not yet reviewed)

Records only: nothing posts. Tested in
`tests/integration/farm-animals.test.ts` and `tests/unit/farm-animals.test.ts`.

- **BCS1 Scales per kind.** Dairy and beef cattle 1-10, sheep, deer and
  goats 1-5, in half points: 4.5 is kept, 4.3 is refused, 6 on a 1-5 scale
  is refused.
- **BCS2 A tally.** 50 cows: 12 at 4.0, 30 at 4.5 and 8 at 5.0: 223.0 / 50 =
  4.46, **BCS 4.5 average of 50 (4.0 to 5.0)**. A tally of 51 for a mob of
  50 is refused. Ewes: 20 at 2.5, 60 at 3.0 and 20 at 3.5 average 3.0, with
  20 below the year-round 3.0.
- **BCS3 An average.** Ewes 2.85 of 120 scored: **2.9**.
- **BCS4 Trend and targets.** Cow 7 scored 4.5 on 1 Jul (in Cows) and Cows'
  tally on 15 Jul: Cows' trend is **4.5 (tagged, 1 Jul) and 4.5 (mob, 15
  Jul)**, with DairyNZ's targets (calving 5.0 and 5.5; mating at least 4.0
  and 4.5). Goats have no targets. Changing dairy cattle to 1-5 for the
  farm (admins only): no targets, no trend points, and the old scores keep
  1-10.
- **BCS5 Quick entry.** A score and/or a weight for a tag, through the
  device's queue; sent again with the same operation id, nothing is kept
  twice.
- **BCS6 Importing scores and weights.** A file with E1 3.5 and 68.2 kg,
  e2 2.5, E9 (not on the register), E3 6 (not on the 1-5 scale) and E3
  61 kg: **2 scores and 2 weights**; E9 is listed as unmatched and nothing
  is added.
- **BCS7 AI suggestions.** Two photos of cow 9 kept to score. The AI
  suggests 4.5 and about 520 kg for one, and 3.0 for the other. Until
  decided: **no score, no weight, nothing in the mob's trend**. The first
  is accepted changed to 5.0 with its weight: a BCS of **5.0, "From an AI
  suggestion (4.5), changed; accepted by …"**, and a weight of 520.0 kg
  marked as from a photo. The second is declined: nothing is recorded. A
  second suggestion for a photo, or a score off the half points, is
  refused. A photo scored from a suggestion can't be a reference.
- **BCS8 Reference photos.** Cow 5 scored 5.0 by eye with a photo: marked a
  reference for 5.0. A photo of Cows' average 4.5 needs a score typed: 4.0.
  The farm's dairy references are **4.0 and 5.0**. The AI looks at a new
  photo of cow 5 with both references, and its suggestion names them.
  Another organisation has **no references, no photos to score**, and can't
  suggest on this one.

## Farming: stock and treatments in the Log (LS1-LS5; built by Claude 13 Nov 2026, common NZ practice, the details are Claude's, not yet reviewed)

,  items 8 and 10. Made-up farm: Home farm, mob "R2 heifers"
(40 head, in paddock 3), mob "Ewes" (200 head), mob "Ewe hoggets" (50 head).

- **LS1 Move.** Log → Move a mob → R2 heifers → paddock 7 → today → Save.
  Saved on the phone as "R2 heifers to Paddock 7, today" and sent to the
  mob's move action with its operation id: the mob is **in paddock 7 from
  today**, the same as moving it on the Mobs screen. Paddock 3 isn't
  offered. Sending it again does nothing more.
- **LS2 Births.** Births go into the young-stock mob, so only mobs of a
  class that has births are listed: Ewe hoggets is offered, Ewes and R2
  heifers aren't. 12 born into Ewe hoggets today: Ewe hoggets is **62 head**.
- **LS3 Deaths.** 2 died from R2 heifers, note "Bloat": the mob is **38
  head**. 41 is refused (more than the mob has). A mob with tagged animals
  says to record tagged deaths on the mob's page.
- **LS4 Treatment.** R2 heifers, "Test drench", 10 mL each, 38 head, meat
  14 days, no milk, given by Sam, today: one treatment in the register,
  safe to send to slaughter **14 days after today**, the same as typed on
  the Treatments screen. Product, dose and who gave it can't be left blank.
- **LS5 "+ New".** With Farming on, a bookkeeper's "+ New" has Sales,
  Purchases and **Farm** (Farm walk … Add a photo or note). "Move a mob"
  opens the Log at LS1's first question. Sam, farm staff, sees **only
  Farm**. A viewer sees no "+ New". With Farming off, there's no Farm group.

## Moving stock to another farm (OPF7-OPF13; 26 Nov 2026; following common practice, not yet reviewed)

Made-up examples. One organisation farms two blocks, Home and Runoff.
Livestock is on from 1 Jun 2026 with 300 mixed-age dairy cows in the
opening. "Milkers" (200 mixed-age cows) is in Home's paddock A. A move
between farms in the same organisation is a move, not a sale: the stock
stays in the same books. Records only: nothing is posted. Tested in
`tests/integration/farm-move.test.ts` and `tests/unit/farm-move.test.ts`.

- **OPF7 A whole mob moves.** Milkers go to Runoff on 10 Nov 2026, as a new
  mob in Runoff's paddock B. On Home, Milkers come out of A on 10 Nov, have
  0 head and are closed; their history says "Moved to Runoff: Milkers from
  Home, 200 head". On Runoff, a new mob "Milkers from Home" (the name is
  free to change) has 200 mixed-age cows in B from 10 Nov; its history says
  "Came from Milkers on Home: 200 head". Kind and class don't change.
  **No livestock movement is recorded**: the year's head count for
  mixed-age cows is still opening 300, closing 300, with nothing sold,
  bought, born or died. The valuation doesn't change, and home-bred stock
  stays home-bred (no purchase, so nothing is added to the cost of bought
  stock). Farm staff can record it, like any move, if they work on both
  farms. A farm they can't see is "not found". An archived farm can't take
  stock.
- **OPF8 Part of a mob.** 50 of Milkers go to Runoff on 10 Nov: Home's
  Milkers have **150**, Runoff's new mob **50**. If 160 of Milkers are
  tagged, Tohyee asks which tagged animals go (at least 10, so no more than
  150 tagged stay). The chosen tags go onto Runoff's animal register and
  into the new mob. A tag that's already on Runoff's register for the same
  kind is refused, and nothing moves. Moving all 200 as "part" is the whole
  mob (OPF7); 201 is refused.
- **OPF9 Into a mob already on the other farm.** Runoff's "Dry cows" (80
  mixed-age cows) take the 50 on 10 Nov: Dry cows have **130**, in their
  own paddock. The rules are the merge rules: same kind and class (heifers
  into cows is refused: change the class first), and a mob is never more
  than 100,000 head.
- **OPF10 Withholding goes with them.** Milkers were treated on Home on 8
  Nov with 28 days' meat withholding and 96 hours' milk withholding: safe
  for slaughter from **7 Dec**, milk safe from **13 Nov** (end of day, no
  time given). Moving 50 to Runoff on 10 Nov is allowed, and the step warns
  first: "These animals are within a withholding period (safe for slaughter
  from 7 Dec, milk safe from 13 Nov). It goes with them to Runoff." Runoff's
  new mob then shows the same dates, in its list, on the paddock, in
  "what's due", and a sale from it on 20 Nov is saved with the withholding
  warning, as TRT4. Into Dry cows, treated on Runoff on 20 Oct with 30
  days' meat withholding (safe 20 Nov), the merged mob takes the later
  dates: **7 Dec** and 13 Nov. A treatment given to Home's Milkers on 15
  Nov, after the move, doesn't follow the 50 that left on 10 Nov. Home's
  150 keep their own withholding.
- **OPF11 Sent twice, recorded once.** The move is recorded on a phone with
  no signal and kept on the device. When it's sent, and sent again because
  the reply was lost, it's one move: Home 150, Runoff 50, not 100 and 100.
  The same move sent with different details (49 head) is refused and
  nothing changes. Both farms change together, on the same date, or
  neither does.
- **OPF12 Both ways.** The 50 come back from Runoff into Home's Milkers on
  20 Nov: Milkers have 200 again and Runoff's mob is closed. Milkers'
  withholding is still 7 Dec and 13 Nov (from the one treatment, not
  counted twice). Both farms' histories show the trip out and back.
- **OPF13 What it isn't.** It's never a sale, purchase, death or birth:
  no livestock movement, no invoice, bill or journal, and Livestock's
  movements, head count reconciliation and valuation are the same before
  and after. The Livestock locations aren't changed either (a farm isn't
  linked to one). For cattle and deer the step and its answer remind:
  "Tohyee doesn't tell NAIT. If this move needs recording in NAIT, record
  it with OSPRI." Tohyee doesn't decide whether it does. Stock going to a
  farm in another organisation is still a sale there and a purchase in the
  other. Moving tagged animals by tag between mobs on different farms
  points to this step ("use Move to another farm") instead of "sell and
  buy".

## Herd tests (HT1-HT8; built by Claude 1 Dec 2026, following common practice, not yet reviewed)

A dairy farm's herd tests, kept as the herd testing company reports them,
so an AI can add them from the herd test emails and the farm can see each
cow's figures. Nothing is worked out from other figures: litres, fat and
protein (percent and kg) and SCC (thousands of cells per mL) are what the
report says. Milk solids is fat kg plus protein kg, shown only when both
were reported.

- **HT1 Saving a test.** On 14 Oct 2026 LIC tests the Milkers. Cow 101:
  22.4 L, fat 4.85% (1.12 kg), protein 3.92% (0.90 kg), SCC 85. Cow 102:
  18.0 L, 5.10% (0.94 kg), 4.01% (0.74 kg), SCC 412. Cow 300, found by its
  EID 982 000123456789: 25.0 L, SCC 60. The test shows 3 cows and averages
  of 21.8 L, fat 4.98%, protein 3.97%, milk solids 1.85 kg (cows 101 and
  102 only) and SCC 186. Cow 101's milk solids are 2.02 kg.
- **HT2 What isn't saved.** Tag 999 matches no dairy cow on the farm; 101
  given a second time; 214 with no figures: each comes back with the row
  and the reason, and isn't saved. A test where no row matches saves
  nothing. A fat % of 4.123 is refused (at most 2 decimal places).
- **HT3 Seeing them.** Farm › More › Herd tests lists each test (date,
  tester, cows, averages), newest first, and opens to each cow's figures.
  Farm staff and viewers can see them; saving and removing are for
  bookkeepers and up.
- **HT4 One cow over time.** Cow 101's results, newest first, from every
  test that isn't removed.
- **HT5 From an email by the AI.** The AI reads "Herd test results" in My
  mail and calls record_herd_test with the date, LIC, a note saying which
  email, and cow 214's 19.5 L and SCC 120. The test shows "Added by AI".
  Sending the same idempotencyKey again saves nothing new.
- **HT6 Removing one saved wrongly.** Remove, with a reason ("Wrong farm"):
  the test and its cows' results are kept, marked removed with the reason,
  and no longer counted in lists or a cow's history. Show removed lists it
  again. Removing it twice is refused.
- **HT7 The AI removing one.** remove_herd_test is at Full access: its
  first call shows the test (date, status, cows and tester) and changes
  nothing; the second, with the confirmHash, removes it.
- **HT8 Kept.** A herd test or result can't be deleted from the database.

Tests: `tests/integration/herd-tests.test.ts`. Not built yet: importing
the testing company's file on a screen, and herd tests on the animal's own
page.
