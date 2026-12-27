import { json, readJson, requireAuth, route, searchParams } from "@/lib/api/http";
import { requireOrganisationRole } from "@/lib/auth/guard";
import { assertDemoAllows } from "@/lib/organisations/demo-guard";
import { parseOrganisationId } from "@/lib/organisations/registry";
import { createScreen, listScreens } from "@/lib/shared-calendar/screens";

/** GET: the signed-in person's own calendar screens, never their keys (SC7). */
export const GET = route(async (request) => {
  const auth = await requireAuth(request);
  const organisationId = parseOrganisationId(searchParams(request).get("organisationId"));
  await requireOrganisationRole(auth, organisationId, "viewer");
  return json({ screens: await listScreens(auth, organisationId) });
});

/** POST { organisationId, name, canChange }: the key is in this answer only (SC7). */
export const POST = route(async (request) => {
  const auth = await requireAuth(request);
  const body = await readJson(request);
  const organisationId = parseOrganisationId(body.organisationId);
  const membership = await requireOrganisationRole(auth, organisationId, "bookkeeper");
  assertDemoAllows(request, membership.organisation);
  return json(await createScreen(auth, organisationId, { name: body.name, canChange: body.canChange, role: membership.role }), { status: 201 });
});
