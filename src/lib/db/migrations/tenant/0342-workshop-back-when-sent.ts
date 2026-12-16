import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0342",
  name: "workshop-back-when-sent",
  sql: `
-- WKF1-WKF3: a piece sent to the client can't still be at the caster or
-- plater, so a casting or plating nobody recorded back is marked back then.
-- This flags those: the day back is only the latest it can have been, and
-- undoing "sent to the client" puts only these away again.
alter table workshop_batch_items add column received_when_sent boolean not null default false;
`,
};
