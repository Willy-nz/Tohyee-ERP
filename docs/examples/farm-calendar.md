# Worked examples: Farming: the farm calendar

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

## Farming: the farm calendar from email (FC1-FC16; built by Claude 19 Oct 2026 from when the owner said "make it from that", not yet reviewed)

Issue  describes a calendar only for Farming that turns emails into
upcoming farm work, visits, deliveries and deadlines. ChatGPT built it in its
own copy but couldn't publish it, so Claude built it from the issue. Neither
other accounting software nor ERP software has this, so these rules are Claude's, following the issue
and the owner's rule that mail stays private to the person who connects it.
Reading uses fixed text rules, not AI. Made-up names and emails throughout.

Kōwhai Dairies has Farming on and two farms, **Home farm** and **Runoff**.
The owner (owner) and Mere (admin) are members. The emails below reach the owner's
Gmail; times are New Zealand time.

- **FC1 Connecting, and who sees it.** Under Farm › Farm calendar, the owner
  connects her Gmail (read-only: Gmail's `gmail.readonly`, or Microsoft's
  `Mail.Read`; nothing is sent, changed or deleted). It uses the
  organisation's Google or Microsoft app from Settings › Email, with
  `/api/farming/mail/callback` added to the app's sign-in addresses. She
  chooses how far back to read: 90 days unless she picks 30 to 365. The
  mailbox, and everything read from it, is only the owner's: Mere (an admin) sees
  neither the mailbox nor its calendar items, and no one else can check,
  change or disconnect it. Mere can connect her own. Farming has to be on.
  Since  only the folders or labels she ticks are read (FC25).
- **FC2 A clear booking.** From `office@manukavets.example`, sent Mon 19
  Oct 2026, subject "TB testing": "Hi the owner, we've booked TB testing at the
  Home farm for Thursday 22 October at 9am." One item: **Vet or animal
  health**, "TB testing", **Thu 22 Oct 2026, 9:00am**, Home farm,
  **Scheduled**, from the vet's address, with the sentence it came from
  and a link to the email. Only the sentence, the subject and the sender
  are kept, never the email's body.
- **FC3 Tentative wording.** "The fert truck should be there Tuesday,
  weather permitting." (sent Mon 19 Oct): **Delivery**, **Tue 20 Oct
  2026**, no time, **Tentative** ("should be", "weather permitting"). A
  weekday on its own is the next one after the day the email was sent
  ("next Tuesday" too, but it's also in Needs checking, as people mean
  different weeks by it).
  Other tentative words: tentatively, provisionally, pencilled in,
  hopefully, probably, might, may, TBC, to be confirmed, subject to.
- **FC4 No exact date.** "The spreader will come early next week." It's a
  **Contractor** item with no date, so it's only in **Needs checking**:
  "No exact date: 'early next week'". The same for "next week", "later in
  the week", "end of the month", "soon", when the arrangement is in the
  same sentence.
- **FC5 Dates and times.** "Shearers arriving 7.30am on 3/11" (sent 19
  Oct 2026): **Contractor**, **Tue 3 Nov 2026, 7:30am** (day/month, as in
  New Zealand). "between 9 and 11am" is 9:00 to 11:00; "9am-12pm" 9:00 to
  12:00. Written dates: "3 November", "3rd Nov", "November 3", "3/11/26",
  "03.11.2026"; also "today", "tomorrow". A date without a year is the next
  one on or after the email's day, unless it's at most 60 days before it
  (then it's this year, in the past): "3 January" sent 19 Oct 2026 is 3
  Jan 2027; "14 October" is 14 Oct 2026.
- **FC6 A weekday that doesn't match.** "Thursday 23 October" (23 Oct
  2026 is a Friday) goes to Needs checking: "Thursday doesn't match 23
  October 2026 (a Friday)", dated 23 Oct. "Friday 23 October" is
  Scheduled.
