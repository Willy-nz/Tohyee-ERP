import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0365",
  name: "analytics_youtube",
  sql: `
-- YouTube as an Analytics data source (examples YT1-YT8). Like Business
-- Profile (0289): one connection per organisation, signed in through the
-- organisation's own Google app, tokens encrypted with TOHYEE_SECRET_KEY.
-- The data is only in the analytics copy (youtube_* tables); disconnecting
-- deletes the row and those tables.
create table analytics_youtube_connections (
  id boolean primary key default true check (id),
  google_email text not null,
  refresh_token_ciphertext text not null,
  access_token_ciphertext text,
  access_token_expires_at timestamptz,
  -- The channel, once chosen.
  channel_id text check (channel_id is null or channel_id ~ '^[0-9A-Za-z_-]{1,64}$'),
  channel_title text check (channel_title is null or length(channel_title) <= 300),
  reload_daily boolean not null default true,
  needs_reconnect boolean not null default false,
  connected_by_email text not null,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table analytics_google_states drop constraint if exists analytics_google_states_product_check;
alter table analytics_google_states add constraint analytics_google_states_product_check
  check (product in ('analytics', 'search_console', 'merchant_center', 'business_profile', 'google_ads', 'youtube'));
`,
};
