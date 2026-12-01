import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0325",
  name: "mail_history_years",
  sql: `
-- My mail can read back years, or everything (PM30): up to 36,500 days.
-- The farm calendar still reads back at most a year (checked in its code).
alter table farm_mail_accounts drop constraint farm_mail_accounts_history_days_check;
alter table farm_mail_accounts add constraint farm_mail_accounts_history_days_check check (history_days between 30 and 36500);
alter table farm_mail_states drop constraint farm_mail_states_history_days_check;
alter table farm_mail_states add constraint farm_mail_states_history_days_check check (history_days between 30 and 36500);
`,
};
