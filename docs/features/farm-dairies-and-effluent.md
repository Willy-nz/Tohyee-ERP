# Features: Farming: farm dairies and effluent

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Farm dairy assessments** (DA1-DA10, tenant migration 0328): Farm ›
  More › **Dairy assessments** keeps each yearly visit to the farm dairy
  as the assessor's report gives it (result, section grades, every rated
  item), with the co-op's programme verification and farm records check
  done at the same visit. Findings that need action stay open until
  closed as fixed or not being done, with a date to do it by where the
  report's rules give one; **Still to put right** lists them from every
  visit, most pressing first. The AI adds them from report emails
  (`record_dairy_assessment`, `add_dairy_finding`), reads them
  (`list_dairy_assessments`, `get_dairy_assessment`,
  `open_dairy_findings`), closes a finding on the person's word
  (`close_dairy_finding`), and after a preview opens one again
  (`reopen_dairy_finding`) or removes an assessment saved wrongly
  (`remove_dairy_assessment`). `farm_whats_due`
  includes findings overdue or due. The report itself, other files and
  notes are kept on the assessment (DA11); an Owner files one from My
  mail, or their AI does (`attach_dairy_assessment_report`, PM19a). A
  customer incentive audit's outcome is kept in the report's words.
- **Booked farm dairy visits** (DV1-DV8, tenant migration 0328): on the
  same page, **Booked visits** keeps the next visit from the assessor's
  notice (day, time, what it covers, the dates to send records in and to
  reschedule by) with a list of things to have ready that anyone on the
  farm can tick off. The list carries over from the booking before, and
  getting ready also shows what's still open from earlier visits. A visit
  is coming, awaiting its report or has its report in, worked out from
  the assessments saved. AI tools: `list_dairy_visits`,
  `get_dairy_visit`, `book_dairy_visit`, `change_dairy_visit`,
  `add_dairy_visit_ready_items`, `set_dairy_visit_item_ready`,
  `remove_dairy_visit_ready_item` and `remove_dairy_visit` (both after a preview).
- **Farm dairy effluent** (docs/FARM-EFFLUENT.md; tenant migration 0200): Farm › More › **Effluent**. Setup (owners and
  admins): systems (travelling irrigator, pods or K-line, slurry tanker or
  spreader, fixed sprinklers or rain gun), each a machine in Safety's
  equipment register with a starting checklist from DairyNZ's staff guides,
  so checks, faults, out of use and release follow Safety's rules; ponds and
  sumps with capacity, gauge marks and warning levels; effluent blocks and
  no-apply zones with buffers on the map; and the consent conditions,
  optionally started from an Otago Regional Council or Environment
  Southland template that fills in what the council's pages say, links
  them, and says "check against your own consent". Kept in the safety
  history (versions, nothing deleted, corrections marked), but not in the
  WorkSafe pack. Tohyee never says a farm complies and never sends anything
  to a council. Not yet reviewed by the owner.
  The **daily log** (farm staff and above, phone first, offline through the
  queue): runs started, shifted and stopped with pod or irrigator positions
  and times, photos with their time and place, the ponding and runoff check,
  weather and soil; depth as entered beside depth worked out from the
  system's settings; last moved on the map; pond readings with percent
  full, storage and days left and high or low warnings; days not applied
  and why; and counts against the consent's entered limits in neutral words.
  **Checks, faults and servicing**: Safety's pre-start checks on each
  system, faults reported with "don't use it" (out of use until released in
  Safety), servicing, repairs and Effluent WoF with the next ones worked
  out. **Incidents** with photos and actions for named people (Safety's
  actions), the consent's council contact as a prompt and "council told"
  recorded by a person; closed once the actions are checked. **Reminders**
  on Today and Effluent due on the farm calendar. Never sends anything to a
  council; no phone notifications yet.
  **Council pack**: a zip for a date range (summary against the entered
  limits, a map of applied areas, every record with its history, photos with
  their times and place, and a verify script), downloaded, never sent; the
  weekly copy can include effluent records if chosen; tanker or spreader
  runs can come from a tractor mode job (new Effluent operation).
