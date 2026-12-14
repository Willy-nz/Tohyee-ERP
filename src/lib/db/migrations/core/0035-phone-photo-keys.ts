import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0035",
  name: "phone_photo_keys",
  sql: `
create table phone_photo_keys (
  user_id uuid not null references users(id) on delete cascade,
  organisation_id text not null references organisations(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  window_start timestamptz not null default now(),
  uploads integer not null default 0,
  primary key (user_id, organisation_id)
);
`,
};
