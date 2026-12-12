import { decideConsent } from "@/lib/ai/oauth/authorize";
import { json, readJson, requireAuth, route } from "@/lib/api/http";

type Context = { params: Promise<{ handle: string }> };

/**
 * POST { decision: "allow" | "deny", organisations: [{ organisationId, accessLevel, confirmFullAccess? }], toolScope?, agent? }
 * (or the older single { organisationId, accessLevel, confirmFullAccess? }):
 * the consent screen's answer. agent is the AI agent account the app works
 * as (AGT3): { id } for one of the person's, { name } for one by name; the
 * screen always sends it. Signed in, same origin,
 * and from the browser that started the request (its cookie). Answers
 * { redirectTo }: back to the app with a code, or with access_denied.
 */
export const POST = route<Context>(async (request, context) => {
  const auth = await requireAuth(request);
  const { handle } = await context.params;
  const body = await readJson(request);
  return json(await decideConsent(auth, request, handle, body));
});
