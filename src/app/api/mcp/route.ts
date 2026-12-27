import { limitKeyFor } from "@/lib/auth/rate-limit";
import { coreQuery } from "@/lib/db/transactions";
import { noteDeniedAiAction } from "@/lib/ai/connection-tripwire";
import { aiEmergencyStatus, withAiDispatch } from "@/lib/ai/emergency-stop";
import { NextResponse } from "next/server";
import { MAX_JSON_BYTES, readLimitedBytes, route } from "@/lib/api/http";
import { MCP_FAILED_KEYS_PER_MINUTE, MCP_REQUESTS_PER_MINUTE } from "@/lib/ai/limits";
import { RequestLimiter } from "@/lib/net/request-limiter";
import { handleMcpMessage, JSON_RPC, type JsonRpcResponse, protocolHeaderAccepted, rpcError } from "@/lib/ai/mcp-protocol";
import { ActiveOrganisations, multiOrganisationServer } from "@/lib/ai/mcp-organisations";
import { mcpServerFor } from "@/lib/ai/mcp-server";
import { acceptsEventStream, eventStreamBody, TOOLS_LIST_CHANGED, type ToolListSeen, ToolListSessions } from "@/lib/ai/mcp-tool-list";
import { oauthAddresses } from "@/lib/ai/oauth/config";
import { bearerToken, wwwAuthenticate } from "@/lib/ai/oauth/format";
import { authenticateAccessToken } from "@/lib/ai/oauth/tokens";
import { looksLikeAiToken } from "@/lib/ai/token-format";
import { loadToolModules, type ToolModules } from "@/lib/ai/tool-modules";
import { noteAiUseFrom } from "@/lib/ai/key-addresses";
import { aiActor, authenticateAiToken, type AiTokenIdentity } from "@/lib/ai/tokens";
import { withOrganisationTransaction } from "@/lib/db/org-transaction";
import { keyCanReadMail } from "@/lib/ai/private-mail-keys";
import { sessionMetaFrom } from "@/lib/auth/sessions";
import { accessRefusalForAiToken } from "@/lib/organisations/access";
import { ForbiddenError, PayloadTooLargeError } from "@/lib/errors";

/**
 * The MCP endpoint people connect their own AI to.
 *
 * Authenticated only by `Authorization: Bearer …`: a personal AI key
 * (`tohyee_ai_…`), or an access token an AI app got by signing in
 * (`tohyee_at_…`). Session cookies are ignored, so
 * a signed-in browser can't use it. Without a working token the answer is
 * 401 with `WWW-Authenticate: Bearer resource_metadata="…"` (RFC 9728), so
 * an AI app knows where to sign in, when remote access is on.
 * There's no same-origin check because AI services call it from elsewhere;
 * a cross-site browser page can't send the header without a CORS preflight,
 * which this route doesn't answer. Read tools run in a read-only
 * transaction; a key with draft or post access can also use the write tools
 * up to its level, as its owner (src/lib/ai/write-tools.ts). A key stops when
 * revoked, when its owner leaves the organisation, or when its owner's
 * password or two-step sign-in is reset.
 *
 * `initialize` gives the client an `Mcp-Session-Id`. With it Tohyee knows
 * which tool list the client fetched; when the tools this connection may use
 * change (its level, the person's role, a new release), the answer to the
 * client's next request is an event stream with
 * `notifications/tools/list_changed` first.
 */

const limiter = new RequestLimiter(MCP_REQUESTS_PER_MINUTE);
/** Wrong keys from one address (like sign-in tries); with no address known, it doesn't apply. */
const failedKeys = new RequestLimiter(MCP_FAILED_KEYS_PER_MINUTE);
/** Which tool list each session's client fetched (in memory; a session id also carries its version at initialize). */
const sessions = new ToolListSessions();
/** Which organisation each session of a sign-in for several organisations is using. */
const activeOrganisations = new ActiveOrganisations();

function methodOf(message: unknown): string | null {
  return message && typeof message === "object" && !Array.isArray(message) && typeof (message as { method?: unknown }).method === "string"
    ? ((message as { method: string }).method)
    : null;
}

