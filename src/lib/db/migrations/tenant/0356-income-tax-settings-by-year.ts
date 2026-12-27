import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0356",
  name: "income_tax_settings_by_year",
  sql: `
-- Tax treatments and business use by income year (ITX75). A row applies from
-- its income year until a later row; years before the first row use the
-- setting already in account_tax_treatments or fixed_asset_tax_details, so
-- nothing changes on upgrade.
create table account_tax_treatment_years (
  account_id bigint not null references accounts(id),
  income_year integer not null check (income_year between 2000 and 2100),
  treatment text not null check (treatment in ('full', 'not_deductible', 'entertainment_50', 'business_use', 'not_taxable')),
  business_use_percent numeric check (business_use_percent is null or (business_use_percent >= 0 and business_use_percent < 100 and scale(business_use_percent) <= 2)),
  check ((treatment = 'business_use') = (business_use_percent is not null)),
  updated_by_email text,
  updated_at timestamptz not null default now(),
  primary key (account_id, income_year)
);

create table fixed_asset_tax_business_use (
  asset_id bigint not null references fixed_asset_tax_details(asset_id),
  income_year integer not null check (income_year between 2000 and 2100),
  business_use_percent numeric not null check (business_use_percent > 0 and business_use_percent <= 100 and scale(business_use_percent) <= 2),
  updated_by_email text,
  updated_at timestamptz not null default now(),
  primary key (asset_id, income_year)
);
`,
};
