"use client";

import { type KeyboardEvent, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useApiData } from "@/components/hooks";
import { api, errorMessage } from "@/lib/client/api";
import type { ContactPage, ContactType } from "@/lib/contacts/pages";
import type { Contact } from "@/lib/contacts/service";
import styles from "./contact-picker.module.css";

const TYPING_PAUSE_MS = 200;
/** The server's limit for one lookup (MAX_CONTACT_IDS). */
const MAX_LOOKUP = 200;

/**
 * The chosen contacts behind their ids: ones just picked are remembered, and
 * the rest (a saved document's, a bank rule's) are looked up. A form uses
 * this instead of loading every contact.
 */
export function useChosenContacts(organisationId: string, ids: ReadonlyArray<string | null | undefined>) {
  const [picked, setPicked] = useState<ReadonlyMap<string, Contact>>(() => new Map());
  const missing = [...new Set(ids.filter((id): id is string => Boolean(id) && !picked.has(id!)))].sort().slice(0, MAX_LOOKUP).join(",");
  const looked = useApiData<ContactPage>(missing ? "/api/contacts/search" : null, { organisationId, ids: missing });
  const found = looked.data?.contacts;
  const get = useCallback(
    (id: string | null | undefined): Contact | undefined => (id ? (picked.get(id) ?? found?.find((contact) => contact.id === id)) : undefined),
    [picked, found],
  );
  const remember = useCallback((contact: Contact) => setPicked((current) => new Map(current).set(contact.id, contact)), []);
  return { get, remember, loading: looked.loading, error: looked.error };
}

type Props = {
  organisationId: string;
  /** Only customers or only suppliers; anyone when left out. */
  type?: ContactType;
  value: string;
  /** The chosen contact's name, for when it isn't in the list (still loading, or archived). */
  chosenName: string | undefined;
  /** Null when the choice is cleared. */
  onChange: (contact: Contact | null) => void;
  /** Adds "+ New customer…" to the list, with what's been typed. */
  onNew?: (name: string) => void;
  newLabel?: string;
  placeholder?: string;
  excludeId?: string | null;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
};

type Option = { key: string; contact: Contact } | { key: "new"; contact: null };

/**
 * Type-to-search choice of a contact (the combobox pattern: arrow keys,
 * Enter, Escape). The server searches, 50 at a time, so it opens as fast with
 * thousands of contacts as with ten.
 */
export function ContactPicker({
  organisationId,
  type,
  value,
  chosenName,
  onChange,
  onNew,
  newLabel,
  placeholder = "Choose a contact",
  excludeId,
  required,
  disabled,
  id,
  "aria-label": ariaLabel,
  "aria-describedby": describedBy,
}: Props) {
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  /** What's being typed; null when nothing is, and the chosen name shows. */
  const [text, setText] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [result, setResult] = useState<{ search: string; page: ContactPage | null; error: string | null } | null>(null);
  const search = (text ?? "").trim();

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const timer = window.setTimeout(
      () => {
        api<ContactPage>("/api/contacts/search", { query: { organisationId, type: type ?? null, search: search || null } }).then(
          (page) => {
            if (!cancelled) setResult({ search, page, error: null });
          },
          (caught) => {
            if (!cancelled) setResult({ search, page: null, error: errorMessage(caught) });
          },
        );
      },
      search ? TYPING_PAUSE_MS : 0,
    );
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, organisationId, type, search]);

  const page = result?.page ?? null;
  const waiting = result?.search !== search;
  const options = useMemo<Option[]>(
    () => [
      ...(page?.contacts ?? []).filter((contact) => contact.id !== excludeId).map((contact) => ({ key: contact.id, contact })),
      ...(onNew ? [{ key: "new" as const, contact: null }] : []),
    ],
    [page, excludeId, onNew],
  );
  const at = Math.min(active, options.length - 1);

  // The form can't be sent with a name typed but nobody chosen.
  useEffect(() => {
    input.current?.setCustomValidity(search && !value ? "Choose someone from the list." : "");
  }, [search, value]);

  // Over everything (a table's scrolling box would cut it off), beside the field, whichever side has room.
  useLayoutEffect(() => {
    const popup = list.current;
    if (!open || !popup) return;
    if (popup.showPopover && !popup.matches(":popover-open")) popup.showPopover();
    const place = () => {
      const field = box.current?.getBoundingClientRect();
      if (!field) return;
      const top = window.visualViewport?.offsetTop ?? 0;
      const height = window.visualViewport?.height ?? window.innerHeight;
      const below = top + height - field.bottom - 12;
      const above = field.top - top - 12;
      const up = below < 200 && above > below;
      const width = Math.max(field.width, 240);
      popup.style.width = `${width}px`;
      popup.style.left = `${Math.max(8, Math.min(field.left, window.innerWidth - width - 8))}px`;
      popup.style.maxHeight = `${Math.min(320, up ? above : below)}px`;
      popup.style.top = up ? "auto" : `${field.bottom + 4}px`;
      popup.style.bottom = up ? `${window.innerHeight - field.top + 4}px` : "auto";
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    window.visualViewport?.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
    };
  }, [open]);

  useEffect(() => {
    if (open) list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [open, at]);

  function close() {
    setOpen(false);
    setText(null);
    setActive(0);
  }

  function choose(option: Option) {
    const typed = search;
    close();
    if (option.contact) onChange(option.contact);
    else onNew?.(typed);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) setOpen(true);
      else if (options.length) setActive((at + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
    } else if (event.key === "Enter" && open) {
      // Chooses; never sends the form while the list is open.
      event.preventDefault();
      if (!waiting && options[at]) choose(options[at]);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  }

  return (
    <div
      ref={box}
      className={styles.box}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      <input
        ref={input}
        id={id}
        type="text"
        role="combobox"
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && options[at] ? `${listId}-${options[at].key}` : undefined}
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        maxLength={100}
        value={text ?? (value ? (chosenName ?? "Loading…") : "")}
        onFocus={(event) => event.currentTarget.select()}
        onClick={() => setOpen(true)}
        onChange={(event) => {
          setText(event.target.value);
          setActive(0);
          setOpen(true);
          // Emptying the box clears the choice, as picking the blank option did.
          if (!event.target.value && value) onChange(null);
        }}
        onKeyDown={onKeyDown}
      />
      {open ? (
        <div ref={list} popover="manual" className={styles.list}>
          <div id={listId} role="listbox" aria-label={ariaLabel ?? placeholder}>
            {options.map((option, index) => (
              <div
                key={option.key}
                id={`${listId}-${option.key}`}
                role="option"
                aria-selected={index === at}
                className={styles.option}
                // Keeps the field focused, so the list doesn't close before the click.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
              >
                {option.contact ? (
                  <>
                    {option.contact.name}
                    {option.contact.currencyCode ? <span className={styles.detail}> {option.contact.currencyCode}</span> : null}
                    {option.contact.email ? <span className={styles.email}>{option.contact.email}</span> : null}
                  </>
                ) : (
                  newLabel
                )}
              </div>
            ))}
          </div>
          <p className={styles.note} role="status">
            {result?.error && !waiting ? result.error : waiting ? "Searching…" : page?.contacts.length === 0 ? "None found." : page?.nextOffset ? "Type to narrow the list." : ""}
          </p>
        </div>
      ) : null}
    </div>
  );
}
