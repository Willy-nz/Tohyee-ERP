"use client";

import { ArrowDown, ArrowUp, Check, Pin } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { AmountInput } from "@/components/amount-input";
import { useConfirm } from "@/components/confirm-dialog";
import { useApiData } from "@/components/hooks";
import { MoreMenu } from "@/components/more-menu";
import { Button, Card, Empty, Field, FormError, Notice, PageHeader, RefreshProblem } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { formatMoney, formatQuantity, todayInBrowser } from "@/lib/format";
import { dueWords, FOLLOWER_PLACE_WORDS, FOLLOWER_PLACES, type FollowerPlace, GOAL_MEASURE_WORDS, GOAL_MEASURES, type GoalMeasure, type GoalView, PACE_WORDS, type Step } from "@/lib/marketing/goal-rules";
import type { GoalsPage } from "@/lib/marketing/goals";
import { useCampaigns } from "./shared";
import styles from "./hub.module.css";

/** "3 of 8 steps", "650 of 1,000 followers". */
function countWords(goal: GoalView): string {
  if (goal.measure === "steps") return goal.steps.length ? `${goal.steps.filter((step) => step.doneOn).length} of ${goal.steps.length} steps` : "No steps yet";
  if (goal.now === null) return goal.measure === "followers" ? "Not loaded in Analytics" : goal.measure === "sales" ? "Accounting is off" : "That campaign is gone";
  const show = (value: string) => (goal.measure === "sales" ? `$${formatMoney(value, 0)}` : formatQuantity(value));
  const unit = goal.measure === "followers" ? `${FOLLOWER_PLACE_WORDS[goal.measureKey as FollowerPlace]} followers` : goal.measure === "contacted" ? `contacted in ${goal.measureName}` : goal.measure === "sales" ? "this month" : goal.unit;
  return `${show(goal.now)} of ${show(goal.target!)} ${unit}`.trim();
}

