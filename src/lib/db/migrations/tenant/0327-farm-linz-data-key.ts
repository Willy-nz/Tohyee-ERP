import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0327",
  name: "farm_linz_data_key",
  sql: `
-- The organisation's own LINZ Data Service key (LZ1), for looking up
-- addresses and land parcels. Unlike the Basemaps key it never goes to a
-- browser: only Tohyee's server uses it.
alter table farming_settings add column linz_data_key text check (linz_data_key ~ '^[A-Za-z0-9]{16,64}$');
alter table farming_settings add column linz_data_key_saved_at timestamptz;
alter table farming_settings add constraint farming_settings_data_key_saved_at check ((linz_data_key is null) = (linz_data_key_saved_at is null));
`,
};
