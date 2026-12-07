import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0333",
  name: "workshop-due-and-rush",
  sql: `
-- A workshop's usual turnaround (WKD1-WKD6): how long a piece takes once its
-- impression is in, how much longer when it's plated, and how many working
-- days a kit takes to send. Empty until an admin says: nothing is due then
-- unless a person gives a job its own promised day.
alter table workshop_settings add column piece_weeks integer check (piece_weeks between 1 and 52);
alter table workshop_settings add column plated_extra_weeks integer check (plated_extra_weeks between 0 and 52);
alter table workshop_settings add column kit_working_days integer check (kit_working_days between 1 and 30);

-- A job a person has marked to be done first.
alter table workshop_jobs add column rush boolean not null default false;

-- An order tag can also mean "rush": every job on that order is one while the tag is on.
alter table workshop_status_tags drop constraint workshop_status_tags_stage_check;
alter table workshop_status_tags add constraint workshop_status_tags_stage_check check (stage in ('none', 'kit_sent', 'impression_received', 'polished', 'sent_to_client', 'rush'));
`,
};
