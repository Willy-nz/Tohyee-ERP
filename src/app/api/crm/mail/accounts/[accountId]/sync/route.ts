import { roleAtLeast } from "@/lib/auth/roles";
import { json, readJson, route } from "@/lib/api/http";
import { withCrm } from "@/lib/crm/http";
import { accountForSync, listAccounts } from "@/lib/crm/mail/service";
import { syncAccount } from "@/lib/crm/mail/sync";

type Context = { params: Promise<{ accountId: string }> };

/** "Sync now" (examples MAIL3-MAIL5). The network calls happen outside any database transaction. */
export const POST = route<Context>(async (request, context) => {
  const { accountId } = await context.params;
  const body = await readJson(request);
  const { id, organisation } = await withCrm(request, body.organisationId, "read", async (tx, { membership }) => ({
    id: await accountForSync(tx, accountId, roleAtLeast(membership.role, "admin")),
    organisation: membership.organisation,
  }));
  const result = await syncAccount(organisation, id);
  const accounts = await withCrm(request, body.organisationId, "read", (tx) => listAccounts(tx));
  return json({ ...result, accounts });
});
