import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { nativeFeatures } from "@/lib/native/bridge";
import { canReceiveShares, forgetShares, sendShared, sharedFileName, takeShares, waitingShares } from "@/lib/native/share";

/*
 * Photos shared to the Android app from another app (AIW22-AIW24): the web
 * app's side (asking the app what's waiting, reading the pictures, sending
 * them one by one), and the promises the app's own code makes about what it
 * will take.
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

const AT = new Date(2026, 11, 15, 10, 15, 2);

describe("photos shared to the Android app", () => {
  it("aren't looked for in a browser or in an app built before sharing", async () => {
    expect(canReceiveShares({})).toBe(false);
    expect(canReceiveShares(app({ TohyeeServer: { clear: async () => undefined } }))).toBe(false);
    expect(nativeFeatures(app({ TohyeeServer: { clear: async () => undefined } })).share).toBe(false);
    expect(await waitingShares({})).toEqual({ count: 0, skipped: 0 });
    expect(await takeShares(fetch, {})).toEqual({ files: [], unreadable: 0 });
  });

  it("AIW22: says how many pictures are waiting, and how many the app left out", async () => {
    const win = app({ TohyeeShare: { waiting: async () => ({ count: 3, skipped: 1 }), take: async () => ({ pictures: [] }), forget: async () => undefined } });
    expect(canReceiveShares(win)).toBe(true);
    expect(nativeFeatures(win).share).toBe(true);
    expect(await waitingShares(win)).toEqual({ count: 3, skipped: 1 });
    // Anything that isn't a count is nothing waiting.
    expect(await waitingShares(app({ TohyeeShare: { waiting: async () => ({ count: "3" }), take: async () => ({}) } }))).toEqual({ count: 0, skipped: 0 });
    expect(await waitingShares(app({ TohyeeShare: { waiting: async () => { throw new Error("no"); }, take: async () => ({}) } }))).toEqual({ count: 0, skipped: 0 });
  });

  it("names a shared picture by when it was sent, its place in the share and its type", () => {
    expect(sharedFileName("image/jpeg", 0, AT)).toBe("shared-20261215-101502-1.jpg");
    expect(sharedFileName("image/png", 1, AT)).toBe("shared-20261215-101502-2.png");
    expect(sharedFileName("", 11, AT)).toBe("shared-20261215-101502-12.jpg");
  });

  it("AIW22: reads each picture from the app as a file, and counts the ones it can't read", async () => {
    const win = app({
      TohyeeShare: {
        waiting: async () => ({ count: 3, skipped: 0 }),
        take: async () => ({ pictures: [{ webPath: "https://tohyee.example/_capacitor_file_/a.jpg", type: "image/jpeg" }, { webPath: "https://tohyee.example/_capacitor_file_/b.png", type: "image/png" }, { webPath: "https://tohyee.example/_capacitor_file_/gone.jpg", type: "image/jpeg" }, { type: "image/jpeg" }] }),
        forget: async () => undefined,
      },
    });
    const asked: string[] = [];
    const fetcher = (async (input: string) => {
      asked.push(input);
      if (input.endsWith("gone.jpg")) return new Response(null, { status: 404 });
      return new Response(new Uint8Array(input.endsWith(".png") ? [137, 80, 78, 71] : [255, 216, 255]));
    }) as unknown as typeof fetch;
    const taken = await takeShares(fetcher, win, AT, "https://tohyee.example");
    expect(asked).toEqual(["https://tohyee.example/_capacitor_file_/a.jpg", "https://tohyee.example/_capacitor_file_/b.png", "https://tohyee.example/_capacitor_file_/gone.jpg"]);
    expect(taken.files.map((file) => [file.name, file.type, file.size])).toEqual([
      ["shared-20261215-101502-1.jpg", "image/jpeg", 3],
      ["shared-20261215-101502-2.png", "image/png", 4],
    ]);
    expect(taken.unreadable).toBe(2);
  });

  it("only reads pictures from the app's own address, never one a plugin answer points elsewhere", async () => {
    const win = app({ TohyeeShare: { waiting: async () => ({ count: 1, skipped: 0 }), take: async () => ({ pictures: [{ webPath: "https://elsewhere.example/_capacitor_file_/a.jpg", type: "image/jpeg" }, { webPath: "https://tohyee.example/api/session", type: "image/jpeg" }] }) } });
    const asked: string[] = [];
    const fetcher = (async (input: string) => {
      asked.push(input);
      return new Response(new Uint8Array([255, 216, 255]));
    }) as unknown as typeof fetch;
    const taken = await takeShares(fetcher, win, AT, "https://tohyee.example");
    expect(asked).toEqual([]);
    expect(taken).toEqual({ files: [], unreadable: 2 });
  });

  it("AIW24: sends one at a time and, when one fails, keeps it and the rest to try again", async () => {
    const files = ["a", "b", "c"].map((name) => new File([name], `${name}.jpg`, { type: "image/jpeg" }));
    const sent: string[] = [];
    const all = await sendShared(files, async (file) => void sent.push(file.name));
    expect(all).toEqual({ sent: 3, left: [], error: null });
    expect(sent).toEqual(["a.jpg", "b.jpg", "c.jpg"]);

    const failure = new Error("You can't do that here.");
    const progress: number[] = [];
    const part = await sendShared(
      files,
      async (file, index) => {
        progress.push(index);
        if (file.name === "b.jpg") throw failure;
      },
    );
    expect(part.sent).toBe(1);
    expect(part.left.map((file) => file.name)).toEqual(["b.jpg", "c.jpg"]);
    expect(part.error).toBe(failure);
    expect(progress).toEqual([0, 1]);
  });

  it("tells the app to drop its copies once they're sent or turned down", async () => {
    let forgotten = 0;
    const win = app({ TohyeeShare: { waiting: async () => ({ count: 0, skipped: 0 }), take: async () => ({ pictures: [] }), forget: async () => void forgotten++ } });
    await forgetShares(win);
    await forgetShares({});
    expect(forgotten).toBe(1);
  });
});

describe("what the app itself takes when another app shares to it", () => {
  const plugin = readFileSync("android/app/src/main/java/io/github/willy_nz/tohyee/TohyeeSharePlugin.java", "utf8");
  const manifest = readFileSync("android/app/src/main/AndroidManifest.xml", "utf8");
  const activity = readFileSync("android/app/src/main/java/io/github/willy_nz/tohyee/MainActivity.java", "utf8");

  it("AIW22: is in Android's share menu for pictures only, one or several", () => {
    const filter = /<intent-filter[^>]*>\s*<action android:name="android\.intent\.action\.SEND" \/>\s*<action android:name="android\.intent\.action\.SEND_MULTIPLE" \/>\s*<category android:name="android\.intent\.category\.DEFAULT" \/>\s*<data android:mimeType="image\/\*" \/>\s*<\/intent-filter>/;
    expect(manifest).toMatch(filter);
    expect([...manifest.matchAll(/android:mimeType="([^"]+)"/g)].map((match) => match[1])).toEqual(["image/*"]);
    expect(activity).toContain("registerPlugin(TohyeeSharePlugin.class);");
  });

  it("AIW23: takes only pictures another app hands over, never its own files or a file path", () => {
    expect(plugin).toContain('"content".equals(uri.getScheme())');
    expect(plugin).toContain("authority.startsWith(context.getPackageName())");
    expect(plugin).toContain('type != null && !type.startsWith("image/")');
    // A type the other app doesn't give is decided by the contents: JPG and PNG by their first bytes, anything else only if Android can read it as a picture.
    expect(plugin).toContain("ImageDecoder.decodeBitmap(ImageDecoder.createSource(original)");
    expect(plugin).toContain("MAX_PICTURES = 20");
    expect(plugin).toContain("MAX_BYTES = 25L * 1024 * 1024");
  });

  it("takes nothing from the page: a page can't point the app at a file", () => {
    expect(plugin).not.toMatch(/call\.get[A-Z]/);
  });

  it("asks for no storage permission: Android lends each shared picture for the share", () => {
    expect(manifest).not.toMatch(/READ_EXTERNAL_STORAGE|READ_MEDIA_IMAGES|MANAGE_EXTERNAL_STORAGE/);
  });
});
