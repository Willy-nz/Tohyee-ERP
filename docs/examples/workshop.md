# Worked examples: Workshop

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

## Workshop: made-to-order jobs, casting and plating batches (WK1-WK16; built by Claude 5 Dec 2026 for issue #181, the stages and their order from the owner, the details following common practice, not yet reviewed)

A business that makes each piece to order (here, jewellery cast from a
customer's impression) follows every piece from its order to the day it's
sent. Workshop keeps that. Most stages are worked out from what the books
and the shop already hold; a person records only what nothing else can
tell. It changes no figure in the books: what a piece costs, and work in
progress, are not built yet (see the end).

The stages, in order: **invoiced, paid, kit sent, impression received,
sent to casting, casting received, polished and finished, sent to
plating, plating received, sent to the client**.

- **WK1 Turning it on.** Workshop is a module, off until an admin turns
  it on (Settings › Modules); it needs Accounting. While it's off nothing
  is made or listed. Turning it on makes jobs from the shop orders
  already in: for order #1001 below, two jobs.
- **WK2 A job for each order line.** Order #1001 (made-up) has a
  "Sterling Silver Paw Pendant - Round" at 115.00 and an "Impression kit"
  at 23.00. Each line becomes a job. A product is a kit when its name
  says "kit", otherwise a piece to make, until a person says which
  (WK13). The pendant's metal is read from its name ("Sterling silver");
  "vermeil" or "plated" in a name makes it a plated piece. Bringing the
  same order in again makes nothing twice. Jobs come from order lines the
  shop connection holds until sent ("sales when sent"), and from jobs
  added by hand (WK11).
- **WK3 Where a job is at.** The job has reached the furthest stage that
  has a day, and is waiting on the next one. The pendant, invoiced and
  paid on 1 Nov, is "paid", waiting on "kit sent". **Invoiced** is the
  day of the order's approved invoice; **paid** is the day the invoice
  was paid in full. A piece that isn't plated has no plating stages.
- **WK4 A kit job** runs invoiced, paid, kit sent, impression received,
  and is done when the impression is back. **Kit sent** is the day the
  shop sent the kit's line: 3 Nov.
- **WK5 A piece follows its kit.** A piece in the same order as one kit
  uses that kit; a piece in an order with no kit uses the customer's one
  earlier kit, if they have exactly one; otherwise a person links it
  (WK12). The piece's "kit sent" and "impression received" are its
  kit's. Recording the impression arriving on 12 Nov, on the piece or on
  the kit, lands on the kit: the kit job is done and every piece using it
  is waiting to go to casting.
- **WK6 A piece with no kit** has no "kit sent" stage; its impression is
  recorded on the piece itself.
- **WK7 A free kit** is the same with no money: a kit job added by hand
  with no invoice, its kit sent on 4 Nov on a person's word. "Invoiced"
  and "paid" stay empty and the job carries on past them.
- **WK8 Stages a person records:** impression received, polished and
  finished, and kit sent or sent to the client when the shop hasn't said
  so or has the wrong day. What a person recorded stands over the shop's
  day. A day can't be in the future; a stage is recorded once, and
  undoing it keeps it, marked undone, and puts the job back where it's
  worked out to be. Each says who recorded it and whether it was typed or
  came from the AI.
- **WK9 Done and cancelled.** A piece is done when it's sent to the
  client: the day the shop sent its line (1 Dec for the pendant), or the
  day recorded for a piece sold outside the shop. A job whose whole order
  line was refunded before that is cancelled.
- **WK10 The list** shows open jobs under what each is waiting on, the
  longest wait first, with how many days it's been there, whether it's
  late against a promised day, and whether its last casting or plating
  has to be redone. Done, cancelled and removed jobs are found when asked
  for.
- **WK11 Adding a job by hand**, for an order taken outside the shop:
  what's being made, the customer, its invoice if there is one (so
  "invoiced" and "paid" can be worked out), metal, plated or not, a
  promised day. "Gold Vermeil Nose Print Necklace" comes in as sterling
  silver, plated.
- **WK12 Changing a job:** its metal, whether it's plated, the kit it
  uses, its promised day, its note. A kit isn't plated and doesn't use
  another kit.
- **WK13 Removing.** A job that shouldn't be there is removed with a
  reason and kept; one away in a batch can't be. A product said to be
  "not a job" (a chain, an add-on) has its open jobs removed and makes no
  more: order #1002's "Curb Chain - 45cm" stops being a job.
