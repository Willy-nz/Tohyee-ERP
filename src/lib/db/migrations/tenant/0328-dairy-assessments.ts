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
`,
};
