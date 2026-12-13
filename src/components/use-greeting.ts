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

const dateLabel = new Intl.DateTimeFormat("en-NZ", {
  weekday: "short", day: "numeric", month: "short", year: "numeric",
});

export function useLocalDateLabel() {
  return useSyncExternalStore(subscribe, () => dateLabel.format(new Date()), () => "");
}
