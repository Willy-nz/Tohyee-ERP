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
  marked ready: it needs "a headline and a picture". A search ad needs a
  headline of at most 30 letters and a description of at most 90. There's no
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
