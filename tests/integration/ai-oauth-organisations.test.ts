import { setAiEmergencyStop, setOrganisationAiStop } from "@/lib/ai/emergency-stop";
import { createHash, randomBytes } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as connectionsRoute from "@/app/api/ai/connections/route";
import * as revokeKeyRoute from "@/app/api/ai/tokens/[tokenId]/revoke/route";
import * as tokensRoute from "@/app/api/ai/tokens/route";
import * as mcpRoute from "@/app/api/mcp/route";
import * as registerRoute from "@/app/api/oauth/register/route";
import * as consentRoute from "@/app/api/oauth/requests/[handle]/route";
import * as revokeRoute from "@/app/api/oauth/revoke/route";
import * as tokenRoute from "@/app/api/oauth/token/route";
import * as authorizeRoute from "@/app/oauth/authorize/route";
import { OAUTH_BROWSER_COOKIE } from "@/lib/ai/oauth/authorize";
import type { SessionUser } from "@/lib/auth/sessions";
import { withOrganisationTransaction } from "@/lib/db/org-transaction";
import { coreQuery, withCoreTransaction } from "@/lib/db/transactions";
import { getOrganisation } from "@/lib/organisations/registry";
import { writeServerValue } from "@/lib/server-settings";
import {
  apiRequest,
  createTestOrganisation,
  createTestUser,
  describeWithDatabase,
  params,
  sessionCookieFor,
  startTestServer,
  type TestServer,
} from "../helpers/test-server";

/*
 * One AI app sign-in for several organisations: ticked at sign-in, each at
 * its own level; the app picks one per chat (MCP session) and nothing works
 * until it has; organisations can be added from the AI page and taken out
 * with Disconnect without reconnecting. Made-up apps only.
 */

const FARM = "multi-farm";
const SHOP = "multi-shop";
const CLUB = "multi-club";
const PUBLIC = "https://books.example.nz";
const RESOURCE = `${PUBLIC}/api/mcp`;
const CALLBACK = "https://claude.ai/api/mcp/auth_callback";
const noContext = undefined as unknown;

type Json = Record<string, unknown>;

function pkce() {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
}

async function oauthForm(route: typeof tokenRoute | typeof revokeRoute, values: Record<string, string>) {
  const response = await route.POST(
    new Request("http://tohyee.test/api/oauth/x", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(values).toString() }),
    noContext,
  );
  return { status: response.status, body: response.status === 200 && route === tokenRoute ? ((await response.json()) as Json) : null };
}

/** An MCP request; `session` is sent as Mcp-Session-Id. */
async function mcp(access: string, method: string, options: { session?: string | null; params?: Json } = {}) {
  const headers: Record<string, string> = { "content-type": "application/json", authorization: `Bearer ${access}`, accept: "application/json" };
  if (options.session) headers["mcp-session-id"] = options.session;
  const response = await mcpRoute.POST(
    new Request(RESOURCE, { method: "POST", headers, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, ...(options.params ? { params: options.params } : {}) }) }),
    noContext,
  );
  return { status: response.status, body: (await response.json()) as Json, session: response.headers.get("mcp-session-id") };
}

async function call(access: string, session: string | null, name: string, args: Json = {}) {
  const answer = await mcp(access, "tools/call", { session, params: { name, arguments: args } });
  const result = answer.body.result as { content: Array<{ type: string; text: string }>; isError?: boolean } | undefined;
  return { result, error: answer.body.error as { message: string } | undefined, texts: result?.content.map((part) => part.text) ?? [] };
}

async function toolNames(access: string, session: string | null): Promise<string[]> {
  const listed = await mcp(access, "tools/list", { session });
  return ((listed.body.result as { tools: Array<{ name: string }> }).tools ?? []).map((tool) => tool.name);
}

