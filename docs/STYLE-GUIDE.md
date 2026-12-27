# Tohyee implementation style guide

## Layout

- `src/app/api/**/route.ts`: HTTP only. Parse the request, call a service
  through `withOrganisation()` (or `requireAuth()` for server-level routes),
  return JSON. Wrap every handler in `route()` so errors become consistent
  JSON responses.
- `src/lib/<area>/`: business logic (`ledger`, `inventory`, `accounts`,
  `contacts`, `invoices`, `bills`, `reports`, `tax`, `organisations`, `users`,
  `auth`).
- `src/lib/db/`: connections, transactions, migrations, provisioning.
- `src/app/operations/**`: screens. Client components talk to the API with
  `api()` from `src/lib/client/api.ts`.
- Code that runs in the browser may import **types** from server modules, but
  **values** only from browser-safe modules (`money/decimal`, `money/currency`, `money/fx`, `fx/rate-text`,
  `accounts/types`, `auth/roles`, `crm/forecast-figures`, `tax/categories`, `tax/exports`, `tax/purchase-defaults`, `tax-available-on`, `gst-period`, `contacts/countries`, `invoices/amounts`,
  `accounts/bill-line-accounts`, `rd/amounts`, `tax/income-years`, `public-holiday-dates`, `customers/terms`, `repeating/schedule`, `repeating/bill-rules`, `reports/gst-boxes`, `items/pricing`, `budgets/fill`, `fixed-assets/depreciation`, `projects/amounts`, `import/fields`, `financial-year`, `format`, `errors`, `charts/theme`, `documents/format`,
  `documents/tax-invoice`, `farming/farm-words`, `farming/pasture-rules`, `farming/mob-rules`, `farming/stock-units`, `farming/treatment-rules`, `farming/planning-rules`, `farming/farm-terms`, `email/addresses`, `email/templates`,
  `payroll/bank-account-number`, `offline/idb`, `offline/queue`, `offline/queue-order`, `offline/device`, `offline/packs`, `offline/pack-inventory`, `ai/tool-names` (and its folder), `ai/access-levels`, `payroll/payslip-figures`, `payroll/payslip-layout`, `payroll/timesheet-split`, `payroll/workforce-figures`,
  and the pure Holidays Act modules under `payroll/leave/` (`rules`, `sick`, `quantity`, `dates`, and the rest there)).

- Charts: every chart takes its colours and styling from
  `src/lib/charts/theme.ts` (ECharts) or the `--chart-*` CSS variables
  (hand-drawn SVG). Don't hard-code chart colours.
- Words on screen (superseding the "short line under headings" rule of 1210-1215): no taglines, subtitles or secondary labels.
  `PageHeader` has no description; if a screen needs one to make sense, fix
  the layout. List pages are title + main button in the header, then tabs
  and the table, with no card repeating the title. Don't give a card a
  description that restates its title. An example belongs in the input's
  placeholder, not a hint; a behaviour note ("approving posts on this date")
  belongs in the confirm step. Make a card's title its link (`Card href`)
  rather than adding an "Open X" link. Short GST and accounting hints may go
  behind `<InfoTip>` (the (i) button, `src/components/info-tip.tsx`).
- What always stays visible, cut to one line beside its action or as a
  one-line `<Notice>` under the heading: warnings, void/period-lock and
  other irreversible-action confirmations, who-can-see-this and privacy
  notes (location sharing, cameras, farm mail), the WorkSafe note, "not
  tried with a real X" honesty notes, accounting labels (excl./incl. GST,
  GST return box numbers in IRD's wording, account codes) and notes that
  explain why a control is locked.
- Browser-safe value modules also include `chat/rules`, `ui/info-tip`, `ui/menu-keys`, `bank/mixed-use-rules`, `date-ranges`, `reports/report-dates`, `money/typed-amount` and `offline/form-drafts`.
- Standard reports use `ReportFrame`, `ReportToolbar` and `StatementHeading` (`src/components/reports/report-frame.tsx`) and the `statement` table class: dates and filters apply on Update, Export is the shared menu, explanations go behind the toolbar's (i).
- One primary button per screen; less-used actions go in the "⋯" `MoreMenu`
  (`src/components/more-menu.tsx`).

