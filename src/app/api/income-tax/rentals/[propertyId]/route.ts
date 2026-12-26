import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { removeRentalProperty, updateRentalProperty } from "@/lib/tax/income/rentals";

type Context = { params: Promise<{ propertyId: string }> };

/** PUT: changes a rental property from an income year on (owners and admins; ITX78). */
export const PUT = route<Context>(async (request, context) => {
  const { propertyId } = await context.params;
  const { organisationId, ...input } = await readJson(request);
  const property = await withOrganisation(request, organisationId, "admin", (tx) => updateRentalProperty(tx, propertyId, input));
  return json({ property });
});

/** DELETE: removes a rental property, so its accounts count as ordinary ones again (owners and admins). */
export const DELETE = route<Context>(async (request, context) => {
  const { propertyId } = await context.params;
  await withOrganisation(request, searchParams(request).get("organisationId"), "admin", (tx) => removeRentalProperty(tx, propertyId));
  return json({ removed: true });
});