- **WK14 A batch** is pieces sent away together on a day, for casting or
  for plating, to a named contact if wanted. A casting batch takes pieces
  whose impression is back; a plating batch takes plated pieces back from
  casting. A kit, a piece already away, or a piece not ready is refused
  with the reason. The pendant and the necklace go to casting on 14 Nov:
  both are "sent to casting". A batch saved wrongly can be removed, with
  a reason, until a piece has come back.
- **WK15 The note with a batch** is drafted: the organisation's own
  standing note, then "Casting: 2 pieces" and each piece numbered with
  its order, what it is, its metal and how many. It can be changed before
  saving.
- **WK16 Coming back.** Each piece comes back on a day, right ("back") or
  having to go again ("redo", with why), with its weight in grams if
  known and where the weight came from: typed, told to the AI, or read
  by the AI from a photo (kept so it can be checked). On 28 Nov the
  pendant is back at 4.82 g, read from a photo, and the necklace has to
  be recast ("Porous on the back", 3.1 g). The pendant is "casting
  received"; the necklace is waiting to go to casting again, marked "to
  redo", and both of its batches stay on the job. A weight can be added
  or corrected later. A day back can't be before the batch was sent.

**Photos and notes** go on a job like on any other record (the
impression, the casting, the piece on the scales, the finished piece),
and the AI can look at them.

**The AI** has the same actions through 16 tools; undoing a stage and
removing a job or batch show what they act on first (Full access). The
shop is never changed from here: marking an order sent in the shop is
done there, by a person or their AI.

Tests: `tests/unit/workshop-rules.test.ts`,
`tests/integration/workshop.test.ts`. Not tried against a real store.
What each piece costs, and work in progress, are in the next section.

## Workshop: the shop's own status, the board and the dashboard (WKS1-WKS6, WKB1-WKB8; built by Claude 7 Dec 2026 for issue #201 and from the first real use, following common practice, not yet reviewed)

The first real shop to use Workshop already kept every order's status as
a tag in the shop, and sold most kits on their own. Workshop follows the
shop instead of asking for the same thing twice, and its screens are a
dashboard, a board, a list and a panel for one job.

- **WKS1 Order tags come in.** Each read of the shop keeps the order's
  tags as the shop has them: `sterling-silver`, `⋮⋮ Status ➡ In
  production`.
- **WKS2 What a tag means.** A tag is matched in lower case with its
  symbols and a leading "status" taken off: "⋮⋮ Status ➡ In production"
  is "in production". Until a person says, its meaning is taken from its
  words: "impressions received", "in production" → impression received;
  "shipping soon", "ready" → polished and finished; "completed",
  "shipped" → sent to the client; "kit sent" → kit sent; anything else
  ("sterling silver") is not a status. "In production" is only known to
  mean the impression is in: whether the piece is at the caster isn't
  said. A person can say what each tag means under Set-up, and the jobs
  follow at once.
- **WKS3 A status moves the order's jobs on.** Order #1001 is tagged "In
  production": its pendant is at "impression received", waiting to go to
  casting. The day is the day Workshop first saw the tag, as the shop
  doesn't say when it went on. It's kept like a stage a person recorded,
  marked as from the shop with the tag's words, so it can be undone.
  Reading the shop again records nothing twice.
- **WKS4 Only ever on.** A tag taken off, or an earlier one put on,
  moves nothing back.
- **WKS5 Completed.** Order #1002 gets "Completed": its pendant is sent
  to the client and the job is finished (and its cost moves, WKC6).
- **WKS6 A kit sold on its own** is finished when it's sent: no piece is
  waiting on its impression. A kit a piece uses stays open until the
  impression is back. If a piece is later linked to a kit that was sold
  on its own, the kit job opens again.
- **WKB1 The board** has a column for each stage, with a count, and a
  card for each job in the column of the stage it has reached (one with
  nothing yet is under "New"). Finished jobs stay in the last column for
  14 days. A card shows the order, what's being made, the customer, its
  metal, how long it's been there, its newest photo, and "Late" or "to
  redo".
