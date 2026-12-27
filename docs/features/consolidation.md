# Features: Consolidation

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Consolidation** (Reports, Consolidation; CO1-CO12, core migration 0007, tenant migration 0102), like multi-company ERP software:
  groups of organisations on this server in different currencies and with
  different year ends, reported in the parent's currency (profit and loss
  at monthly average rates, the balance sheet at the current rate, equity at
  historical rates, with a translation reserve), with intercompany accounts
  and what's owed between members eliminated and any differences shown.
  Elimination adjustments (including unrealised profit in stock, typed by
  the accountant), changed rates, budget exchange rates and a
  consolidated budget vs actual ending in net profit. Accounts add up by
  code: a code that's a different kind of account in another member gets
  its own line, and codes with different names are named in a notice
  (CO15). **Chart mapping** (CO16, core migration 0030): a tab in the group
  where each account of a member is sent to one of the parent's accounts
  of the same class, so organisations with different charts add up on the
  parent's lines. It opens on the accounts with nowhere to go and can
  match them by name. AI keys read it, and a Full access key sets it. Seen only by people in every member.
- **Intercompany reconciliation and review** (CO17, tenant migration 0361): only
  the marked accounts are eliminated, never the rest of the line they add up
  on. Each report shows what each pair of members has with each other, with
  accounts, rates and differences, and how profit gets to the group's figure.
  Another admin or owner can approve or return a saved copy, once; warnings
  and differences have to be accepted, with a note. Next steps:
  [CONSOLIDATION-ROADMAP.md](../CONSOLIDATION-ROADMAP.md).
- **Group workspace** (CO13-CO14, core migration 0015, tenant migration 0173), the first tab of a consolidation
  group: the members on a date, the consolidated revenue and net profit for
  the year to date (from the existing consolidated profit and loss), each
  member's share and what its customers owe, the CRM pipeline per currency
  (translated into the group's currency only when asked, with the rate
  shown) and by stage, and linked customers. Members have first and last
  days, and reports include the members in the group on their date
  (refusing dates that cross a join or leave). Customers are linked across
  organisations by a person, never merged; stages that differ need a
  person's mapping. Save a copy keeps a consolidated report with the
  members it used. A steward member keeps these records in its own
  database. Missing modules or unreadable members are named, so a partial
  result never passes for the whole group. Says that a group isn't a tax
  group. Not yet: a group selector that stays across modules, group
  analytics datasets and dashboards, group CRM lists and search, exports of
  the workspace, account mappings between different charts, nested groups,
  ownership and minority interest, acquisitions and disposals, moving the
  existing core records to the steward (planned and dry-run tested only), and Projects, Inventory, Payroll and Tax summaries.
