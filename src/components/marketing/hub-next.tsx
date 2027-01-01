"use client";

import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { Button, Notice } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { nextSteps, readNotNow, type Step } from "@/lib/marketing/goal-rules";
import type { GoalsPage } from "@/lib/marketing/goals";
import type { MyHours } from "@/lib/marketing/hours";
import { FocusTimerBox, keep, kept } from "./hub-timer";
import styles from "./hub.module.css";

/** The next 3 things and the focus timer (MKT30, MKT31): the biggest thing on home. */
export function NextThree({ organisationId, page, hours, onChanged, onHours }: { organisationId: string; page: GoalsPage; hours: MyHours | null; onChanged: () => void; onHours: (hours: MyHours) => void }) {
  const { can, user } = useWorkspace();
  const edit = can("bookkeeper");
  const place = `${organisationId}.${user.id}`;
  const putOff = `tohyee.marketing.not-now.${place}`;
  const [notNow, setNotNow] = useState<string[]>(() => readNotNow(kept(putOff), page.today));
  const [picked, setPicked] = useState<string | null>(null);
  const [words, setWords] = useState("");
  const [ticked, setTicked] = useState<Step | null>(null);
  const [offer, setOffer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const all = nextSteps(page.goals, page.steps, new Set(notNow));
  const three = all.slice(0, 3);
  const step = three.find(({ id }) => id === picked) ?? three[0] ?? null;
  const goalName = (id: string | null) => page.goals.find((goal) => goal.id === id)?.name ?? null;

  async function run(work: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await work();
      return true;
    } catch (caught) {
      setError(errorMessage(caught));
      return false;
    } finally {
      setBusy(false);
    }
  }
  const tick = (id: string, done = true) =>
    run(async () => {
      const { step: now } = await api<{ step: Step }>(`/api/marketing/steps/${id}`, { method: "PATCH", body: { organisationId, done } });
      setTicked(done ? now : null);
      onChanged();
    });
  function later(id: string) {
    // Put off again, it goes to the very end.
    const ids = [...notNow.filter((each) => each !== id), id];
    setNotNow(ids);
    keep(putOff, JSON.stringify({ day: page.today, ids }));
  }
  async function add(event: FormEvent) {
    event.preventDefault();
    if (!words.trim()) return;
    if (await run(() => api("/api/marketing/steps", { method: "POST", body: { organisationId, words, nextUp: true } }))) {
      setWords("");
      onChanged();
    }
  }
  const startClock = (stepId: string) =>
    run(async () => {
      onHours((await api<{ hours: MyHours }>("/api/marketing/hours", { method: "POST", body: { organisationId, stepId } })).hours);
      setOffer(null);
    });

  return (
    <section className={styles.focus} aria-labelledby="next-three">
      <h2 id="next-three">Next 3 things</h2>
      <ol className={styles.three}>
        {three.map((each) => (
          <li key={each.id} className={each.id === step?.id ? styles.picked : undefined}>
            {edit ? <button type="button" className={styles.tick} disabled={busy} aria-label={`Done: ${each.words}`} title="Done" onClick={() => void tick(each.id)}><Check size={18} aria-hidden="true" /></button> : null}
            <button type="button" className={styles.stepWords} aria-pressed={each.id === step?.id} onClick={() => setPicked(each.id)}>
              <strong>{each.words}</strong>
              {goalName(each.goalId) ? <span>{goalName(each.goalId)}</span> : null}
            </button>
            {all.length > 3 ? <button type="button" className={styles.icon} aria-label={`Not now: ${each.words}`} title="Not now" onClick={() => later(each.id)}><ArrowRight size={18} aria-hidden="true" /></button> : null}
          </li>
        ))}
      </ol>
      {!three.length ? <p>Nothing to do next.</p> : null}
      {ticked ? <p role="status" className={styles.line}>Done: {ticked.words} <Button variant="secondary" size="small" disabled={busy} onClick={() => void tick(ticked.id, false)}>Undo</Button></p> : null}
      {edit ? <FocusTimerBox key={place} place={place} step={step} busy={busy} onStart={(id) => setOffer(hours && !hours.running ? id : null)} onDone={(id) => tick(id)} /> : null}
      {offer && hours && !hours.running ? (
        <p className={styles.line}>
          Start the work clock too?
          <Button size="small" disabled={busy} onClick={() => void startClock(offer)}>Start</Button>
          <Button size="small" variant="secondary" onClick={() => setOffer(null)}>No</Button>
        </p>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className={styles.foot}>
        {edit ? (
          <form onSubmit={(event) => void add(event)} className={styles.addStep}>
            <input aria-label="Add a step" placeholder="Add a step" maxLength={200} value={words} onChange={(event) => setWords(event.target.value)} />
            <Button type="submit" variant="secondary" disabled={busy || !words.trim()}>Add</Button>
          </form>
        ) : null}
        {all.length > 3 ? <Link href="/marketing/goals">{all.length - 3} more</Link> : null}
      </div>
    </section>
  );
}

