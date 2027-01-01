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
  more) under two names are one. One a person removed doesn't come back. One over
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
  none is shown. "Use this" makes a photo post with social proof on, for
  conversion, and a note to ask about the photos. Then neither the review nor the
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
