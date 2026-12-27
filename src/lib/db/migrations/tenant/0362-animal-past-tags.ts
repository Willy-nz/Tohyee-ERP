import type { Migration } from "@/lib/db/migrations/types";

/**
 * TRT13: the tag or EID an animal had before each change, so what was
 * recorded against the old one stays with the animal. Changes made before
 * this are taken from the audit log, which has each animal's tag and EID when
 * it was added by hand and after every edit. The log doesn't have the tags of
 * an animal that came in from a file, so its first change isn't recovered.
 */
export const migration: Migration = {
  version: "0362",
  name: "animal_past_tags",
  sql: `
create table animal_past_tags (
  id bigserial primary key,
  animal_id bigint not null references animals(id),
  what text not null check (what in ('tag', 'eid')),
  -- What it was until then: null for an EID that wasn't entered.
  value text check (value is null or length(value) between 1 and 30),
  changed_on date not null,
  changed_at timestamptz not null default now(),
  changed_by_email text not null,
  check (what = 'eid' or value is not null)
);
create index animal_past_tags_animal_idx on animal_past_tags (animal_id, what, id);
create index animal_past_tags_value_idx on animal_past_tags ((regexp_replace(lower(value), '\\s+', '', 'g')));

insert into animal_past_tags (animal_id, what, value, changed_on, changed_at, changed_by_email)
select seen.animal_id, seen.what, seen.before, (seen.created_at at time zone 'Pacific/Auckland')::date, seen.created_at, coalesce(seen.actor_email, 'unknown')
  from (
    select a.id as animal_id, kinds.what, e.created_at, e.id as event_id, e.actor_email,
           nullif(e.details ->> kinds.what, '') as value,
           lag(nullif(e.details ->> kinds.what, '')) over each_one as before,
           row_number() over each_one as place
      from audit_events e
      join animals a on a.id::text = e.entity_id
      cross join (values ('tag'), ('eid')) as kinds(what)
     where e.entity_type = 'animal' and e.event_type in ('farming.animal_added', 'farming.animal_updated') and e.details ? kinds.what
    window each_one as (partition by e.entity_id, kinds.what order by e.id)
  ) seen
 where seen.place > 1
   and regexp_replace(lower(coalesce(seen.before, '')), '\\s+', '', 'g') <> regexp_replace(lower(coalesce(seen.value, '')), '\\s+', '', 'g')
   and (seen.what = 'eid' or seen.before is not null)
   and length(coalesce(seen.before, '')) <= 30
 order by seen.event_id;

create trigger animal_past_tags_append_only before update or delete on animal_past_tags
  for each row execute function toeyee_forbid_mutation();
create trigger animal_past_tags_no_truncate before truncate on animal_past_tags
  for each statement execute function toeyee_forbid_mutation();
`,
};
