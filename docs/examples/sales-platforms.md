# Worked examples: Sales platforms (Shopify, WooCommerce)

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

"The next sales platform" is part of "The remaining add-on stages, 8 Oct
2026", whose introduction (when the owner approved it, and the set-up) is in
[projects.md](projects.md).

Tests for some of these examples (the rest are named beside each example):

- `tests/integration/sales-platforms.test.ts` (SPC1-SPC10)
- `tests/integration/sales-platform-orders.test.ts` (SPC11-SPC23, not yet
  approved)
- `tests/unit/sales-platforms.test.ts`: the webhook signature check, Shopify
  record shapes and which value is kept (SPC2, SPC3, SPC5, SPC6, SPC8)
- `tests/unit/sales-platforms-screen.test.ts`: the sync log on the settings
  screen (SPC10)
- `tests/unit/sales-platform-orders.test.ts`: Shopify orders, refunds and
  payouts worked out into Tohyee lines (SPC11-SPC17)

## Sales platform connections (examples not yet approved by the owner)

The owner sells through Shopify and asked (1 Oct 2026) for Tohyee to connect to
sales platforms: Shopify first, then WooCommerce, Square and Stripe. The
plan is Shopify order → sales order → invoice, but sales orders are being
built separately, so **this first stage brings in only customers and
products, and posts nothing to the ledger**. The connector framework
(connections, the record links, the sync log, webhooks and the catch-up
sync) is shared, so other platforms can be added as more connectors.

The IDs are **SPC1-SPC10**: the brief suggested SP1, SP2..., but SP1-SP8
are already the supplier payment examples.

**This hasn't been tried against a real Shopify store.** The tests use
recorded Shopify-shaped responses and webhooks signed in the tests, like the
mail sync's.

