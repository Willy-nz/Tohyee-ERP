import { type Actor, withOrganisationTransaction } from "@/lib/db/org-transaction";
import { type MailProvider, refreshAccess } from "@/lib/email/oauth-providers";
import { providerApp } from "@/lib/email/provider-apps";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";
import { requireCrm } from "@/lib/organisations/crm-switch";
import { isCurrentMember } from "@/lib/organisations/current-member";
import type { OrganisationRecord } from "@/lib/organisations/registry";
import { decryptSecret, encryptSecret } from "@/lib/secrets";

type AccountRow = {
  id: string;
  provider: MailProvider;
  email: string;
  refresh_token_ciphertext: string;
  access_token_ciphertext: string | null;
  access_token_expires_at: string | null;
  status: "active" | "paused" | "disconnected";
};

/** Why a mailbox isn't read while its owner's access has ended or their login is off. */
export const OWNER_AWAY = "The person who connected this mailbox can't use this organisation now, so it isn't being read.";

/** Reuses a member's CRM connection without exposing tokens to HTTP callers. */
export async function reportMailboxToken(
  organisation: OrganisationRecord,
  actor: Actor,
  accountId: string,
): Promise<{ provider: MailProvider; token: string }> {
  if (!actor.userId || !(await isCurrentMember(organisation.id, actor.userId))) {
    throw new ConflictError(`${OWNER_AWAY} Connect another mailbox on CRM › Email and calendar and set this up again.`);
  }
  const prepared = await withOrganisationTransaction(organisation, actor, async (tx) => {
    await requireCrm(tx);
    const found = await tx.query<AccountRow & { user_id: string }>(
      `select id, user_id, provider, email, refresh_token_ciphertext, access_token_ciphertext,
              access_token_expires_at, status from crm_connected_accounts where id = $1`,
      [accountId],
    );
    const account = found.rows[0];
    if (!account) throw new NotFoundError("Connected mailbox not found.");
    if (account.user_id !== actor.userId) throw new ForbiddenError("Someone else connects this mailbox now. Set this up again with your own.");
    if (account.status !== "active") throw new ConflictError("Reconnect this mailbox on CRM › Email and calendar first.");
    return { account, app: await providerApp(tx, account.provider) };
  });
  const { account, app } = prepared;
  if (account.access_token_ciphertext && account.access_token_expires_at
      && new Date(account.access_token_expires_at).getTime() > Date.now() + 60_000) {
    return { provider: account.provider, token: decryptSecret(account.access_token_ciphertext) };
  }
  const refreshed = await refreshAccess(account.provider, app, decryptSecret(account.refresh_token_ciphertext));
  await withOrganisationTransaction(organisation, actor, async (tx) => {
    await requireCrm(tx);
    await tx.query(
      `update crm_connected_accounts set access_token_ciphertext = $3, access_token_expires_at = $4,
         refresh_token_ciphertext = coalesce($5, refresh_token_ciphertext), updated_at = now()
       where id = $1 and user_id = $2 and refresh_token_ciphertext = $6`,
      [account.id, actor.userId, encryptSecret(refreshed.accessToken),
        new Date(Date.now() + refreshed.expiresInSeconds * 1000).toISOString(),
        refreshed.refreshToken ? encryptSecret(refreshed.refreshToken) : null, account.refresh_token_ciphertext],
    );
  });
  return { provider: account.provider, token: refreshed.accessToken };
}
