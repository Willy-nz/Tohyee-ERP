import type { DbClient } from "@/lib/db/transactions";
import { getOrganisation } from "@/lib/organisations/registry";

/*
 * What stops when someone is removed from an organisation, besides their
 * membership: everything that would otherwise go on acting as them.
 */

/** Ends the keys and sign-ins that work as them here, with the removal itself. */
export async function endMemberKeys(client: DbClient, organisationId: string, userId: string): Promise<{ aiKeys: number | null; farmAppKeys: number | null }> {
  // Their AI keys for this organisation stop for good, so
  // adding them back later doesn't bring old keys back to life. Removing
  // an agent account stops the keys and sign-ins that work as it here.
  const aiKeys = await client.query(
    `update ai_access_tokens set revoked_at = now()
      where organisation_id = $1 and (user_id = $2 or agent_user_id = $2) and revoked_at is null`,
    [organisationId, userId],
  );
  // Connected AI apps are rows above too; a code not yet swapped for tokens stops as well.
  await client.query("update oauth_authorization_codes set used_at = now() where organisation_id = $1 and user_id = $2 and used_at is null", [organisationId, userId]);
  // Their farm app keys too (FA2).
  const farmAppKeys = await client.query("update farm_app_keys set revoked_at = now() where organisation_id = $1 and user_id = $2 and revoked_at is null", [organisationId, userId]);
  // And the calendar screens they set up (SC9).
  await client.query("update calendar_screen_keys set revoked_at = now() where organisation_id = $1 and user_id = $2 and revoked_at is null", [organisationId, userId]);
  // And their phone photo key.
  await client.query("delete from phone_photo_keys where organisation_id = $1 and user_id = $2", [organisationId, userId]);
  return { aiKeys: aiKeys.rowCount, farmAppKeys: farmAppKeys.rowCount };
}

/** Disconnects their farm mailboxes, with everything read from them (FC15), and their CRM mailboxes (MAIL11). */
export async function disconnectMemberMailboxes(organisationId: string, userId: string): Promise<void> {
  const organisation = await getOrganisation(organisationId);
  if (!organisation || organisation.provisioningStatus !== "ready" || organisation.migrationStatus !== "current") return;
  const { disconnectMemberFarmMail } = await import("@/lib/farming/calendar");
  await disconnectMemberFarmMail(organisation, userId);
  const { disconnectMemberMail } = await import("@/lib/crm/mail/service");
  await disconnectMemberMail(organisation, userId);
}
