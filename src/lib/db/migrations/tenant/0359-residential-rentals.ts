import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0359",
  name: "residential_rentals",
  sql: `
-- Residential rental properties and which books figures are theirs (ITX78-
-- ITX82). Nothing here posts. An organisation with none sees no change.
create table rental_properties (
  id bigserial primary key,
  idempotency_key text not null unique,
  request_hash text not null,
  name text not null check (length(name) between 1 and 100),
  -- Tohyee works the property out from this income year; earlier years are left as they were.
  first_income_year integer not null check (first_income_year between 2000 and 2100),
  basis text not null check (basis in ('portfolio', 'individual')),
  -- An individual property can join the portfolio from a year, and not go back.
  portfolio_from_year integer check (portfolio_from_year between 2000 and 2100),
  check (portfolio_from_year is null or basis = 'individual'),
  -- Excess deductions carried in from before first_income_year, and the part transferred from another property.
  opening_excess numeric(18, 2) not null default 0 check (opening_excess >= 0),
  opening_transferred numeric(18, 2) not null default 0 check (opening_transferred >= 0 and opening_transferred <= opening_excess),
  -- Why residential interest before 1 April 2025 isn't limited; 'none' when it is.
  interest_exemption text not null default 'none' check (interest_exemption in ('none', 'new_build', 'development', 'social_housing', 'overseas', 'build_to_rent', 'other')),
  sold_income_year integer check (sold_income_year between 2000 and 2100),
  sale_tax text check (sale_tax in ('not_taxable', 'bright_line', 'other_rule')),
  check ((sold_income_year is null) = (sale_tax is null)),
  check (sold_income_year is null or sold_income_year >= first_income_year),
  sale_profit numeric(18, 2) not null default 0 check (sale_profit >= 0),
  check (sale_profit = 0 or sale_tax in ('bright_line', 'other_rule')),
  -- Where excess deductions go after a sale that isn't taxable, when there's a choice; null: the portfolio.
  transfer_to_property_id bigint references rental_properties(id) on delete set null,
  version integer not null default 1,
  updated_by_email text,
  updated_at timestamptz not null default now()
);

-- A property's set-up from an income year, until a later year's own one.
create table rental_property_years (
  property_id bigint not null references rental_properties(id) on delete cascade,
  income_year integer not null check (income_year between 2000 and 2100),
  -- Deductible interest typed for this year alone (a part new build, or another balance date).
  interest_deductible numeric(18, 2) check (interest_deductible >= 0),
  primary key (property_id, income_year)
);

create table rental_property_lines (
  property_id bigint not null,
  income_year integer not null,
  account_id bigint not null references accounts(id),
  kind text not null check (kind in ('rent', 'other_income', 'cost', 'interest')),
  -- A share of the account, or an amount for this year alone.
  percent numeric check (percent > 0 and percent <= 100 and scale(percent) <= 2),
  amount numeric(18, 2) check (amount >= 0),
  check ((percent is null) <> (amount is null)),
  primary key (property_id, income_year, account_id),
  foreign key (property_id, income_year) references rental_property_years (property_id, income_year) on delete cascade
);

-- Register assets with tax details that belong to a property: their tax depreciation is its cost.
create table rental_property_assets (
  asset_id bigint primary key references fixed_assets(id),
  property_id bigint not null references rental_properties(id) on delete cascade
);
`,
};
