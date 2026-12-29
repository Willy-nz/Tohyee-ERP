import type { Migration } from "@/lib/db/migrations/types";

/**
 * Marketing (MKT1-MKT9). Its campaigns are the CRM's own (`crm_campaigns`),
 * with a plan beside each, so there's one list whichever app it's opened in.
 * An ad's picture is its own table so reading a list of ads stays quick.
 */
export const migration: Migration = {
  version: "0364",
  name: "marketing",
  sql: `
create table marketing_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  updated_by_email text,
  updated_at timestamptz not null default now()
);
insert into marketing_settings (id) values (true);

create table marketing_campaign_plans (
  campaign_id bigint primary key references crm_campaigns(id) on delete cascade,
  goal text check (length(goal) between 1 and 500),
  audience text check (length(audience) between 1 and 1000),
  message text check (length(message) between 1 and 1000),
  updated_by_email text not null,
  updated_at timestamptz not null default now()
);

-- A paid campaign on Meta or Google counts towards one campaign here, so its spend is never counted twice.
create table marketing_paid_links (
  source text not null check (source in ('meta', 'google', 'tiktok')),
  paid_campaign_id text not null check (length(paid_campaign_id) between 1 and 100),
  campaign_id bigint not null references crm_campaigns(id) on delete cascade,
  linked_by_email text not null,
  linked_at timestamptz not null default now(),
  primary key (source, paid_campaign_id)
);
create index marketing_paid_links_campaign_idx on marketing_paid_links (campaign_id);

create table marketing_ads (
  id bigserial primary key,
  campaign_id bigint references crm_campaigns(id) on delete set null,
  name text not null check (length(name) between 1 and 100),
  channel text not null check (channel in ('instagram', 'facebook', 'tiktok', 'youtube', 'google', 'other')),
  format text not null check (format in ('square', 'tall', 'story', 'wide', 'words')),
  stage text not null default 'idea' check (stage in ('idea', 'draft', 'ready')),
  headline text not null default '' check (length(headline) <= 200),
  body text not null default '' check (length(body) <= 2200),
  button text not null default '' check (length(button) <= 30),
  link text not null default '' check (length(link) <= 500),
  note text not null default '' check (length(note) <= 2000),
  layout text not null default 'photo' check (layout in ('photo', 'band', 'plain', 'picture')),
  colour text not null default '#1F5FAE' check (colour ~ '^#[0-9A-Fa-f]{6}$'),
  planned_on date,
  made_by_ai boolean not null default false,
  -- An AI's retry finds the ad it already made.
  operation_key text unique,
  version integer not null default 1,
  created_by_email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index marketing_ads_campaign_idx on marketing_ads (campaign_id);
create index marketing_ads_planned_idx on marketing_ads (planned_on);

create table marketing_ad_pictures (
  id bigserial primary key,
  ad_id bigint not null unique references marketing_ads(id) on delete cascade,
  file_name text not null,
  content_type text not null check (content_type in ('image/jpeg', 'image/png')),
  byte_size integer not null,
  content bytea not null,
  created_by_email text not null,
  created_at timestamptz not null default now()
);
`,
};
