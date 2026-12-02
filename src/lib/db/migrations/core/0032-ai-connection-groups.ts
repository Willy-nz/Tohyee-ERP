import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
    version: "0032",
    name: "ai_connection_groups",
    sql: `
-- One AI app sign-in for several organisations. People set an AI app up
-- once: at sign-in they tick the organisations it may use, each at its own
-- level, and can add more later from an organisation's AI page without
-- reconnecting. Each organisation stays its own row in ai_access_tokens
-- (kind 'connection'), with its own level, role ceiling, history name and
-- endings, exactly as before; the rows made by one sign-in share a
-- connection_group. The app's tokens (oauth_tokens) belong to the row the
-- sign-in made first, whether or not that organisation is still in the
-- connection; they reach every working row in its group.
alter table ai_access_tokens add column connection_group uuid;
update ai_access_tokens set connection_group = gen_random_uuid() where kind = 'connection' and connection_group is null;
alter table ai_access_tokens add constraint ai_access_tokens_group_shape check ((kind = 'connection') = (connection_group is not null));
create index ai_access_tokens_connection_group on ai_access_tokens (connection_group) where connection_group is not null;

-- Every organisation and level chosen at sign-in, first one included:
-- [{"organisationId": "...", "accessLevel": "read"}, ...]. Null on codes
-- made before this, which are for organisation_id at access_level alone.
alter table oauth_authorization_codes add column choices jsonb check (choices is null or jsonb_typeof(choices) = 'array');
`,
  };
