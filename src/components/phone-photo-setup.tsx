"use client";

import Link from "next/link";
import { useState } from "react";
import { useNativeFeatures } from "@/components/native-app";
import { Button, Field, Notice, ui } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";

export function PhonePhotoSetup({ organisationId }: { organisationId: string }) {
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function change(method: "POST" | "DELETE") {
    if (method === "POST" && window.location.protocol !== "https:") {
      setError("Open Tohyee at its HTTPS address on your iPhone to set up uploads.");
      return;
    }
    if (!window.confirm(method === "POST" ? "Make a photo key? This replaces your previous photo key for this organisation." : "Stop your phone uploads for this organisation? Existing photos will stay.")) return;
    setBusy(true);
    setError("");
    setMessage("");
    setSecret("");
    try {
      const result = await api<{ key?: string }>("/api/ai-workspace/photo-key", { method, body: { organisationId } });
      if (result.key) setSecret(result.key);
      else setMessage("Phone uploads revoked.");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <details onToggle={(event) => { if (!event.currentTarget.open) setSecret(""); }}>
      <summary>Send photos from iPhone</summary>
      <p>Open this page on your iPhone. Your key only adds photos to this organisation’s AI files. It lasts 180 days. Keep the shortcut private.</p>
      <div className={ui.inlineForm}>
        <Button size="small" disabled={busy} onClick={() => void change("POST")}>Make photo key</Button>
        <Button size="small" variant="secondary" disabled={busy} onClick={() => void change("DELETE")}>Revoke key</Button>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {message && <Notice tone="success">{message}</Notice>}
      {secret && (
        <>
          <p>Tap each value to select it and copy it into Shortcuts. Closing this panel hides the key for good.</p>
          <Field label="URL"><input readOnly value={window.location.origin + "/api/ai-workspace/photos"} onClick={(e) => e.currentTarget.select()} /></Field>
          <Field label="Authorization header"><input readOnly value={"Bearer " + secret} onClick={(e) => e.currentTarget.select()} /></Field>
          <Button size="small" variant="secondary" onClick={() => setSecret("")}>Hide key</Button>
        </>
      )}
      <ol>
        <li>In Shortcuts, create “Send to Tohyee”. In Details, enable Show in Share Sheet. Set the input to Images.</li>
        <li>Optional — add Ask for Input (Text) for a job number or name before the loop.</li>
        <li>Add Repeat with Each using Shortcut Input. Inside it, resize Repeat Item to 1600 pixels wide with automatic height. Convert the resized image to JPEG with Preserve Metadata off.</li>
        <li>Inside the loop add Get Contents of URL. Paste the URL above. Choose POST and add a header named <strong>Authorization</strong> with the entire value including Bearer.</li>
        <li>Choose Form as the request body. Add a File field named <strong>photo</strong> set to Converted Image. Optionally add a Text field named <strong>note</strong> set to the answer from step 2.</li>
        <li>Get Dictionary Value for <strong>uploadId</strong> from Contents of URL. If it has no value, show an alert and stop the shortcut. End the repeat.</li>
        <li>After the loop, Count items in Shortcut Input and Show Notification with the count. Try Photos → Share → Send to Tohyee, then refresh this page to preview the photos.</li>
      </ol>
      <p>Each picture can be up to 5 MB. An order reference is a note only. Nothing is attached to a job automatically.</p>
    </details>
  );
}

/** How photos come in from an Android phone (AIW22): the Tohyee app is in the gallery's share menu. No key: it uses the person's sign-in. */
export function AndroidPhotoHelp() {
  const native = useNativeFeatures();
  return (
    <details>
      <summary>Send photos from Android</summary>
      {native.app && !native.share ? <Notice tone="warning">This Tohyee app is older than 0.76, so it isn’t in the share menu yet. Update it in Get Tohyee on this device.</Notice> : null}
      <ol>
        <li>Open Tohyee in the Tohyee app for Android (0.76 or later) and sign in.</li>
        <li>In your gallery, select one or more photos and tap <strong>Share</strong>, then <strong>Tohyee</strong>.</li>
        <li>Tohyee opens and asks before adding them here. You can type an order number or a name first.</li>
      </ol>
      <p>
        No key is needed: the app uses your sign-in, and the photos go to the organisation that’s open. Up to 20 pictures at a time. Nothing is attached to a job automatically.{" "}
        {native.app ? null : <Link href="/get-tohyee">Get the Tohyee app for Android</Link>}
      </p>
    </details>
  );
}
