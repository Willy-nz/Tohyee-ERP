import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0326",
  name: "herd_tests",
  sql: `
-- Herd tests (HT1-HT8): one test day on a farm, and each cow's result from
-- the herd testing company's report. Kept as reported: litres, fat and
-- protein (percent and kg) and somatic cell count in thousands per mL.
-- Removing a test keeps it, marked removed with the reason, so an AI's
-- batch can be undone as a whole.
create table herd_tests (
  id bigserial primary key,
  farm_id bigint not null references farms(id),
  tested_on date not null,
  tester text check (tester is null or length(tester) between 1 and 100),
  note text check (note is null or length(note) <= 500),
  source text not null check (source in ('typed', 'import', 'ai')),
  status text not null default 'active' check (status in ('active', 'removed')),
  removed_reason text check (removed_reason is null or length(removed_reason) between 1 and 500),
  operation_key text check (operation_key is null or length(operation_key) <= 200),
  created_by_email text not null,
  created_at timestamptz not null default now(),
  check ((status = 'removed') = (removed_reason is not null))
);
create index herd_tests_farm on herd_tests (farm_id, tested_on desc);
create unique index herd_tests_operation on herd_tests (operation_key) where operation_key is not null;
create trigger herd_tests_no_delete before delete on herd_tests for each row execute function toeyee_forbid_delete();

create table herd_test_results (
  id bigserial primary key,
  herd_test_id bigint not null references herd_tests(id),
  animal_id bigint not null references animals(id),
  litres numeric(5, 1) check (litres is null or (litres >= 0 and litres <= 200)),
  fat_percent numeric(4, 2) check (fat_percent is null or (fat_percent >= 0 and fat_percent <= 20)),
  protein_percent numeric(4, 2) check (protein_percent is null or (protein_percent >= 0 and protein_percent <= 20)),
  fat_kg numeric(5, 2) check (fat_kg is null or (fat_kg >= 0 and fat_kg <= 20)),
  protein_kg numeric(5, 2) check (protein_kg is null or (protein_kg >= 0 and protein_kg <= 20)),
  scc_thousands integer check (scc_thousands is null or (scc_thousands >= 0 and scc_thousands <= 100000)),
  unique (herd_test_id, animal_id)
);
create index herd_test_results_animal on herd_test_results (animal_id);
create trigger herd_test_results_no_delete before delete on herd_test_results for each row execute function toeyee_forbid_delete();
`,
};
