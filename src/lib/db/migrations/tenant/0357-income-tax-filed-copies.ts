import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0357",
  name: "income_tax_filed_copies",
  sql: `
-- A copy of an income year's figures, kept when its return's filing date and
-- assessed RIT are typed (ITX76). Never changed: a later assessment adds
-- another. Years already filed have none until they're next saved.
create table income_tax_filed_copies (
  id bigserial primary key,
  income_year integer not null check (income_year between 2000 and 2100),
  return_filed_on date not null,
  assessed_rit numeric(18, 2) not null,
  figures jsonb not null,
  created_by_email text,
  created_at timestamptz not null default now()
);
create index income_tax_filed_copies_year on income_tax_filed_copies (income_year, id);
create trigger income_tax_filed_copies_append_only before update or delete on income_tax_filed_copies
  for each row execute function toeyee_forbid_mutation();
create trigger income_tax_filed_copies_no_truncate before truncate on income_tax_filed_copies
  for each statement execute function toeyee_forbid_mutation();
`,
};
