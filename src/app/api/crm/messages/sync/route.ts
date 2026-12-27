import { json, readJson, route } from "@/lib/api/http";
import { withCrm } from "@/lib/crm/http";
import { requireMessages, syncSocialMessages } from "@/lib/social/service";

/** Check now: subscribes the Page to message webhooks if it isn't, and reads conversations that changed (SM4, SM6). Owners and admins. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const { organisation, actor } = await withCrm(request, body.organisationId, "admin", async (tx, { membership, auth }) => {
    await requireMessages(tx);
    return { organisation: membership.organisation, actor: { userId: auth.user.id, email: auth.user.email, role: membership.role } };
  });
  return json(await syncSocialMessages(organisation, actor));
});
