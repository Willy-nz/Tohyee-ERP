import type { Migration } from "@/lib/db/migrations/types";

/**
 * Everyday content (MKT19-MKT26): the posts, stories and emails an organisation plans
 * and puts up itself, what it starts them from (hooks, customers' own words
 * and posts it saved), and its brand notes in sections.
 */
export const migration: Migration = {
  version: "0369",
  name: "marketing_content",
  sql: `
alter table marketing_settings
  add column brand_story text check (length(brand_story) between 1 and 4000),
  add column brand_sound text check (length(brand_sound) between 1 and 4000),
  add column brand_use text check (length(brand_use) between 1 and 2000),
  -- One to a line: a caption with any of these is flagged.
  add column brand_never text check (length(brand_never) between 1 and 2000),
  add column brand_facts text check (length(brand_facts) between 1 and 4000),
  add column brand_now text check (length(brand_now) between 1 and 2000),
  add column brand_examples text check (length(brand_examples) between 1 and 10000),
  add column brand_no_hyphens boolean not null default false;

create table marketing_ideas (
  id bigserial primary key,
  -- hook: an opening line; words: what a customer said, word for word; save: someone else's post, kept for the idea in it.
  kind text not null check (kind in ('hook', 'words', 'save')),
  body text not null check (length(body) between 1 and 2000),
  category text not null default '' check (length(category) <= 60),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  -- What kind of post it suits, in the person's words ("Reel, putty press").
  suits text not null default '' check (length(suits) <= 300),
  caption text not null default '' check (length(caption) <= 2200),
  slides text not null default '' check (length(slides) <= 5000),
  -- words: who said it; save: whose post it is.
  said_by text not null default '' check (length(said_by) <= 200),
  source text not null default '' check (length(source) <= 200),
  link text check (length(link) between 1 and 500),
  permission text not null default 'unknown' check (permission in ('named', 'unnamed', 'no', 'unknown')),
  why text not null default '' check (length(why) <= 1000),
  borrow text not null default '' check (length(borrow) <= 1000),
  ours text not null default '' check (length(ours) <= 2000),
  note text not null default '' check (length(note) <= 2000),
  used_before boolean not null default false,
  version integer not null default 1,
  created_by_email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Bringing the same list in again adds nothing twice: a saved post is known by its link, a customer's words by them and who said them.
create unique index marketing_ideas_link_idx on marketing_ideas (link) where kind = 'save' and link is not null;
create unique index marketing_ideas_body_idx on marketing_ideas (kind, md5(lower(body)), (case when kind = 'words' then md5(lower(said_by)) else '' end)) where kind <> 'save' or link is null;

create table marketing_posts (
  id bigserial primary key,
  type text not null check (type in ('reel', 'carousel', 'photo', 'story', 'email')),
  status text not null default 'idea' check (status in ('idea', 'drafted', 'ready', 'scheduled', 'posted')),
  title text not null check (length(title) between 1 and 100),
  hook text not null default '' check (length(hook) <= 1000),
  caption text not null default '' check (length(caption) <= 10000),
  slides text not null default '' check (length(slides) <= 5000),
  -- Still to film, one to a line.
  shots text not null default '' check (length(shots) <= 2000),
  note text not null default '' check (length(note) <= 2000),
  campaign_id bigint references crm_campaigns(id) on delete set null,
  idea_id bigint references marketing_ideas(id) on delete set null,
  planned_on date,
  video_id text check (video_id ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'),
  video_name text check (length(video_name) between 1 and 255),
  -- What an AI first wrote, kept to compare with what the person ended up with.
  first_draft text check (length(first_draft) between 1 and 10000),
  made_by_ai boolean not null default false,
  -- The Instagram post this became.
  instagram_id text unique check (length(instagram_id) between 1 and 100),
  -- "Not this one": posts a person said aren't this card.
  not_instagram_ids text[] not null default '{}',
  posted_on date,
  operation_key text unique,
  version integer not null default 1,
  created_by_email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((video_id is null) = (video_name is null)),
  check (instagram_id is null or status = 'posted')
);
create index marketing_posts_planned_idx on marketing_posts (planned_on);
create index marketing_posts_idea_idx on marketing_posts (idea_id);
`,
};
