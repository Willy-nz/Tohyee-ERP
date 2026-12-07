import { json, route, searchParams, withOrganisation } from "@/lib/api/http";
import { workshopSummary } from "@/lib/workshop/board";

/** GET: the Workshop dashboard's figures, counted from the jobs and batches (WKB6-WKB8). */
export const GET = route(async (request) => {
  const query = searchParams(request);
  const summary = await withOrganisation(request, query.get("organisationId"), "viewer", (tx) => workshopSummary(tx));
  return json({ summary });
});
