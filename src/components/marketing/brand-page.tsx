"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { useApiData } from "@/components/hooks";
import { Button, Card, Field, FormError, Notice, PageHeader, ui } from "@/components/ui";
import { useUnsavedForm } from "@/components/use-unsaved-form";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import type { MarketingBrand } from "@/lib/marketing/brand";
import styles from "./marketing.module.css";

const EXAMPLE = `Warm and plain. Never pushy.
We say "keepsake", not "merch".
Never promise a delivery date.
On now: free chain with a pendant until 31 January.`;

/** What ads should look and sound like, for people and for an AI to read before it makes any (MKT14). */
export function BrandPage({ organisationId }: { organisationId: string }) {
  const loaded = useApiData<{ brand: MarketingBrand }>("/api/marketing/brand", { organisationId });
  return (
    <>
      <PageHeader title="Your brand" />
      {loaded.error ? <Notice tone="error">{loaded.error}</Notice> : loaded.data ? <Loaded organisationId={organisationId} first={loaded.data.brand} /> : <p role="status">Loading…</p>}
    </>
  );
}

/** Remounted after each save, so "unsaved" always means since the last one. */
function Loaded({ organisationId, first }: { organisationId: string; first: MarketingBrand }) {
  const [state, setState] = useState({ brand: first, saves: 0 });
  return <BrandForm key={state.saves} organisationId={organisationId} brand={state.brand} said={state.saves > 0} onSaved={(brand) => setState({ brand, saves: state.saves + 1 })} />;
}

function BrandForm({ organisationId, brand, said, onSaved }: { organisationId: string; brand: MarketingBrand; said: boolean; onSaved: (brand: MarketingBrand) => void }) {
  const { can } = useWorkspace();
  const [notes, setNotes] = useState(brand.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(said);
  const unsaved = useUnsavedForm(notes);
  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const answer = await api<{ brand: MarketingBrand }>("/api/marketing/brand", { method: "PATCH", body: { organisationId, notes } });
      unsaved.saved();
      onSaved(answer.brand);
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  }
  return (
    <>
      <Card title="How you sound">
        <form onSubmit={(event) => void save(event)} className={ui.stack}>
          <Field label="What should your AI know before it makes an ad?" hint="How you sound, words to use or avoid, and what's on offer now.">
            <textarea rows={10} value={notes} onChange={(event) => { setSaved(false); setNotes(event.target.value); }} maxLength={4000} disabled={!can("bookkeeper")} placeholder={EXAMPLE} />
          </Field>
          <FormError error={error} />
          {saved ? <Notice tone="success">Saved. Your AI reads this each time.</Notice> : null}
          {can("bookkeeper") ? <div className={ui.actions}><Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button></div> : null}
        </form>
      </Card>
      <Card title="Your colour">
        <div className={styles.inline}>
          {brand.colour ? <span className={styles.swatch} style={{ background: brand.colour }} aria-hidden="true" /> : null}
          <span>{brand.colour ? `New ads start in ${brand.colour.toUpperCase()}.` : "Not chosen yet, so new ads start in blue."}</span>
          {can("admin") ? <Link href="/operations/settings">{brand.colour ? "Change it" : "Choose it"}</Link> : null}
        </div>
      </Card>
    </>
  );
}
