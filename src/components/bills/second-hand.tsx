"use client";

import { useState } from "react";
import { useApiData } from "@/components/hooks";
import { Button, Card, Field, Notice, ui } from "@/components/ui";
import type { BillSecondHand } from "@/lib/bills/second-hand";
import { api, errorMessage } from "@/lib/client/api";

/** Marking a draft bill as second-hand goods from an unregistered seller, and showing it afterwards (SHG1-SHG6). */
export function SecondHandCard({ organisationId, billId, draft, hasGst, canEdit }: { organisationId: string; billId: string; draft: boolean; hasGst: boolean; canEdit: boolean }) {
  const path = `/api/bills/${encodeURIComponent(billId)}/second-hand`;
  const loaded = useApiData<{ secondHand: BillSecondHand }>(path, { organisationId });
  const [address, setAddress] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = loaded.data?.secondHand;
  if (!current) return loaded.error ? <Notice tone="error">{loaded.error}</Notice> : null;

  async function save(secondHandGoods: boolean) {
    setBusy(true);
    setError(null);
    try {
      await api(path, { method: "PUT", body: { organisationId, secondHandGoods, sellerAddress: address ?? current?.contactAddress ?? "", sellerNotRegistered: confirmed } });
      setConfirmed(false);
      loaded.reload();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  if (current.secondHandGoods) {
    return (
      <Notice tone="info">
        <strong>Second-hand goods.</strong> The GST counts when and as this bill is paid. Seller&apos;s address: {current.sellerAddress}{" "}
        {draft && canEdit ? (
          <Button variant="secondary" size="small" onClick={() => void save(false)} disabled={busy}>
            Not second-hand goods
          </Button>
        ) : null}
        {error ? <div>{error}</div> : null}
      </Notice>
    );
  }
  if (!draft || !hasGst || !canEdit || current.sellerRegistered) return null;
  return (
    <Card title="Second-hand goods?">
      <details>
        <summary style={{ cursor: "pointer" }}>Bought second-hand from someone not registered for GST</summary>
        <Notice tone="warning">
          Not every used item qualifies. If the seller is a relative, a related company or trust, or otherwise associated with you, the claim can be limited: check with your accountant first.
        </Notice>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div className={ui.inlineForm}>
          <Field label="Seller's address">
            <input value={address ?? current.contactAddress ?? ""} onChange={(event) => setAddress(event.target.value)} maxLength={500} />
          </Field>
          <label>
            <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /> The seller isn&apos;t registered for GST
          </label>
          <Button variant="secondary" onClick={() => void save(true)} disabled={busy || !confirmed}>
            Mark as second-hand goods
          </Button>
        </div>
      </details>
    </Card>
  );
}
