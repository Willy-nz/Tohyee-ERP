# Worked examples: Marketing

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md), the acceptance tests. How to
read a mark such as MKT1, and which file has which mark, is in that index.

Following common practice, not yet reviewed. Tested in
`tests/integration/marketing.test.ts` and `tests/unit/marketing-rules.test.ts`; MKT19 to
MKT21 in `tests/integration/marketing-posts.test.ts` and `tests/unit/marketing-calendar.test.ts`.
Nothing here posts to the books.

- **MKT1 Its own app.** Off until an admin turns it on. Off hides it; what's in
  it is kept.
- **MKT2 One list of campaigns.** "Mother's Day" (budget 300.00, 19 Apr to
  9 May 2027) made in Marketing is in the CRM too, and can be changed while
  either is on.
- **MKT3 A paid campaign counts once.** Meta campaign 11 counts towards
  Mother's Day. Ticking it on "Winter" is refused, naming Mother's Day.
- **MKT4 Planned days.** An ad planned for 20 Apr shows on that day. The
  calendar's weeks start on Monday.
- **MKT5 Ready means ready.** A square ad with no headline or picture can't be
  marked ready: it needs "a headline and a picture". There's no
  "posted" mark, as Tohyee can't see that; the figures show what ran.
- **MKT6 What's shown is what's downloaded.** A square ad downloads at 1080 ×
  1080, tall 1080 × 1350, story 1080 × 1920, wide 1200 × 628. A new picture
  takes the old one's place.
- **MKT7 Views against the days before.** On 29 Apr, "last 7 days" is 22 to
  28 Apr. Instagram's 30 + 120 = **150**, against 100 the 7 days before: up
  50%. Facebook has only been loaded since 22 Apr, so it isn't compared. A
  place that isn't connected is left out, not shown as 0. Reach isn't added
  up, as the same person would count twice.
- **MKT8 Paid campaigns.** Spend, times shown and clicks for each, with its
  latest name. Meta's clicks are link clicks. 100.20 for 30 clicks is 3.34 each.
- **MKT9 Spent against budget.** Mother's Day's Meta spend of 50.10 + 100.20 and
  Google's 20.00 is **170.30** of 300.00, so 129.70 is left. Spend in another
  currency is shown by itself and isn't taken off the budget.
- **MKT10 How each ad is doing.** Ads are judged against the organisation's own
  others in the same place and currency, over the days being looked at. Three
  Instagram ads: "Fern" spent 20.00 for 40 clicks (0.50 each), "Paw" 30.00 for
  20 (1.50) and "Nose" 30.00 for 20 (1.50). Together 80.00 for 80, so **1.00**
  a click. Fern, at half, is doing well (0.75 or less). Paw and Nose are
  costing more (1.50 or more). One shown fewer than 1,000 times is too early to
  say, and one by itself has nothing to compare with. When at least 10 results
  of one kind have been counted between them, they're judged on what a result
  cost instead. Google Ads is by campaign, as that's how it's loaded.
- **MKT11 What to boost.** Instagram posts of the last 90 days with 100, 100,
  100, 100 and 300 views, each liked by 1 in 10: the middle post had 100, so the
  300 one is **3.0** times the usual and worth boosting. It has to be at least
  1.5 times, and liked at least as readily as the middle post. Fewer than 5
  posts in a place isn't enough to say. Tohyee never boosts or spends.
- **MKT12 Ads from an AI.** The person's own AI, connected to Tohyee, reads the
  plan and makes ads here. They're marked to check until a person marks them
  ready, which an AI can't do. If it changes what a ready ad says or looks like,
  it has to be checked again; moving its day doesn't. The same retry never makes
  an ad twice. Asked for several at once, all are made or none are. It can only
  discard an ad an AI made that nobody has marked ready.
- **MKT13 Moving an ad.** On the calendar an ad is dragged from 20 Apr to 27 Apr,
  or to "No day yet". If someone changed it meanwhile, it goes back and says so.
