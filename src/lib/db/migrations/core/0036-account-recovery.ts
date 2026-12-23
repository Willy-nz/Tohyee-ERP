import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0036",
  name: "account_recovery",
  sql: `
-- One-use links emailed to a login's own address: to choose a new password
-- (forgotten), or to confirm the address without changing how they sign in.
create table user_email_links (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  purpose text not null check (purpose in ('password_reset', 'confirm_email')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);
create index user_email_links_user_id_idx on user_email_links (user_id, purpose, created_at desc);

-- Set when a forgotten password was replaced through an emailed link, until
-- they next sign in with their second step. Meanwhile two-step sign-in can't
-- be reset by email as well: the mailbox alone must never be enough.
alter table users add column password_reset_by_email_at timestamptz;

-- When a waiting invitation last reached the mail server (null: it didn't).
alter table organisation_waiting_members add column emailed_at timestamptz;
`,
};
