import { json, route, searchParams, withOrganisation } from "@/lib/api/http";
import { listWaitingReplies } from "@/lib/marketing/replies";

/** GET: customers waiting on an answer, longest first (MKT35); none for someone the CRM doesn't show its messages to. */
export const GET = route(async (request) => json(await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => listWaitingReplies(tx))));
