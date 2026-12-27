import type { OrgTx } from "@/lib/db/org-transaction";
import type { MailProvider, ProviderApp } from "@/lib/email/oauth-providers";
import { ConflictError } from "@/lib/errors";
import { decryptSecret } from "@/lib/secrets";

/*
 * The organisation's own Google and Microsoft app (its OAuth client): one of
 * each, saved in the CRM's Email and calendar settings or Settings > Email,
 * and used by everything that signs in to a mailbox or a Google or Microsoft
 * service.
 */

export type MailAppSettingsRow = {
  google_client_id: string | null;
  google_client_secret_ciphertext: string | null;
  microsoft_client_id: string | null;
  microsoft_client_secret_ciphertext: string | null;
  microsoft_tenant: string;
};

export async function mailAppSettingsRow(tx: OrgTx): Promise<MailAppSettingsRow> {
  const result = await tx.query<MailAppSettingsRow>(
    `select google_client_id, google_client_secret_ciphertext, microsoft_client_id, microsoft_client_secret_ciphertext, microsoft_tenant
       from crm_mail_settings where id = true`,
  );
  return result.rows[0];
}

export async function providerApp(tx: OrgTx, provider: MailProvider): Promise<ProviderApp> {
  const row = await mailAppSettingsRow(tx);
  const clientId = provider === "google" ? row.google_client_id : row.microsoft_client_id;
  const secret = provider === "google" ? row.google_client_secret_ciphertext : row.microsoft_client_secret_ciphertext;
  if (!clientId || !secret) {
    throw new ConflictError(`${provider === "google" ? "Google" : "Microsoft"} isn't set up yet. An admin needs to enter the app's client ID and secret first.`);
  }
  return { clientId, clientSecret: decryptSecret(secret), tenant: row.microsoft_tenant };
}

/**
 * The organisation's Microsoft app, for sending documents from a Microsoft
 * 365 or Outlook mailbox (Settings > Email). The same app registration as
 * the CRM's mail sync, but it doesn't need the CRM to be on.
 */
export async function microsoftApp(tx: OrgTx): Promise<ProviderApp> {
  return providerApp(tx, "microsoft");
}

/**
 * The organisation's Google app, for sending documents from a Gmail or
 * Google Workspace mailbox (Settings > Email): the same OAuth client as the
 * CRM's mail sync, without needing the CRM on.
 */
export async function googleApp(tx: OrgTx): Promise<ProviderApp> {
  return providerApp(tx, "google");
}
