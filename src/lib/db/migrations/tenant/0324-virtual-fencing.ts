import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0324",
  name: "virtual_fencing",
  sql: `
-- Virtual fencing (VF1-VF8): each farm can be connected to the farm's own
-- openpasture server. Tohyee keeps the address, the token (encrypted) and
-- the version openpasture last reported; collars and alerts are read from
-- openpasture each time and not kept here.
create table virtual_fence_connections (
  farm_id bigint primary key references farms(id),
  address text not null check (address ~ '^https?://' and length(address) <= 300),
  token_encrypted text not null,
  server_version text check (server_version is null or length(server_version) <= 40),
  remote_farm_name text check (remote_farm_name is null or length(remote_farm_name) <= 100),
  checked_at timestamptz not null,
  connected_by_email text not null,
  connected_at timestamptz not null default now()
);

-- Which openpasture paddock each Tohyee paddock was sent as, and which of
-- its boundary versions went (VF4-VF6).
create table virtual_fence_paddock_links (
  paddock_id bigint primary key references paddocks(id),
  farm_id bigint not null references farms(id),
  remote_id text not null check (remote_id ~ '^[A-Za-z0-9_-]{1,80}$'),
  boundary_id bigint not null references paddock_boundaries(id),
  sent_name text not null,
  sent_by_email text not null,
  sent_at timestamptz not null default now()
);
create unique index virtual_fence_paddock_links_remote on virtual_fence_paddock_links (farm_id, remote_id);
`,
};
