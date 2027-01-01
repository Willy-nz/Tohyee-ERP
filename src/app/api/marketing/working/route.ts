import { json, route, searchParams, withOrganisation } from "@/lib/api/http";
import { readWorking, workingContext } from "@/lib/marketing/working-posts";

/** GET: the last 90 days' posts from best to worst, and this week's ads against last week's (MKT45), from what Analytics has loaded. */
export const GET = route(async (request) => json({ working: await readWorking(await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", workingContext)) }));
