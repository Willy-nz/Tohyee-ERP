import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { gadsDeveloperTokenSaved, saveGadsDeveloperToken } from "@/lib/analytics/google-ads";

/** GET: whether a Google Ads developer token is saved (never the token). Admins and owners. */
export const GET = route(async (request) =>
  json(await withOrganisation(request, searchParams(request).get("organisationId"), "admin", (tx) => gadsDeveloperTokenSaved(tx))),
);

/** PUT { organisationId, developerToken }: saves the token, encrypted. Admins and owners. */
export const PUT = route(async (request) => {
  const body = await readJson(request);
  return json(await withOrganisation(request, body.organisationId, "admin", (tx) => saveGadsDeveloperToken(tx, body.developerToken)));
});

/** DELETE ?organisationId=: removes the token. Admins and owners. */
export const DELETE = route(async (request) =>
  json(await withOrganisation(request, searchParams(request).get("organisationId"), "admin", (tx) => saveGadsDeveloperToken(tx, null))),
);
