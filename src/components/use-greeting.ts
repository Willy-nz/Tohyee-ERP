"use client";

import { useSyncExternalStore } from "react";

// Read the viewer's clock, never the server's timezone. Recheck after a tab sleeps.
function subscribe(refresh: () => void) {
  const timer = window.setInterval(refresh, 30_000);
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("pageshow", refresh);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", refresh);
    window.removeEventListener("pageshow", refresh);
  };
}

export function greetingFor(displayName: string, hour: number) {
  const period = hour < 5 || hour >= 18 ? "evening" : hour < 12 ? "morning" : "afternoon";
  const name = displayName.trim().split(/\s+/)[0];
  return name && !name.includes("@") ? `Good ${period}, ${name}` : `Good ${period}`;
}

export function useGreeting(displayName: string, fallback: string) {
  const hour = useSyncExternalStore(subscribe, () => new Date().getHours(), () => -1);
  return hour === -1 ? fallback : greetingFor(displayName, hour);
}
