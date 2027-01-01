import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { readLook, saveLook } from "@/lib/marketing/look";

/** GET: Marketing's own colours; null is Tohyee's (MKT35). */
export const GET = route(async (request) => json({ look: await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => readLook(tx)) }));

/** PATCH: any of `main`, `accent` and `paper`; null goes back to Tohyee's. */
export const PATCH = route(async (request) => {
  const body = await readJson(request);
  return json({ look: await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => saveLook(tx, body)) });
});
