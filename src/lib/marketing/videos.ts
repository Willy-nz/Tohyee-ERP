import { writeAuditEvent } from "@/lib/audit";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { getAd } from "@/lib/marketing/ads";
import { checkVideo } from "@/lib/marketing/video-rules";
import { requireId } from "@/lib/validation";

/** Serialize media changes with edits; changing media always needs another review. */
export async function changeAdVideo(tx: OrgTx, id: unknown, version: unknown, file: { fileName: string; content: Uint8Array } | null) {
  if (file) checkVideo(file.fileName, file.content);
  await tx.query("select id from marketing_ads where id = $1 for update", [requireId(id, "adId")]);
  const ad = await getAd(tx, id);
  if (String(ad.version) !== String(version)) throw new ConflictError("Someone changed this ad. Reload it before changing its video.");
  await tx.query("delete from marketing_ad_videos where ad_id = $1", [ad.id]);
  if (file) await tx.query("insert into marketing_ad_videos (ad_id, content, created_by_email) values ($1, $2, $3)", [ad.id, Buffer.from(file.content), tx.actor.email]);
  await tx.query("update marketing_ads set stage = 'draft', version = version + 1, updated_at = now() where id = $1", [ad.id]);
  await writeAuditEvent(tx, { eventType: file ? "marketing.video_added" : "marketing.video_removed", entityType: "marketing_ad", entityId: ad.id, details: {} });
  return getAd(tx, ad.id);
}
export async function readAdVideo(tx: OrgTx, id: unknown): Promise<Uint8Array> {
  const ad = await getAd(tx, id);
  const row = (await tx.query<{ content: Buffer }>("select content from marketing_ad_videos where ad_id = $1", [ad.id])).rows[0];
  if (!row) throw new NotFoundError("This ad has no video.");
  return new Uint8Array(row.content);
}
