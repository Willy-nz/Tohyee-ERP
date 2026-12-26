"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { useLeaveWarning } from "@/components/use-leave-warning";
import { useWorkspace } from "@/components/workspace";
import { dropFormDraft, type FormDraftId, formDraftKey, keepFormDraft, readFormDraft } from "@/lib/offline/form-drafts";

const TYPING_PAUSE_MS = 400;

/** Where a form's draft is kept on this device, and what was there when it opened. */
export type DraftSlot<T> = {
  /** Give this to the form as its `key`: another record, or starting again, is a new form. */
  key: string;
  id: FormDraftId;
  base: string;
  restored: T | null;
  /** Lets the draft go and opens the form as it would be without one. */
  startAgain: () => void;
};

/**
 * Reads the draft kept for a form, before the form is shown. Null while
 * reading. `base` is the saved version being edited ("new" for a new record).
 */
export function useDraftSlot<T>(organisationId: string, form: string, record: string, base: string): DraftSlot<T> | null {
  const { user } = useWorkspace();
  const id = useMemo<FormDraftId>(
    () => ({ scope: { server: typeof window === "undefined" ? "" : window.location.origin, userId: user.id, organisationId }, form, record }),
    [user.id, organisationId, form, record],
  );
  const place = `${formDraftKey(id)}|${base}`;
  const [read, setRead] = useState<{ place: string; round: number; restored: T | null } | null>(null);
  useEffect(() => {
    let cancelled = false;
    void readFormDraft<T>(id, base).then((restored) => {
      if (!cancelled) setRead({ place, round: 0, restored });
    });
    return () => {
      cancelled = true;
    };
  }, [id, base, place]);
  const startAgain = useCallback(() => {
    void dropFormDraft(id);
    setRead((current) => ({ place, round: (current?.round ?? 0) + 1, restored: null }));
  }, [id, place]);
  if (read?.place !== place) return null;
  return { key: `${place}|${read.round}`, id, base, restored: read.restored, startAgain };
}

/** A line's React key isn't something typed. */
const asText = (values: unknown) => JSON.stringify(values, (name, value: unknown) => (name === "key" ? undefined : value));

/**
 * Looks after what's typed in a form until it's saved: asks before a link or
 * closing the tab loses it, and with a `slot` also keeps it on this device, so
 * Back, a reload or a closed browser doesn't lose it either.
 *
 * `values` is everything typed, as plain data. Call `saved()` once Tohyee has
 * it, and `discard(then)` from Cancel.
 */
export function useUnsavedForm<T>(values: T, slot?: DraftSlot<T>) {
  const confirm = useConfirm();
  const text = asText(values);
  const [started] = useState(text);
  const unsaved = (slot?.restored ?? null) !== null || text !== started;

  // What to keep, for the handlers that run after rendering. `written` is the last text the device kept.
  const latest = useRef({ values, text, unsaved, slot });
  const written = useRef<string | null>(null);
  const finished = useRef(false);
  useEffect(() => {
    latest.current = { values, text, unsaved, slot };
  });

  /** Whether what's typed is on this device now. */
  const keep = useCallback(async (): Promise<boolean> => {
    const now = latest.current;
    if (!now.slot || finished.current) return false;
    if (!now.unsaved) {
      if (written.current !== null) await dropFormDraft(now.slot.id);
      written.current = null;
      return false;
    }
    if (written.current === now.text) return true;
    const kept = await keepFormDraft(now.slot.id, now.slot.base, now.values);
    // Saved or discarded while that was being written: it mustn't come back.
    if (finished.current) {
      await dropFormDraft(now.slot.id);
      return false;
    }
    written.current = kept ? now.text : null;
    return kept;
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void keep(), TYPING_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [text, keep]);

  // Going away before the pause is up: a phone switching apps, Back, a reload.
  useEffect(() => {
    const now = () => void keep();
    window.addEventListener("pagehide", now);
    document.addEventListener("visibilitychange", now);
    return () => {
      window.removeEventListener("pagehide", now);
      document.removeEventListener("visibilitychange", now);
      now();
    };
  }, [keep]);

  const ask = useCallback(
    async () =>
      (await keep())
        ? confirm("It isn't saved yet. What you typed is kept on this device.", { title: "Leave this page?", confirmLabel: "Leave", cancelLabel: "Stay" })
        : confirm("What you typed isn't saved. It will be lost.", { title: "Leave this page?", confirmLabel: "Leave", cancelLabel: "Stay", danger: true }),
    [confirm, keep],
  );
  useLeaveWarning(unsaved, ask);

  const saved = useCallback(() => {
    finished.current = true;
    if (latest.current.slot) void dropFormDraft(latest.current.slot.id);
  }, []);

  const discard = useCallback(
    async (then: () => void) => {
      if (latest.current.unsaved && !(await confirm("What you typed will be lost.", { title: "Discard it?", confirmLabel: "Discard", cancelLabel: "Keep editing", danger: true }))) return;
      saved();
      then();
    },
    [confirm, saved],
  );

  return { unsaved, saved, discard };
}
