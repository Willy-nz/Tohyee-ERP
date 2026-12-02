"use client";

import { useState } from "react";
import { useApiData } from "@/components/hooks";
import { Button, Field, Notice, ui } from "@/components/ui";
import { consentLevels } from "@/components/auth/connect-consent";
import { AI_ACCESS_LEVEL_HELP, AI_ACCESS_LEVEL_LABELS, type AiAccessLevel, FULL_ACCESS_CONNECTION_WARNING } from "@/lib/ai/access-levels";
import type { JoinableConnection } from "@/lib/ai/oauth/connection-organisations";
import { api, errorMessage } from "@/lib/client/api";

/**
 * Adds this organisation to an AI app the person already connected (to
 * another organisation), so they don't set the app up again. Shown only
 * when there's one to add it to.
 */
export function AddToConnectedApp({ organisationId, ceiling, onAdded }: { organisationId: string; ceiling: AiAccessLevel; onAdded: () => void }) {
  const joinable = useApiData<{ connections: JoinableConnection[] }>("/api/ai/connections", { organisationId });
  const [group, setGroup] = useState("");
  const [accessLevel, setAccessLevel] = useState<AiAccessLevel>("read");
  const [fullConfirmed, setFullConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const connections = joinable.data?.connections ?? [];
  if (connections.length === 0 && !status) return null;
  const chosen = connections.find((entry) => entry.connectionGroup === group) ?? connections[0] ?? null;

  async function add() {
    if (!chosen) return;
    setBusy(true);
    try {
      await api("/api/ai/connections", {
        method: "POST",
        body: { organisationId, connectionGroup: chosen.connectionGroup, accessLevel, ...(accessLevel === "full" ? { confirmFullAccess: fullConfirmed } : {}) },
      });
      setStatus({ tone: "success", text: `“${chosen.appName}” can use these books now. In a chat, ask it to switch to this organisation.` });
      setAccessLevel("read");
      setFullConfirmed(false);
      joinable.reload();
      onAdded();
    } catch (caught) {
      setStatus({ tone: "error", text: errorMessage(caught) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {status ? <Notice tone={status.tone}>{status.text}</Notice> : null}
      {chosen ? (
        <form
          className={ui.inlineForm}
          onSubmit={(event) => {
            event.preventDefault();
            void add();
          }}
        >
          <Field label="Add these books to an app you've connected">
            <select value={chosen.connectionGroup} onChange={(event) => setGroup(event.target.value)}>
              {connections.map((entry) => (
                <option key={entry.connectionGroup} value={entry.connectionGroup}>
                  {entry.appName} ({entry.appHost}): {entry.organisations.join(", ")}
                </option>
              ))}
            </select>
          </Field>
          <Field label="What it may do" hint={AI_ACCESS_LEVEL_HELP[accessLevel]}>
            <select
              value={accessLevel}
              onChange={(event) => {
                setAccessLevel(event.target.value as AiAccessLevel);
                setFullConfirmed(false);
              }}
            >
              {consentLevels(ceiling).map((level) => (
                <option key={level} value={level}>
                  {AI_ACCESS_LEVEL_LABELS[level]}
                </option>
              ))}
            </select>
          </Field>
          <Button type="submit" disabled={busy || (accessLevel === "full" && !fullConfirmed)}>
            Add
          </Button>
        </form>
      ) : null}
      {accessLevel === "full" ? (
        <Notice tone="warning">
          <p>
            <strong>Full access posts into your books.</strong> {FULL_ACCESS_CONNECTION_WARNING}
          </p>
          <label>
            <input type="checkbox" checked={fullConfirmed} onChange={(event) => setFullConfirmed(event.target.checked)} /> I understand. Give this app Full access.
          </label>
        </Notice>
      ) : null}
    </>
  );
}
