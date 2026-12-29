"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { DateInput } from "@/components/date-input";
import { useApiData } from "@/components/hooks";
import { Button, Card, Field, FormError, Notice, PageHeader, ui } from "@/components/ui";
import { useUnsavedForm } from "@/components/use-unsaved-form";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import type { Ad } from "@/lib/marketing/ads";
import { AD_CHANNEL_WORDS, AD_CHANNELS, AD_FORMAT_WORDS, AD_FORMATS, AD_LAYOUT_WORDS, AD_LAYOUTS, AD_STAGE_WORDS, AD_STAGES, adNeeds, SEARCH_AD_LIMITS } from "@/lib/marketing/rules";
import { drawAd } from "./draw-ad";
import { pictureUrl, useCampaigns } from "./shared";
import styles from "./marketing.module.css";

export function AdEditor({ organisationId, adId }: { organisationId: string; adId: string }) {
  const loaded = useApiData<{ ad: Ad }>(`/api/marketing/ads/${adId}`, { organisationId });
  if (loaded.error) return <Notice tone="error">{loaded.error}</Notice>;
  if (!loaded.data) return <p role="status">Loading…</p>;
  return <Editor organisationId={organisationId} first={loaded.data.ad} />;
}

const typed = (ad: Ad) => ({
  name: ad.name, campaignId: ad.campaignId ?? "", channel: ad.channel, format: ad.format, stage: ad.stage, headline: ad.headline, body: ad.body, button: ad.button, link: ad.link, note: ad.note,
  layout: ad.layout, colour: ad.colour, plannedOn: ad.plannedOn ?? "",
});

/** Remounted by `key` after each save, so "unsaved" always means since the last one. */
function Editor({ organisationId, first }: { organisationId: string; first: Ad }) {
  const [ad, setAd] = useState(first);
  const [said, setSaid] = useState<string | null>(null);
  return <Form key={ad.version} organisationId={organisationId} ad={ad} said={said} onSaved={(next) => { setSaid("Saved."); setAd(next); }} />;
}