- **WKB2 Moving a card** (dragging it, or "Move to" on the card, or the
  AI's `move_workshop_job`) does what the stage already means, with the
  same checks. To a stage a person records: recorded, today.
- **WKB3 To "sent to casting" or "sent to plating":** the piece goes in
  the batch of that kind sent today that has nothing back yet, or starts
  one. Two pieces moved on the same day travel in one batch, whose note
  lists both, so one bill can be split across them (WKC2).
- **WKB4 To "casting received" or "plating received":** recorded back,
  right, today. A weight, or a piece to redo, is recorded under Casting
  and plating. A job can be moved on past stages nobody recorded: a piece
  polished before Workshop was turned on has no casting days.
- **WKB5 Moving a card back** undoes the stages a person (or the shop's
  status) recorded after it. A stage that comes from the invoice, the
  shop's shipment or a batch can't be moved away: the answer says where
  to change it ("can't go back past "Sent to casting": it's in a batch:
  change that under Casting and plating"). When a move is refused the
  card stays where it was, with why.
- **WKB6 The dashboard's figures** are counted from the jobs: open, late
  (a promised day has passed), to redo, waiting on customers (a kit is
  out and its impression isn't back), away at casting or plating,
  finished in the last 7 days, open jobs by what each is waiting on, and
  jobs finished in each of the last 12 weeks (Monday to Sunday). Each
  opens the jobs behind it. With costing set up, work in progress (WKC11)
  is shown too.
- **WKB7 Needs a look** lists up to 12 jobs, the most pressing first:
  late; a casting or plating to redo; away for more than 21 days; a kit
  out for more than 21 days with no impression back; waiting on the
  workshop itself for more than 7 days.
- **WKB9 Most pressing first, in colour.** One rule orders the cards in
  each column, the list and "Needs a look", and colours them: **red**,
  past its due day (longest overdue first: due 1 Dec, today
  7 Dec, "6 days overdue"); **orange**, a casting or plating to redo, or
  due today or within 3 days ("Due in 2 days"); **yellow**, sitting
  too long (WKB7's days); no colour, on track, the longest at its stage
  first. The reason is always written on the card beside the colour.
  The due day is WKD1-WKD4's; a rush (WKD5) sits between red and
  orange, in purple.
- **WKD1 The usual turnaround** (built by Claude 8 Dec 2026 at the
  owner's request: "due dates and rush; the website says turnaround
  times for default"; following common practice, not yet reviewed). An
  admin says, under Set-up, what customers are told: weeks to make a
  piece from the day its impression arrives, weeks more when it's plated,
  and working days to send a kit. All empty to begin with: then nothing
  is due unless a job has its own promised day. The shop this was built
  for tells customers "approx. 4-6 weeks" (6-8 plated) once impressions
  are received, and kits within 2 business days: the outer end is what
  makes a job overdue, so it would enter 6, 2 and 2.
- **WKD2 A piece's due day.** With 6 weeks and 2 more when plated: a
  silver pendant whose impression arrived 5 Nov is due 17 Dec; plated, 31
  Dec. Before the impression is in it has no due day: the workshop can't
  start, and the wait is the customer's (WKB7). An impression taken from
  the shop's status (WKS3) counts from the day Tohyee first saw the tag.
- **WKD3 A kit's due day.** With 2 working days: ordered Saturday 31 Oct,
  due Tuesday 3 Nov (Monday to Friday are working days; public holidays
  aren't known, so they count). Once sent it has no due day.
- **WKD4 A promised day wins.** A day typed on the job is used instead of
  the turnaround, and is worded "Promised by"; one from the turnaround is
  "Due by". Emptying it goes back to the turnaround.
- **WKD5 A rush.** A job can be marked a rush on the job. It sorts after
  the overdue and before everything else, in purple, with "Rush" (and
  "due in 2 days" when it has a due day). An overdue rush stays red, says
  "Rush" too, and comes first among the overdue. A finished job is never
  a rush.
- **WKD6 A rush from the shop.** An order tag can mean "rush" (taken from
  the words "rush", "urgent" or "priority" until a person says, WKS2):
  every job on that order is a rush while the tag is on, and stops being
  one when the tag comes off or is said not to mean it. It isn't a stage
  and moves nothing.
- **WKB10 Across the board from the top** (8 Dec 2026, after the owner
  found she had to scroll to the foot of a 43-card column to reach the
  bar that moves the board sideways). The stages run along the top of the
  board with their counts: pressing one brings its column over, and a
  card can be dropped on one. The board is as tall as the window, so its
  sideways bar is always on screen and a long column scrolls by itself. A
  stage with nothing in it folds to a narrow strip (still somewhere to
  drop a card), so the stages with work fit across.
- **WKB11 Its own menu.** While the module is on, Workshop is a menu in
  the top bar beside Payroll (Dashboard, Board, Job list, Casting and
  plating, Costs, Workshop set-up), each its own page. The usual
  turnaround (WKD1) can also be set by an AI connection with full access
  for an admin (`set_workshop_turnaround`), when the person has said the
  numbers or they're published.
- **WKB12 A photo from the AI** (8 Dec 2026, asked for by the owner,
  whose photos are in her AI chats). An AI connection that can make
  drafts can put a photo on a job (`add_workshop_job_photo`): the file
  itself, or a picture a person left for the AI in Tohyee. Same types and
  10 MB limit as attaching by hand; the same key never attaches twice. It
  records no stage: the AI moves the job separately, on what the photo
  shows, and only puts a photo on a job it's sure of.
- **WKB8 Nothing is estimated.** What the records can't give isn't
  shown: who is doing a job, hours, a schedule, missing materials,
  customer approvals. Those need their own records first.

Tests: `tests/unit/workshop-rules.test.ts`,
`tests/integration/workshop-board.test.ts`. The screens were checked as
pictures made from the real stylesheets with made-up jobs, on a desktop
and a phone width; not in a running Tohyee. Not built from issue #201:
assigning jobs to people, a schedule and workload, stages an organisation
names for itself, and revenue on the dashboard.

## Workshop: remakes, days nobody knows, and jobs that aren't orders (WKR1-WKR6; built by Claude 8 Dec 2026 from the owner's handover after recording eight real casting batches, following common practice, not yet reviewed)

- **WKR1 A piece is made again.** A piece goes in a new casting (or
  plating) batch as a remake, with why. It can go from wherever it is:
  still away, back, finished, even sent to the client. Without "remake"
  the old refusals stand ("is at casting already", "is already sent to
  the client"), and now say how.
- **WKR2 Still away.** #1159 went to casting on 18 Nov; the sprue was put
  on the nose, so it went again on 24 Nov before the first came back. Its
  18 Nov go is marked to redo, "Sprue on the nose", back on 24 Nov (the
  day the new one went). The job is at "sent to casting" 24 Nov.
- **WKR3 After it came back, or was sent.** #1183 came back, was polished
  and sent to the client on 14 Nov; the casting had a hole and it was
  recast on 24 Nov. Its first go is changed to redo, on the day it came
  back, with "Came back and was taken as right; made again: hole in the
  casting". The "polished" and "sent to the client" recorded for the
  first go are undone (kept, as any undone stage is), and a day the shop
  marked it sent before 24 Nov no longer counts: the job is open again
  at "sent to casting" 24 Nov, and its stages are recorded afresh as the
  new piece goes through. A recast piece's earlier plating doesn't count
  either. A replate only undoes "sent to the client".
- **WKR4 Its history and its cost.** The job lists every batch it's been
  in, the first to redo with why. A remake can't go before the batch
  it's remaking went, and a piece that has never been to casting isn't a
  remake. A job sent to the client and reopened is work in progress
  again: its cost moves back (WKC8), and out again when it's sent.
- **WKR5 A day nobody knows.** A stage can be recorded as having
  happened on a day nobody knows; a stage taken from the shop's status
  (WKS3) always is. It's shown as "date unknown (by 7 Dec)": the latest
  it can have been. That's the day it was recorded, or the day of the
  stage after it when that's earlier: an impression recorded on 7 Dec,
  for a piece that went to casting on 18 Nov, was in by 18 Nov. A due day
  (WKD2) counts from that day.
- **WKR6 A job that isn't an order** (added by hand, with no invoice)
  can say what it's for: a competition or giveaway, family or personal,
  a remake or credit, a sample or stock, or other. It's in batches, on
  their notes and in the costs like any piece, and was never a sale. A
  job for a shop order or an invoice has no other purpose.

Tests: `tests/integration/workshop-board.test.ts`,
`tests/unit/workshop-rules.test.ts`. Tenant migration 0335.

## Workshop: a job for every line the shop has (WKL1-WKL5; built by Claude 8 Dec 2026 from the owner's handover, checked against the real shop's orders, following common practice, not yet reviewed)

Jobs used to be made only from the lines the books were holding until
sent (SWS1). That missed a line added by editing an order, and any order
from before sales were held.

- **WKL1 The order's lines, as the shop has them.** Each time an order is
  read, its lines are kept: the name, how many are left on it after
  edits, and how many are still to send. Never posted; the held lines
  stay the books' record. A job is made for each line that has none, by
  its product (WK2). Order #1030 had a kit and a pendant; the customer
  added a 9ct pendant and the shop edited the order: the new line gets
  its job at the next sync, and uses the order's kit. A line taken off an
  order is kept with nothing left, and its job is cancelled.
- **WKL2 Older orders.** While Workshop is on, each sync also reads the
  lines of up to 60 orders read before lines were kept, the newest first.
  A line the books never held gets a job only while it's still being
  made: some of it is still to send, or the order carries a status tag
  that means it's in hand (WKS2). Years of finished orders don't become
  jobs. Such a line is "sent" when the shop has none of it left to send,
  on the order's last shipment day (else the day the shop closed the
  order, else the day it was read).
- **WKL3 A piece with its kit in the one line.** A product whose name
  says the kit is included ("Gold vermeil necklace (impression kit
  included)") is one line for both. Its job is a piece; the shop marking
  the line sent means the **kit** went, so the job is at "kit sent",
  waiting on the impression, which is recorded on the job itself. The
  piece is sent when a person says so, or the shop's status does (WKS5).
  It's a product kind like the others, set under Set-up.
- **WKL4 The wrong line sent.** Order #1032's pendant is marked sent in
  the shop while its kit, on the same order, isn't: most likely the kit
  was what went. The piece says so ("Check in the shop") and is first in
  "Needs a look". Nothing is changed: it's fixed in the shop.
- **WKL5 Tying a hand-added job back.** A job added by hand because the
  shop's line had no job is tied to that line, by the order's number (and
  the line, when the order has more than one it could be). Everything
  recorded on it is kept, and it then has the order's invoice, payment,
  tags and shipment. A job the sync has since made for the line, with
  nothing on it, is removed in its favour; one with work on it stops the
  link.

Tests: `tests/integration/workshop-board.test.ts`,
`tests/unit/workshop-rules.test.ts`. Tenant migration 0336. The Shopify
fields (`currentQuantity`, `unfulfilledQuantity`) were run against the
real shop before this was written.

## Workshop: the casting note, and what a batch will cost (WKN1-WKN5, WKE1-WKE3; built by Claude 8 Dec 2026 from the owner's handover, following common practice, not yet reviewed)

- **WKN1 What's on a batch.** Besides its pieces and the day it went: the
  day the caster or plater says it'll be back, whether a casting batch is
  hand finish or cast only, a line of the person's own for the top of the
  note, and the pieces to watch for mix-ups. Given when it's sent or
  changed after; a due-back day can't be before the day sent, and only a
  casting batch has a finish.
- **WKN2 Each piece's number.** A piece's number on the note is its place
  in the batch when it was sent, and it's kept: three pieces sent as
  #1203, #1159, #1216 are 1, 2 and 3 for good, so a casting that comes
  back marked "2" is #1159's. A piece added to the day's batch from the
  board takes the next number.
- **WKN3 What tells the waxes apart** is on the job: one side or two, its
  distinguishing features ("nose one side, paw the other"), and what's to
  be done to it (stones, stamps, sizes).
- **WKN4 The printed note** is a page of its own, laid out for A4 and
  printed or saved as a PDF with the browser's own Print: who it's from
  and the day, who it's to, HAND FINISH or CAST ONLY, the person's line,
  how many pieces of each metal and which numbers are double-sided, the
  organisation's standing note for casting (or plating) in a red box (the
  sprue instructions), then a row for each piece: its number, order,
  photo, metal (and "to be plated"), what it is, its sides, its features
  and what's to finish. Then "Watch for mix-ups", and at the foot "Please
  return all containers along with the finished jewellery" (cast only:
  "the cast pieces", after "Could you please confirm the ETA").
- **WKN5 The photo** is the job's own: its image whose name has "wax" in
  it, else its newest, shown square. No photo says "No photo".
- **WKE1 Usual rates.** An admin lists what the caster or plater usually
  charges, before GST: what it's for, casting or plating, the finish and
  metal it applies to (or any), and whether it's a piece, a gram or a
  batch. Sterling cast only $25 a piece; 9ct cast only $98.26 a gram;
  courier both ways $14 a batch. Never posted.
- **WKE2 A batch's estimate.** Until a bill is split across it (WKC2), a
  batch shows an estimate: each rate that applies, times its pieces,
  their grams, or once. A cast-only batch of two sterling pieces and a
  9ct piece of 2.5 g: 2 × $25 + 2.5 × $98.26 + $14 = $309.65. A per-gram
  rate counts only the pieces weighed and says how many it left out; a
  batch no rate covers says so. Once a bill is split across it, the batch
  shows what was billed instead, and whether those bills are paid.
- **WKE3 Still to pay.** One list, by supplier: what's owed on the bills
  split across batches (each bill once, after payments and credits), and
  the estimate for batches not billed yet, with that estimate by rate.
  "Paid" is the bill's payment in the books: nothing is ticked by hand.

Tests: `tests/unit/workshop-cost-rules.test.ts`,
`tests/integration/workshop-board.test.ts`. Tenant migration 0337. The
note was checked as a picture made from its real stylesheet with made-up
pieces; not printed from a running Tohyee. Not built from the handover:
reference photos on a batch, a per-job charge for a stone or a stamp, and
typical weights for pieces not yet weighed.

## Workshop: what the first month's real use turned up (WKL6-WKL7, WKN6, WKE4-WKE5; built by Claude 9 Dec 2026 for issue #213, following common practice, not yet reviewed)

- **WKL6 An order the shop won't give.** A shop may only let an app read
  its last 60 days of orders. Asked for the lines of an older order, it
  gives nothing: that order was being marked "read" with no lines and
  never asked about again, so a job could never be tied to it (#1159).
  Now it's left unread and asked about again a day later, in case the
  app has since been let to. Until then a hand-added job is tied to the
  **order itself**: it has the order's number, customer, invoice,
  payment and status tags, and when it was sent is recorded by a person.
  An order from before anything was read (#1124) can't be tied to, and
  the answer says why and from what day orders are held.
- **WKL7 Sent in the shop, but still being made.** #1181's necklace is
  marked sent in the shop on 14 Nov (it was the kit that went), and the
  piece went to casting on 18 Nov. A piece that goes to casting or
  plating on or after the day the shop says it was sent is still with the
  workshop: the shop's "sent" doesn't count, and the job is open at
  "sent to casting".
- **WKL8 A stage from the shop's status isn't work on a job (by Claude on
  10 Dec 2026; following common practice, not yet reviewed).** #1034's
  pendant has a job the sync made, at "impression received" only because
  the shop's status tag says so. The job Jess added by hand for it, with
  its casting on, is tied to #1034: the sync's job is removed in its
  favour and the hand-added one reads the same status. A stage a person or
  an AI recorded, a batch, a cost or a photo still stops the link. A job a
  person removed from a line no longer holds the line, so another can be
  tied to it.
- **WKN6 The photo for the note** can be chosen: one of the job's own
  pictures, over the one named "wax" or the newest (WKN5). An AI
  attaching a photo can say it's the one for the note, attach from a
  public https address, and attach up to 20 at once, each done or
  refused by itself.
- **WKE4 Extras on a piece.** A job says how many stones are set in it,
  stamps and engravings. A usual rate can be charged a stone, a stamp or
  an engraving: a piece with one stone and two stamps, at $25 a stone and
  $10 a stamp, adds $45 to its batch's estimate.
- **WKE5 Nothing more to pay.** A batch paid some other way, with no bill
  to come, can say so with why ("paid by card when dropped off"). It then
  leaves "Still to pay". Clearing the reason puts it back. A batch a bill
  is split across is never marked this way: the bill says what's owed.

Tests: `tests/integration/workshop-board.test.ts`. Tenant migration 0338.
Already there when the issue was written (its AI's tool list was a day
old): the note fields, `purpose` and `remakes` on the AI's tools.

## Workshop: sent means back, and the jobs on an invoice (WKF1-WKF4, WKI1-WKI2; built by Claude 16 Dec 2026 from the owner's request, following common practice, not yet reviewed)

- **WKF1 Sent to the client means back from casting.** #1192's 9ct
  necklace went to casting on 18 Nov and nobody recorded it coming back.
  The shop's status put it at "polished" (date unknown, by 15 Dec) and
  the shop fulfilled it on 16 Dec, so the job is finished, sent to the
  client. A piece can't go to the client while the caster still has it,
  so its casting is marked back, right, and the job no longer shows as
  away at casting. Nobody knows the day it came back: it's kept as the
  latest it can have been, the day of the first stage after it that's
  on or after the day the batch went (here "polished", 15 Dec), shown as
  "date unknown (by 15 Dec)", with the note "Marked back when it was sent
  to the client; the day it came back isn't known." Its weight is left
  for a person to add. Plating is the same. It happens when the shop's
  orders are next read, when a person records the piece sent (the board
  included), when an order is marked as sent in Tohyee (#1196, marked
  sent on 10 Dec: back by 10 Dec), and when a status tag is said to mean
  "sent to the client". The batch leaves "still away" once every piece
  in it is back.
- **WKF2 Only a piece that's really been sent.** A piece the shop has as
  sent that went to casting on or after that day (WKL7) is still being
  made, so its casting stays away. So does one a person recorded as
  sent on a day before its batch went: the days disagree, and a person
  sorts that out. A cancelled (refunded) job, a removed job or batch,
  and a kit (it has no batches) are left alone.
- **WKF3 Sent undone.** If "sent to the client" is undone and the job is
  open again, a casting or plating marked back only because the piece
  was sent is away again, with any weight added kept. One a person
  recorded back, or one changed to redo when the piece was remade
  (WKR3), is left as it is. A piece open again because it's being made
  again is different: it really was sent. #1197's plated necklace went
  to casting on 18 Nov (never recorded back), was polished on 25 Nov,
  plated, and sent on 30 Nov, so its casting was marked back by 25 Nov.
  Replated as a remake on 5 Dec, it's open again, at plating; its
  casting stays back.
- **WKF4 A person who knows the day.** A casting or plating marked back
  this way is a guess, so it can be recorded as one still away can:
  #1192's necklace, recorded back, right, on 2 Dec with its weight, is
  back on 2 Dec, no longer "date unknown", and the note is gone. After
  that it's recorded as any other, and undoing "sent" leaves it back.
- **WKI1 The jobs on an invoice.** INV-0047 for #1192 shows each line's
  workshop job and the stage it has reached, linked to the job:
  "Impression Kit only (no jewellery included) - No thanks" is a kit job
  at "impression received" (finished); "9ct Solid Gold Impression
  Necklace - Round / 45cm" is at "sent to the client", 16 Dec
  (finished). The shipping line has no job. An open job also says what
  it's waiting on.
- **WKI2 Which job is which line.** A job belongs to an invoice through
  its shop order, or because the person who added it named the invoice.
  It goes against the invoice's line with exactly the same description,
  in line order when two are the same; a job for the invoice that
  matches no line (one added by hand under another name) is listed
  below the lines. Removed jobs aren't shown. Nothing is shown when
  Workshop is off or the invoice has no jobs. Anyone who can see the
  invoice sees them.

Tests: `tests/integration/workshop-sent-back.test.ts`. Tenant migration
0342.

## Workshop costing and work in progress (WKC1-WKC12; built by Claude 5 Dec 2026 for issue #181: split by weight within a metal, freight and flat charges evenly per piece, and a work in progress account are the owner's; the rest follows common practice, not yet reviewed)

What a made-to-order piece costs (its metal, the caster's fees, freight)
is an asset until the piece is sent: work in progress. When the piece is
sent, its cost becomes cost of sales, in the same period as the sale.
Workshop does not put the cost into the books: the supplier's bill does,
coded to the work in progress account. Workshop says which job each bill
line belongs to, and moves each job's cost to cost of sales when the job
is sent.

All made-up. A casting batch sent 14 Nov has three pieces: A (sterling
silver, 4.80 g), B (sterling silver, 3.20 g) and C (9ct gold, 2.00 g).

- **WKC1 Setting up.** An admin chooses a work in progress account (an
  asset, here 1450) and a cost of sales account (an expense, here 5010;
  the chart's own Cost of goods sold can be used). Costing is off until
  both are chosen. A bank account, an account in another currency, or one
  the system keeps for something else (Inventory, Accounts receivable) is
  refused. The accounts can't change while costs are on jobs.
- **WKC2 By weight, within a metal.** The caster's bill of 28 Nov, coded
  to 1450, has Silver 40.00, 9ct gold 300.00, Casting fee x 3 45.00,
  Set-up 30.00 and Freight 12.00: 427.00 before GST (64.05 GST on top,
  claimed as usual). Approving it posts Dr 1450 427.00, Dr GST 64.05, Cr
  Accounts payable 491.05. The Silver line is put on the batch by weight
  across its sterling silver pieces: A 24.00 (4.80 of 8.00 g), B 16.00.
  The gold line goes to its one gold piece: C 300.00. Every piece of that
  metal needs a weight first; a metal no piece in the batch has is
  refused, naming the batch's metals.
- **WKC3 Evenly per piece.** Casting fees, set-up and freight are put on
  the batch evenly per piece: 15.00, 10.00 and 4.00 each. A job of two
  pieces takes two shares. So A costs 53.00, B 45.00 and C 329.00, which
  add up to the bill's 427.00.
- **WKC4 Cents left over** from a split go to the piece with the biggest
  weight (the first, when there's a tie), so the shares always add up to
  the line: 10.00 across 3.00 g, 3.00 g and 1.00 g is 4.30, 4.28 and
  1.42; 10.00 evenly across three pieces is 3.34, 3.33 and 3.33.
- **WKC5 What can go on a job.** A line on an approved bill, coded to the
  work in progress account, once. The amount is the line before GST (the
  whole line where no GST is claimed), in the organisation's own
  currency. A line can also go all to one job. Putting a line on jobs
  posts nothing by itself: the bill already put it in work in progress.
- **WKC6 Sent.** Piece A is sent to the client on 1 Dec. Its cost moves:
  Dr 5010 53.00, Cr 1450 53.00, dated 1 Dec. B and C stay in work in
  progress (374.00). This happens when the shop marks the line sent, or
  when a person records it. A cancelled job (its order line refunded) has
  its cost moved to cost of sales the same way, dated the day it's seen:
  the metal and work are spent.
- **WKC7 A bill that arrives late.** An engraving bill for A, dated 3
  Dec, 8.00: approved, it sits in 1450. Put on A, which is already sent,
  it moves straight to cost of sales, dated the bill's date (3 Dec), not
  the day the piece was sent.
- **WKC8 Not sent after all.** If "sent" is undone (or the shop's
  shipment is cancelled), the job's cost moves back: Dr 1450, Cr 5010,
  dated the day each amount had moved out. Sent again on 2 Dec, it moves
  out again on 2 Dec (the 3 Dec bill's share on 3 Dec).
- **WKC9 Taking a cost off.** A line put on the wrong job is taken off
  with a reason and kept, marked removed; any share already in cost of
  sales moves back to work in progress first. The line can then go
  somewhere else: the engraving comes off A (5010 back to 53.00) and goes
  on B (still work in progress). While a bill has lines on jobs it can't
  be voided; a job with costs on it, or a batch a bill was split across,
  can't be removed; a weight a split used can't be changed. Take the cost
  off first. The journals Workshop posts can't be corrected in the
  ledger: they're undone here.
- **WKC10 A recast** goes away again in a new batch, and its bill is put
  on that batch, so the recast's cost lands on the same job. A line not
  coded to the work in progress account can't go on a job: its cost isn't
  in work in progress.
- **WKC11 Work in progress at month end.** As at 30 Nov: A 53.00, B
  45.00, C 329.00, on jobs 427.00; on bills not on a job yet 0.00; the
  account in the ledger 427.00; difference nil. As at 1 Dec, after A is
  sent: 374.00 each way. The difference is anything else posted to the
  account (a manual journal, say). For a past day the list is worked out
  from what's on jobs now, so a cost put on, taken off or moved since
  shows as it stands today.
- **WKC12 Locked periods.** A move is never dated in a locked period: it
  takes the day after the lock date, and its description says so.

**The AI** has `list_workshop_cost_lines`, `list_workshop_cost_splits`,
`workshop_work_in_progress`, `split_workshop_bill_line` (Post, as it can
post a journal) and `remove_workshop_cost_split` (Full access, after a
preview).

Tests: `tests/unit/workshop-cost-rules.test.ts`,
`tests/integration/workshop-costing.test.ts` (a cancelled job's cost
moving is not tested). Not built: chains and kit materials on jobs (they stay as they're coded now),
a separate write-off account for cancelled jobs, plating bills with a
line per piece read on their own (put such a line on its one job), and
overhead or labour on jobs.
