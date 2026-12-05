"use client";

import { useState } from "react";
import { AccountSelect, Money, useAccounts } from "@/components/books";
import { DateInput } from "@/components/date-input";
import { useApiData } from "@/components/hooks";
import { RecordExtrasPanel } from "@/components/records/record-extras";
import { Badge, Button, Card, Empty, Field, Notice, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage, newIdempotencyKey } from "@/lib/client/api";
import { formatDate, todayInBrowser } from "@/lib/format";
import type { Batch, BatchItem } from "@/lib/workshop/batches";
import { SPLIT_METHODS, SPLIT_WORDS, type SplitMethod } from "@/lib/workshop/cost-rules";
import type { CostLine, CostSplit, JobCost, WorkInProgress } from "@/lib/workshop/costs";
import type { Job, JobBatchLine, JobEvent, JobProduct, WorkshopSettings } from "@/lib/workshop/jobs";
import { BATCH_WORDS, type BatchKind, PRODUCT_KIND_WORDS, PRODUCT_KINDS, RECORDED_STAGES, type RecordedStage, type Stage, STAGE_WORDS, STAGES, WAITING_WORDS } from "@/lib/workshop/rules";

/*
 * Workshop (WK1-WK16): each made-to-order job under what it's waiting on,
 * the oldest first; a job's stages with their days; pieces sent away for
 * casting or plating in batches, and what came back. Most stages are worked
 * out from the shop, the books and the batches; a person records only the
 * ones nothing else can tell.
 */

type JobDetail = Job & { events: JobEvent[]; batches: JobBatchLine[]; kit: Pick<Job, "id" | "orderName" | "description"> | null; costs: JobCost[]; costTotal: string; inWorkInProgress: string };
type BatchDetail = Batch & { items: BatchItem[] };
type View = "jobs" | "batches" | "costs" | "setup";
type Costs = { setUp: false } | { setUp: true; workInProgress: WorkInProgress; lines: CostLine[]; splits: CostSplit[] };
const VIEW_WORDS: Record<View, string> = { jobs: "Jobs", batches: "Casting and plating", costs: "Costs", setup: "Set-up" };

const jobTitle = (job: Pick<Job, "orderName" | "description">) => (job.orderName ? `${job.orderName} · ${job.description}` : job.description);
const sendableTo = (job: Job): BatchKind | null => (job.waitingOn === "sent_to_casting" ? "casting" : job.waitingOn === "sent_to_plating" ? "plating" : null);

export function Workshop({ organisationId }: { organisationId: string }) {
  const { can } = useWorkspace();
  const canEdit = can("bookkeeper");
  const settings = useApiData<{ settings: WorkshopSettings }>("/api/workshop/settings", { organisationId });
  const [view, setView] = useState<View>("jobs");
  if (settings.error) return <Notice tone="error">{settings.error}</Notice>;
  if (!settings.data) return null;
  if (!settings.data.settings.enabled) return <Empty picture="inspect">Workshop is turned off for this organisation. An admin can turn it on in Settings › Modules.</Empty>;
  return (
    <div className={ui.stack}>
      <div className={ui.row}>
        {(["jobs", "batches", "costs", "setup"] as const).map((name) => (
          <Button key={name} size="small" variant={view === name ? "primary" : "secondary"} onClick={() => setView(name)}>
            {VIEW_WORDS[name]}
          </Button>
        ))}
      </div>
      {view === "jobs" ? <Jobs organisationId={organisationId} canEdit={canEdit} /> : null}
      {view === "batches" ? <Batches organisationId={organisationId} canEdit={canEdit} /> : null}
      {view === "costs" ? <CostsView organisationId={organisationId} canEdit={canEdit} /> : null}
      {view === "setup" ? <SetUp organisationId={organisationId} canEdit={canEdit} canAdmin={can("admin")} settings={settings.data.settings} onChanged={settings.reload} /> : null}
    </div>
  );
}

