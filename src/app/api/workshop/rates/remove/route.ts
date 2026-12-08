import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { removeRate } from "@/lib/workshop/rates";

/** POST: takes a usual rate off (`rateId`). Admins. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  return json(await withOrganisation(request, body.organisationId, "admin", (tx) => removeRate(tx, body.rateId)));
});
