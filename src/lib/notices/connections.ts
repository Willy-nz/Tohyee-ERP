import { type Role, roleAtLeast } from "@/lib/auth/roles";
import type { OrgTx } from "@/lib/db/org-transaction";
import { NotFoundError } from "@/lib/errors";
import { MailOwner } from "@/lib/private-mail/access";
import { stoppedCopies } from "@/lib/private-mail/store";
import { SALES_PLATFORM_LABELS, type SalesPlatform } from "@/lib/sales-platforms/types";

/*
 * CON1: every connection that has stopped and needs a person, in one list for
 * the top bar. Bank feeds by API and failed direct debit collections have
 * their own counted notices there; this has the rest. Each is shown only
 * while its module is on, to people who can do something about it: the books'
 * connections to bookkeepers and up, and a mailbox only to its own member.
 * My mail's copies are asked for through its own door, so nobody but their
 * owner learns that one exists. Nothing is emailed.
 */

export type ConnectionNeedingAttention = { id: string; message: string; href: string };

type Modules = { accounting: boolean; crm: boolean; farming: boolean };

async function modules(tx: OrgTx): Promise<Modules> {
  const found = await tx.query<{ accounting: boolean; crm: boolean; farming: boolean }>(
    `select coalesce(o.accounting_enabled, true) as accounting, coalesce(o.crm_enabled, false) as crm,
            coalesce(o.accounting_enabled, true) and coalesce((select f.enabled from farming_settings f where f.id = true), false) as farming
       from organisation_settings o where o.id = true`,
  );
  return found.rows[0] ?? { accounting: true, crm: false, farming: false };
}

export async function connectionsNeedingAttention(tx: OrgTx, role: Role | null): Promise<ConnectionNeedingAttention[]> {
  if (!role) return [];
  const on = await modules(tx);
  return [
    ...(on.accounting && roleAtLeast(role, "bookkeeper") ? await booksConnections(tx) : []),
    ...(on.crm ? await leadMailboxes(tx, role) : []),
    ...(await ownMailboxes(tx, on)),
    ...(role === "owner" ? await privateMail(tx) : []),
  ];
}

/** Shops, payment checks, and the folders and mailboxes statements and bills come from. */
async function booksConnections(tx: OrgTx): Promise<ConnectionNeedingAttention[]> {
  const list: ConnectionNeedingAttention[] = [];
  const shops = await tx.query<{ id: string; platform: SalesPlatform; store_domain: string }>(
    "select id::text, platform, store_domain from sales_platform_connections where status = 'paused' order by sales_platform_connections.id",
  );
  for (const shop of shops.rows) {
    list.push({ id: `sales-platform-${shop.id}`, message: `${SALES_PLATFORM_LABELS[shop.platform]} (${shop.store_domain}) has stopped syncing.`, href: "/operations/settings/sales-platforms" });
  }
  // Payment checks, not the bank feeds of the same names.
  const payments = await tx.query<{ provider: string }>(
    `select provider from online_payment_settings where enabled and last_check_status = 'failed'
     union all select 'gocardless' from gocardless_settings where access_token_ciphertext is not null and last_check_status = 'failed'`,
  );
  const NAMES: Record<string, string> = {
    stripe: "Payments by Stripe can't be checked.",
    paypal: "Payments by PayPal can't be checked.",
    gocardless: "GoCardless direct debits can't be checked.",
  };
  for (const { provider } of payments.rows) {
    list.push({ id: `payments-${provider}`, message: NAMES[provider] ?? `Payments by ${provider} can't be checked.`, href: "/operations/settings/online-payments" });
  }
  const files = await tx.query<{ id: string; account_id: string; code: string; name: string; kind: string }>(
    `select f.id::text, f.account_id::text, a.code, a.name, f.kind from bank_file_feeds f join accounts a on a.id = f.account_id
      where a.is_active and f.last_status = 'failed' order by f.id`,
  );
  for (const feed of files.rows) {
    list.push({ id: `bank-files-${feed.id}`, message: `Statement files for ${feed.code} ${feed.name} can't be read from their ${feed.kind}.`, href: `/operations/bank-accounts/${feed.account_id}` });
  }
  const bills = await tx.query<{ id: string; mail_folder_name: string }>("select id::text, mail_folder_name from bill_inbox_mailboxes where last_status = 'failed' order by bill_inbox_mailboxes.id");
  for (const mailbox of bills.rows) {
    list.push({ id: `bills-mailbox-${mailbox.id}`, message: `The bills inbox can't read its mail folder ${mailbox.mail_folder_name}.`, href: "/operations/bills/inbox" });
  }
  return list;
}

/** Mailboxes leads come from: the admin whose mailbox it is, and other admins, who can set it up again. */
async function leadMailboxes(tx: OrgTx, role: Role): Promise<ConnectionNeedingAttention[]> {
  const found = await tx.query<{ id: string; mail_folder_name: string }>(
    "select id::text, mail_folder_name from crm_lead_mailboxes where last_status = 'failed' and ($1 or owner_user_id::text = $2) order by crm_lead_mailboxes.id",
    [roleAtLeast(role, "admin"), tx.actor.userId],
  );
  return found.rows.map((mailbox) => ({ id: `lead-mailbox-${mailbox.id}`, message: `New leads can't be read from the mail folder ${mailbox.mail_folder_name}.`, href: "/crm/leads" }));
}

/** The person's own paused mailboxes: the CRM's, and the farm calendar's. Nobody else can connect them again. */
async function ownMailboxes(tx: OrgTx, on: Modules): Promise<ConnectionNeedingAttention[]> {
  if (!tx.actor.userId || tx.actor.via) return [];
  const list: ConnectionNeedingAttention[] = [];
  if (on.crm) {
    const found = await tx.query<{ id: string; email: string }>("select id::text, email from crm_connected_accounts where user_id = $1 and status = 'paused' order by crm_connected_accounts.id", [tx.actor.userId]);
    for (const account of found.rows) list.push({ id: `crm-mail-${account.id}`, message: `Your mailbox ${account.email} has stopped syncing with the CRM.`, href: "/crm/mail" });
  }
  if (on.farming) {
    const found = await tx.query<{ id: string; email: string }>("select id::text, email from farm_mail_accounts where user_id = $1 and farm_calendar and status = 'paused' order by farm_mail_accounts.id", [tx.actor.userId]);
    for (const account of found.rows) list.push({ id: `farm-mail-${account.id}`, message: `Your mailbox ${account.email} has stopped being read for the farm calendar.`, href: "/operations/farming/calendar" });
  }
  return list;
}

async function privateMail(tx: OrgTx): Promise<ConnectionNeedingAttention[]> {
  let stopped: number;
  try {
    stopped = await stoppedCopies(tx, await MailOwner.of(tx));
  } catch (error) {
    if (error instanceof NotFoundError) return [];
    throw error;
  }
  return stopped ? [{ id: "my-mail-stopped", message: "My mail has stopped copying new emails.", href: "/operations/my-mail" }] : [];
}
