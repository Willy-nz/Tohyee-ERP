"use client";

import { useSyncExternalStore } from "react";

/** The width below which the stylesheets switch to their phone layout. */
const PHONE = "(max-width: 700px)";

function subscribe(listener: () => void) {
  const media = window.matchMedia(PHONE);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

/** Whether the screen is phone-width now. For layouts a stylesheet can't make by itself; prefer CSS where it can. */
export function usePhone(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(PHONE).matches,
    () => false,
  );
}
