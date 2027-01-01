import { json, route, searchParams, withOrganisation } from "@/lib/api/http";
import { joinLibrary, readLibrary } from "@/lib/marketing/library";
import { findDoubles } from "@/lib/marketing/library-rules";
import { workFolder } from "@/lib/marketing/library-source";

const MOST_GROUPS = 30;

/** GET: likely doubles in groups, newest first, the first 30 (MKT48). */
export const GET = route(async (request) => {
  const { target, ...said } = await withOrganisation(request, searchParams(request).get("organisationId"), "viewer", (tx) => readLibrary(tx));
  const groups = target ? findDoubles(joinLibrary(said, await workFolder(target))) : [];
  return json({ linked: target !== null, groups: groups.slice(0, MOST_GROUPS), total: groups.length });
});
