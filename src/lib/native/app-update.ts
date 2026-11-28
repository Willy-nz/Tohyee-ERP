import { hasNativeMethod, tryNative } from "@/lib/native/bridge";

/*
 * Updating the Android app from inside the app. The app itself
 * (android/, TohyeeUpdatePlugin) asks GitHub for Tohyee's latest release,
 * downloads that release's APK, checks it and hands it to Android's
 * installer; Android asks the person before installing. Nothing from a page
 * chooses what is downloaded. Older apps (before 0.50) don't have this and
 * are updated by downloading the APK in a browser.
 *
 * Browser-safe. `win` and `storage` are only passed by tests (tests/unit/native-app-update.test.ts).
 */

export type AppUpdate = {
  /** This app's version, like "0.49.0". */
  current: string;
  latest: string;
  /** The latest release is newer than this app. */
  available: boolean;
  /** The app can install it itself; when not, `reason` says why (a test build, or the release has no app yet). */
  canInstall: boolean;
  reason: string | null;
};

export type AppUpdateResult = { ok: true; update: AppUpdate } | { ok: false; code: string | null; message: string };

type Win = Parameters<typeof hasNativeMethod>[2];
type StorageLike = Pick<Storage, "getItem" | "setItem">;

const CHECKED_KEY = "tohyee.app.updateCheckedAt";
const LATER_KEY = "tohyee.app.updateLater";
const DAY = 24 * 60 * 60 * 1000;

export function canUpdateApp(win?: Win): boolean {
  return hasNativeMethod("TohyeeUpdate", "check", win) && hasNativeMethod("TohyeeUpdate", "install", win);
}

function storage(given?: StorageLike): StorageLike | null {
  if (given) return given;
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** Asks the app whether a newer one is out. */
export async function checkAppUpdate(win?: Win): Promise<AppUpdateResult> {
  const result = await tryNative<Partial<AppUpdate>>("TohyeeUpdate", "check", {}, win);
  if (!result.ok) return { ok: false, code: result.error.code, message: result.error.message };
  const value = result.value ?? {};
  if (typeof value.current !== "string" || typeof value.latest !== "string") return { ok: false, code: null, message: "The app didn't say which version it is." };
  return {
    ok: true,
    update: {
      current: value.current,
      latest: value.latest,
      available: value.available === true,
      canInstall: value.canInstall === true,
      reason: typeof value.reason === "string" ? value.reason : null,
    },
  };
}

export type AppInstallResult = { ok: true; version: string } | { ok: false; code: string | null; message: string };

/** Downloads the newest app and opens Android's installer on it. ALLOW_FIRST: Android's "Allow from this source" was opened instead. */
export async function installAppUpdate(win?: Win): Promise<AppInstallResult> {
  const result = await tryNative<{ version?: string }>("TohyeeUpdate", "install", {}, win);
  if (!result.ok) return { ok: false, code: result.error.code, message: result.error.message };
  return { ok: true, version: typeof result.value?.version === "string" ? result.value.version : "" };
}

/** True when the app hasn't been asked in the last day (it's asked when Tohyee opens, not on every page). */
export function dueForUpdateCheck(now: number = Date.now(), given?: StorageLike): boolean {
  const store = storage(given);
  if (!store) return false;
  try {
    const last = Number(store.getItem(CHECKED_KEY) ?? "0");
    return !Number.isFinite(last) || last <= 0 || now - last >= DAY || last > now;
  } catch {
    return false;
  }
}

export function noteUpdateChecked(now: number = Date.now(), given?: StorageLike): void {
  try {
    storage(given)?.setItem(CHECKED_KEY, String(now));
  } catch {
    // Private storage is off: it's asked again next time.
  }
}

/** "Later" on the offer: that version isn't offered again by itself (Get Tohyee on this device still has it). */
export function saidLater(version: string, given?: StorageLike): boolean {
  try {
    return storage(given)?.getItem(LATER_KEY) === version;
  } catch {
    return false;
  }
}

export function sayLater(version: string, given?: StorageLike): void {
  try {
    storage(given)?.setItem(LATER_KEY, version);
  } catch {
    // Offered again next time.
  }
}
