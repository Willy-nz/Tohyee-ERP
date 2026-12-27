import { json, readJson, route, searchParams } from "@/lib/api/http";
import { withCrm } from "@/lib/crm/http";
import { publicOrigin } from "@/lib/auth/origin";
import { getSocialStatus, saveSocialSettings } from "@/lib/social/service";

/** GET: who sees messages, and how the Meta connection and webhook stand (the webhook address only for owners and admins). */
export const GET = route(async (request) => {
  const origin = await publicOrigin(request);
  const status = await withCrm(request, searchParams(request).get("organisationId"), "read", (tx) => getSocialStatus(tx, origin));
  return json(status);
});

/** PATCH: who sees messages (SM3). Body: { organisationId, whoSees: "admins" | "crm" }. Owners and admins. */
export const PATCH = route(async (request) => {
  const body = await readJson(request);
  const status = await withCrm(request, body.organisationId, "admin", (tx) => saveSocialSettings(tx, { whoSees: body.whoSees }));
  return json(status);
});
