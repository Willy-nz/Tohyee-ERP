"use client";

import { type CSSProperties, useEffect, useMemo, useState } from "react";
import { useApiData } from "@/components/hooks";
import { Button, Card, Field, Notice, ui } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { brandHex, brandPalette, iconPalette, navigationColour, navigationDarkColour } from "@/lib/organisations/brand-colour";
import styles from "./brand.module.css";

const changed = "tohyee:brand-changed";
const pathFor = (id: string) => `/api/organisations/${encodeURIComponent(id)}/brand`;
type Brand = { colour: string | null };

function variables(colour: string | null): CSSProperties {
  const palette = brandPalette(colour);
  const icons = iconPalette(colour);
  return {
    "--nav-fill": navigationColour(colour),
    "--nav-fill-dark": navigationDarkColour(colour),
    "--icon-rotation": icons.rotation,
    "--icon-saturation": icons.saturation,
    "--brand-light": palette.light,
    "--brand-dark": palette.dark,
    "--brand-light-hover": palette.lightHover,
    "--brand-dark-hover": palette.darkHover,
  } as CSSProperties;
}

export function useBusinessBrand(organisationId: string | null) {
  const { data, reload } = useApiData<Brand>(organisationId ? pathFor(organisationId) : null);
  useEffect(() => {
    if (!organisationId) return;
    window.addEventListener(changed, reload);
    window.addEventListener("focus", reload);
    return () => {
      window.removeEventListener(changed, reload);
      window.removeEventListener("focus", reload);
    };
  }, [organisationId, reload]);
  // useApiData hides the last result immediately when the request key changes.
  const colour = data?.colour ?? null;
  return useMemo(() => variables(colour), [colour]);
}

export function BrandCard({ organisationId }: { organisationId: string }) {
  const { data, error } = useApiData<Brand>(pathFor(organisationId));
  if (error) return <Notice tone="error">{error}</Notice>;
  return data ? <BrandEditor key={organisationId} organisationId={organisationId} initial={data.colour} /> : null;
}

const presets = { Blue: "#2455ce", Teal: "#00756d", Plum: "#843d78", Rust: "#ab4724" };

function BrandEditor({ organisationId, initial }: { organisationId: string; initial: string | null }) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const colour = brandHex(draft);
  const invalid = draft !== null && !colour;
  const dirty = draft !== saved;

  function preview(value: string | null) {
    setDraft(value);
    setError(null);
    setSuccess(false);
  }

  async function apply() {
    if (busy || invalid || !dirty) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api<Brand>(pathFor(organisationId), { method: "PUT", body: { colour } });
      setSaved(result.colour);
      setDraft(result.colour);
      setSuccess(true);
      window.dispatchEvent(new Event(changed));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Brand colour">
      <p className={ui.muted}>Applies to Accounting, CRM and Analytics for everyone in this organisation. Shades adjust for readability.</p>
      <div className={styles.editor}>
        <div className={styles.controls}>
          <div className={ui.actions}>
            <input aria-label="Choose brand colour" type="color" disabled={busy} value={colour ?? presets.Blue} onChange={(e) => preview(e.target.value)} />
            <Field label="Hex colour">
              <input value={draft ?? presets.Blue} disabled={busy} maxLength={7} aria-invalid={invalid} onChange={(e) => preview(e.target.value)} />
            </Field>
          </div>
          <div className={ui.actions}>
            {Object.entries(presets).map(([name, hex]) => (
              <button type="button" key={hex} disabled={busy} className={styles.swatch} aria-pressed={!invalid && (colour ?? presets.Blue) === hex} onClick={() => preview(hex)}>
                <span style={{ backgroundColor: hex }} />{name}
              </button>
            ))}
          </div>
        </div>
        <div className={styles.preview} style={variables(invalid ? saved : colour)} aria-label="Brand preview" role="group">
          <div className={styles.light}><span>Light</span><strong>New invoice</strong></div>
          <div className={styles.dark}><span>Dark</span><strong>New invoice</strong></div>
        </div>
      </div>
      {invalid ? <Notice tone="error">Enter # and six hex digits.</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {success ? <Notice tone="success">Brand colour saved.</Notice> : null}
      <div className={ui.actions}>
        <Button disabled={busy || invalid || !dirty} onClick={() => void apply()}>{busy ? "Saving…" : "Apply"}</Button>
        <Button variant="secondary" disabled={busy || !dirty} onClick={() => preview(saved)}>Cancel</Button>
        <Button variant="secondary" disabled={busy || draft === null} onClick={() => preview(null)}>Restore default</Button>
      </div>
    </Card>
  );
}
