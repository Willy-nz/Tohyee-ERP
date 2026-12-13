import { json, route, searchParams, withOrganisation } from "@/lib/api/http";
import { myAiActivity } from "@/lib/ai/activity";

export const GET = route(async request => {
  const params = searchParams(request);
  return json(await withOrganisation(request, params.get("organisationId"), "viewer",
    tx => myAiActivity(tx, params.get("before"))));
});
