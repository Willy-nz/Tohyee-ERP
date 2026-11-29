import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0322",
  name: "ai_crm_activity_keys",
  sql: `
-- A connected AI noting a call, meeting or note on the CRM (CAI6): its
-- retry with the same idempotency key notes nothing again.
create table ai_crm_activity_keys (
  source text not null,
  idempotency_key text not null,
  activity_id bigint not null references crm_activities(id),
  created_at timestamptz not null default now(),
  primary key (source, idempotency_key)
);
`,
};
