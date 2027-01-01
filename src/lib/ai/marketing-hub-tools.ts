import { boundedLimit, CURSOR, limitInput, pageByPosition } from "@/lib/ai/limits";
import { type AiTool, schema, type ToolContext } from "@/lib/ai/tools";
import { roleAtLeast } from "@/lib/auth/roles";
import { ForbiddenError, NotFoundError, ValidationError } from "@/lib/errors";
import { FOLLOWER_PLACES, GOAL_MEASURES, type GoalView, type Step } from "@/lib/marketing/goal-rules";
import { addSteps, changeStep, listGoals, readFollowers, saveGoal } from "@/lib/marketing/goals";
import { analyticsOn } from "@/lib/marketing/figures";
import { EVERY } from "@/lib/marketing/hub-rules";
import { listSubscriptions, saveSubscription, type Subscription } from "@/lib/marketing/subscriptions";
import type { OrgTx } from "@/lib/db/org-transaction";

/*
 * Goals, steps and subscriptions for a person's own AI (MKT30, MKT34). It can suggest and tidy; only
 * a person says how far along something is, ticks a step or finishes a goal.
 * Nobody's hours are here.
 */

function canChange(context: ToolContext) {
  if (!roleAtLeast(context.role, "bookkeeper")) throw new ForbiddenError("Changing Marketing is for bookkeepers and up, as in Tohyee.");
}
const TEXT = (maxLength: number, description: string) => ({ type: "string", maxLength, description });
const DAY = TEXT(10, "YYYY-MM-DD, or an empty string for none.");
const stepForAi = ({ id, goalId, words, nextUp, doneOn }: Step) => ({ stepId: id, goalId, words, nextUp, doneOn });
const goalForAi = ({ id, steps, next, percent, even, name, measure, measureKey, measureName, target, startFrom, now, unit, startsOn, dueOn, status, pace }: GoalView) => ({ goalId: id, name, measure, measureKey, measureName, target, startFrom, now, unit, startsOn, dueOn, status, pace, percentDone: percent, evenPaceToday: even, nextStep: next && stepForAi(next), steps: steps.slice(0, 50).map(stepForAi), stepsLeftOut: Math.max(0, steps.length - 50) });
const subscriptionForAi = ({ id, soon, ...one }: Subscription) => ({ subscriptionId: id, ...one, renewsInDays: soon });

async function goalById(tx: OrgTx, id: string) {
  const goal = (await listGoals(tx)).goals.find((each) => each.id === id);
  if (!goal) throw new NotFoundError("That goal wasn't found.");
  return goalForAi(goal);
}

const GOAL_FIELDS = {
  name: TEXT(120, "The goal in a few plain words."),
  target: TEXT(20, "The number to reach. Needed for every measure but steps."),
  dueOn: DAY,
  measureKey: TEXT(20, `followers: ${FOLLOWER_PLACES.join(" or ")}. contacted: a campaignId from list_marketing_campaigns, whose people are counted.`),
  unit: TEXT(30, "number: what it counts, e.g. orders."),
} as const;
const STEP_WORDS = TEXT(200, "One small thing to do, starting with a verb, that fits in one sitting.");

export const MARKETING_HUB_READ_TOOLS: AiTool[] = [
  {
    name: "list_marketing_goals",
    title: "Goals and their steps",
    description:
      "Marketing goals in the person's own order: what each counts (steps done, a number they update, this month's sales excluding GST, followers, or people contacted in a campaign), how far along it is (percentDone), where an even pace would be today (evenPaceToday), its steps, and status (on, later: parked, done). nextThree is what the person sees to do next. looseSteps belong to no goal. now is null when Tohyee can't tell. Talk about being behind kindly: it's \"a bit to go\".",
    level: "read",
    inputSchema: schema({ limit: limitInput(20, 50), cursor: CURSOR }),
    run: async (tx, args) => {
      const { goals, steps, next, today } = await listGoals(tx);
      const page = pageByPosition(goals, args.cursor, boundedLimit(args.limit, 20, 50));
      return { today, goals: page.rows.map(goalForAi), more: page.more, nextCursor: page.nextCursor, nextThree: next.slice(0, 3).map(stepForAi), looseSteps: steps.filter((step) => step.goalId === null).slice(0, 50).map(stepForAi) };
    },
  },
  {
    name: "list_marketing_subscriptions",
    title: "Subscriptions",
    description: "What the organisation pays for again and again, as listed in Marketing › Money: amount, how often, when it next renews, and whether the person means to keep it (keep, unsure, cancel). totals are for ones that haven't ended, by currency. Nothing here pays or cancels anything.",
    level: "read",
    inputSchema: schema({ limit: limitInput(50, 200), cursor: CURSOR }),
    run: async (tx, args) => {
      const { subscriptions, totals, today } = await listSubscriptions(tx);
      const page = pageByPosition(subscriptions, args.cursor, boundedLimit(args.limit, 50, 200));
      return { today, subscriptions: page.rows.map(subscriptionForAi), more: page.more, nextCursor: page.nextCursor, totals };
    },
  },
];

