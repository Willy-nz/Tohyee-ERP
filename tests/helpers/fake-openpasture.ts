import http from "node:http";
import type { AddressInfo } from "node:net";

/**
 * A small stand-in for an openpasture server, answering the routes Tohyee
 * uses the way openpasture 0.2.2 did on 30 Nov 2026 (see
 * tests/contract/openpasture.test.ts, which checks the real one).
 */
export type FakeOpenpasture = {
  address: string;
  token: string;
  version: string;
  paddocks: Map<string, { id: string; name: string; geometry: unknown; area_ha: number; status: string; created_at: string }>;
  collars: Record<string, unknown>[];
  alerts: Record<string, unknown>[];
  herds: Record<string, unknown>[];
  requests: Array<{ method: string; path: string }>;
  /** Makes the next requests fail with this status. */
  failWith: number | null;
  close(): Promise<void>;
};

export async function startFakeOpenpasture(options: { token?: string; version?: string } = {}): Promise<FakeOpenpasture> {
  let next = 1;
  const fake = {
    token: options.token ?? "40fd97146ec04c6015ac52af433c9771",
    version: options.version ?? "0.2.2",
    paddocks: new Map(),
    collars: [],
    alerts: [],
    herds: [],
    requests: [],
    failWith: null,
  } as unknown as FakeOpenpasture;
  const server = http.createServer((request, response) => {
    let raw = "";
    request.on("data", (chunk) => (raw += chunk));
    request.on("end", () => {
      const url = new URL(request.url ?? "/", "http://fake");
      fake.requests.push({ method: request.method ?? "GET", path: url.pathname });
      const send = (status: number, body: unknown) => {
        response.writeHead(status, { "content-type": "application/json" });
        response.end(JSON.stringify(body));
      };
      if (fake.failWith) return send(fake.failWith, { error: "Something went wrong on the server (ref abc123)." });
      if (request.headers.authorization !== `Bearer ${fake.token}`) return send(401, { error: "Sign in first." });
      const body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      const paddockMatch = /^\/api\/paddocks\/([^/]+)$/.exec(url.pathname);
      if (request.method === "GET" && url.pathname === "/api/server") return send(200, { version: fake.version, data_dir: "/data", bind: "127.0.0.1", port: 7878 });
      if (request.method === "GET" && url.pathname === "/api/state")
        return send(200, {
          farm: { id: "farm_1", name: "Wangaloa test", timezone: "Pacific/Auckland", center: [169.9, -46.2] },
          herds: fake.herds,
          paddocks: [...fake.paddocks.values()],
          settings: { server: { app_token: fake.token } },
        });
      if (request.method === "GET" && url.pathname === "/api/collars") return send(200, fake.collars);
      if (request.method === "GET" && url.pathname === "/api/alerts") return send(200, fake.alerts);
      if (request.method === "POST" && url.pathname === "/api/paddocks") {
        const id = `pad_${String(next++).padStart(4, "0")}`;
        const paddock = { id, name: String(body.name), geometry: body.geometry, area_ha: 1, status: "resting", created_at: new Date().toISOString() };
        fake.paddocks.set(id, paddock);
        return send(200, paddock);
      }
      if (request.method === "PATCH" && paddockMatch) {
        const paddock = fake.paddocks.get(paddockMatch[1]);
        if (!paddock) return send(404, { error: "No such paddock." });
        Object.assign(paddock, { name: body.name ?? paddock.name, geometry: body.geometry ?? paddock.geometry });
        return send(200, paddock);
      }
      // Tohyee must never call anything else (moves, boundaries, collars).
      return send(404, { error: "Not here." });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  fake.address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  fake.close = () => new Promise((resolve) => server.close(() => resolve()));
  return fake;
}
