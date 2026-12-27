import { json, requireAuth, route } from "@/lib/api/http";
import { requireOrganisationRole } from "@/lib/auth/guard";
import { assertDemoAllows } from "@/lib/organisations/demo-guard";
import { sendMemberSetupLink } from "@/lib/organisations/members";
import { parseOrganisationId } from "@/lib/organisations/registry";

type Context = { params: Promise<{ organisationId: string; userId: string }> };

/** Send setup link (MSL1): emails a member whose login was never finished a fresh link; the link isn't given back. */
export const POST = route<Context>(async (request, context) => {
  const auth = await requireAuth(request);
  const params = await context.params;
  const organisationId = parseOrganisationId(params.organisationId);
  const membership = await requireOrganisationRole(auth, organisationId, "admin");
  assertDemoAllows(request, membership.organisation);
  return json({ sent: await sendMemberSetupLink(auth, membership.role, organisationId, params.userId) });
});
