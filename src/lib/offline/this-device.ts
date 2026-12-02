/*
 * Whether this device keeps farms for use without a connection (OFC1-OFC4).
 * Phones and tablets do by themselves: they go out on the farm. A computer
 * doesn't unless the person turns it on for that computer (a laptop that
 * leaves the office), and the choice stays with that browser. Browser-safe;
 * the pure parts are tested in tests/unit/offline-this-device.test.ts.
 */

import { platformOf } from "./device";

export const KEEP_ON_COMPUTER_KEY = "tohyee.offline.keepOnThisComputer";

/** A computer (a desktop or laptop, touch screen or not) rather than a phone or tablet. */
export function isComputer(userAgent: string, maxTouchPoints = 0): boolean {
  return platformOf(userAgent, maxTouchPoints) === "desktop";
}

/** Phones and tablets keep farms by themselves; a computer only when it's been turned on there. */
export function keepsFarms(userAgent: string, maxTouchPoints: number, chosenOnThisComputer: boolean): boolean {
  return !isComputer(userAgent, maxTouchPoints) || chosenOnThisComputer;
}

const listeners = new Set<() => void>();

/** What was chosen on this computer. Off until someone turns it on, and off where the browser keeps nothing. */
export function computerChoice(): boolean {
  try {
    return window.localStorage.getItem(KEEP_ON_COMPUTER_KEY) === "on";
  } catch {
    return false;
  }
}

export function setComputerChoice(on: boolean): void {
  try {
    if (on) window.localStorage.setItem(KEEP_ON_COMPUTER_KEY, "on");
    else window.localStorage.removeItem(KEEP_ON_COMPUTER_KEY);
  } catch {
    // The browser keeps nothing: it stays off.
  }
  for (const listener of listeners) listener();
}

export function subscribeComputerChoice(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Whether this browser, on this device, keeps farms now. */
export function keepsFarmsHere(): boolean {
  if (typeof navigator === "undefined") return true;
  return keepsFarms(navigator.userAgent, navigator.maxTouchPoints ?? 0, computerChoice());
}

/** Whether this browser is on a computer. */
export function onComputer(): boolean {
  return typeof navigator !== "undefined" && isComputer(navigator.userAgent, navigator.maxTouchPoints ?? 0);
}
