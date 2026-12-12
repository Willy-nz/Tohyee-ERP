"use client";

import { type FormEvent, useState } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { Badge, Button, Card, Empty, Notice, ui } from "@/components/ui";
import { AGENT_NAME_MAX } from "@/lib/ai/agent-names";
import type { AgentAccount } from "@/lib/ai/agents";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { api, errorMessage } from "@/lib/client/api";
import styles from "./ai.module.css";

/**
 * The signed-in person's AI agent accounts (AGT1): the accounts their AI
 * works as. Each can be renamed, and turned off or on; off, everything that
 * works as it stops at once, in every organisation.
 */
export function AgentAccounts({ agents, onChanged }: { agents: AgentAccount[]; onChanged: () => void }) {
  const confirm = useConfirm();
  const [status, setStatus] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function change(agent: AgentAccount, body: { name?: string; isActive?: boolean; revokeCredentials?: boolean }, done: string) {
    setBusy(true);
    try {
      await api(`/api/ai/agents/${agent.id}`, { method: "POST", body });
      setStatus({ tone: "success", text: done });
      setRenaming(null);
      onChanged();
    } catch (caught) {
      setStatus({ tone: "error", text: errorMessage(caught) });
    } finally {
      setBusy(false);
    }
  }

  async function turn(agent: AgentAccount, on: boolean) {
    if (!on && !(await confirm(`Turn “${agent.name}” off? Every key and AI app that works as it stops straight away, in every organisation. This is a pause: its existing credentials can work again when turned on. Use Security lockdown if you suspect compromise.`))) return;
    await change(agent, { isActive: on }, on ? `Turned “${agent.name}” on.` : `Turned “${agent.name}” off.`);
  }

  async function lockdown(agent: AgentAccount) {
    if (!(await confirm(`Lock down “${agent.name}”? Every current key and connection will be revoked, across all organisations. Turning the account on again will not restore those credentials; reconnect your AI.`))) return;
    await change(agent, { isActive: false, revokeCredentials: true }, `Locked down “${agent.name}”. Reconnect it after investigating.`);
  }

  function rename(event: FormEvent<HTMLFormElement>, agent: AgentAccount) {
    event.preventDefault();
    if (renaming) void change(agent, { name: renaming.name }, `Renamed to “${renaming.name.trim()}”.`);
  }

  return (
    <Card title="Agent accounts" description="Your AI works as an account of its own, not as you. It shows under its own name in People and in history, and it can't sign in.">
      {status ? <Notice tone={status.tone}>{status.text}</Notice> : null}
      {agents.length === 0 ? (
        <Empty>None yet. One is made when you connect an AI app or make a key.</Empty>
      ) : (
        <ul className={styles.items}>
          {agents.map((agent) => (
            <li key={agent.id} className={styles.item}>
              <div className={styles.itemMain}>
                {renaming?.id === agent.id ? (
                  <form className={ui.inlineForm} onSubmit={(event) => rename(event, agent)}>
                    <input aria-label="Name" value={renaming.name} maxLength={AGENT_NAME_MAX} onChange={(event) => setRenaming({ id: agent.id, name: event.target.value })} required autoFocus />
                    <Button type="submit" size="small" disabled={busy}>
                      Save
                    </Button>
                    <Button variant="secondary" size="small" onClick={() => setRenaming(null)}>
                      Cancel
                    </Button>
                  </form>
                ) : (
                  <div className={styles.itemName}>
                    {agent.name} {agent.isActive ? null : <Badge tone="red">Off</Badge>}
                  </div>
                )}
                <div className={ui.muted}>
                  {agent.address}
                  {agent.organisations.length ? <> · {agent.organisations.map((entry) => `${entry.displayName} (${ROLE_LABELS[entry.role]})`).join(", ")}</> : <> · not in any organisation yet</>}
                </div>
              </div>
              {renaming?.id === agent.id ? null : (
                <div className={ui.actions}>
                  <Button variant="secondary" size="small" onClick={() => setRenaming({ id: agent.id, name: agent.name })}>
                    Rename
                  </Button>
                  <Button variant={agent.isActive ? "danger" : "secondary"} size="small" disabled={busy} onClick={() => void turn(agent, !agent.isActive)}>
                    {agent.isActive ? "Pause" : "Turn on"}
                  </Button>
                  <Button variant="danger" size="small" disabled={busy} onClick={() => void lockdown(agent)}>
                    Security lockdown
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
