"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ClipboardEvent, type FormEvent, useEffect, useEffectEvent, useState } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { DateInput } from "@/components/date-input";
import { useApiData } from "@/components/hooks";
import { MoreMenu } from "@/components/more-menu";
import { Button, Card, Field, FormError, Notice, PageHeader, ui } from "@/components/ui";
import { useUnsavedForm } from "@/components/use-unsaved-form";
import { WorkChooser } from "@/components/work-photo-picker";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { todayInBrowser } from "@/lib/format";
import { captionLimit, type PostJob, POST_STATUS_WORDS, POST_STATUSES, POST_TYPE_WORDS, POST_TYPES, type PostStatus } from "@/lib/marketing/content-rules";
import { anotherLike, dayWith, shotLines } from "@/lib/marketing/plan";
import type { Post } from "@/lib/marketing/posts";
import { CaptionChecks, MakeItButton } from "./post-make-it";
import { PurposeChooser } from "./purpose";
import { PostResults } from "./post-results";
import { KindBadge, useCampaigns } from "./shared";
import { UseAgain } from "./use-again";
import { VideoPreview, videoUrl } from "./video-preview";
import { WorkThumb } from "./work-thumb";
import own from "./content.module.css";
import { copyText } from "./copy-text";
import styles from "./marketing.module.css";
import plan from "./plan.module.css";

/** One post, story or email (MKT20). */
export function PostEditor({ organisationId, postId }: { organisationId: string; postId: string }) {
  const loaded = useApiData<{ post: Post }>(`/api/marketing/posts/${postId}`, { organisationId });
  if (loaded.error) return <Notice tone="error">{loaded.error}</Notice>;
  if (!loaded.data) return <p role="status">Loading…</p>;
  return <Editor organisationId={organisationId} first={loaded.data.post} />;
}

const typed = (post: Post) => ({
  type: post.type, title: post.title, hook: post.hook, caption: post.caption, slides: post.slides, shots: post.shots, note: post.note, campaignId: post.campaignId ?? "", plannedOn: post.plannedOn ?? "",
  job: (post.job ?? "") as PostJob | "", socialProof: post.socialProof, trial: post.trial,
});

/** Remounted by `key` after each save, so "unsaved" always means since the last one. */
function Editor({ organisationId, first }: { organisationId: string; first: Post }) {
  const [post, setPost] = useState(first);
  const [said, setSaid] = useState<string | null>(null);
  return <Form key={post.version} organisationId={organisationId} post={post} said={said} onSaved={(next) => { setSaid("Saved."); setPost(next); }} />;
}

