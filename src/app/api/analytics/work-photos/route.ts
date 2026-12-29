import { json, readJson, route } from "@/lib/api/http";
import { analyticsMember } from "@/lib/analytics/http";
import { refreshWorkPhotos } from "@/lib/analytics/work-photos";

/** Reads the linked BooBooHome's Work folder list into the organisation's analytics now (WPH7). Admins and owners. */
export const POST = route(async (request) => {
  const body = await readJson(request);
  const { organisation, actor } = await analyticsMember(request, body.organisationId, "admin");
  return json({ run: await refreshWorkPhotos(organisation, actor, "manual") });
});
