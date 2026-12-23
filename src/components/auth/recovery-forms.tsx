"use client";

import Link from "next/link";
import { type FormEvent, type ReactNode, useState } from "react";
import { BrandMark } from "@/components/brand-mark";
import { Button, Field, Notice } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import styles from "./auth.module.css";

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={styles.screen}>
      <div className={styles.panel}>
        <div className={styles.brand}>
          <BrandMark size={30} className={styles.brandMark} />
          Tohyee
        </div>
        <h1 className={styles.title}>{title}</h1>
        {children}
      </div>
    </div>
  );
}

function BackToSignIn() {
  return (
    <p className={styles.text}>
      <Link href="/login">Back to sign in</Link>
    </p>
  );
}

/** Forgotten password: asks for a link. Never says whether the address has a login. */
export function ForgottenPasswordForm({ available }: { available: boolean }) {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth/forgotten-password", { method: "POST", body: { email } });
      setSentTo(email);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title="Forgotten your password?">
      {!available ? (
        <p className={styles.text}>
          This server can&apos;t email links yet. A server admin can reset your password from Users, or on the server with{" "}
          <code>npm run admin -- set-password</code>.
        </p>
      ) : sentTo ? (
        <Notice tone="success">If {sentTo} has a login here, an email is on its way. The link lasts 30 minutes. Check spam too.</Notice>
      ) : (
        <>
          <p className={styles.text}>We&apos;ll email you a link to choose a new one. Your authenticator app stays as it is, and you&apos;ll need it to sign in.</p>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <form className={styles.form} onSubmit={(event) => void onSubmit(event)}>
            <Field label="Email">
              <input name="email" type="email" autoComplete="username" required autoFocus />
            </Field>
            <Button type="submit" disabled={busy}>
              {busy ? "Sending…" : "Email me a link"}
            </Button>
          </form>
        </>
      )}
      <BackToSignIn />
    </Panel>
  );
}

/** The link from a forgotten-password email: choose the new password. */
export function ResetPasswordForm({ token }: { token: string }) {
  const [done, setDone] = useState<{ twoStep: boolean } | null>(null);
  const [error, setError] = useState<string | null>(token ? null : "This link is missing its code. Open the link from the email again.");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get("password") !== form.get("confirm")) {
      setError("The passwords don't match.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setDone(await api<{ twoStep: boolean }>("/api/auth/reset-password", { method: "POST", body: { token, password: form.get("password") } }));
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  }

  return (
    <Panel title="Choose a new password">
      {done ? (
        <Notice tone="success">
          Your password is changed. Sign in with it{done.twoStep ? " and your authenticator app or a backup code" : ""}.
        </Notice>
      ) : (
        <>
          <p className={styles.text}>
            Your authenticator app and backup codes keep working. You&apos;re signed out everywhere, and passkeys and connected AI apps need
            adding again.
          </p>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <form className={styles.form} onSubmit={(event) => void onSubmit(event)}>
            <Field label="New password" hint="At least 10 characters.">
              <input name="password" type="password" autoComplete="new-password" minLength={10} required autoFocus />
            </Field>
            <Field label="Confirm new password">
              <input name="confirm" type="password" autoComplete="new-password" minLength={10} required />
            </Field>
            <Button type="submit" disabled={busy || !token}>
              {busy ? "Saving…" : "Save new password"}
            </Button>
          </form>
        </>
      )}
      <BackToSignIn />
    </Panel>
  );
}

/** The link that confirms an email address: only for the login that's signed in. */
export function ConfirmEmailForm({ token, email }: { token: string; email: string | null }) {
  const [joined, setJoined] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      setJoined((await api<{ joined: number }>("/api/auth/email-confirmation", { method: "PUT", body: { token } })).joined);
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  }

  if (!email) {
    return (
      <Panel title="Confirm your email address">
        <p className={styles.text}>Sign in first, so we know it&apos;s you. You&apos;ll come straight back here.</p>
        <Link href={`/login?next=${encodeURIComponent(`/login/confirm-email/${token}`)}`}>Sign in</Link>
      </Panel>
    );
  }
  return (
    <Panel title="Confirm your email address">
      {joined !== null ? (
        <>
          <Notice tone="success">
            {email} is confirmed.{joined ? ` You've joined ${joined === 1 ? "the organisation" : `the ${joined} organisations`} that invited you.` : ""}
          </Notice>
          {/* A full load, so a newly joined organisation is in the list. */}
          <a href="/operations">Open Tohyee</a>
        </>
      ) : (
        <>
          <p className={styles.text}>You&apos;re signed in as {email}. Your password and authenticator app stay as they are.</p>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button disabled={busy} onClick={() => void confirm()}>
            {busy ? "Confirming…" : "Confirm this address"}
          </Button>
        </>
      )}
    </Panel>
  );
}
