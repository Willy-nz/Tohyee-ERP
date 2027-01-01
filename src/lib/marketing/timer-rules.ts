/** The focus timer (MKT31), kept by the browser so it's right after the tab sleeps or reloads. Browser-safe. */

export const TIMER_MINUTES = [15, 25, 50] as const;
export type FocusTimer = {
  stepId: string;
  words: string;
  minutes: number;
  /** When it runs out; null while it's paused. */
  endsAt: number | null;
  /** What was left when it was paused. */
  leftMs: number;
};

export const startTimer = (step: { id: string; words: string }, minutes: number, now: number): FocusTimer => ({ stepId: step.id, words: step.words, minutes, endsAt: now + minutes * 60_000, leftMs: minutes * 60_000 });
export const timeLeft = (timer: FocusTimer, now: number) => Math.max(0, timer.endsAt === null ? timer.leftMs : timer.endsAt - now);
export const pauseTimer = (timer: FocusTimer, now: number): FocusTimer => ({ ...timer, leftMs: timeLeft(timer, now), endsAt: null });
export const resumeTimer = (timer: FocusTimer, now: number): FocusTimer => ({ ...timer, endsAt: now + timer.leftMs });

/** "24:05", never showing 0:00 while there's time left. */
export function clockWords(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** What the browser kept; anything unreadable is no timer. */
export function readTimer(kept: string | null): FocusTimer | null {
  try {
    const value = JSON.parse(kept ?? "null") as Partial<FocusTimer> | null;
    const ends = value?.endsAt;
    if (!value || typeof value.stepId !== "string" || typeof value.words !== "string" || !(TIMER_MINUTES as readonly unknown[]).includes(value.minutes)) return null;
    if (!(ends === null || Number.isFinite(ends)) || !Number.isFinite(value.leftMs)) return null;
    return { stepId: value.stepId, words: value.words, minutes: value.minutes!, endsAt: ends!, leftMs: value.leftMs! };
  } catch {
    return null;
  }
}
