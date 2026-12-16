import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0342",
  name: "workshop-back-when-sent",
  sql: `
-- WKF1-WKF3: a piece sent to the client can't still be at the caster or
-- plater. Its casting or plating still open is marked back, and this says it
-- was marked so because the piece was sent (the day it came back isn't
-- known), so undoing "sent to the client" can put it away again while it
-- is still "back".
alter table workshop_batch_items add column received_when_sent boolean not null default false;
`,
};
