"use client";

import { useState } from "react";
import { FarmDairyVisits } from "@/components/farm-dairy-visits";
import type { FarmContext } from "@/components/farm-workspace";
import { useApiData } from "@/components/hooks";
import { RecordExtrasPanel } from "@/components/records/record-extras";
import { Badge, Button, Card, Empty, Field, Notice, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate, formatDateTime } from "@/lib/format";
import { type FindingPart, type FindingRating, FINDING_PARTS, PART_WORDS, RATING_WORDS, RATINGS } from "@/lib/farming/dairy-assessment-rules";
import type { DairyAssessmentSummary, DairyFinding, OpenFinding } from "@/lib/farming/dairy-assessments";

/*
 * Farm › Dairy assessments (DA5-DA8). The yearly visit to the farm dairy:
 * what's still to put right from every visit, then each visit with its
 * result and findings. Reports usually come in through the AI, which reads
 * them from email; "Added by AI" says so.
 */

type Tone = "neutral" | "blue" | "green" | "amber" | "red";

const RATING_TONE: Record<FindingRating, Tone> = {
  critical: "red",
  major_revisit: "red",
  major: "red",
  minor: "amber",
  recommended: "blue",
  compliant: "green",
  commendation: "green",
  verified_complete: "green",
  verified_incomplete: "red",
  pending: "blue",
  comprehensive: "green",
  some: "amber",
  none: "red",
  not_applicable: "neutral",
};

function Rating({ rating }: { rating: FindingRating }) {
  return <Badge tone={RATING_TONE[rating]}>{RATING_WORDS[rating]}</Badge>;
}

function what(finding: DairyFinding): string {
  return finding.section && finding.section !== finding.item ? `${finding.section}: ${finding.item}` : finding.item;
}

