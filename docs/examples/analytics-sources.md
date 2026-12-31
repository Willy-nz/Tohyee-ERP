# Worked examples: Analytics: Google, Meta and TikTok data

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

## Analytics: a website's Google Analytics data (GA1-GA8; built by Claude 20 Oct 2026 when the owner asked for "Google analytics for websites to tohyee", following common practice, not yet reviewed)

Not accounting: a data source for Analytics, so a website's visitors can be
charted beside sales.. The figures are made up for a
small shop's website, Silver Leaf, for 1-3 October 2026. Google is a canned
fake in the tests; nothing here has been tried against a real GA4
property.

- **GA1 Signing in.** An admin chooses Google Analytics in Data sources ›
  Add data source and signs in with Google through the organisation's
  Google app (Settings › Email). Google is asked for
  `openid https://www.googleapis.com/auth/userinfo.email
  https://www.googleapis.com/auth/analytics.readonly`, offline, returning to
  `/api/analytics/google/callback`. A viewer can't start it; the one-time
  state works once, for the admin who started it. The tokens are stored
  encrypted. If the Analytics permission was unticked at Google, Tohyee
  says so and stores nothing. Viewers see that it's connected, not the
  Google address.
- **GA2 Choosing the property.** Google lists every GA4 property the
  account can see, across all its pages: "Old site" (account Old shop,
  111) and "Silver Leaf website" (account Silver Leaf Ltd, 321654987). Only
  a listed property can be chosen. Choosing another property later drops
  the first one's tables before the new one loads.