## Forms

- An amount, quantity or price goes in `AmountInput` (`src/components/amount-input.tsx`): it takes "$1,250.50" and marks a bad one beside the box. The server still takes plain decimal strings only.
- Choosing a customer or supplier uses `ContactPicker` (`src/components/contact-picker.tsx`), which searches the server. Don't load every contact for a drop-down.
- A form someone types more than a line into uses `useUnsavedForm` (`src/components/use-unsaved-form.ts`), so leaving asks first; with a draft slot it also survives Back and a reload.

## Organisation data

- Always go through `withOrganisation(request, organisationId, minimumRole, work)`
  in routes. Never build a connection string from request input.
- Services receive an `OrgTx` (one open transaction on the organisation's own
  database, plus `tx.actor` and `tx.baseCurrency`). Don't open other
  connections inside a service.
- Use `tx.actor` for "who did this". Never accept an operator or reviewer name
  from the request body.
- No network calls inside a transaction.

## Money, dates and numbers

- Use `src/lib/money/decimal.ts`. Never `Number()`, `parseFloat` or `toFixed`
  on money, quantities or rates.
- Money is stored with the currency's minor units (`toFixedString`).
- Dates are `YYYY-MM-DD` strings; validate with `parseIsoDate`.

## Errors

- Throw `ValidationError` (400), `NotFoundError` (404), `ConflictError` (409),
  `ForbiddenError` (403), `UnauthorizedError` (401) or `UnavailableError`
  (503) from `src/lib/errors.ts`. Messages are shown to people: say what's
  wrong and what to do.
- Unexpected errors become a generic 500 and are logged on the server.

## Idempotency

- Every command that creates something takes an `idempotencyKey`.
- Store a `request_hash` (see `src/lib/idempotency.ts`) with the key. Check
  for an existing row *first*; same hash returns the original, a different
  hash is a 409.

## Database changes

- A new migration is a new file in `src/lib/db/migrations/tenant/`
  (organisation databases) or `core/`, named `NNNN-what-it-does.ts`, with a
  number higher than any on `main`. Then run
  `npx tsx scripts/migration-lists.ts`: it adds the migration to
  `tenant-new.ts` or `core-new.ts` and writes its checksum file in
  `tests/fixtures/new-migration-checksums/`. Commit all three. Don't edit the
  frozen lists in `tenant.ts`, `core.ts` and `migration-checksums.json`.
- Never edit a migration that has been released. While yours is still on its
  branch, delete its checksum file and run the script again after changing it.
- If a merge clashes in `tenant-new.ts` or `core-new.ts`, take either side and
  run the script again. It stops if two migrations have the same number:
  renumber the one that isn't released (its file name, its `version` and its
  checksum file), then run it again.
- New migrations run in number order on a new database, but one with a lower
  number that's released later runs last on a server that's already updated.
  So a migration may only rely on ones that are already on `main`.
- Keep the database enforcing the important rules (balance, append-only,
  non-negative stock), not only the app.

## File size

- Keep a file to one job and under about 800 lines. When a change would take
  a file past that, split it first (a screen into its sections, a service into
  its parts) rather than adding to it. Generated or data files are the
  exception.
- `tests/unit/file-sizes.test.ts` fails when a file already over 800 lines
  grows by more than a few lines. After splitting one, or merging branches
  that each added a little, count them again:
  `npx tsx scripts/file-size-baseline.ts`.

## Tests

- `npm test` runs everything; database tests need `TEST_DATABASE_URL`
  (a login that can `CREATE DATABASE`).
- Pure calculations get unit tests in `tests/unit`. Anything touching SQL
  gets an integration test in `tests/integration` against real PostgreSQL.
- Accounting behaviour must match a worked example in its area's file in
  `docs/examples/`, and the test should cite its ID (e.g. W3).
  `docs/ACCOUNTING-EXAMPLES.md` is the index: it says which file has which
  area and how to find an ID.
- Add a feature to its area's file in `docs/features/`, not to
  `docs/FEATURES.md`, which is the index. `tests/unit/docs-index.test.ts`
  checks both indexes and that no example ID is used in two files.
- CI runs lint, typecheck, tests and a production build on pull requests and
  pushes to `main`.
