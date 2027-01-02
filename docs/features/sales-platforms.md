# Features: Sales platforms (Shopify, WooCommerce)

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Sales platform connections, stage 1: Shopify customers and products**
  (Settings › Sales platforms; SPC1-SPC10, examples not yet approved by the owner). **Not tried against a real Shopify store**: the tests use
  Shopify-shaped responses (Admin GraphQL API 2026-07) and webhooks signed
  in the tests. A general connector framework (Shopify is the first
  connector): per-organisation connections with the credentials encrypted
  with TOHYEE_SECRET_KEY, status, last sync and last error; links from the
  platform's records to contacts and items so nothing is brought in twice;
  a sync log everyone can read; a webhook address per connection that
  checks the platform's signature before anything else; and a catch-up
  sync every 15 minutes (off with TOHYEE_SALES_PLATFORM_SYNC_SCHEDULER=off)
  that pauses a store after its login is refused three times in a row. Admins connect a store
  with a Dev Dashboard app's client ID and secret (Shopify's way since
  1 Jan 2026) or an older custom app's Admin API access token and API secret
  key; only `read_customers` and `read_products` are accepted, and a token
  that can change the store is refused. Then: test the connection, choose
  customers and/or products, **Sync now**, and **Disconnect** (the contacts,
  items and log stay; the credentials, the links and Shopify's webhooks
  go). Customers become contacts marked as customers, linked to an existing
  contact with the same email (ignoring case); variants become non-stock
  items, linked to an existing item with the SKU as its code. Unclear ones
  are skipped with the reason (two contacts with the email, a contact with
  the name but another email); a same-name customer waits under
  "Customers to check". Shopify's changes are copied unless
  someone changed that value in Tohyee, which is kept and logged. Prices
  are copied only from a store in the base currency whose prices exclude
  tax. Customer and product create/update webhooks are handled once each
  (a repeated delivery does nothing) and need a public https address
  (Settings › Remote access). Stage 1 posts nothing to the ledger.
- **Sales platform connections, stage 2: Shopify orders, refunds and
  payouts** (SPC11-SPC24, not yet approved by the owner; not tried against a real store). With "Post to the
  accounts" on (Settings › Sales platforms › Posting to the accounts,
  admins; the form was added on 2 Oct 2026, before then only the API could
  set it), paid orders from the start date become approved sales orders
  and invoices with their payment into a clearing account, refunds become
  credit notes and refunds, and payouts move money from the clearing
  account to the bank with the fees. Shopify's tax rates are matched to
  tax codes; untaxed lines take the zero-rated or exempt code chosen, or
  the GST code when GST is in their price (SPC52).
  Successful sales and captures through one gateway keep their individual
  NZ dates (SPC61-SPC63). A confirmed part payment starts the invoice and
  leaves the rest owing. Each later payment on the unchanged order reduces
  the balance once. A fresh read flags earlier combined receipts spanning
  different days for review and leaves posted history intact.
  Guest checkouts go to the customer contact chosen for them, or are
  refused (SPC24). A refund still going through waits and is read again
  until it's done (SPC59). An order paid in another currency comes in at the
  shop's own amounts, which are what its payout pays, and the log says what
  was paid (SPC54, tenant migration 0343 tries the ones refused before
  again); one whose converted lines don't add up to its total is
  refused with what to enter by hand (SPC55). An order changed in the shop
  after it was invoiced (an item added, a further payment taken) is said
  in the log with its figures and what to enter, and an invoice entered by
  hand with the order's reference counts towards it; the added charge isn't
  posted without a person yet (SPC56-SPC58). Refused rather than guessed:
  test orders, stores in another currency, gift cards not set up, tips or
  duties.
- **WooCommerce orders** (WC1-WC10, tenant migration 0105; not tried against a real store): connect a store with a REST API
  key; paid orders become invoices with their payment recorded into the
  account chosen for the order's payment method (Stripe into the Stripe
  feed's account, WooPayments into a clearing account); bank-transfer
  orders are invoiced and left owing for the bank feed to match, and voided
  if cancelled unpaid; refunds become credit notes. Customers matched by
  email, lines by SKU. Surcharges and other currencies are refused. A
  refund line is matched to the order line its `_refunded_item_id` names
 .
