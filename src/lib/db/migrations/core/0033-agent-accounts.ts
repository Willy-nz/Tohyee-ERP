import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
    version: "0033",
    name: "agent_accounts",
    sql: `
-- Agent accounts (AGT1-AGT14, issue #222). An AI someone connects gets an
-- account of its own instead of working as the person: a row in users that
-- belongs to one person (agent_of_user_id), with its own id, name and
-- address-shaped label (the person's address with "+name" before the @), so
-- everything it does is recorded as itself. It is a member of organisations
-- in its own right, with its own role. It has no way to sign in: it is only
-- ever reached through an AI key or AI app sign-in its person made.
alter table users add column agent_of_user_id uuid references users(id) on delete cascade;
-- The name its person gave it ("Claude"); display_name is that with whose it is.
alter table users add column agent_name text check (length(agent_name) between 1 and 40);
alter table users add constraint users_agent_name_shape check ((agent_of_user_id is null) = (agent_name is null));
-- One of a person's agent accounts per name.
create unique index users_agent_name_key on users (agent_of_user_id, lower(agent_name)) where agent_of_user_id is not null;
alter table users add constraint users_agent_not_itself check (agent_of_user_id is null or agent_of_user_id <> id);
alter table users add constraint users_agent_never_admin check (agent_of_user_id is null or (not is_server_admin and not google_only));
create index users_agent_of_user_id_idx on users (agent_of_user_id) where agent_of_user_id is not null;

-- An agent account belongs to a person, never to another agent account, and
-- a person who has agent accounts can't be turned into one.
create function users_agent_owner_is_person() returns trigger language plpgsql as $$
begin
  if new.agent_of_user_id is not null then
    if exists (select 1 from users where id = new.agent_of_user_id and agent_of_user_id is not null) then
      raise exception 'An AI agent account belongs to a person, not to another agent account.' using errcode = 'check_violation';
    end if;
    if exists (select 1 from users where agent_of_user_id = new.id) then
      raise exception 'A login that has AI agent accounts can''t become one.' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;
create trigger users_agent_owner_is_person before insert or update of agent_of_user_id on users
  for each row execute function users_agent_owner_is_person();

-- The hard rule behind AGT1: whatever the code above does, the database
-- refuses a session, setup link, passkey, Google identity or two-step reset
-- for an agent account, so nobody can ever sign in as one.
create function refuse_agent_sign_in() returns trigger language plpgsql as $$
begin
  if exists (select 1 from users where id = new.user_id and agent_of_user_id is not null) then
    raise exception 'An AI agent account can''t sign in.' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger sessions_not_for_agents before insert on sessions for each row execute function refuse_agent_sign_in();
create trigger user_setup_links_not_for_agents before insert on user_setup_links for each row execute function refuse_agent_sign_in();
create trigger user_passkeys_not_for_agents before insert on user_passkeys for each row execute function refuse_agent_sign_in();
create trigger user_google_identities_not_for_agents before insert on user_google_identities for each row execute function refuse_agent_sign_in();
create trigger two_step_reset_tokens_not_for_agents before insert on two_step_reset_tokens for each row execute function refuse_agent_sign_in();

-- Which account a key or AI app sign-in works as. user_id stays the person
-- who made it (their login being on, their membership and their resets end
-- it, exactly as before); agent_user_id is the agent account it acts as.
-- Null on keys and sign-ins made before this: those still act as the person
-- until they're moved to an agent account (AGT10).
alter table ai_access_tokens add column agent_user_id uuid references users(id) on delete cascade;
create index ai_access_tokens_agent_user_id_idx on ai_access_tokens (agent_user_id) where agent_user_id is not null;

-- The agent account chosen on the consent screen, kept on the code until the
-- app swaps it for its sign-in.
alter table oauth_authorization_codes add column agent_user_id uuid references users(id) on delete cascade;
`,
  };
