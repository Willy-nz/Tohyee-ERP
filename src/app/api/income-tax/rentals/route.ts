import { json, readJson, route, withOrganisation } from "@/lib/api/http";
import { addRentalProperty } from "@/lib/tax/income/rentals";

/** POST: adds a residential rental property, from an income year on (owners and admins; ITX78). Nothing posts. */
export const POST = route(async (request) => {
  const { organisationId, ...input } = await readJson(request);
  const result = await withOrganisation(request, organisationId, "admin", (tx) => addRentalProperty(tx, input));
  return json(result, { status: result.created ? 201 : 200 });
});
