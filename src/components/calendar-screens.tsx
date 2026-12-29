"use client";

import { type FormEvent, useState } from "react";
import { useApiData } from "@/components/hooks";
import { Badge, Button, Card, Empty, Field, Notice, ui } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import type { CalendarScreen } from "@/lib/shared-calendar/screens";

const when = (iso: string) => new Date(iso).toLocaleString("en-NZ", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** The signed-in person's calendar screens (SC7-SC9): make a key, see when each last looked, stop one. */
export function CalendarScreens({ organisationId }: { organisationId: string }) {
  const screens = useApiData<{ screens: CalendarScreen[] }>("/api/calendar/screens", { organisationId });
  const [name, setName] = useState("");
  const [canChange, setCanChange] = useState(true);
  const [made, setMade] = useState<{ key: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      screens.reload();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }
  const create = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const result = await api<{ key: string; screen: CalendarScreen }>("/api/calendar/screens", { method: "POST", body: { organisationId, name, canChange } });
      setMade({ key: result.key, name: result.screen.name });
      setName("");
    });
  };
  const list = screens.data?.screens ?? [];
  return (
    <Card title="Screens">
      <Notice>Anyone who can see the screen sees every event. With Workshop on, it also gets how jobs are going, but never customers&apos; names or money.</Notice>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {screens.error ? <Notice tone="error">{screens.error}</Notice> : null}
      {made ? (
        <Notice tone="success">
          Here&apos;s the key for {made.name}. Copy it now: Tohyee won&apos;t show it again.
          <pre style={{ whiteSpace: "pre-wrap", wordBreak: "break-all", margin: "8px 0 0" }}>{made.key}</pre>
        </Notice>
      ) : null}
      {screens.data && !list.length ? <Empty>No screens yet.</Empty> : null}
      {list.length ? (
        <div className={ui.tableWrap}>
          <table className={`${ui.table} ${ui.stackOnPhone}`}>
            <thead>
              <tr>
                <th>Screen</th>
                <th>May</th>
                <th>Last looked</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((screen) => (
                <tr key={screen.id}>
                  <td data-label="Screen">
                    <strong>{screen.name}</strong> {screen.revokedAt ? <Badge tone="neutral">Stopped</Badge> : null}
                  </td>
                  <td data-label="May">{screen.canChange ? "Look and change" : "Look only"}</td>
                  <td data-label="Last looked">{screen.lastUsedAt ? when(screen.lastUsedAt) : "Never"}</td>
                  <td>
                    {screen.revokedAt ? null : (
                      <button type="button" className={ui.linkButton} disabled={busy} onClick={() => void run(async () => void (await api(`/api/calendar/screens/${screen.id}/revoke`, { method: "POST", body: { organisationId } })))}>
                        Stop
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <form className={ui.inlineForm} onSubmit={create}>
        <Field label="Screen name">
          <input value={name} maxLength={60} required placeholder="Kitchen" onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="May">
          <select value={canChange ? "change" : "look"} onChange={(event) => setCanChange(event.target.value === "change")}>
            <option value="change">Look and change</option>
            <option value="look">Look only</option>
          </select>
        </Field>
        <Button type="submit" variant="secondary" disabled={busy}>
          Make a key
        </Button>
      </form>
    </Card>
  );
}
