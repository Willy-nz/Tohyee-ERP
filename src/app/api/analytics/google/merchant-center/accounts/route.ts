import { json, route, searchParams } from "@/lib/api/http";
import { analyticsMember } from "@/lib/analytics/http";
import { GmcNotRegisteredError, listGmcAccounts } from "@/lib/analytics/merchant-center";

/**
 * GET: the Merchant Center accounts the connected Google account can see, to
 * choose one (GMC2). `needsRegistration` is true when Google wants the
 * one-time registration first (GMC9). Admins and owners.
 */
export const GET = route(async (request) => {
  const { organisation, actor } = await analyticsMember(request, searchParams(request).get("organisationId"), "admin");
  try {
    return json({ accounts: await listGmcAccounts(organisation, actor), needsRegistration: false });
  } catch (error) {
    if (error instanceof GmcNotRegisteredError) return json({ accounts: [], needsRegistration: true });
    throw error;
  }
});
