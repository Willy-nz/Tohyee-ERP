"use client";

import { useCallback, useEffect, useState } from "react";
import { useHydrated } from "@/components/hooks";
import { Button, Notice } from "@/components/ui";
import { type AppUpdate, canUpdateApp, checkAppUpdate, dueForUpdateCheck, installAppUpdate, noteUpdateChecked, saidLater, sayLater } from "@/lib/native/app-update";
import styles from "./app-update.module.css";

/*
 * Updating the Android app from inside it. Two places:
 * AppUpdatePrompt offers a newer app on whatever page is open (asked once a
 * day, and "Later" keeps that version quiet), and AppUpdateSettings is the
 * same on Get Tohyee on this device, with a Check now button. Both render
 * nothing in a browser and in apps from before 0.50.
 */

type Message = { tone: "success" | "warning" | "error" | "info"; text: string };

/** Runs the install and says what happened, in the person's words. */
function useInstall() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const install = useCallback(async (version: string) => {
    setBusy(true);
    setMessage({ tone: "info", text: `Downloading v${version}…` });
    try {
      const result = await installAppUpdate();
      if (result.ok) setMessage({ tone: "success", text: `Android is asking whether to update Tohyee to v${result.version || version}. Tap Update there. Tohyee closes while it installs; open it again afterwards.` });
      else if (result.code === "ALLOW_FIRST") setMessage({ tone: "warning", text: result.message });
      else setMessage({ tone: "error", text: result.message });
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, message, install };
}

export function AppUpdatePrompt() {
  const hydrated = useHydrated();
  const [update, setUpdate] = useState<AppUpdate | null>(null);
  const { busy, message, install } = useInstall();

  useEffect(() => {
    if (!hydrated || !canUpdateApp() || !navigator.onLine || !dueForUpdateCheck()) return;
    let cancelled = false;
    void checkAppUpdate().then((result) => {
      if (cancelled || !result.ok) return;
      noteUpdateChecked();
      if (result.update.available && result.update.canInstall && !saidLater(result.update.latest)) setUpdate(result.update);
    });
    return () => {
      cancelled = true;
    };
  }, [hydrated]);

  if (!update) return null;
  return (
    <aside className={styles.prompt} aria-label="A newer Tohyee app">
      <p className={styles.words}>
        <strong>A newer Tohyee app is out: v{update.latest}.</strong> This phone has v{update.current}.
      </p>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : <p className={styles.detail}>Tohyee downloads it and Android asks before installing. Your address and what&apos;s saved on the phone stay.</p>}
      <div className={styles.buttons}>
        <Button type="button" disabled={busy} onClick={() => void install(update.latest)}>
          {busy ? "Downloading…" : "Update the app"}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={() => {
            sayLater(update.latest);
            setUpdate(null);
          }}
        >
          Later
        </Button>
      </div>
    </aside>
  );
}

/** On Get Tohyee on this device, inside the app. */
export function AppUpdateSettings({ headingClass, textClass }: { headingClass: string; textClass: string }) {
  const [update, setUpdate] = useState<AppUpdate | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const { busy, message, install } = useInstall();

  const check = useCallback(async () => {
    setChecking(true);
    try {
      const result = await checkAppUpdate();
      if (result.ok) {
        noteUpdateChecked();
        setUpdate(result.update);
        setProblem(null);
      } else {
        setProblem(result.message);
      }
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- asked once when the page opens
    void check();
  }, [check]);

  return (
    <div>
      <h3 className={headingClass}>Updating this app</h3>
      {update ? (
        <p className={textClass}>
          This app is <strong>v{update.current}</strong>.{" "}
          {update.available ? (
            <>
              <strong>v{update.latest} is out.</strong>
            </>
          ) : (
            <>That&apos;s the newest.</>
          )}
        </p>
      ) : (
        <p className={textClass}>{checking ? "Checking for a newer app…" : "Tohyee can fetch a newer app itself; Android asks before installing it."}</p>
      )}
      {problem ? <Notice tone="warning">{problem}</Notice> : null}
      {update?.available && !update.canInstall && update.reason ? <Notice tone="info">{update.reason}</Notice> : null}
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <div className={styles.settingsButtons}>
        {update?.available && update.canInstall ? (
          <Button type="button" disabled={busy} onClick={() => void install(update.latest)}>
            {busy ? "Downloading…" : `Update the app to v${update.latest}`}
          </Button>
        ) : null}
        <Button type="button" variant="secondary" disabled={checking || busy} onClick={() => void check()}>
          {checking ? "Checking…" : "Check now"}
        </Button>
      </div>
      <p className={textClass}>The first time, Android asks you to allow Tohyee to install its own updates. It only installs an update made with the same key as this app.</p>
    </div>
  );
}
