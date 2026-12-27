import { disconnectMemberMail } from "@/lib/crm/mail/service";
import { disconnectMemberFarmMail } from "@/lib/farming/calendar";
import { getOrganisation } from "@/lib/organisations/registry";

/** Disconnects their farm mailboxes, with everything read from them (FC15), and their CRM mailboxes (MAIL11). */
export async function disconnectMemberMailboxes(organisationId: string, userId: string): Promise<void> {
  const organisation = await getOrganisation(organisationId);
  if (!organisation || organisation.provisioningStatus !== "ready" || organisation.migrationStatus !== "current") return;
  await disconnectMemberFarmMail(organisation, userId);
  await disconnectMemberMail(organisation, userId);
}
