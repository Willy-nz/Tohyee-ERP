import { afterAll, beforeAll, expect, it } from "vitest";
import * as activityRoute from "@/app/api/ai/activity/route";
import * as agentRoute from "@/app/api/ai/agents/[agentId]/route";
import * as agentsRoute from "@/app/api/ai/agents/route";
import * as moveRoute from "@/app/api/ai/tokens/[tokenId]/agent/route";
import * as tokensRoute from "@/app/api/ai/tokens/route";
import * as loginRoute from "@/app/api/auth/login/route";
import * as mcpRoute from "@/app/api/mcp/route";
import * as memberRoute from "@/app/api/organisations/[organisationId]/members/[userId]/route";
import * as membersRoute from "@/app/api/organisations/[organisationId]/members/route";
import { runAiTool } from "@/lib/ai/run-tool";
import { aiActor, authenticateAiToken } from "@/lib/ai/tokens";
import type { AiTool } from "@/lib/ai/tools";
import { ForbiddenError } from "@/lib/errors";
import type { SessionUser } from "@/lib/auth/sessions";
import { createSession } from "@/lib/auth/sessions";
import type { OrgTx } from "@/lib/db/org-transaction";
import { coreQuery, withCoreTransaction } from "@/lib/db/transactions";
import { sendEmail, setEmailSenderForTests, updateEmailSettings } from "@/lib/email/mailer";
import { changeReview } from "@/lib/ai/reviews";
import { approveExpenseClaim, createExpenseClaim, submitExpenseClaim } from "@/lib/expense-claims/service";
import { listUsers } from "@/lib/users/admin";
import {
  apiRequest,
  createTestOrganisation,
  createTestUser,
  describeWithDatabase,
  inOrganisation,
  key,
  params,
  sessionCookieFor,
  startTestServer,
  TEST_PASSWORD,
  type TestServer,
} from "../helpers/test-server";

/*
 * AI agent accounts (AGT1-AGT14, issue #222): an AI works as an account of
 * its own that belongs to one person. It has no way to sign in, is a member
 * with its own role (never above its person's), and what it does is
 * recorded as itself. Made-up people and apps only.
 */

const ORG = "agent-books";
const OTHER = "agent-other";
const noContext = undefined as unknown;
type Json = Record<string, unknown>;

let rpcId = 0;
async function rpc(token: string, method: string, rpcParams?: unknown) {
  rpcId += 1;
  const response = await mcpRoute.POST(
    new Request("http://tohyee.test/api/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ jsonrpc: "2.0", id: rpcId, method, params: rpcParams }),
    }),
    noContext,
  );
  return { status: response.status, body: (await response.json()) as Json };
}

async function toolNames(token: string): Promise<string[]> {
  return (((await rpc(token, "tools/list")).body.result as { tools: { name: string }[] } | undefined)?.tools ?? []).map((tool) => tool.name);
}

async function call(token: string, name: string, args: Json = {}): Promise<Json> {
  const { body } = await rpc(token, "tools/call", { name, arguments: args });
  if (body.error) throw new Error(`rpc: ${(body.error as Json).message}`);
  const result = body.result as { content: { text: string }[]; isError?: boolean };
  if (result.isError) throw new Error(result.content[0].text);
  return JSON.parse(result.content[0].text) as Json;
}

