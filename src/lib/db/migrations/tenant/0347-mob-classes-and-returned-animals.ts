import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0347",
  name: "mob-classes-and-returned-animals",
  sql: `
-- A mob's class ages at the start of each income year, as the books' head
-- count does (MOB6). Like the books' ageing it isn't stored: class_code is
-- the class the mob was on class_on, and the rest is worked out from it.
-- A mob already here: the date of its last class change that stands; else,
-- bought or born stock, the date they came (the class on their movement);
-- else the day the mob was added, when a person last said what it was.
alter table mobs add column class_on date;
update mobs m set class_on = coalesce(
  (select e.event_date from mob_events e
    where e.mob_id = m.id and e.event_type = 'reclass' and not exists (select 1 from mob_events r where r.reverses_event_id = e.id)
    order by e.id desc limit 1),
  (select case when e.created_how in ('bought', 'born') then e.event_date else greatest(e.event_date, (m.created_at at time zone 'Pacific/Auckland')::date) end
     from mob_events e where e.mob_id = m.id and e.event_type in ('created', 'split_in', 'farm_in') order by e.id limit 1),
  (m.created_at at time zone 'Pacific/Auckland')::date);
alter table mobs alter column class_on set default ((now() at time zone 'Pacific/Auckland')::date);
alter table mobs alter column class_on set not null;

-- A class change: the day its from-class was right, for putting it back.
-- Null on one from before, whose from-class hadn't been aged.
alter table mob_events add column from_class_on date;

-- Tagged animals put back in a mob when its sale or death is reversed (AN10).
alter table animal_mobs drop constraint animal_mobs_how_in_check;
alter table animal_mobs add constraint animal_mobs_how_in_check check (how_in in ('tagged', 'moved', 'split', 'merged', 'returned'));
create index animal_mobs_out_event on animal_mobs (out_event_id) where out_event_id is not null;
create index animal_mobs_animal on animal_mobs (animal_id, from_on);
`,
};
