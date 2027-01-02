"use client";

import { type FormEvent, useState } from "react";
import { useApiData } from "@/components/hooks";
import { Button, Card, Field, FormError, Notice, PageHeader } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate } from "@/lib/format";
import type { WaitingKit } from "@/lib/marketing/kit-rules";
import type { Kits } from "@/lib/marketing/kits";
import styles from "./hub.module.css";

const dayOf = (at: string) => formatDate(new Intl.DateTimeFormat("en-CA").format(new Date(at)));
const people = (count: number) => `${count} ${count === 1 ? "order" : "orders"}`;

/** For Marketing's home page: how many are waiting, and the way in. */
export function KitsCard({ organisationId }: { organisationId: string }) {
  const { data } = useApiData<Kits>("/api/marketing/kits", { organisationId });
  if (!data || (!data.waiting.length && !data.ordered.length)) return null;
  return (
    <Card title="Kits to follow up" href="/marketing/kits">
      <p><strong className={styles.big}>{data.waiting.length}</strong> bought only a kit and haven&apos;t ordered a piece</p>
    </Card>
  );
}

/** Marketing › Kits to follow up (MKT50). */
export function KitsScreen({ organisationId }: { organisationId: string }) {
  const { can } = useWorkspace();
  const edit = can("bookkeeper");
  const loaded = useApiData<Kits>("/api/marketing/kits", { organisationId });
  const [changed, setChanged] = useState<Kits | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const kits = changed ?? loaded.data;

  async function save(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      setChanged(await api<Kits>("/api/marketing/kits", { method: "PATCH", body: { organisationId, ...body } }));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }
  const row = (kit: WaitingKit, ordered: boolean) => (
    <li key={`${kit.connectionId} ${kit.orderId}`}>
      <span className={styles.what}>
        <strong>{kit.customer || "No name"}</strong>
        <span className={styles.quiet}>{[kit.orderName, dayOf(kit.on), kit.kits > 1 ? `${kit.kits} kits` : null].filter(Boolean).join(" · ")}</span>
        {kit.before ? <span className={styles.quiet}>Bought a piece before this kit: {kit.before}</span> : null}
        {kit.maybe.length && !ordered ? <span className={styles.maybe}>Maybe ordered as {kit.maybe.map((other) => `${other.customer} (${other.orderName})`).join(", ")}</span> : null}
      </span>
      {edit ? (
        <label className={styles.already}>
          <input type="checkbox" checked={ordered} disabled={busy} aria-label={`${kit.customer} ${kit.orderName} already ordered`} onChange={() => void save({ connectionId: kit.connectionId, orderId: kit.orderId, ordered: !ordered })} />
          Already ordered
        </label>
      ) : null}
    </li>
  );
  return (
    <>
      <PageHeader title="Kits to follow up" />
      {loaded.error ? <Notice tone="error">{loaded.error}</Notice> : !kits ? <p role="status">Loading…</p> : null}
      <FormError error={error} />
      {kits ? (
        <Card title={`${people(kits.waiting.length)} with only a kit`}>
          {kits.waiting.length ? <ul className={styles.subscriptions}>{kits.waiting.map((kit) => row(kit, false))}</ul> : <p className={styles.quiet}>None waiting.</p>}
          {kits.ordered.length ? <details className={styles.more}><summary>Ticked as ordered ({kits.ordered.length})</summary><ul className={styles.subscriptions}>{kits.ordered.map((kit) => row(kit, true))}</ul></details> : null}
          {edit ? <LeaveOut key={kits.leaveOut} names={kits.leaveOut} busy={busy} onSave={(leaveOut) => save({ leaveOut })} /> : null}
        </Card>
      ) : null}
    </>
  );
}

function LeaveOut({ names, busy, onSave }: { names: string; busy: boolean; onSave: (names: string) => Promise<void> }) {
  const [text, setText] = useState(names);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void onSave(text);
  };
  return (
    <details className={styles.more}>
      <summary>Names to leave out</summary>
      <form className={styles.form} onSubmit={submit}>
        <Field label="Never list orders from" hint="One name to a line, as it is on the order."><textarea rows={3} maxLength={2000} value={text} onChange={(event) => setText(event.target.value)} /></Field>
        <div><Button type="submit" size="small" disabled={busy || text === names}>Save</Button></div>
      </form>
    </details>
  );
}
