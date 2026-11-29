"use client";

import { InfoTip } from "@/components/info-tip";
import { DateInput } from "@/components/date-input";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { CampaignPanel, CampaignSelect } from "@/components/crm-campaigns";
import { EmailOptOut, SendEmail } from "@/components/crm-send-email";
import { SequencePanel } from "@/components/crm-sequences";
import { SimilarRecords } from "@/components/crm-similar";
import { readFileAsBase64 } from "@/components/bank/common";
import { memberName, useBusy, useTeam } from "@/components/crm";
import { LeadSources } from "@/components/crm-lead-sources";
import { useSearchParams } from "next/navigation";
import { useApiData } from "@/components/hooks";
import { ColumnChooser, useShownColumns } from "@/components/shown-columns";
import { Badge, Button, Card, Empty, Field, Notice, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, newIdempotencyKey } from "@/lib/client/api";
import type { SyncedEmail } from "@/lib/crm/mail/service";
import type { Activity, Task } from "@/lib/crm/service";
import { LEAD_SOURCE_LABELS, LEAD_STATUS_LABELS, type Lead, type LeadImportResult } from "@/lib/crm/lead-types";
import { formatDate, formatDateTime } from "@/lib/format";
import leadStyles from "./crm-leads.module.css";

type LeadForm = { firstName: string; lastName: string; companyName: string; email: string; phone: string; jobTitle: string; description: string };

const EMPTY: LeadForm = { firstName: "", lastName: "", companyName: "", email: "", phone: "", jobTitle: "", description: "" };

function fromLead(lead: Lead): LeadForm {
  return {
    firstName: lead.firstName ?? "",
    lastName: lead.lastName ?? "",
    companyName: lead.companyName ?? "",
    email: lead.email ?? "",
    phone: lead.phone ?? "",
    jobTitle: lead.jobTitle ?? "",
    description: lead.description ?? "",
  };
}

const blankToNull = (form: LeadForm) => Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim() === "" ? null : v.trim()]));

function LeadFields({ form, onChange }: { form: LeadForm; onChange: (form: LeadForm) => void }) {
  const field = (key: keyof LeadForm, label: string, type = "text") => (
    <Field label={label}>
      <input type={type} value={form[key]} onChange={(event) => onChange({ ...form, [key]: event.target.value })} />
    </Field>
  );
  return (
    <>
      <div className={ui.inlineForm}>
        {field("firstName", "First name")}
        {field("lastName", "Last name")}
        {field("companyName", "Company")}
        {field("jobTitle", "Job title")}
      </div>
      <div className={ui.inlineForm}>
        {field("email", "Email", "email")}
        {field("phone", "Phone", "tel")}
      </div>
      <Field label="Notes">
        <textarea rows={3} value={form.description} onChange={(event) => onChange({ ...form, description: event.target.value })} />
      </Field>
    </>
  );
}

function NewLead({ organisationId, onDone }: { organisationId: string; onDone: (lead: Lead | null) => void }) {
  const [form, setForm] = useState<LeadForm>(EMPTY);
  const [key] = useState(() => newIdempotencyKey());
  const { busy, error, run } = useBusy();
  function submit(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const result = await api<{ lead: Lead }>("/api/crm/leads", { method: "POST", body: { organisationId, source: "ui", idempotencyKey: key, ...blankToNull(form) } });
      onDone(result.lead);
    });
  }
  return (
    <form onSubmit={submit} style={{ display: "grid", gap: 10 }}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <LeadFields form={form} onChange={setForm} />
      <SimilarRecords organisationId={organisationId} name={form.companyName} email={form.email} phone={form.phone} />
      <span className={ui.rowButtons}>
        <Button type="submit" disabled={busy}>
          Add lead
        </Button>
        <Button type="button" variant="secondary" onClick={() => onDone(null)} disabled={busy}>
          Cancel
        </Button>
      </span>
    </form>
  );
}

