import { afterAll, beforeAll, expect, it, vi } from "vitest";
import * as stopRoute from "@/app/api/admin/ai-emergency/route";
import * as mcpRoute from "@/app/api/mcp/route";
import { aiEmergencyStatus, withAiDispatch } from "@/lib/ai/emergency-stop";
import { createAiToken } from "@/lib/ai/tokens";
import { coreQuery } from "@/lib/db/transactions";
import { closeAllPools } from "@/lib/db/pools";
import { apiRequest, createTestOrganisation, createTestUser, describeWithDatabase, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

describeWithDatabase("AI emergency stop and automatic lockout", () => {
  let server: TestServer;
  let owner: Awaited<ReturnType<typeof createTestUser>>;
  let cook: string;
  let otherCook: string;
  const org = "ai-emergency-books";
  const path = "/api/admin/ai-emergency";

  beforeAll(async () => {
    server = await startTestServer({ separateRuntimeLogin: true });
    owner = await createTestUser("security-owner@example.test", { serverAdmin: true });
    const other = await createTestUser("security-other@example.test");
    await createTestOrganisation(owner, org);
    cook = await sessionCookieFor(owner);
    otherCook = await sessionCookieFor(other);
  });
  afterAll(async () => { await server?.teardown(); });

  async function makeKey(name: string) {
    return createAiToken({ user: owner, sessionId: "test" }, org, { name, role: "owner", accessLevel: "read" });
  }
  const change = (stopped: boolean, cookie = cook, local = true) =>
    stopRoute.POST(apiRequest(path, { method: "POST", cookie, local, body: { stopped } }), undefined);
  const mcp = (token: string, name?: string) => mcpRoute.POST(apiRequest("/api/mcp", {
    method: "POST", headers: { authorization: `Bearer ${token}` },
    body: { jsonrpc: "2.0", id: 1, method: name ? "tools/call" : "tools/list", ...(name ? { params: { name, arguments: {} } } : {}) },
  }), undefined);

  it("waits for in-flight dispatches; persists and revokes legacy keys without signing people out", async () => {
    const old = await makeKey("Original legacy key");
    expect((await mcp(old.token)).status).toBe(200);
    expect((await change(true, otherCook)).status).toBe(403);
    expect((await change(true, cook, false)).status).toBe(403);
    let started!: () => void;
    let release!: () => void;
    const running = new Promise<void>((resolve) => { started = resolve; });
    const resume = new Promise<void>((resolve) => { release = resolve; });
    const dispatch = withAiDispatch(async () => { started(); await resume; return "done"; });
    await running;
    const stopping = change(true);
    try {
      await vi.waitFor(async () => {
        const locks = await coreQuery("select 1 from pg_locks where locktype = 'advisory' and mode = 'ExclusiveLock' and not granted");
        expect(locks.rowCount).toBeGreaterThan(0);
      });
      expect((await aiEmergencyStatus()).stopped).toBe(false);
      await expect(withAiDispatch(async () => "must not start")).rejects.toThrow(/no new AI work/i);
    } finally {
      release();
    }
    expect(await dispatch).toBe("done");
    expect((await stopping).status).toBe(200);
    await closeAllPools();
    expect((await aiEmergencyStatus()).stopped).toBe(true);
    expect((await mcp(old.token)).status).toBe(403);
    await expect(makeKey("Blocked")).rejects.toThrow(/stopped/i);
    expect((await stopRoute.GET(apiRequest(path, { cookie: cook }), undefined)).status).toBe(200);
    await coreQuery("update sessions set created_at = now() - interval '10 minutes' where user_id = $1", [owner.id]);
    expect((await change(false)).status).toBe(403);
    cook = await sessionCookieFor(owner);
    expect((await change(false)).status).toBe(200);
    expect((await mcp(old.token)).status).toBe(401);
    expect((await mcp((await makeKey("Connected again")).token)).status).toBe(200);
    const audit = await coreQuery("select 1 from admin_audit_events where event_type in ('ai_emergency.stopped','ai_emergency.reopened')");
    expect(audit.rowCount).toBe(2);
  });

  it("revokes only the credential repeatedly trying denied destructive actions", async () => {
    const suspect = await makeKey("Suspect");
    const ordinary = await makeKey("Ordinary");
    for (let i = 0; i < 6; i++) {
      const result = await mcp(suspect.token, "void_journals");
      expect(result.status).toBe(200);
      expect((await result.json()).error.message).toMatch(i === 5 ? /locked/i : /access/i);
    }
    expect((await mcp(suspect.token)).status).toBe(401);
    expect((await mcp(ordinary.token)).status).toBe(200);
    const row = await coreQuery<{ lockout_reason: string }>("select lockout_reason from ai_access_tokens where id = $1", [suspect.key.id]);
    expect(row.rows[0].lockout_reason).toBe("denied_high_impact");
    const audit = await coreQuery("select 1 from admin_audit_events where event_type = 'ai_connection.automatic_lockout'");
    expect(audit.rowCount).toBe(1);
  });
});
