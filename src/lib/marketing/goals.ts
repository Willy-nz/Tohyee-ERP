import { listTables, queryAnalytics } from "@/lib/analytics/engine";
import { writeAuditEvent } from "@/lib/audit";
import { getCampaign } from "@/lib/crm/campaigns";
import { parseIsoDate, parseOptionalIsoDate, todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { analyticsOn } from "@/lib/marketing/figures";
import { FOLLOWER_PLACE_WORDS, FOLLOWER_PLACES, type FollowerPlace, type Goal, GOAL_MEASURES, GOAL_STATUSES, type GoalMeasure, type GoalView, nextSteps, type Step, viewGoal } from "@/lib/marketing/goal-rules";
import { salesSoFar } from "@/lib/marketing/money";
import { cmp, dec, parseDecimalInput } from "@/lib/money/decimal";
import { requireAccounting } from "@/lib/organisations/accounting-switch";
import { requireMarketing } from "@/lib/organisations/marketing-switch";
import { optionalBoolean, optionalId, optionalString, requireArray, requireId, requireOneOf, requireString } from "@/lib/validation";

/** Goals and their steps (MKT29, MKT30). */

export type Followers = Partial<Record<FollowerPlace, string>>;
export type GoalsPage = { goals: GoalView[]; steps: Step[]; next: Step[]; today: string };
/** Read in the transaction; followers are added afterwards, from Analytics. */
export type GoalsRead = { goals: Goal[]; steps: Step[]; today: string; analytics: boolean };

const GOAL_SELECT = `select g.id::text, g.name, g.measure, g.measure_key as "measureKey", case when g.measure = 'contacted' then c.name end as "measureName", g.target::text, g.start_from::text as "startFrom", g.reached::text as now,
    g.unit, g.starts_on::text as "startsOn", g.due_on::text as "dueOn", g.status, g.sort, g.version
  from marketing_goals g left join crm_campaigns c on g.measure = 'contacted' and c.id::text = g.measure_key`;
const STEP_SELECT = `select s.id::text, s.goal_id::text as "goalId", s.words, s.next_up as "nextUp", s.sort, s.done_on::text as "doneOn" from marketing_steps s`;

/**
 * How many of a CRM campaign's people have been contacted: marked sent or
 * responded there, or with a call, a meeting or an Instagram or Facebook message
 * to them since they were added. A note isn't contact. Only the count leaves here.
 */
async function contactedIn(tx: OrgTx, campaignId: string): Promise<string | null> {
  if (!(await tx.query("select 1 from crm_campaigns where id::text = $1", [campaignId])).rowCount) return null;
  return (
    await tx.query<{ n: string }>(
      `select count(*)::text as n from crm_campaign_members m where m.campaign_id::text = $1 and (m.status in ('sent', 'responded')
         or exists (select 1 from crm_activities a where a.kind in ('call', 'meeting') and a.happened_at >= m.added_at and (a.person_id = m.person_id or a.lead_id = m.lead_id))
         or exists (select 1 from social_conversations s join social_messages x on x.conversation_id = s.id
                     where x.from_business and x.sent_at >= m.added_at and (s.crm_person_id = m.person_id or s.crm_lead_id = m.lead_id)))`,
      [campaignId],
    )
  ).rows[0].n;
}

export async function readGoals(tx: OrgTx, today = todayIsoDate()): Promise<GoalsRead> {
  await requireMarketing(tx);
  const goals = (await tx.query<Goal>(`${GOAL_SELECT} order by g.sort, g.id`)).rows;
  // Done steps stay with their goal; loose ones only while they're still to do.
  const steps = (await tx.query<Step>(`${STEP_SELECT} where s.goal_id is not null or s.done_on is null order by s.sort, s.id`)).rows;
  let sales: string | null | undefined;
  for (const goal of goals) {
    if (goal.measure === "sales") goal.now = sales === undefined ? (sales = await salesSoFar(tx, today)) : sales;
    else if (goal.measure === "contacted") goal.now = await contactedIn(tx, goal.measureKey!);
    else if (goal.measure === "followers") goal.now = null;
  }
  return { goals, steps, today, analytics: await analyticsOn(tx) };
}

const FOLLOWER_TABLES: Record<FollowerPlace, string> = { instagram: "meta_instagram_followers", facebook: "meta_facebook_daily" };
/** The latest count Analytics has loaded for each place; one that isn't connected is left out. */
export async function readFollowers(organisationId: string, on: boolean): Promise<Followers> {
  const found: Followers = {};
  if (!on) return found;
  const tables = await listTables(organisationId);
  for (const place of FOLLOWER_PLACES) {
    if (!tables.has(FOLLOWER_TABLES[place])) continue;
    const row = (await queryAnalytics(organisationId, `select followers::varchar as n from ${FOLLOWER_TABLES[place]} where followers is not null order by "date" desc limit 1`))[0];
    if (row?.n != null) found[place] = String(row.n);
  }
  return found;
}

export function finishGoals({ goals, steps, today }: GoalsRead, followers: Followers): GoalsPage {
  const views = goals.map((goal) => viewGoal(goal.measure === "followers" ? { ...goal, now: followers[goal.measureKey as FollowerPlace] ?? null } : goal, steps, today));
  return { goals: views, steps, next: nextSteps(goals, steps), today };
}

/** All of it at once, for an AI's tools. */
export async function listGoals(tx: OrgTx): Promise<GoalsPage> {
  const read = await readGoals(tx);
  return finishGoals(read, read.goals.some((goal) => goal.measure === "followers") ? await readFollowers(tx.organisationId, read.analytics) : {});
}

async function goalRow(tx: OrgTx, idInput: unknown): Promise<Goal> {
  await requireMarketing(tx);
  const goal = (await tx.query<Goal>(`${GOAL_SELECT} where g.id = $1`, [requireId(idInput, "goalId")])).rows[0];
  if (!goal) throw new NotFoundError("That goal wasn't found.");
  return goal;
}

const CHANGED = "Someone changed this since you opened it. Open it again to see their changes.";
const amount = (raw: unknown, label: string, allowZero = true) => {
  const value = parseDecimalInput(raw, label, { maxScale: 2, allowZero });
  if (cmp(dec(value), dec("100000000000")) >= 0) throw new ValidationError(`${label} is too big.`);
  return value;
};

/**
 * Adds a goal (no id) or changes what's sent. `followers`: what Analytics has
 * now, where a new followers goal starts from. An AI can't say a goal is done,
 * or how far along it is.
 */
export async function saveGoal(tx: OrgTx, idInput: unknown, input: Record<string, unknown>, options: { followers?: Followers; ai?: boolean } = {}): Promise<string> {
  await requireMarketing(tx);
  // One at a time, so two added together don't share a place in the order.
  await tx.query("lock table marketing_goals in share row exclusive mode");
  const now = idInput === null ? null : await goalRow(tx, idInput);
  if (now && input.version !== undefined && input.version !== now.version) throw new ConflictError(CHANGED);
  if (options.ai && now?.status === "done") throw new ValidationError("A person finished that goal, so it's left as it is.");
  if (options.ai && (input.status === "done" || input.reached !== undefined || input.startFrom !== undefined)) throw new ValidationError("A person says how far along a goal is, and when it's done.");
  const name = now && input.name === undefined ? now.name : requireString(input.name, "The goal", { maxLength: 120 });
  const measure: GoalMeasure = now?.measure ?? requireOneOf(input.measure ?? "steps", "measure", GOAL_MEASURES);
  if (now && input.measure !== undefined && input.measure !== now.measure) throw new ValidationError("What a goal counts can't be changed. Add a new goal instead.");
  let key = now?.measureKey ?? null;
  if (measure === "contacted" && (!now || input.measureKey !== undefined)) key = (await getCampaign(tx, input.measureKey)).id;
  if (measure === "followers" && !now) key = requireOneOf(input.measureKey ?? "instagram", "measureKey", FOLLOWER_PLACES);
  if (measure === "sales" && !now) await requireAccounting(tx);
  const target = measure === "steps" ? null : now && input.target === undefined ? now.target : amount(input.target, "The target", false);
  let startFrom = now?.startFrom ?? "0";
  if (measure === "number" && input.startFrom !== undefined) startFrom = amount(input.startFrom, "Where it starts");
  if (measure === "followers" && !now) {
    const count = options.followers?.[key as FollowerPlace];
    if (count === undefined) throw new ValidationError(`Analytics hasn't loaded how many followers ${FOLLOWER_PLACE_WORDS[key as FollowerPlace]} has yet.`);
    startFrom = count;
  }
  if (target !== null && cmp(dec(target), dec(startFrom)) <= 0) throw new ValidationError(`The target has to be more than where it starts, ${startFrom}.`);
  // `reached` is only kept for a number; the others are worked out each time.
  const reached = measure !== "number" ? "0" : input.reached !== undefined ? amount(input.reached, "The number so far") : now ? now.now! : startFrom;
  const unit = measure !== "number" ? "" : input.unit === undefined ? (now?.unit ?? "") : (optionalString(input.unit, "What it counts", { maxLength: 30 }) ?? "");
  const startsOn = now && input.startsOn === undefined ? now.startsOn : input.startsOn ? parseIsoDate(input.startsOn, "The start") : todayIsoDate();
  const dueOn = now && input.dueOn === undefined ? now.dueOn : parseOptionalIsoDate(input.dueOn, "The day it's for");
  if (dueOn && dueOn < startsOn) throw new ValidationError("The day it's for can't be before it starts.");
  const status = input.status === undefined ? (now?.status ?? "on") : requireOneOf(input.status, "status", GOAL_STATUSES);
  const values = [name, key, target, startFrom, reached, unit, startsOn, dueOn, status];
  const saved = now
    ? await tx.query<{ id: string }>(
        `update marketing_goals set name = $1, measure_key = $2, target = $3, start_from = $4, reached = $5, unit = $6, starts_on = $7, due_on = $8, status = $9, version = version + 1, updated_at = now() where id = $10 returning id::text`,
        [...values, now.id],
      )
    : await tx.query<{ id: string }>(
        `insert into marketing_goals (name, measure_key, target, start_from, reached, unit, starts_on, due_on, status, measure, created_by_email, sort)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, (select coalesce(max(sort), 0) + 1 from marketing_goals)) returning id::text`,
        [...values, measure, tx.actor.email],
      );
  await writeAuditEvent(tx, { eventType: now ? "marketing.goal_changed" : "marketing.goal_added", entityType: "marketing_goal", entityId: saved.rows[0].id, details: { name, measure, measureKey: key, target, startFrom, reached, unit, startsOn, dueOn, status } });
  return saved.rows[0].id;
}

/** Trades places with the one above or below it in the same list: only those two change. */
async function trade(tx: OrgTx, table: "marketing_goals" | "marketing_steps", ids: string[], id: string, move: unknown): Promise<void> {
  const other = ids[ids.indexOf(id) + (requireOneOf(move, "move", ["up", "down"] as const) === "up" ? -1 : 1)];
  if (other) await tx.query(`update ${table} t set sort = o.sort from ${table} o where (t.id = $1 and o.id = $2) or (t.id = $2 and o.id = $1)`, [id, other]);
}

export async function moveGoal(tx: OrgTx, idInput: unknown, move: unknown): Promise<void> {
  await tx.query("lock table marketing_goals in share row exclusive mode");
  const goal = await goalRow(tx, idInput);
  const ids = (await tx.query<{ id: string }>("select g.id::text from marketing_goals g where g.status = $1 order by g.sort, g.id", [goal.status])).rows.map((row) => row.id);
  await trade(tx, "marketing_goals", ids, goal.id, move);
}

export async function removeGoal(tx: OrgTx, idInput: unknown): Promise<void> {
  const goal = await goalRow(tx, idInput);
  await tx.query("delete from marketing_goals where id = $1", [goal.id]);
  await writeAuditEvent(tx, { eventType: "marketing.goal_removed", entityType: "marketing_goal", entityId: goal.id, details: { name: goal.name } });
}

// Steps ------------------------------------------------------------------------------------------

async function stepRow(tx: OrgTx, idInput: unknown): Promise<Step> {
  await requireMarketing(tx);
  const step = (await tx.query<Step>(`${STEP_SELECT} where s.id = $1 for update of s`, [requireId(idInput, "stepId")])).rows[0];
  if (!step) throw new NotFoundError("That step wasn't found.");
  return step;
}

/** Adds steps after the ones there. The same words still to do in the same goal aren't added twice. */
export async function addSteps(tx: OrgTx, input: { goalId?: unknown; steps: unknown; nextUp?: unknown }, most = 20): Promise<Step[]> {
  await requireMarketing(tx);
  const list = requireArray(input.steps, "steps", most).map((words) => requireString(words, "The step", { maxLength: 200 }));
  if (!list.length) throw new ValidationError("Give at least one step.");
  const goalId = optionalId(input.goalId, "goalId");
  if (goalId) await goalRow(tx, goalId);
  const nextUp = optionalBoolean(input.nextUp, "nextUp") ?? false;
  await tx.query("lock table marketing_steps in share row exclusive mode");
  const steps: Step[] = [];
  for (const words of list) {
    const there = (await tx.query<Step>(`${STEP_SELECT} where goal_id is not distinct from $1::bigint and lower(words) = lower($2) and done_on is null`, [goalId, words])).rows[0];
    if (there) {
      steps.push(there);
      continue;
    }
    const made = await tx.query<{ id: string }>("insert into marketing_steps (goal_id, words, next_up, sort, created_by_email) values ($1, $2, $3, (select coalesce(max(sort), 0) + 1 from marketing_steps), $4) returning id::text", [goalId, words, nextUp, tx.actor.email]);
    await writeAuditEvent(tx, { eventType: "marketing.step_added", entityType: "marketing_step", entityId: made.rows[0].id, details: { goalId, words, nextUp } });
    steps.push(await stepRow(tx, made.rows[0].id));
  }
  return steps;
}

/** Changes what's sent. `done` ticks it with today's date or takes the tick off, which an AI can't do. */
export async function changeStep(tx: OrgTx, idInput: unknown, input: Record<string, unknown>, ai = false): Promise<Step> {
  const now = await stepRow(tx, idInput);
  if (input.move !== undefined) {
    await tx.query("lock table marketing_steps in share row exclusive mode");
    const ids = (await tx.query<{ id: string }>("select s.id::text from marketing_steps s where s.goal_id is not distinct from $1::bigint and s.done_on is null order by s.sort, s.id", [now.goalId])).rows.map((row) => row.id);
    await trade(tx, "marketing_steps", ids, now.id, input.move);
    return stepRow(tx, now.id);
  }
  if (ai && input.done !== undefined) throw new ValidationError("Only a person ticks a step off.");
  if (ai && now.doneOn) throw new ValidationError("That step is done, so it's left as it is.");
  const words = input.words === undefined ? now.words : requireString(input.words, "The step", { maxLength: 200 });
  const goalId = input.goalId === undefined ? now.goalId : optionalId(input.goalId, "goalId");
  if (goalId && goalId !== now.goalId) await goalRow(tx, goalId);
  const done = input.done === undefined ? now.doneOn !== null : (optionalBoolean(input.done, "done") ?? false);
  const doneOn = done ? (now.doneOn ?? todayIsoDate()) : null;
  const nextUp = input.nextUp === undefined ? now.nextUp : (optionalBoolean(input.nextUp, "nextUp") ?? false);
  await tx.query("update marketing_steps set words = $2, goal_id = $3, done_on = $4, next_up = $5, updated_at = now() where id = $1", [now.id, words, goalId, doneOn, nextUp]);
  await writeAuditEvent(tx, { eventType: done && !now.doneOn ? "marketing.step_done" : "marketing.step_changed", entityType: "marketing_step", entityId: now.id, details: { words, goalId, doneOn, nextUp } });
  return stepRow(tx, now.id);
}

export async function removeStep(tx: OrgTx, idInput: unknown): Promise<void> {
  const step = await stepRow(tx, idInput);
  await tx.query("delete from marketing_steps where id = $1", [step.id]);
  await writeAuditEvent(tx, { eventType: "marketing.step_removed", entityType: "marketing_step", entityId: step.id, details: { words: step.words } });
}
