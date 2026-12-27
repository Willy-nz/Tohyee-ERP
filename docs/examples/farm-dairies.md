# Worked examples: Farming: farm dairy assessments and visits

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

## Farm dairy assessments (DA1-DA10; built by Claude 4 Dec 2026, following common practice, not yet reviewed)

Each year an assessor sent by the dairy company visits a farm dairy
(cowshed) and reports what was found. Tohyee keeps the report as written
and adds the follow-up: what's still to put right, and by when. At the
same visit the co-op's own programme is verified and last season's farm
records are checked; those are kept with the visit too. Nothing here
touches the books.

- **DA1 Saving a visit.** On 13 Feb 2025 Pat Assessor visits the farm
  dairy with supply number 12345: a Modified Sanitation & Structures
  Assessment, overall Satisfactory, Quality Management graded "B to A"
  and Premise Hygiene "B". The co-op verification outcome is "Verified
  Incomplete", to be re-verified by 30 Apr 2025. All of it is kept as the
  report says. Where a customer incentive audit was done at the same
  visit, its outcome is kept in the report's own words too.
- **DA2 Findings.** Each rated item is a finding: its part of the visit,
  section, item, rating, the assessor's comment and a date to act by if
  the report gives one. The farm dairy assessment rates items critical,
  major (revisit), major, minor, recommended, compliant or commendation;
  the co-op verification rates each focus area verified complete,
  verified incomplete or pending; the farm records check rates each
  section comprehensive, some, none or not applicable. A rating from
  another part is refused, as are a date to act by before the visit, a
  date on a finding that needs no action, a visit in the future, and a
  second assessment for the same supply number on the same day. One more
  finding can be added later (say from a re-verification report).
- **DA3 What needs doing, and by when.** Critical, major (revisit), major
  and minor items, a focus area verified incomplete, and a records
  section rated none are open until closed. The date is the report's own
  where it gives one (Animal Health Records, major revisit, by 13 Mar
  2025). Without one: a critical (Milk Room) is due the day after the
  visit, 14 Feb 2025, since the report says within 24 hours; a focus area
  verified incomplete (Winter Grazing Management) is due on the
  re-verification date, 30 Apr 2025; a minor (Tanker Roadways) has no
  date and reads "before the next visit". Of the eight findings, five are
  open.
- **DA4 Closing one.** Milk Room is closed as fixed on 14 Feb 2025
  ("Cleaned and checked"), with who closed it. Winter Grazing Management
  is closed as not being done, which needs a note saying why ("We chose
  not to take part"). The date can't be before the visit or in the
  future; a finding that needs no action, or one closed already, can't be
  closed. A bookkeeper can open a closed one again.
- **DA5 Seeing them.** Farm › More › Dairy assessments lists each visit
  (date, supply number, type, assessor, result, co-op outcome, how many
  findings are open), newest first, and opens to its findings. Farm staff
  and viewers can see them.
- **DA6 Still to put right.** The top of the page lists every open
  finding from every visit, most pressing first (critical, major revisit,
  major, verified incomplete, records none, minor), then the earliest
  date, and marks one past its date Overdue. On 1 Mar 2025: Milk Room
  (overdue), Animal Health Records, Winter Grazing Management, Crops,
  Tanker Roadways. After the next visit on 10 Feb 2026 the earlier
  visit's open findings are still listed, since the assessor asks about
  them.
- **DA7 Who can do what.** Saving, adding a finding, opening one again
  and removing are for bookkeepers and up. Closing a finding is for
  anyone who records farm work on that farm, since the person who fixes
  it is often not in the office. Viewers only look.
- **DA8 Removing one saved wrongly.** Remove, with a reason ("Wrong
  farm"): the assessment and its findings are kept, marked removed, and
  its findings leave the open list. Nothing more is added to or closed on
  it, and the same visit can then be saved again.
- **DA9 From an email by the AI.** The AI reads the report in My mail
  (opening the zip it comes in, PM17c) and calls record_dairy_assessment
  with the visit, a note saying which email, and "Farm Dairy Exterior,
  minor: algae near the water tanks". The assessment shows "Added by AI".
  Sending the same idempotencyKey again saves nothing new.
  open_dairy_findings lists what's open; close_dairy_finding closes one
  when the person says it's done; remove_dairy_assessment is at Full
  access and shows the visit first. farm_whats_due lists open findings
  that are overdue or due in its range.
- **DA10 Kept.** An assessment or finding can't be deleted from the
  database.
- **DA11 The report itself.** "Assessment report.pdf" is attached to the
  assessment under **Report, files and notes**, with a note ("Assessor
  happy with the milk room"). Anyone who can see the farm can open them;
  adding is for bookkeepers and up. An Owner can file a report onto an
  assessment from My mail, and their AI can do the same with
  attach_dairy_assessment_report (PM19a).

Tests: `tests/integration/dairy-assessments.test.ts`. Not built yet:
turning a finding into a farm task, the customer incentive audit's own
findings (only its outcome is kept until a report has been seen), and a
supply number kept on the farm itself.

## Booked farm dairy visits (DV1-DV8; built by Claude 4 Dec 2026, following common practice, not yet reviewed)

The assessor's booking notice says when the next visit is. Tohyee keeps
it with a list of things to have ready, so getting ready isn't worked out
from scratch each year.

- **DV1 Saving a booking.** Supply number 12345 is booked for 13 Feb 2025
  at 12:30 pm with Pat Assessor, covering the farm dairy assessment;
  records are to be sent in by 6 Feb, the same day rescheduling becomes a
  late fee, and the note says the milking plant won't be inspected this
  time. Its list starts with "Milking machine test report" and "Water
  test result" (from the lab); the same thing given twice is kept once.
- **DV2 What's refused.** A second booking for the same supply number on
  the same day; a date to send records in by, or to reschedule by, after
  the visit; a thing with no name.
- **DV3 Rescheduling.** The visit moves to 14 Feb at 9:00 am: only the
  day and time change, and the list stays. It can't move to before its
  date to send records in by without that date changing too.
- **DV4 The list.** "Animal health records" is added; "Water test result"
  is on it already and is left alone. The test report is ticked ready on
  10 Feb, with who ticked it; a tick can be taken off again. Taking a
  thing off the list keeps it, marked removed. Anyone who records farm
  work can tick; adding and taking off are for bookkeepers and up.
- **DV5 Where a visit is at** is worked out, never typed: **coming** up
  to and on its day, **awaiting its report** after it, and **report in**
  once an assessment is saved for the same supply number on or after the
  booked day (another farm dairy's report doesn't count).
- **DV6 Next year.** The booking for 10 Feb 2026 starts with last year's
  two things, nothing ticked, and adds "Evidence for last season's farm
  records". Getting ready also lists what's still open from earlier
  visits to that farm dairy (Tanker Roadways, minor, 14 Feb 2025).
- **DV7 Removing.** A visit cancelled by the assessor is removed with a
  reason and kept. Nothing more is added to it. A booking or a thing on
  its list can't be deleted from the database.
- **DV8 What's due, and the AI.** farm_whats_due lists a visit when its
  day, or its date to send records in by, falls in the range, unless its
  report is in. The AI saves a booking from the notice once
  (book_dairy_visit, the same idempotencyKey saving nothing new), reads
  what to have ready (get_dairy_visit), ticks a thing off on the person's
  word (set_dairy_visit_item_ready), and removes a booking only after
  showing it (remove_dairy_visit, Full access).

Tests: `tests/integration/dairy-visits.test.ts`. Not built yet: a
reminder sent before the visit, and a list of things to have ready that
comes filled in (it's the farm's own list, built from the notice).
