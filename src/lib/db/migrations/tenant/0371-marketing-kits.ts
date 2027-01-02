import type { Migration } from "@/lib/db/migrations/types";

/** Kits to follow up (MKT50): kit-only orders a person ticked as having led to a piece, and customers never listed. */
export const migration: Migration = {
  version: "0371",
  name: "marketing_kits",
  sql: `
create table marketing_kits_ordered (
  connection_id bigint not null references sales_platform_connections(id),
  order_external_id text not null check (length(order_external_id) between 1 and 100),
  ticked_by_email text not null,
  ticked_at timestamptz not null default now(),
  primary key (connection_id, order_external_id)
);
-- Names never listed (the owner's own orders), one to a line.
alter table marketing_settings add column kits_leave_out text not null default '' check (length(kits_leave_out) <= 2000);
`,
};
