# Worked examples: Marketing

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md), the acceptance tests. How to
read a mark such as MKT1, and which file has which mark, is in that index.

Following common practice, not yet reviewed. Tested in
`tests/integration/marketing.test.ts` and `tests/unit/marketing-rules.test.ts`.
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
- **MKT25 Ideas to start from.** Tested in `tests/integration/marketing-ideas.test.ts`
  and `tests/unit/marketing-idea-import.test.ts`. The hook "Three things we never
  rush" starts a post with that hook, its caption and its slides. Once that post
  is scheduled for 4 May, the hook is used, says so, and goes when used ones are
  hidden. "Worth every cent!! 😍" from a customer who said no can't start a post;
  from one not asked yet it goes in the post's note, saying to ask first. A
  saved post gives only our version, never the other person's words, and none
  until there is one.
- **MKT26 Bringing in a list.** Four hooks pasted, one here already and one with
  no words: 2 to add, 1 already there, 1 that can't be. The same list again adds
  0. A saved post is known by its link, whatever is added to the end of it, and
  anything else by its words. Quotes keep every mark, line and emoji; only the
  ends are trimmed. A cell that's too long is refused, not cut. At most 500 go in
  at once, all or none. An AI adds up to 50, needs a source for a customer's
  words, and can't change them.
