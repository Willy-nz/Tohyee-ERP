import type { Migration } from "@/lib/db/migrations/types";

/** What an organisation's AI should know about its brand (MKT14), and room for a search ad's several headlines (MKT15). */
export const migration: Migration = {
  version: "0367",
  name: "marketing_brand",
  sql: `
alter table marketing_settings add column brand_notes text check (length(brand_notes) between 1 and 4000);
alter table marketing_ads drop constraint marketing_ads_headline_check;
alter table marketing_ads add constraint marketing_ads_headline_check check (length(headline) <= 500);
`,
};
