"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Button, Card, Notice, ui } from "@/components/ui";
import { LinkForm } from "@/components/work-photos";
import type { LoadRun } from "@/lib/analytics/sources";
import { api, errorMessage } from "@/lib/client/api";
import { formatDateTime } from "@/lib/format";

export type WorkPhotosSource = { linked: boolean; lastLoad: LoadRun | null };

const count = (rows: string | null) => `${Number(rows ?? 0).toLocaleString("en-NZ")} photos and videos`;

/** Analytics › Data sources: the linked BooBooHome's Work folder (WPH7). */
export function WorkPhotosCard({ organisationId, source, canManage, onChanged }: { organisationId: string; source: WorkPhotosSource; canManage: boolean; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const run = source.lastLoad;

  async function refresh() {
    setBusy(true);
    setMessage(null);
    try {
      const { run: done } = await api<{ run: LoadRun }>("/api/analytics/work-photos", { method: "POST", body: { organisationId } });
      setMessage(done.status === "ok" ? { tone: "success", text: `Loaded ${count(done.rowsLoaded)}.` } : { tone: "error", text: `The work photos weren't loaded: ${done.error} The last copy is still there.` });
    } catch (caught) {
      setMessage({ tone: "error", text: errorMessage(caught) });
    } finally {
      setBusy(false);
      onChanged();
    }
  }

  if (!source.linked) return canManage ? <LinkForm organisationId={organisationId} onLinked={() => void refresh()} /> : null;
  return (
    <Card title="Work photos" actions={canManage ? <Button size="small" onClick={() => void refresh()} disabled={busy}>{busy ? "Loading…" : "Refresh now"}</Button> : null}>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <p className={ui.muted}>
        {run ? (
          <>
            <Badge tone={run.status === "ok" ? "green" : run.status === "failed" ? "red" : "blue"}>{run.status === "ok" ? "Loaded" : run.status === "failed" ? "Failed" : "Loading…"}</Badge> {formatDateTime(run.startedAt)}
            {run.status === "ok" ? ` · ${count(run.rowsLoaded)}` : ""}
            {run.error ? ` · ${run.error}` : ""}
          </>
        ) : (
          "Not loaded yet. The list loads tonight, or now with Refresh now."
        )}
      </p>
      <p><Link href="/operations/work-photos">Look through the photos</Link></p>
    </Card>
  );
}
