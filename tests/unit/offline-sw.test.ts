import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { sessionCheck } from "@/lib/auth/expected-account";
import { OFFLINE_SCREENS, screensMissing } from "@/lib/offline/screens";

/*
 * The real service worker (public/sw.js with public/sw-rules.js), run in a
 * sandbox with a pretend browser: its caches, its IndexedDB
 * (fake-indexeddb), a clock and Tohyee answering (or not). Checks that
 * the farm sections' screens open with no connection after one online
 * sign-in, without visiting each, and that only
 * Tohyee saying this same account is signed in renews the 14-day offline
 * session. Made-up data only.
 */

const ORIGIN = "https://farm.example.nz";
const DAY = 86_400_000;
const code = (file: string) => fs.readFileSync(path.join(import.meta.dirname, "../../public", file), "utf8");

type Answer = { status: number; body?: unknown } | "offline";

/** `speed` runs the worker's own waits (and a slow Tohyee) that many times faster. */
function pretendBrowser(speed = 1) {
  let nowMs = Date.parse("2026-10-01T00:00:00.000Z");
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...args: unknown[]) {
      if (args.length) super(...(args as [string]));
      else super(nowMs);
    }
    static now() {
      return nowMs;
    }
  }
  const stores = new Map<string, Map<string, Response>>();
  const keyOf = (input: unknown) => {
    const url = new URL(typeof input === "string" ? input : (input as { url: string }).url, ORIGIN);
    return url.pathname + url.search;
  };
  const cache = (store: Map<string, Response>) => ({
    async put(input: unknown, response: Response) {
      store.set(keyOf(input), response);
    },
    async match(input: unknown, options?: { ignoreSearch?: boolean }) {
      const key = keyOf(input);
      let hit = store.get(key);
      if (!hit && options?.ignoreSearch) for (const [other, value] of store) if (other.split("?")[0] === key.split("?")[0]) hit = value;
      return hit ? hit.clone() : undefined;
    },
    async keys() {
      return [...store.keys()].map((key) => ({ url: ORIGIN + key }));
    },
    async delete(input: unknown) {
      return store.delete(keyOf(input));
    },
  });
  const caches = {
    async open(name: string) {
      if (!stores.has(name)) stores.set(name, new Map());
      return cache(stores.get(name)!);
    },
    async keys() {
      return [...stores.keys()];
    },
    async delete(name: string) {
      return stores.delete(name);
    },
  };
  let online = true;
  let slowMs = 0;
  const soon = (work: () => void, ms = 0) => setTimeout(work, ms / speed);
  let session: Answer = { status: 401, body: { error: "Please sign in." } };
  const fetched: string[] = [];
  const fetchFake = async (input: unknown) => {
    const where = keyOf(input);
    if (!online) throw new TypeError("Failed to fetch");
    fetched.push(where);
    if (where === "/api/auth/session") {
      if (session === "offline") throw new TypeError("Failed to fetch");
      return new Response(JSON.stringify(session.body ?? null), { status: session.status, headers: { "content-type": "application/json" } });
    }
    if (where.startsWith("/_next/static/")) return new Response("/* built */", { headers: { "content-type": "application/javascript" } });
    const page = where.split("?")[0];
    if (slowMs) await new Promise<void>((resolve) => soon(resolve, slowMs));
    if (!online) throw new TypeError("Failed to fetch");
    return new Response(`<!doctype html><html><body data-page="${page}"><script src="/_next/static/chunks${page.replace(/\//g, "-")}.js"></script></body></html>`, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  };
  const listeners = new Map<string, (event: unknown) => void>();
  const sandbox: Record<string, unknown> = {
    addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener),
    skipWaiting: () => undefined,
    clients: { claim: async () => undefined },
    location: { origin: ORIGIN },
    caches,
    indexedDB: new IDBFactory(),
    IDBKeyRange,
    fetch: fetchFake,
    Response,
    URL,
    Date: FakeDate,
    setTimeout: soon,
    clearTimeout,
    console,
  };
  sandbox.self = sandbox;
  const context = vm.createContext(sandbox);
  sandbox.importScripts = () => vm.runInContext(code("sw-rules.js"), context);
  vm.runInContext(code("sw.js"), context);

  async function message<T>(data: Record<string, unknown>): Promise<T> {
    let reply: unknown = null;
    const waits: Promise<unknown>[] = [];
    listeners.get("message")!({ data, ports: [{ postMessage: (value: unknown) => (reply = value) }], waitUntil: (promise: Promise<unknown>) => waits.push(promise) });
    await Promise.all(waits);
    return reply as T;
  }

  async function navigate(path: string): Promise<{ status: number; html: string }> {
    let answer: Promise<Response> | null = null;
    const waits: Promise<unknown>[] = [];
    listeners.get("fetch")!({ request: { method: "GET", url: ORIGIN + path, mode: "navigate" }, respondWith: (promise: Promise<Response>) => (answer = promise), waitUntil: (promise: Promise<unknown>) => waits.push(promise) });
    const response = await answer!;
    await Promise.all(waits);
    return { status: response.status, html: await response.text() };
  }

  type Status = { context: { userId: string; verifiedAt: string | null } | null; pages: string[]; session: { open: boolean } | null };
  return {
    message,
    navigate,
    status: () => message<Status>({ type: "status" }),
    setOnline: (value: boolean) => (online = value),
    setSlow: (ms: number) => (slowMs = ms),
    setSession: (value: Answer) => (session = value),
    advance: (ms: number) => (nowMs += ms),
    now: () => new RealDate(nowMs).toISOString(),
    fetched,
  };
}

