import { UnavailableError, ValidationError } from "@/lib/errors";

/**
 * Signing in to Google and Microsoft 365 and calling them (OAuth 2.0, tokens,
 * one place for timeouts and errors). Used for sending documents, Sign in
 * with Google, the CRM's and My mail's mailboxes, and Analytics' sources. Every
 * call has a timeout, and none is made inside a database transaction.
 */
export const MAIL_PROVIDERS = ["google", "microsoft"] as const;
export type MailProvider = (typeof MAIL_PROVIDERS)[number];
export const MAIL_PROVIDER_LABELS: Record<MailProvider, string> = { google: "Gmail and Google Calendar", microsoft: "Microsoft 365" };

export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/calendar.readonly",
];
export const MICROSOFT_SCOPES = ["offline_access", "User.Read", "Mail.Read", "Calendars.Read"];
/**
 * Sending documents from the organisation's mailbox (Settings > Email): only
 * what's needed to send as the signed-in mailbox and learn its address.
 * Mail.Send is a delegated permission, so Tohyee can only send as that one
 * mailbox, never read it.
 */
export const MICROSOFT_SEND_SCOPES = ["offline_access", "User.Read", "Mail.Send"];
/**
 * Sending documents from a Gmail or Google Workspace mailbox: gmail.send
 * ("Send email on your behalf" in Google's Gmail API discovery document; it
 * can't read the mailbox) and the address, which the Gmail profile can't give
 * with gmail.send alone, so it comes from Google's userinfo (openid and
 * userinfo.email, the scopes Google's OAuth2 v2 discovery document lists for
 * it).
 */
export const GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send";
export const GOOGLE_SEND_SCOPES = ["openid", "https://www.googleapis.com/auth/userinfo.email", GMAIL_SEND_SCOPE];

export type ProviderApp = { clientId: string; clientSecret: string; tenant?: string };
/** `scope`: the scopes actually granted, when the provider says (Google does; people can untick some). */
export type Tokens = { accessToken: string; refreshToken: string | null; expiresInSeconds: number; scope?: string | null; idToken?: string | null };

/** Lets tests swap the network for canned responses. */
type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;
let fetcher: FetchLike = (input, init) => fetch(input, init);
export function setMailFetchForTests(replacement: FetchLike | null): void {
  fetcher = replacement ?? ((input, init) => fetch(input, init));
}
/** The same fetch (swappable in tests), for calls that need the raw response, such as Graph's sendMail. */
export function providerFetch(input: string, init?: RequestInit): Promise<Response> {
  return fetcher(input, init);
}

export class ProviderError extends Error {
  readonly status: number;
  /** The OAuth error code when there was one, such as `invalid_grant` or `admin_policy_enforced`. */
  readonly code: string | null;
  constructor(status: number, message: string, code: string | null = null) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const TIMEOUT_MS = 30_000;
export async function providerRequest<T>(url: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetcher(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    throw new UnavailableError(`Couldn't reach ${new URL(url).host}: ${error instanceof Error ? error.message : String(error)}`);
  }
  const text = await response.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!response.ok) {
    const detail =
      (body as { error_description?: string; error?: { message?: string } | string } | null)?.error_description ??
      (typeof (body as { error?: unknown } | null)?.error === "string"
        ? ((body as { error: string }).error)
        : ((body as { error?: { message?: string } } | null)?.error?.message ?? text.slice(0, 200)));
    const code = typeof (body as { error?: unknown } | null)?.error === "string" ? (body as { error: string }).error : null;
    throw new ProviderError(response.status, `${new URL(url).host} said ${response.status}: ${detail || "no details"}`, code);
  }
  return body as T;
}

export function bearer(token: string): RequestInit {
  return { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } };
}

// ---------------------------------------------------------------------------
// Signing in (OAuth 2.0 authorization code flow)

/**
 * The provider's sign-in address. `scopes` defaults to the CRM's read-only
 * ones; sending documents asks for its own (and, for Google, only those: no
 * `include_granted_scopes`, so the sending token can't read the mailbox).
 */
