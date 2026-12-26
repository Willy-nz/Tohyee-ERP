import type { Migration } from "@/lib/db/migrations/types";

export const migration: Migration = {
  version: "0350",
  name: "read-missed-mail-and-refunds-again",
  sql: `
-- IMAP mailboxes used to hand the bills inbox and the bank file feeds only
-- spreadsheet and text files, so a message with a PDF bill, a photo, or an OFX
-- or QIF statement was marked read with nothing taken from it (BI2, BF7). The
-- IMAP messages that gave nothing are forgotten, so they're read once more.
-- Messages that did give something, and every Gmail and Microsoft one, stay
-- read. Adding a file again is still caught by its key and its contents.
delete from bill_inbox_mail_seen where location like 'imap:%' and files_added = 0;

delete from bank_file_feed_seen m
 where m.location like 'mailbox:imap:%' and m.item_key like '%/'
   and not exists (select 1 from bank_file_feed_seen f
                    where f.account_id = m.account_id and f.location = m.location and f.item_key <> m.item_key
                      and left(f.item_key, length(m.item_key)) = m.item_key and f.lines_added > 0);

-- SPC59: a Shopify refund first read while its money was still going through
-- was kept as finished with no credit note. The invoiced orders those refunds
-- are on are read again at the next sync; a refund that did return no money
-- stays as it is.
update sales_platform_documents o set retry = true, updated_at = now()
 where o.record_kind = 'order' and o.platform = 'shopify' and o.invoice_id is not null and o.state <> 'cancelled' and not o.retry
   and exists (select 1 from sales_platform_documents r
                where r.record_kind = 'refund' and r.platform = o.platform and r.store_domain = o.store_domain
                  and r.order_external_id = o.external_id and r.state = 'done' and r.credit_note_id is null);
`,
};