export const MARKETING_HUB_WRITE_TOOLS: AiTool[] = [
  {
    name: "create_marketing_goal",
    title: "Add a goal",
    description: "Adds a goal the person asked for or agreed to. Then give it a few small steps with add_marketing_steps. If one with the same name is there already, and isn't done, that one is returned and nothing is added.",
    level: "draft",
    inputSchema: schema({ ...GOAL_FIELDS, measure: { type: "string", enum: [...GOAL_MEASURES], description: "What it counts. steps when left out." }, later: { type: "boolean", description: "true: park it for later." } }, ["name"]),
    run: async (tx, args, context) => {
      canChange(context);
      const { later, ...fields } = args;
      const there = (await listGoals(tx)).goals.find((goal) => goal.status !== "done" && goal.name.toLowerCase() === String(args.name).trim().toLowerCase());
      if (there) return { goal: goalForAi(there), alreadyThere: true };
      const followers = args.measure === "followers" ? await readFollowers(tx.organisationId, await analyticsOn(tx)) : {};
      return { goal: await goalById(tx, await saveGoal(tx, null, { ...fields, status: later === true ? "later" : "on" }, { followers, ai: true })) };
    },
  },
  {
    name: "update_marketing_goal",
    title: "Change a goal",
    description: "Changes a goal (goalId from list_marketing_goals). Only the fields given change. What it counts can't change. Only the person says how far along it is, or finishes it.",
    level: "draft",
    inputSchema: schema({ goalId: { type: "string" }, ...GOAL_FIELDS, status: { type: "string", enum: ["on", "later"] } }, ["goalId"]),
    run: async (tx, args, context) => {
      canChange(context);
      const { goalId, ...fields } = args;
      return { goal: await goalById(tx, await saveGoal(tx, goalId, fields, { ai: true })) };
    },
  },
  {
    name: "add_marketing_steps",
    title: "Suggest steps",
    description: "Adds up to 20 steps, in the order to do them, to a goal (goalId) or to none. Keep each one small and clear. Read the goal's steps first. Ones with the same words still to do aren't added twice, so a retry is safe.",
    level: "draft",
    inputSchema: schema({ goalId: { type: "string" }, steps: { type: "array", minItems: 1, maxItems: 20, items: STEP_WORDS } }, ["steps"]),
    run: async (tx, args, context) => {
      canChange(context);
      return { steps: (await addSteps(tx, { goalId: args.goalId, steps: args.steps })).map(stepForAi) };
    },
  },
  {
    name: "update_marketing_step",
    title: "Change a step",
    description: "Changes a step that isn't done (stepId from list_marketing_goals): its words, its goal (an empty goalId for none), whether it's chosen to do next, or its place with move. Only the person ticks one off.",
    level: "draft",
    inputSchema: schema({ stepId: { type: "string" }, words: STEP_WORDS, goalId: { type: "string" }, nextUp: { type: "boolean" }, move: { type: "string", enum: ["up", "down"] } }, ["stepId"]),
    run: async (tx, args, context) => {
      canChange(context);
      const { stepId, ...fields } = args;
      return { step: stepForAi(await changeStep(tx, stepId, fields, true)) };
    },
  },
  {
    name: "add_marketing_subscription",
    title: "List a subscription",
    description: "Adds a subscription to Marketing › Money as unsure, for the person to decide whether to keep it. Use what the person told you or a bill or bank line shows, and never guess the amount. One with the same name that's still going is refused.",
    level: "draft",
    inputSchema: schema({ name: TEXT(120, "What it's called."), amount: TEXT(20, "Each payment, e.g. 22.00."), currencyCode: TEXT(3, "Like NZD. Left out: the organisation's own."), every: { type: "string", enum: [...EVERY] }, renewsOn: DAY, note: TEXT(500, "Why it's here, or what it's for.") }, ["name", "amount", "every"]),
    run: async (tx, args, context) => {
      canChange(context);
      if (args.verdict !== undefined) throw new ValidationError("The person decides whether to keep it.");
      return { added: subscriptionForAi(await saveSubscription(tx, null, { ...args, verdict: "unsure" })) };
    },
  },
];
