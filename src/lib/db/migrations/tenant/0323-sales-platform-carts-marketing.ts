import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0323",
  name: "sales_platform_carts_marketing",
  sql: `
-- Two more read-only copies of what Shopify says (SPD12-SPD15): checkouts
-- started and not finished, and each customer's email sign-up with their
-- lifetime orders. The customer is by Shopify's id only (the contact comes
-- through sales_platform_mappings): no names, emails or addresses here.
create table sales_platform_abandoned_checkouts (
  connection_id bigint not null references sales_platform_connections(id),
  external_id text not null check (length(external_id) between 1 and 100),
  name text check (name is null or length(name) <= 100),
  created_on_platform_at timestamptz not null,
  updated_on_platform_at timestamptz,
  -- Set when the checkout was finished after all (an order was made).
  completed_at timestamptz,
  customer_external_id text check (customer_external_id is null or length(customer_external_id) <= 100),
  total numeric,
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  item_count integer check (item_count is null or item_count >= 0),
  discount_codes text[] not null default '{}',
  -- [{ "title": "...", "quantity": 1 }], the first few lines.
  items jsonb not null default '[]',
  synced_at timestamptz not null default now(),
  primary key (connection_id, external_id)
);
create index sales_platform_abandoned_checkouts_customer_idx on sales_platform_abandoned_checkouts (connection_id, customer_external_id);

create table sales_platform_customer_marketing (
  connection_id bigint not null references sales_platform_connections(id),
  customer_external_id text not null check (length(customer_external_id) between 1 and 100),
  -- Shopify's email marketing state, lower case: subscribed, not_subscribed, unsubscribed, pending, redacted, invalid.
  email_state text check (email_state is null or length(email_state) <= 40),
  email_state_changed_at timestamptz,
  orders_count integer not null default 0 check (orders_count >= 0),
  amount_spent numeric,
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  created_on_platform_at timestamptz,
  synced_at timestamptz not null default now(),
  primary key (connection_id, customer_external_id)
);
`,
};
