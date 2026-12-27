# Worked examples: Analytics

Part of the [worked examples](../ACCOUNTING-EXAMPLES.md): how they work, and
which file has which area.

## Analytics: Tohyee's own books and CRM (examples AB1-AB10)

 Nothing is
posted or changed.

The owner's answers (3 Oct 2026): the data comes from the organisation's own
database and must be **the same data** (every row and amount as it is
there); the analytics figures don't have to be made to match report totals.
Whether a figure shows as positive or negative is decided by the dashboard
tile and the dataset, not built into the copy. Pay run lines are copied
without employee names.

**Rules:**

- The copy is taken in one read-only transaction, so every table is from the
  same moment. It's refreshed nightly with the CSV sources (after 04:00) and
  by "Refresh now"; between refreshes the tables don't change, and the Data
  sources page shows when they were copied.
- Table names start with `tohyee_` and stay the same between versions (new
  columns can be added; none are renamed or removed). CSV sources can't use
  the `tohyee_` prefix.
- Money is exact (`DECIMAL(18,2)`), in the organisation's currency (foreign
  documents at their base amounts, as the ledger has them), with the
  document's own currency and amount alongside.
- **`tohyee_ledger_lines`**: one row per posted journal line, with the
  posting date, journal number, source (invoice, bill, bank, manual journal
  and so on), account code, name, class and type, contact, description,
  tracking (one column per tracking category), debit, credit and `amount`
  (debit - credit), and the account's built-in role as `system_account`
 . Lines of pay run journals have no contact and the
  description "Pay run" (no employee names).
- **`tohyee_invoices`, `tohyee_invoice_lines`, `tohyee_bills`,
  `tohyee_bill_lines`**: approved and voided documents (never drafts), with
  status, dates, contact, net, GST and total, and each line's item, account,
  tax code and tracking.
- **`tohyee_contacts`** (with address, region and custom fields as columns)
  and **`tohyee_items`**.
- With the CRM on: **`tohyee_crm_companies`**, **`tohyee_crm_opportunities`**
  (stage, amount, expected close, owner, won/lost) and
  **`tohyee_crm_activities`**, and since the CRM's reporting
  tables (AB11).
- With Farming on: **`tohyee_farm_paddocks`**,
  **`tohyee_farm_fertiliser_products`**,
  **`tohyee_farm_fertiliser_plan_lines`**,
  **`tohyee_farm_fertiliser_applications`** and
  **`tohyee_farm_fertiliser_bill_links`**. They hold the rows as recorded,
  with nothing worked out. A query over them gives FB4's 46.0 and 42.9 kg
  N/ha, and joined to `tohyee_bill_lines` gives FB3's 2,730.00 and FB5's
  875.00 (`tests/integration/farming-fertiliser.test.ts`).
- A dashboard value can be shown **the other way round** (each amount
  negated), so credits such as sales can show as positive.

Setup: the journals under "Custom reports" (CR1): owner funds 5,000.00 on
1 Mar 2026; sales of 500.00 (20 Mar), 1,000.00 (10 Apr), 1,500.00 (12 May)
and 1,200.00 (8 Jun); accounting fees 100.00 (15 Apr) and 250.00 (20 Jun);
cost of goods sold 400.00 (13 May) and 300.00 (9 Jun); interest 20.00
(30 Jun). All through 1000 Business bank account.

- **AB1** After a refresh, `tohyee_ledger_lines` has **20** rows (10
  journals, 2 lines each), each with the same date, account, debit and
  credit as in the ledger, and the sum of `amount` is **0.00**.
- **AB2** The 4000 Sales lines for June 2026 sum to `amount` **-1,200.00**
  (a credit); shown the other way round, **1,200.00**.
- **AB3** Lines for 5000 Cost of goods sold in June sum to **300.00**.
- **AB4** 4000 Sales by month, the other way round: Mar 2026 **500.00**, Apr
  **1,000.00**, May **1,500.00**, Jun **1,200.00**.
- **AB5** Lines for 1000 Business bank account up to 30 Jun 2026 sum to
  **8,170.00**.
