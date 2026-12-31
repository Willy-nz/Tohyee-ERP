"use client";

import { type FormEvent, useState } from "react";
import { Button, Field, FormError, ui } from "@/components/ui";
import { useUnsavedForm } from "@/components/use-unsaved-form";
import { api, errorMessage } from "@/lib/client/api";
import { type IdeaKind, type Permission, PERMISSION_WORDS, PERMISSIONS } from "@/lib/marketing/content-rules";
import { BODY_WORDS, bodyLimit, IDEA_LIMITS } from "@/lib/marketing/idea-rules";
import type { Idea } from "@/lib/marketing/ideas";
import shared from "./marketing.module.css";

type Name = "body" | "category" | "tags" | "suits" | "caption" | "slides" | "saidBy" | "source" | "link" | "why" | "borrow" | "ours" | "note";
type Box = { name: Name; label: string; rows?: number; placeholder?: string };

const SHORT: Record<IdeaKind, Box[]> = {
  hook: [{ name: "category", label: "Category" }, { name: "suits", label: "What it suits", placeholder: "Reel, close-up of the bench" }, { name: "tags", label: "Tags", placeholder: "winter, gifts" }, { name: "link", label: "Link" }],
  words: [{ name: "saidBy", label: "Who" }, { name: "source", label: "Where", placeholder: "Shop review" }, { name: "category", label: "Worry or wish", placeholder: "Will it arrive in time?" }, { name: "tags", label: "Product and tags" }, { name: "link", label: "Link" }],
  save: [{ name: "saidBy", label: "Account", placeholder: "@account" }, { name: "link", label: "Link" }, { name: "category", label: "Collection" }, { name: "suits", label: "Type", placeholder: "Reel" }, { name: "tags", label: "Tags" }],
};
const LONG: Record<IdeaKind, Box[]> = {
  hook: [{ name: "caption", label: "Caption", rows: 4 }, { name: "slides", label: "Slides", rows: 3 }, { name: "note", label: "Notes", rows: 2 }],
  words: [{ name: "note", label: "Notes", rows: 2 }],
  save: [{ name: "why", label: "Why it works", rows: 2 }, { name: "borrow", label: "What to borrow", rows: 2 }, { name: "ours", label: "Our version, in our own words", rows: 3 }, { name: "caption", label: "Their caption", rows: 3 }, { name: "note", label: "Notes", rows: 2 }],
};
const limitOf = (kind: IdeaKind, name: Name) => (name === "body" ? bodyLimit(kind) : name === "tags" ? undefined : IDEA_LIMITS[name]);

/** Adds an idea, or changes one. */
export function IdeaForm({ organisationId, kind, idea, onCancel, onSaved }: { organisationId: string; kind: IdeaKind; idea: Idea | null; onCancel: () => void; onSaved: (idea: Idea) => void }) {
  const names: Name[] = ["body", ...[...SHORT[kind], ...LONG[kind]].map((box) => box.name)];
  const [first] = useState(() => Object.fromEntries(names.map((name) => [name, name === "tags" ? (idea?.tags.join(", ") ?? "") : (idea?.[name] ?? "")])) as Record<Name, string>);
  const [form, setForm] = useState(first);
  const [permission, setPermission] = useState<Permission>(idea?.permission ?? "unknown");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unsaved = useUnsavedForm({ form, permission });

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    // Only what was changed is sent, so words nobody touched stay exactly as they were.
    const fields = Object.fromEntries(names.filter((name) => form[name] !== first[name]).map((name) => [name, form[name]]));
    const body = { organisationId, ...fields, ...(kind === "words" ? { permission } : {}) };
    try {
      const answer = idea
        ? await api<{ idea: Idea }>(`/api/marketing/ideas/${idea.id}`, { method: "PATCH", body: { ...body, version: idea.version } })
        : await api<{ idea: Idea }>("/api/marketing/ideas", { method: "POST", body: { ...body, kind } });
      unsaved.saved();
      onSaved(answer.idea);
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  }
  const box = ({ name, label, rows, placeholder }: Box) => {
    const props = { value: form[name], maxLength: limitOf(kind, name), placeholder, onChange: (event: { target: { value: string } }) => setForm({ ...form, [name]: event.target.value }) };
    return <Field key={name} label={label}>{rows ? <textarea rows={rows} {...props} /> : <input {...props} />}</Field>;
  };
  return (
    <form className={ui.stack} onSubmit={(event) => void save(event)}>
      {box({ name: "body", label: kind === "words" ? "What they said, word for word" : BODY_WORDS[kind], rows: 3 })}
      <div className={shared.fields}>
        {SHORT[kind].map(box)}
        {kind === "words" ? (
          <Field label="Can it be shared?">
            <select value={permission} onChange={(event) => setPermission(event.target.value as Permission)}>{PERMISSIONS.map((each) => <option key={each} value={each}>{PERMISSION_WORDS[each]}</option>)}</select>
          </Field>
        ) : null}
      </div>
      {LONG[kind].map(box)}
      <FormError error={error} />
      <div className={ui.actions}>
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
        <Button variant="secondary" onClick={() => unsaved.discard(onCancel)}>Cancel</Button>
      </div>
    </form>
  );
}
