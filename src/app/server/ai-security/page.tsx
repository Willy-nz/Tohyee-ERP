"use client";

import { useEffect, useState } from "react";
import { Button, Card, Notice, Page, PageHeader } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import type { AiEmergencyStatus } from "@/lib/ai/emergency-stop";

const endpoint = "/api/admin/ai-emergency";

export default function AiSecurityPage() {
  const [status, setStatus] = useState<AiEmergencyStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void api<{ status: AiEmergencyStatus }>(endpoint).then((result) => {
      if (active) setStatus(result.status);
    }).catch((caught: unknown) => { if (active) setError(errorMessage(caught)); });
    return () => { active = false; };
  }, []);

  async function change(stopped: boolean) {
    if (stopped && !window.confirm("Stop every AI connection on this server and permanently revoke its AI keys and sign-ins?")) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ status: AiEmergencyStatus }>(endpoint, { method: "POST", body: { stopped } });
      setStatus(result.status);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page>
      <PageHeader title="AI security" />
      <Card>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <h2>Emergency stop</h2>
        <p>Stop AI across every organisation on this server. Human sign-ins and non-AI integrations still work.</p>
        {status?.stopped
          ? <p>AI is stopped. Sign out and sign in again before allowing new connections. Old keys and sign-ins will not work again.</p>
          : <p>Completing the stop waits for current tools to finish. It does not undo work or take back data already sent.</p>}
        <Button disabled={!status || busy} onClick={() => void change(!status?.stopped)}>
          {busy ? "Working…" : status?.stopped ? "Allow new AI connections" : "Stop all AI and revoke access"}
        </Button>
      </Card>
    </Page>
  );
}
