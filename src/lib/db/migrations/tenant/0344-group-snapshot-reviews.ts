import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0344",
  name: "group_snapshot_reviews",
  sql: `
create table group_snapshot_reviews (
  snapshot_id bigint primary key references group_report_snapshots(id),
  decision text not null check (decision in ('approved','returned')),
  note text not null check (length(btrim(note)) between 1 and 2000),
  reviewer_id uuid not null,
  reviewer_email text not null,
  reviewed_at timestamptz not null default now()
);
create trigger group_snapshot_reviews_append_only before update or delete on group_snapshot_reviews
  for each row execute function toeyee_forbid_mutation();
create trigger group_snapshot_reviews_no_truncate before truncate on group_snapshot_reviews
  for each statement execute function toeyee_forbid_mutation();
`,
};