- **Shopify checked against Admin API 2026-10**: the
  version, webhook subscriptions by `uri`, payout transactions checked
  against their payout, and a plain message when Shopify withholds
  protected customer data. Still not tried against a real store.
- **Shopify chargebacks and reserves** (SPC25-SPC31, tenant migration 0104): a payout's chargebacks go to the chargebacks
  account chosen in the settings (fees to fees), won disputes come back,
  and money Shopify holds back moves to a reserve bank account until it's
  released. Chargeback holds and anything Shopify doesn't explain are
  still refused. No summary mode: each order keeps its invoice.
- **Shopify payout deposits matched in the bank** (SPR1-SPR10, tenant migration 0219; following common practice, not yet reviewed). Each payout's settlement (gross sales, refunds, fees,
  adjustments, chargebacks, reserves, net) is kept at sync. On the bank
  reconcile screen a Shopify deposit shows its payout and a "Match
  payout" button that ties it to the posted transfer, so sales and fees
  are never posted twice. Matched by payout number, or Shopify's name
  with amount and date; never amount alone. Combined payouts, duplicate
  imports, missing setup and missing settlement data each say so. MCP:
  list_sales_platform_payout_matches (read-only). Tested with made-up
  payouts, not a real store.
- **Shopify payouts from a live store, and payment gateways** (SPC38-SPC46, tenant migration 0222; following common practice, not yet reviewed). A payout's own TRANSFER row is the payout itself, checked
  against it and never posted twice. Withdrawals (Shopify taking money
  from the bank) post as a transfer from the bank into the clearing
  account, with their fees. A payout whose accounts aren't set waits and is
  tried again. Payouts refused before this were read again once after the
  update; "Try again" on the store's Payouts line reads any not in the
  accounts again (none is posted twice). Each Shopify payment gateway
  (Afterpay, PayPal, manual bank deposit...) goes to its own account,
  chosen at a new "Payment methods" step of the setup: Shopify Payments
  always to money held by Shopify, Afterpay and PayPal to their own
  clearing accounts ("Create it for me"), manual payments left owing for
  the bank feed. A gateway not chosen makes its orders wait. Orders posted
  before stay as they are. Tested with made-up Shopify-shaped responses.
- **Store status you can trust, and a Reconnect** (SPR11-SPR15, tenant migration 0226; following common practice, not yet reviewed). A store connected again lists each payout once, and
  the clearing balance in the payout report is the ledger's. The store
  card and the AI's status show the last sync that worked apart from the
  last attempt; a store that's paused or failing is "behind"; a store that
  refuses Tohyee's login (401 or 403) says "Needs reconnecting" with a
  Reconnect button that takes new credentials for the same connection.
  Bank suggestions leave voided transactions and their reversals out
  ("Show voided" lists them), closest amount first; the AI's get_bank_line
  gives 10 by default and the Shopify payout a line looks like. Payouts
  refused for what they are are logged as skipped, with specific reason
  codes; the AI's text has no internal issue or decision numbers or
  customers' emails.
- **Shopify's read-only extras** (SPD1-SPD11, tenant migration 0214): stock levels by location (with a Shopify vs
  Tohyee difference view on Settings › Sales platforms; Tohyee's stock is
  never changed), shop stats from ShopifyQL (logged, not failed, while
  Shopify hasn't approved shop reports), discounts and the discounts used
  on each order, gift cards (last 4 characters only, never the code) and
  their transactions, and shipments and shipping charged on orders. Each
  part is on when the store gave its scopes; the page lists every scope in
  one line to copy. Nothing is posted. Analytics has a **Shopify** source
  (`shopify_*` tables) copied from Tohyee's own data, never from Shopify.
  Not tried against a real store; `read_shipping` isn't asked for (only
  carrier services need it).
