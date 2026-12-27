import type { Migration } from "@/lib/db/migrations/types";

/**
 * A connected mailbox whose owner has left keeps its row, with no tokens, so
 * the emails already on the timeline stay and whatever read from it can say
 * why it stopped. Report emails keep their set-up when a mailbox is
 * disconnected, as the bank feeds and the bills inbox already do.
 */
export const migration: Migration = {
  version: "0358",
  name: "mailboxes-of-people-who-leave",
  sql: `
alter table crm_connected_accounts drop constraint crm_connected_accounts_status_check;
alter table crm_connected_accounts alter column refresh_token_ciphertext drop not null;
alter table crm_connected_accounts add constraint crm_connected_accounts_status_check
  check (status in ('active', 'paused', 'disconnected'));
alter table crm_connected_accounts add constraint crm_connected_accounts_tokens_check
  check (case when status = 'disconnected' then refresh_token_ciphertext is null and access_token_ciphertext is null
              else refresh_token_ciphertext is not null end);

alter table analytics_report_mailboxes drop constraint analytics_report_mailboxes_check;
alter table analytics_report_mailboxes drop constraint analytics_report_mailboxes_account_id_fkey;
alter table analytics_report_mailboxes add constraint analytics_report_mailboxes_account_id_fkey
  foreign key (account_id) references crm_connected_accounts(id) on delete set null;
alter table analytics_report_mailboxes add constraint analytics_report_mailboxes_check
  check ((kind = 'crm' and host is null and port is null and username is null and password_ciphertext is null)
      or (kind = 'imap' and account_id is null and host is not null and port = 993 and username is not null and password_ciphertext is not null));
`,
};
