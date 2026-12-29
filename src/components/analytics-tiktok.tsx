"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { useApiData } from "@/components/hooks";
import { Badge, Button, Card, Field, Notice, ui } from "@/components/ui";
import { tableDescription, tableLabel } from "@/lib/analytics/labels";
import type { LoadRun } from "@/lib/analytics/sources";
import type { TikTokAdAccount, TikTokAppSettings, TikTokCheck, TikTokConnection, TikTokStatus } from "@/lib/analytics/tiktok";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate, formatDateTime } from "@/lib/format";

export const TIKTOK_SETUP_PATH = "/analytics/sources/tiktok-setup";

/** Buttons that wrap onto a second line on a phone. */
const buttonRow = { display: "flex", flexWrap: "wrap" as const, gap: 8, alignItems: "center", marginTop: 12 };

type Message = { tone: "success" | "error"; text: string };

function rows(value: string | null): string {
  return value === null ? "0" : Number(value).toLocaleString("en-NZ");
}

function loadMessage(run: LoadRun, before = ""): Message {
  return run.status === "ok" ? { tone: "success", text: `${before}Loaded ${rows(run.rowsLoaded)} rows from TikTok.` } : { tone: "error", text: `${before}TikTok didn't load: ${run.error}` };
}

/**
 * TikTok ads in Analytics › Data sources: set up the TikTok app (on its own
 * page), sign in, choose the ad account, load, reconnect or disconnect.
 * `onlyIfConnected` shows nothing until it's connected (the Connected
 * sources list).
 */
