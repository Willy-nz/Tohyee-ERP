import type { Migration } from "@/lib/db/migrations/types";

/**
 * GST periods with no return in Tohyee (LG8-LG12): how a person says each was
 * handled, and the late claims that come from the ones that were missed.
 * Also whether a filed return included its change-of-basis adjustment (G23).
 */
export const migration: Migration = {
  version: "0353",
  name: "gst-gaps",
  sql: `
-- One row per answer and period. Rows are only added: the latest answer for a
-- month is the one that counts, and 'cleared' takes an answer back.
create table gst_gap_answers (
  id bigserial primary key,
  command_source text not null,
  idempotency_key text not null,
  request_hash text not null,
  period_start date not null check (extract(day from period_start) = 1),
  period_end date not null check (extract(day from period_end + 1) = 1),
  answer text not null check (answer in ('filed_elsewhere', 'missed', 'cleared')),
  -- What Tohyee had dated in the period when it was answered, to notice entries added later.
  entry_count integer not null check (entry_count >= 0),
  sales_gst numeric not null,
  purchases_gst numeric not null,
  answered_by_user_id uuid,
  answered_by_email text not null,
  answered_at timestamptz not null default now(),
  unique (command_source, idempotency_key, period_start),
  check (period_end > period_start)
);
create function tohyee_guard_gst_gap_answer() returns trigger
language plpgsql as $$
begin
  raise exception 'GST period answers are kept as they were given; add a new one instead' using errcode = 'P0001';
end;
$$;
create trigger gst_gap_answers_guard before update or delete on gst_gap_answers
  for each row execute function tohyee_guard_gst_gap_answer();
create trigger gst_gap_answers_no_truncate before truncate on gst_gap_answers
  for each statement execute function tohyee_guard_gst_gap_answer();

-- A late claim comes from a filed return's period or from a missed one.
alter table gst_return_lines add column late_from_gap_id bigint references gst_gap_answers(id);
alter table gst_return_lines drop constraint gst_return_lines_late_reversal_check;
alter table gst_return_lines add constraint gst_return_lines_late_reversal_check
  check (not late_reversal or late_from_return_id is not null or late_from_gap_id is not null);
alter table gst_return_lines add constraint gst_return_lines_late_from_check
  check (late_from_return_id is null or late_from_gap_id is null);
create index gst_return_lines_late_gap_idx on gst_return_lines (event_date) where late_from_gap_id is not null;

-- The first return on a new GST basis: whether the suggested adjustment was in
-- it. Null when the basis didn't change, and on returns filed before this.
alter table gst_returns add column basis_change_adjusted boolean;
`,
};