What Shopify says (shopify.dev and help.shopify.com can't be opened from the
sandbox these were written in; the rules below come from Shopify's own
open-source app library,
[Shopify/shopify-app-js](https://github.com/Shopify/shopify-app-js), and
web searches of Shopify's pages, so check them against the pages linked):

- **Access**: a store owner makes a custom app and gives it an Admin API
  access token
  ([custom apps](https://help.shopify.com/en/manual/apps/app-types/custom-apps)).
  Shopify stopped new custom apps being made in the store admin from
  1 January 2026; ones made before then keep their access token (it starts
  `shpat_`) and API secret key. New custom apps are made in Shopify's Dev
  Dashboard, which gives a **client ID and client secret**; the app then
  asks the store for an access token itself (the
  [client credentials grant](https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens/client-credentials-grant),
  which lasts about 24 hours and only works when the app and store belong
  to the same organisation). Tohyee accepts either: an access token with
  the app's API secret key, or a client ID and secret.
- **API**: the Admin GraphQL API, version **2026-07**
  ([Admin GraphQL API](https://shopify.dev/docs/api/admin-graphql/2026-07)),
  at `https://{store}.myshopify.com/admin/api/2026-07/graphql.json` with the
  `X-Shopify-Access-Token` header. Customer `email` and `phone` are
  deprecated in this version, so Tohyee reads `defaultEmailAddress` and
  `defaultPhoneNumber`.
- **Scopes** (read-only only): `read_customers` and `read_products`
  ([access scopes](https://shopify.dev/docs/api/usage/access-scopes)). Tohyee
  never asks for a write scope and never changes anything in the store.
- **Webhooks**: Shopify signs each delivery with the app's secret (the API
  secret key, or the client secret): the `X-Shopify-Hmac-SHA256` header is
  the base64 HMAC-SHA256 of the raw body
  ([verifying webhooks](https://shopify.dev/docs/apps/build/webhooks/subscribe/https)).
  Each delivery has an `X-Shopify-Webhook-Id`, which is the same if Shopify
  sends it again. Webhooks set up by hand in the store's notification
  settings are signed with a different key, so Tohyee subscribes itself
  (`webhookSubscriptionCreate`), and only when the server has a public
  https address (Settings › Remote access). Without one, the catch-up sync
  still runs every 15 minutes.

The rules (our choice where Shopify and the owner are silent):

- An admin connects a store with its address (`name.myshopify.com`) and
  either an access token and API secret key, or a client ID and secret.
  Tohyee checks them by reading the shop's name, currency and whether its
  prices include tax before saving anything; then they're stored encrypted
  with TOHYEE_SECRET_KEY (without it, connecting is refused) and never shown
  again. A store can only be connected once at a time.
- The admin chooses what to sync: **customers** (into contacts, as
  customers) and **products** (each variant into an item). Each Tohyee
  record linked to a Shopify record is remembered, so nothing is brought in
  twice.
- **Matching**: a Shopify customer links to the one active contact with
  the same email (ignoring case). A variant links to the item whose code is
  the variant's SKU (ignoring case). Anything else that isn't clear is
  skipped and logged, never guessed: no email match and a contact with the
  same name already exists (an admin then checks, SPC35-SPC37); more than one contact with that email; a
  record already linked to another Shopify record; a SKU that can't be an
  item code; an archived contact or item. (A variant with no SKU is added by its Shopify ID since, SPC38; a single first name clashing with a contact gets its own contact since, SPC40.)
  Otherwise a new contact (a customer) or a new **non-stock** item is
  added. A new item's name is the product's title, followed by " - " and
  the variant's title unless Shopify calls it "Default Title".
- **What's copied**: a contact's name, email and phone; an item's name and
  sale price. The **sale price is only copied when the store's currency is
  the organisation's base currency and its prices exclude tax**, because
  Tohyee's item prices exclude GST; otherwise it's logged as not copied
  (see the questions below). Addresses, countries and stock levels aren't
  copied. An item's code isn't changed after it's linked.
- **Never overwriting what someone changed**: Tohyee remembers the value
  Shopify last had for each copied field. When Shopify changes a field and
  Tohyee still has the value Shopify last had, Tohyee's is updated; when
  someone changed it in Tohyee, Tohyee's is kept and the log says so. When
  a record is first linked, blank Tohyee fields are filled and different
  ones kept (and logged).
- **Webhooks** (customer and product create and update) are checked
  against the connection's secret before anything is read from them; a
  delivery that fails the check is refused (401) and nothing is stored or
  logged. A delivery already received (same webhook ID) is acknowledged
  and does nothing. A change older than the last one seen is ignored.
- **The sync log** lists, newest first, what each sync and webhook did:
  created, linked, updated, kept Tohyee's value, skipped (with why) and
  errors. Syncs run every 15 minutes (off with
  TOHYEE_SALES_PLATFORM_SYNC_SCHEDULER=off) or on **Sync now**; each fetches
  what changed since the last one. A failed sync records its error and is
  tried again next time; three failures in a row of the store refusing the
  login pause the connection until an admin syncs it successfully (other
  failures keep being tried, SPF10).
- **Disconnecting** removes the credentials, the cached access token and
  the links between Shopify and Tohyee records, and unsubscribes the
  webhooks it can. Contacts and items brought in stay, and so does the
  sync log. Connecting the same store again matches by email and SKU again.
- Admins (and owners) connect, test, change what's synced, sync now and
  disconnect; everyone in the organisation (viewers up) can see the
  connections and the sync log. Nothing here touches the ledger.

Setup: base currency NZD. Active contact **Aroha Ngata**
(aroha@manukavets.nz, a customer, no phone) and **Kiri Walker** (no email).
Item **CANDLE-L** "Large soy candle", non-stock, sale price **20.00**.
Shopify store glenmore.myshopify.com, "Glenmore", NZD, prices exclude tax.

- **SPC1** Connecting checks the credentials (the shop's name, Glenmore,
  is read back) and stores the access token and secret encrypted; the
  connection shows the store, its currency, "prices exclude tax" and what's
  synced, never the secrets. Wrong credentials (Shopify says 401) are
  refused and nothing is stored; without TOHYEE_SECRET_KEY connecting is
  refused; connecting glenmore.myshopify.com a second time is refused.
  If the store refuses one of the four webhooks (PRODUCTS_CREATE), the two
  already made are removed again, the connection is still connected with a
  note saying why webhooks aren't on, and testing the connection later sets
  up all four once (testing again doesn't add more).
- **SPC2** Customers sync: Shopify customer 1001 "Aroha Ngata",
  AROHA@manukavets.nz, +64 21 555 0101 links to the existing contact Aroha
  Ngata (email ignoring case) and fills her blank phone; 1002 "Tama Rewi",
  tama@example.co.nz, adds a new customer contact Tama Rewi; 1003 "Kiri
  Walker" with no email is skipped (there's already a Kiri Walker and
  nothing to match them by). The log has linked, updated (phone), created
  and skipped lines.
- **SPC3** Products sync: product "Large candle" with one variant
  (Default Title, SKU candle-l, 20.00) links to CANDLE-L and keeps its name
  "Large soy candle" (logged as kept); product "Wax melts" with variants
  Vanilla (SKU MELT-VAN, 8.50) and Lavender (no SKU) adds non-stock item
  MELT-VAN "Wax melts - Vanilla" at **8.50** and skips Lavender (no SKU).
- **SPC4** Syncing again with nothing changed in Shopify changes nothing
  and adds nothing: no new contacts, items or log lines.
- **SPC5** Changes on both sides: someone renames Tama Rewi in Tohyee to
  "Tama Rewi (wholesale)". Shopify then changes Tama's last name to
  "Rewi-Smith" and phone to +64 22 555 0102, and Large candle's price to
  22.00. The next sync updates Tama's phone and CANDLE-L's sale price to
  **22.00**, and keeps "Tama Rewi (wholesale)", logging that Tohyee's name
  was kept because it was changed in Tohyee.
- **SPC6** A store whose prices include tax: MELT-VAN is added with **no
  sale price** and the log says the price wasn't copied because Shopify's
  prices include tax. The same for a store in AUD.
- **SPC7** Webhooks: a `customers/create` webhook for customer 1004 "Mere
  Tane", signed with the connection's secret, adds the contact; the same
  delivery again (same webhook ID) is acknowledged and does nothing; a
  `products/update` webhook for "Wax melts" with Vanilla at 9.00 updates
  MELT-VAN's price to **9.00**. A webhook whose change is older than the
  last one seen for that record changes nothing.
- **SPC8** A bad signature is refused: a webhook signed with another
  secret, one whose body was changed after signing, one with no signature,
  one for another store's domain and one to an unknown connection address
  are all refused with 401, and no contact is added and nothing is logged.
- **SPC9** Disconnecting keeps records: Aroha, Tama, Mere, CANDLE-L and
  MELT-VAN stay as they are, the credentials and links are gone, the log is
  kept with a "disconnected" line, and the old webhook address refuses
  deliveries. Connecting the store again and syncing links Aroha and
  CANDLE-L again by email and SKU, without adding duplicates.
- **SPC10** Roles: a viewer sees the connection and its sync log, but
  connecting, testing, changing what's synced, syncing now and
  disconnecting are refused (403); an admin can do them all. Nothing is
  posted to the ledger by any of this (no journals before or after).

### Stage 2: Shopify orders into the accounts (examples not yet approved by the owner)

The owner answered the stage 1 questions on 1 Oct 2026: orders reach the accounts **per order**, as
ERP software's Shopify connectors do; tax comes from Shopify's own tax lines;
tracked products become stock items; the customer's country comes across.
**None of this has been tried against a real Shopify store**: the tests use
recorded Shopify-shaped responses and webhooks signed in the tests.

What Shopify says (read on shopify.dev and help.shopify.com, Admin GraphQL
API version 2026-07, 1 Oct 2026; checked again against **2026-10** on
20 Oct 2026: the version is now 2026-10, webhooks are
subscribed with `uri` instead of the deprecated `callbackUrl`, payout
transactions are also checked against their `associatedPayout`, and a
sync stops with what to turn on when Shopify withholds protected customer
data; nothing else Tohyee reads changed):

- **Connecting a Dev Dashboard app**: the client ID and secret are
  exchanged for a token by `POST https://{shop}.myshopify.com/admin/oauth/access_token`
  with a form-encoded body `grant_type=client_credentials`, `client_id`,
  `client_secret`; the answer has `access_token`, `scope` and `expires_in`
  ("Always 86399 (24 hours)"). It only works when the app and store are in
  the same Shopify organisation; otherwise Shopify answers
  `shop_not_permitted` ("Client credentials cannot be performed on this
  shop"), and a store outside the organisation needs the authorization code
  grant
  ([client credentials grant](https://shopify.dev/docs/apps/build/authentication-authorization/client-credentials-grant)).
- **Scopes** ([access scopes](https://shopify.dev/docs/api/usage/access-scopes)):
  `read_orders` (orders, their transactions and refunds; only the last 60
  days of orders without `read_all_orders`, which Shopify must approve),
  `read_shopify_payments_payouts` (payouts and balance transactions) and
  `read_shopify_payments_accounts` (the Shopify Payments account the payouts
  hang off). `read_products` also covers whether a variant's inventory is
  tracked (`InventoryItem.tracked`). All read-only.
- **Orders** ([Order](https://shopify.dev/docs/api/admin-graphql/2026-07/objects/Order)):
  `taxesIncluded` — "When `true`, the subtotal and line item prices include
  tax amounts"; `totalPriceSet` is the total "before returns ... This
  includes taxes and discounts"; `customer` is null for a guest checkout;
  `test` marks test orders; `cancelledAt`; `displayFinancialStatus` (PAID,
  PARTIALLY_PAID, PENDING, AUTHORIZED, PARTIALLY_REFUNDED, REFUNDED,
  VOIDED, EXPIRED); `transactions` (kind SALE, CAPTURE, AUTHORIZATION,
  REFUND...; status SUCCESS...).
- **Lines** ([LineItem](https://shopify.dev/docs/api/admin-graphql/2026-07/objects/LineItem)):
  `originalTotalSet` "doesn't include discounts"; `discountAllocations` are
  all the discounts allocated to the line (order-level ones too), so a
  line's amount is its original total less its allocations; `taxLines`
  (title, rate, `priceSet`); `taxable`; `isGiftCard`.
  **Shipping** ([ShippingLine](https://shopify.dev/docs/api/admin-graphql/2026-07/objects/ShippingLine)):
  `discountedPriceSet` is "the shipping price after applying discounts. If
  the parent order.taxesIncluded field is true, then this price includes
  taxes", including cart-level discounts like free shipping; its own
  `taxLines`; `isRemoved`.
- **Refunds** ([Refund](https://shopify.dev/docs/api/admin-graphql/2026-07/objects/Refund),
  [RefundLineItem](https://shopify.dev/docs/api/admin-graphql/2026-07/objects/RefundLineItem)):
  each refunded line has `quantity`, `restocked`, `subtotalSet` and
  `totalTaxSet`; refunded shipping has `subtotalAmountSet` and
  `taxAmountSet`; `orderAdjustments`; and the refund's `transactions` are
  the money returned. Shopify's page doesn't say whether a refund line's
  subtotal includes tax on a taxes-included order; Tohyee takes it the same
  way as the order's line prices and checks the result against the money
  refunded (see below).
- **Payouts** ([ShopifyPaymentsPayout](https://shopify.dev/docs/api/admin-graphql/2026-07/objects/ShopifyPaymentsPayout),
  [ShopifyPaymentsBalanceTransaction](https://shopify.dev/docs/api/admin-graphql/2026-07/objects/ShopifyPaymentsBalanceTransaction)):
  `shopifyPaymentsAccount.payouts` (status PAID, SCHEDULED, CANCELED, FAILED;
  `issuedAt`; `net`; `transactionType` DEPOSIT or WITHDRAWAL) and
  `shopifyPaymentsAccount.balanceTransactions(query: "payments_transfer_id:…")`
  (type CHARGE, REFUND, ADJUSTMENT, CHARGEBACK…, each with `amount`, `fee`
  and `net`). Shopify Payments takes its fees out of each transaction
  before paying out
  ([payout fees](https://help.shopify.com/en/manual/payments/shopify-payments/payouts/pay-periods-and-fees)),
  and adds tax to them only for businesses in Switzerland, the European
  Union, Australia or Singapore (same page), so a New Zealand store's fees
  carry **no GST**.
- **Webhooks** ([WebhookSubscriptionTopic](https://shopify.dev/docs/api/admin-graphql/2026-07/enums/WebhookSubscriptionTopic)):
  `ORDERS_CREATE`, `ORDERS_UPDATED`, `ORDERS_PAID`, `ORDERS_CANCELLED` and
  `REFUNDS_CREATE` (needing `read_orders`). There's no payout topic, so
  payouts come with the catch-up sync.

What ERP software does (ERP software Connector for Shopify):
orders come in as sales orders, billed as cash sales left in undeposited
funds; the **Shopify Payout Report sync** then a deposit of the cash sales and refunds, less Shopify's fees, with variances to a chosen
account
(Shopify Payout Report Sync).
Tohyee has no undeposited funds account, so the "Shopify clearing" bank
account plays that part (like the usual Shopify clearing account), and the
deposit is a transfer to the bank plus the fees. ERP software maps discounts to
a discount item; Tohyee's invoices have no negative lines, so each line
carries Shopify's discount allocation instead (the amounts are the same).

The rules (our choice where Shopify, ERP software and the owner are silent):

- **Connecting**: the admin gives either an existing admin-app access token
  and API secret key (as in stage 1) or a Dev Dashboard app's client ID and
  secret. Tokens from the client ID and secret are asked for again 5
  minutes before they expire, stored encrypted with TOHYEE_SECRET_KEY and
  never shown or logged. `shop_not_permitted` is refused with: "This app
  and store aren't in the same Shopify organisation. Tohyee can only
  connect a store with a Dev Dashboard app from the store's own
  organisation (connecting someone else's store needs Shopify's
  authorization code grant, which Tohyee doesn't do yet)."
- **Settings** (admins): **Post to accounts** (off to start with; nothing is
  fetched or posted while it's off), a **start date** (only orders
  processed on or after it, and payouts issued on or after it, come in),
  the **clearing account** (a bank account; set-up can add one called
  "Shopify clearing"), the **bank account payouts arrive in**, the **fees
  account** (an expense account, e.g. 6020 Bank fees), the **sales account**
  and **shipping account** (revenue accounts, for lines whose item has no
  income account and for shipping), the **tax code for each Shopify tax
  rate** (e.g. 15% → GST) and the **code for untaxed sales** (zero-rated or
  exempt, e.g. ZERO). Turning posting on needs the clearing, payout, fees,
  sales and shipping accounts, a start date, and `read_orders` granted to
  the app.
- **Orders**: each Shopify order processed on or after the start date
  becomes an **approved sales order** for the linked customer (stage 1's
  customer sync runs for it first), reference the order's name ("#1001"),
  dated the day it was processed in New Zealand time. It's remembered by
  the store and order ID, kept after disconnecting, so a webhook sent again,
  an overlapping sync or connecting the store again never makes a second.
  **Paid** orders (PAID, PARTIALLY_REFUNDED or REFUNDED) and orders with
  a confirmed part payment (SPC61) are invoiced in full on the first
  collection. Each successful sale or capture goes into the clearing
  account on its own day (SPC62).
  Orders **cancelled before payment** cancel the sales order.
- **Lines**: each order line's amount is Shopify's original total less its
  discount allocations; quantity × unit price must give that amount
  exactly, so when it doesn't divide (22.00 for 3) it's two lines (2 ×
  7.33 and 1 × 7.34). Each non-removed shipping line is a line "Shipping:
  {title}" at its discounted price to the shipping account. A line whose
  variant is linked to an item carries the item (so stock items move
  stock) and goes to the item's income account, else the sales account.
- **Tax**: an organisation with a GST number in Settings is GST registered
  (as on its tax invoices, PD2-PD7). Registered: the amounts are tax
  inclusive when Shopify's `taxesIncluded` is true, else exclusive; a line
  with a Shopify tax line takes the Tohyee code mapped to that rate (whose
  rate must be the same); a line with none takes the export tax code when
  Foreign trade is on and the customer is overseas (EX3, EX4), else the
  untaxed code. Tohyee works GST out per line, as always; when a line's GST
  differs from Shopify's tax line (by rounding), the sync log says so with
  both amounts. **Not registered**: the amounts have no tax; any tax
  Shopify charged is part of the sale and the log says so. If the invoice
  total isn't Shopify's order total, the order isn't invoiced and the log
  shows both totals.
- **Country**: a new contact gets the customer's country (Shopify
  customer's default address, else the order's billing address) as its
  billing country; for a linked contact the country is a copied field like
  name and email (SPC5's rules).
- **Stock**: a new item from a variant whose inventory Shopify tracks is a
  **stock** item, otherwise non-stock. Stock moves only through the
  invoices and credit notes, by the existing rules (ST1-ST12): an invoice
  for more than is on hand is refused unless negative stock is allowed, and
  then the order waits (logged) until there's stock. Nothing is written
  back to Shopify. A linked item keeps its type.
- **Refunds**: each Shopify refund with money returned, on an order that
  was invoiced, becomes an **approved credit note** against the invoice,
  dated the refund's day: a line per refunded line (the quantity, and
  Shopify's subtotal, plus its tax when the order's prices exclude tax), a
  line per refunded shipping line; restocked stock items come back at the
  sale's cost (ST5), others are a line without the item. The credit note's
  total must equal the money refunded (the refund's successful REFUND
  transactions), otherwise nothing is posted and the log shows both. The
  credit note is then **refunded from the clearing account** for its total.
- **Payouts**: each Shopify Payments payout with status PAID, issued on or
  after the start date, is posted on its issue date (New Zealand time) as a
  **transfer from the clearing account to the payouts bank account** for
  its net amount, and a **spend money from the clearing account** to the
  fees account for the fees and any adjustments (no GST; contact "Shopify",
  added if there isn't one). Its balance transactions' nets must add up to
  the payout's net, and only CHARGE, REFUND and ADJUSTMENT ones are posted;
  anything else (chargebacks, reserves, advances...) is refused for that
  payout and logged. So the payout's bank statement line matches the
  transfer, and the clearing account is left with what Shopify still holds.
- **Never twice, never silently**: everything posted is remembered by store
  and Shopify ID; every order, refund and payout that's posted, refused or
  waiting gets a sync log line, and a line that says the same thing isn't
  repeated every 15 minutes. Posting follows the period lock: a date in a
  locked period is refused and logged, and tried again next sync.

Setup (on top of SPC1-SPC10's): Glenmore Ltd, base currency NZD, **GST
number 123-456-789**, Foreign trade **off**, tax code for exports
**EXPORT** (a zero-rated code, EX13). The store's prices **include tax**.
Connection settings: post to accounts **on**, start date **2026-10-01**,
clearing account **1010 Shopify clearing** (bank, added in set-up), payouts
into **1000 Business bank account**, fees **6020 Bank fees**, sales and
shipping **4000 Sales**, Shopify 15% → **GST**, untaxed → **ZERO**. Dates
are New Zealand dates (NZDT, UTC+13).

- **SPC11** A GST-registered organisation's taxes-included order: order
  **#1001** (5001), processed 2026-10-02T01:30Z, customer 1001 Aroha Ngata,
  2 × Large candle (CANDLE-L) at 23.00 = **46.00**, Shopify tax line GST 15%
  **6.00**, paid by Shopify Payments 46.00. Sales order **SO-0001** (2 Oct,
  approved, tax inclusive): 2 × 23.00 GST. Invoice **INV-0001** 2 Oct:
  **Dr 1100 46.00 / Cr 4000 40.00 / Cr 2100 6.00**. Payment 2 Oct:
  **Dr 1010 46.00 / Cr 1100 46.00**. The invoice is paid and the sales
  order billed. The log has the order's "posted" line.
- **SPC12** A non-GST-registered organisation's order (the Glenmore store isn't GST registered): no GST number; the same order with no
  tax lines. SO and invoice have **no tax**: 2 × 23.00 = 46.00:
  **Dr 1100 46.00 / Cr 4000 46.00**, payment **Dr 1010 46.00 / Cr 1100
  46.00**. Had Shopify charged 6.00 tax, the amounts would be the same and
  the log would say the 6.00 is part of the sale because the organisation
  isn't GST registered.
- **SPC13** Shipping and a discount: order **#1002** (5002), customer 1002
  Tama Rewi, processed 2026-10-03T00:15Z, 3 × Wax melts - Vanilla
  (MELT-VAN) at 9.00 = 27.00 with order discount WELCOME5 allocated **5.00**
  → **22.00**, Shopify tax **2.87**; shipping "NZ Post standard" **6.90**,
  tax **0.90**; total **28.90**, paid. Invoice lines: **2 × 7.33** (GST
  1.91) and **1 × 7.34** (GST 0.96) MELT-VAN to 4000, and **Shipping: NZ
  Post standard 1 × 6.90** (GST 0.90) to 4000; GST **3.77**, total
  **28.90**: **Dr 1100 28.90 / Cr 4000 19.13 / Cr 4000 6.00 / Cr 2100
  3.77**; payment **Dr 1010 28.90 / Cr 1100 28.90**.
- **SPC14** A partial refund: on 2026-10-05T22:00Z (6 Oct) Shopify refunds
  1 of #1001's 2 candles, not restocked: subtotal **23.00**, tax **3.00**,
  REFUND transaction **23.00**. Credit note **CN-0001** 6 Oct against
  INV-0001, 1 × 23.00 GST: **Dr 4000 20.00 / Dr 2100 3.00 / Cr 1100
  23.00**; refund from clearing **Dr 1100 23.00 / Cr 1010 23.00**. A refund
  whose lines don't add up to the money refunded (a 23.00 line but 20.00
  refunded) posts nothing and the log shows 23.00 and 20.00.
- **SPC15** A payout with fees matching a bank line: payout **70001**,
  PAID, issued 2026-10-07T03:00Z, net **49.38**: CHARGE  46.00 (fee
  1.38, net 44.62), CHARGE  28.90 (fee 1.14, net 27.76), REFUND 
  −23.00 (fee 0.00, net −23.00). Posted 7 Oct: transfer **Dr 1000 49.38 /
  Cr 1010 49.38**; spend money to Shopify **Dr 6020 2.52 / Cr 1010 2.52**
  (no GST). The clearing account is then **0.00** (46.00 + 28.90 − 23.00 −
  49.38 − 2.52). A statement line on 1000 dated 8 Oct, +49.38 "SHOPIFY
  PAYOUT", is offered the transfer as its exact match. A second payout
  **70002** issued 2026-10-14T03:00Z, net **17.33**: CHARGE  23.00
  (fee 0.67, net 22.33) and ADJUSTMENT −5.00 ("Shopify adjustment",
  net −5.00): transfer **17.33**, spend money **Dr 6020 5.67** (fees 0.67
  and the adjustment 5.00, each its own line) / Cr 1010 5.67. A payout with
  a CHARGEBACK transaction, or whose balance transactions don't add up to
  its net, posts nothing and is logged.
- **SPC16** An overseas customer: Shopify customer 1005 Emma Clarke
  (default address in AU) orders **#1003** (5003), processed
  2026-10-08T02:00Z, 1 × Large candle 23.00 with **no tax lines**, paid.
  The new contact Emma Clarke has billing country **AU**. Foreign trade
  **off**: the line's tax code is the untaxed code **ZERO**, GST 0.00,
  total 23.00: **Dr 1100 23.00 / Cr 4000 23.00**. With Foreign trade **on**
  (the same order in another organisation), the line's code is **EXPORT**,
  GST 0.00, the same journal.
- **SPC17** A tracked product moving stock: Shopify product "Gift box"
  (variant SKU GIFTBOX, inventory tracked) is added as **stock** item
  GIFTBOX. A bill puts 10 into stock at 12.00 (**Dr 1400 120.00**). Order
  **#1004** (5004), Aroha, processed 2026-10-09T01:00Z, 1 × GIFTBOX at
  34.50, tax 4.50, paid: invoice **Dr 1100 34.50 / Cr 4000 30.00 / Cr 2100
  4.50** and cost of sales **Dr 5000 12.00 / Cr 1400 12.00**; 9 left. An
  order for 20 more (with negative stock off) is refused at the invoice and
  logged; the sales order stays approved and nothing is posted.
- **SPC18** A duplicate webhook: an `orders/paid` webhook
  (signed, webhook ID W-1) brings it in as SPC11; the same delivery again is
  acknowledged ("Already handled") and does nothing; an `orders/updated`
  delivery (W-2) for the same unchanged order, and a catch-up sync, add no
  sales order, invoice, payment or journal. A `refunds/create` webhook
  posts SPC14's refund once.
- **SPC19** A token refresh: a connection made with client ID and secret
  holds a token expiring at 2026-10-02T00:03Z. A sync at 00:00Z (within 5
  minutes of expiry) asks Shopify for a new one (form-encoded
  `grant_type=client_credentials`), uses it, and stores it encrypted with
  expiry 00:00Z + 86399 s; neither token appears in the connection, the
  sync log or the audit trail. A sync an hour later uses the stored token
  without asking again. Shopify answering `shop_not_permitted` on
  connecting is refused with the "same Shopify organisation" message and
  nothing is saved.
- **SPC20** Cancelled before payment: order **#1005** (5005), pending
  (bank deposit), processed 2026-10-10T00:00Z: sales order SO-000n
  approved, not invoiced. Shopify cancels it (VOIDED, cancelledAt set): the
  sales order is **cancelled**. No journals at any point.
- **SPC21** The start date, the switch and the period lock: an order
  processed 2026-09-30T10:00Z (30 Sep NZ) is before the start date and
  isn't brought in. With **post to accounts off**, a sync and an order
  webhook fetch and post nothing (no sales orders, no journals). Turning it
  on without a clearing account, or when the app hasn't `read_orders`, is
  refused. With October locked, a paid order dated in October is refused
  at the invoice and logged; after unlocking, the next sync posts it once.
- **SPC22** Roles: only admins change these settings (viewers and
  bookkeepers get 403); everyone can read the log; the webhook address
  takes only signed deliveries.
- **SPC23** Refused rather than guessed (logged, nothing posted): a test
  order; an order without a customer (guest checkout) when no contact is
  chosen for them (SPC24); an order whose store currency isn't NZD (one
  paid in another currency comes in, SPC54); an order with a gift card line,
  or a payment by a gift card, until gift cards are set up (GC1-GC5);
  a paid order whose total Tohyee can't reproduce (e.g. with a tip or
  duties); a partly paid order with no successful receipt yet (it waits, see SPC61); a
  refund with an order adjustment; a payout that's a withdrawal.

- **SPC24** Guest checkouts. An admin chooses the
  customer contact **Shopify customers** for guest checkouts on the
  connection (a supplier-only contact such as Box Co is refused). A paid
  guest order **#1201** (no Shopify customer, billing country NZ) is then
  brought in like  (SPC11), with its sales order and invoice against
  Shopify customers. Whether a guest order is an
  export comes from its own billing country, not the contact. With no
  contact chosen, a guest order (**#1202**) is refused and logged: "
  has no Shopify customer (a guest checkout). Choose a contact for guest
  checkouts in the connection's settings to bring it in."

### Not supported yet (refused rather than guessed)

- Stripe sales (WooCommerce is built: WC1-WC10; Square was left out by the owner on 20 Oct 2026).
- Copying sale prices from a store whose prices include tax, or whose
  currency isn't the base currency.
- Addresses (other than the country), stock levels and costs from Shopify;
  writing anything back to Shopify (stock levels need write access).
- Connecting a store owned by another Shopify organisation (Shopify's
  authorization code grant).
- Per-payout summary accounting (one journal per payout instead of per
  order).
- The cases in SPC23; Shopify locations (a stock item needs a Location once
  locations are in use, so such orders are refused at the invoice); orders
  edited after they came in (the sales order keeps the first version, and
  the totals check refuses the invoice if they differ); more than 50 lines
  or 10 shipping lines on an order, 50 or more payment transactions or 10
  or more refunds on an order, or more than 50 lines on a refund (kept
  small so each query stays under Shopify's query cost limit of 1,000).
- Deleting or archiving a Tohyee record when it's deleted in Shopify (the
  link stays; nothing happens).
- Matching by name, or anything other than one clear email or SKU match.

### Questions for the owner (sales platform connections), decided

The questions asked, and their answers, are kept below.

Answered 1 Oct 2026: per order; tax from Shopify's tax
lines; tracked products as stock items; countries come across; both kinds
of app. Still open:

- **Guest checkouts**: an order without a Shopify customer is refused.
  Should they go to one contact (e.g. "Shopify customers"), as some
  connectors do?
- **Chargebacks, reserves and other payout transactions**: only charges,
  refunds and adjustments are posted; payouts with anything else are
  refused for you to record by hand. Where should chargebacks go?
- **Adjustments** in a payout go to the fees account. Is that right, or
  should they have their own account?
- **Invoice date**: a paid order is invoiced on the day it was paid (the
  sales order keeps the order's date). Should it be the order's date?
- **Refund line subtotals**: Shopify's docs don't say whether a refunded
  line's subtotal includes tax on a taxes-included order. Tohyee assumes it
  does (like the order's prices) and refuses a refund that doesn't add up
  to the money refunded. Please check one real refund.
- **Shipping**: shipping goes to the shipping account chosen in settings
  (4000 Sales to start with). Should it be its own account? Answered by
  The owner, 2 Nov 2026: shipping goes to sales; a separate account is an
  option (SPC32).

### Shopify chargebacks and reserves (item 7 part 1)

The owner, 5 Oct 2026: **no summary mode** (each order keeps its own invoice,
and a payout matches them, as SPC15 and ERP software do); a disputed amount goes
to a **chargebacks account** with the chargeback fee to fees; money Shopify
holds back goes to a **reserve account** until it's released; WooCommerce
comes next (part 2).

What Shopify says (read on shopify.dev and help.shopify.com, Admin GraphQL
API 2026-07, 5 Oct 2026):

- When a chargeback opens, "the bank takes the disputed amount from you
  right away. The cardholder's bank also takes a chargeback fee from you";
  with Shopify Payments "the amount is deducted from your next available
  payout". If you win, "you get the disputed amount back, and Shopify might
  refund the chargeback fee depending on your country or region". An
  inquiry doesn't "take the disputed amount or a fee right away"
  ([managing chargebacks](https://help.shopify.com/manual/payments/shopify-payments/managing-chargebacks)).
- A reserve is "a temporary hold on a portion, in some cases a full amount,
  of transactions"; "negative reserve transactions" are the part of payouts
  put in reserve and "positive reserve transactions" the funds that become
  available after the reserve ends
  ([reserves](https://help.shopify.com/en/manual/payments/shopify-payments/reserves)).
- The balance transaction types
  ([ShopifyPaymentsTransactionType](https://shopify.dev/docs/api/admin-graphql/2026-07/enums/ShopifyPaymentsTransactionType))
  include `DISPUTE_WITHDRAWAL`, `DISPUTE_REVERSAL`, `CHARGEBACK_FEE`,
  `CHARGEBACK_FEE_REFUND`, `CHARGEBACK_HOLD`, `CHARGEBACK_HOLD_RELEASE`,
  `RESERVED_FUNDS`, `RESERVED_FUNDS_REVERSAL` and
  `RESERVED_FUNDS_WITHDRAWAL`; Shopify describes each only as "The
  dispute_withdrawal transaction type" and so on. **Which type is which
  step, and its sign, is our reading of the names**, so each is posted only
  when its amount has the sign below, and a payout with any other sign or
  type is still refused for you to record by hand (SPC31). Please check one
  real chargeback and one reserve against this (question 2).

The rules:

- **Settings** (admins): a **chargebacks account** (an expense account,
  e.g. 6025 Shopify chargebacks) and a **reserve account** (a bank account
  in the base currency, e.g. 1015 Shopify reserve, shown with the bank
  accounts in current assets; not the clearing or payout account). Neither
  is needed until a payout has a chargeback or reserve; such a payout is
  refused until it's chosen: "Choose a chargebacks account in the Shopify
  settings."
- `DISPUTE_WITHDRAWAL` (negative: the disputed amount taken) goes on the
  payout's spend money to the chargebacks account, described "Chargeback on
  #1002"; `CHARGEBACK_FEE` (negative) and any `fee` on these transactions go
  to the fees account, as Shopify's other fees.
- `DISPUTE_REVERSAL` (positive: a won dispute) and `CHARGEBACK_FEE_REFUND`
  (positive) come back on a **receive money** into the clearing account from
  contact Shopify, to the chargebacks and fees accounts.
- The order's invoice and sales stay as they are: a chargeback doesn't
  reduce sales or GST (see question 1 about GST).
- `RESERVED_FUNDS` (negative: held) is a **transfer** from the clearing
  account to the reserve account; `RESERVED_FUNDS_REVERSAL` (positive:
  released) a transfer back. So the reserve account always shows what
  Shopify is holding.
- Everything else is as SPC15: the net goes from clearing to the payout
  account by transfer, the payout is checked to add up to its net, and each
  document is made once (idempotency keys per payout and step).

Setup (on top of SPC11-SPC24's): 6025 Shopify chargebacks (expense) and
1015 Shopify reserve (bank, NZD) chosen in the connection's settings. Orders
#1005- are paid orders posted as SPC11 (invoice paid into 1010).

- **SPC25** A chargeback opens (28.90, SPC15). Payout **70003**,
  PAID, issued 2026-10-21T03:00Z, net **13.03**: CHARGE  69.00 (fee
  2.07, net 66.93), DISPUTE_WITHDRAWAL  −28.90 (fee 0.00, net −28.90),
  CHARGEBACK_FEE −25.00 (net −25.00; 25.00 is just this example's fee).
  Posted 21 Oct: spend money from 1010 to Shopify **Dr 6020 2.07 / Dr 6025
  28.90 ("Chargeback on #1002") / Dr 6020 25.00 ("Chargeback fee") / Cr
  1010 55.97** (no GST), and the transfer **Dr 1000 13.03 / Cr 1010 13.03**.
  1010 is back to **0.00** (69.00 − 55.97 − 13.03). INV-0002 stays
  paid; sales and GST are unchanged.
- **SPC26** The dispute is won. Payout **70004**, issued
  2026-11-04T03:00Z, net **76.23**: DISPUTE_REVERSAL  +28.90,
  CHARGEBACK_FEE_REFUND +25.00, CHARGE  23.00 (fee 0.67, net 22.33).
  Posted 4 Nov: receive money into 1010 from Shopify **Dr 1010 53.90 / Cr
  6025 28.90 / Cr 6020 25.00**, spend money **Dr 6020 0.67 / Cr 1010
  0.67**, transfer **Dr 1000 76.23 / Cr 1010 76.23**. 1010: 23.00 + 53.90 −
  0.67 − 76.23 = **0.00**; 6025 is back to **0.00**. Had Shopify not
  refunded the fee, there'd be no 25.00 line and the net would be 51.23.
  Had the dispute been lost, nothing more comes: the 28.90 stays in 6025.
- **SPC27** An inquiry (no money taken) adds no transaction to a payout, so
  nothing is posted.
- **SPC28** Shopify holds back a reserve. Payout **70005**, issued
  2026-11-11T03:00Z, net **87.10**: CHARGE  100.00 (fee 2.90, net
  97.10), RESERVED_FUNDS −10.00 (net −10.00). Posted 11 Nov: transfer **Dr
  1015 10.00 / Cr 1010 10.00** ("Shopify reserve held, payout 70005"), spend
  money **Dr 6020 2.90 / Cr 1010 2.90**, transfer **Dr 1000 87.10 / Cr 1010
  87.10**. 1010 is **0.00**; 1015 shows **10.00** held.
- **SPC29** The reserve is released. Payout **70006**, issued
  2027-03-11T03:00Z, net **54.62**: RESERVED_FUNDS_REVERSAL +10.00, CHARGE
   46.00 (fee 1.38, net 44.62). Posted 11 Mar: transfer **Dr 1010
  10.00 / Cr 1015 10.00**, spend money **Dr 6020 1.38 / Cr 1010 1.38**,
  transfer **Dr 1000 54.62 / Cr 1010 54.62**. 1010 and 1015 are both
  **0.00**. The bank line "+54.62 SHOPIFY PAYOUT" matches the transfer.
- **SPC30** No accounts chosen: payout 70003 in an organisation without a
  chargebacks account posts nothing and logs "Choose a chargebacks account
  in the Shopify settings." Choosing 6025 and syncing again posts SPC25 once.
- **SPC31** Still refused, logged, nothing posted: CHARGEBACK_HOLD,
  CHARGEBACK_HOLD_RELEASE, RESERVED_FUNDS_WITHDRAWAL and every other type
  not above (Shopify doesn't say what they do); a DISPUTE_WITHDRAWAL or
  RESERVED_FUNDS that's positive, or a DISPUTE_REVERSAL or
  RESERVED_FUNDS_REVERSAL that's negative; a payout whose transactions don't
  add up to its net. The log names the type and amount.

Built (tenant migration 0104). Tests:
`tests/unit/sales-platform-orders.test.ts` and
`tests/integration/sales-platform-orders.test.ts` (SPC25-SPC31). 6025 is
used because 6030 is Cleaning in the default chart.

**Questions for the owner (chargebacks and reserves)**, answered 5 Oct 2026:
examples approved; GST on a lost chargeback: The owner is checking with IRD
(Tohyee leaves GST alone meanwhile); build now and check a real payout
later; chargeback holds stay refused. What was asked:

1. **GST on a lost chargeback:** Tohyee leaves the sale's GST as it was
   (the money went back to the cardholder, but the invoice stands). Whether
   GST can be claimed back (e.g. as a bad debt) is a tax question we won't
   guess; check with IRD or your accountant. Leave GST alone (proposed)?
2. **Check a real payout:** the type names and signs above are our reading
   of Shopify's names. Can someone look at one real chargeback and one
   reserve in Shopify's payout export and confirm the types and signs?
3. **Chargeback holds** (`CHARGEBACK_HOLD`, `CHARGEBACK_HOLD_RELEASE`):
   Shopify doesn't say what they are, so they stay refused (proposed)?

### Guided shop setup: suggested accounts and the worked example (following common practice, not yet reviewed)

The owner, 2 Nov 2026: the Sales platforms screen dumped the whole setup at
once, and the posting box that looked ticked hadn't been saved. She asked
for it step by step, with "add account" where an account is chosen, and
said shipping should go to sales. Where she hasn't decided, the setup
suggests what accounting-software Shopify apps do: these
examples are **following common practice, not yet reviewed**. Nothing posts differently
from SPC11-SPC31; this is what the setup fills in and shows.

- **SPC32** Suggested accounts on the default chart.
  Sales **4000 Sales**; shipping **4000 Sales** too, or
  a separate **4010 Shipping income** (revenue) under "Use a separate
  account"; payouts into **1000 Business bank account**; Shopify's fees
  **6020 Bank fees**. Not in the default chart, so offered with "Create it
  for me": money held by Shopify **1010 Shopify clearing** (a **bank** account), chargebacks **6025 Shopify chargebacks**
  (expense, SPC25), reserve **1015 Shopify reserve** (bank). A code
  already taken moves to the next free one (1010 taken → 1011). An
  account already in the chart is used instead when its name fits
  (e.g. "Shopify clearing", "Chargebacks", "Merchant fees"). Tax: untaxed
  sales **ZERO**; Shopify's 15% is **GST**. Guest checkouts: not chosen
  (logged, not brought in, SPC24) until the person picks a contact.
- **SPC33** The check page's worked example: a $100 Shopify sale with a $3
  fee, GST registered. Invoice **Dr 1100 100.00 / Cr 4000 86.96 / Cr
  2100 13.04** (100 × 3/23 = 13.04, as Shopify's tax line on a
  taxes-included price); payment **Dr 1010 100.00 / Cr 1100 100.00**;
  payout **Dr 6020 3.00 / Dr 1000 97.00 / Cr 1010 100.00**; 1010 is back
  to **0.00**. Not GST registered: the invoice is **Dr 1100 100.00 / Cr
  4000 100.00**, the rest the same. WooCommerce: the payment goes **Dr**
  the payment method's account (e.g. 1020 Stripe) **100.00 / Cr 1100
  100.00** and there's no payout step (WC2). Each step balances. (The
  payout is shown as one entry; Tohyee posts it as SPC15 does, a transfer
  of 97.00 and a spend money of 3.00, with the same totals.)
- **SPC34** Nothing is saved or posted until the last step. The start
  date, accounts and tax choices are a draft; the page says "Not saved
  yet" while they differ from what's saved. The last step offers "Turn on
  posting" or "Save, leave posting off"; only the first sends
  `postToAccounts: true`. An account added with "Create it for me" or "Add
  a new account" is added to the chart straight away (admins only, the
  chart's own rules: a unique code, the type gives the class; a bank
  account gets its bank settings) and chosen, and the rest of the draft is
  kept. Shipping goes to the sales account unless a separate one is
  chosen. Each step says what it still needs ("Choose or create the
  account for money held by Shopify.") before Next.

Built. Tests: `tests/unit/sales-platform-setup.test.ts`
(SPC32-SPC34) and `tests/unit/sales-platform-coverage.test.ts` and
`tests/integration/sales-platforms.test.ts`.

### Same-name customers to check (follows the issue's suggestion, not yet reviewed)

A review found that a Shopify customer with the same name as a contact
but another email was skipped with "Give the contact the same email to
link them", which could lead someone to overwrite a different person's
email. Nothing posts differently; these are contacts and links only.
Made-up people.

- **SPC35** Contact **Alex Example** (alex-a@example.test). Shopify
  customer 1101 **Alex Example** (alex-b@example.test) and customer 1102
  **Alex Example** (no email). The sync links and adds nothing, changes no
  email, and logs each as skipped: "...contact Alex Example has the same
  name but a different email, so they may be different people. Check who
  they are, then choose "Same person" or "Different person" under
  "Customers to check"." (1102: "...and Shopify has no email to tell
  whether they're the same person."). Both are listed to check. Syncing
  again adds no log lines and no second entry.
- **SPC36** An admin says 1101 is a **different person**: contact **Alex
  Example (Shopify)** is added with alex-b@example.test and linked. 1102
  is the **same person**: linked to Alex Example, whose email stays
  alex-a@example.test. Neither is listed any more. Later, Shopify gives
  1101 a phone and 1102 the email alex-new@example.test: the next sync
  copies the phone to Alex Example (Shopify) (not renamed) and keeps
  alex-a@example.test on Alex Example (logged as kept, SPC5).
- **SPC37** Alex Example is already linked to customer 1100 (same email).
  "Same person" for 1101 is refused ("already linked to Shopify customer
  1100"); one contact links to one customer of a store. "Different
  person" adds **Alex Example (Shopify)** for 1101, then **Alex Example
  (Shopify 1102)** for 1102 (no email, and the first name is taken). A
  typed name already used by a contact is refused.

Built. Tests: `tests/integration/sales-platforms.test.ts`
(SPC35-SPC37) and `tests/unit/sales-platform-customer-matches.test.ts`.

### Shopify import fixes from the first live sync (follows the owner's report, not yet reviewed)

Made-up people and products. Store: prices include tax, GST registered,
posting on from 1 Oct 2026. Order lines are one Large candle at 23.00
including 3.00 GST.

- **SPC38** Product "Pendant pendant": variant 3101 Silver and 3102 Gold,
  neither with a SKU. The sync adds non-stock items **SHOPIFY-3101**
  "Pendant pendant - Silver" and **SHOPIFY-3102** "Pendant pendant -
  Gold"; nothing is skipped. Reading the products again adds nothing.
  Shopify gives 3101 the SKU PAW-SILVER: the same item's code becomes
  PAW-SILVER. An order for 3102 (129.00 incl. 16.83 GST) is invoiced on
  item SHOPIFY-3102. The store's card says "1 of 3 Shopify variants has no
  SKU".
- **SPC39** A new connection brings in only customers who have ordered:
  the customer sync adds no contacts. Customer 1402 has no name in
  Shopify (pip@made-up.test); their order's billing name is "Pip Rua
  Rua", so its order adds contact **Pip Rua Rua** and posts. Shopify then
  changes 1402's email: copied; the contact isn't renamed to the email.
  Switching to all customers adds Tui Waaka and skips Shop Tester (tagged
  "test") and person@example.com as test customers. Switching back removes
  nothing.
- **SPC40** Contacts **Kiri** (kiri.a@made-up.test) and **Mere Tane**
  (mere.a@made-up.test). Orders from Shopify customers "Kiri"
  (kiri.b@made-up.test) and "Mere Tane" (mere.b@made-up.test). Kiri's
  order adds contact **Kiri (kiri.b@made-up.test)** and posts; Mere
  Tane's waits under "Customers to check", its order waiting with
  reason `customer_not_linked`. Syncing again adds no second Kiri.
- **SPC41** Left by the earlier version: "Hemi" and "Ana" (no email) under
  "Customers to check" next to contacts Hemi and Ana, and Hemi's order
  waiting. With all customers synced, the next sync adds **Hemi
  (hemi.b@made-up.test)** and **Ana (Shopify)**, nothing is left to check,
  and Hemi's order posts.
- **SPC42** Orders  (11 Oct),  (15 Oct) (20 Oct),
  listed by Shopify in another order (by when they last changed). The
  first sync invoices them INV-0001, INV-0002 and INV-0003 in date order;
  a later order is INV-0004.

Built. Tests:
`tests/integration/shopify-import-fixes.test.ts` (SPC38-SPC42) and the
unit tests `sales-platform-customer-matches`, `sales-platform-setup`,
`sales-platform-orders` and `sales-platforms`.

### Shopify order history, free orders and payout words (SPC47-SPC51; following common practice, not yet reviewed)

Found by checking a store against its books: orders older than Shopify's
60 days were missing, a $0 order failed at every sync, and a payout deposit
only fitted on amount and date. Made-up store: GST registered,
prices include tax, posting on from **1 Aug 2026**, connected on **3 Nov
2026**. Orders are SPC11's #1001 (46.00, here processed 13 Aug) and #1002
(28.90, 3 Oct); payout 70001 (49.38, 7 Oct) has both orders' charges.

Shopify gives an app with `read_orders` only the orders of the last 60 days;
older ones need `read_all_orders` as well, which Shopify may need to
approve. The 60 days are counted back from the day the orders are read.

- **SPC47** The first sync on 3 Nov reads orders from **4 Sep 2026** (60
  days back), so #1002 is invoiced and #1001 is never seen: nothing about it
  is in the log. The store remembers it read orders from 4 Sep. Its Orders
  line says the orders from 2026-08-01 to 2026-09-03 weren't read and
  Shopify needs `read_all_orders`, with "Which scopes"; the AI diagnosis
  lists `read_all_orders` as missing now. Setting up a store with a start
  date more than 60 days back warns about the same before it's saved.
  Connections made before this was built are taken to have read from their
  connection day less 60 days (or the start date, if later).
- **SPC48** The store gives `read_all_orders` and the connection is tested.
  The next sync reads every order from 1 Aug again: #1001 is invoiced, #1002
  isn't posted twice (posting is safe to repeat), the log says every order
  from 2026-08-01 was read again, and the warning goes. Later syncs read
  only what changed. Moving the start date back to 1 Jul reads back to it
  once more. Without `read_all_orders`, moving the start date back inside the
  60 days does the same; further back, SPC47's warning shows.
- **SPC49** Order #1009 (2 x Wax melts at 9.00, a 100% discount: 0.00, paid,
  no transactions) is logged once, as skipped: "#1009 comes to 0.00 NZD, so
  there's nothing to post". No sales order or invoice; it isn't tried again
  at each sync. If Shopify later adds a charge to it, it changes, so it's
  read again and brought in.
- **SPC50** The bank line "GLENMORE CANDLES TRF 1Z6", 49.38 on 8 Oct, into
  the account payouts arrive in, fits payout 70001 only on amount and date:
  a person chooses. The store's settings take up to 5 words or phrases
  (3-60 characters each, any case, repeats dropped) that mean its payout on
  the bank line, besides "Shopify". With "Glenmore Candles" saved (and
  logged), the same line is matched to the payout, as if it said Shopify.
  The words count only on the payouts account: anywhere else a store's name
  could be any transfer, so they mean nothing there. A 12.00 line with the
  words is still not matched: nothing is matched on words alone.
- **SPC51** Payout 70001 lists #1001 as not in the books (SPC47), now with
  why: "Never read from Shopify", then SPC47's words naming the dates and
  `read_all_orders`. An order Tohyee did read but couldn't post gives its
  latest log line instead (a customer to check, no stock on hand). Shown
  under the payout on the bank reconcile screen and to the AI.
- **SPC52 GST in the price of sales the store charges no tax on** (built
  by Claude 5 Dec 2026 for a store that registered for GST while its shop
  charged no tax; following common practice, not yet reviewed). The
  setting "Sales with no tax" takes a zero-rated or exempt code, as
  before, or the standard GST code, shown as "GST is in the price". With
  it, a line the store charged no tax on is a GST-inclusive sale: a 59.00
  impression kit is GST 7.70 (59.00 × 3/23) and a sale of 51.30; the
  invoice is 59.00, as paid, so the payout still agrees. Discounted to
  53.10, GST is 6.93. The store's own setting for whether prices include
  tax doesn't matter for these: with this choice every document from the
  store is entered tax inclusive, so a 200.00 necklace the store added
  30.00 tax to comes in at 230.00 with GST 30.00 beside the 59.00 kit, 289.00
  in all. A refund of such a line gives its GST back the same way. Gift
  cards keep their own rule (GC1) and can use this GST code when no rate
  is matched. An overseas customer's untaxed line takes the export code
  when overseas sales are on (SPC16); when they're off, GST is taken and
  the log says so, for a person to check. Before the organisation's
  registration date nothing has GST, whatever the setting.

- **SPC53 A setting fixed tries its refused orders again** (by Claude on
  10 Dec 2026, from a store whose orders stayed out after its tax code was
  chosen; following common practice, not yet reviewed). #1202, a guest
  checkout, is refused while no contact is chosen for guest checkouts.
  Nothing changes on it in the shop, so syncs alone leave it out. Saving the
  connection's posting settings marks every order last refused for a
  missing setting (no tax code for untaxed sales, a tax rate not matched, no
  guest contact) to be tried at the next sync: #1202 is invoiced then. One
  still refused gives up its place again. Saving a second time with nothing
  to retry changes nothing.
- **SPC54 Paid in another currency** (by Claude on 20 Dec 2026, from a
  store whose Australian customers pay in AUD; following common practice,
  not yet reviewed). The store's currency is NZD. Order #1001 is 46.00 NZD
  (GST 6.00), and its customer paid **39.10 AUD**. The shop gives every
  amount in both currencies, and the payout pays the NZD one: on the store
  this came from, a payout's sales of 110.00 were an NZD order of 59.00 and
  an AUD-paid order the shop had at 51.00. So the order comes in at the
  shop's NZD amounts, exactly as an NZD order does: INV 46.00 (Dr 1100
  46.00, Cr 4000 40.00, Cr 2200 6.00) and its payment (Dr 1010 46.00, Cr
  1100 46.00). No exchange rate is kept and no exchange difference arises,
  because nothing is held in AUD. The log says "#1001 was paid in AUD
  (39.10 AUD); it's brought in at Shopify's NZD amounts, which are what its
  payout pays." GST follows the customer's country as on any order, not the
  currency. The currency conversion fee is in the payout's fees, with the
  other fees. A refund is posted from the shop's NZD amounts too, and is
  refused, as any refund is, when its lines don't come to the money
  returned (the shop converts a refund at the day's rate). Orders refused
  for their currency before this was built are tried again at the first
  sync after the update (tenant migration 0343): #1012, refused on 2 Oct
  and unchanged in the shop since, is invoiced then.
- **SPC55 Paid in another currency, and the converted lines don't add up.**
  The shop's NZD lines for #1001 come to 46.00 but its NZD total is 46.01
  (each is converted and rounded on its own). Nothing is guessed: "#1001
  was paid in AUD, and Shopify's NZD amounts for its lines come to 46.00
  but its total is 46.01, so it isn't brought in. Enter it by hand as an
  invoice of 46.01 NZD, paid where the store's payments go; its payout
  then clears." An order whose store currency isn't NZD is still refused
  (SPC23).
- **SPC56 Changed in the shop after it was invoiced** (by Claude on 20 Dec
  2026, from a store where two orders had items added and a second payment
  taken weeks after their invoices; following common practice, not yet
  reviewed). #1001 is invoiced at 46.00 as INV-0001 on 2 Oct. On 10 Oct a
  gift wrap of 11.50 (GST 1.50) is added in the shop and a second payment
  of 11.50 is taken: the shop's total is now 57.50. The payout will pay
  57.50 in all, so with only 46.00 in the books the clearing account would
  end 11.50 short, and before this nothing said so. INV-0001 is not
  changed (an approved invoice isn't), and nothing is posted for the 11.50
  yet. The log says, once: "#1001 was changed in Shopify after it was
  invoiced: its total there is now 57.50, and INV-0001 is 46.00. The 11.50
  added isn't in the books (changes to an invoiced order aren't supported
  yet). Enter it by hand as an invoice for the same customer with the
  reference "#1001 added items" (11.50 was paid by shopify_payments on
  2026-10-10); Tohyee then counts it as part of this order." Its reason is
  `order_edited`.
- **SPC57 Entered by hand.** A person enters an invoice for the same
  customer, 11.50 (GST 1.50), with the reference "#1001 added items", and
  approves it. An approved invoice for the order's customer whose reference
  is the order's name, or starts with it and a space, counts towards the
  order: 46.00 + 11.50 = 57.50, the shop's total. The next time the order
  is read the log says "#1001's change in Shopify is in the books now:
  INV-0001 (46.00) and 11.50 on other invoices with its reference come to
  its 57.50." and nothing more is said after that. Tohyee posts nothing
  itself, so an order already put right by hand is never doubled.
- **SPC58 Sales when sent waits for it.** With "Apply to orders already
  invoiced" chosen for #1001 while the 11.50 is missing, nothing is held:
  what's still to be sent is worked out from the shop's lines (50.00
  before GST), which is more than the 40.00 INV-0001 put in sales. Once the
  11.50 is invoiced (SPC57), the 50.00 is moved from sales to 2350 in one
  journal, as SWS13 does.
- **SPC59 A refund still going through** (following common practice, not yet
  reviewed). #1001 (46.00) has 23.00 refunded on 6 Oct, and Shopify says the
  refund's payment is **pending**. Nothing is posted; the log says it's
  still going through, and the order is read again at each sync, whether or
  not it changes in the shop. When it succeeds, one credit note of 23.00 is
  made and paid back (SPC14): sales go from 40.00 to 20.00 and GST from 6.00
  to 3.00. If it fails, nothing is posted. A refund sent back as 10.00 and
  13.00 with only the 10.00 through waits for both, then makes one credit
  note of 23.00.
- **SPC60 Refunds missed before SPC59.** They were kept as finished with no
  credit note. After the update (tenant migration 0350) their orders are
  read again at the next sync: one that has since gone through is posted,
  once, as SPC59; one that returned no money is left as it was. If an
  approved credit note entered by hand has the same customer and total and
  is dated on or after the invoice, the refund isn't posted: the log says
  "#1001's refund of 23.00 looks like CN-0001, which was entered by hand".
  The same goes for spend money or a journal of 23.00 out of the account the
  refund was paid from.

Built. Tests: `tests/integration/shopify-order-history.test.ts` (SPC47-SPC51)
and `tests/unit/sales-platform-order-history.test.ts`. SPC54-SPC55:
`tests/unit/sales-platform-orders.test.ts` and
`tests/integration/sales-platform-orders.test.ts`. SPC56-SPC58:
`tests/integration/sales-platform-order-edits.test.ts`. SPC59-SPC60:
`tests/integration/sales-platform-pending-refund.test.ts`. Not built: posting
the added lines and their payment without a person (see issue #136).

### Shopify receipts on different days (following common practice, not yet reviewed)

Use NZ dates, prices including 15% GST and the payments basis. As in SPC11,
the successful sale or capture is when the shop receives the money in these
examples. The bank payout is a separate transfer.

- **SPC61** On 30 November a customer pays 115.00 towards a 230.00 sale.
  Shopify says PARTIALLY_PAID. Invoice 230.00 on 30 November, put 115.00
  into 1010 and leave 115.00 owing. Boxes 5 and 8 for October–November
  include 115.00 and 15.00. The balance paid on 2 December adds the same
  amounts to December–January on the same invoice. Reading either update
  twice adds nothing. A pending payment or an authorisation adds nothing.
- **SPC62** First seen fully paid, those two payments have the same effect,
  including two captures of one authorisation. A 230.00 sale on 30 November
  with 23.00 freight paid on 2 December, both already on the first import,
  gives 230.00 and 30.00, then 23.00 and 3.00. Freight added after invoicing
  still goes through SPC56. A later refund follows SPC14.
- **SPC63** A second 115.00 must not create an overpayment if a person
  has already entered the balance. An incomplete or changed payment history
  needs checking. If November is locked, an import of both payments waits
  as a whole. It must never move the first 115.00 to December. If the
  order is read again and the full 230.00 is already in the books as one
  receipt on 2 December, flag it for review and leave the posting intact.
  A payment dated before its order is held for review, unless it was within
  the hour before: paid at 11:59pm on 30 November for an order made at
  12:01am on 1 December, it's recorded on 1 December with its invoice.

Tests in `tests/integration/shopify-receipts.test.ts`.

### Shopify products as stock or non-stock (SSD1-SSD3; the details are Claude's, not yet reviewed)

Products Shopify tracks stock for came in as stock items with nothing on
hand, so with negative stock off their orders waited and were never
invoiced. A made-to-order shop now says so, and a stuck order shows one
warning with a fix. Made-up store, same as SPC17.

- **SSD1** Connecting, the shop answers "Do you track stock in Shopify?"
  with **No, things are made to order** (or later unticks "I keep stock in
  Shopify" under What comes in). Gift box (SKU GIFTBOX, tracked in Shopify)
  comes in as **non-stock** item GIFTBOX. Order **#1004** (5004), 1 ×
  GIFTBOX at 34.50, tax 4.50, paid: invoice **Dr 1100 34.50 / Cr 4000 30.00
  / Cr 2100 4.50**, and no cost of sales. Items already brought in keep
  their type. Answering Yes (the default, and how stores connected before
  this) is SPC17.
- **SSD2** With Yes, and nothing on hand for GIFTBOX,  fails at the
  invoice ("There's no stock on hand to take out"). The store's settings
  show one warning: "1 order isn't invoiced because there's no stock on
  hand to take out", with **Make 1 product non-stock** and **Or
  allow negative stock in Settings**. It lists the store's orders with no
  invoice whose last try failed for no stock, and the store's stock items
  that have never had stock in or out. Bookkeepers see it; viewers don't.
- **SSD3** An admin chooses **Make 1 product non-stock** and confirms.
  GIFTBOX becomes non-stock, the store stops making new stock items (as
  SSD1), and the next sync tries  again: posted as in SSD1. The
  warning goes. A stock item that has had stock in or out isn't changed;
  allowing negative stock (or entering the stock on hand) is the way
  through for those.

### Shopify gift cards (GC1-GC5; the details are Claude's, not yet reviewed)

A gift card sold isn't a sale: the money is owed to whoever holds the card
until it's spent. Shopify marks gift card products (`isGiftCard`) and
payments made with one (gateway `gift_card`). An admin chooses a current
liability to hold them in; until then both are refused, as before (SPC23).
Made-up store, as SPC11.

**GST: when the card is sold** (12 Nov 2026: "go with the IRD").
Inland Revenue's general rule is that the issue or sale of a face value
voucher is a supply (GST Act s 5(11G)), so GST is counted on the card when
it's sold, out of its face value, although Shopify charges it no tax. When
it's spent, the order's lines carry GST again, so the gift card credit
note takes the GST already counted on that part back off. Tax-exclusive
stores are refused. The redemption option in s 5(11G) isn't offered.

- **GC1** Order **#1301** (5301), Aroha, 1 × "Gift card - $50" at 50.00,
  no tax from Shopify, paid by card through Shopify Payments: invoice **Dr
  1100 50.00 / Cr 2360 43.48 / Cr 2100 6.52** (GST, the store's one GST
  code), no item; payment **Dr 1010 50.00 / Cr 1100 50.00**. Nothing is
  held for sending.
- **GC2** Order **#1302**, 2 × Large candle 46.00 (GST 6.00), paid 30.00
  with a gift card and 16.00 by card: invoice as SPC11 (**Dr 1100 46.00 / Cr
  4000 40.00 / Cr 2100 6.00**); a credit note " gift card" (GST
  inclusive) **Dr 2360 26.09 / Dr 2100 3.91 / Cr 1100 30.00** applied to the
  invoice; payment **Dr 1010 16.00 / Cr 1100 16.00**. 2360 now holds
  **17.39** (the 20.00 left on the card, less its GST). GST so far: 6.52 +
  6.00 - 3.91 = **8.61**, which is 50.00 + 16.00 at 3/23.
- **GC3** Order **#1303**, 1 × Large candle 23.00, paid wholly with a gift
  card: the invoice and a 23.00 gift card credit note (**Dr 2360 20.00 / Dr
  2100 3.00**); no payment. 2360 holds **-2.61**: more spent than sold here
  (a card sold before the start date).
- **GC4** #1301's gift card is refunded (50.00 back to the customer's
  card): a credit note **Dr 2360 43.48 / Dr 2100 6.52 / Cr 1100 50.00**,
  refunded from 1010. A refund back onto a gift card is still refused.
- **GC5** The account must be a liability that isn't a bank account or the
  store's Income in advance account; "Add 2360 Gift cards" makes one.
  Choosing it tries again, at the next sync, every order whose last try was
  refused for a gift card. Stop puts back the refusal for new
  orders; what's posted stays.
- **GC6** Products sold as gift cards that Shopify doesn't mark as gift
  cards (12 Nov 2026: Glenmore' vouchers come in as ordinary products, and the code they give pays at checkout). Under Gift cards, the store's
  products whose names say gift card or voucher are offered; ticked ones
  are treated as gift cards from the next order. "Gift voucher - $50"
  (variant 3009, no SKU), 50.00: with Shopify's GST of 6.52 on it, that GST
  is kept, **Dr 1100 50.00 / Cr 2360 43.48 / Cr 2100 6.52**; with no tax
  from Shopify, the store's GST code gives the same. Unticked, the next
  order is an ordinary sale (Cr 4000 43.48). Voucher sales posted before
  it's ticked stay in sales.

### WooCommerce orders into the accounts (item 7 part 2)

The owner, 5 Oct 2026: WooCommerce next; **each payment method is mapped to an
account** (as is common maps a store's payment methods); orders paid later
by **bank transfer are invoiced at once and left owing**; **WooPayments**
goes through a clearing account and its deposits are reconciled by hand.
The rest follows the Shopify rules (SPC11-SPC24) wherever WooCommerce
works the same way. **None of this has been tried against a real store.**

What WooCommerce says (REST API v3,
[woocommerce.github.io/woocommerce-rest-api-docs](https://woocommerce.github.io/woocommerce-rest-api-docs/),
read 5 Oct 2026):

- **Connecting:** a key made in the store (WooCommerce › Settings ›
  Advanced › REST API) is a consumer key and secret, sent "as the username
  and ... password" with HTTP Basic Auth over **HTTPS**; plain HTTP needs
  OAuth 1.0a. Endpoints are under `/wp-json/wc/v3`. Lists are paged with
  `page` and `per_page`; `X-WP-Total` and `X-WP-TotalPages` give the count.
- **Orders:** `status` (pending, processing, on-hold, completed,
  cancelled, refunded, failed, trash), `currency`, `prices_include_tax`,
  `date_paid_gmt`, `payment_method` and `payment_method_title`,
  `customer_id` (0 for a guest), `billing` (with `email` and `country`),
  `line_items` (`sku`, `quantity`, `subtotal` before discounts, `total`
  after discounts, `total_tax`, and `taxes` by rate id), `shipping_lines`
  (`total`, `total_tax`), `fee_lines`, `coupon_lines`, `tax_lines`
  (`rate_id`, `rate_code`, `rate_percent`), `total` and `refunds`.
- **Refunds** (`/orders/{id}/refunds`): `amount`, `date_created_gmt`,
  `reason`, `line_items` (with negative quantities and totals) and
  `api_refund` (whether the payment method gave the money back).
- **Webhooks** carry `X-WC-Webhook-Topic` (e.g. `order.created`,
  `order.updated`), `X-WC-Webhook-ID`, `X-WC-Webhook-Delivery-ID` and
  `X-WC-Webhook-Signature`, a base64 HMAC-SHA256 of the body with the
  webhook's secret.
- **WooPayments** (WooCommerce's own card payments, available in New
  Zealand) pays deposits into the bank, but we found no documented API for
  them, so its deposits are reconciled by hand (WC6).

The rules (our choice where WooCommerce, ERP software and the owner are silent):

- **Connecting** (admins): the store's address (must be `https://`), a
  consumer key and secret. Tohyee only reads; WooCommerce doesn't tell a
  key's permission to the API, so the screen asks for a **Read** key.
  Stored encrypted (TOHYEE_SECRET_KEY), never shown or logged. A webhook
  secret is made by Tohyee and the webhooks `order.created` and
  `order.updated` are added to the store; that needs a **Read/Write** key,
  so with a Read key WooCommerce refuses them, the connection says so, and
  the catch-up sync (every 15 minutes, as for Shopify) brings orders in.
  WooCommerce's ping to a new webhook's address is answered and ignored.
- **Settings** as Shopify's (start date, sales and shipping accounts, tax
  rate → tax code, untaxed code, guest checkouts), plus **payment
  methods**: each `payment_method` the store uses (shown once an order
  has it) is mapped to a bank account the money is paid into, or to
  **"Left owing"** (bank transfer, cheque). An order with a method not
  mapped yet is logged and tried again at each sync until it is (WC8).
- **Customers** are matched by email as Shopify's (SPC1-SPC10 rules), or
  go to the guest contact; **lines** use the item whose
  code is the line's SKU (a stock item moves stock, SPC17), else the sales
  account with the line's name.
- **A paid order** (`date_paid_gmt` set; status processing or completed)
  becomes an approved sales order and invoice dated the day paid, and a payment into the mapped account on that day. An order with a
  "Left owing" method (status on-hold) becomes an approved invoice on its
  order date with nothing paid; when the money arrives the bank feed's line
  is matched to the invoice (BK4). Tohyee never records a payment for a
  "Left owing" method.
- **Amounts:** each line's `total` (after discounts) and shipping's
  `total` are amounts **before tax**, with `total_tax` beside them, so the
  invoice's amounts are tax exclusive and its GST is WooCommerce's tax.
  The invoice must come to the order's `total` exactly, or nothing is
  posted and the log shows both amounts.
- **Refunds** become a credit note against the invoice; if the order was
  paid, the refund is paid out of the same account the payment went into;
  if it was left owing and is unpaid, the credit note reduces what's owed.
- **Cancelled** (or failed) before it's invoiced: the sales order is
  cancelled (SPC20). A "Left owing" invoice cancelled in WooCommerce with
  nothing paid against it is voided; with something paid, it's logged for
  you to deal with.
- **Refused rather than guessed** (logged, nothing posted): another
  currency, `fee_lines` (surcharges), gift cards, a refund whose lines
  don't add up to its amount, and anything SPC23 refuses.

Setup: Glenmore Ltd as SPC11 (GST registered, NZD). Store
`https://shop.glenmore.nz`, prices **include tax**, WooCommerce tax rate 1
"GST" 15% → **GST**. Accounts: **1050 Stripe** (the Stripe feed's account,
ST1), **1060 WooPayments clearing** (bank, NZD), 1000 Business bank
account, 4000 Sales for sales and shipping. Payment methods: `stripe` →
1050, `woocommerce_payments` → 1060, `bacs` (Direct bank transfer) → Left
owing. Start date 2026-10-01. Items CANDLE-L Large candle and MELT-VAN Wax
melts as SPC.

- **WC1** Connecting: `http://shop.glenmore.nz` is refused ("Use the
  store's https:// address"). With `https://`, key `ck_…` and secret
  `cs_…`, Tohyee reads one order to check the key (a 401 is refused:
  "WooCommerce refused these credentials"), reads the store's currency and
  tax setting, stores the key encrypted and adds the two webhooks (a Read
  key: refused by WooCommerce, and the note says webhooks need write
  access). Payment methods appear in the settings as orders use them. The
  audit history says who connected.
- **WC2** Paid by card through Stripe: order **#2001**, processing, paid
  2026-10-02T01:30Z, Aroha Ngata, 2 × Large candle, line `total` 40.00,
  `total_tax` 6.00, order `total` 46.00, `payment_method` stripe. Invoice
  INV-0001 on 2 Oct: **Dr 1100 46.00 / Cr 4000 40.00 / Cr 2100 6.00**;
  payment into 1050: **Dr 1050 46.00 / Cr 1100 46.00**. The Stripe feed's
  line +46.00 on 1050 (ST3's way) is offered that payment as its exact
  match, and Stripe's fee line is coded as in ST3.
- **WC3** A coupon and shipping: order **#2002**, paid 3 Oct by stripe, 3 ×
  Wax melts with line `total` 19.13 after a coupon (tax 2.87),
  shipping `total` 6.00 (tax 0.90), order total **28.90**. Invoice lines
  Wax melts 19.13 GST and Shipping 6.00 GST: **Dr 1100 28.90 / Cr 4000
  25.13 / Cr 2100 3.77**; payment into 1050.
- **WC4** Direct bank transfer: order **#2003**, on-hold, created
  2026-10-04T02:00Z, `bacs`, 1 × Large candle total 20.00 tax 3.00 = 23.00,
  no `date_paid`. Invoice INV-0003 on 4 Oct for **23.00**, owing:
  **Dr 1100 23.00 / Cr 4000 20.00 / Cr 2100 3.00**, no payment. On 6 Oct
  the bank feed brings +23.00 "A NGATA 2003" into 1000 and it's matched to
  INV-0003 (BK4). WooCommerce then marks  processing with
  `date_paid`: nothing more is posted.
- **WC5** A partial refund of WC2: refund 7001 on 2026-10-05T22:00Z,
  `amount` 23.00, 1 × Large candle (−20.00, tax −3.00). Each refund line
  is matched to the order line its `_refunded_item_id` names (the same product on two lines at different prices is refunded from
  the right one), or by product when it has none. Credit note CN-0001
  on 6 Oct against INV-0001: **Dr 4000 20.00 / Dr 2100 3.00 / Cr 1100
  23.00**, refunded from 1050: **Dr 1100 23.00 / Cr 1050 23.00**. A refund
  whose lines come to 23.00 but `amount` 20.00 posts nothing; the log
  shows both.
- **WC6** WooPayments: order **#2004**, paid 7 Oct by
  `woocommerce_payments`, 46.00: invoice as WC2, payment into **1060**.
  WooPayments' deposit of **44.62** (46.00 less a 1.38 fee in this example) lands in 1000
  on 9 Oct; you reconcile the bank line as a transfer from 1060 (44.62) and
  code the 1.38 fee from 1060 to 6020 by hand. 1060 is then 0.00.
- **WC7** Cancelled:  on-hold by `bacs` (23.00, INV-0005 owing) is
  cancelled in WooCommerce on 8 Oct with nothing paid: INV-0005 is voided
  (its journal reversed). Had 10.00 been matched to it, nothing changes
  and the log says "INV-0005 has payments or credit against it; deal with
  it in Tohyee." , pending then failed, gets a sales order while
  pending (as SPC20) that's cancelled when it fails; nothing reaches the
  ledger.
- **WC8** Unmapped method:  paid by `cod` (Cash on delivery), not
  mapped: nothing posted; logged "Choose where cod (Cash on delivery)
  payments go in the WooCommerce settings." Mapping cod to Left owing and
  syncing again posts it once, as WC4.
- **WC9** Webhooks: an `order.updated` delivery signed with the webhook
  secret brings it in once; the same `X-WC-Webhook-Delivery-ID`
  again is "Already handled"; a wrong signature is refused (401) and
  nothing changes.
- **WC10** Refused: an order in AUD; an order with a `fee_lines` surcharge;
  an order whose lines, shipping and tax come to 46.00 but `total` is
  45.00. Each is logged with the reason and nothing is posted.

Built (tenant migration 0105). Tests:
`tests/integration/woocommerce-orders.test.ts` and
`tests/unit/woocommerce.test.ts` (WC1-WC10).

**Questions for the owner (WooCommerce)**, answered 5 Oct 2026: examples
approved; surcharges refused for now; a cancelled bank-transfer order's
unpaid invoice is voided; SKU and email matching is enough for now. What
was asked:

1. **Surcharges** (`fee_lines`, e.g. a card fee added at checkout): refuse
   for now (proposed), or post them to a chosen account?
2. **Cancelled bank-transfer orders:** void the unpaid invoice (proposed)?
3. **Products:** lines use the Tohyee item whose code is the SKU; there's
   no product or customer sync from WooCommerce like Shopify's stage 1
   (proposed for now). Is that enough?

### Shopify's read-only extras (following common practice, not yet reviewed)

The owner, 2 Nov 2026: bring in stock levels, shop stats, discounts, gift cards
and fulfilments, read-only, for Analytics; never change Tohyee's stock from
Shopify; post nothing new. The rest is our choice,
following other accounting and ERP software where they have something, **not yet reviewed
by the owner**. **None of this has been tried against a real store**; the tests
use made-up responses in the shapes of shopify.dev's 2026-10 reference.

Setup: Glenmore Ltd as SPC11 (posting on from 1 Oct 2026), store
glenmore.myshopify.com. Shopify locations **61 Dunedin workshop** and **62
Otago Farmers Market**. Items GIFTBOX (a stock item, SPC17) and CANDLE-L
(non-stock) linked by the product sync.

- **SPD1** Stock levels (`read_inventory`, `read_locations`): Shopify
  says GIFTBOX has on hand 7 (available 5) at 61 and 2 (available 2) at
  62; CANDLE-L 12 at 61; an untracked sticker isn't kept; a bundle with no
  SKU is kept but unmatched. Tohyee keeps these as Shopify said them,
  replaced at each read (hourly, or Sync now). **No journal, no stock
  movement.**
- **SPD2** The difference view: Tohyee bought 10 gift boxes (bill B-1, 10
  × 12.00, Dr 1400 120.00). The view shows **GIFTBOX: Shopify on hand 9
  (7 + 2), available 7, Tohyee on hand 10, "Shopify has 1 fewer"**;
  CANDLE-L "Tohyee doesn't count its stock"; the bundle "No matching
  item". Reading Shopify again leaves Tohyee's stock (10 at 120.00) and
  the ledger exactly as they were.
- **SPD3** Shop stats (`read_reports`): the first read asks ShopifyQL for
  the last 90 days (then 30, at most every 6 hours): 1 Oct **120
  sessions, conversion 2.5, 3 orders, gross 120.00, net 110.00**; 2 Oct 80
  sessions, 1.25, 1 order, 40.00, 40.00; by product (Large candle net
  75.00, Wax melts 35.00) and by channel (Online Store 70.00, Point of
  Sale 40.00). When Shopify later says 2 Oct had 2 orders and 63.00, that
  day is replaced.
- **SPD3a** Where visits and sales came from (built by Claude 7 Dec 2026
  at the owner's request; the two questions were tried against a real
  store). The same read also asks ShopifyQL for sessions by day, kind of
  source and name, and for orders and sales by the day, kind and name of
  the order's visit. 1 Oct: **search / google 50 sessions, 2 orders, net
  75.00**; direct / (none) 70 sessions and no orders; (none) / instagram
  1 order, net 35.00 and no sessions. Shopify leaves the kind or the name
  empty for some: a direct visit has no name, and an order can carry a
  name with no kind; those read "(none)" and are not guessed. Analytics
  has them as `shopify_visits_by_source`. Shopify can't tell a paid
  Google ad from an unpaid search result here, and holds no ad spend,
  clicks or impressions: those are Google's. A store connected before
  this gets the last 30 days at its next read, not 90.
- **SPD4** Shopify refuses shop reports (no level 2 protected customer
  data approval; `ACCESS_DENIED`): the log says "Shopify hasn't approved
  shop reports for this app yet…", the connection stays Connected with no
  error, and the order, stock, discounts and gift cards still come in. It
  isn't asked again for 6 hours.
- **SPD5** Discounts (`read_discounts`): code **MELT5** (amount off 5.00,
  active, used 14 times), automatic **Spring 10% off** (10, expired 30
  Sep, used 31), code **FREESHIP** (free shipping, scheduled). Order
   (SPC12) brings in **MELT5, 5.00 off**. The ledger is
  the same with or without the discount scopes: SPC12's invoice and
  payment only.
- **SPD6** A discount's amount on an order is what Shopify allocated from
  it: 2.50 + 2.50 on two lines = 5.00 for code MELT5; 1.00 on a line +
  1.50 on shipping = 2.50 for an automatic 10%.
- **SPD7** Gift cards (`read_gift_cards`, `read_gift_card_transactions`):
  card ending **7XQ2**, 50.00 issued 1 Oct, balance 30.00, expires 1 Oct
  2027, a debit of **−20.00** on 5 Oct; card ending **K9MD**, 25.00,
  disabled 4 Oct. Only the last 4 characters are kept; the full codes
  aren't asked for and aren't anywhere in Tohyee. Nothing is posted (gift
  cards sold are still refused by order posting, SPC23).
- **SPD8** Credits are positive, debits and cash outs negative, whatever
  sign Shopify sends.
- **SPD9** Fulfilment and shipping (comes with `read_orders`): 
  shipped by **NZ Post, tracking NZ123456789**, delivered 5 Oct, order
  FULFILLED, **shipping charged 6.90**. With
  `read_merchant_managed_fulfillment_orders` its fulfilment order status
  (CLOSED) comes too.
- **SPD10** Shopify refuses fulfilment orders (approval required): the
  first order is asked again without them, later orders aren't asked,
  the log says so, are posted as usual with their
  shipments and shipping charged.
- **SPD11** Analytics › Shopify: Refresh now copies Tohyee's own data
  (no call to Shopify) into 16 `shopify_*` tables. `shopify_orders` shows
   as **INV-0001, total 28.90, discounts 5.00, shipping 6.90,
  FULFILLED**, with the customer as a contact ID only;
  `shopify_gift_cards` shows ends_with 7XQ2 and K9MD; `shopify_stock` puts
  Tohyee's on hand on one row per variant, so a sum doesn't double it.
  With no store ever connected, Refresh now says so.
- **SPD12 Abandoned checkouts** (built by Claude 30 Nov 2026, following
  common practice, not yet reviewed). The owner wants to see carts people
  left. With `read_orders` (already given for orders), each sync reads the
  checkouts started in the last 90 days and not finished: #C7001 on 2 Oct,
  1 x Paw print pendant and 2 x Impression kit, total 89.00, code
  WELCOME10 typed in, customer 3301. Read once an hour at most, like stock.
  Nothing is posted.
- **SPD13** A checkout finished later (#C7002) keeps its row with its
  completed time, and shows `recovered` true. Older checkouts stay as
  history after they pass 90 days. The customer is by Shopify's id and the
  contact ID only: Tohyee doesn't ask for the name, email, address or the
  recovery link.
- **SPD14 Email sign-ups.** With `read_customers` (already given for
  customers), each sync reads every customer's email marketing state
  (subscribed, not_subscribed, unsubscribed, pending) and when it changed,
  with their lifetime orders and amount spent as Shopify counts them.
  Never the email address itself: that's on the contact.
- **SPD15 Signed up and never ordered.** In Analytics,
  `shopify_customers where subscribed and orders = 0` is customer 3301:
  the people who took the sign-up offer and haven't bought. A shared
  sign-up code can't say who was given it; who signed up is the nearest
  Shopify knows. `shopify_abandoned_checkouts` and `shopify_customers` join
  to contacts by `contact_id`, so the AI can add them to the CRM (CAI3).

### The next sales platform (stage 7)

Stripe sales, Square, Amazon, eBay, Etsy and PayPal sales remain. Each
posts orders as Shopify and WooCommerce do (no summary mode).
Not decided which comes next. Glenmore sells on Shopify; Stripe and PayPal
are already connected for payments, so:

- **Stripe sales** would treat each Stripe charge not linked to a Tohyee
  invoice as a sale (an invoice and its payment), reusing the Stripe login.
- **Etsy** suits handmade goods (Etsy's API needs an approved app; not
  checked whether it's available to a self-hosted install).
- **Square** suits in-person sales at markets.

Question for the owner: which one next, and is it one Glenmore uses?

Answered (8 Oct 2026, the suggestion): no new platform yet; first check the
Shopify connection against Glenmore' real store, the one thing the audit
found never checked.

Answered again (Codex, delegated by owner): validate and finish Shopify first, then the existing
WooCommerce gaps; Square was to be next, but the owner left it
out on 20 Oct 2026 because Square doesn't take card payments in New
Zealand. Still not checked against a real store.

## Where Shopify orders go (SHP1-SHP5; 23 Nov 2026; following common practice, not yet reviewed)

Tested in `tests/integration/shopify-extras.test.ts` and
`tests/unit/shopify-extras.test.ts`. A made-up candle shop sells through
Shopify; #1001 goes to Dunedin and #1002 to Palmerston North.

- **SHP1 Only the place.** Each order keeps the region from its shipping
  address as Shopify names it (Shopify's province, e.g. Otago), the town or
  city, and the country code: #1001 is Otago, Dunedin, NZ. Never the street,
  postcode or name. Spaces are trimmed and the country code is upper case. An
  order with no shipping address (a pickup), or one whose address Shopify
  keeps back, has no place.
- **SHP2 Kept up to date.** Each time an order is read, its place is what the
  order says now, so a changed address changes it. Nothing is posted: it's
  only for reports.
- **SHP3 Older orders too.** Orders brought in before this have no place yet.
  Each sync asks Shopify where up to 500 of them went, 100 to a question
  (about 1 point an order). Each is asked about once: one Shopify no longer
  has is marked read with no place. If Shopify can't answer, the sync carries
  on, the log says so, and the next sync tries again.
- **SHP4 In Analytics.** Shopify orders has shipping_region, shipping_town and
  shipping_country, so a filled map of NZ regions can be grouped by
  shipping_region (Shopify's "Manawatu-Wanganui" is Manawatū-Whanganui).
- **SHP5 Towns on the district map.** shipping_town on a district map matches
  city and district names (Dunedin is Dunedin City). A town that isn't a
  district (Mosgiel, say) doesn't match and is listed as not on the map.

## Sales platform fixes: stock, payouts and missed orders (SPF1-SPF12; 25 Nov 2026; following common practice, not yet reviewed)

Made-up store as in SWS1: GST registered, prices include GST, clearing
account 1010, bank 1000, sales 4000, Income in advance 2350. Gift box
(GIFTBOX) is a stock item with purchase price 20.00 unless said otherwise.
Tested in `tests/integration/sales-platform-negative-stock-sent.test.ts`,
`tests/integration/sales-platform-stock-later.test.ts` and the other
`tests/integration/sales-platform-*.test.ts` files named below.

- **SPF1 Sales when sent follows Allow negative stock.** Sales when sent is
  on and Allow negative stock is on. #1001 (one gift box, 115.00) is paid on
  1 Nov and held in 2350. Shopify marks it sent on 3 Nov with nothing on
  hand: Dr 2350 **100.00** / Cr 4000 **100.00**, and the box goes out at its
  purchase price (ST11), Dr cost of goods sold **20.00** / Cr inventory
  **20.00**, leaving **-1 worth -20.00**, as an invoice would. With negative
  stock off, the order waits, its log line says what to do (enter a bill
  that receives the stock, add it with a stock adjustment, or turn on Allow
  negative stock in Organisation settings), and the store's stuck-stock
  warning lists it with the orders not yet invoiced.
- **SPF2 Stock that can't be backdated moves on the earliest day allowed.**
  Tohyee doesn't re-cost stock, so it never moves stock before an item's
  latest movement. #1001 is paid on 1 Nov with no gift boxes on hand
  (negative stock off), so it waits. On 25 Nov a bill brings in 5 boxes at
  10.00. At the next sync #1001 is invoiced on **1 Nov** (the day it was
  paid, so its GST is in the right period): Dr 1010 34.50 / Cr 4000 30.00 /
  Cr GST 4.50. Its box goes out on **25 Nov**, the earliest day allowed, in
  a journal of its own: Dr cost of goods sold **10.00** / Cr inventory
  **10.00**, dated 25 Nov. The movement and the sync log say plainly that the
  stock moved later because stock can't be backdated. Stock is **4 worth
  40.00**, the same as the inventory account on every date. The same goes
  for a restocked refund and for stock sent under Sales when sent. Stuck
  orders are tried again oldest first (by the day they were placed), up to
  50 a sync. Voiding such an invoice later is refused while other stock has
  moved since, as for any invoice (ST4).
- **SPF3 A payout whose deposit is already in the books.** Before posting a
  payout, Tohyee looks on the bank account it's paid into for its deposit:
  the payout's net, dated from 3 days before the payout to 10 days after.
  Payout 70001 (net **49.38**, fees **2.52**) on 7 Oct. The store hadn't
  given the payout scopes, so the 49.38 deposit on 8 Oct was reconciled by
  hand with a transfer from 1010 to 1000 (SPR9). Once the scopes are given,
  the payout **links to that transfer** and isn't posted again; only its
  fees are: Dr 6020 **2.52** / Cr 1010 **2.52**. Bank 1000 stays **49.38**,
  the same as the statement, and 1010 is **0.00**. If what's there isn't
  sure (the deposit's statement line was reconciled to something else, such
  as a receive money coded to sales, or there's more than one candidate),
  the payout isn't posted: its log line says it needs a person, what was
  found and what to do (record the fees by hand if the deposit is right, or
  undo the hand entry and choose Try again on payouts). A withdrawal is
  posted as before.
- **SPF4 Payouts doubled before SPF3 (read-only).** A payout posted before
  SPF3 may sit beside the same deposit entered by hand: the payout's
  transfer isn't reconciled, and a transfer made by hand from the clearing
  account to the same bank, for the same amount and in the same days, is.
  The bank account is then higher than its statement by that amount. Each
  such payout is listed in the store's status (and to the AI) and once a day
  in the sync log, for a person to check and void the entry that's wrong.
  Nothing is voided or changed by Tohyee.
- **SPF5 A full read of orders reads them all.** A store first read with
  Shopify's 60 days gives read_all_orders later (SPC48), with 210 orders
  from August. A sync reads at most 200 orders, so the full read goes on
  from the last order it read at the next sync, until it reaches the end.
  All **210** are invoiced, and only then does the "orders weren't read"
  warning go. A full read that no longer reaches back to the same day (the
  start date moved again) starts again from the beginning.
- **SPF7 The start date moved back reads payouts again too.** Posting starts
  on 1 Oct; the start date is then moved back to 1 Sep. The September
  orders are read and invoiced (SPC48), and now so are the payouts issued
  from 1 Sep: a payout already posted is skipped, and one whose deposit is
  already in the books by hand is linked or held for a person (SPF3). The
  clearing account is back to **0.00** once September's payout is posted.
- **SPF9 WooCommerce prices that include GST.** WooCommerce sends each
  line's total before tax and its tax beside it, each rounded to the cent.
  For a store whose prices include tax (the order says
  `prices_include_tax`), each line and shipping now comes in as its total
  **plus** WooCommerce's tax, and the invoice is tax inclusive. A $10.00
  product sent as 8.70 + 1.30 is a 10.00 line: GST **1.30** (3/23 of
  10.00), net **8.70**, the same as WooCommerce's tax, and the invoice comes
  to the order's 10.00. Before, GST was worked out again on 8.70 (1.31) and
  about one round price in seven was refused for not adding up. A store
  whose prices are entered before tax is as WC (tax exclusive). Refunds
  follow the order. If WooCommerce's tax on a line ever differs from
  Tohyee's by a cent (WooCommerce set to round tax on the order's subtotal),
  the invoice still comes to the order's total and the log notes both.
- **SPF10 One bad order doesn't stop the rest.** Shopify answers #1002 with
  an error. #1001 in the same sync is still invoiced, #1002 gets a note
  ("couldn't be read this time; it's read again at the next sync"), and
  the next sync reads again from #1002, so it comes in once Shopify
  answers. An order or payout that fails in an unexpected way while posting
  is logged and tried again, and doesn't undo the others. Only the store
  refusing Tohyee's login pauses it after three syncs in a row (SPR15); an
  outage fails the syncs but they keep running, and the first sync that
  works clears the failures.
- **SPF8 Every held order is read again in turn.** A made-to-order shop has
  30 paid orders held under Sales when sent, none changed since. Each sync
  reads again the 25 held orders read longest ago and notes when it read
  them, so two syncs read all 30 (before, the same 25 oldest were read
  every time, and a fulfilment on the others could be missed).
- **SPF11 A 0.00 line in an MT940 or CAMT statement.** A statement with a
  115.00 credit and a 0.00 card check: the 0.00 line moves no money, so it's
  skipped, as OFX and QIF already do. The preview says 1 new line and the
  import adds 115.00. In a folder or mailbox feed, a file that fails to
  import in any unexpected way is now recorded as a failed file with a
  plain reason, and the feed goes on to the next file (BF rules).
- **SPF6 A restocked refund of a line held after it was invoiced.** As
  SWS12: the pendant's stock came off with the invoice (cost of goods sold
  **20.00**), then 130.00 was moved to Income in advance. Before anything
  is sent, Shopify refunds the pendant (115.00) and puts it back in stock.
  The credit note's line comes out of 2350 (**100.00**) as SWS5, and now
  carries the item, so the pendant comes back into stock at the cost it
  went out at (ST5): Dr inventory **20.00** / Cr cost of goods sold
  **20.00**. Stock is back to 1, the same as Shopify's. A line held from
  the start (its stock never left) is as SWS5, with no item. Lines held
  after invoicing before this change don't know their item, so they're as
  before.
- **SPF12 Smaller fixes.** The AI's payout and deposit report runs to
  today in New Zealand by default (at 9am on 26 Nov it includes 26 Nov, not
  just up to 25 Nov, the date in UTC). A WooCommerce sync reads from a
  second before the last order it read, so an order changed in that same
  second isn't missed. The nightly Analytics load no longer waits for a load
  that has been "running" for more than an hour (one cut off by a restart),
  and the Analytics copy of the books reads every table from the same
  moment.

## Shopify shipments cancelled after they were counted (SPF13-SPF20; 26 Nov 2026; following common practice, not yet reviewed)

The owner decided that when a Shopify fulfilment (a shipment) is cancelled
after Sales when sent counted it, Tohyee reverses it: the sale goes back to
"paid, still to send". The details below follow common practice and are not
yet reviewed. This changes SWS8 for a fulfilment Tohyee had already counted;
one cancelled before Tohyee counted it still counts for nothing. Tested in
`tests/integration/sales-platform-cancelled-fulfilment.test.ts`.

Made-up store as in SWS1: GST registered (invoice basis), prices include
GST, clearing account 1010, sales and shipping 4000, Income in advance 2350,
inventory 1400, cost of goods sold 5000. Order #1001, paid on 1 Nov:
Paw pendant (a stock item, cost **20.00**) **115.00**, Impression kit (not
stock) **23.00** and shipping **11.50**; total **149.50**, GST **19.50**.
It's invoiced on 1 Nov with **130.00** held in 2350 (SWS1).

- **SPF13 A shipment cancelled.** Shipment A on 3 Nov sends the pendant and
  the kit: Dr 2350 **130.00** / Cr 4000 **130.00** (pendant 100.00, kit
  20.00, shipping 10.00 with the first thing sent), and the pendant comes
  out of stock, Dr 5000 **20.00** / Cr 1400 **20.00** (SWS2-SWS3). On 5 Nov
  the shipment is cancelled in Shopify. At the next sync (or the order's
  webhook) Tohyee undoes exactly what counting A did, dated **3 Nov**, the
  day A was counted, because the sale should never have counted: Dr 4000
  **130.00** / Cr 2350 **130.00**, and the pendant comes back into stock at
  the cost it went out at, Dr 1400 **20.00** / Cr 5000 **20.00**. Sales are
  **0.00**, 2350 holds **130.00** and stock is **1 worth 20.00** again. GST
  doesn't move: it was counted on the invoice when the order was paid, and
  the invoice and the payment still stand, so the GST return is the same on
  either the invoice or the payments basis. The order is back on Sales ›
  To send and in the held orders list (and the AI's list_held_orders) with
  **130.00** held, and Mark as sent (mark_order_sent) works on it again. The
  sync log says: "#1001: shipment A was cancelled in Shopify, so what it
  sent is back to paid, still to send: 130.00 moved from sales back to
  Income in advance, and 1 Paw pendant back into stock."
- **SPF14 Seen twice, then sent again.** The same cancellation seen again
  at the next sync, or in a webhook, reverses nothing more. When the
  pendant and kit go in a new shipment B on 7 Nov, B is counted as usual on
  7 Nov: Dr 2350 **130.00** / Cr 4000 **130.00**, and the pendant out of
  stock at **20.00**.
- **SPF15 Only the cancelled shipment.** Two pendants (**230.00**,
  **200.00** net), the kit and shipping; total **264.50**, held **230.00**.
  Shipment A (3 Nov) sends one pendant and the kit: **130.00** to sales
  (with the shipping). Shipment B (4 Nov) sends the second pendant:
  **100.00**. B is cancelled: Dr 4000 **100.00** / Cr 2350 **100.00**, dated
  4 Nov, and one pendant back into stock at 20.00. A's lines aren't
  touched, and the shipping stays in sales because A still stands. If A is
  cancelled instead, **120.00** (pendant and kit) goes back and the shipping
  stays, because B still stands. Once no counted shipment is left standing,
  the last one cancelled takes the shipping back too (**10.00**), so it
  counts again with the next thing sent.
- **SPF16 Not GST registered.** The same order for an organisation that
  isn't registered: the invoice is **149.50** with no GST, and 2350 holds
  the full prices, **149.50** (pendant 115.00, kit 23.00, shipping 11.50).
  Shipment A counts **149.50** to sales; when it's cancelled, Dr 4000
  **149.50** / Cr 2350 **149.50**, and the pendant comes back at **20.00**.
  No GST anywhere.
- **SPF17 A locked period.** Paid 1 Oct, shipment A counted on 3 Oct
  (**130.00** to sales, the pendant out at 20.00). October's GST return is
  filed and the books are locked up to 31 Oct. A is cancelled on 4 Nov.
  October's journals aren't changed or voided. The reversal is dated
  **1 Nov**, the earliest day allowed: Dr 4000 **130.00** / Cr 2350
  **130.00**, and the pendant back into stock on 1 Nov at 20.00. The
  journal and the sync log say plainly that it's dated 1 Nov, not 3 Oct,
  because the books are locked up to 31 Oct. Stock that can't go back to
  that day (the item moved since) comes back on the earliest day allowed,
  as SPF2.
- **SPF18 Refunds and a cancelled shipment: never reversed twice.** Which
  came first is Shopify's own time for each (the refund's time and the time
  the shipment was last changed).
  - *Cancelled, then refunded.* A is reversed as SPF13. The pendant is then
    refunded (115.00): it's unsent, so it comes out of 2350 as SWS5, Dr 2350
    **100.00**, Dr GST **15.00** / Cr 1010 **115.00**, with nothing from
    stock (the pendant is already back). 2350 holds **30.00**; sales
    **0.00**.
  - *Refunded, then cancelled.* After A was counted the pendant is refunded
    and restocked: as SPC14, Dr 4000 **100.00**, Dr GST **15.00** / Cr 1010
    **115.00**, and the pendant back into stock. A is then cancelled. The
    pendant was refunded already, so only the kit and the shipping go back:
    Dr 4000 **30.00** / Cr 2350 **30.00**, and no stock moves. Sales
    **0.00**, 2350 **30.00**, stock **1 worth 20.00**: the pendant comes out
    of sales once and back into stock once. The same when both happen
    between two syncs: they're dealt with in Shopify's order. (The pendant's
    stock left when it was sent, not with the invoice, so the credit note
    carries no item and the pendant comes back against what was sent, at
    the cost it went out at. Before this change a restocked refund like
    this was refused at every sync.)
  - *Part refunded.* Two pendants sent in A, one refunded and restocked
    after A was counted, then A cancelled: one pendant (**100.00**) goes
    back to 2350 and one back into stock; the refunded one stays refunded.
    The rule: a cancelled shipment takes back at most what's still counted
    as sent and not refunded from sales on each line.
  - *An amount refunded, not a quantity.* A goodwill refund (57.50) on the
    pendant after A was counted comes out of sales (SPC14). If A is then
    cancelled, the pendant's full **100.00** goes back to 2350 and sales
    show **50.00** less until it's sent again, when the 100.00 comes back
    and the pendant's sales are **50.00**.
- **SPF19 Orders held after they were invoiced.** For an order held after
  invoicing (SWS12-SWS14), the stock came off with the invoice, so a
  cancelled shipment moves the sale back to 2350 but no stock, as sending it
  moved none. A shipment Shopify had already sent before Sales when sent
  applied to the order was counted by the invoice, not out of 2350, so
  nothing is reversed: the sync log says so and asks a person to check it.
  Shipments counted before this change are reversed the same way, at each
  line's average amount counted per item.
- **SPF20 WooCommerce.** Sales when sent isn't available for WooCommerce
  (SWS9): its sales count when they're invoiced, and an order moved back
  from completed to processing changes nothing in Tohyee. So there's
  nothing to reverse, and it isn't covered.