function Form({ organisationId, ad, said, onSaved }: { organisationId: string; ad: Ad; said: string | null; onSaved: (ad: Ad) => void }) {
  const { can } = useWorkspace();
  const edit = can("bookkeeper");
  const router = useRouter();
  const confirm = useConfirm();
  const campaigns = useCampaigns(organisationId).data?.campaigns ?? [];
  const [form, setForm] = useState(() => typed(ad));
  const [pictureId, setPictureId] = useState(ad.pictureId);
  const [picture, setPicture] = useState<HTMLImageElement | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(said);
  const unsaved = useUnsavedForm(form);
  const canvas = useRef<HTMLCanvasElement>(null);
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => { setMessage(null); setForm({ ...form, [key]: event.target.value }); };

  useEffect(() => {
    if (!pictureId) return;
    let stopped = false;
    const image = new Image();
    image.onload = () => { if (!stopped) setPicture(image); };
    image.onerror = () => { if (!stopped) setError("The picture couldn't be shown. Reload the page to try again."); };
    image.src = pictureUrl(organisationId, { id: ad.id, pictureId });
    return () => { stopped = true; };
  }, [organisationId, ad.id, pictureId]);

  const { format, layout, colour, headline, button } = form;
  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    const draw = () => drawAd(target, { format, layout, colour, headline, button }, picture, getComputedStyle(document.body).fontFamily);
    draw();
    // Again once the page's own letters have loaded.
    let stopped = false;
    void document.fonts.ready.then(() => { if (!stopped) draw(); });
    return () => { stopped = true; };
  }, [format, layout, colour, headline, button, picture]);

  async function run(what: string, work: () => Promise<void>) {
    setBusy(what);
    setError(null);
    setMessage(null);
    try {
      await work();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  }
  const save = (event: FormEvent) => {
    event.preventDefault();
    void run("save", async () => {
      const saved = await api<{ ad: Ad }>(`/api/marketing/ads/${ad.id}`, { method: "PATCH", body: { organisationId, version: ad.version, ...form, campaignId: form.campaignId || null, plannedOn: form.plannedOn || null } });
      unsaved.saved();
      onSaved(saved.ad);
    });
  };
  const addPicture = (file: File | undefined) => {
    if (!file) return;
    void run("picture", async () => {
      const body = new FormData();
      body.set("organisationId", organisationId);
      body.set("file", file);
      const response = await fetch(`/api/marketing/ads/${ad.id}/picture`, { method: "POST", body });
      const answer = (await response.json().catch(() => ({}))) as { ad?: Ad; error?: string };
      if (!response.ok || !answer.ad) throw new Error(answer.error ?? "The picture couldn't be added. Try again.");
      setPictureId(answer.ad.pictureId);
    });
  };
  const download = () =>
    void run("download", async () => {
      const blob = await new Promise<Blob | null>((done) => canvas.current?.toBlob(done, "image/png"));
      if (!blob) throw new Error("The picture couldn't be made. Try again.");
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `${form.name.replace(/[^\p{L}\p{N} -]/gu, "").trim() || "ad"}.png`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    });
  const copy = () =>
    void run("copy", async () => {
      await navigator.clipboard.writeText((form.format === "words" ? [form.headline, form.body, form.link] : [form.body, form.link]).filter((part) => part.trim()).join("\n\n"));
      setMessage("Words copied.");
    });
  async function remove() {
    if (!(await confirm("Remove this ad and its picture? This can't be undone."))) return;
    await run("remove", async () => {
      await api(`/api/marketing/ads/${ad.id}`, { method: "DELETE", query: { organisationId } });
      unsaved.saved();
      router.push("/marketing/ads");
    });
  }

  const words = form.format === "words";
  const needs = adNeeds({ ...form, hasPicture: pictureId !== null });
  const left = (value: string, limit: number) => `${value.trim().length} of ${limit} letters`;
  return (
    <form onSubmit={save} className={styles.form}>
      <PageHeader title={ad.name} actions={edit ? <Button type="submit" disabled={busy !== null}>{busy === "save" ? "Saving…" : "Save"}</Button> : null} />
      <FormError error={error} />
      {message ? <Notice tone="success">{message}</Notice> : null}
      <fieldset disabled={!edit} className={styles.editor}>
        <div className={ui.stack}>
          <Card title="Words and picture">
            <div className={ui.stack}>
              {ad.toCheck ? <Notice>Your AI made or changed this. Check the words, the picture and anything it says about the product before you use it.</Notice> : null}
              {ad.toCheck && ad.note ? <p className={ui.muted}>It said: {ad.note}</p> : null}
              {words || form.layout !== "picture" ? <Field label={words ? "Headline" : "Big words on the picture"} hint={words ? left(form.headline, SEARCH_AD_LIMITS.headline) : undefined}><textarea rows={2} value={form.headline} onChange={set("headline")} maxLength={200} placeholder="Their paw print, always with you" /></Field> : null}
              {!words && form.layout !== "picture" ? <Field label="Button on the picture"><input value={form.button} onChange={set("button")} maxLength={30} placeholder="Shop now" /></Field> : null}
              <Field label={words ? "Description" : "Words with the post"} hint={words ? left(form.body, SEARCH_AD_LIMITS.body) : undefined}><textarea rows={words ? 3 : 6} value={form.body} onChange={set("body")} maxLength={2200} /></Field>
              <Field label="Link"><input value={form.link} onChange={set("link")} maxLength={500} inputMode="url" placeholder="https://" /></Field>
              {!words ? (
                <div className={styles.fields}>
                  <Field label="Layout"><select value={form.layout} onChange={set("layout")}>{AD_LAYOUTS.map((name) => <option key={name} value={name}>{AD_LAYOUT_WORDS[name]}</option>)}</select></Field>
                  <Field label="Colour"><input type="color" value={form.colour} onChange={set("colour")} /></Field>
                  {form.layout !== "plain" ? <Field label={pictureId ? "Change the picture" : "Picture"}><input type="file" accept="image/jpeg,image/png" disabled={busy !== null} onChange={(event) => addPicture(event.target.files?.[0])} /></Field> : null}
                </div>
              ) : null}
            </div>
          </Card>
          <Card title="Plan">
            <div className={styles.fields}>
              <Field label="Name"><input value={form.name} onChange={set("name")} required maxLength={100} /></Field>
              <Field label="Campaign">
                <select value={form.campaignId} onChange={set("campaignId")}>
                  <option value="">None</option>
                  {campaigns.filter((campaign) => campaign.status !== "finished" || campaign.id === form.campaignId).map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.name}</option>)}
                </select>
              </Field>
              <Field label="Where it goes"><select value={form.channel} onChange={set("channel")}>{AD_CHANNELS.map((name) => <option key={name} value={name}>{AD_CHANNEL_WORDS[name]}</option>)}</select></Field>
              <Field label="Shape"><select value={form.format} onChange={set("format")}>{AD_FORMATS.map((name) => <option key={name} value={name}>{AD_FORMAT_WORDS[name]}</option>)}</select></Field>
              <Field label="Day to put it up"><DateInput value={form.plannedOn} onChange={set("plannedOn")} /></Field>
              <Field label="How far along" hint={needs.length ? `Before it's ready it needs ${needs.join(" and ")}.` : undefined}><select value={form.stage} onChange={set("stage")}>{AD_STAGES.map((name) => <option key={name} value={name}>{AD_STAGE_WORDS[name]}</option>)}</select></Field>
            </div>
            <Field label="Notes"><textarea rows={3} value={form.note} onChange={set("note")} maxLength={2000} /></Field>
            {form.campaignId ? <p><Link href={`/marketing/campaigns/${form.campaignId}`}>Open the campaign</Link></p> : null}
          </Card>
        </div>
        <section className={styles.preview} aria-label="How it looks">
          {words ? (
            <div className={styles.search}>
              <span className={styles.quiet}>{form.link.replace(/^https?:\/\//, "") || "yourshop.co.nz"}</span>
              <strong>{form.headline || "Headline"}</strong>
              <span>{form.body || "Description"}</span>
            </div>
          ) : (
            <>
              <canvas ref={canvas} role="img" aria-label={`The ad: ${form.headline || "no words yet"}`} />
              {form.body.trim() ? <p className={styles.caption}>{form.body}</p> : null}
            </>
          )}
          <div className={ui.actions}>
            {!words ? <Button variant="secondary" disabled={busy !== null || (form.layout !== "plain" && pictureId !== null && !picture)} onClick={download}>Download picture</Button> : null}
            <Button variant="secondary" disabled={busy !== null || !(form.body.trim() || form.link.trim() || (words && form.headline.trim()))} onClick={copy}>Copy words</Button>
            {edit ? <Button variant="danger" disabled={busy !== null} onClick={() => void remove()}>Remove</Button> : null}
          </div>
          <p className={ui.muted}>Tohyee doesn&apos;t post it for you. Download it, then put it up yourself.</p>
        </section>
      </fieldset>
    </form>
  );
}
