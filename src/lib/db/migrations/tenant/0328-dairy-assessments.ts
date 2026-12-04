import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0328",
  name: "dairy_assessments",
  sql: `
-- Farm dairy assessments (DA1-DA10): the yearly visit a dairy company's
-- assessor makes to a farm dairy (cowshed), and what it found. One row per
-- visit; each finding is a row that stays open until it's fixed, so the
-- farm can see what to put right and by when. The co-op's programme
-- verification and its check of last season's farm records, done at the
-- same visit, are findings too (part 'co_op' and 'records').
-- Removing an assessment keeps it, marked removed with the reason.
create table dairy_assessments (
  id bigserial primary key,
  farm_id bigint not null references farms(id),
  supply_number text check (supply_number is null or length(supply_number) between 1 and 20),
  assessed_on date not null,
  visit_type text check (visit_type is null or length(visit_type) between 1 and 100),
  assessor text check (assessor is null or length(assessor) between 1 and 100),
  overall_result text check (overall_result is null or length(overall_result) between 1 and 100),
  section_grades jsonb not null default '[]'::jsonb,
  verification_outcome text check (verification_outcome is null or length(verification_outcome) between 1 and 200),
  reverify_by date,
  audit_outcome text check (audit_outcome is null or length(audit_outcome) between 1 and 200),
  note text check (note is null or length(note) <= 500),
  source text not null check (source in ('typed', 'ai')),
  status text not null default 'active' check (status in ('active', 'removed')),
  removed_reason text check (removed_reason is null or length(removed_reason) between 1 and 500),
  operation_key text check (operation_key is null or length(operation_key) <= 200),
  created_by_email text not null,
  created_at timestamptz not null default now(),
  check ((status = 'removed') = (removed_reason is not null))
);
create index dairy_assessments_farm on dairy_assessments (farm_id, assessed_on desc);
create unique index dairy_assessments_operation on dairy_assessments (operation_key) where operation_key is not null;
create trigger dairy_assessments_no_delete before delete on dairy_assessments for each row execute function toeyee_forbid_delete();

create table dairy_assessment_findings (
  id bigserial primary key,
  assessment_id bigint not null references dairy_assessments(id),
  position integer not null,
  part text not null check (part in ('assessment', 'co_op', 'records')),
  section text check (section is null or length(section) between 1 and 100),
  item text not null check (length(item) between 1 and 150),
  rating text not null,
  comment text check (comment is null or length(comment) <= 2000),
  action_by date,
  closed_on date,
  closed_how text check (closed_how is null or closed_how in ('fixed', 'not_doing')),
  closed_note text check (closed_note is null or length(closed_note) <= 500),
  closed_by_email text,
  closed_at timestamptz,
  created_by_email text not null,
  created_at timestamptz not null default now(),
  check (
    (part = 'assessment' and rating in ('critical', 'major_revisit', 'major', 'minor', 'recommended', 'compliant', 'commendation'))
    or (part = 'co_op' and rating in ('verified_complete', 'verified_incomplete', 'pending'))
    or (part = 'records' and rating in ('comprehensive', 'some', 'none', 'not_applicable'))
  ),
  check ((closed_on is null) = (closed_how is null) and (closed_on is null) = (closed_by_email is null) and (closed_on is null) = (closed_at is null)),
  check (closed_on is not null or closed_note is null)
);
create index dairy_assessment_findings_assessment on dairy_assessment_findings (assessment_id, position);
create index dairy_assessment_findings_open on dairy_assessment_findings (assessment_id) where closed_on is null;
create trigger dairy_assessment_findings_no_delete before delete on dairy_assessment_findings for each row execute function toeyee_forbid_delete();

-- The report itself, other files and notes are kept on the assessment.
alter table record_notes drop constraint record_notes_record_type_check;
alter table record_notes add constraint record_notes_record_type_check
  check (record_type in ('ledger_journal', 'sales_invoice', 'bill', 'sales_credit_note', 'supplier_credit_note', 'contact',
                         'expense_claim', 'fixed_asset', 'livestock_election', 'project_visit', 'soil_test',
                         'coop_shareholding', 'dairy_assessment'));
alter table record_attachments drop constraint record_attachments_record_type_check;
alter table record_attachments add constraint record_attachments_record_type_check
  check (record_type in ('ledger_journal', 'sales_invoice', 'bill', 'sales_credit_note', 'supplier_credit_note', 'contact',
                         'expense_claim', 'fixed_asset', 'livestock_election', 'project_visit', 'soil_test',
                         'coop_shareholding', 'dairy_assessment'));

-- A visit that's booked (DV1-DV8): the day, who's coming, what it covers and
-- the dates the booking notice gives. Whether its report is in is worked
-- out from the assessments, never typed. Each booking has a list of things
-- to have ready, carried over from the booking before it.
create table dairy_visit_bookings (
  id bigserial primary key,
  farm_id bigint not null references farms(id),
  supply_number text check (supply_number is null or length(supply_number) between 1 and 20),
  booked_on date not null,
  booked_time text check (booked_time is null or length(booked_time) between 1 and 20),
  assessor text check (assessor is null or length(assessor) between 1 and 100),
  covers text check (covers is null or length(covers) between 1 and 200),
  upload_by date,
  reschedule_by date,
  note text check (note is null or length(note) <= 1000),
  source text not null check (source in ('typed', 'ai')),
  status text not null default 'active' check (status in ('active', 'removed')),
  removed_reason text check (removed_reason is null or length(removed_reason) between 1 and 500),
  operation_key text check (operation_key is null or length(operation_key) <= 200),
  created_by_email text not null,
  created_at timestamptz not null default now(),
  check ((status = 'removed') = (removed_reason is not null)),
  check (upload_by is null or upload_by <= booked_on),
  check (reschedule_by is null or reschedule_by <= booked_on)
);
create index dairy_visit_bookings_farm on dairy_visit_bookings (farm_id, booked_on desc);
create unique index dairy_visit_bookings_operation on dairy_visit_bookings (operation_key) where operation_key is not null;
create trigger dairy_visit_bookings_no_delete before delete on dairy_visit_bookings for each row execute function toeyee_forbid_delete();

create table dairy_visit_ready_items (
  id bigserial primary key,
  booking_id bigint not null references dairy_visit_bookings(id),
  position integer not null,
  item text not null check (length(item) between 1 and 200),
  note text check (note is null or length(note) <= 500),
  ready_on date,
  ready_by_email text,
  ready_at timestamptz,
  removed_at timestamptz,
  removed_by_email text,
  created_by_email text not null,
  created_at timestamptz not null default now(),
  check ((ready_on is null) = (ready_by_email is null) and (ready_on is null) = (ready_at is null)),
  check ((removed_at is null) = (removed_by_email is null))
);
create index dairy_visit_ready_items_booking on dairy_visit_ready_items (booking_id, position);
create trigger dairy_visit_ready_items_no_delete before delete on dairy_visit_ready_items for each row execute function toeyee_forbid_delete();
`,
};