function tooManyFailures(): Response {
  return reply(rpcError(null, JSON_RPC.UNAUTHORIZED, "Too many wrong AI keys from this address. Wait a minute and try again."), 429, { "retry-after": "60" });
}

function reply(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return NextResponse.json(body, { status, headers: { "cache-control": "no-store", ...headers } });
}

async function unauthorized(tokenSent: boolean): Promise<Response> {
  const addresses = await oauthAddresses();
  return reply(
    rpcError(
      null,
      JSON_RPC.UNAUTHORIZED,
      addresses
        ? "Sign in to Tohyee to connect (your AI app should offer this), or use a Tohyee AI key: Authorization: Bearer tohyee_ai_…"
        : "This needs a Tohyee AI key: Authorization: Bearer tohyee_ai_… Make one on the AI page in Tohyee.",
    ),
    401,
    { "www-authenticate": wwwAuthenticate(addresses?.resourceMetadataUrl ?? null, tokenSent) },
  );
}

/** Who the token acts as: one organisation for a key, every organisation its sign-in reaches for an app. */
async function identify(token: string | null): Promise<AiTokenIdentity[]> {
  if (!token) return [];
  if (looksLikeAiToken(token)) {
    const identity = await authenticateAiToken(token);
    return identity ? [identity] : [];
  }
  return authenticateAccessToken(token);
}

/**
 * The organisation's module switches, for the tool list.
 * If the organisation's database can't be read now, nothing is hidden: every
 * call opens that database anyway, and fails there with its own message.
 */
async function modulesFor(identity: AiTokenIdentity): Promise<ToolModules | null> {
  try {
    return await withOrganisationTransaction(
      identity.membership.organisation,
      aiActor(identity),
      loadToolModules,
      { readOnly: true },
    );
  } catch (error) {
    console.error("[tohyee] MCP: couldn't read the organisation's modules for the tool list:", error);
    return null;
  }
}

