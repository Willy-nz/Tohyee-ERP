import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0331",
  name: "sales-platform-shop-sources",
  sql: `
-- Where a shop's visits and sales came from, by day (SPD3a): Shopify's own
-- figures (ShopifyQL), keyed by the kind of source (search, social, direct,
-- email...) and its name (google, instagram...). Sessions are by where the
-- visit came from; orders and sales are by where the order's visit came
-- from. Either half can be empty for a day and source.
create table sales_platform_shop_sources (
  connection_id bigint not null references sales_platform_connections(id),
  day date not null,
  source text not null check (length(source) between 1 and 100),
  name text not null check (length(name) between 1 and 255),
  sessions bigint,
  orders bigint,
  gross_sales numeric,
  net_sales numeric,
  synced_at timestamptz not null default now(),
  primary key (connection_id, day, source, name)
);
`,
};
