import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as importRead from "@/app/api/import/read/route";
import { MAX_JSON_BYTES } from "@/lib/api/http";
import type { SessionUser } from "@/lib/auth/sessions";
import { createTestUser, describeWithDatabase, sessionCookieFor, startTestServer, type TestServer } from "../helpers/test-server";

const API = path.resolve(__dirname, "../../src/app/api");

/** Every route file that lets a JSON body be bigger than usual, found in the source. */
function routesWithLargeBodies(): string[] {
  const files = fs.readdirSync(API, { recursive: true }).map(String).filter((file) => file.endsWith("route.ts"));
  return files.filter((file) => {
    const source = fs.readFileSync(path.join(API, file), "utf8");
    return [...source.matchAll(/maxBytes:\s*([^}]+)\}/g)].some(([, limit]) => {
      // A plain sum of numbers at or under the usual size isn't a large one; a named limit is taken to be.
      if (!/^[\d_\s*]+$/.test(limit)) return true;
      return limit.split("*").reduce((total, part) => total * Number(part.replace(/_/g, "")), 1) > MAX_JSON_BYTES;
    });
  });
}

/** A body that never ends, counting what's been taken from it. */
function endlessBody() {
  const taken = { bytes: 0 };
  const chunk = new Uint8Array(64 * 1024).fill(32);
  const stream = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        taken.bytes += chunk.byteLength;
        controller.enqueue(chunk);
      },
    },
    { highWaterMark: 0 },
  );
  return { stream, taken };
}

const post = (url: string, body: ReadableStream<Uint8Array>, headers: Record<string, string> = {}) =>
  new Request(`http://localhost${url}`, { method: "POST", body, headers: { "content-type": "application/json", ...headers }, duplex: "half" } as RequestInit);

describeWithDatabase("large request bodies", () => {
  let server: TestServer;
  let user: SessionUser;
  beforeAll(async () => {
    server = await startTestServer();
    user = await createTestUser("owner@large-bodies.nz", { serverAdmin: true });
  });
  afterAll(async () => {
    await server?.teardown();
  });

  it("are only read once the person is signed in, on every route that takes one", async () => {
    const routes = routesWithLargeBodies();
    expect(routes.length).toBeGreaterThan(25);
    for (const file of routes) {
      const handlers = (await import(path.join(API, file))) as Record<string, (request: Request, context: unknown) => Promise<Response>>;
      const method = handlers.POST ?? handlers.PUT;
      const { stream, taken } = endlessBody();
      const params = new Proxy({}, { get: (_, name) => (name === "then" ? undefined : "1") });
      const response = await method(post(`/api/${path.dirname(file)}`, stream), { params: Promise.resolve(params) });
      expect(response.status, file).toBe(401);
      expect(taken.bytes, file).toBeLessThanOrEqual(64 * 1024);
    }
  }, 240_000);

  it("aren't read from another site, and still stop at the limit when signed in", async () => {
    const cookie = await sessionCookieFor(user);
    const other = endlessBody();
    const refused = await importRead.POST(post("/api/import/read", other.stream, { cookie, "sec-fetch-site": "cross-site" }), undefined as never);
    expect([refused.status, other.taken.bytes]).toEqual([403, 0]);
    const mine = endlessBody();
    const tooLarge = await importRead.POST(post("/api/import/read", mine.stream, { cookie, "sec-fetch-site": "same-origin" }), undefined as never);
    expect(tooLarge.status).toBe(413);
  });
});