- **MKT14 What an AI should know.** "Warm and plain." saved in Your brand is what
  every AI reads first. The organisation's colour is #AA3355, so a new ad starts
  in it.
- **MKT15 Search ads.** Google asks for 3 to 15 headlines of at most 30 letters
  and 2 to 4 descriptions of at most 90, and chooses which to show together.
  They're typed one to a line. Two headlines and one description isn't ready.
- **MKT16 What to do next.** On 20 Apr: an ad an AI made is to check; a ready one
  planned for 20 Apr is to put up; one being made for 1 Apr or 27 Apr is to
  finish. One for 28 Apr isn't listed yet, and no ad is listed twice.
- **MKT17 Another like it.** Copying "Square" makes "Square (copy)" with the same
  words, look, campaign and picture, being made, with no day. "Square" is left
  as it is.
- **MKT18 A video in an ad.** A bookkeeper chooses "polishing.mov" (48 MB) from
  the linked BooBooHome's Work folder for "Reel", which was ready. "Reel" goes
  back to being made and keeps only which clip it is and its name: the clip
  plays from BooBooHome and isn't in Tohyee or its backups. With a video it
  needs no picture or headline. A photo can't be chosen as a video, a viewer
  can't choose one, and a page opened before someone else's change is refused.
  Copying "Reel" copies which clip it uses. Taking the video off leaves the
  clip in BooBooHome.
- **MKT19 One calendar.** The reel "Oven day" and the ad "Mugs", both for 20 Apr,
  are both on 20 Apr, each marked with what it is and how far along. The week of
  25 Apr 2027 is 19 to 25 Apr. In the list, on 20 Apr: a post for 18 Apr that
  isn't posted comes first, then each day from today, then what has no day, then
  what's finished with. Searching "kiln" finds a post by its title, hook or
  caption, with or without a day.
- **MKT20 A post from idea to posted.** Its status is idea, drafted, ready,
  scheduled or posted, set by a person. One marked posted with no day gets
  today's. If someone changed it since it was opened, saving is refused. A
  caption is at most 2,200 characters, an email 10,000. What an AI first wrote is
  kept when the person rewrites it. An AI can't mark one ready, scheduled or
  posted; if it rewrites a ready one, that goes back to drafted; one already
  posted it can't change. Making another like it copies the words, not the day or
  the clip.
- **MKT21 What to do next, with posts.** On 20 Apr: a ready or scheduled post for
  20 Apr is to put up, and so is one for 18 Apr until it's marked posted. One an
  AI wrote is to check. One still being made for 27 Apr is to finish; one for
  28 Apr is coming up. Nothing is listed twice.
- **MKT22 Sounding like the brand.** Your brand is in sections. One person saves
  How I sound while another saves Never say, and both are kept; saving over a
  change to the same section is refused. With "merch" on the never say list and no
  hyphenated words on, "New Merch, hand-made" shows "Merch" and "hand-made" to
  look at; "merchant", my-shop.co.nz and 2027-04-20 are left alone. "Every piece
  is fired twice" in two posts says which other post has it; four words the same
  doesn't count. Posts within 92 days of today are compared, the nearest 60.
  Nothing is blocked. Tested in `tests/unit/marketing-caption-checks.test.ts` and
  `tests/integration/marketing-voice.test.ts`.
- **MKT23 Posts from an AI.** The person's own AI writes "Kiln day" as drafted, to
  check; it can't mark it ready, and the same retry makes no second one. Its first
  caption is kept. When the person changes the words, the AI can read both, those
  they marked ready or posted first, and suggest brand rules for them to agree
  to. If it changes what a ready post says, it's drafted again; moving its day
  doesn't. A posted one is left as it went up. Tested in the same two files.
