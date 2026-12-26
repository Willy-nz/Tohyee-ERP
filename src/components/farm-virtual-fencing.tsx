"use client";

import { useState } from "react";
import type { FarmContext } from "@/components/farm-workspace";
import { useApiData } from "@/components/hooks";
import { Badge, Button, Card, Empty, Field, Notice, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { formatDateTime } from "@/lib/format";
import type { FenceCollar, FencePaddock, PaddockSendState, SendOutcome, VirtualFencingStatus } from "@/lib/virtual-fencing/service";

/*
 * Farm › More › Virtual fencing (VF1-VF8). Connects the farm to its own
 * openpasture server, shows the herds, collars and open alerts openpasture
 * has now, and sends paddock shapes to it on a button press. Moving stock
 * and setting fences are done in openpasture by a person: there's no
 * button for either here, on purpose.
 */

const STATE_WORDS: Record<PaddockSendState, { text: string; tone: "neutral" | "green" | "amber" | "red" }> = {
  not_sent: { text: "Not sent", tone: "neutral" },
  sent: { text: "Up to date", tone: "green" },
  changed: { text: "Changed since sent", tone: "amber" },
  missing: { text: "Gone from openpasture", tone: "amber" },
  no_shape: { text: "No shape yet", tone: "neutral" },
  pieces: { text: "In more than one piece", tone: "neutral" },
};

const SENDABLE: ReadonlySet<PaddockSendState> = new Set(["not_sent", "changed", "missing"]);

const OUTCOME_WORDS: Record<SendOutcome["outcome"], string> = {
  added: "added",
  updated: "updated",
  added_again: "added again",
  already_there: "already up to date",
  skipped: "not sent",
  failed: "didn't go",
};

function collarState(collar: FenceCollar): { text: string; tone: "neutral" | "green" | "amber" | "red" } {
  if (collar.parked) return { text: "Put away", tone: "neutral" };
  return {
    inside: { text: "Inside", tone: "green" as const },
    warning: { text: "Near the edge", tone: "amber" as const },
    outside: { text: "Outside", tone: "red" as const },
    unknown: { text: "No fence yet", tone: "neutral" as const },
  }[collar.state];
}

const percent = (battery: number | null) => (battery === null ? "—" : `${Math.round(battery * 100)}%`);

export function FarmVirtualFencing({ organisationId, farm }: FarmContext) {
  const { can } = useWorkspace();
  const status = useApiData<VirtualFencingStatus>(`/api/farming/farms/${farm.id}/virtual-fencing`, { organisationId });
  const data = status.data;
  return (
    <div className={ui.stack}>
      <Notice tone="info">
        Tohyee keeps the records; openpasture runs the collars. Moves and fences are set in openpasture by a person. Tohyee never moves stock, changes a fence or
        suggests where stock should go.
      </Notice>
      {status.error ? <Notice tone="error">{status.error}</Notice> : null}
      {!data && !status.error ? <p className={ui.muted}>Loading…</p> : null}
      {data ? (
        <>
          <Connection organisationId={organisationId} farmId={farm.id} status={data} canManage={can("admin")} onChange={status.reload} />
          {data.connection && data.live && !data.live.ok ? <Notice tone="error">{data.live.error}</Notice> : null}
          {data.live?.ok ? <Live live={data.live} onReload={status.reload} /> : null}
          {data.connection ? <Paddocks organisationId={organisationId} farmId={farm.id} paddocks={data.paddocks} canSend={can("bookkeeper")} reachable={Boolean(data.live?.ok)} onSent={status.reload} /> : null}
        </>
      ) : null}
    </div>
  );
}

function Connection({ organisationId, farmId, status, canManage, onChange }: { organisationId: string; farmId: string; status: VirtualFencingStatus; canManage: boolean; onChange: () => void }) {
  const connection = status.connection;
  const [editing, setEditing] = useState(false);
  const [address, setAddress] = useState(connection?.address ?? "");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/farming/farms/${farmId}/virtual-fencing`, { method: "PUT", body: { organisationId, address, token } });
      setToken("");
      setEditing(false);
      onChange();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  const disconnect = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/farming/farms/${farmId}/virtual-fencing`, { method: "DELETE", query: { organisationId } });
      onChange();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  const form = (
    <div className={ui.stack}>
      <Field label="openpasture's address" hint="As your browser opens it, such as http://192.168.1.20:7878. It has to be reachable from the computer Tohyee runs on.">
        <input value={address} onChange={(event) => setAddress(event.target.value)} placeholder="http://192.168.1.20:7878" autoComplete="off" />
      </Field>
      <Field label="App token" hint={connection ? "Leave empty to keep the saved one. A new address needs it again." : "On the openpasture computer, run: openpasture token"}>
        <input type="password" value={token} onChange={(event) => setToken(event.target.value)} autoComplete="off" />
      </Field>
      {!status.secretsAvailable ? <Notice tone="warning">This server has no secret key set, so it can&apos;t keep a token. A server admin sets TOHYEE_SECRET_KEY first.</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className={ui.actions}>
        <Button disabled={busy || !address.trim()} onClick={() => void save()}>
          {busy ? "Checking…" : "Check and save"}
        </Button>
        {connection ? (
          <Button variant="secondary" disabled={busy} onClick={() => setEditing(false)}>
            Cancel
          </Button>
        ) : null}
      </div>
    </div>
  );
  if (!connection) {
    return (
      <Card title="Connect openpasture" description={`Tohyee works with openpasture ${status.tested.openpasture} and the OpenCollar protocol as of ${status.tested.collarProtocol}.`}>
        {canManage ? form : <Empty picture="sensors">This farm isn&apos;t connected to openpasture. An admin connects it here.</Empty>}
      </Card>
    );
  }
  return (
    <Card
      title="openpasture"
      description={`Connected by ${connection.connectedByEmail} on ${formatDateTime(connection.connectedAt)}.`}
      actions={
        canManage && !editing ? (
          <>
            <Button variant="secondary" size="small" onClick={() => setEditing(true)}>
              Change
            </Button>
            <Button variant="danger" size="small" disabled={busy} onClick={() => void disconnect()}>
              Disconnect
            </Button>
          </>
        ) : null
      }
    >
      {editing ? (
        form
      ) : (
        <div className={ui.stack}>
          <p>
            {connection.address}
            {connection.remoteFarmName ? ` · its farm is called ${connection.remoteFarmName}` : ""}
          </p>
          {status.live?.ok ? <Notice tone={status.live.version.state === "tested" ? "success" : "warning"}>{status.live.version.text}</Notice> : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
        </div>
      )}
    </Card>
  );
}

function Live({ live, onReload }: { live: Extract<NonNullable<VirtualFencingStatus["live"]>, { ok: true }>; onReload: () => void }) {
  return (
    <>
      <Card
        title="Herds"
        description={`What openpasture said at ${formatDateTime(live.readAt)}.`}
        actions={
          <Button variant="secondary" size="small" onClick={onReload}>
            Read again
          </Button>
        }
      >
        {live.herds.length === 0 ? (
          <Empty picture="sensors">openpasture has no herds yet.</Empty>
        ) : (
          <div className={ui.tableWrap}>
            <table className={`${ui.table} ${ui.stackOnPhone}`}>
              <thead>
                <tr>
                  <th>Herd</th>
                  <th>In</th>
                  <th className={ui.num}>Collars</th>
                  <th className={ui.num}>Outside</th>
                  <th className={ui.num}>Near the edge</th>
                  <th className={ui.num}>Quiet</th>
                  <th className={ui.num}>Low battery</th>
                </tr>
              </thead>
              <tbody>
                {live.herds.map((herd) => (
                  <tr key={herd.id}>
                    <td data-label="Herd">
                      {herd.name}
                      {herd.count !== null ? <span className={ui.muted}> · {herd.count} head</span> : null}
                    </td>
                    <td data-label="In">{herd.paddockName ?? "—"}</td>
                    <td data-label="Collars" className={ui.num}>{herd.collars}</td>
                    <td data-label="Outside" className={ui.num}>{herd.outside ? <Badge tone="red">{herd.outside}</Badge> : 0}</td>
                    <td data-label="Near the edge" className={ui.num}>{herd.warning ? <Badge tone="amber">{herd.warning}</Badge> : 0}</td>
                    <td data-label="Quiet" className={ui.num}>{herd.quiet ? <Badge tone="amber">{herd.quiet}</Badge> : 0}</td>
                    <td data-label="Low battery" className={ui.num}>{herd.lowBattery ? <Badge tone="amber">{herd.lowBattery}</Badge> : 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Card title="Alerts" description="Open alerts in openpasture. Answer them there.">
        {live.alerts.length === 0 ? (
          <p className={ui.muted}>None open.</p>
        ) : (
          <ul className={ui.stack}>
            {live.alerts.map((alert) => (
              <li key={alert.id}>
                <Badge tone={alert.severity === "critical" ? "red" : alert.severity === "warning" ? "amber" : "neutral"}>{alert.severity === "critical" ? "Urgent" : alert.severity === "warning" ? "Warning" : "Note"}</Badge> {alert.title}
                {alert.openedAt ? <span className={ui.muted}> · {formatDateTime(alert.openedAt)}</span> : null}
                {alert.status === "acked" ? <span className={ui.muted}> · seen</span> : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <details>
        <summary>Collars ({live.collars.length})</summary>
        <div className={ui.tableWrap}>
          <table className={`${ui.table} ${ui.stackOnPhone}`}>
            <thead>
              <tr>
                <th>Collar</th>
                <th>Herd</th>
                <th>Fence</th>
                <th className={ui.num}>Battery</th>
                <th>Last heard</th>
              </tr>
            </thead>
            <tbody>
              {live.collars.map((collar) => {
                const shown = collarState(collar);
                return (
                  <tr key={collar.id}>
                    <td data-label="Collar">
                      {collar.name}
                      {collar.simulated ? <span className={ui.muted}> · pretend</span> : null}
                    </td>
                    <td data-label="Herd">{collar.herdName ?? "—"}</td>
                    <td data-label="Fence">
                      <Badge tone={shown.tone}>{shown.text}</Badge>
                    </td>
                    <td data-label="Battery" className={ui.num}>{collar.lowBattery ? <Badge tone="amber">{percent(collar.battery)}</Badge> : percent(collar.battery)}</td>
                    <td data-label="Last heard">
                      {collar.lastSeen ? formatDateTime(collar.lastSeen) : "Never"}
                      {collar.quiet ? <span className={ui.muted}> · quiet</span> : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}

function Paddocks({ organisationId, farmId, paddocks, canSend, reachable, onSent }: { organisationId: string; farmId: string; paddocks: FencePaddock[]; canSend: boolean; reachable: boolean; onSent: () => void }) {
  const sendable = paddocks.filter((paddock) => SENDABLE.has(paddock.state));
  const [chosen, setChosen] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<SendOutcome[] | null>(null);
  const picked = sendable.filter((paddock) => chosen.has(paddock.id));
  const send = async (ids: string[]) => {
    setBusy(true);
    setError(null);
    try {
      const answer = await api<{ results: SendOutcome[] }>(`/api/farming/farms/${farmId}/virtual-fencing/send-paddocks`, { method: "POST", body: { organisationId, paddockIds: ids } });
      setResults(answer.results);
      setChosen(new Set());
      onSent();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  };
  const toggle = (id: string) =>
    setChosen((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  return (
    <Card title="Paddock shapes" description="Send Tohyee's paddock names and outlines to openpasture, so both maps match. Only the shape goes: openpasture's grazing records stay its own.">
      {paddocks.length === 0 ? (
        <Empty picture="sensors">This farm has no paddocks in Tohyee yet.</Empty>
      ) : (
        <div className={ui.stack}>
          {canSend && sendable.length > 0 ? (
            <div className={ui.actions}>
              <Button disabled={busy || !reachable} onClick={() => void send(sendable.map((paddock) => paddock.id))}>
                {busy ? "Sending…" : `Send all ${sendable.length} not up to date`}
              </Button>
              {picked.length > 0 ? (
                <Button variant="secondary" disabled={busy || !reachable} onClick={() => void send(picked.map((paddock) => paddock.id))}>
                  Send {picked.length} chosen
                </Button>
              ) : null}
            </div>
          ) : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          {results ? <SendResults results={results} /> : null}
          <div className={ui.tableWrap}>
            <table className={`${ui.table} ${ui.stackOnPhone}`}>
              <thead>
                <tr>
                  {canSend ? <th aria-label="Choose" /> : null}
                  <th>Paddock</th>
                  <th>In openpasture</th>
                  <th>Last sent</th>
                </tr>
              </thead>
              <tbody>
                {paddocks.map((paddock) => {
                  const words = STATE_WORDS[paddock.state];
                  return (
                    <tr key={paddock.id}>
                      {canSend ? (
                        <td data-label="">
                          {SENDABLE.has(paddock.state) ? <input type="checkbox" aria-label={`Choose ${paddock.name}`} checked={chosen.has(paddock.id)} onChange={() => toggle(paddock.id)} /> : null}
                        </td>
                      ) : null}
                      <td data-label="Paddock">{paddock.name}</td>
                      <td data-label="In openpasture">
                        <Badge tone={words.tone}>{words.text}</Badge>
                      </td>
                      <td data-label="Last sent">{paddock.sentAt ? `${formatDateTime(paddock.sentAt)} by ${paddock.sentByEmail}` : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Card>
  );
}

function SendResults({ results }: { results: SendOutcome[] }) {
  const failed = results.filter((result) => result.outcome === "failed" || result.outcome === "skipped");
  const went = results.length - failed.length;
  return (
    <Notice tone={failed.length ? "warning" : "success"}>
      {went ? `${went} paddock${went === 1 ? "" : "s"} done.` : null}
      {failed.length ? (
        <ul>
          {failed.map((result) => (
            <li key={result.paddockId}>
              {result.name}: {OUTCOME_WORDS[result.outcome]}. {result.reason}
            </li>
          ))}
        </ul>
      ) : null}
    </Notice>
  );
}