- **AB6** Invoice I1 (2 x 50.00 at 15% exclusive): `tohyee_invoices` has net
  **100.00**, GST **15.00**, total **115.00**, status approved. A draft
  invoice isn't copied. A voided invoice is copied with status voided and
  its void date; its ledger lines (the posting and the reversal) are both in
  `tohyee_ledger_lines`, so they net to 0.00.
- **AB7** A zero-rated USD invoice for USD 100.00 at **1.60** (as in the
  foreign-currency examples, MC): net in the organisation's currency
  **160.00**, with currency **USD** and amount **100.00** alongside.
- **AB8** Posting a new sales journal of 300.00 on 1 Jul 2026 doesn't change
  the copied tables until the next refresh; after it, the July 4000 Sales
  lines sum to **-300.00**.
- **AB9** With the CRM off, no CRM tables are copied (and any from before
  are removed). With it on, an opportunity of 5,000.00 in stage Proposal is
  copied with its stage, amount and expected close date.
- **AB10** A pay run's wages journal is copied as lines on the wages and
  bank (or wages payable) accounts with no contact and the description
  "Pay run".
- **AB11** (Codex, delegated by owner, not yet reviewed) With the CRM on, the copy also has
  **`tohyee_crm_leads`**, **`tohyee_crm_campaigns`**,
  **`tohyee_crm_campaign_members`**, **`tohyee_crm_sequences`**,
  **`tohyee_crm_sequence_enrolments`**, **`tohyee_crm_sales_emails`**,
  **`tohyee_crm_deal_products`** and **`tohyee_crm_tasks`**, and
  `source_campaign` on opportunities and record ids on activities. The
  campaign "Pet expo" (budget **800.00**, actual cost **650.50**) is copied
  exactly; Aroha Ngata's lead is copied as converted with source campaign
  Pet expo and owner Ruby Rep, without her email or phone, and the deal made
  from her keeps Pet expo; DS7's lines on "Clinic keyrings" are copied as
  **450.00** (20 x 25.00 less 10%) and **50.00**, excluding GST, adding to
  the deal's **500.00**; a sales email is copied with its date and sender
  but no address, subject or words, and one still sending isn't copied.
  With Accounting off, only the `tohyee_crm_*` tables are copied. Tested in
  `tests/integration/analytics-crm-tables.test.ts`.

## Analytics: built-in values on the books copy (examples BM1-BM4; following common practice, not yet reviewed)

An issue asked for ready-made values on the books copy so a dashboard is a
few clicks: Sales, Cost of sales, Gross profit, Gross margin %, Operating
expenses, Net profit, Accounts receivable, Accounts payable, Cash in bank and
Days to get paid. The owner hasn't said how each is worked out, so they follow
the profit and loss Tohyee already has (which following common practice: trading
income, cost of sales, gross profit, other income, operating expenses, net
profit) and other accounting software's balance sheet and "average debtors days".
**following common practice, not yet reviewed.** They read `tohyee_ledger_lines`, which
now also copies each account's built-in role as `system_account`
(accounts_receivable, accounts_payable, ...; blank for ordinary accounts).

**Rules:**

- **Sales**: lines on revenue-type accounts, the other way round (credits
  positive). **Other income**: other-income-type accounts, the other way
  round. **Cost of sales**: direct-costs accounts. **Operating expenses**:
  expense and depreciation accounts.
- **Gross profit** = Sales - Cost of sales. **Gross margin %** = Gross
  profit / Sales (shown as a percentage). **Net profit** = Gross profit +
  Other income - Operating expenses. In these, a value with no lines counts
  as 0.00.
- **Accounts receivable** and **Accounts payable** are the balances of the
  accounts receivable and payable control accounts (payable the other way
  round, so it shows positive); **Cash in bank** the balance of bank-type
  accounts. A balance counts every line up to the dashboard's To date,
  whatever the From date, and can't be grouped by month.
- **Days to get paid** = Accounts receivable at the To date x the days from
  From to To / Sales for those dates (receivables over average sales a
  day). Without both dates it has no value. Receivables include GST and
  sales don't, as in the usual figure as it's commonly described; this wasn't
  checked against other accounting software itself.
- Values are exact: divisions to 6 decimal places, rounded half up; dividing
  by zero gives no value.

