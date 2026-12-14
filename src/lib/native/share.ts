import { callNative, hasNativeMethod, nativePlugin } from "@/lib/native/bridge";

/*
 * Photos shared to the Android app from another app (AIW22-AIW24): in the
 * phone's gallery, Share › Tohyee. The app itself (android/,
 * TohyeeSharePlugin) keeps its own copy of each picture Android lends it
 * and says how many are waiting; a signed-in page reads them from the app
 * and adds them to Files for the AI the way the Files screen does. Nothing
 * from a page chooses which files the app reads. Older apps (before 0.76)
 * aren't in the share menu.
 *
 * Browser-safe. `win`, `fetcher`, `now` and `origin` are only passed by
 * tests (tests/unit/native-share.test.ts).
 */

type Win = Parameters<typeof hasNativeMethod>[2];

/** How many pictures the app is holding, and how many it left out (not a picture, too big, more than 20). */
export type WaitingShares = { count: number; skipped: number };

const NONE: WaitingShares = { count: 0, skipped: 0 };

/** Where the app serves its own files to its pages (Capacitor's local file path). */
const APP_FILES = "/_capacitor_file_/";

export function canReceiveShares(win?: Win): boolean {
  return hasNativeMethod("TohyeeShare", "waiting", win) && hasNativeMethod("TohyeeShare", "take", win);
}

function whole(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
}

/** Asks the app what another app has shared to it and not yet been sent or turned down. */
export async function waitingShares(win?: Win): Promise<WaitingShares> {
  if (!canReceiveShares(win)) return NONE;
  const answer = await callNative<{ count?: unknown; skipped?: unknown }>("TohyeeShare", "waiting", {}, win);
  const count = whole(answer?.count);
  if (count === null) return NONE;
  return { count, skipped: whole(answer?.skipped) ?? 0 };
}

function two(value: number): string {
  return String(value).padStart(2, "0");
}

/** "shared-20261215-101502-1.jpg": when it was sent (the phone's clock), its place in the share, its type. */
export function sharedFileName(type: string, index: number, at: Date): string {
  const stamp = `${at.getFullYear()}${two(at.getMonth() + 1)}${two(at.getDate())}-${two(at.getHours())}${two(at.getMinutes())}${two(at.getSeconds())}`;
  return `shared-${stamp}-${index + 1}.${type === "image/png" ? "png" : "jpg"}`;
}

function pageOrigin(): string | null {
  try {
    return typeof window === "undefined" ? null : window.location.origin;
  } catch {
    return null;
  }
}

/** Only the app's own copies, at this page's own address. */
function appFile(path: unknown, origin: string | null): path is string {
  if (typeof path !== "string") return false;
  try {
    const url = new URL(path);
    return url.pathname.startsWith(APP_FILES) && (origin === null || url.origin === origin);
  } catch {
    return false;
  }
}

/**
 * Reads the waiting pictures from the app as files, in the order they were
 * shared. `unreadable` counts any the app listed but the page couldn't read.
 * The app keeps its copies until forgetShares.
 */
export async function takeShares(fetcher: typeof fetch = fetch, win?: Win, now: Date = new Date(), origin: string | null = pageOrigin()): Promise<{ files: File[]; unreadable: number }> {
  if (!canReceiveShares(win)) return { files: [], unreadable: 0 };
  const answer = await callNative<{ pictures?: unknown }>("TohyeeShare", "take", {}, win);
  const pictures = Array.isArray(answer?.pictures) ? (answer.pictures as Array<{ webPath?: unknown; type?: unknown } | null>) : [];
  const files: File[] = [];
  let unreadable = 0;
  for (const picture of pictures) {
    const path = picture?.webPath;
    if (!appFile(path, origin)) {
      unreadable += 1;
      continue;
    }
    try {
      const response = await fetcher(path);
      if (!response.ok) throw new Error("not read");
      const blob = await response.blob();
      if (blob.size === 0) throw new Error("empty");
      const type = picture?.type === "image/png" ? "image/png" : "image/jpeg";
      files.push(new File([blob], sharedFileName(type, files.length, now), { type, lastModified: now.getTime() }));
    } catch {
      unreadable += 1;
    }
  }
  return { files, unreadable };
}

/**
 * Sends the files one at a time, in order. When one fails it stops: `left`
 * is that file and the ones after it, to try again, and `error` is why.
 */
export async function sendShared(files: File[], send: (file: File, index: number) => Promise<void>): Promise<{ sent: number; left: File[]; error: unknown }> {
  for (const [index, file] of files.entries()) {
    try {
      await send(file, index);
    } catch (error) {
      return { sent: index, left: files.slice(index), error };
    }
  }
  return { sent: files.length, left: [], error: null };
}

/** Tells the app to delete its copies: they've been sent, or the person said Not now. */
export async function forgetShares(win?: Win): Promise<void> {
  if (!hasNativeMethod("TohyeeShare", "forget", win)) return;
  await callNative("TohyeeShare", "forget", {}, win);
}

type Listener = { remove: () => Promise<void> | void };
type SharePlugin = { addListener?: (event: string, callback: () => void) => Listener | Promise<Listener> };

/** Calls back when another app shares pictures while Tohyee is open. Returns how to stop listening. */
export function onShared(callback: () => void, win?: Win): () => void {
  const plugin = canReceiveShares(win) ? nativePlugin<SharePlugin>("TohyeeShare", win) : null;
  if (!plugin?.addListener) return () => undefined;
  let listener: Listener | Promise<Listener> | null = null;
  try {
    listener = plugin.addListener("shared", callback);
  } catch {
    listener = null;
  }
  return () => {
    if (listener) void Promise.resolve(listener).then((entry) => entry.remove()).catch(() => undefined);
  };
}