/** How far along, with a mark where an even pace would be today (MKT29). */
export function GoalBar({ goal, today }: { goal: GoalView; today: string }) {
  return (
    <div className={styles.progress}>
      <div className={styles.bar} role="progressbar" aria-label={goal.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={goal.percent ?? 0}>
        <span style={{ width: `${goal.percent ?? 0}%` }} />
        {goal.even !== null && goal.percent !== null ? <i style={{ left: `${goal.even}%` }} title="An even pace, today" /> : null}
      </div>
      <div className={styles.split}>
        <span>{goal.percent !== null ? <strong>{goal.percent}%</strong> : null} {countWords(goal)}</span>
        <span>{[goal.pace && goal.percent! < 100 ? PACE_WORDS[goal.pace] : goal.percent === 100 ? "Reached" : null, goal.measure !== "sales" && goal.dueOn && goal.percent !== 100 ? dueWords(goal.dueOn, today) : null].filter(Boolean).join(" · ")}</span>
      </div>
    </div>
  );
}

/** The goals that are on, for home. */
export function GoalCards({ page }: { page: GoalsPage }) {
  const { can } = useWorkspace();
  const on = page.goals.filter((goal) => goal.status === "on");
  if (!on.length) return can("bookkeeper") ? <Card title="Goals" href="/marketing/goals"><Link href="/marketing/goals">Add a goal</Link></Card> : null;
  return (
    <Card title="Goals" href="/marketing/goals">
      <div className={styles.goals}>
        {on.map((goal) => (
          <div key={goal.id} className={styles.goal}>
            <h3><Link href={`/marketing/goals#goal-${goal.id}`}>{goal.name}</Link></h3>
            <GoalBar goal={goal} today={page.today} />
            {goal.next ? <p><span className={styles.quiet}>Next</span> {goal.next.words}</p> : null}
          </div>
        ))}
      </div>
    </Card>
  );
}

type Send = (method: "POST" | "PATCH" | "DELETE", where: string, body?: Record<string, unknown>) => Promise<boolean>;

/** Marketing › Goals: add, change, reorder, park and finish them, and their steps. */
export function GoalsScreen({ organisationId }: { organisationId: string }) {
  const { can } = useWorkspace();
  const edit = can("bookkeeper");
  const goals = useApiData<GoalsPage>("/api/marketing/goals", { organisationId });
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send: Send = async (method, where, body = {}) => {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/marketing/${where}`, method === "DELETE" ? { method, query: { organisationId } } : { method, body: { organisationId, ...body } });
      goals.reload();
      return true;
    } catch (caught) {
      setError(errorMessage(caught));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const page = goals.data;
  const loose = page?.steps.filter((step) => step.goalId === null) ?? [];
  const lists = page ? (["on", "later", "done"] as const).map((status) => ({ status, list: page.goals.filter((goal) => goal.status === status) })) : [];
  return (
    <>
      <PageHeader title="Goals" actions={edit ? <Button onClick={() => setAdding(true)} disabled={adding}>New goal</Button> : null} />
      <FormError error={error} />
      {goals.error ? <Notice tone="error">{goals.error}</Notice> : !page ? <p role="status">Loading…</p> : null}
      <RefreshProblem problem={goals.refreshError} loadedAt={goals.loadedAt} onRetry={goals.reload} />
      {adding ? <Card title="New goal"><GoalForm organisationId={organisationId} goal={null} busy={busy} onCancel={() => setAdding(false)} onSave={async (body) => { if (await send("POST", "goals", body)) setAdding(false); }} /></Card> : null}
      {page && !page.goals.length && !adding ? <Empty picture="marketing">No goals yet.</Empty> : null}
      {lists.map(({ status, list }) => {
        if (!list.length) return null;
        const cards = list.map((goal, at) => <GoalEditor key={goal.id} organisationId={organisationId} goal={goal} today={page!.today} busy={busy} edit={edit} first={at === 0} last={at === list.length - 1} send={send} />);
        return status === "on" ? <div key={status} className={styles.page}>{cards}</div> : <details key={status} className={styles.parked}><summary>{status === "later" ? "For later" : "Finished"} ({list.length})</summary><div className={styles.page}>{cards}</div></details>;
      })}
      {page && (loose.length || page.goals.length) ? <Card title="Other steps"><StepList steps={loose} goalId={null} busy={busy} edit={edit} send={send} /></Card> : null}
    </>
  );
}

function GoalEditor({ organisationId, goal, today, busy, edit, first, last, send }: { organisationId: string; goal: GoalView; today: string; busy: boolean; edit: boolean; first: boolean; last: boolean; send: Send }) {
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);
  const [reached, setReached] = useState<string | null>(null);
  const where = `goals/${goal.id}`;
  const change = (body: Record<string, unknown>) => send("PATCH", where, { version: goal.version, ...body });
  const remove = async () => {
    if (await confirm("The goal and its steps will be removed for good.", { title: `Remove ${goal.name}?`, confirmLabel: "Remove", danger: true })) await send("DELETE", where);
  };
  return (
    <div id={`goal-${goal.id}`} className={styles.anchor}>
      <Card title={goal.name} actions={edit ? (
        <>
          {goal.status === "on" ? <Button size="small" variant="secondary" disabled={busy} onClick={() => void change({ status: "done" })}>Finish</Button> : <Button size="small" variant="secondary" disabled={busy} onClick={() => void change({ status: "on" })}>Bring back</Button>}
          <MoreMenu label={`More for ${goal.name}`} items={[
            { label: "Change", onSelect: () => setEditing(true) },
            ...(first ? [] : [{ label: "Move up", onSelect: () => void send("PATCH", where, { move: "up" }) }]),
            ...(last ? [] : [{ label: "Move down", onSelect: () => void send("PATCH", where, { move: "down" }) }]),
            ...(goal.status === "on" ? [{ label: "Park for later", onSelect: () => void change({ status: "later" }) }] : []),
            { label: "Remove", danger: true, onSelect: () => void remove() },
          ]} />
        </>
      ) : null}>
        {editing ? <GoalForm organisationId={organisationId} goal={goal} busy={busy} onCancel={() => setEditing(false)} onSave={async (body) => { if (await change(body)) setEditing(false); }} /> : <GoalBar goal={goal} today={today} />}
        {edit && !editing && goal.measure === "number" && goal.status === "on" ? (
          reached === null ? <div><Button size="small" variant="secondary" onClick={() => setReached(goal.now ?? "0")}>Update the number</Button></div> : (
            <form className={styles.line} onSubmit={(event) => { event.preventDefault(); void change({ reached }).then((saved) => { if (saved) setReached(null); }); }}>
              <Field label="So far"><AmountInput value={reached} onChange={setReached} negative={false} required /></Field>
              <Button type="submit" disabled={busy}>Save</Button>
              <Button variant="secondary" onClick={() => setReached(null)}>Cancel</Button>
            </form>
          )
        ) : null}
        <StepList steps={goal.steps} goalId={goal.id} busy={busy} edit={edit} send={send} />
      </Card>
    </div>
  );
}

function StepList({ steps, goalId, busy, edit, send }: { steps: Step[]; goalId: string | null; busy: boolean; edit: boolean; send: Send }) {
  const confirm = useConfirm();
  const [words, setWords] = useState("");
  const [ticked, setTicked] = useState<Step | null>(null);
  const open = steps.filter((step) => !step.doneOn);
  const done = steps.filter((step) => step.doneOn);
  async function add(event: FormEvent) {
    event.preventDefault();
    if (words.trim() && (await send("POST", "steps", { goalId, words }))) setWords("");
  }
  async function tick(step: Step, done: boolean) {
    if (await send("PATCH", `steps/${step.id}`, { done })) setTicked(done ? step : null);
  }
  async function remove(step: Step) {
    if (await confirm(`Remove "${step.words}"?`, { title: "Remove this step", confirmLabel: "Remove", danger: true })) await send("DELETE", `steps/${step.id}`);
  }
  const row = (step: Step, at: number) => (
    <li key={step.id}>
      {edit ? <button type="button" className={styles.tick} disabled={busy} aria-pressed={step.doneOn !== null} aria-label={step.doneOn ? `Not done: ${step.words}` : `Done: ${step.words}`} title={step.doneOn ? "Not done" : "Done"} onClick={() => void tick(step, !step.doneOn)}><Check size={18} aria-hidden="true" /></button> : null}
      <span className={step.doneOn ? styles.finished : styles.stepText}>{step.words}</span>
      {edit && !step.doneOn ? (
        <>
          <button type="button" className={styles.icon} disabled={busy} aria-pressed={step.nextUp} aria-label={`Do next: ${step.words}`} title="Do next" onClick={() => void send("PATCH", `steps/${step.id}`, { nextUp: !step.nextUp })}><Pin size={16} aria-hidden="true" /></button>
          <button type="button" className={styles.icon} disabled={busy || at === 0} aria-label={`Move up: ${step.words}`} title="Move up" onClick={() => void send("PATCH", `steps/${step.id}`, { move: "up" })}><ArrowUp size={16} aria-hidden="true" /></button>
          <button type="button" className={styles.icon} disabled={busy || at === open.length - 1} aria-label={`Move down: ${step.words}`} title="Move down" onClick={() => void send("PATCH", `steps/${step.id}`, { move: "down" })}><ArrowDown size={16} aria-hidden="true" /></button>
        </>
      ) : null}
      {edit ? <button type="button" className={styles.icon} disabled={busy} aria-label={`Remove: ${step.words}`} title="Remove" onClick={() => void remove(step)}>×</button> : null}
    </li>
  );
  return (
    <>
      {open.length ? <ol className={styles.stepList}>{open.map(row)}</ol> : null}
      {ticked ? <p role="status" className={styles.line}>Done: {ticked.words} <Button size="small" variant="secondary" disabled={busy} onClick={() => void tick(ticked, false)}>Undo</Button></p> : null}
      {edit ? (
        <form className={styles.addStep} onSubmit={(event) => void add(event)}>
          <input aria-label="Add a step" placeholder="Add a step" maxLength={200} value={words} onChange={(event) => setWords(event.target.value)} />
          <Button type="submit" variant="secondary" disabled={busy || !words.trim()}>Add</Button>
        </form>
      ) : null}
      {done.length ? <details className={styles.more}><summary>Done ({done.length})</summary><ol className={styles.stepList}>{done.map(row)}</ol></details> : null}
    </>
  );
}

function GoalForm({ organisationId, goal, busy, onSave, onCancel }: { organisationId: string; goal: GoalView | null; busy: boolean; onSave: (body: Record<string, unknown>) => Promise<void>; onCancel: () => void }) {
  const campaigns = useCampaigns(organisationId).data?.campaigns ?? [];
  const [name, setName] = useState(goal?.name ?? "");
  const [measure, setMeasure] = useState<GoalMeasure>(goal?.measure ?? "steps");
  const [target, setTarget] = useState(goal?.target ?? "");
  const [startFrom, setStartFrom] = useState(goal?.startFrom ?? "0");
  const [unit, setUnit] = useState(goal?.unit ?? "");
  const [place, setPlace] = useState<FollowerPlace>("instagram");
  const [campaignId, setCampaignId] = useState(goal?.measure === "contacted" ? (goal.measureKey ?? "") : "");
  const [dueOn, setDueOn] = useState(goal?.dueOn ?? "");
  function save(event: FormEvent) {
    event.preventDefault();
    void onSave({
      name,
      dueOn: measure === "sales" ? null : dueOn || null,
      ...(goal ? {} : { measure }),
      ...(measure === "steps" ? {} : { target }),
      ...(measure === "number" ? { startFrom, unit } : {}),
      ...(measure === "followers" && !goal ? { measureKey: place } : {}),
      ...(measure === "contacted" ? { measureKey: campaignId } : {}),
    });
  }
  return (
    <form className={styles.form} onSubmit={save}>
      <div className={styles.fields}>
        <Field label="Goal"><input required maxLength={120} value={name} placeholder="Open the winter range" onChange={(event) => setName(event.target.value)} /></Field>
        {goal ? null : <Field label="Counted by"><select value={measure} onChange={(event) => setMeasure(event.target.value as GoalMeasure)}>{GOAL_MEASURES.map((each) => <option key={each} value={each}>{GOAL_MEASURE_WORDS[each]}</option>)}</select></Field>}
        {measure === "followers" && !goal ? <Field label="Where"><select value={place} onChange={(event) => setPlace(event.target.value as FollowerPlace)}>{FOLLOWER_PLACES.map((each) => <option key={each} value={each}>{FOLLOWER_PLACE_WORDS[each]}</option>)}</select></Field> : null}
        {measure === "contacted" ? <Field label="People in campaign"><select required value={campaignId} onChange={(event) => setCampaignId(event.target.value)}><option value="">Choose</option>{campaigns.map((each) => <option key={each.id} value={each.id}>{each.name}</option>)}</select></Field> : null}
        {measure === "steps" ? null : <Field label={measure === "sales" ? "Target a month, excl. GST" : "Target"}><AmountInput required negative={false} value={target} onChange={setTarget} /></Field>}
        {measure === "number" ? <Field label="Starts at"><AmountInput required negative={false} value={startFrom} onChange={setStartFrom} /></Field> : null}
        {measure === "number" ? <Field label="What it counts"><input maxLength={30} value={unit} placeholder="orders" onChange={(event) => setUnit(event.target.value)} /></Field> : null}
        {measure === "sales" ? null : <Field label="By"><input type="date" min={goal?.startsOn ?? todayInBrowser()} value={dueOn} onChange={(event) => setDueOn(event.target.value)} /></Field>}
      </div>
      <div className={styles.line}>
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
        <Button variant="secondary" disabled={busy} onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
