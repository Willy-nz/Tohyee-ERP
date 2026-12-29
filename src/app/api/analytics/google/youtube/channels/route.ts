import { json, route, searchParams } from "@/lib/api/http";
import { analyticsMember } from "@/lib/analytics/http";
import { listYtChannels } from "@/lib/analytics/youtube";

/** GET: the channels the connected Google account owns, to choose one. Admins and owners. */
export const GET = route(async (request) => {
  const { organisation, actor } = await analyticsMember(request, searchParams(request).get("organisationId"), "admin");
  return json({ channels: await listYtChannels(organisation, actor) });
});