const signedIn = (id: string) => ({ status: 200, body: { user: { id, email: `${id}@example.com` }, organisations: [] } });

describe("the farm illustrations in offline pages", () => {
  it("recognises and caches local SVG icons beside the built application files", () => {
    const sandbox: { self: { TohyeeSw?: { isStaticAsset: (path: string) => boolean; assetUrlsFromHtml: (html: string) => string[] } } } = { self: {} };
    vm.runInNewContext(code("sw-rules.js"), sandbox);
    const rules = sandbox.self.TohyeeSw!;
    expect(rules.isStaticAsset("/illustrations/icons/mob-in.svg")).toBe(true);
    expect(rules.isStaticAsset("/illustrations/icons/rain-gauge.svg")).toBe(true);
    expect(rules.isStaticAsset("/illustrations/icons/mob-in.png")).toBe(true);
    expect(rules.isStaticAsset("/illustrations/icons/rain-gauge.png")).toBe(true);
    expect(rules.isStaticAsset("/illustrations/icon-review.html")).toBe(false);
    expect(rules.assetUrlsFromHtml('<img src="/illustrations/icons/mob-in.png"><img src="/illustrations/icons/mob-in.png"><script src="/_next/static/chunks/test.js"></script>'))
      .toEqual(["/_next/static/chunks/test.js", "/illustrations/icons/mob-in.png"]);
  });
});

it("keeps farm icons in the page bundle without a separate image fetch", () => {
  expect(code("sw.js")).not.toContain("FARM_ICON_URLS");
  expect(code("sw-rules.js")).not.toContain("FARM_ICON_URLS");
});

describe("the farm sections open with no connection", () => {
  it("lists the same screens in the worker and the page", () => {
    const sandbox: { self: { TohyeeSw?: { OFFLINE_PAGES: string[] } } } = { self: {} };
    vm.runInNewContext(code("sw-rules.js"), sandbox);
    expect(sandbox.self.TohyeeSw!.OFFLINE_PAGES).toEqual([...OFFLINE_SCREENS.map((screen) => screen.path), "/get-tohyee"]);
    expect(OFFLINE_SCREENS.map((screen) => screen.path)).toEqual(expect.arrayContaining(["/operations/farming/pasture", "/operations/farming/soil", "/operations/farming/calendar", "/operations/farming/fertiliser", "/operations/farming/notebook", "/operations/farm/tractor"]));
  });

  it("saves every screen after one online sign-in, then opens each with no connection, its built files kept", async () => {
    const browser = pretendBrowser();
    browser.setSession(signedIn("user-a"));
    expect(await browser.message({ type: "context", userId: "user-a", organisationId: "org-1", online: true })).toEqual({ ok: true });
    const status = await browser.status();
    expect(screensMissing(status.pages)).toEqual([]);

    browser.setOnline(false);
    for (const screen of ["/operations/farming/soil", "/operations/farming/fertiliser", "/operations/farming/calendar", "/operations/farming/notebook", "/operations/farming/pasture", "/operations/farming", "/operations/farm/tractor"]) {
      const opened = await browser.navigate(`${screen}?farm=12`);
      expect(opened.status, screen).toBe(200);
      expect(opened.html).toContain(`data-page="${screen}"`);
    }
    // A page never saved still says it needs a connection.
    expect((await browser.navigate("/operations/farming/benchmarks")).html).toContain("<h1>You&#39;re offline</h1>");
  });

  it("says which screens aren't saved yet", () => {
    expect(screensMissing(["/operations/farm", "/operations/farm/map/"]).map((screen) => screen.name)).not.toContain("Map");
    expect(screensMissing([]).length).toBe(OFFLINE_SCREENS.length);
  });
});

describe("an organisation that doesn't farm gets no farm pages offline", () => {
  it("says it needs a connection, rather than opening another organisation's farm pages", async () => {
    const browser = pretendBrowser();
    browser.setSession(signedIn("user-a"));
    // A farming organisation first: its pages are saved on this device.
    await browser.message({ type: "context", userId: "user-a", organisationId: "farm-org", farming: true, online: true });
    expect(screensMissing((await browser.status()).pages)).toEqual([]);
    // Then the shop, which doesn't farm, and the connection drops.
    await browser.message({ type: "context", userId: "user-a", organisationId: "shop-org", farming: false, online: true });
    browser.setOnline(false);
    for (const path of ["/operations", "/", "/operations/farm", "/operations/farming/soil", "/operations/invoices"]) {
      const opened = await browser.navigate(path);
      expect(opened.status, path).toBe(503);
      expect(opened.html, path).toContain("<h1>You&#39;re offline</h1>");
      expect(opened.html, path).toContain("needs a connection to Tohyee");
      expect(opened.html, path).not.toMatch(/farm/i);
    }
    // The install page is still there.
    expect((await browser.navigate("/get-tohyee")).status).toBe(200);
    // Back in the farming organisation, its farm pages open again.
    browser.setOnline(true);
    await browser.message({ type: "context", userId: "user-a", organisationId: "farm-org", farming: true, online: true });
    browser.setOnline(false);
    expect((await browser.navigate("/operations/farm")).status).toBe(200);
  });
});

