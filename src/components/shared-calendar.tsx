"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { CalendarScreens } from "@/components/calendar-screens";
import { DateInput } from "@/components/date-input";
import { useApiData } from "@/components/hooks";
import { Button, Card, Field, Notice, PageHeader, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { todayInBrowser } from "@/lib/format";
import { addDays, type DueJob, EVENT_REPEAT_WORDS, EVENT_REPEATS, type EventLabel, type EventRepeat, type SharedEvent } from "@/lib/shared-calendar/rules";
import styles from "./shared-calendar.module.css";

type Form = { title: string; label: EventLabel; date: string; endDate: string; startTime: string; endTime: string; notes: string; repeat: EventRepeat | ""; repeatUntil: string };
type Editing = { event: SharedEvent | null; form: Form; key: string };

const at = (date: string) => new Date(`${date}T00:00:00Z`);
const words = (date: string, options: Intl.DateTimeFormatOptions) => at(date).toLocaleDateString("en-NZ", { ...options, timeZone: "UTC" });
const monday = (date: string) => addDays(date, -((at(date).getUTCDay() + 6) % 7));
function moveMonth(date: string, months: number): string {
  const [year, month] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + months, 1)).toISOString().slice(0, 10);
}

function formFor(event: SharedEvent | null, date: string): Form {
  if (!event) return { title: "", label: "family", date, endDate: "", startTime: "", endTime: "", notes: "", repeat: "", repeatUntil: "" };
  // A repeat is changed as a whole, so the form shows its first date.
  const length = Math.round((at(event.endDate).getTime() - at(event.date).getTime()) / 86_400_000);
  return {
    title: event.title, label: event.label, date: event.seriesStart, endDate: length ? addDays(event.seriesStart, length) : "",
    startTime: event.startTime ?? "", endTime: event.endTime ?? "", notes: event.notes ?? "", repeat: event.repeat ?? "", repeatUntil: event.repeatUntil ?? "",
  };
}

