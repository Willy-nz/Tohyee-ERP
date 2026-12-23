import { json, readJson, requireAuth, route } from "@/lib/api/http";
import { completeConfirmEmail, emailConfirmationStatus, sendConfirmEmail } from "@/lib/auth/account-recovery";
import { assertSignInRate } from "@/lib/auth/rate-limit";

/** Whether your email address is confirmed. */
export const GET = route(async (request) => json(await emailConfirmationStatus((await requireAuth(request)).user)));

/** Emails you a link to confirm it. */
export const POST = route(async (request) => {
  const auth = await requireAuth(request);
  await sendConfirmEmail(auth.user);
  return json({ sent: true });
});

/** Uses the link, `{ token }`, while signed in to the login it was made for. */
export const PUT = route(async (request) => {
  const auth = await requireAuth(request);
  assertSignInRate(request);
  return json(await completeConfirmEmail(auth.user, (await readJson(request)).token));
});
