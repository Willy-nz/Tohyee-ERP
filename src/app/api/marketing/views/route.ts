import { json, route, searchParams, withOrganisation } from "@/lib/api/http";
import { analyticsOn, parsePeriod, readMarketingFigures } from "@/lib/marketing/figures";
import { requireMarketing } from "@/lib/organisations/marketing-switch";

/** GET: views, top posts and paid campaigns over the last `days` (7, 28 or 90), from what Analytics has loaded (MKT7, MKT8). */
export const GET = route(async (request) => {
  const query = searchParams(request);
  const days = parsePeriod(query.get("days"));
  const { organisationId, on } = await withOrganisation(request, query.get("organisationId"), "viewer", async (tx) => {
    await requireMarketing(tx);
    return { organisationId: tx.organisationId, on: await analyticsOn(tx) };
  });
  return json({ figures: await readMarketingFigures(organisationId, on, days) });
});
