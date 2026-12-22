import type { Migration } from "@/lib/db/migrations/types";

/**
 * What a person has checked on Books check (BC1-BC13). A journal or a bank
 * match can't change once made, so a tick on one stays true. A balance can, so its tick keeps
 * the balance it was given for. Every change is also in audit_events.
 */
export const migration: Migration = {
  version: "0344",
  name: "books-check",
  sql: `
create table journal_checks (
  journal_id bigint primary key references ledger_journals(id),
  status text not null check (status in ('checked','query')),
  note text check (note is null or length(note) between 1 and 500),
  checked_by_user_id uuid not null,
  checked_by_email text not null,
  checked_at timestamptz not null default now(),
  check (status = 'checked' or note is not null)
);

create table bank_match_checks (
  reconciliation_id bigint primary key references bank_reconciliations(id),
  status text not null check (status in ('checked','query')),
  note text check (note is null or length(note) between 1 and 500),
  checked_by_user_id uuid not null,
  checked_by_email text not null,
  checked_at timestamptz not null default now(),
  check (status = 'checked' or note is not null)
);

create table balance_checks (
  account_id bigint not null references accounts(id),
  period_end date not null,
  balance numeric not null,
  note text not null check (length(note) between 1 and 500),
  checked_by_user_id uuid not null,
  checked_by_email text not null,
  checked_at timestamptz not null default now(),
  primary key (account_id, period_end)
);
`,
};
