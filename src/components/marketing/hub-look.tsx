"use client";

import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { useApiData } from "@/components/hooks";
import { Button, Card, FormError, Notice } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { type Look, LOOK_PARTS, LOOK_START, LOOK_WORDS, lookVariables } from "@/lib/marketing/look-rules";
import styles from "./hub.module.css";

const TOHYEE: Look = { main: null, accent: null, paper: null };
const CHANGED = "tohyee:marketing-look-changed";

const lookClass = (look: Look) => `${styles.look} ${look.main ? styles.linked : ""}`;
const lookStyle = (look: Look) => lookVariables(look) as CSSProperties;

/** Marketing's own colours around a page (MKT35). Until they've loaded, and where none are chosen, it's Tohyee's look. */
export function HubLook({ organisationId, children }: { organisationId: string; children: ReactNode }) {
  const { data, reload } = useApiData<{ look: Look }>("/api/marketing/look", { organisationId });
  useEffect(() => {
    window.addEventListener(CHANGED, reload);
    return () => window.removeEventListener(CHANGED, reload);
  }, [reload]);
  const look = data?.look ?? TOHYEE;
  return <div className={`${lookClass(look)} ${look.paper ? styles.paper : ""} ${styles.page}`} style={lookStyle(look)}>{children}</div>;
}

/** Chooses the three colours. */
export function LookCard({ organisationId }: { organisationId: string }) {
  const { data, error } = useApiData<{ look: Look }>("/api/marketing/look", { organisationId });
  return <Card title="Marketing's look">{error ? <Notice tone="error">{error}</Notice> : data ? <Chooser key={organisationId} organisationId={organisationId} first={data.look} /> : <p role="status">Loading…</p>}</Card>;
}

function Chooser({ organisationId, first }: { organisationId: string; first: Look }) {
  const { can } = useWorkspace();
  const edit = can("bookkeeper");
  const [saved, setSaved] = useState(first);
  const [look, setLook] = useState(first);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = LOOK_PARTS.some((part) => look[part] !== saved[part]);
  async function save() {
    setBusy(true);
    setError(null);
    try {
      const { look: now } = await api<{ look: Look }>("/api/marketing/look", { method: "PATCH", body: { organisationId, ...look } });
      setSaved(now);
      setLook(now);
      window.dispatchEvent(new Event(CHANGED));
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className={styles.colours}>
        {LOOK_PARTS.map((part) => (
          <label key={part}>
            <input type="color" value={look[part] ?? LOOK_START[part]} disabled={!edit || busy} onChange={(event) => setLook({ ...look, [part]: event.target.value })} />
            {LOOK_WORDS[part]}{look[part] ? null : <span className={styles.quiet}>Tohyee&apos;s</span>}
          </label>
        ))}
      </div>
      <div className={`${lookClass(look)} ${styles.sample}`} style={lookStyle(look)} aria-hidden="true">
        <span className={styles.sampleBand}>Morning</span>
        <span className={styles.sampleFocus}>Next step</span>
        <span className={styles.sampleCard}>Card</span>
      </div>
      <FormError error={error} />
      {edit ? (
        <div className={styles.line}>
          <Button disabled={busy || !changed} onClick={() => void save()}>{busy ? "Saving…" : "Save"}</Button>
          <Button variant="secondary" disabled={busy || LOOK_PARTS.every((part) => look[part] === null)} onClick={() => setLook(TOHYEE)}>Use Tohyee&apos;s</Button>
        </div>
      ) : null}
    </>
  );
}
