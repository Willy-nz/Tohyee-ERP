"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { useApiData } from "@/components/hooks";
import { Button, Card, Field, FormError, Notice, PageHeader, ui } from "@/components/ui";
import { useUnsavedForm } from "@/components/use-unsaved-form";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import type { MarketingBrand } from "@/lib/marketing/brand";
import { BRAND_SECTIONS, brandLines, type BrandSection } from "@/lib/marketing/brand-rules";
import { LookCard } from "./hub-look";
import styles from "./marketing.module.css";
import voice from "./voice.module.css";

/** What posts and ads should look and sound like, for people and for an AI to read before it makes any (MKT14, MKT22). */
export function BrandPage({ organisationId }: { organisationId: string }) {
  const loaded = useApiData<{ brand: MarketingBrand }>("/api/marketing/brand", { organisationId });
  return (
    <>
      <PageHeader title="Your brand" />
      {loaded.error ? <Notice tone="error">{loaded.error}</Notice> : loaded.data ? <Sections key={organisationId} organisationId={organisationId} first={loaded.data.brand} /> : <p role="status">Loading…</p>}
    </>
  );
}

const headId = (key: BrandSection) => `brand-${key}`;

/** Each section's first line; opening one shows it all. One is open at a time. */
function Sections({ organisationId, first }: { organisationId: string; first: MarketingBrand }) {
  const { can } = useWorkspace();
  const confirm = useConfirm();
  const edit = can("bookkeeper");
  const [brand, setBrand] = useState(first);
  // `was` is what the section said when it was opened.
  const [open, setOpen] = useState<{ key: BrandSection; was: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState("");

  async function show(key: BrandSection | null) {
    if (busy) return;
    if (open && open.text !== open.was && !(await confirm("What you typed will be lost.", { title: "Discard it?", confirmLabel: "Discard", cancelLabel: "Keep editing", danger: true }))) return;
    setError(null);
    setSaved("");
    setOpen(key ? { key, was: brand[key] ?? "", text: brand[key] ?? "" } : null);
  }
  /** Sends only what changed, so someone else's change to another section stays. */
  async function send(changes: Record<string, unknown>, what: string): Promise<boolean> {
    setBusy(true);
    setError(null);
    setSaved("");
    try {
      setBrand((await api<{ brand: MarketingBrand }>("/api/marketing/brand", { method: "PATCH", body: { organisationId, ...changes } })).brand);
      setSaved(`${what} saved.`);
      return true;
    } catch (caught) {
      setError(errorMessage(caught));
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!open) return;
    const { key, was, text } = open;
    if (!(await send({ [key]: text, was: { [key]: was } }, BRAND_SECTIONS.find((section) => section.key === key)!.title))) return;
    setOpen(null);
    document.getElementById(headId(key))?.focus();
  }

  const filledCount = BRAND_SECTIONS.filter(({ key }) => brandLines(brand[key]).length > 0).length;
  return (
    <>
      {saved ? <Notice tone="success">{saved}</Notice> : null}
      {!open ? <FormError error={error} /> : null}
      <div className={voice.progress}>
        <span><strong>{filledCount} of {BRAND_SECTIONS.length}</strong> brand notes filled in</span>
        <span className={voice.progressBar} aria-hidden="true">
          <span className={voice.progressFill} style={{ width: `${Math.round((filledCount / BRAND_SECTIONS.length) * 100)}%` }} />
        </span>
      </div>
      <div className={voice.sections}>
        {BRAND_SECTIONS.map(({ key, title, max, example }) => {
          const shown = open?.key === key ? open : null;
          const firstLine = brandLines(brand[key])[0] ?? null;
          return (
            <div key={key} className={voice.section}>
              <h2>
                <button type="button" id={headId(key)} className={voice.head} aria-expanded={shown !== null} onClick={() => void show(shown ? null : key)}>
                  <strong><span className={`${voice.dot} ${firstLine ? voice.dotFilled : ""}`} aria-hidden="true" />{title}</strong>
                  <span className={voice.first}>{shown ? "" : (firstLine ?? "Empty")}</span>
                  <ChevronDown size={18} className={voice.chevron} aria-hidden="true" />
                </button>
              </h2>
              {shown ? (
                <div className={voice.body}>
                  {edit ? (
                    <form onSubmit={(event) => void save(event)} className={ui.stack}>
                      <Editor label={key === "never" ? "Never say, one to a line" : title} text={shown.text} max={max} example={example} onChange={(text) => setOpen({ ...shown, text })} />
                      <FormError error={error} />
                      <div className={ui.actions}>
                        <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
                        <Button variant="secondary" disabled={busy} onClick={() => void show(null)}>Cancel</Button>
                      </div>
                    </form>
                  ) : <p className={voice.words}>{brand[key] ?? "Empty"}</p>}
                </div>
              ) : null}
            </div>
          );
        })}
        <div className={voice.switch}>
          <label className={ui.checkbox}>
            <input type="checkbox" checked={brand.noHyphens} disabled={!edit || busy} onChange={(event) => void send({ noHyphens: event.target.checked }, "No hyphenated words")} />
            No hyphenated words
          </label>
        </div>
      </div>
      <Card title="Your colour">
        <div className={styles.inline}>
          {brand.colour ? <span className={styles.swatch} style={{ background: brand.colour }} aria-hidden="true" /> : null}
          <span>{brand.colour ? `New ads start in ${brand.colour.toUpperCase()}.` : "Not chosen yet, so new ads start in blue."}</span>
          {can("admin") ? <Link href="/operations/settings">{brand.colour ? "Change it" : "Choose it"}</Link> : null}
        </div>
      </Card>
      <LookCard organisationId={organisationId} />
    </>
  );
}

/** Asks before leaving the page loses what's typed. */
function Editor({ label, text, max, example, onChange }: { label: string; text: string; max: number; example: string; onChange: (text: string) => void }) {
  useUnsavedForm(text);
  return <Field label={label}><textarea rows={8} maxLength={max} value={text} placeholder={example} onChange={(event) => onChange(event.target.value)} /></Field>;
}
