import { json, readJson, requireAuth, route } from "@/lib/api/http";
import { requireOrganisationRole } from "@/lib/auth/guard";
import { parseOrganisationId } from "@/lib/organisations/registry";
import { revokeScreen } from "@/lib/shared-calendar/screens";

type Context = { params: Promise<{ screenId: string }> };

/** POST { organisationId }: stops one of the signed-in person's own screens at once (SC9). */
export const POST = route<Context>(async (request, context) => {
  const { screenId } = await context.params;
  const auth = await requireAuth(request);
  const body = await readJson(request);
  const organisationId = parseOrganisationId(body.organisationId);
  await requireOrganisationRole(auth, organisationId, "viewer");
  return json({ screen: await revokeScreen(auth, organisationId, screenId) });
});