describeWithDatabase("one AI app sign-in for several organisations", () => {
  let server: TestServer;
  let owner: SessionUser;
  let ownerCookie: string;
  let clientId: string;

  async function connect(organisations: Json[] | null, extra: Json = {}, pending?: { form?: Record<string, string> }) {
    const { verifier, challenge } = pkce();
    const url = new URL("http://tohyee.test/oauth/authorize");
    for (const [name, value] of Object.entries({ response_type: "code", client_id: clientId, redirect_uri: CALLBACK, code_challenge: challenge, code_challenge_method: "S256", state: "s", resource: RESOURCE })) {
      url.searchParams.set(name, value);
    }
    const started = await authorizeRoute.GET(new Request(url.toString()), noContext);
    const handle = /\/connect\/([A-Za-z0-9_-]{43})$/.exec(started.headers.get("location") ?? "")![1];
    const browser = /tohyee_oauth_browser=([^;]+)/.exec(started.headers.get("set-cookie") ?? "")![1];
    const decided = await consentRoute.POST(
      apiRequest(`/api/oauth/requests/${handle}`, {
        method: "POST",
        cookie: `${ownerCookie}; ${OAUTH_BROWSER_COOKIE}=${browser}`,
        body: { decision: "allow", ...(organisations ? { organisations } : {}), ...extra },
      }),
      params({ handle }),
    );
    const decidedBody = (await decided.json()) as Json;
    if (decided.status !== 200) return { status: decided.status, message: decidedBody.error as string | undefined, access: "", refresh: "" };
    const code = new URL(decidedBody.redirectTo as string).searchParams.get("code")!;
    const form = { grant_type: "authorization_code", code, client_id: clientId, redirect_uri: CALLBACK, code_verifier: verifier, resource: RESOURCE };
    if (pending) {
      pending.form = form;
      return { status: 200, message: undefined, access: "", refresh: "" };
    }
    const exchanged = await oauthForm(tokenRoute, form);
    expect(exchanged.status).toBe(200);
    return { status: 200, message: undefined, access: exchanged.body!.access_token as string, refresh: exchanged.body!.refresh_token as string };
  }

  async function connectionIn(organisationId: string): Promise<Json[]> {
    const page = (await (await tokensRoute.GET(apiRequest(`/api/ai/tokens?organisationId=${organisationId}`, { cookie: ownerCookie }), noContext)).json()) as Json;
    return (page.keys as Json[]).filter((key) => key.kind === "connection" && !key.revokedAt);
  }

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("multi-owner@example.com", { serverAdmin: true });
    for (const id of [FARM, SHOP, CLUB]) await createTestOrganisation(owner, id);
    ownerCookie = await sessionCookieFor(owner);
    await withCoreTransaction((client) => writeServerValue(client, "remote_access", { enabled: true, publicUrl: PUBLIC }, "test"));
    const registered = await registerRoute.POST(
      new Request("http://tohyee.test/api/oauth/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ client_name: "Claude", redirect_uris: [CALLBACK], token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"] }),
      }),
      noContext,
    );
    clientId = ((await registered.json()) as Json).client_id as string;
  });

  afterAll(async () => {
    await server?.teardown();
  });

  it("checks every organisation ticked at sign-in", async () => {
    expect((await connect([])).status).toBe(400);
    const twice = await connect([{ organisationId: FARM, accessLevel: "read" }, { organisationId: FARM, accessLevel: "draft" }]);
    expect(twice.status).toBe(400);
    expect(twice.message).toContain("once");
    const fullUnconfirmed = await connect([{ organisationId: FARM, accessLevel: "read" }, { organisationId: SHOP, accessLevel: "full" }]);
    expect(fullUnconfirmed.status).toBe(400);
    expect((await connect([{ organisationId: "not-mine", accessLevel: "read" }])).status).toBe(404);
  });

  it("makes the app pick an organisation in each chat before anything else works", async () => {
    const app = await connect([
      { organisationId: FARM, accessLevel: "read" },
      { organisationId: SHOP, accessLevel: "draft" },
    ]);
    expect(app.status).toBe(200);
    // One row per organisation, each at its own level, both shown as working.
    expect((await connectionIn(FARM)).map((key) => key.accessLevel)).toEqual(["read"]);
    expect((await connectionIn(SHOP)).map((key) => key.accessLevel)).toEqual(["draft"]);
    expect((await connectionIn(SHOP))[0].expired).toBe(false);

    const started = await mcp(app.access, "initialize", { params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } } });
    const session = started.session!;
    expect(session).toBeTruthy();
    expect((started.body.result as { instructions: string }).instructions).toContain("Test multi-farm");
    const names = await toolNames(app.access, session);
    expect(names).toEqual(expect.arrayContaining(["list_organisations", "use_organisation", "get_organisation"]));

    // Nothing touches the books until it has chosen.
    const early = await call(app.access, session, "get_organisation");
    expect(early.result?.isError).toBe(true);
    expect(early.texts.join(" ")).toContain("use_organisation");

    const listed = JSON.parse((await call(app.access, session, "list_organisations")).texts[0]) as Json;
    expect((listed.organisations as Json[]).map((entry) => entry.organisationId)).toEqual([FARM, SHOP]);
    expect(listed.using).toBeNull();

    // By name, ignoring case.
    const chosen = await call(app.access, session, "use_organisation", { organisation: "test MULTI-shop" });
    expect(chosen.result?.isError).toBeUndefined();
    const shop = await call(app.access, session, "get_organisation");
    expect(JSON.parse(shop.texts[0])).toMatchObject({ organisationId: SHOP, access: "draft" });
    expect(shop.texts.at(-1)).toBe(`Organisation: Test ${SHOP} (${SHOP}).`);

    // Switching by id.
    await call(app.access, session, "use_organisation", { organisation: FARM });
    expect(JSON.parse((await call(app.access, session, "get_organisation")).texts[0])).toMatchObject({ organisationId: FARM, access: "read" });

    // A different chat starts with nothing chosen.
    const other = (await mcp(app.access, "initialize", { params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } } })).session!;
    expect((await call(app.access, other, "get_organisation")).result?.isError).toBe(true);
    // No session id: a choice can't be kept, and it says so.
    const noSession = await call(app.access, null, "use_organisation", { organisation: FARM });
    expect(noSession.result?.isError).toBe(true);
    expect(noSession.texts[0]).toContain("session id");
    // An organisation not in this connection.
    const notHere = await call(app.access, session, "use_organisation", { organisation: CLUB });
    expect(notHere.result?.isError).toBe(true);
  });

  it("adds an organisation from its AI page and takes one out with Disconnect, without reconnecting", async () => {
    const app = await connect([
      { organisationId: FARM, accessLevel: "read" },
      { organisationId: SHOP, accessLevel: "read" },
    ]);
    const session = (await mcp(app.access, "initialize", { params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } } })).session!;

    // CLUB's AI page offers the sign-ins that don't reach it yet.
    const joinable = (await (await connectionsRoute.GET(apiRequest(`/api/ai/connections?organisationId=${CLUB}`, { cookie: ownerCookie }), noContext)).json()) as Json;
    // Newest first: the sign-in just made.
    const mine = (joinable.connections as Json[])[0];
    expect(mine.organisations).toEqual([`Test ${FARM}`, `Test ${SHOP}`]);
    const added = await connectionsRoute.POST(
      apiRequest("/api/ai/connections", { method: "POST", cookie: ownerCookie, body: { organisationId: CLUB, connectionGroup: mine!.connectionGroup, accessLevel: "draft" } }),
      noContext,
    );
    expect(added.status).toBe(201);
    const again = await connectionsRoute.POST(
      apiRequest("/api/ai/connections", { method: "POST", cookie: ownerCookie, body: { organisationId: CLUB, connectionGroup: mine!.connectionGroup, accessLevel: "read" } }),
      noContext,
    );
    expect(again.status).toBe(409);
    await call(app.access, session, "use_organisation", { organisation: CLUB });
    expect(JSON.parse((await call(app.access, session, "get_organisation")).texts[0])).toMatchObject({ organisationId: CLUB, access: "draft" });

    // Take FARM (the first, which holds the app's tokens) out: the others keep working, the refresh token too.
    const group = await coreQuery<{ id: string; organisation_id: string }>(
      "select id::text, organisation_id from ai_access_tokens where connection_group = $1 order by id",
      [mine!.connectionGroup],
    );
    const farmRow = group.rows.find((row) => row.organisation_id === FARM)!;
    const revoked = await revokeKeyRoute.POST(
      apiRequest(`/api/ai/tokens/${farmRow.id}/revoke`, { method: "POST", cookie: ownerCookie, body: { organisationId: FARM } }),
      params({ tokenId: farmRow.id }),
    );
    expect(revoked.status).toBe(200);
    const listed = JSON.parse((await call(app.access, session, "list_organisations")).texts[0]) as Json;
    expect((listed.organisations as Json[]).map((entry) => entry.organisationId)).toEqual([SHOP, CLUB]);
    expect((await call(app.access, session, "use_organisation", { organisation: FARM })).result?.isError).toBe(true);
    const refreshed = await oauthForm(tokenRoute, { grant_type: "refresh_token", refresh_token: app.refresh, client_id: clientId, resource: RESOURCE });
    expect(refreshed.status).toBe(200);
    const access = refreshed.body!.access_token as string;
    expect((await connectionIn(SHOP))[0].expired).toBe(false);

    // A former multi-organisation connection must not silently route a new chat to the last organisation.
    const shopRow = group.rows.find((row) => row.organisation_id === SHOP)!;
    await revokeKeyRoute.POST(apiRequest(`/api/ai/tokens/${shopRow.id}/revoke`, { method: "POST", cookie: ownerCookie, body: { organisationId: SHOP } }), params({ tokenId: shopRow.id }));
    expect(await toolNames(access, null)).toContain("use_organisation");
    expect((await call(access, null, "get_organisation")).result?.isError).toBe(true);
    // The existing chat had explicitly selected CLUB and can keep working there.
    expect(JSON.parse((await call(access, session, "get_organisation")).texts[0])).toMatchObject({ organisationId: CLUB });

    // The app signing out ends it everywhere.
    await oauthForm(revokeRoute, { token: refreshed.body!.refresh_token as string, client_id: clientId });
    const left = await coreQuery("select 1 from ai_access_tokens where connection_group = $1 and revoked_at is null", [mine!.connectionGroup]);
    expect(left.rowCount).toBe(0);
  });

  it("ends every organisation in the sign-in when a refresh token is used twice", async () => {
    const app = await connect([
      { organisationId: FARM, accessLevel: "read" },
      { organisationId: SHOP, accessLevel: "read" },
    ]);
    expect((await oauthForm(tokenRoute, { grant_type: "refresh_token", refresh_token: app.refresh, client_id: clientId, resource: RESOURCE })).status).toBe(200);
    expect((await oauthForm(tokenRoute, { grant_type: "refresh_token", refresh_token: app.refresh, client_id: clientId, resource: RESOURCE })).status).toBe(400);
    const group = await coreQuery<{ revoked: boolean }>(
      `select revoked_at is not null as revoked from ai_access_tokens
        where connection_group = (select connection_group from ai_access_tokens where id = (select connection_id from oauth_tokens where token_hash = $1))`,
      [createHash("sha256").update(app.refresh).digest("hex")],
    );
    expect(group.rows.map((row) => row.revoked)).toEqual([true, true]);
  });

  it("still takes the one-organisation answer from older sign-in screens", async () => {
    const app = await connect(null, { organisationId: FARM, accessLevel: "read" });
    expect(app.status).toBe(200);
    expect(await toolNames(app.access, null)).not.toContain("use_organisation");
    expect(JSON.parse((await call(app.access, null, "get_organisation")).texts[0])).toMatchObject({ organisationId: FARM });
  });

  it("AGT3, AGT4: an app that signs in works as one agent account in every organisation it reaches", async () => {
    const app = await connect(
      [
        { organisationId: FARM, accessLevel: "draft" },
        { organisationId: SHOP, accessLevel: "read" },
      ],
      { agent: { name: "Claude" } },
    );
    expect(app.status).toBe(200);
    const agent = (await coreQuery<{ id: string; email: string; display_name: string }>("select id::text, email, display_name from users where agent_of_user_id = $1", [owner.id])).rows;
    expect(agent).toMatchObject([{ email: "multi-owner+claude@example.com" }]);
    // One account for the whole sign-in, a member of both organisations with its person's role.
    const rows = await coreQuery<{ organisation_id: string; user_id: string; agent_user_id: string }>(
      `select organisation_id, user_id::text, agent_user_id::text from ai_access_tokens
        where connection_group = (select connection_group from ai_access_tokens where id = (select connection_id from oauth_tokens where token_hash = $1)) order by id`,
      [createHash("sha256").update(app.refresh).digest("hex")],
    );
    expect(rows.rows).toEqual([
      { organisation_id: FARM, user_id: owner.id, agent_user_id: agent[0].id },
      { organisation_id: SHOP, user_id: owner.id, agent_user_id: agent[0].id },
    ]);
    const memberOf = await coreQuery<{ organisation_id: string; role: string }>("select organisation_id, role from organisation_members where user_id = $1 order by organisation_id", [agent[0].id]);
    expect(memberOf.rows).toEqual([
      { organisation_id: FARM, role: "owner" },
      { organisation_id: SHOP, role: "owner" },
    ]);
    expect((await connectionIn(FARM)).find((key) => (key.agent as Json | null)?.id === agent[0].id)).toMatchObject({ agent: { name: "Claude", isActive: true } });

    // It says who it is, and what it does is recorded as the agent account.
    const started = await mcp(app.access, "initialize", { params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } } });
    expect((started.body.result as { instructions: string }).instructions).toContain(`as ${agent[0].display_name}`);
    await call(app.access, started.session!, "use_organisation", { organisation: FARM });
    const made = await call(app.access, started.session!, "create_contact", { idempotencyKey: "agent-contact-1", name: "Agent Made Ltd", isCustomer: true });
    expect(made.result?.isError).toBeUndefined();
    const contactId = String((JSON.parse(made.texts[0]) as { contact: Json }).contact.id);
    const farm = (await getOrganisation(FARM))!;
    const audit = await withOrganisationTransaction(farm, { userId: owner.id, email: owner.email }, (tx) =>
      tx.query<{ actor_email: string; via: string }>("select actor_email, details->>'via' as via from audit_events where entity_type = 'contact' and entity_id = $1 order by id limit 1", [contactId]),
    );
    expect(audit.rows[0]).toEqual({ actor_email: "multi-owner+claude@example.com", via: 'AI app "Claude"' });

    // Adding another organisation from its AI page: the agent account joins that one too.
    const joinable = (await (await connectionsRoute.GET(apiRequest(`/api/ai/connections?organisationId=${CLUB}`, { cookie: ownerCookie }), noContext)).json()) as Json;
    const mine = (joinable.connections as Json[])[0];
    const added = await connectionsRoute.POST(
      apiRequest("/api/ai/connections", { method: "POST", cookie: ownerCookie, body: { organisationId: CLUB, connectionGroup: mine.connectionGroup, accessLevel: "read" } }),
      noContext,
    );
    expect(added.status).toBe(201);
    expect((await coreQuery("select 1 from organisation_members where organisation_id = $1 and user_id = $2", [CLUB, agent[0].id])).rowCount).toBe(1);
    expect((await connectionIn(CLUB)).find((key) => (key.agent as Json | null)?.id === agent[0].id)).toBeTruthy();

    // A second sign-in under the same name is the same account; turned off, the app stops everywhere.
    const second = await connect([{ organisationId: FARM, accessLevel: "read" }], { agent: { id: agent[0].id } });
    expect(second.status).toBe(200);
    await coreQuery("update users set is_active = false where id = $1", [agent[0].id]);
    expect((await mcp(app.access, "tools/list")).status).toBe(401);
    expect((await mcp(second.access, "tools/list")).status).toBe(401);
    // An account that's off can't be chosen at sign-in.
    expect((await connect([{ organisationId: FARM, accessLevel: "read" }], { agent: { id: agent[0].id } })).status).toBe(409);
  });
  it("stops all organisations in a sign-in and invalidates pending consent and refresh tokens", async () => {
    const choices = [{ organisationId: FARM, accessLevel: "read" }, { organisationId: SHOP, accessLevel: "read" }];
    const connected = await connect(choices);
    const pending: { form?: Record<string, string> } = {};
    expect((await connect(choices, {}, pending)).status).toBe(200);
    expect(pending.form).toBeDefined();
    await setAiEmergencyStop({ userId: owner.id, email: owner.email }, true);
    expect((await mcp(connected.access, "tools/list")).status).toBe(403);
    await setAiEmergencyStop({ userId: owner.id, email: owner.email }, false);
    expect((await mcp(connected.access, "tools/list")).status).toBe(401);
    expect((await oauthForm(tokenRoute, pending.form!)).status).toBe(400);
    expect((await oauthForm(tokenRoute, { grant_type: "refresh_token", refresh_token: connected.refresh, client_id: clientId })).status).toBe(400);
    expect((await connect(choices)).status).toBe(200);
  });

  it("stops one organisation without stopping the other ledger or silently switching to it", async () => {
    const choices = [{ organisationId: FARM, accessLevel: "read" }, { organisationId: SHOP, accessLevel: "read" }];
    const connected = await connect(choices);
    const session = (await mcp(connected.access, "initialize", { params: { protocolVersion: "2025-06-18" } })).session!;
    expect(session).toBeTruthy();
    await call(connected.access, session, "use_organisation", { organisation: FARM });
    expect(JSON.parse((await call(connected.access, session, "get_organisation")).texts[0]).organisationId).toBe(FARM);
    const actor = { userId: owner.id, email: owner.email };
    await setOrganisationAiStop(actor, FARM, true);
    expect((await call(connected.access, session, "get_organisation")).result?.isError).toBe(true);
    expect((await call(connected.access, session, "use_organisation", { organisation: FARM })).result?.isError).toBe(true);
    expect((await call(connected.access, session, "use_organisation", { organisation: SHOP })).result?.isError).toBeUndefined();
    expect(JSON.parse((await call(connected.access, session, "get_organisation")).texts[0]).organisationId).toBe(SHOP);
    expect((await oauthForm(tokenRoute, { grant_type: "refresh_token", refresh_token: connected.refresh, client_id: clientId })).status).toBe(200);
    await setOrganisationAiStop(actor, FARM, false);
    expect((await call(connected.access, session, "use_organisation", { organisation: FARM })).result?.isError).toBe(true);
  });

});
