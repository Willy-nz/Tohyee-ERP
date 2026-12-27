# Features: Livestock and its tax values

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Livestock: movements and head counts** (LV1-LV3): dairy cattle, beef cattle and sheep by IRD's NAMV classes.
  - **Starting:** livestock is a module, turned on in Settings › Modules
    (it needs Accounting, and turning Accounting off turns it off). It
    starts from the current income year, which can change in Livestock
    settings until movements are recorded. That year's opening (head and value by class) comes from
    last year's workpaper.
  - **Movements:** births, purchases, sales, deaths, missing and found
    stock, class changes and moves between locations. A sale or purchase
    can link an approved invoice or bill line, once per class.
  - **Ageing:** worked out at the start of each year. How many mixed-age
    ewes turn rising five is said per year.
  - **Head count reconciliation:** by class, with ageing netting to zero.
    Year-end counts show any difference as "not explained".
  - **Stock held for others** is shown but never counted.
  - **Killed for rations** (RAT1-RAT10, tenant migration 0171, not yet reviewed): homekill for the
    owner and staff rations are head counts and post nothing. Under
    Livestock › Movements, the accountant enters one homekill adjustment a
    year (amount, basis, and GST if it applies on a GST-registered date):
    Dr drawings or current account, Cr rations income, Cr GST. With GST it's
    in that date's GST return. The year's head count is shown beside it.
    Voiding needs a reason. Rations posted per event before 20 Oct 2026
    stay, and are shown so they aren't counted twice.
  - **Never below zero:** no class is let go below zero on any date.
  - **Year-end valuation** (stage 3, LV4-LV12):
    - Herd scheme and national standard cost (mature group averaged). Each
      farm's elections are kept with their evidence.
    - IRD's 2026 rates come with Tohyee, and an admin can add other years
      with their source.
    - The workings and the trading statement show taxable profit, with the
      non-taxable revaluation separate.
    - One approved journal posts at the year end. The revaluation goes to
      profit and loss or a reserve (the reserve only under special purpose reporting; LV28).
    - Each class is current (held for sale) or non-current; the valuation
      moves the current classes' value to 1490 (LV27).
    - Approval is refused until counts, elections, rates, amounts and the
      ledger opening tie.
    - Replacing a valuation reverses its journal.
  - **Agent account sales** (LV13-LV16): stock lines, deductions and
    the net the agent owes, entered once. They are kept as an invoice, a
    bill and a contra, so GST, payments and receivables work as usual.
  - **Beef males under NSC** (LV17) add a cost each year until rising
    three, then join the mature group.
  - **Monthly management values** (LV18-LV20): stock on hand at the
    farm's own values per head, month by month, with head and price
    changes. A report only.
  - **Stage 4** (LV21-LV26, from IRD OS 25/02):
    - Deer and goats.
    - Male breeding stock under the herd scheme, or alongside NSC.
    - Herd value ratios, including Chatham Islands.
    - Bought young stock under NSC at cost.
    - High-priced livestock, with IRD's rate typed by the accountant.
  - **Screens** under Accounting › Assets › Livestock: the head count,
    movements, and the valuation with a step for each. Livestock's
    settings (opening, elections, rates, accounts, locations) are under
    Settings.