export function authorisationUrl(provider: MailProvider, app: ProviderApp, redirectUri: string, state: string, scopes?: readonly string[]): string {
  if (provider === "google") {
    const params = new URLSearchParams({
      client_id: app.clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: (scopes ?? GOOGLE_SCOPES).join(" "),
      access_type: "offline",
      prompt: "consent",
      ...(scopes ? {} : { include_granted_scopes: "true" }),
      state,
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
  }
  const params = new URLSearchParams({
    client_id: app.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    response_mode: "query",
    scope: (scopes ?? MICROSOFT_SCOPES).join(" "),
    state,
  });
  return `https://login.microsoftonline.com/${encodeURIComponent(app.tenant || "common")}/oauth2/v2.0/authorize?${params}`;
}

function tokenUrl(provider: MailProvider, app: ProviderApp): string {
  return provider === "google"
    ? "https://oauth2.googleapis.com/token"
    : `https://login.microsoftonline.com/${encodeURIComponent(app.tenant || "common")}/oauth2/v2.0/token`;
}

async function tokenRequest(provider: MailProvider, app: ProviderApp, fields: Record<string, string>, microsoftScopes: readonly string[]): Promise<Tokens> {
  const body = new URLSearchParams({ client_id: app.clientId, client_secret: app.clientSecret, ...fields });
  if (provider === "microsoft") body.set("scope", microsoftScopes.join(" "));
  const result = await providerRequest<{ access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; id_token?: string }>(tokenUrl(provider, app), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: body.toString(),
  });
  if (!result?.access_token) throw new ValidationError("The sign-in didn't return an access token.");
  return {
    accessToken: result.access_token,
    refreshToken: result.refresh_token ?? null,
    expiresInSeconds: result.expires_in ?? 3600,
    scope: result.scope ?? null,
    idToken: typeof result.id_token === "string" ? result.id_token : null,
  };
}

export function exchangeCode(
  provider: MailProvider,
  app: ProviderApp,
  code: string,
  redirectUri: string,
  microsoftScopes: readonly string[] = MICROSOFT_SCOPES,
  extra: Record<string, string> = {},
): Promise<Tokens> {
  // `extra` carries PKCE's code_verifier for Sign in with Google.
  return tokenRequest(provider, app, { ...extra, grant_type: "authorization_code", code, redirect_uri: redirectUri }, microsoftScopes);
}

export function refreshAccess(provider: MailProvider, app: ProviderApp, refreshToken: string, microsoftScopes: readonly string[] = MICROSOFT_SCOPES): Promise<Tokens> {
  return tokenRequest(provider, app, { grant_type: "refresh_token", refresh_token: refreshToken }, microsoftScopes);
}

/**
 * The Google account's address from Google's userinfo (OAuth2 v2
 * `userinfo.get`), for a sign-in that only has gmail.send, which the Gmail
 * profile doesn't accept.
 */
export async function googleAccountAddress(accessToken: string): Promise<string> {
  const info = await providerRequest<{ email?: string; verified_email?: boolean }>("https://www.googleapis.com/oauth2/v2/userinfo", bearer(accessToken));
  if (!info?.email) throw new ValidationError("Google didn't say which account this is.");
  if (info.verified_email === false) throw new ValidationError("Google says this account's email address isn't verified, so Tohyee can't send from it.");
  return info.email;
}

/** The mailbox's own address. */
export async function mailboxAddress(provider: MailProvider, accessToken: string): Promise<string> {
  if (provider === "google") {
    const profile = await providerRequest<{ emailAddress?: string }>("https://gmail.googleapis.com/gmail/v1/users/me/profile", bearer(accessToken));
    if (!profile?.emailAddress) throw new ValidationError("Google didn't say which mailbox this is.");
    return profile.emailAddress;
  }
  const me = await providerRequest<{ mail?: string | null; userPrincipalName?: string }>("https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName", bearer(accessToken));
  const address = me?.mail ?? me?.userPrincipalName;
  if (!address) throw new ValidationError("Microsoft didn't say which mailbox this is.");
  return address;
}