export function FarmDairyAssessments({ organisationId, farm }: FarmContext) {
  const { can } = useWorkspace();
  const [showRemoved, setShowRemoved] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const assessments = useApiData<{ assessments: DairyAssessmentSummary[] }>(`/api/farming/farms/${farm.id}/dairy-assessments`, { organisationId, includeRemoved: showRemoved ? "true" : undefined });
  const todo = useApiData<{ findings: OpenFinding[] }>(`/api/farming/farms/${farm.id}/dairy-assessments/open`, { organisationId });
  const list = assessments.data?.assessments ?? [];
  const reload = () => (assessments.reload(), todo.reload());
  return (
    <div className={ui.stack}>
      {assessments.error ? <Notice tone="error">{assessments.error}</Notice> : null}
      {todo.error ? <Notice tone="error">{todo.error}</Notice> : null}
      <FarmDairyVisits organisationId={organisationId} farmId={farm.id} canEdit={can("bookkeeper")} onOpenAssessment={setOpen} />
      <Card title="Still to put right" description="Open findings from every visit, most pressing first. The assessor asks about these next time.">
        {todo.data && todo.data.findings.length === 0 ? <p className={ui.muted}>Nothing open.</p> : null}
        {todo.data?.findings.length ? <FindingRows organisationId={organisationId} findings={todo.data.findings} showVisit canReopen={false} onChanged={reload} /> : null}
      </Card>
      <Card
        title="Dairy assessments"
        description="Each yearly visit to the farm dairy, as its report gives it. Your AI can add them from the report emails in My mail."
        actions={
          <div className={ui.actions}>
            <label className={ui.checkbox}>
              <input type="checkbox" checked={showRemoved} onChange={(event) => setShowRemoved(event.target.checked)} /> Show removed
            </label>
            {can("bookkeeper") && !adding ? (
              <Button size="small" onClick={() => setAdding(true)}>
                Add an assessment
              </Button>
            ) : null}
          </div>
        }
      >
        {adding ? <AddAssessment organisationId={organisationId} farmId={farm.id} onDone={(id) => (setAdding(false), id ? (setOpen(id), reload()) : undefined)} /> : null}
        {!assessments.data && !assessments.error ? <p className={ui.muted}>Loading…</p> : null}
        {assessments.data && list.length === 0 && !adding ? <Empty picture="inspect">No dairy assessments yet.</Empty> : null}
        {list.length ? (
          <div className={ui.tableWrap}>
            <table className={`${ui.table} ${ui.stackOnPhone}`}>
              <thead>
                <tr>
                  <th>Visit</th>
                  <th>Supply number</th>
                  <th>Type</th>
                  <th>Assessor</th>
                  <th>Result</th>
                  <th>Co-op verification</th>
                  <th className={ui.num}>Open</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.map((assessment) => (
                  <tr key={assessment.id}>
                    <td data-label="Visit">
                      <button type="button" className={ui.linkButton} onClick={() => setOpen(open === assessment.id ? null : assessment.id)}>
                        {formatDate(assessment.assessedOn)}
                      </button>
                      {assessment.source === "ai" ? (
                        <>
                          {" "}
                          <Badge tone="neutral">Added by AI</Badge>
                        </>
                      ) : null}
                      {assessment.status === "removed" ? (
                        <>
                          {" "}
                          <Badge tone="amber">Removed</Badge>
                        </>
                      ) : null}
                    </td>
                    <td data-label="Supply number">{assessment.supplyNumber ?? "—"}</td>
                    <td data-label="Type">{assessment.visitType ?? "—"}</td>
                    <td data-label="Assessor">{assessment.assessor ?? "—"}</td>
                    <td data-label="Result">{assessment.overallResult ?? "—"}</td>
                    <td data-label="Co-op verification">{assessment.verificationOutcome ?? "—"}</td>
                    <td data-label="Open" className={ui.num}>{assessment.status === "active" ? assessment.openFindings : "—"}</td>
                    <td>
                      <Button size="small" variant="secondary" onClick={() => setOpen(open === assessment.id ? null : assessment.id)}>
                        {open === assessment.id ? "Hide" : "Findings"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Card>
      {open ? <AssessmentDetail key={open} organisationId={organisationId} id={open} canEdit={can("bookkeeper")} onChanged={reload} onRemoved={() => (setOpen(null), reload())} /> : null}
    </div>
  );
}

function FindingRows({ organisationId, findings, showVisit, canReopen, onChanged }: { organisationId: string; findings: Array<DairyFinding & Partial<Pick<OpenFinding, "assessedOn" | "overdue">>>; showVisit: boolean; canReopen: boolean; onChanged: () => void }) {
  const [closing, setClosing] = useState<string | null>(null);
  const [how, setHow] = useState<"fixed" | "not_doing">("fixed");
  const [on, setOn] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async (path: string, body: Record<string, unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await api(path, { method: "POST", body: { organisationId, ...body } });
      setClosing(null);
      setNote("");
      setOn("");
      onChanged();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={ui.stack}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className={ui.tableWrap}>
        <table className={`${ui.table} ${ui.stackOnPhone}`}>
          <thead>
            <tr>
              <th>Rating</th>
              <th>What</th>
              <th>Assessor&apos;s comment</th>
              <th>Do by</th>
              {showVisit ? <th>Visit</th> : <th>Closed</th>}
              <th />
            </tr>
          </thead>
          <tbody>
            {findings.map((finding) => (
              <tr key={finding.id}>
                <td data-label="Rating">
                  <Rating rating={finding.rating} />
                </td>
                <td data-label="What">
                  {what(finding)}
                  {finding.part !== "assessment" ? <div className={ui.muted}>{PART_WORDS[finding.part]}</div> : null}
                </td>
                <td data-label="Assessor's comment">{finding.comment ?? "—"}</td>
                <td data-label="Do by">
                  {finding.dueOn ? formatDate(finding.dueOn) : finding.open ? "Before the next visit" : "—"}
                  {finding.overdue ? (
                    <>
                      {" "}
                      <Badge tone="red">Overdue</Badge>
                    </>
                  ) : null}
                </td>
                {showVisit ? (
                  <td data-label="Visit">{finding.assessedOn ? formatDate(finding.assessedOn) : "—"}</td>
                ) : (
                  <td data-label="Closed">
                    {finding.closedOn ? `${finding.closedHow === "fixed" ? "Fixed" : "Not doing"} ${formatDate(finding.closedOn)}${finding.closedNote ? `: ${finding.closedNote}` : ""}` : "—"}
                  </td>
                )}
                <td>
                  {finding.open && closing !== finding.id ? (
                    <Button size="small" variant="secondary" disabled={busy} onClick={() => (setClosing(finding.id), setHow("fixed"), setError(null))}>
                      Close
                    </Button>
                  ) : null}
                  {canReopen && finding.closedOn ? (
                    <Button size="small" variant="secondary" disabled={busy} onClick={() => void send(`/api/farming/dairy-findings/${finding.id}/reopen`, {})}>
                      Open again
                    </Button>
                  ) : null}
                  {closing === finding.id ? (
                    <div className={ui.stack}>
                      <Field label="How">
                        <select value={how} onChange={(event) => setHow(event.target.value === "not_doing" ? "not_doing" : "fixed")}>
                          <option value="fixed">Fixed</option>
                          <option value="not_doing">Not doing it</option>
                        </select>
                      </Field>
                      <Field label="When" hint="Left empty, today.">
                        <input type="date" value={on} onChange={(event) => setOn(event.target.value)} />
                      </Field>
                      <Field label={how === "not_doing" ? "Why not" : "Note"}>
                        <input value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} placeholder={how === "not_doing" ? "e.g. we chose not to take part" : "e.g. face plate replaced"} />
                      </Field>
                      <div className={ui.actions}>
                        <Button size="small" disabled={busy || (how === "not_doing" && !note.trim())} onClick={() => void send(`/api/farming/dairy-findings/${finding.id}/close`, { how, on: on || undefined, note: note || undefined })}>
                          {busy ? "Saving…" : "Save"}
                        </Button>
                        <Button size="small" variant="secondary" disabled={busy} onClick={() => setClosing(null)}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AddAssessment({ organisationId, farmId, onDone }: { organisationId: string; farmId: string; onDone: (id: string | null) => void }) {
  const [form, setForm] = useState({ assessedOn: "", supplyNumber: "", visitType: "", assessor: "", overallResult: "", verificationOutcome: "", reverifyBy: "", auditOutcome: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (name: keyof typeof form) => (event: { target: { value: string } }) => setForm({ ...form, [name]: event.target.value });
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const body = Object.fromEntries(Object.entries(form).map(([name, value]) => [name, value.trim() === "" ? undefined : value.trim()]));
      const saved = await api<{ assessment: DairyAssessmentSummary }>(`/api/farming/farms/${farmId}/dairy-assessments`, { method: "POST", body: { organisationId, ...body } });
      onDone(saved.assessment.id);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={ui.stack}>
      <Field label="Visit date">
        <input type="date" value={form.assessedOn} onChange={set("assessedOn")} />
      </Field>
      <Field label="Supply number" hint="The farm dairy's number with the dairy company.">
        <input value={form.supplyNumber} maxLength={20} onChange={set("supplyNumber")} />
      </Field>
      <Field label="Type of visit" hint="As the report calls it, e.g. Full Assessment.">
        <input value={form.visitType} maxLength={100} onChange={set("visitType")} />
      </Field>
      <Field label="Assessor">
        <input value={form.assessor} maxLength={100} onChange={set("assessor")} />
      </Field>
      <Field label="Overall result" hint="e.g. Satisfactory.">
        <input value={form.overallResult} maxLength={100} onChange={set("overallResult")} />
      </Field>
      <Field label="Co-op verification outcome" hint="If the co-op's programme was verified at the visit, e.g. Verified Incomplete.">
        <input value={form.verificationOutcome} maxLength={200} onChange={set("verificationOutcome")} />
      </Field>
      <Field label="Re-verify by" hint="If the report gives a date.">
        <input type="date" value={form.reverifyBy} onChange={set("reverifyBy")} />
      </Field>
      <Field label="Customer audit outcome" hint="If a customer incentive audit was done at the visit, in the report's words.">
        <input value={form.auditOutcome} maxLength={200} onChange={set("auditOutcome")} />
      </Field>
      <Field label="Note">
        <input value={form.note} maxLength={500} onChange={set("note")} />
      </Field>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className={ui.actions}>
        <Button disabled={busy || !form.assessedOn || (!form.overallResult.trim() && !form.verificationOutcome.trim() && !form.auditOutcome.trim())} onClick={() => void save()}>
          {busy ? "Saving…" : "Save, then add findings"}
        </Button>
        <Button variant="secondary" disabled={busy} onClick={() => onDone(null)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function AssessmentDetail({ organisationId, id, canEdit, onChanged, onRemoved }: { organisationId: string; id: string; canEdit: boolean; onChanged: () => void; onRemoved: () => void }) {
  const assessment = useApiData<DairyAssessmentSummary & { items: DairyFinding[] }>(`/api/farming/dairy-assessments/${id}`, { organisationId });
  const [removing, setRemoving] = useState(false);
  const [reason, setReason] = useState("");
  const [adding, setAdding] = useState(false);
  const [finding, setFinding] = useState<{ part: FindingPart; section: string; item: string; rating: string; comment: string; actionBy: string }>({ part: "assessment", section: "", item: "", rating: "minor", comment: "", actionBy: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const data = assessment.data;
  const post = async (path: string, body: Record<string, unknown>, then: () => void) => {
    setBusy(true);
    setError(null);
    try {
      await api(path, { method: "POST", body: { organisationId, ...body } });
      then();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  const changed = () => (assessment.reload(), onChanged());
  if (assessment.error) return <Notice tone="error">{assessment.error}</Notice>;
  if (!data) return <p className={ui.muted}>Loading…</p>;
  const active = data.status === "active";
  return (
    <Card
      title={`Dairy assessment, ${formatDate(data.assessedOn)}`}
      description={`${[data.supplyNumber ? `Supply number ${data.supplyNumber}` : null, data.visitType, data.assessor].filter(Boolean).join(" · ")}${data.supplyNumber || data.visitType || data.assessor ? " · " : ""}added by ${data.createdByEmail}${data.source === "ai" ? " through an AI connection" : ""} on ${formatDateTime(data.createdAt)}`}
      actions={
        canEdit && active && !removing ? (
          <div className={ui.actions}>
            {!adding ? (
              <Button size="small" variant="secondary" onClick={() => setAdding(true)}>
                Add a finding
              </Button>
            ) : null}
            <Button size="small" variant="danger" onClick={() => setRemoving(true)}>
              Remove
            </Button>
          </div>
        ) : null
      }
    >
      <div className={ui.stack}>
        {data.overallResult ? <p>Overall: {data.overallResult}</p> : null}
        {data.sectionGrades.length ? <p>{data.sectionGrades.map((grade) => `${grade.section}: ${grade.grade}`).join(" · ")}</p> : null}
        {data.verificationOutcome ? (
          <p>
            Co-op verification: {data.verificationOutcome}
            {data.reverifyBy ? ` (re-verify by ${formatDate(data.reverifyBy)})` : ""}
          </p>
        ) : null}
        {data.auditOutcome ? <p>Customer audit: {data.auditOutcome}</p> : null}
        {data.note ? <p>{data.note}</p> : null}
        {data.status === "removed" ? <Notice tone="warning">Removed: {data.removedReason}</Notice> : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        {removing ? (
          <div className={ui.stack}>
            <Field label="Why remove it?" hint="It's kept, marked removed with this reason, and its findings are no longer listed.">
              <input value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} placeholder="e.g. saved on the wrong farm" />
            </Field>
            <div className={ui.actions}>
              <Button variant="danger" disabled={busy || !reason.trim()} onClick={() => void post(`/api/farming/dairy-assessments/${id}/remove`, { reason }, onRemoved)}>
                {busy ? "Removing…" : "Remove this assessment"}
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => setRemoving(false)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : null}
        {adding ? (
          <div className={ui.stack}>
            <Field label="Part of the visit">
              <select value={finding.part} onChange={(event) => { const part = FINDING_PARTS.find((entry) => entry === event.target.value) ?? "assessment"; setFinding({ ...finding, part, rating: RATINGS[part][0] }); }}>
                {FINDING_PARTS.map((part) => (
                  <option key={part} value={part}>
                    {PART_WORDS[part]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Section" hint="e.g. Premise Hygiene.">
              <input value={finding.section} maxLength={100} onChange={(event) => setFinding({ ...finding, section: event.target.value })} />
            </Field>
            <Field label="Item" hint="e.g. Tanker Roadways.">
              <input value={finding.item} maxLength={150} onChange={(event) => setFinding({ ...finding, item: event.target.value })} />
            </Field>
            <Field label="Rating">
              <select value={finding.rating} onChange={(event) => setFinding({ ...finding, rating: event.target.value })}>
                {RATINGS[finding.part].map((rating) => (
                  <option key={rating} value={rating}>
                    {RATING_WORDS[rating]}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Assessor's comment">
              <textarea value={finding.comment} maxLength={2000} rows={3} onChange={(event) => setFinding({ ...finding, comment: event.target.value })} />
            </Field>
            <Field label="Do by" hint="If the report gives a date.">
              <input type="date" value={finding.actionBy} onChange={(event) => setFinding({ ...finding, actionBy: event.target.value })} />
            </Field>
            <div className={ui.actions}>
              <Button
                disabled={busy || !finding.item.trim()}
                onClick={() =>
                  void post(`/api/farming/dairy-assessments/${id}/findings`, { part: finding.part, section: finding.section || undefined, item: finding.item, rating: finding.rating, comment: finding.comment || undefined, actionBy: finding.actionBy || undefined }, () => {
                    setFinding({ ...finding, item: "", comment: "", actionBy: "" });
                    changed();
                  })
                }
              >
                {busy ? "Saving…" : "Add finding"}
              </Button>
              <Button variant="secondary" disabled={busy} onClick={() => setAdding(false)}>
                Done
              </Button>
            </div>
          </div>
        ) : null}
        {data.items.length ? <FindingRows organisationId={organisationId} findings={active ? data.items : data.items.map((item) => ({ ...item, open: false }))} showVisit={false} canReopen={canEdit && active} onChanged={changed} /> : <p className={ui.muted}>No findings saved for this visit.</p>}
        <RecordExtrasPanel organisationId={organisationId} recordType="dairy_assessment" recordId={id} title="Report, files and notes" />
      </div>
    </Card>
  );
}
