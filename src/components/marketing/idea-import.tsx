"use client";

import { useRef, useState } from "react";
import { Button, Field, FormError, Notice, ui } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { type IdeaKind, PERMISSION_WORDS } from "@/lib/marketing/content-rules";
import { IDEA_COLUMNS, ideasFromTable, type IdeaMapping, type IdeaTable, type ListProblem, matchColumns, MAX_IDEAS_AT_ONCE, type ReadIdea, readIdeaTable } from "@/lib/marketing/idea-import";
import type { ImportAnswer } from "@/lib/marketing/ideas";
import { decodeText } from "@/lib/spreadsheets/delimited";
import shared from "./marketing.module.css";
import styles from "./ideas.module.css";

const MAX_BYTES = 10 * 1024 * 1024;
const SHOWN = 10;
const PLACEHOLDER: Record<IdeaKind, string> = {
  hook: "Hook, Category, Format, Slides, Caption, Notes, Posted",
  words: "Quote, Who, Where, Product, Worry or wish, Permission",
  save: "Link, Account, Words on screen, Caption, Type, Collection",
};

type Checked = { fresh: ReadIdea[]; already: number; problems: ListProblem[] };

/** Brings in a list from a spreadsheet or an AI: read here, checked and saved by the server (MKT26). */
export function IdeaImport({ organisationId, kind, onAdded, onClose }: { organisationId: string; kind: IdeaKind; onAdded: () => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const [table, setTable] = useState<IdeaTable | null>(null);
  const [mapping, setMapping] = useState<IdeaMapping>({});
  const [checked, setChecked] = useState<Checked | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Counts checks, so a slow answer to an older one is dropped. */
  const turn = useRef(0);

  /** 500 at a time, however long the list is. */
  async function send(ideas: ReadIdea[], check: boolean, each: (answer: ImportAnswer, part: ReadIdea[]) => void) {
    for (let from = 0; from < ideas.length; from += MAX_IDEAS_AT_ONCE) {
      const part = ideas.slice(from, from + MAX_IDEAS_AT_ONCE);
      each(await api<ImportAnswer>("/api/marketing/ideas/import", { method: "POST", body: { organisationId, kind, check, ideas: part.map(({ idea }) => idea) } }), part);
    }
  }

  async function check(from: IdeaTable, columns: IdeaMapping) {
    const mine = ++turn.current;
    setChecked(null);
    setError(null);
    setBusy(true);
    try {
      const read = ideasFromTable(kind, from, columns);
      const result: Checked = { fresh: [], already: read.repeated, problems: [...read.problems] };
      await send(read.ideas, true, (answer, part) => {
        const [here, wrong] = [new Set(answer.already), new Map(answer.problems.map(({ at, message }) => [at, message]))];
        part.forEach((entry, at) => {
          if (wrong.has(at)) result.problems.push({ row: entry.row, message: wrong.get(at)! });
          else if (here.has(at)) result.already += 1;
          else result.fresh.push(entry);
        });
      });
      if (turn.current === mine) setChecked(result);
    } catch (caught) {
      if (turn.current === mine) setError(errorMessage(caught));
    } finally {
      if (turn.current === mine) setBusy(false);
    }
  }

  function startAgain() {
    turn.current += 1;
    setBusy(false);
    setTable(null);
    setChecked(null);
    setError(null);
  }

  function read(words: string) {
    setDone(null);
    startAgain();
    try {
      const found = readIdeaTable(words);
      const columns = matchColumns(kind, found.headings);
      setTable(found);
      setMapping(columns);
      void check(found, columns);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }

  async function choose(file: File | undefined) {
    if (!file) return;
    startAgain();
    if (file.size > MAX_BYTES) return setError("The file is larger than 10 MB. Split it into smaller files.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    if ((bytes[0] === 0x50 && bytes[1] === 0x4b) || /\.(xlsx?|numbers)$/i.test(file.name)) return setError("Save the spreadsheet as CSV first, then choose that.");
    read(decodeText(bytes));
  }

  async function add() {
    if (!checked) return;
    setBusy(true);
    setError(null);
    let added = 0;
    try {
      await send(checked.fresh, false, (answer) => (added += answer.added.length));
      startAgain();
      setText("");
      setDone(`${added} added.`);
      onAdded();
    } catch (caught) {
      setError(`${added ? `${added} added, then it stopped. Try again: they won't be added twice. ` : ""}${errorMessage(caught)}`);
      setBusy(false);
      if (added) onAdded();
    }
  }

  const used = new Set(Object.values(mapping));
  const unused = table?.headings.filter((heading, at) => heading && !used.has(at)) ?? [];
  return (
    <div className={ui.stack}>
      {!table ? (
        <>
          <Field label="Paste a list" hint="From a spreadsheet or an AI's table, with its headings.">
            <textarea rows={6} value={text} onChange={(event) => setText(event.target.value)} placeholder={PLACEHOLDER[kind]} />
          </Field>
          <Field label="Or choose a file"><input type="file" accept=".csv,.tsv,.txt,.md,.json" onChange={(event) => void choose(event.target.files?.[0])} /></Field>
        </>
      ) : (
        <>
          <div className={shared.fields}>
            {IDEA_COLUMNS[kind].map(({ key, label }) => (
              <Field key={key} label={label}>
                <select
                  value={mapping[key] ?? ""}
                  onChange={(event) => {
                    const next = { ...mapping };
                    if (event.target.value === "") delete next[key];
                    else next[key] = Number(event.target.value);
                    setMapping(next);
                    void check(table, next);
                  }}
                >
                  <option value="">Not in the list</option>
                  {table.headings.map((heading, at) => <option key={at} value={at}>{heading || `Column ${at + 1}`}</option>)}
                </select>
              </Field>
            ))}
          </div>
          {unused.length ? <Notice tone="warning">Left out: {unused.join(", ")}</Notice> : null}
        </>
      )}
      {checked ? <Preview kind={kind} checked={checked} /> : null}
      <FormError error={error} />
      {done ? <Notice tone="success">{done}</Notice> : null}
      <div className={ui.actions}>
        {!table ? <Button disabled={!text.trim()} onClick={() => read(text)}>Check the list</Button> : <Button disabled={busy || !checked?.fresh.length} onClick={() => void add()}>{busy ? "Working…" : checked ? `Add ${checked.fresh.length}` : "Add"}</Button>}
        {table ? <Button variant="secondary" onClick={startAgain}>Start again</Button> : null}
        <Button variant="secondary" onClick={onClose}>Close</Button>
      </div>
    </div>
  );
}

function Preview({ kind, checked: { fresh, already, problems } }: { kind: IdeaKind; checked: Checked }) {
  return (
    <>
      <p role="status"><strong>{fresh.length} to add</strong>{already ? ` · ${already} already there` : ""}{problems.length ? ` · ${problems.length} can't be added` : ""}</p>
      {problems.length ? (
        <Notice tone="error">
          <ul className={styles.problems}>{problems.slice(0, 20).map(({ row, message }) => <li key={row}>Row {row}: {message}</li>)}</ul>
          {problems.length > 20 ? `And ${problems.length - 20} more.` : null}
        </Notice>
      ) : null}
      {fresh.length ? (
        <ul className={styles.preview}>
          {fresh.slice(0, SHOWN).map(({ row, idea }) => (
            <li key={row}>
              <span className={styles.previewWords}>{idea.body}</span>
              <span className={shared.quiet}>{[idea.saidBy, idea.source, idea.category, idea.suits, idea.tags.join(", "), kind === "words" ? PERMISSION_WORDS[idea.permission] : "", idea.caption ? "Has a caption" : "", idea.usedBefore ? "Used" : ""].filter(Boolean).join(" · ")}</span>
            </li>
          ))}
          {fresh.length > SHOWN ? <li className={shared.quiet}>And {fresh.length - SHOWN} more.</li> : null}
        </ul>
      ) : null}
    </>
  );
}
