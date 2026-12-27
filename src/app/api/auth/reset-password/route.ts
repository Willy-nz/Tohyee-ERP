import { json, readJson, route } from "@/lib/api/http";
import { completePasswordReset } from "@/lib/auth/account-recovery";
import { assertSameOrigin } from "@/lib/auth/guard";
import { assertSignInRate } from "@/lib/auth/rate-limit";
import { assertRemoteAllowed } from "@/lib/auth/remote";

/** Uses a forgotten-password link, `{ token, password }`. Doesn't sign anyone in. */
export const POST = route(async (request) => {
  assertSameOrigin(request);
  assertSignInRate(request);
  await assertRemoteAllowed(request.headers);
  const body = await readJson(request);
  return json(await completePasswordReset({ token: body.token, password: body.password }));
});
