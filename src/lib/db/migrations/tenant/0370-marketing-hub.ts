import type { Migration } from "@/lib/db/migrations/types";

/**
 * Marketing's hub (MKT29-MKT48): goals with small steps, working hours, what
 * a month should bring in, subscriptions, what each post is for, posts made
 * from others, trial reels, and which Work photos and clips are good for what.
 */
export const migration: Migration = {
  version: "0370",
  name: "marketing_hub",
  sql: `
alter table marketing_settings
  -- Marketing's own colours; null is Tohyee's.
  add column look_main text check (look_main ~ '^#[0-9a-f]{6}$'),
  add column look_accent text check (look_accent ~ '^#[0-9a-f]{6}$'),
  add column look_paper text check (look_paper ~ '^#[0-9a-f]{6}$'),
  add column posts_a_week integer check (posts_a_week between 1 and 50),
  add column hours_a_week numeric(4,1) check (hours_a_week > 0 and hours_a_week <= 100),
  add column sales_a_month numeric(14,2) check (sales_a_month > 0);

create table marketing_goals (
  id bigserial primary key,
  name text not null check (length(name) between 1 and 120),
  -- steps: how many of its steps are done; number: a count a person updates; sales: this month's sales, from the books; followers: from Analytics; contacted: people in a CRM list who have been contacted.
  measure text not null default 'steps' check (measure in ('steps', 'number', 'sales', 'followers', 'contacted')),
  -- contacted: the CRM tag or list counted.
  measure_key text check (length(measure_key) between 1 and 200),
  target numeric(14,2) check (target > 0),
  start_from numeric(14,2) not null default 0,
  reached numeric(14,2) not null default 0,
  unit text not null default '' check (length(unit) <= 30),
  starts_on date not null,
  due_on date,
  status text not null default 'on' check (status in ('on', 'later', 'done')),
  sort integer not null default 0,
  version integer not null default 1,
  created_by_email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (measure = 'steps' or target is not null),
  check (due_on is null or due_on >= starts_on)
);

create table marketing_steps (
  id bigserial primary key,
  -- A step without a goal is just something to do.
  goal_id bigint references marketing_goals(id) on delete cascade,
  words text not null check (length(words) between 1 and 200),
  -- Chosen for the next few things; the rest follow in order.
  next_up boolean not null default false,
  sort integer not null default 0,
  done_on date,
  created_by_email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index marketing_steps_goal_idx on marketing_steps (goal_id);

-- One person's time at work, for how many hours a week they do. Not payroll.
create table marketing_hours (
  id bigserial primary key,
  user_id uuid not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  step_id bigint references marketing_steps(id) on delete set null,
  note text not null default '' check (length(note) <= 200),
  created_at timestamptz not null default now(),
  check (ended_at is null or ended_at > started_at)
);
create unique index marketing_hours_running_idx on marketing_hours (user_id) where ended_at is null;
create index marketing_hours_person_idx on marketing_hours (user_id, started_at);

create table marketing_subscriptions (
  id bigserial primary key,
  name text not null check (length(name) between 1 and 120),
  amount numeric(14,2) not null check (amount > 0),
  currency_code text not null check (currency_code ~ '^[A-Z]{3}$'),
  every text not null check (every in ('week', 'month', 'year')),
  renews_on date,
  verdict text not null default 'keep' check (verdict in ('keep', 'unsure', 'cancel')),
  -- Found in the bank: what its lines start with, so it isn't suggested again.
  bank_words text check (length(bank_words) between 1 and 200),
  ended_on date,
  note text not null default '' check (length(note) <= 500),
  version integer not null default 1,
  created_by_email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- "Not a subscription": bank lines a person said no to.
create table marketing_not_subscriptions (bank_words text primary key check (length(bank_words) between 1 and 200));

alter table marketing_posts
  drop constraint marketing_posts_type_check,
  add constraint marketing_posts_type_check check (type in ('reel', 'carousel', 'photo', 'story', 'tiktok', 'email')),
  -- What it's for: awareness (new people), community (the people already here), conversion (asking them to buy).
  add column job text check (job in ('awareness', 'community', 'conversion')),
  -- A customer's review, photo or words: counted on its own, whatever its job.
  add column social_proof boolean not null default false,
  -- A trial reel: shown to people who don't follow yet.
  add column trial boolean not null default false,
  -- Made from another one: the same idea somewhere else, a later go at it, or another hook for a trial.
  add column made_from_id bigint references marketing_posts(id) on delete set null,
  add column made_as text check (made_as in ('channel', 'later', 'trial')),
  -- A picture from BooBooHome's Work folder, for a photo, carousel or cover.
  add column cover_id text check (cover_id ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'),
  add column cover_name text check (length(cover_name) between 1 and 255),
  add constraint marketing_posts_cover_check check ((cover_id is null) = (cover_name is null)),
  add constraint marketing_posts_trial_check check (not trial or type = 'reel');
create index marketing_posts_made_from_idx on marketing_posts (made_from_id);

-- What a person or their AI said about a photo or clip in BooBooHome's Work folder. The file stays there.
create table marketing_library (
  work_photo_id text primary key check (work_photo_id ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'),
  name text not null check (length(name) between 1 and 255),
  kind text not null check (kind in ('photo', 'video')),
  taken_on date,
  folder text check (length(folder) between 1 and 60),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  about text not null default '' check (length(about) <= 500),
  -- keep: use it; no: leave it out of the library. Nothing is deleted from BooBooHome.
  choice text check (choice in ('keep', 'no')),
  -- An AI's first guess, for a person to agree with.
  suggested_folder text check (length(suggested_folder) between 1 and 60),
  suggested_choice text check (suggested_choice in ('keep', 'no')),
  suggested_why text not null default '' check (length(suggested_why) <= 300),
  -- Another one of the same thing.
  same_as text,
  workshop_job_id bigint,
  version integer not null default 1,
  updated_by_email text not null,
  updated_at timestamptz not null default now()
);
create index marketing_library_folder_idx on marketing_library (folder);

alter table marketing_ideas
  -- A review from the shop, so the same one isn't brought in twice.
  add column review_id text check (length(review_id) between 1 and 100),
  add column said_on date,
  add column stars integer check (stars between 1 and 5),
  add column product text not null default '' check (length(product) <= 200);
create unique index marketing_ideas_review_idx on marketing_ideas (review_id) where review_id is not null;
`,
};
