import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0352",
  name: "feed-health-and-outlook-ids",
  sql: `
-- BK47-BK48: when Akahu last got this account's transactions from the bank,
-- which can be long before Tohyee last asked Akahu.
alter table bank_account_settings add column feed_refreshed_at timestamptz;

-- BF12-BF13: files a check couldn't get to, and rows with an amount but no
-- date in the files it read. file_identity is a folder file's size and
-- times, so one already read is passed over without opening it.
alter table bank_file_feeds
  add column last_files_left integer not null default 0 check (last_files_left >= 0),
  add column last_rows_skipped integer not null default 0 check (last_rows_skipped >= 0);
alter table bank_file_feed_seen add column file_identity text check (file_identity is null or length(file_identity) <= 200);

-- PP11: PayPal transactions seen while still pending. The next syncs read back
-- far enough to see each one again until it's finished with.
create table paypal_pending_transactions (
  account_id bigint not null references accounts(id) on delete cascade,
  transaction_id text not null check (length(transaction_id) between 1 and 100),
  initiated_on date not null,
  first_seen_at timestamptz not null default now(),
  primary key (account_id, transaction_id)
);

-- PM31: an Outlook email's id changed when it was moved. provider_id is the
-- fixed id Outlook gives when asked; external_id stays exactly as it was,
-- because the encrypted copy is tied to it and can't be opened with any other.
-- provider_id is null for Gmail (whose ids never change) and for Outlook
-- emails copied before this until their fixed id is known.
alter table private_mail_messages
  add column provider_id text,
  -- When an old Outlook id was asked about and no longer led anywhere.
  add column provider_id_lost_at timestamptz,
  -- The first sync at which the mailbox said it no longer had the email.
  add column missing_since timestamptz;
create unique index private_mail_messages_provider_id on private_mail_messages (copy_id, provider_id) where provider_id is not null;
`,
};
