import { json, readJson, route } from "@/lib/api/http";
import { emailedLinksAvailable, requestPasswordReset } from "@/lib/auth/account-recovery";
import { assertSameOrigin } from "@/lib/auth/guard";
import { assertSignInRate } from "@/lib/auth/rate-limit";
import { assertRemoteAllowed } from "@/lib/auth/remote";
import { normaliseEmail } from "@/lib/auth/service";
import { ConflictError } from "@/lib/errors";

/** Forgotten password, `{ email }`. The answer is the same, and as quick, whether or not there's such a login. */
export const POST = route(async (request) => {
  assertSameOrigin(request);
  assertSignInRate(request);
  await assertRemoteAllowed(request.headers);
  const email = normaliseEmail((await readJson(request)).email);
  if (!(await emailedLinksAvailable())) throw new ConflictError("This server can't email links yet. Ask a server admin to reset your password from Users.");
  void requestPasswordReset(email).catch((error) => console.error("[tohyee] Couldn't send a password link:", error instanceof Error ? error.message : error));
  return json({ ok: true });
});
