import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0034",
  name: "ai_emergency_stop",
  sql: `
create table ai_emergency_state (
  singleton boolean primary key default true check (singleton),
  stopped boolean not null default false,
  stopped_at timestamptz
);
insert into ai_emergency_state default values;
alter table ai_access_tokens add column lockout_reason text;
create table ai_organisation_stops (
  organisation_id text primary key references organisations(id) on delete cascade,
  stopped boolean not null,
  stopped_at timestamptz not null
);
create table ai_denied_actions (
  connection_key text primary key,
  window_at timestamptz not null,
  attempts integer not null check (attempts > 0)
);
`,
};
