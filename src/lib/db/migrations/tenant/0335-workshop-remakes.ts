import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0335",
  name: "workshop-remakes",
  sql: `
-- A stage known to have happened on a day nobody knows (WKR5): one taken from
-- the shop's status, or recorded long after. The day kept is the day it was
-- recorded; it's shown as unknown, and never later than the stage after it.
alter table workshop_job_events add column date_unknown boolean not null default false;
update workshop_job_events set date_unknown = true where source = 'shop';

-- A piece made again (WKR1-WKR4): from this day its casting (or plating)
-- starts over, and what was recorded after the first go no longer counts.
alter table workshop_jobs add column remade_on date;
alter table workshop_jobs add column remade_kind text check (remade_kind is null or remade_kind in ('casting', 'plating'));
alter table workshop_jobs add constraint workshop_jobs_remade_check check ((remade_on is null) = (remade_kind is null));

-- What a job with no order is for (WKR6): it's on batches, notes and costs, and was never a sale.
alter table workshop_jobs add column purpose text check (purpose is null or purpose in ('competition', 'personal', 'remake', 'sample', 'other'));
`,
};
