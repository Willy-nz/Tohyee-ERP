import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0337",
  name: "workshop-casting-note",
  sql: `
-- What goes on the note sent with a batch (WKN1-WKN5), and when it's due back.
alter table workshop_batches add column eta_on date;
alter table workshop_batches add column finish text check (finish is null or finish in ('hand_finish', 'cast_only'));
alter table workshop_batches add column greeting text check (greeting is null or length(greeting) <= 1000);
alter table workshop_batches add column mixups text check (mixups is null or length(mixups) <= 2000);

-- Each piece's number on its batch's note, kept so a piece that comes back is matched to its job.
alter table workshop_batch_items add column position integer;
update workshop_batch_items i set position = n.position
  from (select id, row_number() over (partition by batch_id order by id) as position from workshop_batch_items) n where n.id = i.id;
alter table workshop_batch_items alter column position set not null;
alter table workshop_batch_items add constraint workshop_batch_items_position_check check (position > 0);

-- What tells one wax from another, and what's to be done to it.
alter table workshop_jobs add column sides text check (sides is null or sides in ('single', 'double'));
alter table workshop_jobs add column features text check (features is null or length(features) <= 500);
alter table workshop_jobs add column finish_note text check (finish_note is null or length(finish_note) <= 500);

-- What a caster or plater usually charges (WKE1-WKE3): for an estimate of a
-- batch before its bill arrives. Never posted.
create table workshop_rates (
  id bigserial primary key,
  label text not null check (length(label) between 1 and 100),
  batch_kind text not null check (batch_kind in ('casting', 'plating')),
  -- Null: for any finish, or any metal.
  finish text check (finish is null or finish in ('hand_finish', 'cast_only')),
  metal text check (metal is null or length(metal) between 1 and 60),
  basis text not null check (basis in ('piece', 'gram', 'batch')),
  amount numeric(18, 2) not null check (amount > 0),
  active boolean not null default true,
  set_by_email text not null,
  set_at timestamptz not null default now()
);
`,
};
