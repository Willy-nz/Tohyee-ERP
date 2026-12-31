import type { Migration } from "@/lib/db/migrations/types";
export const migration: Migration = {
  version: "0368", name: "marketing-video",
  sql: `create table marketing_ad_videos (
    id bigserial primary key,
    ad_id bigint not null unique references marketing_ads(id) on delete cascade,
    content bytea not null check (octet_length(content) between 24 and 10485760),
    created_by_email text not null,
    created_at timestamptz not null default now()
  );`,
};
