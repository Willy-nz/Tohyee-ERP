import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0329",
  name: "workshop",
  sql: `
-- Made-to-order jobs (WK1-WK16): a piece made for one customer's order,
-- followed from the order through a kit going out, the impression coming
-- back, casting, polishing, plating and sending. Where a job is at is
-- worked out from the order, its invoice and payment, what the shop has
-- sent and the batches below; only what nothing else can tell (the
-- impression arriving, the piece polished) is recorded by a person.
create table workshop_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  casting_note text check (casting_note is null or length(casting_note) <= 4000),
  plating_note text check (plating_note is null or length(plating_note) <= 4000),
  updated_by_email text,
  updated_at timestamptz not null default now()
);
insert into workshop_settings default values;

-- How a product's order lines are treated: a piece to make, a kit, or not
-- a job at all (a chain, an add-on). Keyed by the product's name, lower
-- case, without its variant.
create table workshop_products (
  product_key text primary key check (length(product_key) between 1 and 300 and product_key = lower(product_key)),
  kind text not null check (kind in ('piece', 'kit', 'not_a_job')),
  set_by_email text not null,
  set_at timestamptz not null default now()
);

create table workshop_jobs (
  id bigserial primary key,
  kind text not null check (kind in ('piece', 'kit')),
  source text not null check (source in ('order', 'typed', 'ai')),
  -- The shop order line it was made from.
  connection_id bigint references sales_platform_connections(id),
  order_external_id text check (order_external_id is null or length(order_external_id) between 1 and 100),
  line_external_id text check (line_external_id is null or length(line_external_id) between 1 and 100),
  order_name text check (order_name is null or length(order_name) <= 100),
  -- A job added by hand can name the invoice it's for.
  invoice_id bigint references sales_invoices(id),
  contact_id bigint references contacts(id),
  description text not null check (length(description) between 1 and 500),
  quantity numeric(18, 6) not null default 1 check (quantity > 0),
  metal text check (metal is null or length(metal) between 1 and 60),
  plated boolean not null default false,
  -- The kit job whose kit and impression this piece uses.
  kit_job_id bigint references workshop_jobs(id),
  promised_on date,
  note text check (note is null or length(note) <= 1000),
  status text not null default 'active' check (status in ('active', 'removed')),
  removed_reason text check (removed_reason is null or length(removed_reason) between 1 and 500),
  operation_key text check (operation_key is null or length(operation_key) <= 200),
  created_by_email text not null,
  created_at timestamptz not null default now(),
  check ((status = 'removed') = (removed_reason is not null)),
  check ((source = 'order') = (connection_id is not null and order_external_id is not null and line_external_id is not null)),
  check (kind = 'piece' or (kit_job_id is null and not plated)),
  check (kit_job_id is null or kit_job_id <> id)
);
create unique index workshop_jobs_order_line on workshop_jobs (connection_id, order_external_id, line_external_id) where source = 'order';
create unique index workshop_jobs_operation on workshop_jobs (operation_key) where operation_key is not null;
create index workshop_jobs_contact on workshop_jobs (contact_id);
create index workshop_jobs_kit on workshop_jobs (kit_job_id) where kit_job_id is not null;
create trigger workshop_jobs_no_delete before delete on workshop_jobs for each row execute function toeyee_forbid_delete();

-- What a person (or their AI, on their word) recorded happening to a job.
-- Undoing one keeps it, marked undone.
create table workshop_job_events (
  id bigserial primary key,
  job_id bigint not null references workshop_jobs(id),
  stage text not null check (stage in ('kit_sent', 'impression_received', 'polished', 'sent_to_client')),
  happened_on date not null,
  note text check (note is null or length(note) <= 500),
  source text not null check (source in ('typed', 'ai')),
  created_by_email text not null,
  created_at timestamptz not null default now(),
  undone_at timestamptz,
  undone_by_email text,
  check ((undone_at is null) = (undone_by_email is null))
);
create unique index job_events_one on workshop_job_events (job_id, stage) where undone_at is null;
create trigger job_events_no_delete before delete on workshop_job_events for each row execute function toeyee_forbid_delete();

-- Pieces sent away together, to be cast or plated, and what came back.
create table workshop_batches (
  id bigserial primary key,
  kind text not null check (kind in ('casting', 'plating')),
  contact_id bigint references contacts(id),
  sent_on date not null,
  note text check (note is null or length(note) <= 4000),
  source text not null check (source in ('typed', 'ai')),
  status text not null default 'active' check (status in ('active', 'removed')),
  removed_reason text check (removed_reason is null or length(removed_reason) between 1 and 500),
  operation_key text check (operation_key is null or length(operation_key) <= 200),
  created_by_email text not null,
  created_at timestamptz not null default now(),
  check ((status = 'removed') = (removed_reason is not null))
);
create unique index job_batches_operation on workshop_batches (operation_key) where operation_key is not null;
create trigger job_batches_no_delete before delete on workshop_batches for each row execute function toeyee_forbid_delete();

create table workshop_batch_items (
  id bigserial primary key,
  batch_id bigint not null references workshop_batches(id),
  job_id bigint not null references workshop_jobs(id),
  received_on date,
  -- back: it came back right. redo: it has to go again (a recast, a replate).
  outcome text check (outcome is null or outcome in ('back', 'redo')),
  outcome_note text check (outcome_note is null or length(outcome_note) <= 500),
  -- The piece's weight, for sharing the bill later, and where it came from.
  weight_grams numeric(10, 3) check (weight_grams is null or weight_grams > 0),
  weight_source text check (weight_source is null or weight_source in ('typed', 'asked', 'photo')),
  received_by_email text,
  check ((received_on is null) = (outcome is null)),
  check ((weight_grams is null) = (weight_source is null)),
  unique (batch_id, job_id)
);
create index job_batch_items_job on workshop_batch_items (job_id);
create trigger job_batch_items_no_delete before delete on workshop_batch_items for each row execute function toeyee_forbid_delete();

-- A job's photos, files and notes.
alter table record_notes drop constraint record_notes_record_type_check;
alter table record_notes add constraint record_notes_record_type_check
  check (record_type in ('ledger_journal', 'sales_invoice', 'bill', 'sales_credit_note', 'supplier_credit_note', 'contact',
                         'expense_claim', 'fixed_asset', 'livestock_election', 'project_visit', 'soil_test',
                         'coop_shareholding', 'dairy_assessment', 'workshop_job'));
alter table record_attachments drop constraint record_attachments_record_type_check;
alter table record_attachments add constraint record_attachments_record_type_check
  check (record_type in ('ledger_journal', 'sales_invoice', 'bill', 'sales_credit_note', 'supplier_credit_note', 'contact',
                         'expense_claim', 'fixed_asset', 'livestock_election', 'project_visit', 'soil_test',
                         'coop_shareholding', 'dairy_assessment', 'workshop_job'));
`,
};
