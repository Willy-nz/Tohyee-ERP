import type { Migration } from "@/lib/db/migrations/types";

/**
 * The BooBooHome whose Work photos and videos this organisation shows
 * (WPH1-WPH6). One row at most. Only the address and its key are kept: the
 * photos stay where they are.
 */
export const migration: Migration = {
  version: "0363",
  name: "work_photo_link",
  sql: `
create table work_photo_link (
  id boolean primary key default true check (id),
  address text not null check (length(address) between 10 and 300),
  key_ciphertext text not null,
  linked_at timestamptz not null default now(),
  linked_by_email text not null
);
`,
};
