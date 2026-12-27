import { json, requireAuth, route } from "@/lib/api/http";
import { requireOrganisationRole } from "@/lib/auth/guard";
import { assertDemoAllows } from "@/lib/organisations/demo-guard";
import { disconnectMemberMailboxes } from "@/lib/farming/member-mailboxes";
import { cancelInvitation, cancelWaiting, resendInvitation, resendWaiting } from "@/lib/organisations/members";
import { parseOrganisationId } from "@/lib/organisations/registry";

type Context = { params: Promise<{ organisationId: string; userId: string }> };

/** Resend an invitation that's still waiting: a new setup link, and the old one stops. */
export const POST = route<Context>(async (request, context) => {
  const auth = await requireAuth(request);
  const params = await context.params;
  const organisationId = parseOrganisationId(params.organisationId);
  const membership = await requireOrganisationRole(auth, organisationId, "admin");
  assertDemoAllows(request, membership.organisation);
  const waiting = await resendWaiting(auth, membership.role, organisationId, params.userId);
  if (waiting) return json({ invitation: null, waiting });
  return json({ invitation: await resendInvitation(auth, membership.role, organisationId, params.userId) });
});

/** Cancel an invitation that's still waiting. */
export const DELETE = route<Context>(async (request, context) => {
  const auth = await requireAuth(request);
  const params = await context.params;
  const organisationId = parseOrganisationId(params.organisationId);
  const membership = await requireOrganisationRole(auth, organisationId, "admin");
  assertDemoAllows(request, membership.organisation);
  if (await cancelWaiting(auth, membership.role, organisationId, params.userId)) return json({ loginRemoved: false });
  return json(await cancelInvitation(auth, membership.role, organisationId, params.userId, disconnectMemberMailboxes));
});
