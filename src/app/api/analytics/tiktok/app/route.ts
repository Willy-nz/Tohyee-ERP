import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { getTikTokApp, saveTikTokApp } from "@/lib/analytics/tiktok";

/** GET: the organisation's TikTok app (App ID; the secret never). Admins and owners. */
export const GET = route(async (request) => json(await withOrganisation(request, searchParams(request).get("organisationId"), "admin", (tx) => getTikTokApp(tx))));

/** PUT: saves the TikTok app. Body: { organisationId, appId, appSecret? }; a blank secret keeps the saved one. Admins and owners. */
export const PUT = route(async (request) => {
  const body = await readJson(request);
  return json(await withOrganisation(request, body.organisationId, "admin", (tx) => saveTikTokApp(tx, { appId: body.appId, appSecret: body.appSecret })));
});