- **MKT25 Ideas to start from.** Tested in `tests/integration/marketing-ideas.test.ts`
  and `tests/unit/marketing-idea-import.test.ts`. The hook "Three things we never
  rush" starts a post with that hook, its caption and its slides. Once that post
  is scheduled for 4 May, the hook is used, says so, and goes when used ones are
  hidden. "Worth every cent!! 😍" from a customer who said no can't start a post;
  from one not asked yet it goes in the post's note, saying to ask first. If they
  say no later, the post says so and can't be marked ready, scheduled or posted
  until their words are taken out. A
  saved post gives only our version, never the other person's words, and none
  until there is one.
- **MKT26 Bringing in a list.** Four hooks pasted, one here already and one with
  no words: 2 to add, 1 already there, 1 that can't be. The same list again adds
  0. A saved post is known by its link, whatever is added to the end of it, and
  a hook by its words, and a customer's words by them and who said them. Quotes keep every mark, line and emoji; only the
  ends are trimmed. A cell that's too long is refused, not cut. At most 500 go in
  at once, all or none. An AI adds up to 50, needs a source for a customer's
  words, and can't change them, who said them or whether they can be shared. What
  it adds is not asked yet, or no: only a person records that a customer agreed.
  A list with no headings is one idea to a line. Only a clear yes, a tick or a
  day counts as already posted.
