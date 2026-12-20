import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0343",
  name: "retry-orders-paid-in-another-currency",
  sql: `
-- SPC54: orders paid in another currency used to be refused and are now
-- brought in at the shop's own amounts. Nothing changes on them in the shop,
-- so syncs alone would leave them out: each one whose last word in the log
-- is that refusal is tried again at the next sync (as SPC53 does for a
-- setting that was missing). One still refused gives its place up again.
insert into sales_platform_documents (platform, store_domain, record_kind, external_id, connection_id, state, retry)
select c.platform, c.store_domain, 'order', l.external_id, c.id, 'open', true
  from (select distinct on (connection_id, external_id) connection_id, external_id, action, message
          from sales_platform_sync_log
         where record_kind = 'order' and external_id is not null and connection_id is not null
         order by connection_id, external_id, id desc) l
  join sales_platform_connections c on c.id = l.connection_id
 where l.action = 'failed' and l.message like '% was paid in ___; Tohyee only brings in orders in %'
on conflict (platform, store_domain, record_kind, external_id) do update set retry = true, updated_at = now()
 where sales_platform_documents.state = 'open';
`,
};
