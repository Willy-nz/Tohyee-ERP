"use client";

import { useEffect, useSyncExternalStore } from "react";

/*
 * Whether the page open now can keep records on this device: the forms that
 * record through the offline queue say so while they're on screen, with
 * whether the device's storage is keeping them. The offline banner promises
 * only what these say.
 */

export type RecorderState = "keeps" | "storage_problem";

const recorders = new Map<symbol, RecorderState>();
const listeners = new Set<() => void>();

function current(): RecorderState | "none" {
  if (recorders.size === 0) return "none";
  return [...recorders.values()].includes("storage_problem") ? "storage_problem" : "keeps";
}

/** Tells the banner about a form (`null` while it isn't known, or isn't one). */
export function useRecorder(state: RecorderState | null): void {
  useEffect(() => {
    if (!state) return;
    const me = Symbol("recorder");
    recorders.set(me, state);
    listeners.forEach((listener) => listener());
    return () => {
      recorders.delete(me);
      listeners.forEach((listener) => listener());
    };
  }, [state]);
}

export function useOfflineRecording(): RecorderState | "none" {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    current,
    () => "none",
  );
}

/** The offline banner's words after "You're offline." */
export function offlinePromise(state: RecorderState | "none", unsent: number): string {
  const waiting = unsent ? ` ${unsent} record${unsent === 1 ? " is" : "s are"} waiting on this device to be sent.` : "";
  if (state === "keeps") return `Farm records you make here wait on this device until Tohyee can be reached. Other changes need a connection.${waiting}`;
  if (state === "storage_problem") return `This device can't keep records, so nothing here can be saved until you're back online.${waiting}`;
  return `This can't be saved until you're back online.${waiting}`;
}