function Jobs({ organisationId, canEdit }: { organisationId: string; canEdit: boolean }) {
  const [state, setState] = useState<"open" | "done" | "cancelled">("open");
  const [search, setSearch] = useState("");
  const jobs = useApiData<{ jobs: Job[] }>("/api/workshop/jobs", { organisationId, state, search: search.trim() === "" ? null : search.trim() });
  const [open, setOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const list = jobs.data?.jobs ?? [];
  // Open jobs sit under what they're waiting on, in the order the stages run; the rest are one list.
  const groups: { key: string; title: string; jobs: Job[] }[] =
    state === "open"
      ? STAGES.map((stage) => ({ key: stage, title: WAITING_WORDS[stage], jobs: list.filter((job) => job.waitingOn === stage) })).filter((group) => group.jobs.length > 0)
      : list.length > 0
        ? [{ key: state, title: state === "done" ? "Done" : "Cancelled", jobs: list }]
        : [];
  const pickedJobs = list.filter((job) => picked.includes(job.id));
  const pickedKind = pickedJobs.length > 0 ? sendableTo(pickedJobs[0]) : null;
  const toggle = (job: Job) => {
    const kind = sendableTo(job);
    if (!kind) return;
    // A batch is one kind: picking a piece for the other kind starts again.
    if (picked.includes(job.id)) setPicked(picked.filter((id) => id !== job.id));
    else setPicked(pickedKind && pickedKind !== kind ? [job.id] : [...picked, job.id]);
  };
  const changed = () => {
    setPicked([]);
    jobs.reload();
  };
  return (
    <div className={ui.stack}>
      <Card
        title="Jobs"
        description="Each job sits under what it's waiting on, the longest wait first."
        actions={
          canEdit && !adding ? (
            <Button size="small" variant="secondary" onClick={() => setAdding(true)}>
              Add a job by hand
            </Button>
          ) : null
        }
      >
        <div className={ui.stack}>
          <div className={ui.row}>
            <Field label="Show">
              <select value={state} onChange={(event) => setState(event.target.value as typeof state)}>
                <option value="open">Open</option>
                <option value="done">Done</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </Field>
            <Field label="Find" hint="Order number, customer or what's being made.">
              <input value={search} maxLength={100} onChange={(event) => setSearch(event.target.value)} />
            </Field>
          </div>
          {adding ? (
            <AddJob
              organisationId={organisationId}
              onDone={(id) => {
                setAdding(false);
                if (id) setOpen(id);
                jobs.reload();
              }}
            />
          ) : null}
          {jobs.error ? <Notice tone="error">{jobs.error}</Notice> : null}
          {jobs.data && groups.length === 0 ? (
            <Empty picture="inspect">{state === "open" ? "No open jobs. Jobs are made from the shop's orders as they come in, or add one by hand." : "Nothing here."}</Empty>
          ) : null}
        </div>
      </Card>
      {canEdit && pickedKind ? <SendBatch organisationId={organisationId} kind={pickedKind} jobs={pickedJobs} onCancel={() => setPicked([])} onSent={changed} /> : null}
      {groups.map((group) => (
        <Card key={group.key} title={`${group.title} (${group.jobs.length})`}>
          <div className={ui.stack}>
            {group.jobs.map((job) => (
              <div key={job.id} className={ui.stack}>
                <div className={ui.row}>
                  {canEdit && sendableTo(job) ? <input type="checkbox" aria-label={`Send ${jobTitle(job)} in a batch`} checked={picked.includes(job.id)} onChange={() => toggle(job)} /> : null}
                  <Button size="small" variant="secondary" onClick={() => setOpen(open === job.id ? null : job.id)}>
                    {jobTitle(job)}
                  </Button>
                  {job.contactName ? <span>{job.contactName}</span> : null}
                  {job.kind === "kit" ? <Badge tone="blue">Kit</Badge> : null}
                  {job.metal ? <Badge tone="neutral">{job.metal}</Badge> : null}
                  {job.redo ? <Badge tone="amber">{`${BATCH_WORDS[job.redo]} to redo`}</Badge> : null}
                  {job.late ? <Badge tone="red">Late</Badge> : null}
                  {job.daysAtStage !== null && job.state === "open" ? <span>{job.daysAtStage === 0 ? "today" : `${job.daysAtStage} day${job.daysAtStage === 1 ? "" : "s"}`}</span> : null}
                  {job.photos > 0 ? <span>{`${job.photos} photo${job.photos === 1 ? "" : "s"}`}</span> : null}
                </div>
                {open === job.id ? <JobCard organisationId={organisationId} jobId={job.id} canEdit={canEdit} onChanged={jobs.reload} /> : null}
              </div>
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}

function JobCard({ organisationId, jobId, canEdit, onChanged }: { organisationId: string; jobId: string; canEdit: boolean; onChanged: () => void }) {
  const detail = useApiData<JobDetail>(`/api/workshop/jobs/${jobId}`, { organisationId });
  const [on, setOn] = useState(todayInBrowser());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const job = detail.data;
  const act = async (path: string, body: Record<string, unknown>, method: "POST" | "PATCH" = "POST") => {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/workshop/jobs/${jobId}${path}`, { method, body: { organisationId, ...body } });
      detail.reload();
      onChanged();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  if (detail.error) return <Notice tone="error">{detail.error}</Notice>;
  if (!job) return null;
  const recordable = (stage: Stage): stage is RecordedStage => (RECORDED_STAGES as readonly string[]).includes(stage);
  // An impression for a piece that uses a kit is recorded on the kit, so every piece using it follows.
  const onKit = (stage: Stage) => job.kind === "piece" && job.kit !== null && (stage === "kit_sent" || stage === "impression_received");
  return (
    <div className={ui.stack}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {job.kit ? <p>{`Uses the kit on ${jobTitle(job.kit)}.`}</p> : null}
      {job.kind === "kit" && job.piecesUsingKit > 0 ? <p>{`${job.piecesUsingKit} piece${job.piecesUsingKit === 1 ? " uses" : "s use"} this kit.`}</p> : null}
      {job.invoiceNumber ? <p>{`Invoice ${job.invoiceNumber}`}</p> : null}
      {job.promisedOn ? <p>{`Promised by ${formatDate(job.promisedOn)}`}</p> : null}
      {job.note ? <p>{job.note}</p> : null}
      {job.status === "removed" ? <Notice tone="info">{`Removed: ${job.removedReason ?? ""}`}</Notice> : null}
      <div className={ui.tableWrap}>
      <table className={`${ui.table} ${ui.stackOnPhone}`}>
        <thead>
          <tr>
            <th>Stage</th>
            <th>Day</th>
            <th>From</th>
            {canEdit ? <th aria-label="Actions" /> : null}
          </tr>
        </thead>
        <tbody>
          {job.stages.map((entry) => (
            <tr key={entry.stage}>
              <td data-label="Stage">{STAGE_WORDS[entry.stage]}</td>
              <td data-label="Day">{entry.on ? formatDate(entry.on) : "—"}</td>
              <td data-label="From">{entry.how === "recorded" ? "Recorded" : entry.how === "worked_out" ? "Worked out" : ""}</td>
              {canEdit ? (
                <td data-label="">
                  {job.status === "active" && recordable(entry.stage) && !onKit(entry.stage) ? (
                    entry.how === "recorded" ? (
                      <Button size="small" variant="secondary" disabled={busy} onClick={() => act("/undo-stage", { stage: entry.stage })}>
                        Undo
                      </Button>
                    ) : entry.stage === job.waitingOn || entry.on ? (
                      <Button size="small" variant={entry.stage === job.waitingOn ? "primary" : "secondary"} disabled={busy} onClick={() => act("/stage", { stage: entry.stage, on })}>
                        {entry.on ? "Correct the day" : "Record"}
                      </Button>
                    ) : null
                  ) : null}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      {canEdit && job.status === "active" ? (
        <div className={ui.row}>
          <Field label="Day for a stage you record">
            <DateInput value={on} onChange={(event) => setOn(event.target.value)} />
          </Field>
          <Field label="Metal">
            <input defaultValue={job.metal ?? ""} maxLength={60} onBlur={(event) => (event.target.value.trim() !== (job.metal ?? "") ? act("", { metal: event.target.value.trim() === "" ? null : event.target.value.trim() }, "PATCH") : undefined)} />
          </Field>
          {job.kind === "piece" ? (
            <Field label="Plated">
              <select value={job.plated ? "yes" : "no"} disabled={busy} onChange={(event) => act("", { plated: event.target.value === "yes" }, "PATCH")}>
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </select>
            </Field>
          ) : null}
          <Field label="Promised by">
            <DateInput value={job.promisedOn ?? ""} onChange={(event) => act("", { promisedOn: event.target.value === "" ? null : event.target.value }, "PATCH")} />
          </Field>
        </div>
      ) : null}
      {job.batches.length > 0 ? (
        <div className={ui.tableWrap}>
        <table className={`${ui.table} ${ui.stackOnPhone}`}>
          <thead>
            <tr>
              <th>Batch</th>
              <th>Sent</th>
              <th>Back</th>
              <th>Weight</th>
            </tr>
          </thead>
          <tbody>
            {job.batches.map((line) => (
              <tr key={line.batchId}>
                <td data-label="Batch">{BATCH_WORDS[line.kind]}</td>
                <td data-label="Sent">{formatDate(line.sentOn)}</td>
                <td data-label="Back">{line.receivedOn ? `${formatDate(line.receivedOn)}${line.outcome === "redo" ? `, to redo${line.outcomeNote ? `: ${line.outcomeNote}` : ""}` : ""}` : "Away"}</td>
                <td data-label="Weight">{line.weightGrams ? `${line.weightGrams} g${line.weightSource === "photo" ? " (read from a photo)" : ""}` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      ) : null}
      {job.costs.length > 0 ? (
        <div className={ui.tableWrap}>
          <table className={`${ui.table} ${ui.stackOnPhone}`}>
            <thead>
              <tr>
                <th>Cost</th>
                <th>Bill</th>
                <th>Amount</th>
                <th>Where it is</th>
              </tr>
            </thead>
            <tbody>
              {job.costs.map((cost) => (
                <tr key={cost.splitId}>
                  <td data-label="Cost">{cost.description}</td>
                  <td data-label="Bill">{`${cost.contactName} ${cost.supplierInvoiceNumber}, ${formatDate(cost.billDate)}`}</td>
                  <td data-label="Amount">
                    <Money value={cost.amount} />
                  </td>
                  <td data-label="Where it is">{cost.movedOn ? `Cost of sales since ${formatDate(cost.movedOn)}` : "Work in progress"}</td>
                </tr>
              ))}
              <tr>
                <td data-label="Cost">Total</td>
                <td data-label="Bill" />
                <td data-label="Amount">
                  <Money value={job.costTotal} />
                </td>
                <td data-label="Where it is" />
              </tr>
            </tbody>
          </table>
        </div>
      ) : null}
      <RecordExtrasPanel organisationId={organisationId} recordType="workshop_job" recordId={job.id} title="Photos, notes and history" />
      {canEdit && job.status === "active" ? (
        reason === null ? (
          <div>
            <Button size="small" variant="secondary" onClick={() => setReason("")}>
              Remove this job
            </Button>
          </div>
        ) : (
          <div className={ui.row}>
            <Field label="Why it's being removed">
              <input value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} />
            </Field>
            <Button size="small" variant="danger" disabled={busy || reason.trim() === ""} onClick={() => act("/remove", { reason: reason.trim() })}>
              Remove
            </Button>
            <Button size="small" variant="secondary" onClick={() => setReason(null)}>
              Keep it
            </Button>
          </div>
        )
      ) : null}
    </div>
  );
}

function AddJob({ organisationId, onDone }: { organisationId: string; onDone: (id: string | null) => void }) {
  const [form, setForm] = useState({ description: "", metal: "", kind: "piece", plated: "no", promisedOn: "" });
  const [key] = useState(() => newIdempotencyKey("workshop-job"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const saved = await api<{ job: Job }>("/api/workshop/jobs", {
        method: "POST",
        body: { organisationId, kind: form.kind, description: form.description.trim(), metal: form.metal.trim() || undefined, plated: form.plated === "yes", promisedOn: form.promisedOn || undefined, idempotencyKey: key },
      });
      onDone(saved.job.id);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={ui.stack}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Field label="What's being made" hint="For an order taken outside the shop. Jobs for shop orders are made on their own.">
        <input value={form.description} maxLength={500} onChange={(event) => setForm({ ...form, description: event.target.value })} />
      </Field>
      <div className={ui.row}>
        <Field label="Kind">
          <select value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value })}>
            <option value="piece">A piece to make</option>
            <option value="kit">A kit</option>
          </select>
        </Field>
        <Field label="Metal">
          <input value={form.metal} maxLength={60} onChange={(event) => setForm({ ...form, metal: event.target.value })} />
        </Field>
        <Field label="Plated">
          <select value={form.plated} onChange={(event) => setForm({ ...form, plated: event.target.value })}>
            <option value="no">No</option>
            <option value="yes">Yes</option>
          </select>
        </Field>
        <Field label="Promised by">
          <DateInput value={form.promisedOn} onChange={(event) => setForm({ ...form, promisedOn: event.target.value })} />
        </Field>
      </div>
      <div className={ui.row}>
        <Button size="small" disabled={busy || form.description.trim() === ""} onClick={save}>
          Add the job
        </Button>
        <Button size="small" variant="secondary" onClick={() => onDone(null)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function SendBatch({ organisationId, kind, jobs, onCancel, onSent }: { organisationId: string; kind: BatchKind; jobs: Job[]; onCancel: () => void; onSent: () => void }) {
  const [sentOn, setSentOn] = useState(todayInBrowser());
  const [note, setNote] = useState<string | null>(null);
  const [cantGo, setCantGo] = useState<string[]>([]);
  const [key] = useState(() => newIdempotencyKey("workshop-batch"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const jobIds = jobs.map((job) => job.id);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  const draft = () =>
    run(async () => {
      const drafted = await api<{ note: string; cantGo: string[] }>("/api/workshop/batches/draft-note", { method: "POST", body: { organisationId, kind, jobIds } });
      setNote(drafted.note);
      setCantGo(drafted.cantGo);
    });
  const send = () =>
    run(async () => {
      await api("/api/workshop/batches", { method: "POST", body: { organisationId, kind, jobIds, sentOn, note: note ?? undefined, idempotencyKey: key } });
      onSent();
    });
  return (
    <Card title={`${BATCH_WORDS[kind]} batch: ${jobs.length} piece${jobs.length === 1 ? "" : "s"}`} description="The pieces you've ticked go away together. Draft the note to go with them, change it if you need to, then save.">
      <div className={ui.stack}>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {cantGo.length > 0 ? <Notice tone="info">{cantGo.join(" ")}</Notice> : null}
        <Field label="Day sent">
          <DateInput value={sentOn} onChange={(event) => setSentOn(event.target.value)} />
        </Field>
        {note !== null ? (
          <Field label="Note to go with it">
            <textarea value={note} rows={Math.min(16, note.split("\n").length + 2)} maxLength={4000} onChange={(event) => setNote(event.target.value)} />
          </Field>
        ) : null}
        <div className={ui.row}>
          <Button size="small" variant="secondary" disabled={busy} onClick={draft}>
            {note === null ? "Draft the note" : "Draft it again"}
          </Button>
          <Button size="small" disabled={busy} onClick={send}>
            Save as sent
          </Button>
          <Button size="small" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
    </Card>
  );
}

function Batches({ organisationId, canEdit }: { organisationId: string; canEdit: boolean }) {
  const batches = useApiData<{ batches: Batch[] }>("/api/workshop/batches", { organisationId });
  const [open, setOpen] = useState<string | null>(null);
  const list = batches.data?.batches ?? [];
  return (
    <Card title="Casting and plating batches" description="Pieces sent away together, the latest first. To send a batch, tick pieces on the Jobs list.">
      <div className={ui.stack}>
        {batches.error ? <Notice tone="error">{batches.error}</Notice> : null}
        {batches.data && list.length === 0 ? <Empty picture="inspect">No batches yet.</Empty> : null}
        {list.map((batch) => (
          <div key={batch.id} className={ui.stack}>
            <div className={ui.row}>
              <Button size="small" variant="secondary" onClick={() => setOpen(open === batch.id ? null : batch.id)}>
                {`${BATCH_WORDS[batch.kind]}, sent ${formatDate(batch.sentOn)}`}
              </Button>
              {batch.contactName ? <span>{batch.contactName}</span> : null}
              <Badge tone={batch.allBack ? "green" : "amber"}>{batch.allBack ? "All back" : `${batch.back} of ${batch.pieces} back`}</Badge>
            </div>
            {open === batch.id ? <BatchCard organisationId={organisationId} batchId={batch.id} canEdit={canEdit} onChanged={batches.reload} /> : null}
          </div>
        ))}
      </div>
    </Card>
  );
}

type Receiving = Record<string, { outcome: "" | "back" | "redo"; weightGrams: string; note: string }>;

function BatchCard({ organisationId, batchId, canEdit, onChanged }: { organisationId: string; batchId: string; canEdit: boolean; onChanged: () => void }) {
  const detail = useApiData<BatchDetail>(`/api/workshop/batches/${batchId}`, { organisationId });
  const [receivedOn, setReceivedOn] = useState(todayInBrowser());
  const [rows, setRows] = useState<Receiving>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const batch = detail.data;
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      detail.reload();
      onChanged();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  if (detail.error) return <Notice tone="error">{detail.error}</Notice>;
  if (!batch) return null;
  const row = (jobId: string) => rows[jobId] ?? { outcome: "", weightGrams: "", note: "" };
  const set = (jobId: string, change: Partial<Receiving[string]>) => setRows({ ...rows, [jobId]: { ...row(jobId), ...change } });
  const items = batch.items
    .map((item) => ({ item, entry: row(item.jobId) }))
    .filter(({ entry }) => entry.outcome !== "" || entry.weightGrams.trim() !== "")
    .map(({ item, entry }) => ({
      jobId: item.jobId,
      outcome: entry.outcome === "" ? undefined : entry.outcome,
      note: entry.note.trim() || undefined,
      weightGrams: entry.weightGrams.trim() || undefined,
      weightSource: entry.weightGrams.trim() ? "typed" : undefined,
    }));
  const save = () =>
    run(async () => {
      await api(`/api/workshop/batches/${batchId}/receive`, { method: "POST", body: { organisationId, receivedOn, items } });
      setRows({});
    });
  const editable = canEdit && batch.status === "active";
  return (
    <div className={ui.stack}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {batch.status === "removed" ? <Notice tone="info">{`Removed: ${batch.removedReason ?? ""}`}</Notice> : null}
      {batch.note ? <pre>{batch.note}</pre> : null}
      <div className={ui.tableWrap}>
      <table className={`${ui.table} ${ui.stackOnPhone}`}>
        <thead>
          <tr>
            <th>Piece</th>
            <th>Metal</th>
            <th>Back</th>
            <th>Weight (g)</th>
            {editable ? <th>Record</th> : null}
          </tr>
        </thead>
        <tbody>
          {batch.items.map((item) => (
            <tr key={item.jobId}>
              <td data-label="Piece">{`${jobTitle(item)}${item.contactName ? ` · ${item.contactName}` : ""}`}</td>
              <td data-label="Metal">{item.metal ?? "—"}</td>
              <td data-label="Back">{item.receivedOn ? `${formatDate(item.receivedOn)}${item.outcome === "redo" ? `, to redo${item.outcomeNote ? `: ${item.outcomeNote}` : ""}` : ""}` : "Away"}</td>
              <td data-label="Weight (g)">{item.weightGrams ? `${item.weightGrams}${item.weightSource === "photo" ? " (from a photo)" : ""}` : "—"}</td>
              {editable ? (
                <td data-label="Record">
                  <div className={ui.row}>
                    {item.receivedOn ? null : (
                      <select aria-label={`How ${jobTitle(item)} came back`} value={row(item.jobId).outcome} onChange={(event) => set(item.jobId, { outcome: event.target.value as Receiving[string]["outcome"] })}>
                        <option value="">Still away</option>
                        <option value="back">Back, right</option>
                        <option value="redo">Back, to redo</option>
                      </select>
                    )}
                    <input aria-label={`Weight of ${jobTitle(item)} in grams`} inputMode="decimal" placeholder="grams" size={7} value={row(item.jobId).weightGrams} onChange={(event) => set(item.jobId, { weightGrams: event.target.value })} />
                    {row(item.jobId).outcome === "redo" ? <input aria-label={`Why ${jobTitle(item)} has to be redone`} placeholder="why" maxLength={500} value={row(item.jobId).note} onChange={(event) => set(item.jobId, { note: event.target.value })} /> : null}
                  </div>
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      {editable ? (
        <div className={ui.row}>
          <Field label="Day they came back">
            <DateInput value={receivedOn} onChange={(event) => setReceivedOn(event.target.value)} />
          </Field>
          <Button size="small" disabled={busy || items.length === 0} onClick={save}>
            Save
          </Button>
          {batch.back === 0 ? (
            reason === null ? (
              <Button size="small" variant="secondary" onClick={() => setReason("")}>
                Remove this batch
              </Button>
            ) : (
              <>
                <input aria-label="Why the batch is being removed" placeholder="why" maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
                <Button size="small" variant="danger" disabled={busy || reason.trim() === ""} onClick={() => run(() => api(`/api/workshop/batches/${batchId}/remove`, { method: "POST", body: { organisationId, reason: reason.trim() } }))}>
                  Remove
                </Button>
              </>
            )
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function SetUp({ organisationId, canEdit, canAdmin, settings, onChanged }: { organisationId: string; canEdit: boolean; canAdmin: boolean; settings: WorkshopSettings; onChanged: () => void }) {
  const products = useApiData<{ products: JobProduct[] }>("/api/workshop/products", { organisationId });
  const accounts = useAccounts(organisationId);
  const [wipCode, setWipCode] = useState(settings.costing?.wip.code ?? "");
  const [costCode, setCostCode] = useState(settings.costing?.cost.code ?? "");
  const [castingNote, setCastingNote] = useState(settings.castingNote ?? "");
  const [platingNote, setPlatingNote] = useState(settings.platingNote ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setSaid(null);
    try {
      await work();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  const setKind = (productKey: string, kind: string) =>
    run(async () => {
      const result = await api<{ jobsRemoved: number; jobsChanged: number; jobsMade: number }>("/api/workshop/products", { method: "POST", body: { organisationId, productKey, kind } });
      setSaid(`Saved: ${result.jobsMade} job${result.jobsMade === 1 ? "" : "s"} made, ${result.jobsChanged} changed, ${result.jobsRemoved} removed.`);
      products.reload();
    });
  const saveNotes = () =>
    run(async () => {
      await api("/api/workshop/settings", { method: "PATCH", body: { organisationId, castingNote: castingNote.trim() === "" ? null : castingNote, platingNote: platingNote.trim() === "" ? null : platingNote } });
      setSaid("Saved.");
      onChanged();
    });
  const saveAccounts = () =>
    run(async () => {
      await api("/api/workshop/settings", { method: "PATCH", body: { organisationId, wipAccountCode: wipCode === "" ? null : wipCode, costAccountCode: costCode === "" ? null : costCode } });
      setSaid("Saved.");
      onChanged();
    });
  const list = products.data?.products ?? [];
  return (
    <div className={ui.stack}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {said ? <Notice tone="success">{said}</Notice> : null}
      <Card
        title="Costing"
        description="What each job costs sits in a work in progress account until the piece is sent, then moves to cost of sales. Code the caster's and plater's bills to the work in progress account, then put each line on its batch under Costs. Costing is off until both accounts are chosen."
      >
        <div className={ui.stack}>
          <div className={ui.row}>
            <Field label="Work in progress account" hint="An asset account kept for this.">
              {canAdmin ? (
                <AccountSelect accounts={accounts.data?.accounts ?? []} value={wipCode} onChange={setWipCode} filter={(account) => account.accountClass === "asset"} placeholder="None" />
              ) : (
                <span>{settings.costing ? `${settings.costing.wip.code} · ${settings.costing.wip.name}` : "Not chosen"}</span>
              )}
            </Field>
            <Field label="Cost of sales account" hint="An expense account.">
              {canAdmin ? (
                <AccountSelect accounts={accounts.data?.accounts ?? []} value={costCode} onChange={setCostCode} filter={(account) => account.accountClass === "expense"} placeholder="None" />
              ) : (
                <span>{settings.costing ? `${settings.costing.cost.code} · ${settings.costing.cost.name}` : "Not chosen"}</span>
              )}
            </Field>
          </div>
          {canAdmin ? (
            <div>
              <Button size="small" disabled={busy} onClick={saveAccounts}>
                Save the accounts
              </Button>
            </div>
          ) : (
            <p>An admin can change these.</p>
          )}
        </div>
      </Card>
      <Card title="Products" description="Which of the shop's products are pieces to make, which are kits, and which aren't jobs at all (a chain, an add-on). Taken from the name until you choose.">
        <div className={ui.stack}>
          {products.error ? <Notice tone="error">{products.error}</Notice> : null}
          {products.data && list.length === 0 ? <Empty picture="inspect">No order lines have come in from a shop yet.</Empty> : null}
          {list.length > 0 ? (
            <div className={ui.tableWrap}>
            <table className={`${ui.table} ${ui.stackOnPhone}`}>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Order lines</th>
                  <th>Is</th>
                </tr>
              </thead>
              <tbody>
                {list.map((product) => (
                  <tr key={product.productKey}>
                    <td data-label="Product">{product.productKey}</td>
                    <td data-label="Order lines">{product.lines}</td>
                    <td data-label="Is">
                      {canEdit ? (
                        <select aria-label={`What ${product.productKey} is`} value={product.kind} disabled={busy} onChange={(event) => setKind(product.productKey, event.target.value)}>
                          {PRODUCT_KINDS.map((kind) => (
                            <option key={kind} value={kind}>
                              {PRODUCT_KIND_WORDS[kind]}
                            </option>
                          ))}
                        </select>
                      ) : (
                        PRODUCT_KIND_WORDS[product.kind]
                      )}
                      {product.chosen ? "" : " (from the name)"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          ) : null}
        </div>
      </Card>
      <Card title="Standing notes" description="What always goes at the top of the note with a casting or plating batch: your name, how you want pieces returned, anything the caster always needs to know.">
        <div className={ui.stack}>
          <Field label="Casting">
            <textarea value={castingNote} rows={4} maxLength={2000} disabled={!canAdmin} onChange={(event) => setCastingNote(event.target.value)} />
          </Field>
          <Field label="Plating">
            <textarea value={platingNote} rows={4} maxLength={2000} disabled={!canAdmin} onChange={(event) => setPlatingNote(event.target.value)} />
          </Field>
          {canAdmin ? (
            <div>
              <Button size="small" disabled={busy} onClick={saveNotes}>
                Save the notes
              </Button>
            </div>
          ) : (
            <p>An admin can change these.</p>
          )}
        </div>
      </Card>
    </div>
  );
}

function CostsView({ organisationId, canEdit }: { organisationId: string; canEdit: boolean }) {
  const [asAt, setAsAt] = useState(todayInBrowser());
  const costs = useApiData<Costs>("/api/workshop/costs", { organisationId, asAt });
  const batches = useApiData<{ batches: Batch[] }>("/api/workshop/batches", { organisationId });
  const jobs = useApiData<{ jobs: Job[] }>("/api/workshop/jobs", { organisationId, state: "all" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<{ id: string; reason: string } | null>(null);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      costs.reload();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  if (costs.error) return <Notice tone="error">{costs.error}</Notice>;
  const data = costs.data;
  if (!data) return null;
  if (!data.setUp) return <Empty picture="inspect">Costing isn&apos;t set up. An admin chooses the work in progress and cost of sales accounts under Set-up.</Empty>;
  const wip = data.workInProgress;
  const tiesUp = /^-?0+(\.0+)?$/.test(wip.difference);
  return (
    <div className={ui.stack}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Card
        title={`Bills to put on jobs (${data.lines.length})`}
        description={`Approved bill lines coded to ${wip.account.code} ${wip.account.name} that aren't on a job yet. Metal goes by weight across the pieces of that metal in a batch; freight, set-up and other flat charges go evenly per piece.`}
      >
        <div className={ui.stack}>
          {data.lines.length === 0 ? <Empty picture="inspect">Nothing waiting.</Empty> : null}
          {data.lines.map((line) => (
            <SplitLine key={line.billLineId} line={line} batches={batches.data?.batches ?? []} jobs={jobs.data?.jobs ?? []} organisationId={organisationId} canEdit={canEdit} busy={busy} run={run} />
          ))}
        </div>
      </Card>
      <Card title="Work in progress" description="Each unsent job with the cost on it, and how that ties to the account in the ledger.">
        <div className={ui.stack}>
          <Field label="As at" hint="For a past day, it's worked out from what's on jobs now.">
            <DateInput value={asAt} onChange={(event) => setAsAt(event.target.value)} />
          </Field>
          <div className={ui.tableWrap}>
            <table className={`${ui.table} ${ui.stackOnPhone}`}>
              <thead>
                <tr>
                  <th>Job</th>
                  <th>Waiting on</th>
                  <th>Cost</th>
                </tr>
              </thead>
              <tbody>
                {wip.jobs.map((job) => (
                  <tr key={job.jobId}>
                    <td data-label="Job">{`${jobTitle(job)}${job.contactName ? ` · ${job.contactName}` : ""}`}</td>
                    <td data-label="Waiting on">{job.waitingOn ? WAITING_WORDS[job.waitingOn as Stage] : "—"}</td>
                    <td data-label="Cost">
                      <Money value={job.amount} />
                    </td>
                  </tr>
                ))}
                {(
                  [
                    ["On jobs", wip.onJobs],
                    ["On bills, not on a job yet", wip.notOnJobs],
                    [`${wip.account.code} ${wip.account.name} in the ledger`, wip.ledgerBalance],
                  ] as const
                ).map(([label, amount]) => (
                  <tr key={label}>
                    <td data-label="Job">{label}</td>
                    <td data-label="Waiting on" />
                    <td data-label="Cost">
                      <Money value={amount} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {tiesUp ? null : (
            <Notice tone="info">{`The ledger has ${wip.difference} more in ${wip.account.code} ${wip.account.name} than is on jobs and bills here: something else has been posted to that account.`}</Notice>
          )}
        </div>
      </Card>
      <Card title="On jobs" description="Bill lines put on jobs, the latest first.">
        <div className={ui.stack}>
          {data.splits.length === 0 ? <Empty picture="inspect">Nothing yet.</Empty> : null}
          {data.splits.map((split) => (
            <div key={split.id} className={ui.stack}>
              <div className={ui.row}>
                <strong>{`${split.description} · ${split.contactName} ${split.supplierInvoiceNumber}, ${formatDate(split.billDate)}`}</strong>
                <Money value={split.amount} />
                <Badge tone="neutral">{`${SPLIT_WORDS[split.method]}${split.metal ? `: ${split.metal}` : ""}`}</Badge>
                {canEdit && removing?.id !== split.id ? (
                  <Button size="small" variant="secondary" onClick={() => setRemoving({ id: split.id, reason: "" })}>
                    Take it off
                  </Button>
                ) : null}
              </div>
              <p>{split.shares.map((share) => `${jobTitle(share)} ${share.amount}${share.movedOn ? " (in cost of sales)" : ""}`).join("; ")}</p>
              {removing?.id === split.id ? (
                <div className={ui.row}>
                  <input aria-label="Why it's being taken off" placeholder="why" maxLength={500} value={removing.reason} onChange={(event) => setRemoving({ id: split.id, reason: event.target.value })} />
                  <Button
                    size="small"
                    variant="danger"
                    disabled={busy || removing.reason.trim() === ""}
                    onClick={() => run(async () => { await api(`/api/workshop/costs/${split.id}/remove`, { method: "POST", body: { organisationId, reason: removing.reason.trim() } }); setRemoving(null); })}
                  >
                    Take it off
                  </Button>
                  <Button size="small" variant="secondary" onClick={() => setRemoving(null)}>
                    Leave it
                  </Button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function SplitLine({ line, batches, jobs, organisationId, canEdit, busy, run }: { line: CostLine; batches: Batch[]; jobs: Job[]; organisationId: string; canEdit: boolean; busy: boolean; run: (work: () => Promise<unknown>) => Promise<void> }) {
  const [method, setMethod] = useState<SplitMethod>("even");
  const [batchId, setBatchId] = useState("");
  const [jobId, setJobId] = useState("");
  const [metal, setMetal] = useState("");
  const [key] = useState(() => newIdempotencyKey("workshop-cost"));
  const ready = method === "job" ? jobId !== "" : batchId !== "" && (method === "even" || metal.trim() !== "");
  const metals = [...new Set(jobs.map((job) => job.metal).filter((name): name is string => name !== null))].sort();
  return (
    <div className={ui.stack}>
      <div className={ui.row}>
        <strong>{line.description}</strong>
        <span>{`${line.contactName} ${line.supplierInvoiceNumber}, ${formatDate(line.billDate)}`}</span>
        <Money value={line.amount} />
      </div>
      {canEdit ? (
        <div className={ui.row}>
          <Field label="Split">
            <select value={method} onChange={(event) => setMethod(event.target.value as SplitMethod)}>
              {SPLIT_METHODS.map((name) => (
                <option key={name} value={name}>
                  {SPLIT_WORDS[name]}
                </option>
              ))}
            </select>
          </Field>
          {method === "job" ? (
            <Field label="Job">
              <select value={jobId} onChange={(event) => setJobId(event.target.value)}>
                <option value="">Choose a job</option>
                {jobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {jobTitle(job)}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <Field label="Batch">
              <select value={batchId} onChange={(event) => setBatchId(event.target.value)}>
                <option value="">Choose a batch</option>
                {batches.map((batch) => (
                  <option key={batch.id} value={batch.id}>
                    {`${BATCH_WORDS[batch.kind]}, sent ${formatDate(batch.sentOn)} (${batch.pieces} piece${batch.pieces === 1 ? "" : "s"})`}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {method === "weight" ? (
            <Field label="Metal">
              <select value={metal} onChange={(event) => setMetal(event.target.value)}>
                <option value="">Choose a metal</option>
                {metals.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
          <Button
            size="small"
            disabled={busy || !ready}
            onClick={() => run(() => api("/api/workshop/costs", { method: "POST", body: { organisationId, billLineId: line.billLineId, method, batchId: method === "job" ? undefined : batchId, jobId: method === "job" ? jobId : undefined, metal: method === "weight" ? metal : undefined, idempotencyKey: key } }))}
          >
            Put it on
          </Button>
        </div>
      ) : null}
    </div>
  );
}
