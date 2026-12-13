import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { changeReview, myReviews, runReview } from "@/lib/ai/reviews";

export const GET = route(async request =>
  json(await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", myReviews)));

export const POST = route(async request => {
  const body = await readJson(request);
  const {kind, action} = await withOrganisation(request, body.organisationId, "viewer", tx => changeReview(tx, body));
  // Commit the request first. If the browser disconnects, the worker can finish it.
  if (action === "run") await withOrganisation(request, body.organisationId, "viewer", tx => runReview(tx, kind));
  return json({ok:true});
});