Setup: AB's journals (CR1), AB6-AB7's invoices (3 July: I1 115.00 including
GST to Koru Ltd; a USD invoice of 160.00; one voided on 5 July), AB8's
sale of 300.00 on 1 July and AB10's 900.00 pay run on 10 July.

- **BM1** 1 March to 30 June 2026: Sales **4,200.00**, Cost of sales
  **700.00**, Gross profit **3,500.00**, Gross margin **83.3%** (0.833333),
  Other income **20.00**, Operating expenses **350.00**, Net profit
  **3,170.00**, the same as the profit and loss for those dates.
- **BM2** 1 to 30 June 2026: Cash in bank **8,170.00** (everything to 30 June,
  as AB5); no receivables or payables.
- **BM3** July 2026: Sales **560.00** (100.00 + 160.00 + 300.00; the voided
  invoice nets to nothing), Operating expenses **900.00**, Net profit
  **-340.00**, Accounts receivable at 31 July **275.00** (115.00 + 160.00),
  Cash in bank **7,570.00**, Days to get paid 275.00 x 31 / 560.00 =
  **15.2** (15.223214).
- **BM4** With no dates: Days to get paid has no value, and Cash in bank is
  every line (**7,570.00**). Cash in bank grouped by month is refused.

Tested in `tests/integration/analytics-books.test.ts`.

## Analytics: what a value means, and joins that don't double count (examples MD1-MD6; following common practice, not yet reviewed)

An issue asked that values say what they count and that totals, balances,
currencies and joins can't quietly give wrong figures. The owner hasn't answered
how, so these follow common practice and the books copy's existing rules
(AB1-AB11, BM1-BM4). **following common practice, not yet reviewed.** They change no
accounting: nothing here is posted, and the books copy is unchanged.

**Rules:**

- A **calculated value** is worked out again for every total: each group,
  each subtotal and the totals row work the formula out from their own
  totals of the values it names, never by adding up or averaging the
  groups' results. An **average** in a total is of all the rows; smallest,
  largest and counts of different values are of all the rows too. A table's
  totals row uses the server's total of every row; with a Top N, or an
  answer cut at the row limit, only totals and counts of the rows shown are
  added and the rest are left blank.
