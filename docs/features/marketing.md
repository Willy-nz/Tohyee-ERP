# Features: Marketing

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Marketing** (its own app at `/marketing`, off until an admin turns it on in
  Settings › Modules; MKT1-MKT18, tenant migrations 0364, 0367 and 0368, not yet reviewed):
  plan campaigns, make ads, see them on a calendar, and see views and what ads
  cost. Viewers can look; bookkeepers and up can change things.
  - **Home** starts with a greeting, the next 3 things, your work clock and who to
    reply to, then goals and sales, then posts and ads to put up today, to check,
    and to finish (MKT21). What's empty isn't shown.
  - **Goals** (MKT29, MKT30, migration 0370): counted by steps done, a number you
    update, this month's sales, Instagram or Facebook followers, or people
    contacted in a CRM campaign (the CRM has no tags). Each shows how far along it
    is with a mark for an even pace. Reorder, park for later or finish them.
    "Not now" on a step is remembered by that browser only, for the day.
  - **Focus timer** (MKT31): 15, 25 or 50 minutes on one step, on home. It keeps
    time if the tab sleeps or reloads, and shows in the tab's title while home is
    open. Its sound is off until turned on; after a reload a browser may not
    play it until the page is tapped.
  - **Work clock** (MKT32): start and stop, this week against a weekly limit, and the
    average of the last 4 weeks. Each person sees only their own. It isn't
    payroll: nothing goes to pay runs or timesheets.
  - **Money** (MKT33, MKT34): this month's sales against a goal, money in, out and kept,
    from the profit and loss, for the people who can see that report; and
    subscriptions, with ones found in the bank to say yes or no to.
  - **Who to reply to** (MKT35): up to 5 Instagram and Facebook conversations
    waiting on an answer. There's no way to mark one done without answering it,
    and email isn't included.
  - **Look** (MKT35): three colours for Marketing, in Your brand.
  - **Your brand:** sections an AI reads before it makes anything (my story, how
    I sound, words I use, never say, facts and prices, on now, captions I like,
    anything else) and a switch for no hyphenated words (MKT22). Each saves by
    itself. New ads start in the organisation's colour.
  - **Caption checks** (MKT22): beside a post's caption, without an AI: long
    dashes, hyphenated words, words on the never say list, "it's not just this,
    it's that", a phrase another recent post also uses, too long, and common AI
    wording. Suggestions only. The AI's first draft can be shown beside the
    caption with the changed words marked.
  - **Campaigns** are the CRM's own campaigns with a plan beside them (goal,
    who it's for, what it says), so there's one list in both apps. Ticking the
    paid campaigns on Meta, Google or TikTok that are part of one shows its spend
    against its budget.
  - **Ads:** words, a picture, a layout, a colour and a shape (square, tall,
    story, wide, or words only for a search ad), drawn as they'll look.
    Download the picture and copy the words. An ad can be marked ready only
    when it has what it needs: a search ad takes several headlines and
    descriptions, as Google asks. Make another like it copies one, picture and
    all.
  - **Video:** choose a clip from the linked BooBooHome's Work folder, play it
    with the caption beside it, see roughly where Instagram and the like put
    their buttons, and download the original. The clip stays in BooBooHome:
    Tohyee keeps only which one it is. What plays depends on the browser. No
    video editing here, but the person's own AI can put one it edited elsewhere on
    an ad or post, to preview and check (MKT28).
  - **Finding ads:** search names, headlines, captions and campaigns, filter by channel,
    campaign or AI review, and switch between the stage board and a gallery.
    The editor shows a caption count and keeps duplicate/delete in More actions.
  - **Calendar:** reels, carousels, photos, stories, emails and ads together,
    by month, week or in a list (a phone starts with the list). Each kind has its
    own colour and picture, and can be hidden. Drag one to another day, or use
    Move without a mouse. The list has search and reaches what has no day (MKT19).
  - **Posts:** one page for each, with copying the caption, saving the video and
    marking it posted at the top on a phone. It has the hook, caption, slides,
    what's still to film, a clip from BooBooHome, notes, campaign and day, and
    one tap changes its status (MKT20). The person puts it up themselves.
  - **What posts are for** (MKT36, MKT37, tenant migration 0370): each has a job
    (awareness, community or conversion), and can be marked social proof or a trial
    reel. The week view counts them, says in a line when a week leans one way, and
    shows how many of the weekly target are planned.
  - **Pictures on the calendar** (MKT38): the week shows each post's picture from
    BooBooHome, when it's linked. The month shows each day's main post and "+2" for the
    rest, or everything.
  - **Board** (MKT39): posts by how far along they are, with what's still to film. Drag
    one, or use its arrows.
  - **Use it again** (MKT40, MKT41): from a post, make linked drafts for other places,
    plan another go in 3, 6, 12 or 18 months, ask an AI for 3 more like it, or try up
    to 4 other hooks as trial reels and compare their views. Views show only for
    trials matched to their Instagram posts.
  - **Ideas** (MKT25, MKT26): hooks, customers' own words and saved posts, each
    with search, categories, tags and a way to hide used ones. "Use this" starts
    a post. A customer's words are kept as they said them, with whether they can
    be shared; a saved post gives a post only your own version. Bring in a list
    by pasting it or choosing a CSV, tab-separated, Markdown or JSON file. An AI
    can list, add and change ideas, but not a customer's words. Saved posts have
    no picture, only a link.
  - **What's working:** each ad judged against the organisation's own others,
    and the posts worth paying to boost. Suggestions only.
  - **Has it gone up?** (MKT24) After Instagram loads in Analytics, or when a
    card is opened, Tohyee finds the Instagram post a reel, carousel or photo
    became, from its caption and day (posts of the last 180 days). When it's
    sure, it marks the card posted; when it isn't, it asks, on the card and on
    Marketing's home page. The post's link can be pasted instead. A match can be
    undone. Stories and emails are marked posted by a person.
  - **How it did:** reach, views, likes, comments, saves and shares, against the
    usual for that kind of post.
  - **Boosted or not** (MKT27): posts used in an ad on the ad account chosen in
    Analytics are marked Boosted, with what the ads cost and did beside the
    post's own figures. They're left out of what's usual and what to boost.
    Views and What's working can show either kind. Instagram only: boosted
    Facebook posts aren't marked. Not tried with a real Meta account.
  - **Make with AI:** writes a request for the person's own AI: make ads, plan
    a campaign with them, or say what to change. It opens a new Claude chat with
    the request in it, in the browser or the Claude app, for the person to send,
    or is copied for another AI. It starts from
    `get_marketing_overview`, and can plan several ads at once, copy one, look
    at pictures and discard its own. A person checks them, and only a person
    marks one ready.
  - **Make it** on a post does the same for one card: write it, give 3 hooks, or
    shorten it. The AI can also plan several posts, and compare its first drafts
    with what the person ended up with to suggest new brand rules (MKT23).
  - **Views** come from what Analytics has already loaded (Facebook, Instagram,
    YouTube, Google Ads, TikTok ads and Google Analytics). YouTube ads are
    bought through Google Ads, so they show there, marked "Video (YouTube)".
  - Not built: putting ads up or boosting from Tohyee, more than one picture in
    an ad, video editing, views of the organisation's own unpaid TikTok videos (TikTok
    gives that to few apps), and matching one ad to its own figures (only
    campaigns are matched).