function Form({ organisationId, post: first, said, onSaved }: { organisationId: string; post: Post; said: string | null; onSaved: (post: Post) => void }) {
  const { can } = useWorkspace();
  const edit = can("bookkeeper");
  const router = useRouter();
  const confirm = useConfirm();
  const campaigns = useCampaigns(organisationId).data?.campaigns ?? [];
  const [post, setPost] = useState(first);
  const [form, setForm] = useState(() => typed(first));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(said);
  const [copied, setCopied] = useState(false);
  const unsaved = useUnsavedForm(form);
  const { videoId } = post;
  const email = form.type === "email";
  const limit = captionLimit(form.type);
  const change = (key: keyof typeof form, value: string | boolean) => {
    setMessage(null);
    if (key === "caption") setCopied(false);
    // Only a reel can be a trial.
    setForm((now) => ({ ...now, [key]: value, ...(key === "type" && value !== "reel" ? { trial: false } : {}) }));
  };
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => change(key, event.target.value);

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
  /** Saves what's typed along with how far along it is. */
  const saveAs = (status: PostStatus) =>
    void run("save", async () => {
      const saved = await api<{ post: Post }>(`/api/marketing/posts/${post.id}`, {
        method: "PATCH",
        body: { organisationId, version: post.version, ...form, shots: shotLines(form.shots).join("\n"), status, campaignId: form.campaignId || null, plannedOn: dayWith(status, form.plannedOn, todayInBrowser()) },
      });
      unsaved.saved();
      onSaved(saved.post);
    });
  const save = (event: FormEvent) => { event.preventDefault(); saveAs(post.status); };
  const copy = async () => {
    setError(null);
    try {
      await copyText(form.caption);
      setCopied(true);
    } catch {
      setError("It couldn't be copied. Press and hold the words below to copy them.");
    }
  };
  const another = () =>
    void run("another", async () => {
      const made = await api<{ post: Post }>("/api/marketing/posts", { method: "POST", body: { organisationId, ...anotherLike(post) } });
      router.push(`/marketing/posts/${made.post.id}`);
    });
  /** What's saved has moved on: shown straight away, unless something typed here isn't saved. Then the person says which to keep. */
  const [newer, setNewer] = useState<Post | null>(null);
  const changed = (next: Post) => {
    if (!unsaved.unsaved) onSaved(next);
    else if (JSON.stringify(typed(next)) === JSON.stringify(typed(post))) setPost(next);
    else setNewer(next);
  };
  // Back from Claude, or another tab: anything it wrote on this card is shown.
  const look = useEffectEvent(async () => {
    if (document.visibilityState !== "visible" || busy) return;
    try {
      const { post: saved } = await api<{ post: Post }>(`/api/marketing/posts/${post.id}`, { query: { organisationId } });
      if (saved.version > post.version && saved.version !== newer?.version) changed(saved);
    } catch {
      // Not reachable just now: saving says so if it matters.
    }
  });
  useEffect(() => {
    const again = () => void look();
    window.addEventListener("focus", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.removeEventListener("focus", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, []);
  const chooseVideo = async (clip: { id: string }) => onSaved((await api<{ post: Post }>(`/api/marketing/posts/${post.id}/video`, { method: "POST", body: { organisationId, version: post.version, photoId: clip.id } })).post);
  const chooseCover = async (photo: { id: string }) => onSaved((await api<{ post: Post }>(`/api/marketing/posts/${post.id}/cover`, { method: "POST", body: { organisationId, version: post.version, photoId: photo.id } })).post);
  const removeCover = () => void run("cover", async () => onSaved((await api<{ post: Post }>(`/api/marketing/posts/${post.id}/cover`, { method: "DELETE", query: { organisationId, version: post.version } })).post));
  const removeVideo = () => void run("video", async () => onSaved((await api<{ post: Post }>(`/api/marketing/posts/${post.id}/video`, { method: "DELETE", query: { organisationId, version: post.version } })).post));
  async function remove() {
    if (!(await confirm(`Remove "${post.title}"? This can't be undone.`))) return;
    await run("remove", async () => {
      await api(`/api/marketing/posts/${post.id}`, { method: "DELETE", query: { organisationId } });
      unsaved.saved();
      router.push("/marketing/calendar");
    });
  }

  const formId = `post-${post.id}`;
  return (
    <div className={styles.form}>
      <Link href="/marketing/calendar" className={styles.back}>← Calendar</Link>
      <PageHeader title={post.title} actions={<><KindBadge kind={post.type} />{edit ? <Button type="submit" form={formId} variant={unsaved.unsaved ? "primary" : "secondary"} disabled={busy !== null}>{busy === "save" ? "Saving…" : "Save"}</Button> : null}</>} />
      <FormError error={error} />
      {message ? <Notice tone="success">{message}</Notice> : null}
      {newer ? (
        <Notice tone="warning">
          This was changed somewhere else while you were typing.{" "}
          <Button size="small" variant="secondary" onClick={() => { unsaved.saved(); onSaved(newer); }}>Show the new version</Button>{" "}
          <Button size="small" variant="secondary" onClick={() => { setPost(newer); setNewer(null); }}>Keep mine</Button>
        </Notice>
      ) : null}
      {post.ideaPermission === "no" ? (
        <Notice tone="error">
          The customer this started from doesn&apos;t want their words shared.{" "}
          {edit ? <Button size="small" variant="secondary" disabled={busy !== null || unsaved.unsaved} onClick={() => void run("idea", async () => onSaved((await api<{ post: Post }>(`/api/marketing/posts/${post.id}`, { method: "PATCH", body: { organisationId, version: post.version, ideaId: null } })).post))}>Words taken out</Button> : null}
        </Notice>
      ) : post.ideaPermission === "unknown" && post.status !== "posted" ? <Notice tone="warning">Ask the customer before you share their words.</Notice> : null}
      <div className={styles.editor}>
        <form id={formId} onSubmit={save}>
          <fieldset disabled={!edit || busy !== null} className={`${ui.stack} ${styles.editFields}`}>
            <Card title="Words">
              <div className={ui.stack}>
                {post.toCheck ? <Notice>Your AI wrote this. Check the words and anything it says about the product before you use it.</Notice> : null}
                {post.toCheck && post.note ? <p className={ui.muted}>Note: {post.note}</p> : null}
                {post.toCheck && edit ? <div><Button disabled={busy !== null} onClick={() => saveAs("ready")}>Looks good, mark it ready</Button></div> : null}
                <Field label={email ? "Subject line" : "Hook"}><textarea rows={2} value={form.hook} onChange={set("hook")} maxLength={1000} /></Field>
                <Field label={email ? "Email" : "Caption"} hint={<span className={form.caption.length > limit ? own.tooLong : undefined}>{form.caption.length.toLocaleString("en-NZ")} / {limit.toLocaleString("en-NZ")} characters</span>}><textarea rows={email ? 14 : 8} value={form.caption} onChange={set("caption")} maxLength={limit} /></Field>
                <CaptionChecks organisationId={organisationId} post={post} caption={form.caption} />
                {form.type === "carousel" ? <Field label="Slides"><textarea rows={6} value={form.slides} onChange={set("slides")} maxLength={5000} placeholder={"1. Before\n2. Halfway\n3. Finished"} /></Field> : null}
              </div>
            </Card>
            {!email || form.shots ? <Card title="Still to film"><Shots value={form.shots} edit={edit} onChange={(shots) => change("shots", shots)} /></Card> : null}
            {edit || videoId || post.coverId ? (
              <Card title="Picture and video">
                <div className={plan.media}>
                {unsaved.unsaved ? <p className={styles.quiet}>Save your changes first, then choose.</p> : null}
                {edit || post.coverId ? (
                  <div className={plan.picture}>
                    {post.coverId ? <WorkThumb organisationId={organisationId} id={post.coverId} /> : null}
                    {post.coverName ? <span>{post.coverName}</span> : null}
                    {edit ? <WorkChooser organisationId={organisationId} kind="photo" label={post.coverId ? "Change the picture" : "Choose a picture"} disabled={busy !== null || unsaved.unsaved} onChoose={chooseCover} unlinked={email ? <span className={styles.quiet}>Link BooBooHome in <Link href="/operations/work-photos">Work photos</Link> to use your pictures.</span> : null} /> : null}
                    {edit && post.coverId ? <Button size="small" variant="secondary" disabled={busy !== null || unsaved.unsaved} onClick={removeCover}>Take it off</Button> : null}
                  </div>
                ) : null}
                {(edit && !email) || videoId ? <div className={styles.inline}>
                  {post.videoName ? <span>{post.videoName}</span> : null}
                  <WorkChooser organisationId={organisationId} kind="video" label={videoId ? "Change the video" : "Choose a video"} disabled={busy !== null || unsaved.unsaved} onChoose={chooseVideo} unlinked={<span className={styles.quiet}>Link BooBooHome in <Link href="/operations/work-photos">Work photos</Link> to use your pictures and videos.</span>} />
                  {videoId ? <Button size="small" variant="secondary" disabled={busy !== null || unsaved.unsaved} onClick={removeVideo}>Take it off</Button> : null}
                </div> : null}
                </div>
              </Card>
            ) : null}
            <Card title="Plan">
              <div className={styles.fields}>
                <Field label="Title"><input value={form.title} onChange={set("title")} required maxLength={100} /></Field>
                <Field label="Type"><select value={form.type} onChange={set("type")}>{POST_TYPES.map((name) => <option key={name} value={name}>{POST_TYPE_WORDS[name]}</option>)}</select></Field>
                <Field label="Day"><DateInput value={form.plannedOn} onChange={set("plannedOn")} /></Field>
                <Field label="Campaign">
                  <select value={form.campaignId} onChange={set("campaignId")}>
                    <option value="">None</option>
                    {campaigns.filter((campaign) => campaign.status !== "finished" || campaign.id === form.campaignId).map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.name}</option>)}
                  </select>
                </Field>
              </div>
              <PurposeChooser value={form} canTrial={form.type === "reel"} disabled={!edit || busy !== null} onChange={(next) => { for (const [key, value] of Object.entries(next)) change(key as keyof typeof form, value); }} />
              <Field label="Notes"><textarea rows={3} value={form.note} onChange={set("note")} maxLength={2000} /></Field>
            </Card>
          </fieldset>
        </form>
        <section className={styles.preview} aria-label="Put it up">
          <div className={`${ui.actions} ${own.post}`}>
            <Button disabled={!form.caption.trim()} onClick={() => void copy()}>{copied ? "Copied" : email ? "Copy email" : "Copy caption"}</Button>
            {videoId ? <a className={`${ui.button} ${ui.secondary}`} href={videoUrl(organisationId, videoId, true)}>Save video</a> : null}
            {edit && post.status !== "posted" ? <Button variant="secondary" disabled={busy !== null} onClick={() => saveAs("posted")}>Mark posted</Button> : null}
            {edit ? <MoreMenu items={[
              { label: "Make another like it", onSelect: another, disabled: busy !== null || unsaved.unsaved },
              { label: "Remove", onSelect: () => void remove(), danger: true, disabled: busy !== null },
            ]} /> : null}
          </div>
          <p role="status" className={styles.said}>{copied ? "Copied." : ""}</p>
          <fieldset className={own.steps} disabled={!edit || busy !== null} aria-label="How far along">
            {POST_STATUSES.map((status) => <button key={status} type="button" aria-pressed={post.status === status} onClick={() => { if (status !== post.status) saveAs(status); }}>{POST_STATUS_WORDS[status]}</button>)}
          </fieldset>
          {unsaved.unsaved ? (edit ? <p className={styles.quiet}>Save first to use Make it.</p> : null) : <MakeItButton organisationId={organisationId} post={post} />}
          <PostResults organisationId={organisationId} post={post} onChanged={changed} />
          {videoId ? <VideoPreview key={videoId} src={videoUrl(organisationId, videoId)} caption="" channel={POST_TYPE_WORDS[form.type]} /> : null}
        </section>
      </div>
      <UseAgain organisationId={organisationId} post={post} unsaved={unsaved.unsaved} />
    </div>
  );
}

/** What's still to film, one to a line. Ticking one takes it off, and Undo puts it back. */
function Shots({ value, edit, onChange }: { value: string; edit: boolean; onChange: (value: string) => void }) {
  const [done, setDone] = useState<{ line: string; before: string } | null>(null);
  const [adding, setAdding] = useState("");
  const lines = value ? value.split("\n") : [];
  const write = (next: string[]) => { setDone(null); onChange(next.join("\n")); };
  const add = (text: string) => { write([...lines, ...shotLines(text)]); setAdding(""); };
  const paste = (event: ClipboardEvent<HTMLInputElement>) => {
    const text = event.clipboardData.getData("text");
    if (!text.includes("\n")) return;
    event.preventDefault();
    add(`${adding}${text}`);
  };
  return (
    <div className={own.shots}>
      {lines.map((line, index) => (
        <div key={index}>
          <input type="checkbox" checked={false} aria-label={`Filmed: ${line}`} onChange={() => { onChange(lines.filter((_, at) => at !== index).join("\n")); setDone({ line, before: value }); }} />
          <input value={line} aria-label={`To film, ${index + 1}`} onChange={(event) => write(lines.map((was, at) => (at === index ? event.target.value : was)))} />
        </div>
      ))}
      {edit ? (
        <div>
          <input value={adding} aria-label="Add something to film" placeholder="Add" maxLength={300} onChange={(event) => setAdding(event.target.value)} onPaste={paste} onBlur={() => { if (adding.trim()) add(adding); }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); if (adding.trim()) add(adding); } }} />
        </div>
      ) : lines.length ? null : <p className={ui.muted}>Nothing.</p>}
      <div role="status">{done ? <><span className={styles.quiet}>Filmed: {done.line}</span> <Button size="small" variant="secondary" onClick={() => { onChange(done.before); setDone(null); }}>Undo</Button></> : null}</div>
    </div>
  );
}
