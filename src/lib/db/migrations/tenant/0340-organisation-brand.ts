import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0340",
  name: "organisation-brand",
  sql: `
alter table organisation_settings add column brand_colour text
  check (brand_colour ~ '^#[0-9a-f]{6}$');
`,
};
