"use client";

import { useState } from "react";
import { Badge, Button, Card, Field, Notice, ui } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate } from "@/lib/format";
import type { FarmingSettings } from "@/lib/farming/paddocks";

/**
 * The organisation's own LINZ Data Service key (LZ1), for owners and
 * admins: it lets a person's own AI look up addresses and land parcels to
 * draw the farm's map. The key is kept on Tohyee's server and never shown
 * again: only its last four characters.
 */
export function LinzDataKeyCard({ organisationId, settings, onSaved }: { organisationId: string; settings: FarmingSettings; onSaved: () => void }) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const state = settings.linzDataKey ?? { saved: false, savedOn: null, endsWith: null };

  async function save(value: string | null) {
    if (value !== null && !/^[A-Za-z0-9]{16,64}$/.test(value)) {
      setError("That doesn't look like a LINZ Data Service key: it's one line of letters and numbers, with no spaces. Copy the whole key again.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api("/api/farming/settings", { method: "PATCH", body: { organisationId, linzDataKey: value } });
      setKey("");
      onSaved();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title="Property boundaries for your AI"
      description="With your own free LINZ Data Service key, your AI can look up an address and the land parcels there, and draw them on the farm's map."
      actions={<Badge tone={state.saved ? "green" : "neutral"}>{state.saved ? "On" : "Off"}</Badge>}
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {state.saved ? (
        <p>
          A key ending <strong>{state.endsWith}</strong> is saved{state.savedOn ? ` (${formatDate(state.savedOn)})` : ""}.
        </p>
      ) : null}
      <ol>
        <li>
          Sign in, or make a free account, at{" "}
          <a href="https://data.linz.govt.nz" target="_blank" rel="noreferrer">
            data.linz.govt.nz
          </a>
          .
        </li>
        <li>Click your name, then API Keys, then Create API Key. The key needs to allow web services (WFS).</li>
        <li>Copy the key and paste it here.</li>
      </ol>
      <div className={ui.inlineForm}>
        <Field label={state.saved ? "New LINZ Data Service key" : "LINZ Data Service key"}>
          <input value={key} autoComplete="off" spellCheck={false} maxLength={64} onChange={(event) => setKey(event.target.value)} />
        </Field>
        <Button disabled={busy || !key.trim()} onClick={() => void save(key.trim())}>
          Save
        </Button>
        {state.saved ? (
          <Button variant="secondary" disabled={busy} onClick={() => void save(null)}>
            Remove the key
          </Button>
        ) : null}
      </div>
      <p className={ui.muted}>
        The key stays on Tohyee&apos;s server and isn&apos;t shown again. Tohyee uses it only when your AI asks LINZ for an address or parcels; LINZ&apos;s terms apply. Parcels show where titles lie and aren&apos;t for defining legal boundaries.
      </p>
    </Card>
  );
}
