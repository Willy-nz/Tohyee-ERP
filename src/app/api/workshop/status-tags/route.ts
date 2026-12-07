import { json, readJson, route, searchParams, withOrganisation } from "@/lib/api/http";
import { listStatusTags, setStatusTag } from "@/lib/workshop/jobs";

/** GET: the tags on the shop's orders that have jobs, and what each means (WKS2). */
export const GET = route(async (request) => {
  const query = searchParams(request);
  const tags = await withOrganisation(request, query.get("organisationId"), "viewer", (tx) => listStatusTags(tx));
  return json({ tags });
});

/** POST: says what a tag means; the jobs follow at once (WKS2-WKS3). Bookkeepers and up. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const saved = await withOrganisation(request, body.organisationId, "bookkeeper", (tx) => setStatusTag(tx, { tag: body.tag, stage: body.stage }));
  return json(saved);
});
