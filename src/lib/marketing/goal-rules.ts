import { monthEndOf, monthStartOf } from "@/lib/financial-year";
import { cmp, dec, divideTruncated, isNegative, mul, sub } from "@/lib/money/decimal";

/** Goals and the next few steps, worked out (MKT29, MKT30). Browser-safe. */

export const GOAL_MEASURES = ["steps", "number", "sales", "followers", "contacted"] as const;
export type GoalMeasure = (typeof GOAL_MEASURES)[number];
export const GOAL_MEASURE_WORDS: Record<GoalMeasure, string> = { steps: "Steps done", number: "A number I update", sales: "This month's sales", followers: "Followers", contacted: "People contacted" };
export const GOAL_STATUSES = ["on", "later", "done"] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];
/** Where Analytics loads a count of followers from. */
export const FOLLOWER_PLACES = ["instagram", "facebook"] as const;
export type FollowerPlace = (typeof FOLLOWER_PLACES)[number];
export const FOLLOWER_PLACE_WORDS: Record<FollowerPlace, string> = { instagram: "Instagram", facebook: "Facebook" };

export type Pace = "ahead" | "on" | "behind";
export const PACE_WORDS: Record<Pace, string> = { ahead: "Ahead of pace", on: "On pace", behind: "A bit to go" };
/** How far from an even pace still counts as on it, in hundredths of the whole. */
export const PACE_ROOM = 10;

export type Step = { id: string; goalId: string | null; words: string; nextUp: boolean; sort: number; doneOn: string | null };
export type Goal = {
  id: string;
  name: string;
  measure: GoalMeasure;
  /** followers: the place; contacted: the campaign whose people are counted. */
  measureKey: string | null;
  /** That campaign's name. */
  measureName: string | null;
  target: string | null;
  startFrom: string;
  /** Where it is now; null when Tohyee can't tell. */
  now: string | null;
  unit: string;
  startsOn: string;
  dueOn: string | null;
  status: GoalStatus;
  sort: number;
  version: number;
};
export type GoalProgress = { percent: number | null; even: number | null; pace: Pace | null };
export type GoalView = Goal & GoalProgress & { steps: Step[]; next: Step | null };

const daysFrom = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** How much of the time has gone, today included, in hundredths. */
export function evenPace(from: string, to: string, today: string): number {
  if (today < from) return 0;
  if (today >= to) return 100;
  return Math.floor(((daysFrom(from, today) + 1) * 100) / (daysFrom(from, to) + 1));
}

/** How far from `start` to `target`, in whole hundredths from 0 to 100; never rounded up, so 100 means there. */
export function percentOf(now: string, start: string, target: string): number {
  const whole = sub(dec(target), dec(start));
  const gone = sub(dec(now), dec(start));
  if (cmp(dec(now), dec(target)) >= 0) return 100;
  if (isNegative(gone) || cmp(whole, dec("0")) <= 0) return 0;
  return Number(divideTruncated(mul(gone, dec("100")), whole, 0).units);
}

/** A goal's progress. Sales are always this month's, so their pace is the month's. */
export function goalProgress(goal: Pick<Goal, "measure" | "target" | "startFrom" | "now" | "startsOn" | "dueOn">, steps: ReadonlyArray<Pick<Step, "doneOn">>, today: string): GoalProgress {
  const percent = goal.measure === "steps"
    ? steps.length ? Math.floor((steps.filter((step) => step.doneOn).length * 100) / steps.length) : null
    : goal.now === null || goal.target === null ? null : percentOf(goal.now, goal.startFrom, goal.target);
  const even = goal.measure === "sales" ? evenPace(monthStartOf(today), monthEndOf(today), today) : goal.dueOn ? evenPace(goal.startsOn, goal.dueOn, today) : null;
  if (percent === null || even === null) return { percent, even, pace: null };
  return { percent, even, pace: percent >= 100 || percent >= even + PACE_ROOM ? "ahead" : percent <= even - PACE_ROOM ? "behind" : "on" };
}

const inOrder = (a: Step, b: Step) => a.sort - b.sort || Number(a.id) - Number(b.id);
/** A goal's steps as they're done: chosen ones first. */
const toDo = (steps: readonly Step[]) => steps.filter((step) => !step.doneOn).sort((a, b) => Number(b.nextUp) - Number(a.nextUp) || inOrder(a, b));

export function viewGoal(goal: Goal, allSteps: readonly Step[], today: string): GoalView {
  const steps = allSteps.filter((step) => step.goalId === goal.id).sort(inOrder);
  return { ...goal, ...goalProgress(goal, steps, today), steps, next: toDo(steps)[0] ?? null };
}

/**
 * What to do next, in order (MKT30): chosen steps, then the next step of each
 * goal that's on, then the rest. A goal for later or done keeps its steps out.
 * `notNow` are put last for today, so the next one takes the place.
 */
export function nextSteps(goals: ReadonlyArray<Pick<Goal, "id" | "status" | "sort">>, steps: readonly Step[], notNow: ReadonlySet<string> = new Set()): Step[] {
  const on = goals.filter((goal) => goal.status === "on").sort((a, b) => a.sort - b.sort || Number(a.id) - Number(b.id));
  const open = steps.filter((step) => !step.doneOn && (step.goalId === null || on.some((goal) => goal.id === step.goalId)));
  const each = on.map((goal) => toDo(open.filter((step) => step.goalId === goal.id)));
  const ordered = [...open.filter((step) => step.nextUp).sort(inOrder), ...each.flatMap((list) => list.slice(0, 1)), ...toDo(open.filter((step) => step.goalId === null)), ...each.flat()];
  const unique = [...new Map(ordered.map((step) => [step.id, step])).values()];
  return [...unique.filter((step) => !notNow.has(step.id)), ...unique.filter((step) => notNow.has(step.id))];
}

/** The steps put off today, as the browser keeps them; another day's are forgotten. */
export function readNotNow(kept: string | null, today: string): string[] {
  try {
    const value = JSON.parse(kept ?? "null") as { day?: unknown; ids?: unknown } | null;
    return value?.day === today && Array.isArray(value.ids) ? value.ids.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** When a goal's time is up, in a few words. */
export function dueWords(dueOn: string, today: string): string {
  const days = daysFrom(today, dueOn);
  return days < 0 ? "Its day has gone" : days === 0 ? "Today" : days === 1 ? "1 day left" : days < 15 ? `${days} days left` : `${Math.round(days / 7)} weeks left`;
}

