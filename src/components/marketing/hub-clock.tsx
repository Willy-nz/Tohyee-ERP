"use client";

import { Play, Square } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { AmountInput } from "@/components/amount-input";
import { useConfirm } from "@/components/confirm-dialog";
import { Button, Card, Field, FormError } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate, todayInBrowser } from "@/lib/format";
import type { HoursEntry, MyHours } from "@/lib/marketing/hours";
import { hoursWords } from "@/lib/marketing/hub-rules";
import { shiftDays } from "@/lib/marketing/plan";
import styles from "./hub.module.css";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const pad = (value: number) => String(value).padStart(2, "0");
const dayOf = (at: Date) => `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
const timeOf = (at: Date) => `${pad(at.getHours())}:${pad(at.getMinutes())}`;
const timeWords = (at: string) => new Date(at).toLocaleTimeString("en-NZ", { hour: "numeric", minute: "2-digit" });
/** The same time as another day's is the next morning when it's before the start. */
const finishOn = (day: string, from: string, to: string) => new Date(`${to <= from ? shiftDays(day, 1) : day}T${to}`);

/** A person's own work clock (MKT32). */
export function WorkClock({ organisationId, hours, onHours }: { organisationId: string; hours: MyHours; onHours: (hours: MyHours) => void }) {
  const { can } = useWorkspace();
  const confirm = useConfirm();
  const edit = can("bookkeeper");
  const [editing, setEditing] = useState<HoursEntry | "new" | null>(null);
  const [limit, setLimit] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const { running, forgotten } = hours;
  useEffect(() => {
    if (!running) return;
    const every = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(every);
  }, [running]);

  async function send(method: "POST" | "PATCH" | "DELETE", entryId: string | null, body: Record<string, unknown> = {}): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const where = `/api/marketing/hours${entryId ? `/${entryId}` : ""}`;
      onHours((await api<{ hours: MyHours }>(where, method === "DELETE" ? { method, query: { organisationId } } : { method, body: { organisationId, ...body } })).hours);
      setNow(Date.now());
      return true;
    } catch (caught) {
      setError(errorMessage(caught));
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function remove(entry: HoursEntry) {
    if (await confirm("This time will be removed.", { title: "Remove it?", confirmLabel: "Remove", danger: true })) if (await send("DELETE", entry.id)) setEditing(null);
  }
  const tallest = Math.max(60, ...hours.days.map(({ minutes }) => minutes));
  const limitMinutes = hours.limit ? Math.round(Number(hours.limit) * 60) : null;
  return (
    <Card title="Work clock">
      {forgotten && running ? (
        <Forgotten entry={running} busy={busy} onStopped={(endedAt) => void send("PATCH", running.id, { endedAt })} />
      ) : edit ? (
        <div className={styles.line}>
          {running ? (
            <>
              <Button disabled={busy} onClick={() => void send("PATCH", running.id, { stop: true })}><Square size={16} aria-hidden="true" />Stop</Button>
              <span>{hoursWords(Math.max(0, Math.floor((now - Date.parse(running.startedAt)) / 60_000)))} since {timeWords(running.startedAt)}</span>
            </>
          ) : <Button disabled={busy} onClick={() => void send("POST", null)}><Play size={16} aria-hidden="true" />Start</Button>}
        </div>
      ) : null}
      <div>
        <strong className={styles.big}>{hoursWords(hours.weekMinutes)}</strong> this week{limitMinutes ? ` of ${hoursWords(limitMinutes)}` : ""}
        {limitMinutes ? <div className={styles.track} aria-hidden="true"><span style={{ width: `${Math.min(100, Math.round((hours.weekMinutes * 100) / limitMinutes))}%` }} /></div> : null}
      </div>
      <ol className={styles.week} aria-label="Each day this week">
        {hours.days.map(({ day, minutes }, at) => (
          <li key={day} aria-current={day === hours.today ? "date" : undefined} title={hoursWords(minutes)}>
            <span className={styles.column} aria-hidden="true"><span style={{ height: `${Math.round((minutes * 100) / tallest)}%` }} /></span>
            <span aria-hidden="true">{DAYS[at]}</span>
            <span className={styles.said}>{DAYS[at]}: {hoursWords(minutes)}</span>
          </li>
        ))}
      </ol>
      {hours.averageMinutes !== null ? <p className={styles.quiet}>Average of the last 4 weeks: {hoursWords(hours.averageMinutes)}</p> : null}
      <FormError error={error} />
      {edit ? (
        <details className={styles.more}>
          <summary>Times</summary>
          {hours.entries.map((entry) => (
            <button key={entry.id} type="button" className={styles.entry} onClick={() => setEditing(entry)}>
              <span>{formatDate(dayOf(new Date(entry.startedAt)))}</span>
              <span>{timeWords(entry.startedAt)} to {entry.endedAt ? timeWords(entry.endedAt) : "now"}</span>
            </button>
          ))}
          <div className={styles.line}>
            <Button size="small" variant="secondary" onClick={() => setEditing("new")}>Add time</Button>
            <Button size="small" variant="secondary" onClick={() => setLimit(limit === null ? (hours.limit ?? "") : null)}>Weekly limit</Button>
          </div>
          {limit !== null ? (
            <form className={styles.line} onSubmit={(event) => { event.preventDefault(); void send("PATCH", null, { hoursAWeek: limit }).then((saved) => { if (saved) setLimit(null); }); }}>
              <Field label="Hours a week"><AmountInput value={limit} onChange={setLimit} negative={false} placeholder="None" /></Field>
              <Button type="submit" disabled={busy}>Save</Button>
            </form>
          ) : null}
          {editing ? (
            <EntryForm key={editing === "new" ? "new" : editing.id} entry={editing === "new" ? null : editing} busy={busy} onCancel={() => setEditing(null)} onRemove={remove}
              onSave={async (body) => { if (await send(editing === "new" ? "POST" : "PATCH", editing === "new" ? null : editing.id, body)) setEditing(null); }} />
          ) : null}
        </details>
      ) : null}
    </Card>
  );
}

/** It has run over 12 hours: when did it really stop? */
function Forgotten({ entry, busy, onStopped }: { entry: HoursEntry; busy: boolean; onStopped: (endedAt: string) => void }) {
  const start = new Date(entry.startedAt);
  const [at, setAt] = useState("");
  return (
    <form className={styles.line} onSubmit={(event: FormEvent) => { event.preventDefault(); onStopped(finishOn(dayOf(start), timeOf(start), at).toISOString()); }}>
      <Field label={`Started ${formatDate(dayOf(start))}, ${timeWords(entry.startedAt)}. What time did you stop?`}><input type="time" required value={at} onChange={(event) => setAt(event.target.value)} /></Field>
      <Button type="submit" disabled={busy || !at}>Save</Button>
    </form>
  );
}

function EntryForm({ entry, busy, onSave, onCancel, onRemove }: { entry: HoursEntry | null; busy: boolean; onSave: (body: Record<string, unknown>) => Promise<void>; onCancel: () => void; onRemove: (entry: HoursEntry) => Promise<void> }) {
  const start = entry ? new Date(entry.startedAt) : null;
  const first = { day: start ? dayOf(start) : todayInBrowser(), from: start ? timeOf(start) : "", to: entry?.endedAt ? timeOf(new Date(entry.endedAt)) : "" };
  const [day, setDay] = useState(first.day);
  const [from, setFrom] = useState(first.from);
  const [to, setTo] = useState(first.to);
  function save(event: FormEvent) {
    event.preventDefault();
    const body: Record<string, unknown> = {};
    // Only what was changed is sent: the boxes show minutes, and the clock keeps seconds.
    if (day !== first.day || from !== first.from) body.startedAt = new Date(`${day}T${from}`).toISOString();
    if (to && (day !== first.day || from !== first.from || to !== first.to)) body.endedAt = finishOn(day, from, to).toISOString();
    if (Object.keys(body).length) void onSave(body);
    else onCancel();
  }
  return (
    <form className={styles.form} onSubmit={save}>
      <div className={styles.line}>
        <Field label="Day"><input type="date" required value={day} onChange={(event) => setDay(event.target.value)} /></Field>
        <Field label="From"><input type="time" required value={from} onChange={(event) => setFrom(event.target.value)} /></Field>
        <Field label="To"><input type="time" required={entry === null || entry.endedAt !== null} value={to} onChange={(event) => setTo(event.target.value)} /></Field>
      </div>
      <div className={styles.line}>
        <Button type="submit" disabled={busy}>Save</Button>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
        {entry ? <Button variant="danger" disabled={busy} onClick={() => void onRemove(entry)}>Remove</Button> : null}
      </div>
    </form>
  );
}