describeWithDatabase("AI agent accounts", () => {
  let server: TestServer;
  let owner: SessionUser;
  let jade: SessionUser;
  let ownerCookie: string;
  let jadeCookie: string;

  const asOwner = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: owner.id, email: owner.email }, work);

  async function makeKey(cookie: string, body: Json) {
    const response = await tokensRoute.POST(apiRequest("/api/ai/tokens", { method: "POST", cookie, body: { organisationId: ORG, ...body } }), noContext);
    const answer = (await response.json()) as { token: string; key: Json; error?: string };
    return { status: response.status, token: answer.token, key: answer.key, error: answer.error };
  }

  async function members(): Promise<Json[]> {
    const response = await membersRoute.GET(apiRequest(`/api/organisations/${ORG}/members`, { cookie: ownerCookie }), params({ organisationId: ORG }));
    return ((await response.json()) as { members: Json[] }).members;
  }

  async function agents(cookie: string): Promise<Json[]> {
    return ((await (await agentsRoute.GET(apiRequest("/api/ai/agents", { cookie }), noContext)).json()) as { agents: Json[] }).agents;
  }

  beforeAll(async () => {
    server = await startTestServer();
    owner = await createTestUser("wiremu@example.co.nz", { serverAdmin: true, displayName: "Wiremu Kelly" });
    jade = await createTestUser("jade@example.co.nz", { displayName: "Jade Tane" });
    await createTestOrganisation(owner, ORG);
    await createTestOrganisation(owner, OTHER);
    await coreQuery("insert into organisation_members (organisation_id, user_id, role) values ($1, $2, 'bookkeeper')", [ORG, jade.id]);
    ownerCookie = await sessionCookieFor(owner);
    jadeCookie = await sessionCookieFor(jade);
  });

  afterAll(async () => {
    setEmailSenderForTests(null);
    await server?.teardown();
  });

  it("AGT1, AGT3, AGT4: a key gets an agent account of its own, a member with its person's role", async () => {
    const made = await makeKey(ownerCookie, { name: "Claude on my laptop", accessLevel: "post", agent: { name: "Claude" } });
    expect(made.status).toBe(201);
    const agent = made.key.agent as { id: string; name: string; isActive: boolean };
    expect(agent).toMatchObject({ name: "Claude", isActive: true });

    // Its own row, belonging to Wiremu, with an address-shaped label of its own and no login.
    const row = (await coreQuery<Json>("select email, display_name, agent_of_user_id::text, is_server_admin, password_hash from users where id = $1", [agent.id])).rows[0];
    expect(row).toMatchObject({ email: "wiremu+claude@example.co.nz", display_name: "Claude (AI agent of Wiremu Kelly)", agent_of_user_id: owner.id, is_server_admin: false });
    expect(String(row.password_hash)).not.toMatch(/^scrypt\$/);

    // The key is still Wiremu's (his login backs it); it works as the agent account.
    const token = (await coreQuery<Json>("select user_id::text, agent_user_id::text from ai_access_tokens where id = $1", [made.key.id])).rows[0];
    expect(token).toEqual({ user_id: owner.id, agent_user_id: agent.id });

    // A member in its own right, shown as whose agent it is.
    const member = (await members()).find((entry) => entry.userId === agent.id)!;
    expect(member).toMatchObject({ role: "owner", displayName: "Claude (AI agent of Wiremu Kelly)", agentOf: { userId: owner.id, displayName: "Wiremu Kelly" }, setupUnfinished: false });
    expect((await members()).find((entry) => entry.userId === owner.id)!.agentOf).toBeNull();

    // Wiremu's own list of agent accounts.
    expect(await agents(ownerCookie)).toMatchObject([{ id: agent.id, name: "Claude", address: "wiremu+claude@example.co.nz", isActive: true, organisations: [{ id: ORG, role: "owner" }] }]);
    expect(await agents(jadeCookie)).toEqual([]);

    // The AI is told who it is, and what it does is recorded as the agent account.
    const initialised = (await rpc(made.token, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } })).body.result as { instructions: string };
    expect(initialised.instructions).toContain("as Claude (AI agent of Wiremu Kelly) (owner)");
    const contact = await call(made.token, "create_contact", { idempotencyKey: key("c"), name: "Kauri Supplies", isSupplier: true });
    const contactId = String((contact.contact as Json).id);
    const audit = await asOwner((tx) =>
      tx.query<Json>("select actor_user_id::text, actor_email, details->>'via' as via from audit_events where entity_type = 'contact' and entity_id = $1 order by id limit 1", [contactId]),
    );
    expect(audit.rows[0]).toEqual({ actor_user_id: agent.id, actor_email: "wiremu+claude@example.co.nz", via: 'AI key "Claude on my laptop"' });

    // A second key with the same agent name uses the same account; another name makes another.
    const again = await makeKey(ownerCookie, { name: "Claude at work", agent: { name: "claude" } });
    expect((again.key.agent as Json).id).toBe(agent.id);
    const byId = await makeKey(ownerCookie, { name: "Claude by id", agent: { id: agent.id } });
    expect((byId.key.agent as Json).id).toBe(agent.id);
    const other = await makeKey(ownerCookie, { name: "Bank coding", agent: { name: "Bank coding" } });
    expect((other.key.agent as Json).id).not.toBe(agent.id);
    expect((await agents(ownerCookie)).map((entry) => entry.address)).toEqual(["wiremu+bank-coding@example.co.nz", "wiremu+claude@example.co.nz"]);

    // Somebody else's agent account can't be used.
    const stolen = await makeKey(jadeCookie, { name: "Jade's", agent: { id: agent.id } });
    expect(stolen.status).toBe(404);
  });

  it("AGT6, AGT7: its person sees its accounting work under My AI activity, and it reads its person's saved checks", async () => {
    const made = await makeKey(ownerCookie, { name: "Claude invoices", accessLevel: "draft", agent: { name: "Claude" } });
    const contact = await call(made.token, "create_contact", { idempotencyKey: key("c"), name: "Rimu Cafe", isCustomer: true });
    await call(made.token, "create_draft_invoice", {
      contactId: (contact.contact as Json).id,
      invoiceDate: "2026-06-10",
      dueDate: "2026-07-20",
      amountsMode: "exclusive",
      lines: [{ description: "Catering", quantity: "1", unitPrice: "100.00", accountCode: "4000", taxCode: "GST" }],
      idempotencyKey: key("inv"),
    });
    const activity = async (cookie: string) =>
      ((await (await activityRoute.GET(apiRequest(`/api/ai/activity?organisationId=${ORG}`, { cookie }), noContext)).json()) as { entries: Json[] }).entries;
    // Recorded as the agent account, and listed for Wiremu, whose agent it is. Not for Jade.
    expect(await activity(ownerCookie)).toMatchObject([{ kind: "sales_invoice", via: 'AI key "Claude invoices"' }]);
    expect(await activity(jadeCookie)).toEqual([]);

    // Wiremu's saved checks are what his agent account reads.
    await asOwner((tx) => changeReview(tx, { kind: "bank", action: "schedule", cadence: "daily" }));
    const checks = (await call(made.token, "list_accounting_reviews", {})) as { items: Json[] };
    expect(checks.items[0]).toMatchObject({ kind: "bank", cadence: "daily" });
    await asOwner((tx) => changeReview(tx, { kind: "bank", action: "schedule", cadence: "off" }));
  });

  it("AGT1: an agent account can never sign in", async () => {
    const agent = (await agents(ownerCookie)).find((entry) => entry.name === "Claude")!;
    // Its address is treated as one nobody has: the same answer as an unknown email.
    const known = await loginRoute.POST(apiRequest("/api/auth/login", { method: "POST", body: { email: agent.address, password: TEST_PASSWORD } }), noContext);
    const unknown = await loginRoute.POST(apiRequest("/api/auth/login", { method: "POST", body: { email: "nobody@example.co.nz", password: TEST_PASSWORD } }), noContext);
    expect(known.status).toBe(401);
    expect(await known.json()).toEqual(await unknown.json());
    // Whatever the code does, the database refuses a session or a setup link for one.
    await expect(withCoreTransaction((client) => createSession(client, String(agent.id), { userAgent: "vitest", ipAddress: null }))).rejects.toThrow("can't sign in");
    await expect(
      coreQuery("insert into user_setup_links (token_hash, user_id, expires_at) values ($1, $2, now() + interval '1 hour')", ["a".repeat(64), agent.id]),
    ).rejects.toThrow("can't sign in");
    // It can't be made a server admin, or belong to another agent account.
    await expect(coreQuery("update users set is_server_admin = true where id = $1", [agent.id])).rejects.toThrow();
    await expect(coreQuery("update users set agent_of_user_id = $2 where id = $1", [jade.id, agent.id])).rejects.toThrow("belongs to a person");
    // Server admins look after people: agent accounts aren't in Users.
    expect((await listUsers()).some((user) => user.id === agent.id)).toBe(false);
  });

  it("AGT4, AGT5: its own role, never above its person's", async () => {
    const made = await makeKey(jadeCookie, { name: "Jade's helper", accessLevel: "post", agent: { name: "Helper" } });
    const agentId = String((made.key.agent as Json).id);
    expect((await members()).find((entry) => entry.userId === agentId)).toMatchObject({ role: "bookkeeper", agentOf: { userId: jade.id } });
    expect(await toolNames(made.token)).toContain("create_draft_invoice");

    // An owner lowers the agent account's role: it only looks now, while Jade keeps hers.
    const lowered = await memberRoute.PATCH(apiRequest(`/api/organisations/${ORG}/members/${agentId}`, { method: "PATCH", cookie: ownerCookie, body: { role: "viewer" } }), params({ organisationId: ORG, userId: agentId }));
    expect(lowered.status).toBe(200);
    const asViewer = await toolNames(made.token);
    expect(asViewer).toContain("list_invoices");
    expect(asViewer).not.toContain("create_draft_invoice");

    // Raised above its person, it still works at its person's role.
    await coreQuery("update organisation_members set role = 'owner' where organisation_id = $1 and user_id = $2", [ORG, agentId]);
    const initialised = (await rpc(made.token, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } })).body.result as { instructions: string };
    expect(initialised.instructions).toContain("(bookkeeper)");
    await coreQuery("update organisation_members set role = 'bookkeeper' where organisation_id = $1 and user_id = $2", [ORG, agentId]);

    // An agent account with the owner role doesn't count as the owner an organisation must keep.
    const ownersAgent = (await agents(ownerCookie)).find((entry) => entry.name === "Claude")!;
    expect((await members()).find((entry) => entry.userId === ownersAgent.id)!.role).toBe("owner");
    const demoted = await memberRoute.PATCH(apiRequest(`/api/organisations/${ORG}/members/${owner.id}`, { method: "PATCH", cookie: ownerCookie, body: { role: "admin" } }), params({ organisationId: ORG, userId: owner.id }));
    expect(demoted.status).toBe(400);
    expect(((await demoted.json()) as Json).error).toContain("at least one owner");

    // Its address can't be invited: it joins through its person's keys only.
    const invited = await membersRoute.POST(
      apiRequest(`/api/organisations/${OTHER}/members`, { method: "POST", cookie: ownerCookie, body: { email: "wiremu+claude@example.co.nz", displayName: "Claude", role: "viewer" } }),
      params({ organisationId: OTHER }),
    );
    expect(invited.status).toBe(400);
    expect(((await invited.json()) as Json).error).toContain("AI agent account");
  });

  it("AGT9: turned off it stops everywhere, on it works again; removed from People its keys there are revoked", async () => {
    const made = await makeKey(jadeCookie, { name: "Switch", agent: { name: "Switch" } });
    const agentId = String((made.key.agent as Json).id);
    expect((await rpc(made.token, "tools/list")).status).toBe(200);

    const turn = async (isActive: boolean, cookie = jadeCookie) =>
      agentRoute.POST(apiRequest(`/api/ai/agents/${agentId}`, { method: "POST", cookie, body: { isActive } }), params({ agentId }));
    // Only its person can.
    expect((await turn(false, ownerCookie)).status).toBe(404);
    expect((await turn(false)).status).toBe(200);
    expect((await rpc(made.token, "tools/list")).status).toBe(401);
    // A new key can't be made for an account that's off.
    expect((await makeKey(jadeCookie, { name: "Another", agent: { id: agentId } })).status).toBe(409);
    expect((await turn(true)).status).toBe(200);
    expect((await rpc(made.token, "tools/list")).status).toBe(200);

    // Renamed, its address stays: its history is its own.
    const renamed = (await (await agentRoute.POST(apiRequest(`/api/ai/agents/${agentId}`, { method: "POST", cookie: jadeCookie, body: { name: "Night shift" } }), params({ agentId }))).json()) as { agent: Json };
    expect(renamed.agent).toMatchObject({ name: "Night shift", displayName: "Night shift (AI agent of Jade Tane)", address: "jade+switch@example.co.nz" });

    // An owner removes the agent account from the organisation: the key is revoked, for good.
    const removed = await memberRoute.DELETE(apiRequest(`/api/organisations/${ORG}/members/${agentId}`, { method: "DELETE", cookie: ownerCookie }), params({ organisationId: ORG, userId: agentId }));
    expect(removed.status).toBe(200);
    expect((await rpc(made.token, "tools/list")).status).toBe(401);
    expect((await coreQuery<Json>("select revoked_at is not null as revoked from ai_access_tokens where id = $1", [made.key.id])).rows[0].revoked).toBe(true);
  });

  it("security lockdown revokes credentials permanently, even when the agent is turned back on", async () => {
    const first = await makeKey(jadeCookie, { name: "Lockdown first", agent: { name: "Lockdown" } });
    const agentId = String((first.key.agent as Json).id);
    const second = await makeKey(jadeCookie, { name: "Lockdown second", agent: { id: agentId } });
    const change = (body: Json, cookie = jadeCookie) => agentRoute.POST(apiRequest(`/api/ai/agents/${agentId}`, { method: "POST", cookie, body }), params({ agentId }));
    expect((await rpc(first.token, "tools/list")).status).toBe(200);
    expect((await change({ isActive: false, revokeCredentials: true }, ownerCookie)).status).toBe(404);
    expect((await change({ isActive: false })).status).toBe(200);
    expect((await change({ isActive: false, revokeCredentials: true })).status).toBe(200);
    expect((await change({ isActive: true })).status).toBe(200);
    expect((await rpc(first.token, "tools/list")).status).toBe(401);
    expect((await rpc(second.token, "tools/list")).status).toBe(401);
    const fresh = await makeKey(jadeCookie, { name: "Lockdown fresh", agent: { id: agentId } });
    expect((await rpc(fresh.token, "tools/list")).status).toBe(200);
  });

  it("live access checks stop later batch steps after an agent is locked down", async () => {
    const made = await makeKey(jadeCookie, { name: "Batch guard", agent: { name: "Batch guard" } });
    const agentId = String((made.key.agent as Json).id);
    const identity = (await authenticateAiToken(made.token))!;
    const actor = aiActor(identity);
    const organisation = identity.membership.organisation;
    let steps = 0;
    const tool: AiTool = {
      name: "test_guard", title: "Test guard", description: "Test guard", inputSchema: {}, level: "read",
      async run() { throw new Error("Expected the step runner"); },
      async runSteps(run) {
        await run(async (tx) => { await tx.query("select 1"); steps += 1; });
        const response = await agentRoute.POST(apiRequest(`/api/ai/agents/${agentId}`, { method: "POST", cookie: jadeCookie, body: { isActive: false, revokeCredentials: true } }), params({ agentId }));
        expect(response.status).toBe(200);
        await run(async () => { steps += 1; });
      },
    };
    await expect(runAiTool(tool, organisation, actor, {
      role: identity.membership.role, organisationId: organisation.id, source: `ai-${identity.tokenId}`,
      accessLevel: identity.effectiveLevel, grantedAccessLevel: identity.accessLevel,
    }, {}, { checkAccess: async () => {
      if (!(await authenticateAiToken(made.token))) throw new ForbiddenError("AI access withdrawn");
    } })).rejects.toThrow("AI access withdrawn");
    expect(steps).toBe(1);
  });

  it("AGT10: a key made before agent accounts works as the person until it's moved", async () => {
    // No agent sent: the key works as Jade, as before.
    const old = await makeKey(jadeCookie, { name: "Old key", accessLevel: "draft" });
    expect(old.key.agent).toBeNull();
    const before = await call(old.token, "create_contact", { idempotencyKey: key("c"), name: "Before Ltd", isCustomer: true });
    const moved = await moveRoute.POST(
      apiRequest(`/api/ai/tokens/${old.key.id}/agent`, { method: "POST", cookie: jadeCookie, body: { organisationId: ORG } }),
      params({ tokenId: String(old.key.id) }),
    );
    expect(moved.status).toBe(200);
    const agent = ((await moved.json()) as { agent: Json }).agent;
    expect(agent).toMatchObject({ name: "Old key", email: "jade+old-key@example.co.nz" });
    const after = await call(old.token, "create_contact", { idempotencyKey: key("c"), name: "After Ltd", isCustomer: true });
    const actors = await asOwner((tx) =>
      tx.query<{ entity_id: string; actor_email: string }>("select entity_id, actor_email from audit_events where entity_type = 'contact' and entity_id = any($1::text[]) and event_type = 'contact.created'", [
        [String((before.contact as Json).id), String((after.contact as Json).id)],
      ]),
    );
    expect(Object.fromEntries(actors.rows.map((row) => [row.entity_id, row.actor_email]))).toEqual({
      [String((before.contact as Json).id)]: "jade@example.co.nz",
      [String((after.contact as Json).id)]: "jade+old-key@example.co.nz",
    });
    // Once moved, it can't be moved again.
    const twice = await moveRoute.POST(
      apiRequest(`/api/ai/tokens/${old.key.id}/agent`, { method: "POST", cookie: jadeCookie, body: { organisationId: ORG } }),
      params({ tokenId: String(old.key.id) }),
    );
    expect(twice.status).toBe(409);
  });

  it("AGT8: an agent account counts as its person where nobody approves their own", async () => {
    const asJade = <T>(work: (tx: OrgTx) => Promise<T>) => inOrganisation(ORG, { userId: jade.id, email: jade.email }, work);
    const claim = (
      await asJade((tx) =>
        createExpenseClaim(tx, { idempotencyKey: key("claim"), description: "Fuel", receipts: [{ receiptDate: "2026-06-03", supplierName: "Z Energy", description: "Fuel", accountCode: "6120", taxCode: "GST", amount: "69.00" }] }),
      )
    ).claim;
    await asJade((tx) => submitExpenseClaim(tx, claim.id));
    // Jade can't approve her own claim, and neither can her agent account.
    await expect(asJade((tx) => approveExpenseClaim(tx, "bookkeeper", claim.id, { idempotencyKey: key("a"), claimDate: "2026-06-10" }))).rejects.toThrow();
    const helper = (await agents(jadeCookie)).find((entry) => entry.name === "Helper")!;
    const asHelper = <T>(work: (tx: OrgTx) => Promise<T>) =>
      inOrganisation(ORG, { userId: String(helper.id), email: String(helper.address), role: "bookkeeper", agentOf: { userId: jade.id, email: jade.email } }, work);
    await expect(asHelper((tx) => approveExpenseClaim(tx, "bookkeeper", claim.id, { idempotencyKey: key("a"), claimDate: "2026-06-10" }))).rejects.toThrow();
    // Someone else's agent account can: it isn't Jade.
    const claude = (await agents(ownerCookie)).find((entry) => entry.name === "Claude")!;
    const asClaude = <T>(work: (tx: OrgTx) => Promise<T>) =>
      inOrganisation(ORG, { userId: String(claude.id), email: String(claude.address), role: "owner", agentOf: { userId: owner.id, email: owner.email } }, work);
    expect((await asClaude((tx) => approveExpenseClaim(tx, "owner", claim.id, { idempotencyKey: key("a"), claimDate: "2026-06-10" }))).claim.status).toBe("approved");
  });

  it("AGT4: mail for an agent account goes to its person", async () => {
    const sent: Array<{ to: string }> = [];
    // The email password is stored encrypted, which needs the server's key.
    const originalKey = process.env.TOHYEE_SECRET_KEY;
    process.env.TOHYEE_SECRET_KEY = "agent-accounts-test-key-0123456789abcdef";
    try {
      await updateEmailSettings({ user: { id: owner.id, email: owner.email, isServerAdmin: true } }, { host: "smtp.example.co.nz", port: 465, username: "books@example.co.nz", password: "app-password" });
      setEmailSenderForTests(async (message) => {
        sent.push({ to: message.to });
      });
      await sendEmail({ to: "wiremu+claude@example.co.nz", subject: "s", text: "t" });
      await sendEmail({ to: "jade@example.co.nz", subject: "s", text: "t" });
    } finally {
      if (originalKey === undefined) delete process.env.TOHYEE_SECRET_KEY;
      else process.env.TOHYEE_SECRET_KEY = originalKey;
    }
    expect(sent).toEqual([{ to: "wiremu@example.co.nz" }, { to: "jade@example.co.nz" }]);
  });

  it("AGT9: when its person leaves the organisation, so does the agent account", async () => {
    const helper = (await agents(jadeCookie)).find((entry) => entry.name === "Helper")!;
    const live = await makeKey(jadeCookie, { name: "Helper again", agent: { id: helper.id } });
    expect((await rpc(live.token, "tools/list")).status).toBe(200);
    const removed = await memberRoute.DELETE(apiRequest(`/api/organisations/${ORG}/members/${jade.id}`, { method: "DELETE", cookie: ownerCookie }), params({ organisationId: ORG, userId: jade.id }));
    expect(removed.status).toBe(200);
    const left = await members();
    expect(left.some((entry) => entry.userId === jade.id)).toBe(false);
    expect(left.some((entry) => (entry.agentOf as Json | null)?.userId === jade.id)).toBe(false);
    expect((await rpc(live.token, "tools/list")).status).toBe(401);
    // Wiremu's agent accounts are untouched.
    expect(left.some((entry) => (entry.agentOf as Json | null)?.userId === owner.id)).toBe(true);
  });
});
