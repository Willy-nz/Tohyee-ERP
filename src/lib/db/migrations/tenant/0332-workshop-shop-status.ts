import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0332",
  name: "workshop-shop-status",
  sql: `
-- Workshop reads each order's status from the shop (WKS1-WKS6). A shop that
-- tracks its orders with tags ("In production", "Completed") keeps doing so
-- there: the order's tags are kept as the shop sends them, and each tag that
-- means a stage moves the order's jobs to it.
alter table sales_platform_order_details add column order_tags text[];

-- What a tag means, once a person has said (until then it's taken from the
-- tag's words). 'none' is a tag that isn't a status.
create table workshop_status_tags (
  tag_key text primary key check (length(tag_key) between 1 and 255),
  stage text not null check (stage in ('none', 'kit_sent', 'impression_received', 'polished', 'sent_to_client')),
  updated_by_email text not null,
  updated_at timestamptz not null default now()
);

-- A stage can now come from the shop's status, as well as from a person or their AI.
alter table workshop_job_events drop constraint workshop_job_events_source_check;
alter table workshop_job_events add constraint workshop_job_events_source_check check (source in ('typed', 'ai', 'shop'));
`,
};
