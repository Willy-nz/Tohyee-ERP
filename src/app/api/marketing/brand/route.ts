import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { getMarketingBrand, saveMarketingBrand } from "@/lib/marketing/brand";

/** GET: the organisation's colour, and what its AI should know about the brand (MKT14, MKT22). */
export const GET = route(async (request) => json({ brand: await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => getMarketingBrand(tx)) }));

/** PATCH: any of the sections and `noHyphens`; only what is sent changes. `was` holds what each said when it was opened. */
export const PATCH = route(async (request) => {
  const body = await readJson(request);
  return json({ brand: await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => saveMarketingBrand(tx, body)) });
});