describe("a slow page isn't called offline", () => {
  const signedInBrowser = async () => {
    const browser = pretendBrowser(100);
    browser.setSession(signedIn("user-a"));
    await browser.message({ type: "context", userId: "user-a", organisationId: "org-1", online: true });
    return browser;
  };

  it("waits past 8 seconds for a page with no saved copy", async () => {
    const browser = await signedInBrowser();
    browser.setSlow(10_000);
    const opened = await browser.navigate("/operations/invoices");
    expect(opened.status).toBe(200);
    expect(opened.html).toContain('data-page="/operations/invoices"');
  });

  it("then says Tohyee is taking a while, with a way to try again, and never offline", async () => {
    const browser = await signedInBrowser();
    browser.setSlow(45_000);
    for (const path of ["/operations/invoices", "/operations"]) {
      const opened = await browser.navigate(path);
      expect(opened.status, path).toBe(504);
      expect(opened.html, path).toContain("<h1>Tohyee is taking a while</h1>");
      expect(opened.html, path).toContain("Try again");
      expect(opened.html, path).not.toMatch(/offline|internet/i);
    }
  });

  it("opens a farm page's saved copy after 8 seconds, but not a locked one", async () => {
    const browser = await signedInBrowser();
    browser.setSlow(20_000);
    expect((await browser.navigate("/operations/farm/log")).html).toContain('data-page="/operations/farm/log"');
    browser.advance(15 * DAY);
    const opened = await browser.navigate("/operations/farm/log");
    // Tohyee itself answers in the end, rather than "sign in to open the offline copies".
    expect(opened.status).toBe(200);
  });

  it("still says offline when the connection drops while it waits", async () => {
    const browser = await signedInBrowser();
    browser.setSlow(12_000);
    const opening = browser.navigate("/operations/invoices");
    await new Promise((resolve) => setTimeout(resolve, 20));
    browser.setOnline(false);
    expect((await opening).html).toContain("<h1>You&#39;re offline</h1>");
  });
});

describe("only Tohyee confirming the same account renews the offline session", () => {
  it("checks the session's account, not just that it answered", () => {
    expect(sessionCheck(200, { user: { id: "a" } }, "a")).toBe("verified");
    expect(sessionCheck(200, { user: { id: "b" } }, "a")).toBe("other_account");
    expect(sessionCheck(401, { error: "Please sign in." }, "a")).toBe("signed_out");
    expect(sessionCheck(200, "<html>", "a")).toBe("unreachable");
    expect(sessionCheck(null, null, "a")).toBe("unreachable");
  });

  it("isn't renewed by the public install page, a 401, another account or no connection; is by the same account", async () => {
    const browser = pretendBrowser();
    browser.setSession(signedIn("user-a"));
    await browser.message({ type: "context", userId: "user-a", online: true });
    const first = (await browser.status()).context!.verifiedAt;
    expect(first).toBe(browser.now());

    // Thirteen days on, the server session has been revoked; the device's copies are still kept.
    browser.advance(13 * DAY);
    browser.setSession({ status: 401, body: { error: "Please sign in." } });
    expect((await browser.navigate("/get-tohyee")).status).toBe(200);
    expect((await browser.navigate("/operations/farm")).status).toBe(200);
    expect((await browser.status()).context!.verifiedAt).toBe(first);

    await browser.message({ type: "context", userId: "user-a", online: true });
    expect((await browser.status()).context!.verifiedAt).toBe(first);

    browser.setSession(signedIn("user-b"));
    expect(await browser.message({ type: "context", userId: "user-a", online: true })).toEqual({ ok: false, reason: "other_account" });
    expect((await browser.status()).context).toMatchObject({ userId: "user-a", verifiedAt: first });

    browser.setSession("offline");
    await browser.message({ type: "context", userId: "user-a", online: true });
    expect((await browser.status()).context!.verifiedAt).toBe(first);

    // A day later still, it's locked: the copies don't open.
    browser.advance(2 * DAY);
    browser.setOnline(false);
    expect((await browser.navigate("/operations/farm")).html).toContain("<h1>Sign in to open Tohyee&#39;s offline copies</h1>");

    // Signing in online as the same account renews it.
    browser.setOnline(true);
    browser.setSession(signedIn("user-a"));
    await browser.message({ type: "context", userId: "user-a", online: true });
    expect((await browser.status()).context!.verifiedAt).toBe(browser.now());
  });
});
