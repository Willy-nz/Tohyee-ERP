"use client";

import { useState } from "react";
import { useApiData } from "@/components/hooks";
import { Badge, Button, Card, Field, Notice, ui } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate } from "@/lib/format";
import type { OpenFinding } from "@/lib/farming/dairy-assessments";
import { RATING_WORDS } from "@/lib/farming/dairy-assessment-rules";
import type { DairyVisit, ReadyItem } from "@/lib/farming/dairy-visits";

/*
 * Booked farm dairy visits (DV1-DV8): the next visit's day and the dates
 * its notice gives, and a list of things to have ready that anyone on the
 * farm can tick off. The list carries over from the booking before.
 */

const STATE: Record<DairyVisit["state"], { words: string; tone: "blue" | "amber" | "green" }> = {
  coming: { words: "Coming", tone: "blue" },
  awaiting_report: { words: "Awaiting its report", tone: "amber" },
  report_in: { words: "Report in", tone: "green" },
};

const EMPTY = { bookedOn: "", bookedTime: "", supplyNumber: "", assessor: "", covers: "", uploadBy: "", rescheduleBy: "", note: "" };

export function FarmDairyVisits({ organisationId, farmId, canEdit, onOpenAssessment }: { organisationId: string; farmId: string; canEdit: boolean; onOpenAssessment: (id: string) => void }) {
  const visits = useApiData<{ visits: DairyVisit[] }>(`/api/farming/farms/${farmId}/dairy-visits`, { organisationId });
  const [open, setOpen] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = visits.data?.visits ?? [];
  // The ones still to act on first; a visit whose report is in is history.
  const shown = [...list.filter((visit) => visit.state !== "report_in").reverse(), ...list.filter((visit) => visit.state === "report_in").slice(0, 3)];
  const set = (name: keyof typeof EMPTY) => (event: { target: { value: string } }) => setForm({ ...form, [name]: event.target.value });
  const book = async () => {
    setBusy(true);
    setError(null);
    try {
      const body = Object.fromEntries(Object.entries(form).map(([name, value]) => [name, value.trim() === "" ? undefined : value.trim()]));
      const saved = await api<{ visit: DairyVisit }>(`/api/farming/farms/${farmId}/dairy-visits`, { method: "POST", body: { organisationId, ...body } });
      setBooking(false);
      setForm(EMPTY);
      setOpen(saved.visit.id);
      visits.reload();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card
      title="Booked visits"
      description="The next visit from the assessor's booking notice, with what to have ready. The list carries over from the booking before."
      actions={
        canEdit && !booking ? (
          <Button size="small" onClick={() => setBooking(true)}>
            Add a booked visit
          </Button>
        ) : null
      }
    >
      <div className={ui.stack}>
        {visits.error ? <Notice tone="error">{visits.error}</Notice> : null}
        {booking ? (
          <div className={ui.stack}>
            <Field label="Visit date">
              <input type="date" value={form.bookedOn} onChange={set("bookedOn")} />
            </Field>
            <Field label="Time" hint="As the notice gives it, e.g. 12:30 pm.">
              <input value={form.bookedTime} maxLength={20} onChange={set("bookedTime")} />
            </Field>
            <Field label="Supply number">
              <input value={form.supplyNumber} maxLength={20} onChange={set("supplyNumber")} />
            </Field>
            <Field label="Assessor">
              <input value={form.assessor} maxLength={100} onChange={set("assessor")} />
            </Field>
            <Field label="What it covers" hint="e.g. Farm dairy assessment and customer incentive audit.">
              <input value={form.covers} maxLength={200} onChange={set("covers")} />
            </Field>
            <Field label="Send records in by" hint="If the notice gives a date.">
              <input type="date" value={form.uploadBy} onChange={set("uploadBy")} />
            </Field>
            <Field label="Reschedule by" hint="The last day to move it without a late fee, if the notice gives one.">
              <input type="date" value={form.rescheduleBy} onChange={set("rescheduleBy")} />
            </Field>
            <Field label="Note" hint="e.g. what won't be inspected this time.">
              <textarea value={form.note} maxLength={1000} rows={2} onChange={set("note")} />
            </Field>
            {error ? <Notice tone="error">{error}</Notice> : null}
            <div className={ui.actions}>
              <Button disabled={busy || !form.bookedOn} onClick={() => void book()}>
                {busy ? "Saving…" : "Save"}
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => setBooking(false)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : null}
        {visits.data && shown.length === 0 && !booking ? <p className={ui.muted}>No visit booked.</p> : null}
        {shown.length ? (
          <div className={ui.tableWrap}>
            <table className={`${ui.table} ${ui.stackOnPhone}`}>
              <thead>
                <tr>
                  <th>Day</th>
                  <th>Supply number</th>
                  <th>Assessor</th>
                  <th>Covers</th>
                  <th>Send records by</th>
                  <th className={ui.num}>Ready</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shown.map((visit) => (
                  <tr key={visit.id}>
                    <td data-label="Day">
                      {formatDate(visit.bookedOn)}
                      {visit.bookedTime ? `, ${visit.bookedTime}` : ""} <Badge tone={STATE[visit.state].tone}>{STATE[visit.state].words}</Badge>
                    </td>
                    <td data-label="Supply number">{visit.supplyNumber ?? "—"}</td>
                    <td data-label="Assessor">{visit.assessor ?? "—"}</td>
                    <td data-label="Covers">{visit.covers ?? "—"}</td>
                    <td data-label="Send records by">{visit.uploadBy ? formatDate(visit.uploadBy) : "—"}</td>
                    <td data-label="Ready" className={ui.num}>
                      {visit.items ? `${visit.itemsReady} of ${visit.items}` : "—"}
                    </td>
                    <td>
                      <div className={ui.actions}>
                        <Button size="small" variant="secondary" onClick={() => setOpen(open === visit.id ? null : visit.id)}>
                          {open === visit.id ? "Hide" : "Get ready"}
                        </Button>
                        {visit.assessmentId ? (
                          <Button size="small" variant="secondary" onClick={() => onOpenAssessment(visit.assessmentId!)}>
                            Report
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {open ? <VisitDetail key={open} organisationId={organisationId} id={open} canEdit={canEdit} onChanged={() => visits.reload()} onRemoved={() => (setOpen(null), visits.reload())} /> : null}
      </div>
    </Card>
  );
}

function VisitDetail({ organisationId, id, canEdit, onChanged, onRemoved }: { organisationId: string; id: string; canEdit: boolean; onChanged: () => void; onRemoved: () => void }) {
  const visit = useApiData<DairyVisit & { readyItems: ReadyItem[]; stillToPutRight: OpenFinding[] }>(`/api/farming/dairy-visits/${id}`, { organisationId });
  const [item, setItem] = useState("");
  const [moving, setMoving] = useState(false);
  const [day, setDay] = useState("");
  const [time, setTime] = useState("");
  const [removing, setRemoving] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const data = visit.data;
  const send = async (path: string, method: "POST" | "PATCH", body: Record<string, unknown>, then?: () => void) => {
    setBusy(true);
    setError(null);
    try {
      await api(path, { method, body: { organisationId, ...body } });
      visit.reload();
      onChanged();
      then?.();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  if (visit.error) return <Notice tone="error">{visit.error}</Notice>;
  if (!data) return <p className={ui.muted}>Loading…</p>;
  return (
    <div className={ui.stack}>
      <h3>
        Getting ready for {formatDate(data.bookedOn)}
        {data.bookedTime ? `, ${data.bookedTime}` : ""}
      </h3>
      {data.rescheduleBy ? <p className={ui.muted}>Reschedule by {formatDate(data.rescheduleBy)} to avoid a late fee.</p> : null}
      {data.note ? <p>{data.note}</p> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {data.readyItems.length === 0 ? <p className={ui.muted}>Nothing on the list yet.</p> : null}
      {data.readyItems.map((entry) => (
        <div key={entry.id} className={ui.actions}>
          <label className={ui.checkbox}>
            <input type="checkbox" checked={entry.ready} disabled={busy} onChange={(event) => void send(`/api/farming/dairy-ready-items/${entry.id}/ready`, "POST", { ready: event.target.checked })} /> {entry.item}
            {entry.note ? <span className={ui.muted}> · {entry.note}</span> : null}
            {entry.readyOn ? <span className={ui.muted}> · ready {formatDate(entry.readyOn)}</span> : null}
          </label>
          {canEdit ? (
            <Button size="small" variant="secondary" disabled={busy} onClick={() => void send(`/api/farming/dairy-ready-items/${entry.id}/remove`, "POST", {})}>
              Take off
            </Button>
          ) : null}
        </div>
      ))}
      {canEdit ? (
        <div className={ui.actions}>
          <input value={item} maxLength={200} placeholder="Something to have ready" aria-label="Something to have ready" onChange={(event) => setItem(event.target.value)} />
          <Button size="small" disabled={busy || !item.trim()} onClick={() => void send(`/api/farming/dairy-visits/${id}/ready-items`, "POST", { items: [item] }, () => setItem(""))}>
            Add to the list
          </Button>
        </div>
      ) : null}
      {data.stillToPutRight.length ? (
        <>
          <h4>Still to put right from earlier visits</h4>
          <ul>
            {data.stillToPutRight.map((finding) => (
              <li key={finding.id}>
                {RATING_WORDS[finding.rating]}: {finding.section && finding.section !== finding.item ? `${finding.section}, ` : ""}
                {finding.item} ({formatDate(finding.assessedOn)}){finding.overdue ? " · overdue" : ""}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {canEdit && data.status === "active" ? (
        <div className={ui.actions}>
          {!moving && !removing ? (
            <>
              <Button size="small" variant="secondary" onClick={() => (setMoving(true), setDay(data.bookedOn), setTime(data.bookedTime ?? ""))}>
                Change the day
              </Button>
              <Button size="small" variant="danger" onClick={() => setRemoving(true)}>
                Remove
              </Button>
            </>
          ) : null}
        </div>
      ) : null}
      {moving ? (
        <div className={ui.stack}>
          <Field label="Visit date">
            <input type="date" value={day} onChange={(event) => setDay(event.target.value)} />
          </Field>
          <Field label="Time">
            <input value={time} maxLength={20} onChange={(event) => setTime(event.target.value)} />
          </Field>
          <div className={ui.actions}>
            <Button disabled={busy || !day} onClick={() => void send(`/api/farming/dairy-visits/${id}`, "PATCH", { bookedOn: day, bookedTime: time }, () => setMoving(false))}>
              {busy ? "Saving…" : "Save"}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setMoving(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
      {removing ? (
        <div className={ui.stack}>
          <Field label="Why remove it?" hint="For a visit that was cancelled or saved wrongly. It's kept, marked removed with this reason.">
            <input value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} />
          </Field>
          <div className={ui.actions}>
            <Button variant="danger" disabled={busy || !reason.trim()} onClick={() => void send(`/api/farming/dairy-visits/${id}/remove`, "POST", { reason }, onRemoved)}>
              {busy ? "Removing…" : "Remove this booked visit"}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => setRemoving(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
