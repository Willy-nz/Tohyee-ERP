import { type Actor, withOrganisationTransaction } from "@/lib/db/org-transaction";
import type { OrganisationRecord } from "@/lib/organisations/registry";
import { type CopyKeys, open, threadKey } from "@/lib/private-mail/crypto";
import { fixedOutlookId, type PrivateMail } from "@/lib/private-mail/providers";

/*
 * PM31: an Outlook email's ordinary id changes when it's moved. Copies now
 * keep the fixed id Outlook gives instead (provider_id). An email copied
 * before that keeps the id it was encrypted with (external_id) for ever, as
 * nothing else can open it, and has its fixed id added beside it: by asking
 * Outlook with the old id, or, once that no longer works, when the same email
 * turns up again in a ticked folder. Until one of those, it's kept as it is.
 */

const ACTOR: Actor = { userId: null, email: "private-mail@tohyee" };
/** Old ids asked about in one sync. */
export const MAX_FIXED_IDS_PER_SYNC = 300;

/** SQL: the rows whose id at the provider is in $2. Both sides have an index. */
export const AT_PROVIDER = "(provider_id = any($2::text[]) or (provider_id is null and external_id = any($2::text[])))";

/** Adds the fixed ids of emails copied before, newest first. */
export async function fixOutlookIds(organisation: OrganisationRecord, copyId: string, token: string): Promise<void> {
  const old = await withOrganisationTransaction(organisation, ACTOR, (tx) =>
    tx.query<{ id: string; external_id: string }>(
      `select id::text, external_id from private_mail_messages where copy_id = $1 and provider_id is null and provider_id_lost_at is null
        order by private_mail_messages.sent_at desc, private_mail_messages.id desc limit $2`,
      [copyId, MAX_FIXED_IDS_PER_SYNC],
    ),
  );
  for (const row of old.rows) {
    const fixed = await fixedOutlookId(token, row.external_id);
    await withOrganisationTransaction(organisation, ACTOR, (tx) =>
      // An email stored twice under two old ids: the first keeps the fixed id, and the other stays readable as it is.
      tx.query(
        `update private_mail_messages m set provider_id = case when taken then null else $3::text end, provider_id_lost_at = case when $3::text is null or taken then now() end
           from (select exists (select 1 from private_mail_messages o where o.copy_id = $1 and o.provider_id = $3::text) as taken) t
          where m.copy_id = $1 and m.id = $2 and m.provider_id is null`,
        [copyId, row.id, fixed],
      ),
    );
  }
}

/**
 * The email just read, if it was copied before under an old id: the same
 * conversation and time, and word for word the same text. It gets the fixed
 * id instead of being copied twice. Gives its date, or null when it's new.
 */
export async function linkCopiedBefore(organisation: OrganisationRecord, copyId: string, keys: CopyKeys, mail: PrivateMail): Promise<string | null> {
  return withOrganisationTransaction(organisation, ACTOR, async (tx) => {
    const found = await tx.query<{ id: string; external_id: string; sent_at: string; body: Buffer }>(
      `select id::text, external_id, sent_at::text, body from private_mail_messages
        where copy_id = $1 and provider_id is null and thread_key = $2 and sent_at = $3 order by private_mail_messages.id for update`,
      [copyId, threadKey(keys, mail.threadId), mail.sentAt],
    );
    for (const row of found.rows) {
      if (open(keys, "body", row.external_id, row.body).toString("utf8") !== mail.text) continue;
      await tx.query("update private_mail_messages set provider_id = $2, provider_id_lost_at = null where id = $1", [row.id, mail.externalId]);
      return row.sent_at;
    }
    return null;
  });
}
