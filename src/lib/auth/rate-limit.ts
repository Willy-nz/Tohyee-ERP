import { RequestLimiter } from "@/lib/net/request-limiter";
import { sessionMetaFrom } from "@/lib/auth/sessions";
import { TooManyRequestsError } from "@/lib/errors";
import { addressGroup } from "@/lib/net/address-group";

/**
 * A light per-address limit on the sign-in routes, on top of the
 * per-account limits: password and code tries from one address, together.
 * Kept in memory, so a restart starts again. Behind a proxy the address is
 * the one the nearest proxy added to X-Forwarded-For (clientAddress),
 * not one the visitor can choose; it's still a brake, not the guard: the
 * per-account counts are. With no address (no proxy in front), it doesn't
 * apply: one shared bucket would let anyone lock everyone out.
 */
export const SIGN_IN_TRIES_PER_MINUTE = 30;

const limiter = new RequestLimiter(SIGN_IN_TRIES_PER_MINUTE);

/** What a request's tries are counted under in every per-address limit, or null when its address isn't known. */
export function limitKeyFor(request: Request): string | null {
  const address = sessionMetaFrom(request).ipAddress;
  return address ? addressGroup(address) : null;
}

export function assertSignInRate(request: Request): void {
  const address = limitKeyFor(request);
  if (address && !limiter.take(address)) throw new TooManyRequestsError("Too many sign-in attempts from this address. Wait a minute, then try again.");
}