- **FC7 A booking moved.** A reply in the same conversation: "Sorry,
  we've had to move the TB testing to Friday 23 October at 9am." The FC2
  item becomes **Moved** (kept, shown faded, with "moved to Fri 23 Oct")
  and a new Scheduled item is made for **Fri 23 Oct 2026, 9:00am**. Moved
  words: moved or changed to a day ("move the TB testing to Friday",
  "changed to 23/10"; "moving the heifers to the Runoff" isn't a change),
  rescheduled, postponed, pushed back, brought forward. The earlier item is the latest one of the same kind in the
  conversation, or else from the same sender still to come. If there isn't
  one, the new item is in Needs checking: "Says a booking moved, but there's
  no earlier one to replace".
- **FC8 Cancelled.** "The stock truck for Wednesday is cancelled." The
  stock truck item that email's conversation (or sender) made becomes
  **Cancelled** (kept, shown struck through). Cancelled words: cancelled,
  canceled, called off, not coming, not going ahead. If there's nothing to
  cancel, it's in Needs checking.
- **FC9 Read once, quotes skipped.** Each email is read once, however
  often the mailbox is checked. Quoted earlier messages in a reply ("On
  Mon, 19 Oct 2026 ... wrote:", lines starting ">", "From: ... Sent: ...")
  aren't read again. An item of the same kind on the same date from the
  same sender or conversation isn't made twice: the existing one notes the
  second email.
- **FC10 More than one farm.** "Spraying the Runoff and the Home farm on
  Wednesday 21 October." One **Contractor** item for Wed 21 Oct in Needs
  checking: "Mentions more than one farm: Home farm, Runoff". Farm names
  are matched as whole words, ignoring case.
- **FC11 No farm named.** With one active farm, that's the farm. With
  more, the mailbox's chosen farm (or later), else no farm: the item shows under "No farm". Since FC32 an item
  put under the mailbox's chosen farm waits in Needs checking.
- **FC12 Not farm arrangements.** An email needs one of the arrangement
  words and a date (or a no-exact-date phrase) in the same sentence, or the
  arrangement in the subject and the date in the text. "Our sale ends 31
  October" (no arrangement word) and "Thanks for the delivery" (no date)
  make nothing. The kinds and their words:
  - **Vet or animal health:** vet, TB test, pregnancy scanning, preg test,
    scanning, metrichecking, herd test, drenching, vaccinating, dehorning,
    disbudding.
  - **Delivery:** deliver, delivery, fert or fertiliser truck, feed, PKE,
    palm kernel, baleage, silage, hay, fuel, dropping off.
  - **Stock movement:** stock truck, cartage, trucking, pick up or collect
    (cattle, calves, cows, heifers, lambs, ewes, stock), bobby calves,
    kill date, processing date.
  - **Contractor work:** contractor, spreading, spraying, mowing, baling,
    wrapping, harvest, cultivating, drilling, sowing, regrassing,
    shearing, crutching, fencing, digger.
  - **Deadline:** deadline, due by, due on, payment due, must be done by,
    NAIT, return due.
  - **Visit or meeting:** meeting, appointment, field day, discussion
    group, farm visit, inspection, audit, assessment.
- **FC13 The views.** **Today**, **Week** (Monday to Sunday), **Month**,
  and **Needs checking** (items with no exact date or a reason to check,
  oldest email first). Filters: farm (or "No farm") and sender. Tentative
  items are marked "Tentative"; moved and cancelled ones are shown faded
  with what happened.
- **FC14 Correcting.** the owner can change an item's date, times, kind,
  title and farm; that marks it **Checked by the owner** and takes it out of
  Needs checking. "Not a farm arrangement" hides it. "Replaces..." picks an
  earlier item this one replaces (it becomes Moved). A later email moving or
  cancelling an item the owner has checked doesn't change it: the new item goes
  to Needs checking instead, saying which item it would have moved.
- **FC15 Disconnecting.** Disconnecting deletes the mailbox's tokens and
  everything read from it (its items and the list of emails read). A member
  who leaves the organisation has their farm mailboxes disconnected the
  same way. While someone's access dates have ended or their login is off,
  theirs aren't read. A mailbox that can't be read three times running is paused
  until it's reconnected.
- **FC16 Not included in the first version** (as  said): attachments,
  sharing with the farm team, repeating arrangements, adding items to
  Google or Outlook calendars, and AI reading. The sender filter is only
  the sender's address: it doesn't say who the work is for. Sharing,
  repeats, your own items and a calendar link were added next (FC17-FC24).

Tests: `tests/unit/farm-mail-rules.test.ts` (FC2-FC12) and
`tests/integration/farm-calendar.test.ts` (FC1, FC7-FC9, FC11, FC13-FC15).

## Farming: the farm calendar's own items, repeats, sharing and calendar link (FC17-FC24; built by Claude 19 Oct 2026 when the owner asked for all four, as Claude's rules, not yet reviewed)

The owner chose these four from the list of what the farm calendar didn't do.
other accounting and ERP software have nothing like a farm calendar, so the rules are
Claude's, following common calendar apps where they say so, and the owner's rule
that mail stays private to the person who connects it. Same organisation
as FC1: Kōwhai Dairies, farms **Home farm** and **Runoff**, the owner (owner)
and Mere (admin).

- **FC17 Adding your own item.** **Add an item** asks for a date, what it
  is, the kind (the six kinds, or **Other**), and optionally start and end
  times, a farm and notes. The owner adds "Dry off the herd", Other, Tue 5 Jan
  2027, Home farm, note "Check the vet's dry cow list first". It's marked
  **Added by you**, is never in Needs checking, and has no sender. The
  notes are only ever shown to the owner. She can change or delete her own
  items; items read from email can only be hidden (FC14), as before.
- **FC18 Repeating.** Any dated item can repeat: **every week**, **every 2
  weeks**, **every 4 weeks** or **every month**, from its date, until an
  optional end date. "Herd test" on Tue 3 Nov 2026, every 2 weeks until Tue
  15 Dec 2026, shows on 3 Nov, 17 Nov, 1 Dec and 15 Dec, each saying
  "Repeats every 2 weeks". Monthly from Sun 31 Jan 2027 is 31 Jan, Sun 28
  Feb, Wed 31 Mar, Fri 30 Apr: in a month without that day it's the last
  day of the month, as Outlook does. Setting a repeat on an item read from
  email checks it (FC14), so a later email won't move or cancel it.
  Tohyee doesn't read repeats from an email's wording ("every Tuesday"):
  The owner sets them.
- **FC19 Skipping one date.** On the 17 Nov herd test, **Skip this date**
  takes away that date only; 3 Nov, 1 Dec and 15 Dec stay. Changing the
  date, time, title, farm or repeat changes every date in the series (a
  new date moves its start). One date of a series can't be changed on its
  own: skip it and add an item for the new date.
- **FC20 Sharing with the farm team.** **Share with the farm team** first
  shows exactly what everyone in the organisation will see, then shares
  it once the owner confirms: what it is, the kind, the date and times,
  tentative, the farm, any repeat, and "Shared by the owner". Never the sender,
  subject, the email's sentence, the link to the email, her notes or her
  mailbox. Sharing an item checks it (FC14), so only the owner changes it. Mere
  sees "TB testing, Thu 22 Oct 9am, Home farm, Shared by the owner" in her own
  farm calendar, marked **Shared by the owner**, and can't change it. Changes
  The owner makes show to the team straight away; **Stop sharing**, hiding,
  deleting, or disconnecting the mailbox it came from (FC15) takes it off
  their calendars. A member leaving takes their shared items with them.
- **FC21 Who sees what.** the owner's farm calendar shows her own items (from
  her mailboxes and the ones she added) and the items others have shared.
  Admins and owners see only what was shared, like everyone else. The
  Sender filter applies to items from email; choosing a sender leaves out
  items without one.
- **FC22 A calendar link.** **Calendar link** makes a private web address
  that Google Calendar, Apple Calendar or Outlook can subscribe to
  ("From URL" or "Subscribe"). It's what the owner's farm calendar shows, from
  60 days ago onwards, except hidden and moved items: moved ones are
  replaced by their new date. Cancelled items are sent as cancelled,
  tentative ones as tentative, repeats as repeats, and each has its title,
  kind and farm (as the location), at New Zealand time (all day when
  there's no time). Nothing from the email itself, and no notes, is in it.
  The link is shown once. Anyone who has it can see these items, so it's
  treated like a password: **Make a new link** stops the old one, and
  **Turn off** stops it altogether. The calendar app decides how often it
  checks; Google Calendar can take several hours, sometimes a day, to show
  a change. The link only reads: changes made in the calendar app don't
  come back to Tohyee.
- **FC23 When the link stops.** It stops when the owner makes a new one or
  turns it off, leaves the organisation, or Farming is turned off. A
  stopped or wrong link gets the same "not found" answer either way.
- **FC24 Still not included:** attachments, changing one date of a repeat
  on its own (FC19), repeats read from email wording, writing items into
  Google or Outlook (the link is read-only), and AI reading.

Tests: `tests/integration/farm-calendar.test.ts` (FC17-FC23) and
`tests/unit/farm-calendar-repeats.test.ts` (FC18, FC22).

## Farming: which folders the farm calendar reads (FC25-FC31; built by Claude 20 Oct 2026 from, Claude's rules, not yet reviewed)

Issue : The owner's farm email shares a mailbox with unrelated mail for her
another company's directorships, which must not come into Tohyee at all, not
even privately. other accounting and ERP software don't read farm mail, so the rules are
Claude's, following the issue and (mail is private to the
member who connects it). Same organisation as FC1: Kōwhai Dairies, farms
**Home farm** and **Runoff**, the owner (owner) and Mere (admin). The owner's Gmail
has the Inbox and her labels **Farm**, **Farm/LIC** and **Directorships**;
her Outlook has **Inbox › Farm › Vet** and **Inbox › Board papers**.

- **FC25 Nothing is read until the owner ticks a folder.** After signing in,
  The owner is taken straight to **Which labels to read** (Outlook: **folders**).
  The list comes from the mailbox (only names and ids, no email): for
  Gmail the Inbox and her own labels, nested ("Farm/LIC" under "Farm"),
  not Sent, Spam, Trash, Drafts or categories; for Outlook every folder,
  nested. Until she ticks one, nothing is read and the mailbox isn't asked
  for any email: **Check now** says to choose folders first, and the
  calendar shows "Tohyee isn't reading this mailbox until you choose which
  folders to read". She ticks **Farm**: the TB testing email in Farm is
  read; the board meeting email in Directorships is never fetched. The
  mailbox shows "Reads Farm" with **Change folders**. Folder names are
  private: Mere (an admin) can't list or change the owner's folders, and the
  audit trail records only how many were chosen.
- **FC26 Subfolders.** A ticked folder that has folders inside it offers
  **and its subfolders** (Gmail: **and its sublabels**). With it, the LIC
  herd test email in Farm/LIC is read too, and folders added inside Farm
  later are read without choosing again. The mailbox shows "Reads Farm and
  its subfolders".
- **FC27 Taking a folder off.** the owner reads Farm and Directorships, then
  unticks Directorships. After she confirms, everything taken from emails
  that were only in Directorships is deleted at once, items she shared
  with the team included: a reply there that moved the TB testing to Fri
  23 Oct goes, and the TB testing is back on Thu 22 Oct as it was. The
  stock truck email, labelled both Farm and Directorships, stays. Unticking
  every folder stops reading and deletes everything taken from the mailbox
  (the tokens stay, unlike disconnecting, FC15).
- **FC28 Moving emails in and out.** At each check (every 15 minutes, or
  **Check now**) Tohyee lists the chosen folders' emails back to the
  read-back date. An email read before and no longer in any chosen folder
  is dropped, as in FC27: The owner moves "Sorry, the stock truck is cancelled"
  out of Farm, and at the next check the stock truck is back on. Its
  effects are undone: a booking it moved or cancelled is back as it was,
  and an email that only noted the same thing (FC9's "also in another
  email") is read again, so the TB testing reminder still in Farm makes the
  TB testing item itself at the check after. Moving the cancellation back
  in reads it again: the truck is cancelled again. An email older than the
  read-back date (90 days, or what the owner chose, before she connected) isn't
  read even when moved in. Items the owner checked, corrected or shared go too
  when their email leaves the folders: what she moved out isn't farm mail.
- **FC29 A folder deleted in the mailbox.** If the owner deletes the Outlook
  folder Farm (or the Gmail label), the next check finds it gone: the
  mailbox shows "Inbox › Farm (not found in the mailbox)" and everything
  taken from it is dropped, as in FC28. Change folders lists it to untick.
  Each check lists at most 2,000 emails per chosen folder, newest first: in
  a bigger folder only the newest 2,000 are read, and only emails newer
  than those can be known to have moved out.
- **FC30 Mailboxes connected before this.** A mailbox connected before
  folders could be chosen stops being read when Tohyee is updated, and
  says so, with **Choose folders**. What it read stays until the owner chooses:
  at the first check after, anything not in the chosen folders is removed
  as in FC28 (the board meeting goes; the TB testing in Farm stays and
  isn't read again). Nothing is deleted by the update itself.
- **FC31 Not included:** reading a folder's emails older than its newest
  2,000 (FC29); and Gmail's other system labels (Starred, Important) as
  choices. The private mailbox copy uses this same folder choice
  (PM14).

Tests: `tests/integration/farm-calendar.test.ts` (FC25-FC30) and
`tests/unit/farm-mail-folders.test.ts` (FC25, FC26).

## Farming: a mailbox's usual farm is only a guess (FC32; built by Claude 21 Oct 2026, Claude's rule, not yet reviewed)

Issue #390's review found that one mailbox often covers several properties,
so the farm chosen for a mailbox (FC11) isn't proof that an email is about
that farm. other accounting and ERP software have nothing like a farm calendar, so this is
Claude's rule, kept to the safe side.

Kōwhai Dairies has two active farms, **Home farm** and **Runoff**. The owner's
mailbox has **Home farm** as its farm when none is named.

- **FC32 A guess waits to be checked.** "Shearers arriving 7.30am on 3/11"
  names no farm. The item is **Contractor**, Tue 3 Nov 2026, 7:30am, under
  **Home farm**, and in Needs checking: "No farm named: put under Home
  farm, this mailbox's usual farm". When the owner checks it (keeping Home farm
  or choosing Runoff) it leaves Needs checking. "Spreading lime on the
  Runoff on Friday 6 November" names a farm: it goes under Runoff with
  nothing to check. With only one active farm nothing changes: that farm
  is used and there's nothing to check. With no farm chosen for the
  mailbox, or if the chosen farm is archived, the item is **No farm** and,
  as before, not in Needs checking just for that. A later email moving a
  checked item gets this reason as well as FC14's when it names no farm.

Tests: `tests/integration/farm-calendar.test.ts` (FC32, in the FC11 test).