export const POST = route(async (request) => {
  const address = sessionMetaFrom(request).ipAddress;
  const source = limitKeyFor(request);
  if (source && failedKeys.spent(source)) return tooManyFailures();
  const token = bearerToken(request.headers.get("authorization"));
  if (token && (await aiEmergencyStatus()).stopped) return reply(rpcError(null, JSON_RPC.UNAUTHORIZED, "AI is stopped on this Tohyee server."), 403);
  const identities = await identify(token);
  const identity = identities[0];
  if (!identity) {
    // A real key whose person's access dates have passed: say so, plainly.
    const ended = token ? await accessRefusalForAiToken(token) : null;
    if (ended) return reply(rpcError(null, JSON_RPC.UNAUTHORIZED, ended.message), 403);
    if (token && source && !failedKeys.take(source)) return tooManyFailures();
    return unauthorized(token !== null);
  }

  // One sign-in is one app, whichever organisation it's working in.
  const limitKey = identity.connectionGroup ?? identity.tokenId;
  if (!limiter.take(limitKey)) {
    // A batch the AI was working through keeps its progress: resume it after this long.
    const wait = limiter.retryAfterSeconds(limitKey);
    return reply(
      rpcError(null, JSON_RPC.INTERNAL_ERROR, `Too many requests with this key. Wait ${wait} second${wait === 1 ? "" : "s"} and try again; a batch keeps its progress.`),
      429,
      { "retry-after": String(wait) },
    );
  }
  for (const each of identities) await noteAiUseFrom(each, address);
  if (!protocolHeaderAccepted(request.headers.get("mcp-protocol-version"))) {
    return reply(rpcError(null, JSON_RPC.INVALID_REQUEST, "Unsupported MCP-Protocol-Version."), 400);
  }

  let message: unknown;
  try {
    message = JSON.parse((await readLimitedBytes(request, MAX_JSON_BYTES)).toString("utf8"));
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return reply(rpcError(null, JSON_RPC.INVALID_REQUEST, error.message), 413);
    return reply(rpcError(null, JSON_RPC.PARSE_ERROR, "The request body must be JSON."), 400);
  }

  // A session belongs to one person in one organisation; another key of theirs (a new sign-in) keeps it.
  // A sign-in for several organisations: to the person and that sign-in.
  // Keep an existing multi-organisation session in selection mode after an
  // organisation is stopped. Never route its next call to another ledger.
  const group = identity.connectionGroup;
  const several = identities.length > 1 || Boolean(group && (await coreQuery(
    `select 1 from ai_access_tokens where connection_group = $1 and organisation_id <> $2 limit 1`,
    [group, identity.membership.organisation.id],
  )).rowCount);
  const owner = several ? `${identity.user.id}:connection:${identity.connectionGroup}` : `${identity.user.id}:${identity.membership.organisation.id}`;
  const sessionId = request.headers.get("mcp-session-id");
  const messages = Array.isArray(message) ? message : [message];
  const methods = messages.map(methodOf);
  const toolListSeen = methods.includes("initialize") ? null : sessions.seen(owner, sessionId);
  // The mail tools only for a Look only key its Owner gave the private-mail scope.
  const serverFor = async (each: AiTokenIdentity, seen?: ToolListSeen) => {
    const privateMail = await keyCanReadMail(each);
    const checkAccess = async () => {
      const current = (await identify(token)).find((entry) => entry.tokenId === each.tokenId);
      if (!current || current.user.id !== each.user.id || current.membership.organisation.id !== each.membership.organisation.id ||
          current.membership.role !== each.membership.role || current.person?.role !== each.person?.role ||
          current.effectiveLevel !== each.effectiveLevel || current.accessLevel !== each.accessLevel || current.toolScope !== each.toolScope ||
          (privateMail && !(await keyCanReadMail(current)))) {
        throw new ForbiddenError("AI access changed or was withdrawn. This operation has stopped; refresh your connection before continuing.");
      }
    };
    return mcpServerFor(each, { privateMail, modules: await modulesFor(each), toolListSeen: seen, checkAccess, dispatch: (run) => withAiDispatch(run, each.membership.organisation.id), deniedTool: (name) => noteDeniedAiAction(each, name) });
  };
  const server = several
    ? multiOrganisationServer(
        await Promise.all(identities.map(async (each) => ({ identity: each, server: await serverFor(each) }))),
        methods.includes("initialize") ? null : activeOrganisations.get(owner, sessionId),
        (organisationId) => {
          if (!sessionId) return false;
          activeOrganisations.set(owner, sessionId, organisationId);
          return true;
        },
        toolListSeen,
      )
    : await serverFor(identity, toolListSeen);
  const toolList = server.toolList!;
  const headers: Record<string, string> = {};
  if (methods.includes("initialize")) headers["mcp-session-id"] = sessions.start(owner, toolList.version);
  else if (methods.includes("tools/list")) sessions.listed(owner, sessionId, toolList.version);

  let answers: JsonRpcResponse[];
  if (Array.isArray(message)) {
    // JSON-RPC batches (MCP 2025-03-26 allowed them; later versions don't send them).
    if (message.length === 0 || message.length > 20) {
      return reply(rpcError(null, JSON_RPC.INVALID_REQUEST, "A batch must have 1 to 20 messages."), 400);
    }
    answers = [];
    for (const entry of message) {
      const answer = await handleMcpMessage(entry, server);
      if (answer) answers.push(answer);
    }
  } else {
    const answer = await handleMcpMessage(message, server);
    answers = answer ? [answer] : [];
  }
  if (answers.length === 0) return new Response(null, { status: 202, headers });

  // The client's tool list is out of date and this request wasn't the one fetching it:
  // tell it first, on this answer's stream. A tools/list in the batch is already the fresh list.
  if (toolList.stale && !methods.includes("tools/list") && !methods.includes("initialize") && acceptsEventStream(request.headers.get("accept"))) {
    return new Response(eventStreamBody([TOOLS_LIST_CHANGED, ...answers]), {
      status: 200,
      headers: { "content-type": "text/event-stream", "cache-control": "no-store", "x-accel-buffering": "no", ...headers },
    });
  }
  return reply(Array.isArray(message) ? answers : answers[0], 200, headers);
});

/**
 * No GET event stream (so nothing can be pushed while the client is quiet),
 * and a session ends by being forgotten: only POST.
 */
function methodNotAllowed(): Response {
  return new Response(null, { status: 405, headers: { allow: "POST" } });
}

export const GET = route(async () => methodNotAllowed());
export const DELETE = route(async () => methodNotAllowed());
