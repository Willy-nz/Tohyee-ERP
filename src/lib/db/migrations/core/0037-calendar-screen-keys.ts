import type { Migration } from "@/lib/db/migrations/types";

/**
 * Keys for screens that show the shared calendar, such as one on a kitchen
 * wall (SC7-SC9). Like farm app keys: one person, one organisation, only the
 * SHA-256 kept, revoked rather than deleted. A key reaches the calendar and a
 * few Workshop counts, and nothing else.
 */
export const migration: Migration = {
  version: "0037",
  name: "calendar_screen_keys",
  sql: `
create table calendar_screen_keys (
  id bigserial primary key,
  user_id uuid not null references users(id) on delete cascade,
  organisation_id text not null references organisations(id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  can_change boolean not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_by_email text not null
);
create index calendar_screen_keys_owner_idx on calendar_screen_keys (organisation_id, user_id);
`,
};
