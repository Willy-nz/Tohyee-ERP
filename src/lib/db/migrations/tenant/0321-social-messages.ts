import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0321",
  name: "social_messages",
  sql: `
-- Instagram and Facebook Page messages in the CRM (examples SM1-SM12), read
-- only, through the organisation's Meta connection. Meta sends each new
-- message to the organisation's webhook address as it arrives, and Tohyee
-- also reads recent conversations every few minutes in case one is missed.
create table social_message_settings (
  id boolean primary key default true check (id),
  -- Who sees the messages (SM3): owners and admins, or everyone who can
  -- open the CRM.
  who_sees text not null default 'admins' check (who_sees in ('admins', 'crm')),
  -- The secret part of the webhook address, also the verify token Meta
  -- sends back when the address is saved in the Meta app (SM4).
  webhook_key text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') check (webhook_key ~ '^[A-Za-z0-9_-]{32,100}$'),
  subscribed_page_id text check (subscribed_page_id is null or subscribed_page_id ~ '^[0-9]{1,30}$'),
  subscribed_at timestamptz,
  subscribe_error text,
  last_webhook_at timestamptz,
  last_sync_at timestamptz,
  last_sync_error text,
  updated_by_email text,
  updated_at timestamptz not null default now()
);
insert into social_message_settings (id) values (true);

-- One conversation per person per account: the person is Meta's id for them
-- on that Page or Instagram account, so the same person on both is two.
create table social_conversations (
  id uuid primary key default gen_random_uuid(),
  platform text not null check (platform in ('instagram', 'facebook')),
  account_id text not null check (account_id ~ '^[0-9]{1,30}$'),
  participant_id text not null check (participant_id ~ '^[0-9]{1,40}$'),
  meta_conversation_id text check (meta_conversation_id is null or char_length(meta_conversation_id) <= 300),
  participant_name text check (participant_name is null or char_length(participant_name) <= 200),
  participant_username text check (participant_username is null or char_length(participant_username) <= 100),
  last_message_at timestamptz,
  -- Linked to a CRM person or lead (SM9), never both.
  crm_person_id bigint references crm_people(id),
  crm_lead_id bigint references crm_leads(id),
  linked_by_email text,
  linked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (platform, account_id, participant_id),
  check (crm_person_id is null or crm_lead_id is null),
  check ((crm_person_id is null and crm_lead_id is null) = (linked_at is null))
);
create index social_conversations_recent on social_conversations (last_message_at desc nulls last, id);
create index social_conversations_person on social_conversations (crm_person_id) where crm_person_id is not null;
create index social_conversations_lead on social_conversations (crm_lead_id) where crm_lead_id is not null;

-- Each message once, by Meta's id, whether it came by webhook or by reading
-- the conversation. A message the sender takes back loses its words (SM7).
create table social_messages (
  id bigserial primary key,
  conversation_id uuid not null references social_conversations(id),
  meta_message_id text not null unique check (char_length(meta_message_id) between 1 and 300),
  from_business boolean not null,
  sent_at timestamptz not null,
  body text check (body is null or char_length(body) <= 20000),
  -- Photos, videos, files and shared posts: their kind and Meta's link to
  -- them (Meta's links stop working after a while).
  attachments jsonb not null default '[]',
  received_via text not null check (received_via in ('webhook', 'sync')),
  unsent_at timestamptz,
  created_at timestamptz not null default now(),
  check (unsent_at is null or (body is null and attachments = '[]'))
);
create index social_messages_conversation on social_messages (conversation_id, sent_at, id);

-- A lead started from a message (SM10).
alter table crm_leads drop constraint crm_leads_source_check;
alter table crm_leads add constraint crm_leads_source_check check (source in ('manual', 'import', 'web_form', 'email', 'social'));

-- Connecting Meta can also ask to read messages (SM1).
alter table analytics_meta_states add column with_messages boolean not null default false;
`,
};
