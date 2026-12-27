# Features: Farming: mobs, animals and treatments

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Herd tests** (HT1-HT8, tenant migration 0326): Farm › More › **Herd
  tests** keeps each test day and every cow's litres, fat and protein
  (percent and kg) and SCC as the testing company reported them, with
  averages and milk solids. The AI adds them from herd test emails
  (`record_herd_test`, matching cows by tag or EID and listing rows it
  couldn't match), reads them (`list_herd_tests`, `get_herd_test`,
  `animal_herd_tests`), and removes one saved wrongly after a preview
  (`remove_herd_test`). Removed tests are kept, marked with the reason.
- **Mobs** (MOB1-MOB10, tenant migration 0233; common NZ practice, not yet reviewed): Farm › More › Mobs lists each mob (one
  IRD class, head, tag colour, paddock and last weight) with quick actions
  as one-question steps: move, record a weight, deaths, births, split,
  merge, sell, add bought stock, change class and correct the count. A
  move is a grazing out and in. Sales, deaths, births, purchases and class
  changes make or link the livestock movement when Livestock is on, so the
  head count is kept once. Stocking rate now (SU/ha and head/ha) per
  paddock and for the farm, with stock unit factors admins can change.
  A mob's class moves up at the start of the income year with the books'
  (tenant migration 0347), so it isn't changed by hand for age.
  Mob names typed on grazings can be made mob records, and mobs can be
  imported from CSV or Excel. Moves, weights, deaths, births and counts
  work offline through the device's queue.
  **Move to another farm** (OPF7-OPF13, tenant migration 0316; following
  common practice, not yet reviewed), in the mob's "More actions": all or
  some of a mob goes to another farm in the organisation, into a new mob or
  one of the same class there, in three steps that work offline. It's a
  move, not a sale: no livestock movement. Treatments' withholding and the
  history go with the animals, and tagged animals move onto the other
  farm's register. Cattle and deer get a reminder that Tohyee doesn't tell
  NAIT. The AI's tool is move_mob_to_farm.
- **Treatments and withholding** (TRT1-TRT13, tenant migrations 0234 and 0362; common NZ practice, not yet reviewed): treat a mob from
  its card (product from Safety's chemical register or typed, dose,
  quantity, batch, who, the time given if known, and meat and milk withholding from the label; both count from the time given exactly, or from the end of the day without one, and a safe date with a time says the time). Each
  mob shows "safe for slaughter from" and "milk safe from", carried through
  splits, merges, farm moves and reversed sales however many there are, with
  warnings on sales, farm moves and its paddock. A withholding left blank
  shows as "not entered" with the product and date, never as nil. A
  treatment by tag is matched to the animal that had the tag that day and
  shows on its mobs; a tag that matches nothing is reported. A spraying
  tractor job takes the label's grazing withholding, and its paddocks show
  "not safe to graze until" on the map, the paddock card and mob moves
  (warnings, never blocks). Product stock on hand for each chemical, less
  treatments and spray jobs. The treatment register and the stock movement
  history download as CSV or PDF for farm assurance and processor audits.
- **Breeding and rotation planning** (BR1-BR6, tenant migration 0235; common NZ practice, not yet reviewed): per mob, mating
  (with expected births), AI, scanning (scanning % per ewe scanned and per
  ewe mated) and pregnancy tests (in-calf %). A farm's round length, and
  planned rounds that share the days between paddocks by area. The next
  planned paddock shows on the mob, and the paddock list and card show
  days since grazed against the round and the next planned mob.
- **Animals, weights and body condition** (AN1-AN10 and BCS1-BCS8, tenant migrations 0237-0240; common NZ practice, not yet reviewed): Farm › More › Animals is a register of animals by tag, with
  EID or NAIT number (a field only), sex, breed, birth date, dam and sire,
  and the mob each is in (with history). A mob shows "N of M head tagged";
  tagging never changes its head or the books, and sales and deaths of
  tagged animals are recorded on the mob, choosing the tags. Each animal's
  page shows its weights with gain per day, body condition scores with the
  trend and NZ targets, treatments by its tag or its mob, its mob's
  breeding records and moves. BCS per animal (half points) or per mob (an
  average, or a tally at each score), with photos; the scale is per kind
  and a farm setting. Quick entry on a phone (tag, score and/or weight,
  next) works offline, and a mob's weigh session can be worked out from
  each tag. Animals, and scores and weights from other tools, import from
  CSV or Excel; unmatched tags are listed, never added. The person's own
  AI can suggest scores from photos, compared with the farm's own
  reference photos; a person accepts, changes or declines each, and only
  accepted ones count. Tohyee itself doesn't estimate a score or weight
  from a photo. Analytics has animals, weights and scores.