function ImportLeads({ organisationId, onDone }: { organisationId: string; onDone: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  // One key per file: kept for a resend of the same file, new for the next file.
  const [key, setKey] = useState(() => newIdempotencyKey());
  const [result, setResult] = useState<LeadImportResult | null>(null);
  const [campaignId, setCampaignId] = useState("");
  const { busy, error, run } = useBusy();
  return (
    <div style={{ display: "grid", gap: 10 }}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <p className={ui.muted}>
        A CSV or Excel file with headings in the first row. Each row becomes a lead you own.{" "}
        <InfoTip label="The file">The headings are First name, Last name (or Name), Company, Email, Phone, Job title, Source and Notes. Rows whose email is already an open lead are skipped.</InfoTip>
      </p>
      <input type="file" accept=".csv,.txt,.xlsx" onChange={(event) => {
          setFile(event.target.files?.[0] ?? null);
          setKey(newIdempotencyKey());
        }} />
      <CampaignSelect organisationId={organisationId} label="From campaign (optional)" value={campaignId} onChange={setCampaignId} disabled={busy || result !== null} />
      <span className={ui.rowButtons}>
        <Button
          disabled={!file || busy}
          onClick={() =>
            void run(async () => {
              if (!file) return;
              const imported = await api<LeadImportResult>("/api/crm/leads/import", {
                method: "POST",
                body: { organisationId, source: "ui", idempotencyKey: key, fileName: file.name, fileBase64: await readFileAsBase64(file), campaignId: campaignId || null },
              });
              setResult(imported);
            })
          }
        >
          Import
        </Button>
        <Button variant="secondary" onClick={onDone} disabled={busy}>
          {result ? "Done" : "Cancel"}
        </Button>
      </span>
      {result ? (
        <Notice tone={result.skipped.length > 0 ? "warning" : "success"}>
          Added {result.created} lead{result.created === 1 ? "" : "s"}.
          {result.skipped.length > 0 ? (
            <ul>
              {result.skipped.slice(0, 20).map((skip) => (
                <li key={skip.row}>
                  Row {skip.row}: {skip.reason}
                </li>
              ))}
              {result.skipped.length > 20 ? <li>…and {result.skipped.length - 20} more.</li> : null}
            </ul>
          ) : null}
        </Notice>
      ) : null}
    </div>
  );
}

const FILTERS = [
  { key: "open", label: "Open" },
  { key: "review", label: "To review" },
  { key: "unqualified", label: "Unqualified" },
  { key: "converted", label: "Converted" },
  { key: "", label: "All" },
] as const;

/** CRM › Leads: enquiries to work, qualify and convert. */
const LEAD_COLUMNS = [
  { id: "email", label: "Email" },
  { id: "source", label: "Source" },
  { id: "added", label: "Added" },
] as const;
const LEAD_COLUMN_IDS = LEAD_COLUMNS.map((column) => column.id);

export function LeadsPage({ organisationId }: { organisationId: string }) {
  const { canCrm } = useWorkspace();
  const team = useTeam(organisationId).data?.team;
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("open");
  const [search, setSearch] = useState("");
  // Home's "+ Lead" opens the form (?new=1).
  const [adding, setAdding] = useState<"lead" | "import" | null>(useSearchParams().get("new") === "1" ? "lead" : null);
  const [picked, setPicked] = useState<string[]>([]);
  const [campaignId, setCampaignId] = useState("");
  const [added, setAdded] = useState<string | null>(null);
  const bulk = useBusy();
  // Lead, company, status and owner always show; email, source and added show until unticked (remembered in this browser).
  const columns = useShownColumns("tohyee.crm.leads.columns", LEAD_COLUMN_IDS, ["email", "source", "added"]);
  const leads = useApiData<{ leads: Lead[] }>("/api/crm/leads", {
    organisationId,
    status: filter === "review" ? "open" : filter,
    needsReview: filter === "review" ? "true" : "",
    search,
  });
  return (
    <>
      {leads.error ? <Notice tone="error">{leads.error}</Notice> : null}
      <Card
        actions={
          canCrm("write") && !adding ? (
            <span className={ui.rowButtons}>
              <Button size="small" onClick={() => setAdding("lead")}>
                New lead
              </Button>
              <Button size="small" variant="secondary" onClick={() => setAdding("import")}>
                Import
              </Button>
            </span>
          ) : null
        }
      >
        {adding === "lead" ? (
          <NewLead
            organisationId={organisationId}
            onDone={() => {
              setAdding(null);
              leads.reload();
            }}
          />
        ) : null}
        {adding === "import" ? (
          <ImportLeads
            organisationId={organisationId}
            onDone={() => {
              setAdding(null);
              leads.reload();
            }}
          />
        ) : null}
        <div className={ui.inlineForm}>
          <Field label="Show">
            <select value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)}>
              {FILTERS.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Search">
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, company, email or phone" />
          </Field>
        </div>
        {leads.data && leads.data.leads.length === 0 ? <Empty picture="funnel">No leads here.</Empty> : null}
        {bulk.error ? <Notice tone="error">{bulk.error}</Notice> : null}
        {added ? <Notice tone="success">{added}</Notice> : null}
        {canCrm("write") && picked.length > 0 ? (
          <span className={ui.rowButtons}>
            <CampaignSelect organisationId={organisationId} label={`Add ${picked.length} to campaign`} blank="Choose…" value={campaignId} onChange={setCampaignId} disabled={bulk.busy} />
            <Button
              size="small"
              disabled={bulk.busy || !campaignId}
              onClick={() =>
                void bulk.run(async () => {
                  const result = await api<{ added: number; alreadyIn: number }>(`/api/crm/campaigns/${campaignId}/members`, { method: "POST", body: { organisationId, leadIds: picked } });
                  setAdded(`Added ${result.added}.${result.alreadyIn ? ` ${result.alreadyIn} already in it.` : ""}`);
                  setPicked([]);
                  setCampaignId("");
                })
              }
            >
              Add
            </Button>
          </span>
        ) : null}
        {leads.data && leads.data.leads.length > 0 ? (
          <>
          <ColumnChooser columns={LEAD_COLUMNS} shows={columns.shows} toggle={columns.toggle} />
          <div className={ui.tableWrap}>
            <table className={`${ui.table} ${ui.stackOnPhone}`}>
              <thead>
                <tr>
                  {canCrm("write") ? (
                    <th>
                      <input
                        type="checkbox"
                        aria-label="Choose all"
                        checked={picked.length > 0 && picked.length === leads.data.leads.length}
                        onChange={(event) => setPicked(event.target.checked ? leads.data!.leads.map((lead) => lead.id) : [])}
                      />
                    </th>
                  ) : null}
                  <th>Lead</th>
                  <th>Company</th>
                  {columns.shows("email") ? <th>Email</th> : null}
                  <th>Status</th>
                  {columns.shows("source") ? <th>Source</th> : null}
                  <th>Owner</th>
                  {columns.shows("added") ? <th>Added</th> : null}
                </tr>
              </thead>
              <tbody>
                {leads.data.leads.map((lead) => (
                  <tr key={lead.id}>
                    {canCrm("write") ? (
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Choose ${lead.name}`}
                          checked={picked.includes(lead.id)}
                          onChange={(event) => setPicked((now) => (event.target.checked ? [...now, lead.id] : now.filter((id) => id !== lead.id)))}
                        />
                      </td>
                    ) : null}
                    <td>
                      <Link href={`/crm/leads/${lead.id}`}>{lead.name}</Link> {lead.needsReview ? <Badge>To review</Badge> : null}
                    </td>
                    <td data-label="Company">{lead.companyName ?? ""}</td>
                    {columns.shows("email") ? <td data-label="Email">{lead.email ?? ""}</td> : null}
                    <td data-label="Status">{LEAD_STATUS_LABELS[lead.status]}</td>
                    {columns.shows("source") ? <td data-label="Came from">{LEAD_SOURCE_LABELS[lead.source]}</td> : null}
                    <td data-label="Owner">{lead.ownerUserId ? memberName(team, lead.ownerUserId) : "Unassigned"}</td>
                    {columns.shows("added") ? <td data-label="Added">{formatDateTime(lead.createdAt)}</td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        ) : null}
      </Card>
      {/* Setting up where leads come from is done once: folded away so the page is the list. */}
      <details className={leadStyles.sources}>
        <summary>Bring leads in by themselves: from your website or an email folder</summary>
        <LeadSources organisationId={organisationId} onChecked={() => leads.reload()} />
      </details>
    </>
  );
}

const ACTIVITY_WORDS: Record<string, string> = { note: "Note", call: "Call", meeting: "Meeting", email: "Email" };

type LeadPage = { lead: Lead; tasks: Task[]; activities: Activity[]; emails?: SyncedEmail[] };

function ConvertLead({ organisationId, lead, onDone }: { organisationId: string; lead: Lead; onDone: () => void }) {
  const [opportunity, setOpportunity] = useState(true);
  const [opportunityName, setOpportunityName] = useState(lead.companyName ?? lead.name);
  const [amount, setAmount] = useState("");
  const [closeDate, setCloseDate] = useState("");
  const { busy, error, run } = useBusy();
  return (
    <div style={{ display: "grid", gap: 10 }}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <p className={ui.muted}>
        Makes a new prospect company{lead.companyName ? ` called ${lead.companyName}` : ""} and a person there from this lead. Its tasks and activities
        go with it.
      </p>
      <label>
        <input type="checkbox" checked={opportunity} onChange={(event) => setOpportunity(event.target.checked)} /> Also make an opportunity
      </label>
      {opportunity ? (
        <div className={ui.inlineForm}>
          <Field label="Opportunity">
            <input value={opportunityName} maxLength={200} onChange={(event) => setOpportunityName(event.target.value)} />
          </Field>
          <Field label="Amount (excluding GST)">
            <input value={amount} inputMode="decimal" onChange={(event) => setAmount(event.target.value)} />
          </Field>
          <Field label="Expected close">
            <DateInput value={closeDate} onChange={(event) => setCloseDate(event.target.value)} />
          </Field>
        </div>
      ) : null}
      <span className={ui.rowButtons}>
        <Button
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await api(`/api/crm/leads/${lead.id}/convert`, {
                method: "POST",
                body: { organisationId, opportunity, opportunityName, amount: amount || null, closeDate: closeDate || null },
              });
              onDone();
            })
          }
        >
          Convert
        </Button>
      </span>
    </div>
  );
}

/** One lead: its details, status, owner, history, and converting it. */
export function LeadRecordPage({ organisationId, leadId }: { organisationId: string; leadId: string }) {
  const { canCrm } = useWorkspace();
  const team = useTeam(organisationId).data?.team ?? [];
  const data = useApiData<LeadPage>(`/api/crm/leads/${leadId}`, { organisationId });
  const [editing, setEditing] = useState<LeadForm | null>(null);
  const [converting, setConverting] = useState(false);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const { busy, error, run } = useBusy();
  if (data.error) return <Notice tone="error">{data.error}</Notice>;
  if (!data.data) return <p className={ui.muted}>Loading…</p>;
  const { lead, tasks, activities } = data.data;
  const emails = data.data.emails ?? [];
  const editable = canCrm("write") && lead.status !== "converted";
  const patch = (body: Record<string, unknown>) =>
    run(async () => {
      await api(`/api/crm/leads/${lead.id}`, { method: "PATCH", body: { organisationId, ...body } });
      data.reload();
    });
  return (
    <>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {lead.needsReview && editable ? (
        <Notice tone="info">
          This lead came from {lead.source === "web_form" ? "the website form" : "an email"} and nobody has looked at it yet.{" "}
          <Button size="small" variant="secondary" disabled={busy} onClick={() => void patch({ reviewed: true })}>
            Mark as looked at
          </Button>
        </Notice>
      ) : null}
      {lead.status === "converted" ? (
        <Notice tone="success">
          Converted {lead.convertedAt ? formatDateTime(lead.convertedAt) : ""}:{" "}
          {lead.convertedContactId ? <Link href={`/crm/companies/${lead.convertedContactId}`}>company</Link> : null}
          {lead.convertedPersonId ? (
            <>
              , <Link href={`/crm/people/${lead.convertedPersonId}`}>person</Link>
            </>
          ) : null}
          {lead.convertedOpportunityId ? (
            <>
              , <Link href={`/crm/opportunities/${lead.convertedOpportunityId}`}>opportunity</Link>
            </>
          ) : null}
          .
        </Notice>
      ) : null}
      <p className={leadStyles.back}>
        <Link href="/crm/leads">← Leads</Link>
      </p>
      <Card
        title={lead.name}
        description={
          <>
            <Badge tone={lead.status === "new" ? "blue" : lead.status === "working" ? "amber" : lead.status === "converted" ? "green" : "neutral"}>{LEAD_STATUS_LABELS[lead.status]}</Badge>{" "}
            Came from: {LEAD_SOURCE_LABELS[lead.source]}
            {lead.sourceDetail ? ` (${lead.sourceDetail})` : ""}
          </>
        }
        actions={
          editable && !editing && !converting ? (
            <span className={leadStyles.actions}>
              <Button size="small" onClick={() => setConverting(true)}>
                Make a customer
              </Button>
              {lead.status !== "unqualified" && !reason ? (
                <Button size="small" variant="secondary" onClick={() => setReason(" ")}>
                  Not a fit
                </Button>
              ) : null}
              <Button size="small" variant="secondary" onClick={() => setEditing(fromLead(lead))}>
                Edit
              </Button>
            </span>
          ) : null
        }
      >
        {converting ? (
          <ConvertLead
            organisationId={organisationId}
            lead={lead}
            onDone={() => {
              setConverting(false);
              data.reload();
            }}
          />
        ) : null}
        {reason && editable ? (
          <form
            className={leadStyles.reason}
            onSubmit={(event) => {
              event.preventDefault();
              void patch({ status: "unqualified", unqualifiedReason: reason.trim() }).then(() => setReason(""));
            }}
          >
            <Field label="Why isn't it a fit? It comes off the open list; nothing is deleted.">
              <input value={reason.trimStart()} maxLength={500} autoFocus onChange={(event) => setReason(event.target.value || " ")} />
            </Field>
            <span className={leadStyles.actions}>
              <Button type="submit" size="small" disabled={busy || reason.trim() === ""}>
                Save
              </Button>
              <Button type="button" size="small" variant="secondary" onClick={() => setReason("")}>
                Cancel
              </Button>
            </span>
          </form>
        ) : null}
        {editing ? (
          <form
            style={{ display: "grid", gap: 10 }}
            onSubmit={(event) => {
              event.preventDefault();
              void patch(blankToNull(editing)).then(() => setEditing(null));
            }}
          >
            <LeadFields form={editing} onChange={setEditing} />
            <span className={ui.rowButtons}>
              <Button type="submit" disabled={busy}>
                Save
              </Button>
              <Button type="button" variant="secondary" onClick={() => setEditing(null)}>
                Cancel
              </Button>
            </span>
          </form>
        ) : (
          <>
            <ul className={leadStyles.contact}>
              {lead.email ? (
                <li>
                  <span className={ui.muted}>Email</span> <a href={`mailto:${lead.email}`}>{lead.email}</a>
                </li>
              ) : null}
              {lead.phone ? (
                <li>
                  <span className={ui.muted}>Phone</span> <a href={`tel:${lead.phone}`}>{lead.phone}</a>
                </li>
              ) : null}
              {lead.companyName ? (
                <li>
                  <span className={ui.muted}>Company</span> {lead.companyName}
                </li>
              ) : null}
              {lead.jobTitle ? (
                <li>
                  <span className={ui.muted}>Job title</span> {lead.jobTitle}
                </li>
              ) : null}
              {!lead.email && !lead.phone ? <li className={ui.muted}>No email or phone yet{editable ? ": Edit to add one" : ""}.</li> : null}
            </ul>
            {lead.description ? <p className={leadStyles.wants}>{lead.description}</p> : null}
            {lead.unqualifiedReason ? (
              <p className={ui.muted}>
                Not a fit because: {lead.unqualifiedReason}
              </p>
            ) : null}
          </>
        )}
        {editable ? (
          <div className={ui.inlineForm}>
            <Field label="Looked after by">
              <select value={lead.ownerUserId ?? ""} disabled={busy} onChange={(event) => void patch({ ownerUserId: event.target.value || null })}>
                <option value="">Nobody yet</option>
                {team.map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {member.displayName}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Status">
              <select value={lead.status} disabled={busy} onChange={(event) => (event.target.value === "unqualified" ? setReason(" ") : void patch({ status: event.target.value }))}>
                <option value="new">New</option>
                <option value="working">Working on it</option>
                <option value="unqualified">Not a fit</option>
              </select>
            </Field>
          </div>
        ) : (
          <p className={ui.muted}>Looked after by: {lead.ownerUserId ? memberName(team, lead.ownerUserId) : "nobody yet"}</p>
        )}
        {lead.status !== "converted" && !editing && !converting ? (
          <details className={leadStyles.more}>
            <summary>Email, sequences and campaigns</summary>
            <div style={{ display: "grid", gap: 8 }}>
              <EmailOptOut organisationId={organisationId} target={{ leadId: lead.id }} optOut={lead.emailOptOut} onChanged={data.reload} />
              {lead.email && !lead.emailOptOut ? <SendEmail organisationId={organisationId} target={{ leadId: lead.id }} onSent={data.reload} /> : null}
              <SequencePanel organisationId={organisationId} target={{ leadId: lead.id }} onChanged={data.reload} />
              <CampaignPanel organisationId={organisationId} target={{ leadId: lead.id }} source={{ id: lead.sourceCampaignId, editable: true }} onChanged={data.reload} />
            </div>
          </details>
        ) : null}
      </Card>
      <Card title="What's happened">
        {canCrm("write") ? (
          <form
            className={leadStyles.log}
            onSubmit={(event) => {
              event.preventDefault();
              const kind = ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value ?? "note";
              const first = note.trim().split("\n")[0].slice(0, 200);
              void run(async () => {
                await api("/api/crm/activities", { method: "POST", body: { organisationId, kind, subject: first, body: note.trim() === first ? null : note.trim(), leadId: lead.id } });
                setNote("");
                data.reload();
              });
            }}
          >
            <textarea className={ui.input} rows={3} value={note} maxLength={4000} placeholder="What was said, or what to remember" aria-label="Note" onChange={(event) => setNote(event.target.value)} />
            <span className={leadStyles.actions}>
              <Button type="submit" size="small" value="note" disabled={busy || note.trim() === ""}>
                Add note
              </Button>
              <Button type="submit" size="small" variant="secondary" value="call" disabled={busy || note.trim() === ""}>
                Log a call
              </Button>
              <Button type="submit" size="small" variant="secondary" value="meeting" disabled={busy || note.trim() === ""}>
                Log a meeting
              </Button>
            </span>
          </form>
        ) : null}
        {activities.length === 0 && tasks.length === 0 && emails.length === 0 ? <Empty>Nothing yet.</Empty> : null}
        <ul className={leadStyles.timeline}>
          {tasks.map((task) => (
            <li key={`task-${task.id}`}>
              <span className={leadStyles.kind}>Task</span>
              <span>
                {task.title} {task.status === "done" ? <Badge tone="green">Done</Badge> : null}
                {task.dueDate ? <span className={ui.muted}> · due {formatDate(task.dueDate)}</span> : null}
              </span>
            </li>
          ))}
          {activities.map((activity) => (
            <li key={`activity-${activity.id}`}>
              <span className={leadStyles.kind}>{ACTIVITY_WORDS[activity.kind] ?? "Note"}</span>
              <span>
                {activity.subject}
                {activity.body ? <span className={leadStyles.body}>{activity.body}</span> : null}
                <span className={ui.muted}> · {formatDateTime(activity.happenedAt)}</span>
              </span>
            </li>
          ))}
          {emails.map((email) => (
            <li key={`email-${email.id}`}>
              <span className={leadStyles.kind}>{email.direction === "received" ? "Email in" : "Email out"}</span>
              <span>
                {email.subject ?? "(no subject)"}
                <span className={ui.muted}> · {formatDateTime(email.sentAt)} · {email.mailbox}</span>
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
