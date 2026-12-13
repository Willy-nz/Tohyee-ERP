import { json, readJson, route } from "@/lib/api/http";
import { analyticsMember } from "@/lib/analytics/http";
import { registerGmcDeveloper } from "@/lib/analytics/merchant-center";

/**
 * POST: registers the organisation's Google app with a Merchant Center
 * account, the one-time step Google wants before it answers (GMC9). Body: {
 * organisationId, accountId }. Admins and owners.
 */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const { organisation, actor } = await analyticsMember(request, body.organisationId, "admin");
  return json(await registerGmcDeveloper(organisation, actor, body.accountId));
});
