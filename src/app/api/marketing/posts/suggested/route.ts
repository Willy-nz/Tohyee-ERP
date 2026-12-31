import { json, route, searchParams, withOrganisation } from "@/lib/api/http";
import { openContext, readSuggested } from "@/lib/marketing/post-results";

/** GET: cards that look like they've gone up, for a person to say (MKT24). */
export const GET = route(async (request) => {
  const context = await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => openContext(tx));
  return json({ postIds: await readSuggested(context) });
});
