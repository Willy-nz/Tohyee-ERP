import type { Ad } from "@/lib/marketing/ads";

/** What to do next with the ads (MKT16). Each ad is in one list at most. Browser-safe. */
export type NextAds = { check: Ad[]; putUp: Ad[]; finish: Ad[] };

/** `check`: from an AI, waiting on a person. `putUp`: ready, and today's its day. `finish`: not ready, and its day is within a week or has gone. */
export function nextAds(ads: Ad[], today: string): NextAds {
  const week = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
  const check = ads.filter((ad) => ad.toCheck);
  return {
    check,
    putUp: ads.filter((ad) => ad.stage === "ready" && ad.plannedOn === today),
    finish: ads.filter((ad) => !ad.toCheck && ad.stage !== "ready" && ad.plannedOn !== null && ad.plannedOn <= week),
  };
}
