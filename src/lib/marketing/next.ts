import type { Ad } from "@/lib/marketing/ads";
import { isLoose, type PlanItem, shiftDays } from "@/lib/marketing/plan";

/** What to do next with the ads (MKT16). Each ad is in one list at most. Browser-safe. */
export type NextAds = { check: Ad[]; putUp: Ad[]; finish: Ad[] };

/** `check`: from an AI, waiting on a person. `putUp`: ready, and today's its day. `finish`: not ready, and its day is within a week or has gone. */
export function nextAds(ads: Ad[], today: string): NextAds {
  const week = shiftDays(today, 7);
  const check = ads.filter((ad) => ad.toCheck);
  return {
    check,
    putUp: ads.filter((ad) => ad.stage === "ready" && ad.plannedOn === today),
    finish: ads.filter((ad) => !ad.toCheck && ad.stage !== "ready" && ad.plannedOn !== null && ad.plannedOn <= week),
  };
}

export type NextPlan = Record<"putUp" | "check" | "finish" | "coming" | "loose", PlanItem[]>;

/**
 * The same for posts and ads together (MKT21), then what's `coming` and what's
 * `loose` (being made, no day). Each is in one list at most. A post stays to put
 * up after its day, until it's marked posted; an ad has no such mark.
 */
export function nextPlan(items: PlanItem[], today: string): NextPlan {
  const week = shiftDays(today, 7);
  const next: NextPlan = { putUp: [], check: [], finish: [], coming: [], loose: [] };
  const inOrder = [...items].sort((a, b) => (a.day ?? "9999").localeCompare(b.day ?? "9999"));
  for (const item of inOrder) {
    const { mark, day } = item;
    const ready = mark === "ready" || mark === "scheduled";
    if (mark === "posted") continue;
    if (mark === "check") next.check.push(item);
    else if (ready && day !== null && (day === today || (day < today && item.kind !== "ad"))) next.putUp.push(item);
    else if (!ready && day !== null && day <= week) next.finish.push(item);
    else if (day !== null && day > today) next.coming.push(item);
    else if (!ready && isLoose(item)) next.loose.push(item);
  }
  // Today's first, then what was missed, latest first.
  next.putUp.sort((a, b) => b.day!.localeCompare(a.day!));
  return next;
}
