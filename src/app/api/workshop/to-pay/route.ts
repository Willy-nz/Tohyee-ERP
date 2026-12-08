import { json, route, searchParams, withOrganisation } from "@/lib/api/http";
import { stillToPay } from "@/lib/workshop/batches";

/** GET: what's still to pay casters and platers: owed on bills split across batches, and estimates for batches with no bill yet (WKE3). */
export const GET = route(async (request) => {
  return json(await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => stillToPay(tx)));
});
