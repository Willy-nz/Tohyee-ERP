# Features: AI connections

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **AI: connect your own AI** (core migration 0005). The
  AI page (`/operations/ai`) lets each member make personal access keys for
  the organisation (shown once, stored hashed, at most 10, revocable), each
  with a level: **Look only** (the default), **Make drafts** (also add and
  edit contacts, make and edit draft invoices, bills and journals, add files
  to the bills inbox and make draft bills from them) or
  **Make and post** (also approve invoices and bills, post draft journals
  and record payments) or **Full access** (Owners only, after ticking a warning: also reconcile bank statement lines, up to 100 a call, and make and edit bank rules; examples AIB1-AIB8). The level is
  capped by the person's role (a viewer's key only looks; a Full access key
  whose owner is no longer an Owner works as Make and post). Any key can
  read bank accounts, statement lines with Tohyee's suggestions, bank rules
  and a reconciliation summary. It shows how to connect Claude Desktop (through
  `mcp-remote`), Claude.ai or ChatGPT custom connectors, or any MCP client
  to `/api/mcp`. The AI can look up the organisation's settings, chart of
  accounts, profit and loss, balance sheet, trial balance, aged receivables
  and payables, invoices, bills, contacts, account transactions, draft
  journals, the GST return for a period and the bills inbox (reading each
  file, BI4), in a read-only database
  transaction; writing tools use the same services as the screens, as the
  key's owner, and the history shows "<person> via AI key <name>". It
  **never deletes**: nothing at any level deletes, voids, archives, rolls
  back or refunds anything, except that a Full access key can undo its own
  bank reconciliation within 24 hours, reversing what it posted for the line
  on the line's date (AIB7), and can unreconcile anyone's bank lines after a
  preview, posting and voiding nothing (unmatch_bank_lines). bulk_reconcile works as a durable batch: each action's outcome is
  kept, get_bank_batch reads it after a lost answer, and resume_bank_batch
  carries on after a rate limit or restart without doing anything twice
 . A "Make drafts" key can propose bank coding for a person to
  review (propose_bank_coding); nothing posts until they approve. Full access also makes, edits and approves
  credit notes, quotes, sales and purchase orders and repeating invoices and
  bills, applies credit and records refunds, approves and pays expense
  claims, adds and edits items, accounts, tracking, budgets, fixed assets and
  fixed asset types (create_fixed_asset_type, update_fixed_asset_type), sets
  an asset's tax details and Investment Boost with register_fixed_asset and
  update_fixed_asset (the Income tax page's checks; owners and admins only,
  shown as taxDetails on get_fixed_asset and list_fixed_assets), and runs
  depreciation (AIF1-AIF9); anything an approval rule
  covers still waits for a person. Payroll isn't included. A key stops working
  when it's revoked, its owner leaves the organisation or their login is
  turned off. Not yet tried against each AI app. When what a connection
  may use changes (its level, its owner's role, a new release), the AI app
  is told on its next request (`notifications/tools/list_changed`) and
  get_organisation says the tool list is out of date until the app fetches
  it again; calls are always checked against the level now. An app that ignores this needs its tools refreshed or the
  connection reconnected. Only the tools for modules the organisation has
  on are offered: farm tools need Farming,
  livestock tools Livestock, tracking tools Advanced reporting, and the
  rest of the books Accounting; turning a module on or off changes the
  tool list and the app is told. get_organisation's `toolGroups` says which
  groups are hidden and why, and a call to a hidden tool is refused with
  the reason.
- **AI: Analytics reports** (examples AIA1-AIA9, tenant migration 0230). A connected AI lists the Analytics
  tables the person can use (books, CRM, Shopify, Google Analytics, Search
  Console, Meta, files, databases, prepared tables) with their fields and
  saved values (list_analytics_tables), asks one a question as a tile does
  (run_analytics_query), and reads reports with their figures
  (list_analytics_dashboards, get_analytics_dashboard). With Make drafts it
  makes reports (create_analytics_dashboard) and adds, changes and reorders
  tiles (update_analytics_dashboard), with the editor's chart kinds,
  values, filters, dates and formats. Every tile it adds or changes is run
  first; a broken one is refused with the reason and nothing is saved. It
  can't delete a report, take a tile off, share it or touch sources,
  folders, slicers, pages or images. Owners' and admins' AI can also
  refresh a report's sources or named tables (refresh_analytics_sources),
  through the same loads as Refresh now, changing no connection or
  schedule; get_analytics_dashboard shows each source's freshness.
  Offered only while Analytics is on;
  farm tables need every farm. Every report now has **History** (bookkeepers
  and up): each saved version, who saved it, whether it was through an AI,
  and what changed, with "Put this version back". Tested with made-up
  sales; not yet tried with a real AI app.
- **AI: lossless line edits and paged lists**. Reading a document over MCP (get_invoice, get_bill, get_quote,
  get_sales_order, get_purchase_order, the credit notes and repeating
  templates) gives each line a lineId and its item, unit, tracking, custom
  fields and any order link. The edit tools keep a saved line by its lineId
  and change only the fields sent (null clears one; for tracking and custom
  fields, one category or field at a time). A line without a lineId is new;
  a saved line comes off only when named in removeLineIds. An edit that
  leaves out a saved line is refused with nothing changed, saying what the
  line carries. Header-only edits keep the lines as before. Lists
  (invoices, bills, quotes, sales and purchase orders, credit notes,
  overpayments, items, fixed assets, expense claims, contacts, accounts,
  draft journals and the bills inbox) take a cursor and return nextCursor,
  null on the last page; `more` is true only when there is a next page.
  Quotes, sales and purchase orders now give up to 200 a page, as the tools
  said. Tested with made-up documents only.
- **AI: the same shapes everywhere**. Every list tool (list_* and account_transactions) takes
  `cursor` and `limit` and returns `more` and `nextCursor`; list_bank_lines'
  `offset` and list_sales_platform_log's `beforeId` still work for now as
  other names for `cursor`. account_transactions pages its lines (the
  totals still cover them all). list_accounts gives each account's id and
  code, and the tools that ask for one account (account_transactions,
  list_bank_lines, list_mixed_use_lines, the bank coding proposals) take
  accountId or accountCode; a bank tool given another kind of account says
  it isn't a bank or card account instead of answering with nothing.
  profit_and_loss (one column, compared or split by tracking),
  budget_vs_actual and run_custom_report all answer with `columns` and
  `rows`, with the profit and loss screen's labels (Trading income ...
  Operating expenses); the budget vs actual screen now uses the same
  labels. Every `...At` time in an answer is ISO 8601 in UTC. The payout
  matches give a note that's the same on every payout once, in `notes`.
  list_mixed_use_lines with no account lists every bank and card account
  with how it's used.
