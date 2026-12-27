import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0355",
  name: "dividend_credits_in_income",
  sql: `
-- Whether income already includes the year's imputation credits, and the RWT
-- that isn't in income yet (ITX72-ITX74). Null: nobody has answered, which is
-- how every year typed before this starts. Nothing changes by itself.
alter table income_tax_years add column imputation_basis text check (imputation_basis in ('gross', 'net'));
alter table income_tax_years add column rwt_not_in_income numeric(18, 2)
  check (rwt_not_in_income is null or (rwt_not_in_income >= 0 and rwt_not_in_income <= tax_credits));
`,
};
