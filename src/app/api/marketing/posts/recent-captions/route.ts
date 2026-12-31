import { json, route, searchParams, withOrganisation } from "@/lib/api/http";
import { listRecentCaptions } from "@/lib/marketing/voice";

/** GET: other recent posts' captions, to notice a phrase used twice (MKT22). `except` leaves out the post being written. */
export const GET = route(async (request) => {
  const query = searchParams(request);
  return json({ captions: await withOrganisation(request, query.get("organisationId"), "viewer", (tx) => listRecentCaptions(tx, query.get("except"))) });
});