export function TikTokCard({
  organisationId,
  canManage,
  onlyIfConnected = false,
  returned,
  onChanged,
}: {
  organisationId: string;
  canManage: boolean;
  onlyIfConnected?: boolean;
  returned?: { ok: boolean; message: string } | null;
  onChanged: () => void;
}) {
  const status = useApiData<TikTokStatus>("/api/analytics/tiktok", { organisationId });
  const [busy, setBusy] = useState<"connect" | "load" | "disconnect" | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [choosing, setChoosing] = useState(false);
  const confirm = useConfirm();

  if (status.error) return onlyIfConnected ? null : <Notice tone="error">{status.error}</Notice>;
  const data = status.data;
  if (!data) return null;
  const connection = data.connection;
  if (onlyIfConnected && !connection) return null;

  async function signIn() {
    setBusy("connect");
    setMessage(null);
    try {
      const { url } = await api<{ url: string }>("/api/analytics/tiktok", { method: "POST", body: { organisationId } });
      window.location.assign(url);
    } catch (caught) {
      setMessage({ tone: "error", text: errorMessage(caught) });
      setBusy(null);
    }
  }

  async function run(what: "load" | "disconnect", work: () => Promise<Message>) {
    setBusy(what);
    setMessage(null);
    try {
      setMessage(await work());
    } catch (caught) {
      setMessage({ tone: "error", text: errorMessage(caught) });
    } finally {
      setBusy(null);
      status.reload();
      onChanged();
    }
  }

  const refresh = () => run("load", async () => loadMessage((await api<{ run: LoadRun }>("/api/analytics/tiktok/load", { method: "POST", body: { organisationId } })).run));

  async function disconnect() {
    const ok = await confirm("Tohyee deletes the TikTok sign-in and the TikTok data it loaded. Reports that use it will show no data. Your ads don't change. The saved TikTok app and the load history stay.", {
      title: "Disconnect TikTok?",
      confirmLabel: "Disconnect",
      danger: true,
    });
    if (!ok) return;
    await run("disconnect", async () => {
      await api("/api/analytics/tiktok", { method: "DELETE", query: { organisationId } });
      return { tone: "success", text: "TikTok is disconnected and its data removed." };
    });
  }

  const last = data.lastLoad;
  const needsAccount = Boolean(connection && !connection.advertiserId);
  return (
    <Card
      title="TikTok ads"
      actions={
        canManage && connection?.advertiserId && !connection.needsReconnect ? (
          <Button size="small" onClick={() => void refresh()} disabled={busy !== null}>
            {busy === "load" ? "Loading…" : "Refresh now"}
          </Button>
        ) : null
      }
    >
      {returned ? <Notice tone={returned.ok ? "success" : "error"}>{returned.message}</Notice> : null}
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      {!connection ? (
        <>
          <p className={ui.muted}>
            {data.appReady ? "Not connected. Tohyee only reads: it never creates, changes or pays for ads." : "TikTok needs a free developer app of your own first. TikTok reviews it, which takes days."}
            {canManage ? "" : " An admin needs to set it up."}
          </p>
          {canManage ? (
            <div style={buttonRow}>
              {data.appReady ? (
                <Button onClick={() => void signIn()} disabled={busy !== null}>
                  {busy === "connect" ? "Opening TikTok…" : "Connect TikTok"}
                </Button>
              ) : null}
              <Link className={`${ui.button} ${data.appReady ? ui.secondary : ui.primary}`} href={TIKTOK_SETUP_PATH}>
                {data.appReady ? "Setup and Check setup" : "Set up TikTok"}
              </Link>
            </div>
          ) : null}
        </>
      ) : (
        <>
          {connection.needsReconnect ? (
            <Notice tone="warning">
              TikTok no longer accepts this sign-in{connection.reconnectReason ? ` (${connection.reconnectReason})` : ""}, so nothing loads. What&apos;s loaded is kept.{" "}
              {canManage ? "Connect again below." : "An admin needs to connect again."}
            </Notice>
          ) : null}
          <p className={ui.muted} style={{ overflowWrap: "anywhere" }}>
            {connection.advertiserId ? (
              <>
                <strong>{connection.advertiserName}</strong>
                {connection.currency ? ` (${connection.currency})` : ""}
              </>
            ) : (
              "Signed in. Choose the ad account to load."
            )}
            {` · ${connection.reloadDaily ? "loads nightly after 4am" : "loads by hand only"}`}
          </p>
          {connection.loadedThrough ? (
            <p className={ui.muted}>Loaded up to {formatDate(connection.loadedThrough)}. The last 32 days may still change; Tohyee fetches them again each load.</p>
          ) : null}
          {last ? (
            <p className={ui.muted}>
              <Badge tone={last.status === "ok" ? "green" : last.status === "failed" ? "red" : "blue"}>{last.status === "ok" ? "Loaded" : last.status === "failed" ? "Failed" : "Loading…"}</Badge> Last load{" "}
              {formatDateTime(last.startedAt)}
              {last.rowsLoaded ? ` · ${rows(last.rowsLoaded)} rows` : ""}
              {last.error ? ` · ${last.error}` : ""}
            </p>
          ) : connection.advertiserId ? (
            <p className={ui.muted}>Not loaded yet.</p>
          ) : null}
          {connection.advertiserId ? (
            <details style={{ overflowWrap: "anywhere" }}>
              <summary>View the table and what the figures mean</summary>
              <dl>
                {data.tables.map((table) => (
                  <div key={table}>
                    <dt>
                      <strong>{tableLabel(table)}</strong> <code>{table}</code>
                    </dt>
                    <dd style={{ margin: "0 0 8px" }}>{tableDescription(table)}</dd>
                  </div>
                ))}
              </dl>
            </details>
          ) : null}
          {canManage && (choosing || needsAccount) && !connection.needsReconnect ? (
            <TikTokChooser
              organisationId={organisationId}
              current={connection}
              onCancel={needsAccount ? undefined : () => setChoosing(false)}
              onSaved={(saved) => {
                setChoosing(false);
                setMessage(saved);
                status.reload();
                onChanged();
              }}
            />
          ) : null}
          {canManage ? (
            <div style={buttonRow}>
              {connection.needsReconnect || needsAccount ? (
                <Button variant={connection.needsReconnect ? "primary" : "secondary"} onClick={() => void signIn()} disabled={busy !== null}>
                  {busy === "connect" ? "Opening TikTok…" : "Connect again"}
                </Button>
              ) : null}
              {connection.advertiserId && !choosing && !connection.needsReconnect ? (
                <Button size="small" variant="secondary" onClick={() => setChoosing(true)} disabled={busy !== null}>
                  Change account or settings
                </Button>
              ) : null}
              <Link className={`${ui.button} ${ui.secondary} ${ui.small}`} href={TIKTOK_SETUP_PATH}>
                Check setup
              </Link>
              <Button size="small" variant="danger" onClick={() => void disconnect()} disabled={busy !== null}>
                {busy === "disconnect" ? "Disconnecting…" : "Disconnect"}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </Card>
  );
}

function TikTokChooser({ organisationId, current, onCancel, onSaved }: { organisationId: string; current: TikTokConnection; onCancel?: () => void; onSaved: (message: Message) => void }) {
  const list = useApiData<{ accounts: TikTokAdAccount[] }>("/api/analytics/tiktok/accounts", { organisationId });
  const [advertiserId, setAdvertiserId] = useState(current.advertiserId ?? "");
  const [reloadDaily, setReloadDaily] = useState(current.reloadDaily);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const accounts = list.data?.accounts ?? [];
  const chosen = advertiserId || accounts[0]?.id || "";

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api("/api/analytics/tiktok", { method: "PATCH", body: { organisationId, ...(chosen !== current.advertiserId ? { advertiserId: chosen } : {}), reloadDaily } });
      const { run } = await api<{ run: LoadRun }>("/api/analytics/tiktok/load", { method: "POST", body: { organisationId } });
      onSaved(loadMessage(run, "Saved. "));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {list.error ? <Notice tone="error">{list.error}</Notice> : null}
      {list.loading ? <p className={ui.muted}>Asking TikTok for your ad accounts…</p> : null}
      {list.data && !accounts.length ? <Notice tone="warning">TikTok lists no ad accounts for this sign-in. Connect again and tick your ad account at TikTok.</Notice> : null}
      {accounts.length ? (
        <>
          <Field label="Ad account">
            <select value={chosen} onChange={(event) => setAdvertiserId(event.target.value)}>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} ({account.currency || "?"}){account.active ? "" : " – not active"}
                </option>
              ))}
            </select>
          </Field>
          <label className={ui.checkbox}>
            <input type="checkbox" checked={reloadDaily} onChange={(event) => setReloadDaily(event.target.checked)} /> Load again every night after 4am
          </label>
        </>
      ) : null}
      {current.loadedThrough && chosen !== current.advertiserId ? <Notice tone="warning">Changing the ad account deletes what&apos;s loaded and loads the new one from the start.</Notice> : null}
      <div style={buttonRow}>
        <Button onClick={() => void save()} disabled={busy || !accounts.length}>
          {busy ? "Saving and loading…" : "Save and load"}
        </Button>
        {onCancel ? (
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** The TikTok app's form on the setup page: App ID and Secret (never shown again). Admins only. */
export function TikTokAppForm({ organisationId }: { organisationId: string }) {
  const app = useApiData<TikTokAppSettings>("/api/analytics/tiktok/app", { organisationId });
  if (app.error) return <Notice tone="error">{app.error}</Notice>;
  if (!app.data) return null;
  return <TikTokAppFields key={app.data.appId ?? ""} organisationId={organisationId} saved={app.data} onSaved={app.reload} />;
}

function TikTokAppFields({ organisationId, saved, onSaved }: { organisationId: string; saved: TikTokAppSettings; onSaved: () => void }) {
  const [appId, setAppId] = useState(saved.appId ?? "");
  const [appSecret, setAppSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await api("/api/analytics/tiktok/app", { method: "PUT", body: { organisationId, appId, appSecret } });
      setAppSecret("");
      setMessage({ tone: "success", text: "Saved. Once TikTok has approved the app, go on to step 4." });
      onSaved();
    } catch (caught) {
      setMessage({ tone: "error", text: errorMessage(caught) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void save(event)}>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      {saved.secretSaved && !message ? <Notice tone="success">The app is saved.</Notice> : null}
      <div className={ui.grid3}>
        <Field label="App ID">
          <input value={appId} inputMode="numeric" autoComplete="off" onChange={(event) => setAppId(event.target.value)} />
        </Field>
        <Field label="Secret" hint={saved.secretSaved ? "Saved, and never shown again. Leave blank to keep it." : "Stored encrypted on this server."}>
          <input type="password" value={appSecret} autoComplete="new-password" onChange={(event) => setAppSecret(event.target.value)} />
        </Field>
      </div>
      <div style={buttonRow}>
        <Button type="submit" disabled={busy || !appId.trim()}>
          {busy ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}

const CHECK_TONE: Record<TikTokCheck["state"], "green" | "red" | "amber" | "neutral"> = { ok: "green", problem: "red", warning: "amber", skipped: "neutral" };
const CHECK_WORD: Record<TikTokCheck["state"], string> = { ok: "OK", problem: "Fix this", warning: "Check", skipped: "Not yet" };

/** Check setup: asks TikTok about each part and says plainly what to fix. */
export function TikTokCheckSetup({ organisationId }: { organisationId: string }) {
  const [checks, setChecks] = useState<TikTokCheck[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      setChecks((await api<{ checks: TikTokCheck[] }>("/api/analytics/tiktok/check", { query: { organisationId } })).checks);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <Button variant="secondary" onClick={() => void run()} disabled={busy}>
        {busy ? "Checking with TikTok…" : "Check setup"}
      </Button>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {checks ? (
        <ul style={{ listStyle: "none", padding: 0, margin: "12px 0 0", display: "grid", gap: 10 }} aria-live="polite">
          {checks.map((check) => (
            <li key={check.id} style={{ overflowWrap: "anywhere" }}>
              <Badge tone={CHECK_TONE[check.state]}>{CHECK_WORD[check.state]}</Badge> <strong>{check.label}.</strong> {check.text}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
