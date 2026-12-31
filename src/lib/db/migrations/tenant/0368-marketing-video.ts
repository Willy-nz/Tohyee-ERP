import type { Migration } from "@/lib/db/migrations/types";

/** Which clip in BooBooHome's Work folder an ad uses (MKT18). The clip itself is never kept here, so it isn't in backups. */
export const migration: Migration = {
  version: "0368",
  name: "marketing_video",
  sql: `
alter table marketing_ads
  add column video_id text check (video_id ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'),
  add column video_name text check (length(video_name) between 1 and 255),
  add constraint marketing_ads_video_check check ((video_id is null) = (video_name is null));
`,
};
