import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0360",
  name: "dividends_received",
  sql: `
-- Dividends received in an income year (ITX83-ITX85). When a year has any, they
-- replace its typed total of imputation credits. Nothing here posts.
create table income_tax_dividends (
  id bigserial primary key,
  idempotency_key text not null unique,
  request_hash text not null,
  income_year integer not null check (income_year between 2000 and 2100),
  paid_on date not null,
  company text not null check (length(company) between 1 and 100),
  -- The cash received, after any RWT.
  net_received numeric(18, 2) not null check (net_received > 0),
  imputation_credit numeric(18, 2) not null default 0 check (imputation_credit >= 0),
  rwt numeric(18, 2) not null default 0 check (rwt >= 0),
  -- What income already holds: the cash, the full dividend with its credits, or nothing.
  booked text not null check (booked in ('cash', 'full', 'not_booked')),
  created_by_email text,
  created_at timestamptz not null default now()
);
create index income_tax_dividends_year on income_tax_dividends (income_year, paid_on);
`,
};