- A value can be a **balance recorded on each date** (a snapshot, e.g. a
  daily bank balance export): in each period, the latest row (for each
  account, when it says "for each") is used and those are added; rows are
  never added across dates. As one figure it's each one's latest balance in
  the dashboard's dates. A period counts only balances recorded in it.
  (The books copy's own balances, BM2-BM4, add every ledger line up to the
  To date: that's a different kind, a balance of movements.)
- **Currencies**: a value whose rows name their currency (a `foreign_...`
  amount on a table with a `currency` column, as the books copy's
  `foreign_total` and `foreign_amount`, or a currency column chosen on the
  value) is never added across currencies. Where a group, subtotal or total
  would mix them it's blank, with a note saying to group or filter by the
  currency or use the amount in the organisation's currency (`total`,
  `amount`: converted at each document's rate, AB7). There's no other
  conversion.
- **Blanks and zero**: with no rows, a total, average, smallest or largest
  is blank, not 0.00, and a count is 0. In a formula, a value with no rows
  counts as 0.00 (BM rules); dividing by zero gives no value.
- **Joins**: a tile reads one table; Tohyee joins tables only in a shaped
  table's Merge step. A merge is refused when the other table has more than
  one row for a match (it would repeat this table's rows), and when this
  table has several rows for one match and a number would be brought in
  (the number would repeat on each). Rows with no match are counted and
  said.
- **Sales platforms**: a Shopify or WooCommerce order reaches Analytics
  only through what it became in the books (its invoice, payment and their
  journals). The books copy has no orders table, so an order and its
  invoice can't both be counted.

Setup: made-up tables loaded from CSV, as in the tests.

- **MD1** Margins: North sales **100.00**, gross profit **10.00**; South
  sales **300.00**, gross profit **90.00**. Gross profit / Sales by region:
  **10%** and **30%**. The total is 100.00 / 400.00 = **25%**, not the
  average of the two (**20%**). The average sale is **200.00** (of the two
  rows).
- **MD2** Balances recorded: Main **1,000.00** (1 June), **1,200.00**
  (2 June), **900.00** (30 June), **700.00** (15 July); Savings
  **5,000.00** (30 June). By month, for each account: June **5,900.00**
  (900.00 + 5,000.00; adding every row would give 8,100.00), July
  **700.00** (only Main has a July balance). As one figure for 1 June to
  31 July: **5,700.00** (Main 700.00 + Savings 5,000.00); for June alone
  **5,900.00**.
- **MD3** Invoices INV-1 USD **100.00** (NZD **160.00**), INV-2 AUD
  **50.00** (NZD **55.00**), INV-3 USD **20.00** (NZD **32.00**): the
  foreign total of all three is blank, with the note; by currency AUD
  **50.00** and USD **120.00**, and their totals row blank; filtered to USD
  **120.00**; the NZD total **247.00**. A pivot by currency shows AUD 50.00
  and USD 120.00 with its grand total blank.
- **MD4** Invoice INV-1 for **100.00** with three lines (30.00, 30.00,
  40.00): merging its lines into the invoices is refused (it would make
  INV-1's total **300.00**); merging the invoices into the lines to bring
  in the invoice number is allowed (the lines still add to **100.00**), but
  bringing in the invoice's total is refused; grouping the lines by invoice
  first and then bringing in the total is allowed (**100.00** and
  **100.00**). A merge where 1 of 2 rows has no match says "1 of 2 rows ...
  have no match".
- **MD5** Shopify order  (SPC11, **46.00** including GST) after a
  books copy refresh: `tohyee_invoices` has **1** invoice with reference
   for **46.00**, no table holds the order itself, and October's Sales
  is **40.00**.
- **MD6** With no rows: Sales blank, a count of rows **0**, and Sales /
  that count no value.

Tested in `tests/unit/analytics-measure-definitions.test.ts` (MD1-MD3,
MD6), `tests/unit/analytics-merge-checks.test.ts` (MD4) and
`tests/integration/sales-platform-orders.test.ts` (MD5).

## Analytics: field settings (examples FS1-FS3; following common practice, not yet reviewed)

An issue asked to sort by another column (month name by month
number), with a default summary and format per field, folders and
descriptions; another asked for month sorting in time reports. These follow
common practice for column properties. **following common practice, not yet
reviewed.** Nothing is posted.

Setup: sales Apr (month 1 of a 1 April year) 100.00 North, May (2) 50.00,
Jan (10) 30.00, Mar (12) 20.00, Feb (11) 1,000.00 North and 0.50 South.

- **FS1** Month names sorted by fy_month: **Apr, May, Jan, Feb, Mar** (A to
  Z would be Apr, Feb, Jan, Mar, May); newest first Mar, Feb, Jan, May,
  Apr. A running total goes in that order: 100.00, 150.00, 180.00,
  **1,180.50**, 1,200.50. Top 1 by value is still Feb (**1,000.50**). A
  month name with two month numbers can't be sorted by them.
- **FS2** Amount shown as money with no decimals: 1,000.50 shows as
  **$1,001** (display only; a chart's own format wins). A count of amounts
  or a share isn't shown in that format.
- **FS3** Folders and descriptions come with the table's fields (and a
  related table's fields keep their own).

Tested in `tests/unit/analytics-field-settings.test.ts` and
`tests/integration/analytics-field-settings.test.ts`.

## Analytics: relationships between tables (examples RL1-RL5; following common practice, not yet reviewed)

An issue asked for relationships (a simple star model) so a tile
can use fields from two tables, and another asked that joins never repeat
amounts (MD4). These follow common practice for many-to-one
relationships. **following common practice, not yet reviewed.** Nothing is posted.

Setup: invoices INV-1 (id 1, Kererū Café, total **100.00**) and INV-2 (id
2, Tūī Books, **50.00**); lines 30.00, 30.00 (P1) and 40.00 (2 × P2) on
INV-1, 50.00 (P2) on INV-2, 5.00 on a missing invoice 9 and 1.00 with no
invoice; products P1 Mug **30.00** and P2 Bowl **20.00**.

- **RL1** Lines related to their invoice (lines.invoice_id → invoices.id,
  named invoice): sales by invoice.customer Kererū Café **100.00** (3
  lines, 1 invoice), Tūī Books **50.00**, blank **6.00** (the 2 lines
  with no invoice), with the note "2 of 6 lines rows have no matching
  invoices row". Filtered to Kererū Café by product.name: Bowl **40.00**,
  Mug **60.00**.
- **RL2** The invoice's total on its lines is refused as a sum or average
  (it would be **300.00** for INV-1); its largest is **100.00**; quantity
  × product.price at list price for Kererū Café is **100.00**.
- **RL3** Invoices related to their lines is refused (invoice 1 has 3
  lines). If a reload gives invoices two rows for id 1, tiles using the
  relationship are refused until it's fixed; tiles that don't use it
  (sales by product: **66.00** and **90.00**) carry on.
- **RL4** The lines table lists invoice.number, invoice.customer,
  invoice.total, product.name and product.price (not the keys again).
- **RL5** Related fields are shown as "Customer › billing country".

Tested in `tests/unit/analytics-relationships.test.ts` and
`tests/integration/analytics-relationships.test.ts`.

## Analytics: calculated fields on a data source (examples CF1-CF6; following common practice, not yet reviewed)

An issue asked for calculated fields on a source, as reporting tools
commonly have. Not accounting: a formula on each row of a loaded table, shared by
reports. **following common practice, not yet reviewed.**

Setup: lines on 31 Mar 2026 (Kererū Café, north, 2 × 12.50 = 25.00), 1 Apr
2026 (Tūī Books, south, 10 × 150.00 = 1,500.00), 15 Apr 2026 (O'Neill's,
north, 1 × 999.99), 2 Jul 2026 (Tūī Books, no region, 4 × 250.00 =
1,000.00) and 29 Feb 2028 (Kererū Café, south, no amounts).

- **CF1** `CASE WHEN [amount] >= 1000 THEN "Large" WHEN [amount] >= 100 THEN
  "Medium" WHEN IS_BLANK([amount]) THEN "No amount" ELSE "Small" END`:
  Large **2,500.00**, Medium **999.99**, No amount blank, Small **25.00**.
  A yes/no field `IF([region] = "north", TRUE, FALSE)` filters to
  Kererū Café **25.00** and O'Neill's **999.99** (the blank region is No).
- **CF2** `[quantity] * [unit_price]` for O'Neill's **999.99** (a number);
  `[amount] + 0.10` **1,000.09** (money); `[amount] / 3` **333.33**; a blank
  amount gives blank, and dividing by zero is blank.
- **CF3** With a 31 March balance date `FINANCIAL_YEAR([sale_date])`: 31
  March 2026 is **2026**, 1 April and 15 April 2026 and 2 July 2026 are
  **2027**, 29 February 2028 is **2028**; FINANCIAL_QUARTER gives Q1 for
  April, Q2 for July and Q4 for March and February. With a 30 June balance
  date, 2 July 2026 starts **2027** and the three before it are **2026**.
- **CF4** `CONCAT(UPPER(LEFT([customer], 3)), " - ", IFBLANK([region],
  "none"))` gives "KER - north", "TŪĪ - none" and "O'N - north"; text
  with quotes and semicolons in a formula is only ever text.
- **CF5** Refused before saving, with a reason: text added to a number, IF
  with a number and text, an unknown column or function, a date compared
  with "soon", BLANK compared with =, and a formula that's always blank.
- **CF6** A report grouped by a field: changing the field's formula
  (Large from 900) changes the report (Large **2,499.99**, Small
  **25.00**); removing it, renaming it or making it Yes/No while the report
  uses it is refused, naming the report.

Tested in `tests/unit/analytics-calculated-fields.test.ts` (CF1-CF5) and
`tests/integration/analytics-fields.test.ts` (CF6).

## Analytics: year to date and the same period last year (examples TI1-TI5; following common practice, not yet reviewed)

An issue asked for year, quarter and month to date (financial
year aware), the same period last year and rolling 12 months; another asked
for custom NZ balance dates, partial years, leap days and month order. The
financial year is the organisation's, as its reports use it (it ends on the
balance date); the calculations follow common practice for year to date and
the same period last year. **following common practice,
not yet reviewed.** Nothing is posted.

Setup (31 March balance date unless said): sales of 10.00 (29 Feb 2024,
North), 100.00 (15 Mar 2025, North), 200.00 (10 Apr 2025, North), 50.00
(30 Jun 2025, South), 70.00 (1 Jul 2025, North), 30.00 (29 Oct 2025,
South), 40.00 (28 Feb 2026, North), 300.00 (5 Apr 2026, South), 60.00
(20 May 2026, North), 25.00 (15 Oct 2026, North), 8.00 (28 Feb 2027,
North), 5.00 (29 Feb 2028, North).

- **TI1** To 22 October 2026, whatever the From date: year to date (FY2027
  from 1 April 2026) **385.00**; quarter to date (from 1 October)
  **25.00**; month to date **25.00**; last 12 months (1 November 2025 to
  22 October 2026) **425.00**. With a **30 June** balance date the year to
  date is **25.00** (from 1 July 2026) and last year's **70.00** (1 July to
  22 October 2025).
- **TI2** Same period last year: year to 22 October 2026 **385.00** against
  1 April to 22 October 2025 **320.00** (the 30.00 on 29 October isn't in
  it). To 30 June 2025 (FY2026): **250.00** against **blank** (FY2025 had
  no rows by 30 June 2024; a first year isn't compared with 0). To
  29 February 2028: **5.00** against 1 April 2026 to 28 February 2027
  **393.00**; the last 12 months to 29 February 2028 start on 1 March 2027
  (**5.00**).
- **TI3** By region, year to 22 October 2026 and last year: North
  **85.00** and **270.00**, South **300.00** and **50.00**.
- **TI4** By month from 15 June 2025 to 31 May 2026: year to date June
  **250.00** (April's 200.00 counts, though before the From date) while
  June's own sales are **50.00**; July **320.00**, October **350.00**,
  February 2026 **390.00**, then FY2027 starts again: April **300.00**, May
  **360.00**. Quarter to date by month (1 April to 31 October 2025): April
  **200.00**, June **250.00**, July **70.00** (a new quarter), October
  **30.00**. Last 12 months at February 2026 (March 2025 to February 2026)
  **490.00** and at April 2026 (May 2025 to April 2026) **490.00**. A
  table's totals row is the year to the To date: **385.00** to 22 October
  2026. North's share of sales, year to date at June 2025: **80%** (200.00
  of 250.00, worked out from the two years to date).
- **TI5** Refused, with a reason: month to date on a chart by month; on a
  chart by date, year to date with "and last year" or of an average; any
  period on a balance, without a date, or with a quick calculation.

Tested in `tests/unit/analytics-time-intelligence.test.ts`.

## Analytics: quick calculations (examples QC1-QC8; following common practice, not yet reviewed)

An issue asked for running totals, shares, ranks, differences and
moving averages on a value, and another asked that their denominators,
totals, blanks and Top N be defined. The owner hasn't answered how, so these
follow common practice for showing a value as a share, rank or running total. **following common practice, not yet reviewed.** Nothing is posted:
they change what a chart or table shows, not the books.

Setup: sales rows of 100.00 (5 Jan, North), 300.00 (20 Jan, South), 50.00
(11 Feb, North), 200.00 (2 Apr, North), 50.00 (30 Apr, South), 0.00
(15 May, North), 30.00 (1 Jun, North) and a West row with no amount
(2 Jun). By month: January **400.00**, February **50.00**, no March,
April **250.00**, May **0.00**, June **30.00**; all **730.00**. North
**380.00**, South **350.00**, West blank.

- **QC1 Running total** by month: **400.00, 450.00, 700.00, 700.00,
  730.00**, oldest first even when the chart shows newest first. By region
  (A to Z): North **380.00**, South **730.00**, West **730.00** (a blank
  adds nothing). A margin (sales less cost, over sales; costs 10% of each
  sale except 30% for South in January) as a running total is worked out
  from the running sales and costs: January **75%**, to February
  **76.6667%** ((450.00 − 105.00) / 450.00), not the margins added up.
  Refused: a running total of a balance or an average, and of amounts in
  several currencies.
- **QC2 % of total** by month: **54.7945%, 6.8493%, 34.2466%, 0%,
  4.1096%** (each of 730.00). With Top 1 by value, North shows
  **52.0548%** (of 730.00, not 100%). With the slicer on North, January is
  **26.3158%** (of 380.00). West is blank, not 0%. MD1's margins by region
  (10% and 30%, total 25%) as % of total are **40%** and **120%**: shares of
  the margin worked out again for all the rows, not of 10% + 30%.
- **QC3 % of row and % of column**: by month with a second grouping by
  region, January North **25%** and South **75%** of January; January
  North **26.3158%** of North's 380.00. A pivot of regions by quarter (North
  150.00 and 230.00, South 300.00 and 50.00): North's first quarter is
  **39.4737%** of its row (380.00), **33.3333%** of its column (450.00),
  and South's first quarter **41.0959%** of the grand total; each row
  total, column total and the grand total is **100%** of its own whole.
- **QC4 Rank**, largest first: January **1**, April **2**, February **3**,
  June **4**, May **5**. Smallest first by region: South **1**, North
  **2**, West blank. Counting rows from April to June (2, 1, 2): **1, 3,
  1** (equal values share a place; the next is skipped).
- **QC5 Difference and % change from the previous period**: January blank
  (no December), February **−350.00** and **−87.5%**, April blank (no
  March: a missing month is blank, not 0), May **−250.00** and **−100%**,
  June **30.00** and blank (May was 0). By financial quarter with a 31 March
  balance date: 1 January **450.00**, 1 April **280.00**, a difference of
  **−170.00**. By region, the group before in A to Z order: South
  **−30.00**, North and West blank.
- **QC6 Moving average over 3 months**: January **400.00**, February
  **225.00**, April **150.00** (February and April; March has no rows and
  isn't counted as 0), May **125.00**, June **93.333333**. Refused for a
  ratio and for fewer than 2 or more than 12 periods.
- **QC7 Totals**: a table's totals row shows **100%** for a share,
  **730.00** for a running total and nothing for a rank; with Top N the
  rows shown aren't added up (all blank).
- **QC8** Shares show to one place: 0.547945 is **54.8%**; "What Sales
  means" says each share is of "the rows the tile's filters, the report's
  dates, slicers and any clicks leave, before Top N".

Tested in `tests/unit/analytics-quick-calcs.test.ts`.

## Report pictures and dark cards (PIC1-PIC6, PBG1, DTX1; issue #9, 18 Nov 2026; following common practice, not yet reviewed)

Tested in `tests/integration/ai-analytics-dashboards.test.ts` and
`tests/unit/analytics-pictures-dark-cards.test.ts`. A made-up report "CFO
report" has two pages, Cover (no tiles) and Money (one Orders tile).

- **PIC1 The AI sees the pictures.** get_analytics_dashboard lists each page
  with its look. The cover's background shows as **dog.png, faded 50%**, with
  its id. A picture tile shows its id, file name, alt words and fit
  (contain or cover).
- **PIC2 A background.** The AI fades the cover's picture to **0%**; it
  moves it into a picture tile (**full** width, **large**, showing all of
  it) on the cover, with the alt words "Kobe on the beach", and the page
  has no background any more; or it removes it. Fading the Money page is
  refused: "Money has no background picture." Nothing is saved.
- **PIC3 A picture tile.** The AI changes its title, alt words, fit, width or
  height, or removes it. A picture tile can also be taken off or resized
  with update_analytics_dashboard like any other tile.
- **PIC4 History brings a picture back.** A picture taken off a report is
  kept while any version in the report's History (the last 100 saves)
  still uses it. Putting the version before the removal back shows the
  picture again. A report viewer, who doesn't see History, can't open a
  picture the report no longer shows. When no kept version uses it, it's
  deleted at the next save. A report shows up to 40 pictures and keeps up to 200, counting the
  ones only History uses.
- **PIC5 A photo left for the AI.** Files for your AI now take JPG and PNG
  photos, checked from their contents as any attachment is. The AI puts
  one on a report with add_analytics_image's uploadId. Reading it shows
  the AI the picture itself (AIW20).
- **PIC6 A picture already on a report.** add_analytics_image's fromReport
  copies a picture from this report or another one the person can open (the
  report's picture is copied, so each report keeps its own).
- **PBG1 A page with a background picture** is at least three quarters of
  the screen tall (420px at least), so a
  cover with one short tile shows the whole photo instead of a strip.
- **DTX1 Words on a dark card.** A card filled with a dark colour (#1f2a44),
  at least 60% solid, gets light words (#f3f5f9, muted #c9d0dc): the body,
  subtitle, title and figures. A colour chosen for the title, subtitle or
  body still wins. A light fill, a mostly see-through dark fill, or no fill
  keeps the theme's colours.

## Analytics: a profit and loss follows the page's dropdown (APS1-APS10; built by Claude 17 Nov 2026, following common practice, not yet reviewed)

An accounting report on an Analytics page follows a dropdown (slicer) on a
tracking column of the books' tables, e.g. Location. It filters exactly as
Reports' own tracking filter does (TC8, RX5): the chosen value and every
value under it.

Made-up setup: a Location category with Otago (Dunedin under it) and
Canterbury. June 2026 journals: Dr 1000 / Cr 4000 **100.00** tagged
Dunedin; Dr 1000 / Cr 4000 **50.00** tagged Canterbury; Dr 6010 / Cr 1000
**40.00** tagged Otago; Dr 6010 / Cr 1000 **60.00** with no tag. A draft
custom profit and loss for June sits on an Analytics page with a Location
dropdown.

- **APS1** Nothing chosen: Revenue **150.00**, Expenses **100.00**, Net
  profit **50.00**, as in Reports.
- **APS2** Otago chosen: Revenue **100.00** (Dunedin is under Otago),
  Expenses **40.00**, Net profit **60.00**. The tile says "Showing
  Location: Otago, chosen on this page".
- **APS3** Dunedin chosen: Revenue **100.00**, Expenses **0.00**, Net
  profit **100.00**. Canterbury: Revenue **50.00**, Net profit **50.00**.
- **APS4** Otago and Canterbury both chosen: Revenue **150.00**, Expenses
  **40.00**, Net profit **110.00** (the untagged 60.00 isn't in either).
  The two single choices add up to it: 60.00 + 50.00.
- **APS5** Nothing changes in the books or in Reports; the saved report
  still shows APS1 when opened there.
- **APS6** Not applied, with the reason shown, for a published report (a
  frozen copy), a report already filtered in Reports, a balance sheet or
  other kinds, and a dropdown that isn't on the tile's page. A dropdown on
  a column that isn't a tracking category is ignored. With dropdowns on
  two tracking categories chosen, only the first is applied (a report
  follows one category at a time), and the tile says so.

A dropdown on **Salesperson** (the salesperson column on the ledger table) keeps just the sales invoices and sales credit notes of the
chosen salespeople: their approval and their void. Everything else (bills,
wages, bank, journals) has no salesperson and is left out. Cost of sales
for stock items is posted in the invoice's own journal (ST1-ST11), so it
follows its invoice.

Made-up setup: the SR3 June sales (invoice 1 Koru/Aroha **100.00**,
invoice 2 Koru/Ben **200.00**, invoice 3 Rata/none **50.00**, a credit note
for **20.00** with Aroha, a draft for 999.00 with Ben), invoice 2 voided on
5 July 2026, and rent Dr 6010 / Cr 1000 **60.00** in June. Draft custom
profit and losses for June and for July sit on a page with a Salesperson
dropdown.

- **APS7** June, nothing chosen: Trading income **330.00**, Operating
  expenses **60.00**, Net profit **270.00**. Aroha: Trading income
  **80.00** (100.00 less the 20.00 credit note), expenses **0.00**, Net
  profit **80.00**. Ben: **200.00** (the draft doesn't count).
- **APS8** Aroha and Ben: Trading income **280.00**, Net profit
  **280.00**. Rata's 50.00 (no salesperson) and the rent are in neither.
- **APS9** July, Ben: Trading income **-200.00** (the void, on its void
  date, as SR4). Aroha: **0.00**.
- **APS10** A name that isn't a salesperson shows **0.00** everywhere,
  never the whole report.
