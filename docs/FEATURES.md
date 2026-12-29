# Tohyee feature scope

What's built, what's intentionally not, and what comes next. "Built" means it
works end to end and has tests; nothing is listed as built if it only records
that something happened.

What's built is in one file per area in [features/](features/), so changes to
different areas don't clash. This page is only the index: add a feature to its
area's file, not here. A new area gets its own file and a row below. To find
one, search the folder: `grep -rni "late fees" docs/features`.

What isn't built yet, on purpose, and what's next, in rough order:
[features/not-built-and-next.md](features/not-built-and-next.md).

## Built

| Area | File |
| --- | --- |
| AI connections | [features/ai.md](features/ai.md) |
| Analytics | [features/analytics.md](features/analytics.md) |
| Approval workflows | [features/approvals.md](features/approvals.md) |
| Bank reconciliation | [features/bank.md](features/bank.md) |
| Bills, supplier payments and expense claims | [features/bills.md](features/bills.md) |
| Bringing in existing books | [features/import.md](features/import.md) |
| Budgets and cash flow | [features/budgets-and-cash-flow.md](features/budgets-and-cash-flow.md) |
| Consolidation | [features/consolidation.md](features/consolidation.md) |
| Credit notes | [features/credit-notes.md](features/credit-notes.md) |
| CRM | [features/crm.md](features/crm.md) |
| Customer payments, overpayments and paying online | [features/customer-payments.md](features/customer-payments.md) |
| Customers, salespeople and statements | [features/customers.md](features/customers.md) |
| E-signatures | [features/signing.md](features/signing.md) |
| Email | [features/email.md](features/email.md) |
| Exports and tax codes | [features/exports-and-tax-codes.md](features/exports-and-tax-codes.md) |
| Farming: farm dairies and effluent | [features/farm-dairies-and-effluent.md](features/farm-dairies-and-effluent.md) |
| Farming: general | [features/farming.md](features/farming.md) |
| Farming: maps, water and virtual fencing | [features/farm-maps-and-water.md](features/farm-maps-and-water.md) |
| Farming: mobs, animals and treatments | [features/farm-animals.md](features/farm-animals.md) |
| Farming: pasture, soil, weather and satellite | [features/farm-pasture.md](features/farm-pasture.md) |
| Farming: safety records | [features/farm-safety.md](features/farm-safety.md) |
| Farming: security cameras | [features/farm-security.md](features/farm-security.md) |
| Farming: the Farm app | [features/farm-app.md](features/farm-app.md) |
| Farming: the farm calendar | [features/farm-calendar.md](features/farm-calendar.md) |
| Fixed assets | [features/fixed-assets.md](features/fixed-assets.md) |
| GST | [features/gst.md](features/gst.md) |
| Income tax | [features/income-tax.md](features/income-tax.md) |
| Ledger: journals, rounding, locked periods and corrections | [features/ledger.md](features/ledger.md) |
| Livestock and its tax values | [features/livestock.md](features/livestock.md) |
| Marketing | [features/marketing.md](features/marketing.md) |
| Multi-currency and exchange rates | [features/multi-currency.md](features/multi-currency.md) |
| My mail | [features/private-mail.md](features/private-mail.md) |
| Notes, files and history | [features/records.md](features/records.md) |
| Organisations, modules and logins | [features/organisations.md](features/organisations.md) |
| Payroll: employees, rates and pay runs | [features/payroll.md](features/payroll.md) |
| Payroll: timesheets, rosters, workforce budgets and leave | [features/payroll-time-and-leave.md](features/payroll-time-and-leave.md) |
| Phones, Android and offline work | [features/mobile-and-offline.md](features/mobile-and-offline.md) |
| Products, services and line discounts | [features/items.md](features/items.md) |
| Projects, jobs and visits | [features/projects.md](features/projects.md) |
| Quotes, sales orders and purchase orders | [features/quotes-and-orders.md](features/quotes-and-orders.md) |
| R&D Tax Incentive | [features/rd.md](features/rd.md) |
| Reports | [features/reports.md](features/reports.md) |
| Sales invoices | [features/invoices.md](features/invoices.md) |
| Sales platforms (Shopify, WooCommerce) | [features/sales-platforms.md](features/sales-platforms.md) |
| Server: updates, backups and remote access | [features/server.md](features/server.md) |
| Shared calendar | [features/shared-calendar.md](features/shared-calendar.md) |
| Spreading: prepayments and accruals | [features/spreading.md](features/spreading.md) |
| Stock | [features/stock.md](features/stock.md) |
| The look, menus, search and Home | [features/navigation-and-home.md](features/navigation-and-home.md) |
| Tracking categories and custom fields | [features/tracking-and-custom-fields.md](features/tracking-and-custom-fields.md) |
| Work photos | [features/work-photos.md](features/work-photos.md) |
| Workshop | [features/workshop.md](features/workshop.md) |
| Year end and period close | [features/year-end.md](features/year-end.md) |

## Guardrails

- Accounting behaviour follows `docs/ACCOUNTING-EXAMPLES.md`. New behaviour
  needs a worked example with numbers and a test before it ships.
- AI output, when it arrives, is suggestion-only and never posts on its own.
- Don't add screens or APIs that only record statuses a person types in.
