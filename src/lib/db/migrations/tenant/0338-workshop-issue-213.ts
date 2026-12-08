import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0338",
  name: "workshop-issue-213",
  sql: `
-- WKL6: an order whose lines the shop wouldn't give (older than it lets the
-- app read) was marked read with no lines, and never asked about again. It's
-- now asked about again, a day apart, and only marked read when lines came.
alter table sales_platform_order_details add column lines_tried_at timestamptz;
update sales_platform_order_details d set lines_read = false
 where lines_read and not exists (select 1 from sales_platform_order_lines l where l.connection_id = d.connection_id and l.order_external_id = d.order_external_id);

-- WKN6: the photo a person chose for the note, over the one worked out.
alter table workshop_jobs add column note_photo_id bigint;

-- WKE4: what's done to this piece that's charged on top: stones set, stamps, engravings.
alter table workshop_jobs add column stones integer not null default 0 check (stones between 0 and 99);
alter table workshop_jobs add column stamps integer not null default 0 check (stamps between 0 and 99);
alter table workshop_jobs add column engravings integer not null default 0 check (engravings between 0 and 99);
alter table workshop_rates drop constraint workshop_rates_basis_check;
alter table workshop_rates add constraint workshop_rates_basis_check check (basis in ('piece', 'gram', 'batch', 'stone', 'stamp', 'engraving'));

-- WKE5: a batch nothing more is owed on though no bill is split across it
-- (paid another way, or included in something else), with why.
alter table workshop_batches add column settled_note text check (settled_note is null or length(settled_note) between 1 and 500);
`,
};
