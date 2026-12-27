import { createHash, randomBytes } from "node:crypto";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import * as healthRoute from "@/app/api/health/route";
import fs from "node:fs";
import path from "node:path";
import * as loginRoute from "@/app/api/auth/login/route";
import * as sessionRoute from "@/app/api/auth/session/route";
import * as resetRoute from "@/app/api/auth/two-step/reset/route";
import { limitKeyFor, SIGN_IN_TRIES_PER_MINUTE } from "@/lib/auth/rate-limit";
import { publicOrigin } from "@/lib/auth/origin";
import { cameThroughRemoteAccess } from "@/lib/auth/remote";
import { forgetRemotePauseCache } from "@/lib/auth/remote-pause";
import { requestOrigin } from "@/lib/crm/mail/origin";
import { clientAddress } from "@/lib/auth/sessions";
import { coreQuery } from "@/lib/db/transactions";
import { apiRequest, createTestUser, describeWithDatabase, sessionCookieFor, startTestServer, TEST_PASSWORD, type TestServer } from "../helpers/test-server";

const noContext = undefined as unknown;
const KEY = "remote-hardening-key-0123456789abcdefghij";

async function body(response: Response) {
  return (await response.json()) as Record<string, unknown>;
}

/** Issue , items 3, 5 and 6 (item 4 is in server-computer-only.test.ts, item 6 in tests/unit/security-headers.test.ts). */
describeWithDatabase("remote access hardening", () => {
  let server: TestServer;
  const originalKey = process.env.TOHYEE_SECRET_KEY;
  const login = (email: string, headers: Record<string, string> = {}, password = TEST_PASSWORD) =>
    loginRoute.POST(apiRequest("/api/auth/login", { method: "POST", body: { email, password }, headers }), noContext);

  beforeAll(async () => {
    process.env.TOHYEE_SECRET_KEY = KEY;
    server = await startTestServer();
  });

  afterEach(async () => {
    // Some tests here fail sign-ins through remote access over and over, which pauses it; start each test unpaused.
    await coreQuery("delete from server_settings where key = 'remote_pause'");
    await coreQuery("delete from sign_in_events where remote");
    forgetRemotePauseCache();
    process.env.TOHYEE_SECRET_KEY = KEY;
  });

  afterAll(async () => {
    process.env.TOHYEE_SECRET_KEY = originalKey;
    await server?.teardown();
  });

  it("item 3: the address is the one the nearest proxy added, not the first one the visitor typed", () => {
    const at = (forwarded: string | null, realIp?: string) => {
      const headers = new Headers();
      if (forwarded !== null) headers.set("x-forwarded-for", forwarded);
      if (realIp) headers.set("x-real-ip", realIp);
      return clientAddress(headers);
    };
    // Cloudflare appends the visitor's address to whatever they sent.
    expect(at("1.2.3.4, 203.0.113.9")).toBe("203.0.113.9");
    expect(at("203.0.113.9")).toBe("203.0.113.9");
    // A proxy on this computer adding itself is skipped.
    expect(at("203.0.113.9, 127.0.0.1")).toBe("203.0.113.9");
    expect(at("127.0.0.1")).toBe("127.0.0.1");
    expect(at(null, "198.51.100.7")).toBe("198.51.100.7");
    expect(at(null)).toBeNull();
    //: this computer written every way, ports and junk entries.
    expect(at("203.0.113.9, 0:0:0:0:0:0:0:1")).toBe("203.0.113.9");
    expect(at("203.0.113.9, ::ffff:127.0.0.1")).toBe("203.0.113.9");
    expect(at("203.0.113.9:51234")).toBe("203.0.113.9");
    expect(at("[2001:db8::7]:443")).toBe("2001:db8::7");
    expect(at("203.0.113.9, unknown")).toBe("203.0.113.9");
    expect(at("not-an-address", "also not")).toBeNull();
    // A proxy of your own in Docker is skipped once it's named as trusted.
    expect(at("203.0.113.9, 172.17.0.1")).toBe("172.17.0.1");
    process.env.TOHYEE_TRUSTED_PROXIES = "172.16.0.0/12, 10.0.0.5";
    try {
      expect(at("203.0.113.9, 172.17.0.1")).toBe("203.0.113.9");
      expect(at("203.0.113.9, 10.0.0.5, 172.18.0.1")).toBe("203.0.113.9");
      // Only the hops listed: a visitor's own entry before them still can't be chosen.
      expect(at("6.6.6.6, 203.0.113.9, 172.17.0.1")).toBe("203.0.113.9");
    } finally {
      delete process.env.TOHYEE_TRUSTED_PROXIES;
    }
  });

  it("item 3: changing the first X-Forwarded-For entry on every try no longer gets past the per-address limit", async () => {
    let limited = false;
    for (let attempt = 0; attempt <= SIGN_IN_TRIES_PER_MINUTE; attempt += 1) {
      // A different unknown email each time, so only the per-address limit can stop it.
      const response = await login(`nobody-${attempt}@example.com`, { "x-forwarded-for": `10.9.${attempt}.1, 198.51.100.200` });
      if (response.status === 429) {
        limited = true;
        expect((await body(response)).error).toContain("Too many sign-in attempts from this address");
        break;
      }
    }
    expect(limited).toBe(true);
  });

  it("item 3: an IPv6 connection's whole range counts as one address, in every per-address limit", async () => {
    const answers = new Set<number>();
    for (let attempt = 0; attempt <= SIGN_IN_TRIES_PER_MINUTE; attempt += 1) {
      answers.add((await login(`nobody6-${attempt}@example.com`, { "x-forwarded-for": `2001:db8:7:7:${attempt.toString(16)}::${attempt}` })).status);
    }
    expect(answers).toContain(429);
    // The next connection along isn't held up.
    expect((await login("nobody6@example.com", { "x-forwarded-for": "2001:db8:7:8::1" })).status).not.toBe(429);
    const key = (address: string) => limitKeyFor(new Request("https://tohyee.test/", { headers: { "x-forwarded-for": address } }));
    expect(key("2001:db8:7:7:ffff::1")).toBe(key("2001:0db8:0007:0007::2"));
    expect(key("::ffff:c633:6407")).toBe("198.51.100.7");
    // The other per-address limits take their key from there: only it reads the raw address (and the AI endpoint, to note where a key was used from).
    const files = fs.readdirSync(path.resolve("src"), { recursive: true }).map(String).filter((file) => file.endsWith(".ts"));
    const raw = files.filter((file) => {
      const source = fs.readFileSync(path.resolve("src", file), "utf8");
      return source.includes("new RequestLimiter(") && source.includes("ipAddress");
    });
    expect(raw.sort()).toEqual(["app/api/mcp/route.ts", "lib/auth/rate-limit.ts"]);
  });

  it("item 3: wrong passwords on an emailed two-step reset link count towards the account's lockout", async () => {
    const user = await createTestUser("reset-lock@example.com");
    const token = randomBytes(24).toString("base64url");
    await coreQuery("insert into two_step_reset_tokens (token_hash, user_id, expires_at) values ($1, $2, now() + interval '1 hour')", [
      createHash("sha256").update(token).digest("hex"),
      user.id,
    ]);
    const reset = (password: string) =>
      resetRoute.POST(apiRequest("/api/auth/two-step/reset", { method: "POST", body: { token, password }, headers: { "x-forwarded-for": "198.51.100.31" } }), noContext);
    for (let attempt = 0; attempt < 5; attempt += 1) expect((await reset("not-the-password")).status).toBe(401);
    // Locked now: even the right password waits, here and at sign-in.
    expect((await reset(TEST_PASSWORD)).status).toBe(429);
    expect((await login("reset-lock@example.com", { "x-forwarded-for": "198.51.100.32" })).status).toBe(429);
  });

  it("item 8: the health check gives the version on this network but only up or down through remote access", async () => {
    const local = await healthRoute.GET(new Request("http://127.0.0.1:3000/api/health"));
    expect(await local.json()).toMatchObject({ status: "ok", database: "ok", version: expect.any(String) });
    const remote = await healthRoute.GET(new Request("https://books.example.nz/api/health", { headers: { "cf-ray": "abc-AKL", host: "books.example.nz" } }));
    expect(remote.status).toBe(200);
    expect(await remote.json()).toEqual({ status: "ok" });
  });

  it("item 5: knows a request that came through remote access", () => {
    const remote = (headers: Record<string, string>) => cameThroughRemoteAccess(new Headers(headers));
    expect(remote({ "cf-ray": "8c1f-AKL" })).toBe(true);
    expect(remote({ "cf-connecting-ip": "203.0.113.9" })).toBe(true);
    expect(remote({ host: "tohyee-pc.tail1a2b3c.ts.net" })).toBe(true);
    expect(remote({ "x-forwarded-host": "TOHYEE-PC.tail1a2b3c.ts.net:443" })).toBe(true);
    expect(remote({ host: "192.168.1.20:3000" })).toBe(false);
    expect(remote({ host: "localhost:3000", "x-forwarded-for": "192.168.1.30" })).toBe(false);
    //: other ways in from the internet.
    expect(remote({ host: "books.kowhai.nz" })).toBe(true); // your own proxy passing the name on
    expect(remote({ host: "localhost:3000", "x-forwarded-host": "books.kowhai.nz" })).toBe(true);
    expect(remote({ host: "203.0.113.40:3000" })).toBe(true); // a port opened on the router
    expect(remote({ host: "localhost:3000", "x-forwarded-for": "203.0.113.9" })).toBe(true);
    expect(remote({ host: "localhost:3000", "x-forwarded-for": "203.0.113.9, 127.0.0.1" })).toBe(true);
    // Adding a local-looking header doesn't hide a public one.
    expect(remote({ host: "books.kowhai.nz", "x-forwarded-host": "localhost" })).toBe(true);
    // Local names and addresses stay local.
    for (const host of ["farm-pc:3000", "tohyee.local", "tohyee.lan", "books.home.arpa", "tohyee.internal", "[::1]:3000", "10.0.0.8", "[fe80::1]:3000", "tohyee.test"]) {
      expect(remote({ host, "x-forwarded-for": "192.168.1.30" })).toBe(false);
    }
  });

  it("item 5: without the secret key (so no two-step), sign-ins and sessions through remote access are refused; on the local network they work", async () => {
    const user = await createTestUser("no-key@example.com", { twoStep: false });
    const cookie = await sessionCookieFor(user);
    delete process.env.TOHYEE_SECRET_KEY;

    const remoteHeaders: Array<Record<string, string>> = [{ "cf-ray": "8c1f-AKL", "x-forwarded-for": "203.0.113.9" }, { "x-forwarded-host": "tohyee-pc.tail1a2b3c.ts.net" }];
    for (const headers of remoteHeaders) {
      const refused = await login("no-key@example.com", headers);
      expect(refused.status).toBe(403);
      expect((await body(refused)).error).toContain("Signing in through remote access needs two-step sign-in");
      const session = await sessionRoute.GET(apiRequest("/api/auth/session", { cookie, headers }), noContext);
      expect(session.status).toBe(403);
    }

    const local = await login("no-key@example.com", { "x-forwarded-for": "192.168.1.30" });
    expect(local.status).toBe(200);
    expect((await body(local)).stage).toBe("full");
    expect((await sessionRoute.GET(apiRequest("/api/auth/session", { cookie }), noContext)).status).toBe(200);

    // With the key back, remote sign-in gets past this check again; this login then needs its setup link (item 2).
    process.env.TOHYEE_SECRET_KEY = KEY;
    const remote = await login("no-key@example.com", { "cf-ray": "8c1f-AKL", "x-forwarded-for": "203.0.113.10" });
    expect(remote.status).toBe(403);
    expect((await body(remote)).error).toContain("hasn't been set up yet");
  });

  it("without a public address set, links use the Host the request came to, never a forwarded host a visitor typed", async () => {
    const lan = new Request("http://192.168.1.5:3000/x", { headers: { host: "192.168.1.5:3000", "x-forwarded-host": "evil.example", "x-forwarded-proto": "javascript" } });
    expect(await publicOrigin(lan)).toBe("http://192.168.1.5:3000");
    expect(await requestOrigin(lan)).toBe("http://192.168.1.5:3000");
    const tunnel = new Request("http://127.0.0.1:3000/x", { headers: { host: "books.kowhai.nz", "x-forwarded-proto": "https", "x-forwarded-host": "evil.example" } });
    expect(await publicOrigin(tunnel)).toBe("https://books.kowhai.nz");
  });
});
