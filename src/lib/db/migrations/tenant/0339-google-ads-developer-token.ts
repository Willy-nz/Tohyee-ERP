import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0339",
  name: "google-ads-developer-token",
  sql: `
-- GADS8: Google Ads answers only requests that carry a developer token
-- (from a Google Ads manager account's API Center). The organisation's
-- token is kept here, encrypted, apart from the sign-in, so it can be saved
-- before connecting and survives disconnecting.
create table analytics_google_ads_settings (
  id boolean primary key default true check (id),
  developer_token_ciphertext text not null,
  saved_by_email text not null,
  updated_at timestamptz not null default now()
);
`,
};
