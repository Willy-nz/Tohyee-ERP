"use client";

import { useState } from "react";
import { Button, Field, Notice, ui } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";

/** Renaming a farm on its card (FRN1): the farm keeps its notes, paddocks and history. */
export function RenameFarm({ organisationId, farm, onSaved, onCancel }: { organisationId: string; farm: { id: string; name: string }; onSaved: () => void; onCancel: () => void }) {
  const [name, setName] = useState(farm.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api("/api/farming/farms", { method: "POST", body: { organisationId, id: farm.id, name } });
      onSaved();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className={ui.inlineForm}>
        <Field label="Farm name">
          <input value={name} maxLength={100} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Button onClick={() => void save()} disabled={busy || !name.trim() || name.trim() === farm.name}>
          Save
        </Button>
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
    </>
  );
}
