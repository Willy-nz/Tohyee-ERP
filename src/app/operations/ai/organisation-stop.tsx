"use client";

import { useState } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { useApiData } from "@/components/hooks";
import { Button, Card, Notice } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import type { AiEmergencyStatus } from "@/lib/ai/emergency-stop";

const endpoint = "/api/ai/organisation-stop";

export function OrganisationAiStop({ organisationId, onChanged, compact = false }: { organisationId: string; compact?: boolean; onChanged: () => void }) {
  const status = useApiData<{ status: AiEmergencyStatus }>(endpoint, { organisationId });
  const stopped = status.data?.status.stopped;
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function change() {
    if (stopped === undefined) return;
    if (!stopped && !(await confirm("Keys and access to these books will be revoked. AI can keep working in other organisations. This can't undo work already committed.", {
      title: "Stop AI for this organisation?",
      confirmLabel: "Stop AI here",
      danger: true,
    }))) return;
    setBusy(true);
    setError(null);
    try {
      await api(endpoint, { method: "POST", body: { stopped: !stopped, organisationId } });
      status.reload();
      onChanged();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  if (compact && !stopped && !error && !status.error) return null;
  return (
    <Card title="AI access for this organisation">
      {error || status.error ? <Notice tone="error">{error ?? status.error}</Notice> : null}
      <p>{stopped
        ? "AI is stopped for these books. Sign out and back in before allowing new connections here. Previous access is not restored."
        : "Stop AI here if you suspect a problem. AI in other organisations and normal sign-ins keep working."}</p>
      <Button type="button" disabled={stopped === undefined || busy} onClick={() => void change()}>
        {busy ? "Working…" : stopped ? "Allow new AI connections here" : "Stop AI for this organisation"}
      </Button>
    </Card>
  );
}
