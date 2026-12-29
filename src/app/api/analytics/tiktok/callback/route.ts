import { withOrganisation } from "@/lib/api/http";
import { claimTikTokState, fetchTikTokSignIn, saveTikTokSignIn } from "@/lib/analytics/tiktok";
import { requestOrigin } from "@/lib/crm/mail/origin";
import { organisationFromState } from "@/lib/crm/mail/service";

/**
 * Where TikTok sends the browser back after signing in (TTK1): checks the
 * one-time state against the signed-in admin, exchanges the code outside any
 * database transaction, stores the sign-in, and goes back to Data sources to
 * choose the ad account.
 */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const origin = await requestOrigin(request);
  const back = (status: string, message?: string) =>
    new Response(null, { status: 303, headers: { Location: `${origin}/analytics/sources?${new URLSearchParams({ tiktok: status, ...(message ? { message } : {}) })}` } });
  try {
    const state = url.searchParams.get("state");
    const organisationId = organisationFromState(state);
    const app = await withOrganisation(request, organisationId, "admin", (tx) => claimTikTokState(tx, state!));
    const code = url.searchParams.get("auth_code");
    if (!code) return back("error", "TikTok didn't return a code, so nothing was connected. Try connecting again and approve the access at TikTok.");
    const signIn = await fetchTikTokSignIn(app, code);
    await withOrganisation(request, organisationId, "admin", (tx) => saveTikTokSignIn(tx, signIn));
    return back("connected");
  } catch (error) {
    return back("error", error instanceof Error ? error.message : "Connecting didn't work. Try again.");
  }
}
