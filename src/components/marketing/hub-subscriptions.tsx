"use client";

import { type FormEvent, useState } from "react";
import { AmountInput } from "@/components/amount-input";
import { useConfirm } from "@/components/confirm-dialog";
import { useApiData } from "@/components/hooks";
import { MoreMenu } from "@/components/more-menu";
import { Badge, Button, Card, Field, FormError, Notice, RefreshProblem } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate, formatMoney } from "@/lib/format";
import { EVERY, type Every, EVERY_WORDS, type FoundSubscription, renewsWords, SUBSCRIPTION_VERDICT_WORDS, type SubscriptionVerdict, VERDICTS } from "@/lib/marketing/hub-rules";
import type { Subscription, Subscriptions } from "@/lib/marketing/subscriptions";
import styles from "./hub.module.css";

type Loaded = Subscriptions & { found: FoundSubscription[] };

/** What's paid for again and again (MKT34). */
export function SubscriptionsCard({ organisationId }: { organisationId: string }) {
  const { can, current } = useWorkspace();
  const confirm = useConfirm();
  const edit = can("bookkeeper");
  const loaded = useApiData<Loaded>("/api/marketing/subscriptions", { organisationId });
  const [form, setForm] = useState<Subscription | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const money = (amount: string, currency: string) => `${currency === current?.baseCurrency ? "$" : `${currency} `}${formatMoney(amount)}`;

  async function send(method: "POST" | "PATCH" | "DELETE", where: string, body: Record<string, unknown> = {}): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/marketing/subscriptions${where}`, method === "DELETE" ? { method, query: { organisationId } } : { method, body: { organisationId, ...body } });
      loaded.reload();
      return true;
    } catch (caught) {
      setError(errorMessage(caught));
      return false;
    } finally {
      setBusy(false);
    }
  }
  const remove = async (one: Subscription) => {
    if (await confirm("It's taken off this list. Nothing is cancelled with them.", { title: `Remove ${one.name}?`, confirmLabel: "Remove", danger: true })) await send("DELETE", `/${one.id}`);
  };
  const on = loaded.data?.subscriptions.filter((one) => !one.endedOn) ?? [];
  const ended = loaded.data?.subscriptions.filter((one) => one.endedOn) ?? [];
  const row = (one: Subscription) => (
    <li key={one.id}>
      <span className={styles.what}>
        <strong>{one.name}</strong>
        <span className={styles.quiet}>{[`${money(one.amount, one.currencyCode)} ${EVERY_WORDS[one.every]}`, one.endedOn ? `ended ${formatDate(one.endedOn)}` : one.renewsOn ? `renews ${formatDate(one.renewsOn)}` : null].filter(Boolean).join(" · ")}</span>
        {one.note ? <span className={styles.quiet}>{one.note}</span> : null}
      </span>
      {one.soon !== null ? <Badge tone="amber">{renewsWords(one.soon)}</Badge> : null}
      {!one.endedOn ? (
        edit ? <select aria-label={`Keep ${one.name}?`} value={one.verdict} disabled={busy} onChange={(event) => void send("PATCH", `/${one.id}`, { verdict: event.target.value, version: one.version })}>{VERDICTS.map((each) => <option key={each} value={each}>{SUBSCRIPTION_VERDICT_WORDS[each]}</option>)}</select>
          : <Badge>{SUBSCRIPTION_VERDICT_WORDS[one.verdict]}</Badge>
      ) : null}
      {edit ? (
        <MoreMenu label={`More for ${one.name}`} items={[
          { label: "Change", onSelect: () => setForm(one) },
          { label: one.endedOn ? "Still going" : "It has ended", onSelect: () => void send("PATCH", `/${one.id}`, { ended: !one.endedOn, version: one.version }) },
          { label: "Remove", danger: true, onSelect: () => void remove(one) },
        ]} />
      ) : null}
    </li>
  );
  return (
    <Card title="Subscriptions" actions={edit ? <Button size="small" variant="secondary" disabled={form !== null} onClick={() => setForm("new")}>Add</Button> : null}>
      {loaded.error ? <Notice tone="error">{loaded.error}</Notice> : !loaded.data ? <p role="status">Loading…</p> : null}
      <RefreshProblem problem={loaded.refreshError} loadedAt={loaded.loadedAt} onRetry={loaded.reload} />
      <FormError error={error} />
      {loaded.data?.totals.map((total) => <p key={total.currencyCode}><strong className={styles.big}>{money(total.month, total.currencyCode)}</strong> a month, {money(total.year, total.currencyCode)} a year</p>)}
      {form ? <SubscriptionForm key={form === "new" ? "new" : form.id} one={form === "new" ? null : form} currency={current?.baseCurrency ?? "NZD"} busy={busy} onCancel={() => setForm(null)}
        onSave={async (body) => { if (await send(form === "new" ? "POST" : "PATCH", form === "new" ? "" : `/${form.id}`, body)) setForm(null); }} /> : null}
      {loaded.data?.found.length ? (
        <section className={styles.found} aria-label="Found in your bank">
          <h3>Are these subscriptions?</h3>
          <ul className={styles.subscriptions}>
            {loaded.data.found.map((one) => (
              <li key={one.bankWords}>
                <span className={styles.what}><strong>{one.name}</strong><span className={styles.quiet}>{money(one.amount, one.currencyCode)} {EVERY_WORDS[one.every]} · paid {one.times} times, last {formatDate(one.lastOn)}</span></span>
                <Button size="small" disabled={busy} aria-label={`Yes, ${one.name} is one`} onClick={() => void send("POST", "", { name: one.name, amount: one.amount, currencyCode: one.currencyCode, every: one.every, renewsOn: one.renewsOn, bankWords: one.bankWords })}>Yes</Button>
                <Button size="small" variant="secondary" disabled={busy} aria-label={`${one.name} is not one`} onClick={() => void send("POST", "/not", { bankWords: one.bankWords })}>Not one</Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {on.length ? <ul className={styles.subscriptions}>{on.map(row)}</ul> : loaded.data && !form ? <p className={styles.quiet}>None listed.</p> : null}
      {ended.length ? <details className={styles.more}><summary>Ended ({ended.length})</summary><ul className={styles.subscriptions}>{ended.map(row)}</ul></details> : null}
    </Card>
  );
}

function SubscriptionForm({ one, currency, busy, onSave, onCancel }: { one: Subscription | null; currency: string; busy: boolean; onSave: (body: Record<string, unknown>) => Promise<void>; onCancel: () => void }) {
  const [name, setName] = useState(one?.name ?? "");
  const [amount, setAmount] = useState(one?.amount ?? "");
  const [code, setCode] = useState(one?.currencyCode ?? currency);
  const [every, setEvery] = useState<Every>(one?.every ?? "month");
  const [renewsOn, setRenewsOn] = useState(one?.renewsOn ?? "");
  const [verdict, setVerdict] = useState<SubscriptionVerdict>(one?.verdict ?? "keep");
  const [note, setNote] = useState(one?.note ?? "");
  function save(event: FormEvent) {
    event.preventDefault();
    // The day is only sent when it was changed: the one shown is worked out from the one kept.
    void onSave({ name, amount, currencyCode: code.trim().toUpperCase(), every, verdict, note, ...(renewsOn === (one?.renewsOn ?? "") ? {} : { renewsOn: renewsOn || null }), ...(one ? { version: one.version } : {}) });
  }
  return (
    <form className={styles.form} onSubmit={save}>
      <div className={styles.fields}>
        <Field label="Name"><input required maxLength={120} value={name} placeholder="Design app" onChange={(event) => setName(event.target.value)} /></Field>
        <Field label="Amount"><AmountInput required negative={false} value={amount} onChange={setAmount} /></Field>
        <Field label="Currency"><input required maxLength={3} value={code} onChange={(event) => setCode(event.target.value)} /></Field>
        <Field label="Every"><select value={every} onChange={(event) => setEvery(event.target.value as Every)}>{EVERY.map((each) => <option key={each} value={each}>{each === "week" ? "Week" : each === "month" ? "Month" : "Year"}</option>)}</select></Field>
        <Field label="Renews on"><input type="date" value={renewsOn} onChange={(event) => setRenewsOn(event.target.value)} /></Field>
        <Field label="Keep it?"><select value={verdict} onChange={(event) => setVerdict(event.target.value as SubscriptionVerdict)}>{VERDICTS.map((each) => <option key={each} value={each}>{SUBSCRIPTION_VERDICT_WORDS[each]}</option>)}</select></Field>
        <Field label="Note"><input maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} /></Field>
      </div>
      <div className={styles.line}>
        <Button type="submit" disabled={busy}>Save</Button>
        <Button variant="secondary" disabled={busy} onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