- **MKT42 New reviews from the shop.** A connected Shopify store's Judge.me
  reviews are read, a page of products at a time. "Good bowl & lid" from Dee, 4
  stars, left at 11:30am UTC on 1 Jan 2027, is added as said on 2 Jan (New
  Zealand's day), about the Bowl, not asked yet, with her title in the note.
  Every line and emoji is kept and no HTML. Looking again adds 0. One brought in
  by hand with straight quotes is the same review: its day, stars and product are
  filled in and its words, name and permission are left alone. "Love it!" from
  Ben and "Love it" from Cat are both kept; the same long words (40 letters or
  more) under two names are one. "So lovely, thanks!" added by hand from Ivy, who
  said no, is "Ivy T." in the shop, and a list brought in later is matched the same
  way, so a no isn't lost to a second copy. One a person removed doesn't come back. One over
  2,000 characters is named and left out, not cut. Tohyee looks by itself a day
  after the last look, or a week after finding no reviews at all. Tested, with
  MKT43 to MKT45, in `tests/unit/marketing-reviews.test.ts` and
  `tests/integration/marketing-reviews.test.ts`.
- **MKT43 The strongest.** Out of 10: 2 each for naming a pet or person, for a
  feeling and for answering a worry; 1 each for a detail, a good length for a
  phone (60 to 400 characters), being 90 days old or less, and 5 stars. 6 or more
  is strong, but never with 3 stars or fewer. "I was worried it wouldn't arrive in
  time. Biscuit's mug made my mum cry happy tears! Thank you." gets **10**, and
  the first two sentences are the quote. "Love it!" with 5 stars this week gets
  **4**. A quote is always their exact words, cut only between sentences.
- **MKT44 Ready to share.** Ada's review of the Tall mug is from 2 days ago.
  Workshop has "Tall mug - Blue" for Ada Brown, sent 5 days ago, so its finished
  photo is beside it; the one named wax isn't. The customer, the product and the
  day all have to fit, within a year, and if two customers could have written it,
  none is shown. "Use this" makes a photo post with the best sentence as its
  hook, social proof on, for conversion, and a note to ask about the photos. Then neither the review nor the
  piece is listed. A customer who says no comes off the list.
- **MKT45 Best to worst.** Photos with 100, 100, 100, 100 and 300 views: the 300
  one is **3.0** times the usual and did well. Two thirds of the usual or less
  didn't land, and the first 3 days are too early to say. Boosted posts aren't
  judged. With 12 posts, the best third (4) are compared with all of them: "Sunday: 4 of
  the best 4, 4 of all 12". Under 12, nothing is said. Ads: 45.00 for 12 results
  is 3.75 each, against 50.00 for 10, 5.00 each, so "Each result cost 25% less
  than the week before". Different kinds of result aren't added up: clicks are
  used. If the week before isn't all loaded, it isn't compared.
- **MKT24 Knowing it's gone up.** "Boots", a reel planned for yesterday, starts
  "Three ways to keep your winter boots dry this season". A reel with those words
  and two hashtags went up at 9pm UTC the day before, which is yesterday in New
  Zealand. Tohyee links it, marks the card posted that day, and the history says
  Tohyee did it. "Socks", a photo, was reworded on the phone but went up on its
  day, so it asks "Is this it?". No is remembered; yes links it. It's only sure
  with at least 5 words, 9 in 10 of them the same (hashtags don't count), within 7
  days of the planned day if there is one, posted no earlier than the card was
  made, and nothing else as close. One post is never two cards'. Undoing puts the
  card back how it was, and Tohyee doesn't match that post to it again. A person
  can paste the post's link instead, even when it went up as another kind of post.
  On the calendar it's on the day it went up. Tested in
  `tests/unit/marketing-post-match.test.ts` and
  `tests/integration/marketing-results.test.ts`.
- **MKT27 Boosted apart from not.** Reels with 100, 100, 100, 100 and 300 views
  weren't boosted; one with 9,000 was, by two ads costing 20.00 and 5.00. The
  usual reel is **100**, so the 300 one is **3.0** times it. The 9,000 one says
  Boosted, 25.00 spent and shown 1,700 times, and is never picked to boost. Meta
  says its views, likes and comments leave out ads, and doesn't say for reach,
  saves and shares, so nothing is taken off or added up. Two ads' reach isn't
  added, as one person can be in both. If Analytics hasn't loaded which posts
  were boosted, or an ad has no figures, Tohyee doesn't say either way. Tested in
  the same files, and the loading in `tests/integration/analytics-meta.test.ts`.
- **MKT28 A video from an AI.** An AI saves "oven-day-final.mp4" in BooBooHome's
  Work folder and puts it on the scheduled reel "Oven day". The reel goes back to
  drafted, for the person to preview and check. It can do the same for an ad. It
  can't use a photo, a clip that isn't in Work, or a post that has gone up.
- **MKT29 Goals.** "A thousand orders" started at 500 and is to reach 1,000 from 1 to
  30 April. On 15 April an even pace is **50%** (15 of 30 days, today counted). At
  650 it's 150 of 500, **30%**: "A bit to go". At 745 (49%) it's on pace, and at
  800 (60%) ahead: within 10 either side is on pace. A percentage is never rounded
  up, so 100% means reached. Steps are counted: 1 of 3 is 33%. A sales goal is
  this month's sales, so its pace is the month's. A followers goal starts from
  the count Analytics has when it's added. People contacted are those in a CRM
  campaign marked sent or responded, or with a call, a meeting or an Instagram or
  Facebook message to them since they were added: of 5, one sent, one met, one
  messaged, one with only a note and one with nothing is **3**. When Tohyee
  can't tell, it gives no percentage. Tested, with MKT30 to MKT35, in
  `tests/unit/marketing-hub.test.ts` and `tests/integration/marketing-hub.test.ts`.
- **MKT30 The next 3 things.** Steps a person chose come first, then the next step of
  each goal that's on, in the goals' order, then steps with no goal, then the
  rest. With a chosen step in goal 1, goal 2 gives the second. A goal that's
  parked or finished gives none. "Not now" puts a step last until tomorrow, on
  that browser, and the next one takes its place. An AI can suggest steps; it
  can't tick one, say how far along a goal is, or finish one.
- **MKT31 The focus timer.** 25 minutes, paused after 10, has 15:00 left however long
  it's paused. It goes by the time it ends, so a tab that slept or was reloaded
  is still right. When it's over it asks "Done?" and yes ticks the step.
- **MKT32 Hours.** 9:00 to 11:30 and 23:00 to 00:45 on Monday is **3 h 30 min** on
  Monday and **45 min** on Tuesday. Weeks start on Monday, in the server's time
  zone; a day when the clocks change is still right. The average is of the 4 weeks
  before this one, from the first with any work: 0, 0, 20 h and 30 h is **25 h**. A
  clock that has run over 12 hours isn't counted until its person says when it
  stopped. The same minutes can't be added twice. Nobody sees anyone else's
  hours, whatever their role, and they aren't in the history of changes.
- **MKT33 Sales this month.** The profit and loss report's trading income, excluding
  GST, from the 1st to today; other income isn't sales. March had 700.00 on the
  10th and 500.00 on the 20th. April had 1,000.00 on the 2nd. On 15 April: **1,000.00**
  so far, on pace for about 1,000.00 x 30 / 15 = **2,000**, against 700.00 by 15 March.
  Before the 5th it doesn't say where the month will end. 31 March is compared
  with 28 February. With costs of 150.00 and 50.00, in is 1,000.00 (with any other
  income), out **200.00** and kept **800.00**, the report's net profit. It's what was
  invoiced and billed, not what went through the bank.
- **MKT34 Subscriptions.** 20.00 a month, 120.00 a year and 3.00 a week come to
  516.00 a year, **43.00** a month (52 weeks, 12 months). Another currency is added up
  by itself, and one that has ended isn't counted. One that renews on 6 May is
  mentioned on 20 April, "renews in 16 days", if it's yearly (30 days before; 7
  for monthly). "DESIGN TOOL 8841" for 22.00 on 14 January and 14 February, then
  23.50 on 15 March and 14 April, is suggested as monthly: the same payee without
  its numbers, within 15%, steadily apart, at least 3 times (yearly too) and not
  stopped. Two payments a month or a year apart, a power bill that goes up and
  down, or one the books have as anything but an overhead isn't. Once "Anthropic
  (Claude)" is listed, "ANTHROPIC* CLAUDE SUB" isn't suggested. "Not one" is remembered. Nothing is paid or cancelled from here.
- **MKT35 The look.** Three colours can
  be chosen for Marketing; the words on them are worked out to have a contrast of
  at least **4.5 to 1**, in the light and the dark theme. None chosen is Tohyee's look.
- **MKT36 What a post is for.** A post's job is awareness (new people), community
  (the people already here) or conversion (asking them to buy), and it can be ticked
  as social proof. Only a reel can be a trial: turning a trial reel into a photo takes
  that off. An AI can set all of these, but still can't mark a post ready. MKT36 to
  MKT41 are tested in `tests/unit/marketing-plan.test.ts` and
  `tests/integration/marketing-plan.test.ts`.
- **MKT37 A week that leans one way.** On Wednesday 21 Apr 2027, the week of 19 to
  25 Apr has 3 awareness posts, 1 conversion and no community: "No community posts
  this week, and 3 awareness". A job is only named as missing when another has 3 or
  more. None that week or the week before shows a customer's words: "No social proof
  in 2 weeks". With 2 posts that week it says nothing. A post whose day has gone
  without being posted isn't counted, nor are a reel's other trial hooks or any ad.
  The target is 3 posts a week: "2 of 3 posts this week". A fourth makes it "4 posts
  this week". Only a bookkeeper or up sets the target, from 1 to 50.
- **MKT38 The calendar at a glance.** An email, a story, an ad and a reel on 20 Apr:
  the month shows the reel and "+3". The order is reel, carousel, photo, TikTok, story,
  email, ad. Of 8 posts that week, 4 are scheduled and 1 is posted: "5 of 8 scheduled".
  The ad isn't counted. A bookkeeper chooses "mug.jpg" from the linked BooBooHome's Work
  folder as a post's picture: only which one it is and its name are kept. A video can't
  be a picture, a viewer can't choose one, and an old page is refused.
- **MKT39 The board.** Posts in five columns: idea, drafted, ready, scheduled, posted.
  The soonest come first and those with no day last; what's posted is newest first.
  A move is held to the same rules as on the post's page: a post started from the
  words of a customer who has since said no can't go to Ready, and one matched to
  Instagram stays Posted.
- **MKT40 Use it again.** "Oven day", a reel posted on 30 Nov 2026, is put elsewhere as
  a story and an email: two linked drafts with the same hook and caption. Pressing
  again makes nothing and gives the two back, and from the story, the reel and the
  email are there already. Another go in 3 months is an idea planned for 28 Feb 2027,
  saying "Same post, small tweaks"; moved to 5 March, it's still found, not made
  again. A post with no day, or one whose 3 months has gone, counts from today. Its note comes too, so "ask
  before sharing" isn't lost. A
  copy of an AI's unchecked words still needs checking, and a customer's no stops
  every copy. A caption too long for where it's going is refused, and nothing is made.
- **MKT41 Trial reels.** A reel can have up to 4 other hooks, each a linked trial reel
  with the same caption. The same hook twice is made once; a fifth is
  refused. With 1,000, 400 and 50 views, the third posted yesterday: "Most views",
  "40% of the most" and "Too early to say", as it hasn't had 3 days. One by itself
  has nothing to compare with.
- **MKT46 The library.** BooBooHome's Work folder has a clip and four photos, and
  all five show, newest first. "glaze.jpg" is filed under "b roll", so it's kept,
  in "B roll", and tagged "mug". Its name and day come from BooBooHome, never the
  browser. Filing two when one isn't in Work saves neither. Using the clip in a
  post makes a reel with it; using a photo makes a photo post, and one in "Customers' own" or
  "Social proof" says to ask first. Each then says which
  post it's in, and "Not used in a post" leaves it out. Following common practice,
  not yet reviewed. Tested in `tests/unit/marketing-library.test.ts` and
  `tests/integration/marketing-library.test.ts`, as are MKT47 to MKT49.
- **MKT47 Sorting.** 20 at a time. On a card 360 wide, letting go 95 across keeps or
  leaves out; 60 doesn't, unless it was quick. "kiln.jpg" left out goes from the
  library but not from BooBooHome, and an undo makes it not sorted yet again. An AI
  suggests for five: three are saved, one a person had sorted and one not in Work
  are refused. Those three stay not sorted until a person agrees. It fills in tags
  and what it shows only where they're empty. It's asked to suggest leaving out
  anything showing a child's face and never to say who someone is; Tohyee can't
  check that it did. Not yet reviewed.
- **MKT48 Likely doubles.** IMG_0412.HEIC (3.00 MB), "IMG_E0412 (1).jpg" and a 3.02
  MB photo, all taken in one minute, are one group: the same name without what
  copying adds, or sizes within 1 in 100. IMG_0413.HEIC (3.40 MB) isn't in it, nor
  one taken the next minute, nor a clip with the same name. 1,000 and 990 bytes are
  close enough; 1,000 and 989 aren't. Two an AI said are the same are a group
  whenever they were taken. Picking one leaves the others out. Not yet reviewed.
- **MKT49 Gone, or not linked.** "glaze.jpg" leaves Work: it's marked missing, with
  what was said about it and its post. One nobody kept or used just goes. While
  BooBooHome's photos drive is away nothing is called missing. With no BooBooHome
  linked there's one line saying where to link it. A viewer can look, not sort; a
  report viewer and another organisation see nothing. Not yet reviewed.
- **MKT50 Kits to follow up.** Ana buys a kit on 1 January and a ring on 1 February:
  she isn't listed. Ben Hill buys a kit and extra putty on 2 February and nothing
  since: he is, with "Maybe ordered as Cleo Hill (#4)", as she bought a ring later
  and has his last name. A kit and a ring in one order isn't a kit-only order, nor
  is "Pendant + impression kit". Eve had a ring before her kit: she's listed, and it
  says so. What a product counts as can be changed in Workshop's products. A tick
  moves an order to "Ticked as ordered", and can be taken off. Cancelled orders
  and names to leave out aren't listed. Not yet reviewed. Tested in
  `tests/unit/marketing-kits.test.ts` and `tests/integration/marketing-kits.test.ts`.