- **AI: sales platform diagnostics and the connection's access** (532 part 3). get_organisation now says what the
  key or app connection may do now (Look only, Make drafts, Make and post or
  Full access, capped by the person's role), matching the server's
  instructions. Two Look only tools: get_sales_platform_status (per store:
  what syncs, posting and its start date, missing settings, Shopify scopes
  given against needed, links made, records not brought in by reason such
  as a missing SKU, and how fresh the last sync is) and
  list_sales_platform_log (the sync log, paged and filtered by action,
  record kind, outcome or record, with a reason on each skip or failure).
  They only read and never show credentials, tokens or webhook addresses.
  Tested on made-up stores and log lines, not a real Shopify store.
- **AI apps connect by signing in** (core migration 0018). Claude.ai, ChatGPT and other cloud AI connect by pasting
  one address (the MCP address on the remote access address) and signing in
  to Tohyee (password with two-step, or Google), as the MCP authorisation
  specification expects (OAuth 2.1), instead of pasting a key. A consent
  screen shows the app's name (with a warning that any app can claim any
  name), the address it sends you back to, and lets the person choose the
  organisation and level (the role ceiling applies; Full access for Owners
  only, after ticking the warning). A connection is listed on the AI page
  (name, where it sends you back to, level, connected, last used) and can be
  disconnected; its actions show in history as the person "via AI app
  <name>". It ends when disconnected, when the person is removed or their
  login is turned off, when their password or two-step is reset, or after 60
  days unused. Owner-private mail stays off for a connection unless the
  Owner turns it on in My mail (Look only only). Only through https remote
  access; with it off the page says so and keys still work. Keys stay for
  Claude Desktop and other apps that need them. The AI page now leads with
  "Connect your AI", then Connected apps and Keys; the Claude Desktop
  setup, headers and protocol, and the "what it can do" list fold away.
  Built from the specification and the AI services' published docs; **not
  yet tried with real Claude.ai or ChatGPT**.
- **One AI app sign-in for several organisations** (core migration 0032).
  People set an AI app up once: Claude.ai won't add the same address twice,
  so a second organisation couldn't be connected before. The consent screen
  now ticks the organisations the app may use, each at its own level (the
  same checks as before for each). In each chat the app chooses one with
  `use_organisation` (`list_organisations` lists them); every other tool
  works on that organisation's books at its level until it switches, and
  each answer ends with which organisation it was for. Until it has chosen,
  nothing else works, so a new chat or a server restart never carries on in
  the wrong books (the owner's choices, 2 Dec 2026: switch per chat, tick at
  sign-in and add later, must pick first). An organisation's AI page offers
  "Add these books to an app you've connected" for the person's other
  sign-ins, at a level they choose, without reconnecting; Disconnect there
  takes just that organisation out. A sign-in with one organisation works
  exactly as before (no switching tools). Signing the app out, or a reused
  refresh token, ends it in every organisation. **Not yet tried with real
  Claude.ai**: it needs the app to send its MCP session id back, as the
  specification says it must.
- **AI agent accounts** (core migration 0033; examples AGT1-AGT14; issue
  #222). An AI no longer works as the person who connected it. Each key and
  each AI app sign-in works as an agent account of its own that belongs to
  that person: its own name ("Claude (AI agent of Wiremu Kelly)") and
  address-shaped label (the person's address with "+claude"), no way to sign
  in, and nothing emailed to it. It's a member of the organisation with its
  own role (People and roles shows "AI agent"), never working above its
  person's role, and what it does is in history under its own name. The AI
  page lists "Agent accounts" (rename, pause and turn on, or security lockdown
  which permanently revokes its credentials in every organisation), keys and the sign-in screen
  choose which agent account ("Works as"), and anything made before still
  works as the person until "Give it its own account" is pressed. Their
  private mail (with the scope) and their farms follow the person; where
  nobody approves their own work, the two count as one. **Not yet tried
  with real Claude.ai or ChatGPT.**
