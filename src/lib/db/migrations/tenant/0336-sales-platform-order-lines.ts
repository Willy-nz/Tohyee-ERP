import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0336",
  name: "sales-platform-order-lines",
  sql: `
-- Each order's lines as the shop now has them (WKL1): what's on it after any
-- edit, and how much of each is still to send. Read-only, never posted: the
-- held lines (0265) stay the record of what the books hold. Workshop makes
-- its jobs from these, so a line added by editing an order, or an order from
-- before sales were held until sent, has a job too.
create table sales_platform_order_lines (
  connection_id bigint not null references sales_platform_connections(id),
  order_external_id text not null check (length(order_external_id) between 1 and 100),
  line_external_id text not null check (length(line_external_id) between 1 and 100),
  name text not null check (length(name) between 1 and 500),
  quantity numeric(18, 6) not null check (quantity >= 0),
  -- What's left on the order after edits and refunds; null when the shop didn't say.
  current_quantity numeric(18, 6) check (current_quantity is null or current_quantity >= 0),
  -- Still to send; null when the shop didn't say.
  unfulfilled_quantity numeric(18, 6) check (unfulfilled_quantity is null or unfulfilled_quantity >= 0),
  requires_shipping boolean not null default true,
  position integer not null default 0,
  synced_at timestamptz not null default now(),
  primary key (connection_id, order_external_id, line_external_id)
);
alter table sales_platform_order_details add column lines_read boolean not null default false;

-- A product that is a piece with its kit in the one line (WKL3): the shop
-- marking the line sent means the kit went, not the piece.
alter table workshop_products drop constraint workshop_products_kind_check;
alter table workshop_products add constraint workshop_products_kind_check check (kind in ('piece', 'kit', 'piece_with_kit', 'not_a_job'));
alter table workshop_jobs add column kit_in_line boolean not null default false;
alter table workshop_jobs add constraint workshop_jobs_kit_in_line_check check (not kit_in_line or (kind = 'piece' and kit_job_id is null));
`,
};
