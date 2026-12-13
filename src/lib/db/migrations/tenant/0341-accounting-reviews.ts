import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0341",
  name: "accounting-reviews",
  sql: `
create table accounting_reviews (
  user_id uuid not null,
  kind text not null check (kind in ('bank','drafts','close')),
  cadence text not null default 'off' check (cadence in ('off','daily','weekly','monthly')),
  next_date date,
  requested_at timestamptz,
  retry_at timestamptz,
  history jsonb not null default '[]' check (jsonb_typeof(history) = 'array'),
  primary key (user_id,kind),
  check ((cadence = 'off') = (next_date is null))
);
`,
};
