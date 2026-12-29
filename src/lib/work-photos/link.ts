import { writeAuditEvent } from "@/lib/audit";
import type { OrgTx } from "@/lib/db/org-transaction";
import { NotFoundError } from "@/lib/errors";
import { decryptSecret, encryptSecret } from "@/lib/secrets";
import type { WorkPhotoTarget } from "@/lib/work-photos/client";

/** The linked BooBooHome and its key, for the server's own use; null when there isn't one. */
export async function workPhotoTarget(tx: OrgTx): Promise<WorkPhotoTarget | null> {
  const found = await tx.query<{ address: string; key_ciphertext: string }>("select address, key_ciphertext from work_photo_link");
  const row = found.rows[0];
  return row ? { address: row.address, key: decryptSecret(row.key_ciphertext) } : null;
}

/** Keeps a link that has just been tried (WPH1). A new one takes the old one's place. */
export async function saveWorkPhotoLink(tx: OrgTx, target: WorkPhotoTarget): Promise<void> {
  await tx.query(
    `insert into work_photo_link (address, key_ciphertext, linked_by_email) values ($1, $2, $3)
     on conflict (id) do update set address = excluded.address, key_ciphertext = excluded.key_ciphertext, linked_at = now(), linked_by_email = excluded.linked_by_email`,
    [target.address, encryptSecret(target.key), tx.actor.email],
  );
  await writeAuditEvent(tx, { eventType: "work_photos.linked", entityType: "work_photo_link", entityId: "booboohome", details: { address: target.address } });
}

/** Forgets the link (WPH6). Nothing in BooBooHome changes. */
export async function removeWorkPhotoLink(tx: OrgTx): Promise<void> {
  const removed = await tx.query<{ address: string }>("delete from work_photo_link returning address");
  if (!removed.rows[0]) throw new NotFoundError("BooBooHome isn't linked.");
  await writeAuditEvent(tx, { eventType: "work_photos.unlinked", entityType: "work_photo_link", entityId: "booboohome", details: { address: removed.rows[0].address } });
}
