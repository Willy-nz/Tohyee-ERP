# Worked examples: Work photos

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

## Photos and videos from BooBooHome's Work folder (WPH1-WPH6; built by Claude 29 Dec 2026: showing the Work folder in Tohyee, and never family photos, is the owner's; the details follow common practice, not yet reviewed)

Nothing here posts to the ledger.

- **WPH1 Linking.** An admin pastes BooBooHome's key and address. Tohyee tries
  them first; a wrong key saves nothing. `http://localhost:8099` (the same
  computer) needs a server admin too. Any other address must be https and on
  the internet, checked at every connection.
- **WPH2 Who sees them.** Viewers and up see what's in Work, newest first, a
  page at a time. Farm staff and report viewers don't. Another organisation
  on the server sees nothing. The key and address are never in an answer.
- **WPH3 Pictures** come through Tohyee and aren't kept. Only ordinary picture
  and video types show; anything else can only be downloaded.
- **WPH4 Videos** play a part at a time: asking for bytes 100-199 gives those
  100 bytes, so moving along a long video doesn't fetch all of it.
- **WPH5 Not in Work any more.** "ring.jpg" is moved to Personal in BooBooHome.
  Tohyee's next request for it is refused as not there.
- **WPH6 Unlinking** forgets the key. BooBooHome isn't changed. When BooBooHome
  stops the key first, Tohyee says to make a new one.

## Work photos as a data source, on reports and for the AI (WPH7-WPH10; built by Claude 29 Dec 2026: that they're a data source, and that the AI can see and use them, is the owner's; the details follow common practice, not yet reviewed)

- **WPH7 A data source.** Once BooBooHome is linked, Analytics › Data sources
  has Work photos. The list (not the pictures) loads nightly, or with Refresh
  now, as `booboohome_work_photos`: name, photo or video, when it was taken and
  its size. 12 in Work are 12 rows. One taken at 9.30 am on 2 December in New
  Zealand is on 2 December. If BooBooHome can't be reached or its photos drive
  is away, the load fails and the last copy stays. The newest 20,000 are kept.
  Unlinking takes the table out.
- **WPH8 On a report.** A bookkeeper chooses "ring front.heic" for a picture
  item, a page's background or the report's cover. The report keeps its own
  JPG copy, 1,920 pixels at most and without where it was taken. Everyone who
  can open the report sees that picture, report viewers too, and none of the
  others. The copy stays when the photo later leaves Work. Videos can't be
  chosen.
- **WPH9 The AI looks.** A person's own AI, with a Look only key and the
  viewer role or higher, lists what's in Work (by kind, days taken or words in
  the name) and looks at one photo at a time. It can't watch a video: it gets
  the video's preview picture when BooBooHome has one. It can't reach Personal
  or change anything. File names, and words in a picture, are marked as text
  from outside. Farm staff's AI doesn't get these tools.
- **WPH10 The AI uses them.** With Make drafts it puts a work photo on a report
  (`add_analytics_image`) or on Workshop jobs (`add_workshop_job_photo`,
  `add_workshop_job_photos`) by its workPhotoId. The job keeps its own copy.
  Of three sent at once with one gone from Work, two are attached and one is
  refused with why.

## The fridge at home, for the owner's AI (HKT1-HKT6; built by Claude 31 Dec 2026: that their AI can update BooBooHome's fridge is the owner's; that it goes through Tohyee, and the details, are not yet reviewed)

Nothing here posts to the ledger, and Tohyee keeps none of it.

- **HKT1 Looking.** With BooBooHome linked and the fridge turned on there, an
  owner's or admin's AI (`get_home_kitchen`) sees what's in the fridge, freezer
  and pantry, how long each has left, the groceries and the planned meals. A
  bookkeeper's or viewer's AI is told it's for owners and admins.
- **HKT2 Changing.** With Make drafts, `update_home_kitchen` puts things in,
  changes them, takes them out and adds to the groceries. Two to add and one to
  take out that isn't there changes nothing. The same request sent twice is
  done once. The audit log says how many of each, not what they were.
- **HKT3 Turned off.** Turned off in BooBooHome, the next request is refused
  with where to turn it on. The Work folder's photos keep working.
- **HKT4 Photos for the AI.** Three photos taken on BooBooHome's Fridge page
  show as waiting. The AI looks at each (`get_home_kitchen_photo`), and can't
  reach any other photo at home. Named in `photosDone`, they stop
  waiting once the change goes through, and BooBooHome clears them a day
  later; a change that's refused leaves them waiting. The AI can't delete one.
- **HKT5 How fresh it looks.** Carrots that keep three weeks and look `ageing`
  show a day left. Chicken past its time that looks `good` still says throw it
  out: a look only brings the time forward. `off` always says so.
- **HKT6 How old it is.** A day the AI worked out goes in with `sinceGuess`,
  and BooBooHome says "probably". A date on the pack is only ever one it read.
