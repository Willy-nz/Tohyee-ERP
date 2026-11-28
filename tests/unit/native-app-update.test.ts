import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canUpdateApp, checkAppUpdate, dueForUpdateCheck, installAppUpdate, noteUpdateChecked, saidLater, sayLater } from "@/lib/native/app-update";
import { nativeFeatures } from "@/lib/native/bridge";

/*
 * Updating the Android app from inside the app: the web app's side (asking
 * the app, once a day, and "Later"), and the promises the app's own code
 * makes about what it will download.
 */

type Fake = { Capacitor?: Record<string, unknown> };

function app(plugins: Record<string, Record<string, unknown>>): Fake {
  return {
    Capacitor: {
      isNativePlatform: () => true,
      getPlatform: () => "android",
      Plugins: plugins,
      PluginHeaders: Object.keys(plugins).map((name) => ({ name, methods: Object.keys(plugins[name]).map((method) => ({ name: method })) })),
    },
  };
}

function memory(): Pick<Storage, "getItem" | "setItem"> {
  const values = new Map<string, string>();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => void values.set(key, value) };
}

describe("updating the Android app from inside it", () => {
  it("isn't offered in a browser or in an app built before it", async () => {
    expect(canUpdateApp({})).toBe(false);
    expect(canUpdateApp(app({ TohyeeServer: { clear: async () => undefined } }))).toBe(false);
    expect(nativeFeatures(app({ TohyeeServer: { clear: async () => undefined } })).appUpdate).toBe(false);
    expect(await checkAppUpdate({})).toEqual({ ok: false, code: "UNAVAILABLE", message: "Not available here." });
  });

  it("says a newer app is out, from what the app found", async () => {
    const win = app({ TohyeeUpdate: { check: async () => ({ current: "0.50.0", latest: "0.51.0", available: true, canInstall: true, reason: null }), install: async () => ({ version: "0.51.0" }) } });
    expect(canUpdateApp(win)).toBe(true);
    expect(nativeFeatures(win).appUpdate).toBe(true);
    expect(await checkAppUpdate(win)).toEqual({ ok: true, update: { current: "0.50.0", latest: "0.51.0", available: true, canInstall: true, reason: null } });
    expect(await installAppUpdate(win)).toEqual({ ok: true, version: "0.51.0" });
  });

  it("passes on why the app can't, and its refusals, in the app's words", async () => {
    const reason = "This is a test build. It can't be updated: install the newer test build from Tohyee's releases instead.";
    const win = app({
      TohyeeUpdate: {
        check: async () => ({ current: "0.50.0", latest: "0.51.0", available: true, canInstall: false, reason }),
        install: async () => {
          throw Object.assign(new Error("Android needs your OK for Tohyee to install its own updates."), { code: "ALLOW_FIRST" });
        },
      },
    });
    const checked = await checkAppUpdate(win);
    expect(checked.ok && checked.update.canInstall).toBe(false);
    expect(checked.ok && checked.update.reason).toBe(reason);
    expect(await installAppUpdate(win)).toEqual({ ok: false, code: "ALLOW_FIRST", message: "Android needs your OK for Tohyee to install its own updates." });
    // An answer without versions isn't trusted.
    const odd = app({ TohyeeUpdate: { check: async () => ({ available: true }), install: async () => ({}) } });
    expect((await checkAppUpdate(odd)).ok).toBe(false);
  });

  it("asks once a day, and Later keeps that version quiet but not the next", () => {
    const store = memory();
    const monday = Date.parse("2026-11-30T08:00:00+13:00");
    expect(dueForUpdateCheck(monday, store)).toBe(true);
    noteUpdateChecked(monday, store);
    expect(dueForUpdateCheck(monday + 60 * 60 * 1000, store)).toBe(false);
    expect(dueForUpdateCheck(monday + 24 * 60 * 60 * 1000, store)).toBe(true);
    // A phone whose clock went backwards asks again instead of waiting for ever.
    expect(dueForUpdateCheck(monday - 1000, store)).toBe(true);
    expect(saidLater("0.51.0", store)).toBe(false);
    sayLater("0.51.0", store);
    expect(saidLater("0.51.0", store)).toBe(true);
    expect(saidLater("0.52.0", store)).toBe(false);
  });
});

describe("what the app itself will download", () => {
  const plugin = readFileSync("android/app/src/main/java/io/github/willy_nz/tohyee/TohyeeUpdatePlugin.java", "utf8");
  const manifest = readFileSync("android/app/src/main/AndroidManifest.xml", "utf8");
  const activity = readFileSync("android/app/src/main/java/io/github/willy_nz/tohyee/MainActivity.java", "utf8");

  it("only Tohyee's own releases, never an address a page sends", () => {
    expect(plugin).toContain('"https://api.github.com/repos/Willy-nz/Tohyee-ERP/releases/latest"');
    expect(plugin).toContain('"https://github.com/Willy-nz/Tohyee-ERP/releases/download/"');
    // Nothing is read from the page's call: no getString, getObject and so on.
    expect(plugin).not.toMatch(/call\.get[A-Z]/);
    expect(plugin).toContain("url.equals(DOWNLOADS + tag + \"/\" + name)");
  });

  it("checks the download's fingerprint and that it's this app before Android's installer sees it", () => {
    expect(plugin).toContain("actual.equalsIgnoreCase(expected)");
    expect(plugin).toContain("context.getPackageName().equals(info.packageName)");
    expect(plugin.indexOf("actual.equalsIgnoreCase(expected)")).toBeLessThan(plugin.indexOf("Intent.ACTION_VIEW"));
  });

  it("is built into the app, with Android's permission to ask to install", () => {
    expect(activity).toContain("registerPlugin(TohyeeUpdatePlugin.class);");
    expect(manifest).toContain('<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />');
  });
});