/** The shared calendar (SC1-SC6): a month at a time, or a list of days on a phone. */
export function SharedCalendar({ organisationId }: { organisationId: string }) {
  const { can, current } = useWorkspace();
  const today = todayInBrowser();
  const [month, setMonth] = useState(`${today.slice(0, 8)}01`);
  const [only, setOnly] = useState<"" | EventLabel>("");
  const [editing, setEditing] = useState<Editing | null>(null);
  const [showScreens, setShowScreens] = useState(false);
  const first = monday(month);
  const last = addDays(monday(addDays(moveMonth(month, 1), -1)), 6);
  const calendar = useApiData<{ events: SharedEvent[]; due: DueJob[] }>("/api/calendar/events", { organisationId, from: first, to: last });
  const business = current?.displayName ?? "Business";
  const canChange = can("bookkeeper");
  const open = (event: SharedEvent | null, date: string) => setEditing({ event, form: formFor(event, date), key: crypto.randomUUID() });

  const days: string[] = [];
  for (let date = first; date <= last; date = addDays(date, 1)) days.push(date);
  const eventsOn = (date: string) => (calendar.data?.events ?? []).filter((event) => event.date <= date && event.endDate >= date && (!only || event.label === only));
  const dueOn = (date: string) => (only === "family" ? [] : (calendar.data?.due ?? []).filter((job) => job.date === date));
  const entries = (date: string) => (
    <>
      {eventsOn(date).map((event) => (
        <button key={event.key} type="button" className={`${styles.event} ${styles[event.label]}`} onClick={() => open(event, date)}>
          {event.startTime && event.date === date ? `${event.startTime} ` : ""}
          {event.title}
        </button>
      ))}
      {dueOn(date).map((job) => (
        <Link key={`due-${job.jobId}`} className={`${styles.event} ${styles.due}`} href="/operations/workshop/jobs">
          Due: {job.title}
        </Link>
      ))}
    </>
  );
  const weeks = Array.from({ length: days.length / 7 }, (_, index) => days.slice(index * 7, index * 7 + 7));
  const busyDays = days.filter((date) => date.slice(0, 7) === month.slice(0, 7) && (eventsOn(date).length || dueOn(date).length));

  return (
    <>
      <PageHeader
        title="Shared calendar"
        actions={
          <>
            {canChange ? <Button variant="secondary" onClick={() => setShowScreens((value) => !value)}>Screens</Button> : null}
            {canChange ? <Button onClick={() => open(null, today.slice(0, 7) === month.slice(0, 7) ? today : month)}>Add event</Button> : null}
          </>
        }
      />
      {showScreens ? <CalendarScreens organisationId={organisationId} /> : null}
      {editing ? (
        <EventForm
          key={editing.key}
          organisationId={organisationId}
          editing={editing}
          business={business}
          readOnly={!canChange}
          onClose={(changed) => {
            setEditing(null);
            if (changed) calendar.reload();
          }}
        />
      ) : null}
      <div className={styles.toolbar}>
        <Button size="small" variant="secondary" aria-label="Previous month" onClick={() => setMonth(moveMonth(month, -1))}>‹</Button>
        <h2 className={styles.month}>{words(month, { month: "long", year: "numeric" })}</h2>
        <Button size="small" variant="secondary" aria-label="Next month" onClick={() => setMonth(moveMonth(month, 1))}>›</Button>
        <Button size="small" variant="secondary" onClick={() => setMonth(`${today.slice(0, 8)}01`)}>Today</Button>
        <select aria-label="Show" className={styles.filter} value={only} onChange={(event) => setOnly(event.target.value as "" | EventLabel)}>
          <option value="">Everything</option>
          <option value="family">Family</option>
          <option value="business">{business}</option>
        </select>
      </div>
      {calendar.error ? <Notice tone="error">{calendar.error}</Notice> : null}
      {!calendar.data && !calendar.error ? <p className={ui.muted} role="status">Loading…</p> : null}
      <div className={`${ui.tableWrap} ${styles.gridBox}`}>
        <table className={styles.grid}>
          <thead>
            <tr>{weeks[0].map((date) => <th key={date} scope="col">{words(date, { weekday: "short" })}</th>)}</tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week[0]}>
                {week.map((date) => (
                  <td key={date} className={`${styles.cell} ${date.slice(0, 7) === month.slice(0, 7) ? "" : styles.other} ${date === today ? styles.today : ""}`}>
                    {canChange ? (
                      <button type="button" className={styles.day} aria-label={`Add an event on ${words(date, { day: "numeric", month: "long" })}`} onClick={() => open(null, date)}>{Number(date.slice(8))}</button>
                    ) : (
                      <span className={styles.day}>{Number(date.slice(8))}</span>
                    )}
                    {entries(date)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className={styles.agenda}>
        {calendar.data && !busyDays.length ? <li className={ui.muted}>Nothing this month.</li> : null}
        {busyDays.map((date) => (
          <li key={date}>
            <strong>{date === today ? "Today" : words(date, { weekday: "long", day: "numeric", month: "long" })}</strong>
            {entries(date)}
          </li>
        ))}
      </ul>
    </>
  );
}

function EventForm({ organisationId, editing, business, readOnly, onClose }: { organisationId: string; editing: Editing; business: string; readOnly: boolean; onClose: (changed: boolean) => void }) {
  const { event } = editing;
  const [form, setForm] = useState(editing.form);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const set = (change: Partial<Form>) => setForm((now) => ({ ...now, ...change }));
  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      onClose(true);
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  }
  const save = (submitted: FormEvent) => {
    submitted.preventDefault();
    void run(() =>
      event
        ? api(`/api/calendar/events/${event.id}`, { method: "PATCH", body: { organisationId, version: event.version, ...form } })
        : api("/api/calendar/events", { method: "POST", body: { organisationId, idempotencyKey: editing.key, ...form } }),
    );
  };
  const remove = (onDate?: string) => void run(() => api(`/api/calendar/events/${event!.id}`, { method: "DELETE", query: { organisationId, version: String(event!.version), onDate } }));
  return (
    <Card title={event ? (readOnly ? event.title : "Change event") : "Add event"}>
      <form onSubmit={save}>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {event?.repeat && !readOnly ? <Notice>Saving changes every date of this repeat.</Notice> : null}
        <fieldset disabled={readOnly || busy} style={{ border: 0, margin: 0, padding: 0 }}>
          <div className={styles.form}>
            <Field label="What"><input value={form.title} maxLength={200} required onChange={(change) => set({ title: change.target.value })} /></Field>
            <Field label="Label">
              <select value={form.label} onChange={(change) => set({ label: change.target.value as EventLabel })}>
                <option value="family">Family</option>
                <option value="business">{business}</option>
              </select>
            </Field>
            <Field label={event?.repeat ? "First date" : "Date"}><DateInput value={form.date} required onChange={(change) => set({ date: change.target.value })} /></Field>
            <Field label="Last day (if longer)"><DateInput value={form.endDate} onChange={(change) => set({ endDate: change.target.value })} /></Field>
            <Field label="Start"><input type="time" value={form.startTime} onChange={(change) => set({ startTime: change.target.value })} /></Field>
            <Field label="End"><input type="time" value={form.endTime} onChange={(change) => set({ endTime: change.target.value })} /></Field>
            <Field label="Repeat">
              <select value={form.repeat} onChange={(change) => set({ repeat: change.target.value as EventRepeat | "" })}>
                <option value="">Doesn&apos;t repeat</option>
                {EVENT_REPEATS.map((repeat) => <option key={repeat} value={repeat}>{EVENT_REPEAT_WORDS[repeat]}</option>)}
              </select>
            </Field>
            {form.repeat ? <Field label="Until"><DateInput value={form.repeatUntil} onChange={(change) => set({ repeatUntil: change.target.value })} /></Field> : null}
            <Field label="Notes"><input value={form.notes} maxLength={2000} onChange={(change) => set({ notes: change.target.value })} /></Field>
          </div>
        </fieldset>
        <div className={styles.actions}>
          {readOnly ? null : <Button type="submit" disabled={busy}>Save</Button>}
          <Button variant="secondary" onClick={() => onClose(false)}>{readOnly ? "Close" : "Cancel"}</Button>
          {event && !readOnly && !removing ? <Button variant="danger" disabled={busy} onClick={() => setRemoving(true)}>Remove</Button> : null}
          {event && removing ? (
            <>
              {event.repeat ? <Button variant="danger" disabled={busy} onClick={() => remove(event.date)}>Remove just {words(event.date, { day: "numeric", month: "short" })}</Button> : null}
              <Button variant="danger" disabled={busy} onClick={() => remove()}>{event.repeat ? "Remove every date" : "Yes, remove it"}</Button>
            </>
          ) : null}
        </div>
      </form>
    </Card>
  );
}
