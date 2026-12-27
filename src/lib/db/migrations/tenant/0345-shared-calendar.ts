import type { Migration } from "@/lib/db/migrations/types";

/**
 * The organisation's shared calendar (SC1-SC6): one calendar everyone in the
 * organisation sees, with a family or business label on each event. Workshop
 * due days are worked out from the jobs and never stored here. A removed
 * event is kept, marked removed; every change is also in audit_events.
 */
export const migration: Migration = {
  version: "0345",
  name: "shared-calendar",
  sql: `
create table shared_calendar_events (
  id bigserial primary key,
  title text not null check (length(title) between 1 and 200),
  label text not null check (label in ('family','business')),
  start_date date not null,
  end_date date not null,
  start_time text check (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  end_time text check (end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  notes text check (length(notes) <= 2000),
  repeat text check (repeat in ('weekly','fortnightly','four_weekly','monthly','yearly')),
  repeat_until date,
  repeat_skips date[] not null default '{}',
  version integer not null default 1,
  idempotency_key text not null unique,
  request_hash text not null,
  created_by_user_id uuid,
  created_by_email text not null,
  created_at timestamptz not null default now(),
  updated_by_email text not null,
  updated_at timestamptz not null default now(),
  removed_at timestamptz,
  check (end_date >= start_date and end_date - start_date <= 60),
  check (end_time is null or start_time is not null),
  check (end_time is null or end_date > start_date or end_time > start_time),
  check (repeat_until is null or (repeat is not null and repeat_until >= start_date))
);
create index shared_calendar_events_dates on shared_calendar_events (start_date) where removed_at is null;
`,
};
