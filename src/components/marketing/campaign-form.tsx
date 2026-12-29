"use client";

import { type FormEvent, useState } from "react";
import { AmountInput } from "@/components/amount-input";
import { DateInput } from "@/components/date-input";
import { Button, Field, FormError, ui } from "@/components/ui";
import { useUnsavedForm } from "@/components/use-unsaved-form";
import { api, errorMessage } from "@/lib/client/api";
import { CAMPAIGN_STATUS_LIST } from "./statuses";
import type { MarketingCampaign } from "@/lib/marketing/campaigns";
import { STATUS_WORDS } from "./shared";
import styles from "./marketing.module.css";

/** A campaign's plan: what it's for, who it's for, what it says, when and how much. */
export function CampaignForm({ organisationId, campaign, onSaved, onCancel }: { organisationId: string; campaign: MarketingCampaign | null; onSaved: (campaign: MarketingCampaign) => void; onCancel: () => void }) {
  const [form, setForm] = useState({
    name: campaign?.name ?? "", status: campaign?.status ?? "planned", goal: campaign?.goal ?? "", audience: campaign?.audience ?? "", message: campaign?.message ?? "",
    startDate: campaign?.startDate ?? "", endDate: campaign?.endDate ?? "", budget: campaign?.budget ?? "", description: campaign?.description ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unsaved = useUnsavedForm(form);
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value });
  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const saved = await api<{ campaign: MarketingCampaign }>(campaign ? `/api/marketing/campaigns/${campaign.id}` : "/api/marketing/campaigns", { method: campaign ? "PATCH" : "POST", body: { organisationId, ...form } });
      unsaved.saved();
      onSaved(saved.campaign);
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  }
  return (
    <form onSubmit={(event) => void save(event)} className={ui.stack}>
      <div className={styles.fields}>
        <Field label="Name"><input value={form.name} onChange={set("name")} required maxLength={100} placeholder="Mother's Day necklaces" /></Field>
        <Field label="Where it's at">
          <select value={form.status} onChange={set("status")}>
            {CAMPAIGN_STATUS_LIST.map((status) => <option key={status} value={status}>{STATUS_WORDS[status]}</option>)}
          </select>
        </Field>
        <Field label="Starts"><DateInput value={form.startDate} onChange={set("startDate")} /></Field>
        <Field label="Ends"><DateInput value={form.endDate} onChange={set("endDate")} base={form.startDate || null} /></Field>
        <Field label="Budget"><AmountInput value={form.budget} onChange={(budget) => setForm({ ...form, budget })} negative={false} placeholder="300.00" /></Field>
      </div>
      <Field label="What should it achieve?"><textarea rows={2} value={form.goal} onChange={set("goal")} maxLength={500} placeholder="20 necklace orders before 9 May" /></Field>
      <Field label="Who is it for?"><textarea rows={2} value={form.audience} onChange={set("audience")} maxLength={1000} placeholder="People who've bought a kit but not a piece yet" /></Field>
      <Field label="What should it say?"><textarea rows={3} value={form.message} onChange={set("message")} maxLength={1000} placeholder="Wear their paw print close" /></Field>
      <Field label="Notes"><textarea rows={3} value={form.description} onChange={set("description")} maxLength={1000} /></Field>
      <FormError error={error} />
      <div className={ui.actions}>
        <Button type="submit" disabled={busy}>{busy ? "Saving…" : campaign ? "Save" : "Add campaign"}</Button>
        <Button variant="secondary" disabled={busy} onClick={() => unsaved.discard(onCancel)}>Cancel</Button>
      </div>
    </form>
  );
}