- **GA3 What's asked of Google.** Five daily reports, each by `date` with
  GA4's names: totals (`activeUsers`, `newUsers`, `sessions`,
  `engagedSessions`, `screenPageViews`, `engagementRate`, `keyEvents`,
  `totalRevenue`); traffic by `sessionDefaultChannelGroup`,
  `sessionSource`, `sessionMedium`; pages by `pagePath`, `pageTitle`;
  `country`; and `deviceCategory`. 50,000 rows a request, ordered by the
  dimensions; when Google sends fewer, the next page starts after what
  came (the test's fake sends two at a time: offsets 0 then 2).
- **GA4 What's loaded.** 1 October: 48 visitors, 60 sessions, 212 page
  views, engagement rate "0.6666666666666666" stored as 0.666667, 2 key
  events, revenue 129.95; 2 October revenue "64.5" stored as 64.50; 3
  October nothing sold, 0.00. Revenue for the three days is 194.45 (in NZD,
  the property's currency, as Google said). Instagram (Organic Social,
  referral) brought 40 sessions on 1 October. "(not set)" and "(direct)"
  are kept as Google sends them. 10 rows across the five tables. A load
  that fails part-way keeps the last copy of every table.
- **GA5 History.** 13 months by default: loading on 20 October 2026 asks
  for 1 October 2025 to today. 1 month on 31 January 2026 is 1 January
  2026; 25 months on 5 March 2026 is 1 March 2024. Between 1 and 60.
- **GA6 Google says no.** Quota used up (429 RESOURCE_EXHAUSTED): the load
  fails once, without retrying, saying the property's limit is used up and
  the data already loaded is kept (the 3 days are still there). The Data
  API not enabled in the Google Cloud project (403, SERVICE_DISABLED): says
  to enable it. The account can't see the property (403): says so. Two
  503s then an answer: retried, and it loads.
- **GA7 The sign-in runs out.** Google answers `invalid_grant` when the
  access token is refreshed (as it does seven days after consent while the
  app is in Testing): the load fails saying an admin needs to connect
  again, the connection is marked, and the nightly load skips it while the
  books still copy. Connecting again keeps the property; the next nightly
  load runs.
- **GA8 Disconnecting.** Deletes the stored sign-in, asks Google to
  withdraw it, and drops every `google_analytics_*` table; the load history
  stays. Viewers can't. Refresh now afterwards says it isn't connected.

Tests: `tests/integration/analytics-google-analytics.test.ts` (GA1-GA8)
and `tests/unit/analytics-google-analytics.test.ts` (GA3-GA5, the Website
template).

## Analytics: a website's Google Search Console data (GSC1-GSC9; built by Claude 31 Oct 2026, following common practice, not yet reviewed)

Not accounting: a data source for Analytics, so a website's Google search
figures can be charted.. Made-up figures for a small
shop's website, Silver Leaf (`sc-domain:silverleaf.example`), 26-31 October
2026. Google is a canned fake in the tests; nothing here has been tried
against a real Search Console property.

- **GSC1 Signing in.** An admin chooses Google Search Console in Data
  sources › Add data source and signs in through the organisation's Google
  app. Google is asked for `openid
  https://www.googleapis.com/auth/userinfo.email
  https://www.googleapis.com/auth/webmasters.readonly`, offline, returning
  to `/api/analytics/google/callback` (Google Analytics' address). The
  browser comes back to `/analytics/sources?googleSearchConsole=connected`;
  using the link again says it expired, on the Search Console card. A
  Search Console link can't finish a Google Analytics sign-in. Tokens are
  stored encrypted; Google Analytics stays unconnected. A viewer can't
  start it; with the Search Console box unticked nothing is stored.
- **GSC2 Choosing the property.** Google lists `https://www.silverleaf.example/`
  (full user), `sc-domain:silverleaf.example` (owner) and
  `https://old.silverleaf.example/` (unverified). Offered: "silverleaf.example
  (whole domain)" first, then the URL-prefix one; the unverified one can't
  be saved, nor a search type of "discover". Viewers and report viewers
  can't list them.
- **GSC3 The first load.** On 31 October 2026 (1pm in California, 9am 1
  November in New Zealand: Google's day is 31 October), the first load asks
  for daily totals from 30 June 2025 to 31 October 2026 in one question
  (`dimensions ["date"]`, `type "web"`, `dataState "all"`, `rowLimit
  25000`), then each of the 489 days on its own for queries, pages,
  countries and devices: 1,957 questions, to
  `.../sites/sc-domain%3Asilverleaf.example/searchAnalytics/query`.
- **GSC4 The next day.** On 1 November only 28 October to 1 November are
  asked for (28 October was the first day that might change), 1 + 5 x 4
  questions. Google has finished 29 October: its clicks go from 9 to 15 in
  the daily table and the queries; 26-28 October are kept as they were;
  no day is in a table twice. Now 29 October onwards may still change (1
  November less three days).
- **GSC5 What's loaded.** 26 October: 10 clicks, 300 impressions, click
  rate 0.033333, average position 6.50. "fern print ring": 400 impressions,
  no clicks, position 9.50. Google's `nzl` and `aus` become New Zealand and
  Australia (codes kept beside); `MOBILE` and `DESKTOP` become Mobile and
  Computer. On 31 October, days from 28 October (31 October less three;
  Google's first incomplete day, 30 October, is later) are marked "may
  still change". A ctr of 0.03529411764705882 is stored as 0.035294 and a
  position of 4.538235294117647 as 4.54.
- **GSC6 Google's limits.** A 429 then a 503: waited out and retried, and
  the load works. On the URL-prefix property's first load, every try at 30
  June 2026's queries gets "load quota exceeded" (403, `quotaExceeded`):
  four tries, then the load fails saying the limit is used up and "Days up
  to 29 Jun 2026 are loaded; the next load carries on from 30 Jun 2026".
  The next load asks from 30 June 2026 and fills in to 31 October. An
  account that can't read the property, and the API turned off, each say
  so and change nothing.
- **GSC7 The sign-in runs out.** `invalid_grant` on refreshing: the load
  fails saying an admin needs to connect again, and the nightly load skips
  it. Connecting again keeps the property and the days loaded; the next
  nightly load runs.
- **GSC8 Disconnecting.** Deletes the sign-in and drops every
  `google_search_console_*` table; the load history stays. While Google
  Analytics is connected with the same Google account
  (jade@silverleaf.example), Google isn't asked to withdraw the sign-in;
  without it, it is. Viewers can't disconnect.
- **GSC9 The Website search report.** Over 1-31 October with the
  URL-prefix property loaded: clicks 44, impressions 1,320, click rate
  44 / 1,320 = 3.3%; average position (6.50 x 1,320) / 1,320 = 6.5. "Shown
  a lot, rarely clicked" lists "fern print ring" first (2,400
  impressions, no clicks), then "pendant necklace", then "pet keepsake
  jewellery nz". A viewer can read the tiles; a report viewer it isn't
  shared with gets "not found". The freshness line says data up to 31
  October and from which day Google may still change it.

Tests: `tests/integration/analytics-search-console.test.ts` (GSC1-GSC9)
and `tests/unit/analytics-search-console.test.ts` (GSC3-GSC5, the
freshness line and the Website search template).

## Analytics: Google Merchant Center products (GMC1-GMC9; built by Claude 16 Nov 2026, following common practice, not yet reviewed)

The owner asked for each of Google's business tools as an Analytics data source.
Merchant Center comes first because it needs nothing from Google beyond the
organisation's Google app; Business Profile and Google Ads need Google to
approve the app first. Nothing posts to the books.

- **GMC1 Signing in.** An admin chooses Google Merchant Center in Data
  sources › Connect and signs in with Google through the organisation's own
  Google app, returning to the same address as Google Analytics. Tohyee asks
  for Merchant Center's one permission (Google has no read-only kind) and
  only ever reads. The sign-in is stored encrypted. A viewer can't start it.
- **GMC2 Choosing the account.** The accounts the Google account is a user
  of are listed by name ("Glenmore by the owner (5551234)"); only one of those
  can be chosen. Choosing another account later drops what was loaded.
- **GMC3 Loading.** Each load (nightly after 4am, or Refresh now) reads
  every page of products and the clicks and impressions by product and day
  for about the last 13 months, and replaces the three tables together.
- **GMC4 Products.** "Pendant pendant" at NZD 89.00 (Google's
  89,000,000 millionths, worked out exactly), in stock, approved for
  Shopping ads and free listings in NZ, no issues. "Fern print ring" at NZD
  129.50 is disapproved for Shopping ads with 1 issue, "Missing shipping",
  which is also a row in Merchant Center product issues (Disapproved,
  Shopping ads).
- **GMC5 Shopify's products.** An offer id like shopify_NZ_77_43 (Shopify's
  own Google channel) fills shopify_product_id 77 and shopify_variant_id 43,
  so the products join to the Shopify tables. Other offer ids leave them
  blank.
- **GMC6 Problems.** When Google refuses the clicks report (the Google
  account lacks Merchant Center's "Performance and insights" access), the
  load fails, says that, and what was loaded before stays. A disabled
  Merchant API says to enable it in Google Cloud. A sign-in Google no
  longer accepts asks an admin to connect again, and any other 401 carries
  Google's own words ("Google said: Request had invalid authentication
  credentials.").
- **GMC7 Disconnecting** deletes the sign-in and every
  google_merchant_center_ table, and asks Google to withdraw the sign-in
  unless Google Analytics or Search Console use the same Google account.
  Refused while a shaped table uses the data or a load is running.
- **GMC8 Everywhere else.** The tables are named and described in
  Analytics and to the AI (list_analytics_tables, refresh_analytics_sources),
  show on a report's freshness line, and their names are kept: no file
  source or shaped table can start with google_merchant_center_.

- **GMC9 Registering with Google (built by Claude 13 Dec 2026, following
  common practice, not yet reviewed).** Google answers every Merchant API
  request with a 401 ("GCP project ... is not registered with the merchant
  account") until the Google Cloud project of the organisation's Google app
  is registered with a Merchant Center account, once. That isn't a refused
  sign-in, so instead of the account list the admin is asked for the
  Merchant Center ID. Typing "555-1234" registers the app with account
  5551234, with the signed-in Google address (jade@shop.example) as the
  developer contact, and writes an audit event; the list then shows
  "Glenmore by Jade (5551234)". Google can take up to 5 minutes, so the
  screen offers Check again. A Google account that isn't an admin of that
  Merchant Center account is told so and nothing is registered; letters in
  the ID are refused before Google is asked; a viewer can't register. This
  registration is the only thing Tohyee sends Merchant Center that isn't a
  read.

Tests: `tests/integration/analytics-merchant-center.test.ts` (GMC1-GMC7,
GMC9) and `tests/unit/analytics-merchant-center.test.ts` (GMC3-GMC5).

## Analytics: Google Business Profile (GBP1-GBP7; built by Claude 16 Nov 2026, following common practice, not yet reviewed)

Built like Merchant Center (GMC1-GMC8). Google lets only approved Google
Cloud projects use the Business Profile APIs, so until the organisation's
project is approved every load is refused (GBP6). Nothing posts.

- **GBP1 Signing in** for Business Profile through the shared Google
  address; a viewer can't start it.
- **GBP2 Choosing the profile:** the profiles (locations) the Google
  account manages, across its accounts, by name and address ("Glenmore by
  The owner (1 George Street, Dunedin)"); only one of those can be chosen.
- **GBP3 Loading:** daily figures for about the last 18 months up to
  yesterday (asked for 180 days at a time), every review, and the search
  terms for each of the last 12 whole months; the three tables are replaced
  together.
- **GBP4 Business Profile by day:** one row a day; views is the four kinds
  added up (Search and Maps, on phones and computers): 40 mobile search
  views on 14 Nov give views 40, with 6 website clicks.
- **GBP5 Reviews and search terms:** a five-star review from "Aroha N."
  dated in New Zealand time (written 13 Nov 22:30 UTC is 14 Nov), not yet
  replied to; an anonymous reviewer shows as "A Google user". A search term
  Google only says had fewer than 15 impressions has impressions blank and
  fewer_than 15.
- **GBP6 Not approved yet:** Google's refusal is shown with what it means
  (the project isn't approved, or the account can't manage the profile);
  what was loaded before stays.
- **GBP7 Disconnecting** deletes the sign-in and the tables; Google is asked
  to withdraw the sign-in only when no other Google source uses the same
  Google account.

## Analytics: Google Ads (GADS1-GADS7; built by Claude 16 Nov 2026, following common practice, not yet reviewed)

Built like Merchant Center. Google answers only requests that carry a
developer token (GADS8), and a new token reaches real ads accounts only once
Google gives it Basic access, so until then loads are refused.
Nothing posts; spend is in Analytics to set beside Advertising (6000).

- **GADS1 Signing in** for Google Ads through the shared Google address.
- **GADS2 Choosing the account:** the ads accounts the Google account can
  see, including those under a manager account ("Glenmore ads (555-000-1111,
  through a manager account)"); manager accounts themselves aren't listed,
  as they have no ads. Only one of those can be chosen.
- **GADS3 Money:** Google's millionths worked out exactly (12,340,000 is
  12.34); conversions, which can be fractions, are read as written and
  rounded once to 2 places.
- **GADS4 Loading:** campaign, ad group and keyword figures for each day
  with impressions, for about the last 13 months, in the account's
  currency; an account reached through a manager is asked with the
  manager's id, as Google requires.
- **GADS5 Google Ads by campaign:** "Pendants NZ" on 14 Nov: cost NZD
  12.34, 9 clicks, 300 impressions, 1 conversion worth 89.00.
- **GADS6 Not approved yet:** a refusal says the project may lack Basic
  access, or the account can't be seen; what was loaded stays.
- **GADS7 Disconnecting** as GBP7.
- **GADS8 Developer token** (added 8 Dec 2026, after the owner tried to
  connect Glimmers: Google refuses every Google Ads request without one).
  An admin pastes the token from a Google Ads manager account (Admin › API
  Center) on the Google Ads card. It's kept encrypted, never shown again
  (the card says only that it's saved, and by whom), never in the audit
  log, and sent as `developer-token` with every Google Ads request. It can
  be saved before signing in and stays after disconnecting. Without it,
  listing accounts or loading says "Add the Google Ads developer token
  first". A viewer can't see or change it.
- **GADS9 Campaign type** (added 30 Dec 2026, following common practice, not
  yet reviewed). Each campaign day ends with campaign_type. "Pendants NZ", a
  video campaign, is "Video (YouTube)": its ads run on YouTube and on
  Google's video partner sites. Others are Search, Shopping, Display,
  Performance Max, Demand Gen, App and so on; a type Google adds later is
  shown in the same way. Performance Max and Demand Gen can show ads on
  YouTube among other places, and the campaign's total doesn't say how much,
  so they're never called YouTube spend. A table loaded before this gets the
  column at its next load, and reports saved before it give the same figures.

Tests: `tests/integration/analytics-google-business-ads.test.ts` and
`tests/unit/analytics-google-business-ads.test.ts`.

## Analytics: YouTube (YT1-YT8; built by Claude 30 Dec 2026, following common practice, not yet reviewed)

Built like Business Profile, for a business's own channel. Nothing posts.
Made-up figures; Google is a canned fake in the tests, and this has not been
tried with a real account.

- **YT1 Signing in** through the shared Google address asks for two
  read-only permissions (`youtube.readonly` and `yt-analytics.readonly`).
  Unticking either is refused, and nothing is saved. A viewer can't start it.
- **YT2 Choosing the channel:** the channels the signed-in account owns
  ("Silver Leaf NZ (@silverleafnz)"); only one of those can be chosen.
  Choosing another later drops what was loaded.
- **YT3 Loading:** each load asks for 400 days up to today in Pacific time
  and replaces both tables together, so loading twice gives the same rows.
  At 9am on 30 December in New Zealand, today is still 29 December there.
  YouTube takes 2 to 3 days to finish a day's figures and leaves out days it
  hasn't finished; Tohyee doesn't show those as 0.
- **YT4 YouTube by day:** 26 December: 120 views, 190 minutes watched, 95
  seconds a view on average, 12 likes, 2 comments, 3 shares, 4 subscribers
  gained and 1 lost.
- **YT5 YouTube videos:** the newest 1,000 (found among the latest 5,000
  uploads YouTube lists), each with its total views, likes and comments so
  far. "Casting a leaf pendant", published 20 December 02:30 UTC, is dated
  19 December (Pacific), 1:02:03 long (3,723 seconds). Comments YouTube
  doesn't give are blank, not 0. YouTube's video details don't say whether a
  video is a Short, so Tohyee doesn't either.
- **YT6 Problems:** a used-up limit, an API that isn't enabled, a channel the
  account doesn't own and an account with no channel are each explained; what
  was loaded before stays.
- **YT7 Disconnecting** as GBP7.
- **YT8 Names kept:** new sources and shaped tables can't start with
  youtube_. If one made earlier does (youtube_mine), connecting is refused
  and names it, because loading replaces every youtube_ table.

Tests: `tests/integration/analytics-youtube.test.ts` and
`tests/unit/analytics-youtube.test.ts`.

## Analytics: a Facebook Page, its Instagram account and Meta ads (META1-META10; built by Claude 31 Oct 2026, following common practice, not yet reviewed)

Not accounting: a data source for Analytics, so a small business's social
media figures can be charted.. Made-up figures for a
small shop, Silver Leaf NZ (Page 1111, Instagram @silverleaf.nz with 812
followers, ad account "Silver Leaf ads" in NZD, Auckland time), 26 October
to 2 November 2026. Meta is a canned fake in the tests; nothing here has
been tried against a real Meta app or account.

- **META1 Setting up and signing in.** Before an app is saved, Connect
  Meta says Meta isn't set up yet. An admin saves App ID 1234567890123 and
  a 32-character secret (stored encrypted; a viewer can't; "not-a-secret"
  and a non-numeric App ID are refused). Connect Meta with "Also load ads"
  sends the browser to `https://www.facebook.com/v26.0/dialog/oauth` with
  `response_type=code`, the return address
  `/api/analytics/meta/callback` and `scope=pages_show_list,
  pages_read_engagement,read_insights,instagram_basic,
  instagram_manage_insights,ads_read`; with a configuration ID saved,
  `config_id` instead of `scope`. Coming back exchanges the code, then
  makes the token long-lived; the browser lands on
  `/analytics/sources?meta=connected`, and using the link again says it
  expired. The sign-in ends 60 days later (30 Dec 2026). With "read your
  Page's insights" unticked at Meta, nothing is stored.
- **META2 Choosing.** Meta lists Silver Leaf NZ (with @silverleaf.nz) and
  Another Page (role without the Analyse task) over two pages. Another
  Page, an unlisted Page and an unlisted ad account can't be saved; no
  token is sent to the browser. Silver Leaf NZ and Silver Leaf ads are
  saved; the Instagram account comes with the Page.
- **META3 The first load.** On 31 October 2026 (1pm in California; 9am 1
  November in Auckland), the Page's insights are asked for 2 Nov 2024 to
  31 Oct 2026 in nine 90-day questions with Pacific midnights as `since`
  and `until`; Instagram 3 Aug to 31 Oct 2026, two questions a day (180);
  ads 1 Oct 2025 to 1 Nov 2026 (Auckland's today) a month a question,
  `level=campaign`, `time_increment=1`, paged.
- **META4 The next day.** On 1 November only 29 October (the first day
  marked "may still change") to 1 November are asked for: one Page
  question, eight Instagram ones, and ads from 25 October. 30 October's
  Page reach goes from 200 to 260; 29 October is no longer marked; no day
  is in a table twice. Posts from the last 28 days are read again ("Nose
  print rings are back" reach 900 to 950), and the follower count gains a
  row for 1 November.
- **META5 What's loaded.** Page followers on 27-31 October: 603, 604, 605,
  606, 607; 29-31 October marked "may still change". Two Page posts (the
  2024 one is older than two years and isn't read): reactions 30 + 5 =
  35, comments 4. Instagram on 20 October has no reach (Meta sent
  nothing: empty, not 0) and 5 follows; 30 October reach 430. Instagram
  posts: the reel isn't asked for profile visits; the January 2025 photo
  has no insights (posted before the account was professional) and is
  kept with its 7 likes. Ads 26 October to 1 November: 14 rows, spend
  12.34 and 5.50 NZD a day, 124.88 in all; "Spring fern prints" has 30.00
  results of type "Link click"; "Christmas gift guide" has none (empty).
  Spend of "12.345" would be refused, not rounded.
- **META6 The password changes.** Meta answers code 190, subcode 460: the
  load fails with "Meta no longer accepts this sign-in (the Facebook
  password was changed)", the card asks to connect again and the nightly
  load skips it. Connecting again keeps the Page, Instagram, ad account
  and days loaded, and the next nightly load runs.
- **META7 Meta's limits.** A code 4 answer is waited out and the load
  works. On 2 November Instagram answers 80002 with
  `estimated_time_to_regain_access` 30: Tohyee doesn't call again, the
  ads aren't started, the Page (already read) is saved, and the load
  fails with "…Meta says to wait about 30 minutes… Facebook Page loaded to
  2 Nov 2026." Instagram and ads carry on next load. A code 10 answer says
  the sign-in isn't allowed to read the Page's insights and to use Check
  setup.
- **META8 Check setup.** All seven checks OK (server key, app "Tohyee
  reports", sign-in, permissions, Page, Instagram, ads). With no Instagram
  linked to the Page: a warning with how to switch to a professional
  account and link it. With a wrong secret saved: "Meta didn't accept the
  App ID and App secret together". Viewers can't run it.
- **META9 The Social media report.** Over 1-31 October: Facebook followers
  607 (the latest day, not the days added up); Instagram followers 812;
  ad spend 26-31 October 6 x (12.34 + 5.50) = 107.04 NZD; cost per click
  107.04 / 300; top Facebook posts "Fern print rings are back" then
  "Behind the scenes". A report viewer it isn't shared with gets "not
  found"; the freshness line says from which day Meta may still change
  the figures. Viewers see the connection without the Facebook name;
  report viewers can't.
- **Whole captions and boosted posts (MKT24, MKT27).** "Making a fern print
  ring", a blank line, "From start to finish" is kept as written in
  `whole_caption`, and on one line, at most 300 characters, in `caption`. Ad
  9001 was made from that reel, so `meta_ads_posts` has the two together. If
  Meta refuses that question, everything else still loads and the last load
  says so. Tables from before are caught up by the next load: it reads every
  post of the last two years once more, but not the ads' history.
- **META10 Disconnecting.** Viewers can't. It deletes the sign-in, asks
  Meta to remove the app's permissions, drops every `meta_*` table, and
  keeps the saved app and the load history; Refresh now afterwards says
  it isn't connected.

Tests: `tests/integration/analytics-meta.test.ts` (META1-META10) and
`tests/unit/analytics-meta.test.ts` (sign-in address, days and windows,
paging, figures, errors, the freshness line and the Social media
template).

## Analytics: TikTok ads (TTK1-TTK9; built by Claude 30 Dec 2026, following common practice, not yet reviewed)

Not accounting: what the business's own ads on TikTok cost and did, for
Analytics. Nothing posts. Made-up figures: "Silver Leaf ads" in NZD, Auckland
time, 28 October to 2 November 2026. TikTok is a canned fake in the tests; not
tried with a real account.

- **TTK1 Signing in.** An admin saves the organisation's own TikTok app (App
  ID and Secret), then signs in at TikTok, which sends the browser back to
  `/api/analytics/tiktok/callback`. The Secret and the token are stored
  encrypted. An app without Reporting ticked, one that can't read the ad
  account's details, or a sign-in that shares no ad account is refused and
  nothing is stored. Each sign-in works once, for 15 minutes, for the admin
  who started it. If another source already uses a table starting `tiktok_`,
  connecting is refused, so it can't be replaced or deleted.
- **TTK2 Choosing** one of the ad accounts TikTok lists. Another one deletes
  what's loaded and starts from the beginning.
- **TTK3 The first load.** At 9am on 1 November in Auckland (31 October in
  UTC) it asks for 1 October 2025 to 1 November 2026, in 14 questions of at
  most 30 days, TikTok's limit.
- **TTK4 A day's figures.** On 30 October "Ring video": NZD 12.34, 2,150
  impressions, 41 clicks, 3 conversions, 1,900 video views; "Gift guide":
  5.50, 800, 9, 0, and no video views sent (blank, not 0). "Paused" had
  nothing and isn't loaded. Five days cost 5 x (12.34 + 5.50) = 89.20. Spend
  of "12.345" is refused, not rounded. Deleted ads are asked for too, so what
  they cost stays.
- **TTK5 The next day** asks for 30 September to 2 November: TikTok counts a
  conversion up to 32 days later. 30 October goes from 3 conversions to 4, and
  no day is doubled (12 rows). If pages of an answer don't add up to the total
  TikTok gave, it's read again.
- **TTK6 Refusals.** TikTok answers HTTP 200 with a code. 40100 (its limit) is
  waited out, three times; after that, or for any other code, the load fails,
  says why, and the 12 rows stay as they were.
- **TTK7 Access withdrawn.** Code 40105: loading stops, the card asks to
  connect again and nightly loads skip it. Connecting again keeps the ad
  account and the days loaded.
- **TTK8 Check setup** goes through the server key, app, sign-in, permissions
  and ad account. An app with Ads Management (number 2) gets a warning:
  Tohyee doesn't need it or use it.
- **TTK9 Disconnecting** deletes the sign-in and the tables and asks TikTok to
  end the token. The saved app and the load history stay. Viewers can't.

Tests: `tests/integration/analytics-tiktok.test.ts` and
`tests/unit/analytics-tiktok.test.ts`.
