import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { setMarketingEnabled } from "@/lib/organisations/marketing-switch";

/** PATCH: turns Marketing on or off (`enabled`) (MKT1). Admins. */
export const PATCH = route(async (request) => {
  const body = await readJson(request);
  const settings = await withOrganisation(request, body.organisationId, "admin", (tx) => setMarketingEnabled(tx, body.enabled));
  return json({ settings });
});
