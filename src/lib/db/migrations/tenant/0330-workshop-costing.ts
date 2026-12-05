import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0330",
  name: "workshop-costing",
  sql: `
-- Workshop costing (WKC1-WKC12): what each made-to-order job costs, held in
-- a work in progress account until the job is sent, then moved to cost of
-- sales. A bill line coded to the work in progress account is put on a
-- batch (split by weight within a metal, or evenly per piece) or on one
-- job. Costing is off until both accounts are chosen.
alter table workshop_settings add column wip_account_id bigint references accounts(id);
alter table workshop_settings add column cost_account_id bigint references accounts(id);

create table workshop_cost_splits (
  id bigserial primary key,
  -- A line of an approved bill, which is frozen and never deleted. Not a foreign
  -- key, so the database's own guard on bill_lines stays the one that answers.
  bill_line_id bigint not null,
  method text not null check (method in ('weight', 'even', 'job')),
  batch_id bigint references workshop_batches(id),
  job_id bigint references workshop_jobs(id),
  metal text check (metal is null or length(metal) between 1 and 60),
  -- What the line put into work in progress, before GST, in the organisation's own currency.
  amount numeric(18, 2) not null check (amount > 0),
  -- The bill's date: the day the cost is in the books.
  cost_date date not null,
  source text not null default 'typed' check (source in ('typed', 'ai')),
  status text not null default 'active' check (status in ('active', 'removed')),
  removed_reason text check (removed_reason is null or length(removed_reason) between 1 and 500),
  operation_key text unique,
  created_by_email text not null,
  created_at timestamptz not null default now(),
  check ((method = 'job') = (job_id is not null)),
  check ((method = 'job') = (batch_id is null)),
  check ((method = 'weight') = (metal is not null)),
  check ((status = 'removed') = (removed_reason is not null))
);
-- A bill line is put on jobs once.
create unique index workshop_cost_splits_line_key on workshop_cost_splits (bill_line_id) where status = 'active';
create index workshop_cost_splits_batch_idx on workshop_cost_splits (batch_id) where batch_id is not null;
create trigger workshop_cost_splits_no_delete before delete on workshop_cost_splits for each row execute function toeyee_forbid_delete();

-- A job's share of a split. moved_on and moved_journal_id are set while
-- the share is in cost of sales, and empty while it's in work in progress.
create table workshop_job_costs (
  id bigserial primary key,
  split_id bigint not null references workshop_cost_splits(id),
  job_id bigint not null references workshop_jobs(id),
  amount numeric(18, 2) not null check (amount >= 0),
  moved_on date,
  moved_journal_id bigint references ledger_journals(id),
  unique (split_id, job_id),
  check ((moved_on is null) = (moved_journal_id is null))
);
create index workshop_job_costs_job_idx on workshop_job_costs (job_id);
create trigger workshop_job_costs_no_delete before delete on workshop_job_costs for each row execute function toeyee_forbid_delete();

-- Each move between the two accounts gets its own key.
create sequence workshop_cost_move_seq;

-- Journals Workshop posts are their own origin, so the ledger sends people back to Workshop to undo them.
alter table ledger_journals drop constraint ledger_journals_origin_check;
alter table ledger_journals add constraint ledger_journals_origin_check
  check (origin in ('manual', 'correction', 'inventory', 'fx_revaluation', 'invoice', 'customer_payment', 'bill',
                    'supplier_payment', 'sales_credit_note', 'sales_credit_note_refund',
                    'supplier_credit_note', 'supplier_credit_note_refund', 'customer_overpayment_refund',
                    'bank_transaction', 'bank_transfer', 'customer_payment_batch', 'supplier_payment_batch',
                    'expense_claim', 'expense_claim_payment', 'fixed_asset_depreciation', 'fixed_asset_disposal',
                    'opening_balance', 'payroll', 'livestock_valuation', 'livestock_rations', 'recode', 'history', 'sales_when_sent',
                    'spreading', 'workshop'));
`,
};
