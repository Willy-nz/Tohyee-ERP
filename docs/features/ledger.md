# Features: Ledger: journals, rounding, locked periods and corrections

Part of the [feature scope](../FEATURES.md): what "built" means, and which file has
which area.

- **Chart of accounts** with account classes and types, a starting NZ chart,
  archiving, and foreign-currency accounts.
- **General ledger**: manual journals in the base currency (lines on
  foreign-currency accounts also carry the foreign amount and rate), corrections by
  reversal and replacement, period close (below), idempotent
  posting, database-enforced balancing and append-only history.
- **Draft manual journals** (examples MJD1-MJD9, tenant migration 0081), as is common's: "Save as draft" beside "Post journal", and a
  Draft journals list on the journal page to edit, post or delete them. A
  draft is checked like a journal when saved but posts nothing; posting it
  posts one manual journal through the usual checks and links it, and a
  posted draft can't change.
