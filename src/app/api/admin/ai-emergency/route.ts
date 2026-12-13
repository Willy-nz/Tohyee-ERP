import { aiEmergencyStatus, requireRecentAiRecoverySignIn, setAiEmergencyStop } from "@/lib/ai/emergency-stop";
import { json, readJson, requireAuth, route } from "@/lib/api/http";
import { requireServerAdmin } from "@/lib/auth/guard";
import { ValidationError } from "@/lib/errors";

export const GET = route(async (request) => {
  const auth = await requireAuth(request);
  requireServerAdmin(auth, request);
  return json({ status: await aiEmergencyStatus() });
});

export const POST = route(async (request) => {
  const auth = await requireAuth(request);
  requireServerAdmin(auth, request);
  const body = await readJson(request);
  if (typeof body.stopped !== "boolean") throw new ValidationError("Choose whether to stop AI.");
  if (!body.stopped) await requireRecentAiRecoverySignIn(auth.sessionId, auth.user.id);
  return json({ status: await setAiEmergencyStop({ userId: auth.user.id, email: auth.user.email }, body.stopped) });
});
