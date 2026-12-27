# Features: R&D Tax Incentive

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **R&D Tax Incentive register and tagging** (RDTI stage R2; RD1-RD3, RD8, RD9, RD11-RD13 and RD21-RD23 tested, examples not yet approved by the owner): Tax › R&D activities lists each organisation's core and
  supporting activities (project, IR1240's descriptions, income years, New
  Zealand or overseas, and the core activities a supporting one supports).
  Bookkeepers add and change them; admins archive them, never delete them.
  General approvals are entered with IRD's letter attached (required) and
  show "not checked with IRD"; a later change to an approved activity is
  flagged. Files on R&D records are replaced with a new version, never
  deleted. Posted bill, expense claim, spend money and manual journal lines
  are tagged to an activity from the document's page (or Tax › Tagged R&D
  costs) with a share %, an IR1240 category or an ineligible reason, the
  supplementary return flags, goods not used by year end and a contractor's
  own ineligible costs. GST, exchange gains and losses, income and balance
  sheet lines can't be tagged; foreign-currency lines use the document's
  rate. A fixed asset's tax depreciation and Investment Boost are entered
  per income year and split by a usage log of hours, R&D shares rounded down
  to the cent. Everything is stamped by the server with who and when, kept
  in its history, and flagged "entered late" when entered more than 14 days
  after the work. Tagged R&D costs lists what's tagged by activity and
  category for an income year. (Timesheets came with payroll P9.) Not built: criteria and
  methodologies approvals, and purging files after 7 years.
- **R&D claim report** (RDTI stage R3, on branch `claude/rdti-r3-claim-report`, tenant migration 0065; RD3, RD4, RD16-RD20, RD24-RD27 and RD28-RD42 tested, examples not yet approved by the owner): Tax › R&D claim report works out an income year's claim
  from the tags, assets' tax depreciation, overhead rules and approved pay
  runs, for activities with an approval covering the year: the counted
  amounts by activity and category, the 10% overseas limit (rounded down and
  shared across the overseas amounts), the $50,000 minimum after the limit
  (approved research provider expenditure only below it), the $120 million
  maximum, the 15% credit rounded down, and per project the supplementary
  return's figures (categories, of which overseas, internal software,
  commercial production and supporting activity from the year before, and
  the core share). Pay counts from the shares each approved pay run kept:
  from approved timesheets (payroll P9) always, and from the default
  allocation only when it's 100% R&D; other splits are listed as "default
  split, no time record" (pay runs approved before P9 use the allocation
  they used). Each employee's pay only for
  people with payroll access; others see totals. Overhead rules ("% of an
  account" to an activity, with an IR1240 basis and workings attached) are
  set there by bookkeepers, applied when the report runs, changed by adding a
  replacing rule (the earlier figure is shown), and never deleted. What's
  left out is listed with why (no approval, no approved core activity,
  supporting activity before its core activity, feedstock, commercial
  production, goods not used, voided), with ineligible expenditure for the
  return's evaluation questions. Deadlines for a 31 March balance date
  (weekends moved to Monday; public holidays not checked) with reminders 60
  days ahead for owners and admins on the home page. CSV export, which keeps
  the summary figures (never anyone's pay) so later changes show as
  differences. Read-only: it posts nothing, decides nothing is R&D and
  records no "filed" status. Not built: feedstock output values,
  refundability, supporting activity in the following year, other balance
  dates' deadlines, joint ventures.
