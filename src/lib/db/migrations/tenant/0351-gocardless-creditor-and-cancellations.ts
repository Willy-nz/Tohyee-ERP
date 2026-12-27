import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0351",
  name: "gocardless-creditor-and-cancellations",
  sql: `
-- GC12: which GoCardless creditor the connection is for, so its access token
-- can be replaced only by another one for the same creditor. Null on
-- connections made before this, until the next check fills it in.
alter table gocardless_settings add column creditor_id text check (creditor_id is null or length(creditor_id) between 1 and 100);

-- GC11: a collection someone cancelled in GoCardless stays cancelled until a
-- person chooses Try again. cancelling_because is written before Tohyee asks
-- for a cancellation of its own (GC8, GC9), so the two are never mixed up.
alter table gocardless_collections
  add column stopped_in_gocardless boolean not null default false,
  add column cancelling_because text check (cancelling_because is null or length(cancelling_because) <= 500);

-- Ones cancelled in GoCardless before this, on an authority that's still
-- active. Tohyee's own cancellations say "Cancelled because".
update gocardless_collections g set stopped_in_gocardless = true
  from gocardless_authorities a
 where a.id = g.authority_id and a.status = 'active' and g.status = 'cancelled'
   and coalesce(g.notice, '') not like 'Cancelled because %';
`,
};
