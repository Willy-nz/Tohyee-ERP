import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0366",
  name: "analytics_tiktok",
  sql: `
-- TikTok ads as an Analytics data source (examples TTK1-TTK9). Built like
-- Meta (0211): one connection per organisation, reading only, the secret
-- and token encrypted with TOHYEE_SECRET_KEY, the data only in the
-- analytics copy (tiktok_* tables); disconnecting deletes the connection
-- and those tables.

-- The organisation's own TikTok developer app
-- (business-api.tiktok.com), entered by an admin. The secret is encrypted
-- and never shown again. The app's permissions are chosen at TikTok.
create table analytics_tiktok_apps (
  id boolean primary key default true check (id),
  app_id text not null check (app_id ~ '^[0-9]{5,30}$'),
  app_secret_ciphertext text not null,
  updated_by_email text not null,
  updated_at timestamptz not null default now()
);

create table analytics_tiktok_connections (
  id boolean primary key default true check (id),
  -- The long-term token: no end date, but it stops when the advertiser
  -- withdraws the app's access.
  access_token_ciphertext text not null,
  -- TikTok's permission numbers, comma separated.
  granted_permissions text not null default '',
  -- The ad account, once chosen. Its days are in its own time zone.
  advertiser_id text check (advertiser_id is null or advertiser_id ~ '^[0-9]{1,30}$'),
  advertiser_name text,
  currency text,
  time_zone text,
  reload_daily boolean not null default true,
  -- TikTok refused the sign-in: nothing loads until an admin connects again.
  needs_reconnect boolean not null default false,
  reconnect_reason text,
  -- The last day loaded. The days before it that may still change are read
  -- again each load.
  ads_loaded_through date,
  connected_by_email text not null,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One-time sign-in states, tied to the admin who started connecting.
create table analytics_tiktok_states (
  state text primary key,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  used_at timestamptz
);
`,
};