- **Shopify abandoned checkouts and email sign-ups** (SPD12-SPD15, tenant migration 0323, following common practice, not yet reviewed):
  checkouts started and not finished in the last 90 days (products, total,
  discount code, whether finished later) and each customer's email
  sign-up state with lifetime orders, read with the scopes already given
  for orders and customers. In Analytics as `shopify_abandoned_checkouts`
  and `shopify_customers`, by contact ID only. Made-up data only so far.
- **Guided shop setup** (SPC32-SPC34; the defaults are "following common practice, not yet reviewed"): Settings › Sales
  platforms walks through connecting a shop one step at a time: "Which
  shop do you use?" (Shopify or WooCommerce, as big tiles), the store's
  key or app, what to bring in (Shopify), then posting: the start date,
  the accounts (filled in from the chart, with "Create it for me" and
  "Add a new account" at every account), a check page with a worked $100
  example, and turning posting on. Nothing posting-related is saved until
  the last step, a "Not saved yet" bar says so, and posting is only ever
  turned on by the person. Chargebacks, reserves and guest checkouts sit
  under More options. Settings › Email now asks how documents are sent with
  the same tiles, and hides the SMTP server details Gmail and Microsoft 365
  fill in.
- **What each part brought in**:
  each store shows Customers, Products, Orders and Payouts as off, needs
  setting up, not synced yet, up to date, partly brought in or failed,
  with counts from Tohyee's own records and grouped reasons ("12 skipped:
  no SKU") and a button to set up or see why. The sync log loads 200
  lines at a time with "Load older", and filters by part and by what
  happened.
- **Customers to check** (SPC35-SPC37): a
  Shopify or WooCommerce customer with the same name as a contact and no
  matching email isn't linked, merged or added, and the log no longer
  suggests changing anyone's email. The store's card lists them (customer
  and contact side by side). Admins choose **Same person** (after a
  confirmation: linked to that contact, whose details aren't changed;
  refused when the contact is archived or already linked to another of
  the store's customers) or **Different person** (a new contact under a
  name that tells them apart, e.g. "Alex Example (Shopify)", which they
  can change). The log and audit trail record who decided; later syncs
  treat the customer as linked, and waiting orders come in.
- **Shopify order history, free orders and payout words** (SPC47-SPC51, tenant migration 0291; following common practice, not yet
  reviewed). Shopify gives an app without `read_all_orders` only the last 60 days of orders, so a store
  remembers how far back its orders were read; when its start date is earlier, its Orders line, the AI
  diagnosis and the guided setup say which dates weren't read and that `read_all_orders` is needed. Once the
  store gives it (or the start date moves back within reach) the next sync reads every order from the start
  date again, posting nothing twice. A 0.00 order is logged once as nothing to post instead of failing at
  every sync. A store can list words that mean its payout on the bank line (its own name, say), which count
  like "Shopify" on the payouts account only. A payout's orders not in the books now say why.
- **Shopify import fixes from the first live sync** (SPC38-SPC42, follows the owner's issue report, not yet reviewed). Customers
  can come in as **only customers who have ordered** (a contact is added
  when their first order is posted; the default for new connections,
  offered on existing ones without removing contacts already brought in),
  **all customers** (test customers, tagged "test" or at example.com, are
  left out) or not kept up to date. A customer with no name is named from
  the order's billing, then shipping, address before their email. Names
  are kept as typed (only spaces tidied). A clash on a single first name,
  or an email as the name, isn't treated as maybe the same person: the
  buyer gets their own contact ("Kiri (kiri@…)") and the order posts;
  full-name clashes still wait under "Customers to check", and customers
  left waiting under the old rule are looked at again at the next sync.
  A variant without a SKU comes in as an item coded from its Shopify ID
  (e.g. SHOPIFY-44012345), linked by that ID, and takes a SKU added later
  as its code; the setup warns when many variants have none. Orders are
  posted oldest first, so a first sync numbers invoices in date order.
