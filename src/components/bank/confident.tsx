"use client";

import { matchesInScope } from "@/lib/bank/review";
import { useState } from "react";
import { originLabel } from "@/components/bank/common";
import { Badge, Button, Notice, ui } from "@/components/ui";
import type { StatementLine } from "@/lib/bank/accounts";
import type { BulkResult } from "@/lib/bank/bulk";
import type { ConfidentSuggestion, LineConfidence } from "@/lib/bank/confident";
import { api, errorMessage, newIdempotencyKey } from "@/lib/client/api";
import { formatDate, formatMoney } from "@/lib/format";

/**
 * One-click matching (examples BK17-BK19): a line's confident suggestion,
 * highlighted with an "OK" button, and "OK all confident matches".
 */
export function suggestionText(suggestion: ConfidentSuggestion): string {
  if (suggestion.kind === "match") {
    return `Match ${originLabel(suggestion.origin).toLowerCase()} #${suggestion.journalId} · ${formatDate(suggestion.postingDate)}${
      suggestion.description ? ` · ${suggestion.description}` : ""
    }`;
  }
  if (suggestion.kind === "payment") {
    return `Pay ${suggestion.documentKind === "invoice" ? "invoice" : "bill"} ${suggestion.number} · ${suggestion.contactName} · ${formatMoney(
      suggestion.amountDue,
    )} due`;
  }
  const rate = suggestion.exchangeRate ? `, at ${suggestion.exchangeRate}` : "";
  // A split rule (BR4, BR5) shows every line and its amount, so OK isn't a surprise.
  if (suggestion.lines.length > 1) {
    const parts = suggestion.lines.map(
      (line) => `${formatMoney(line.amount)} to ${line.accountCode} ${line.accountName}${line.taxCode ? ` (${line.taxCode})` : " (no GST)"}`,
    );
    return `Rule “${suggestion.ruleName}”: ${suggestion.contactName}, ${parts.join(" + ")}${rate}`;
  }
  return `Rule “${suggestion.ruleName}”: ${suggestion.contactName}, ${suggestion.accountCode} ${suggestion.accountName}${
    suggestion.taxCode ? `, ${suggestion.taxCode}` : ", no GST"
  }${rate}`;
}

/** The highlighted suggestion under a line, or why there's none. */
export function SuggestionBox({
  organisationId,
  confidence,
  canReconcile,
  onDone,
}: {
  organisationId: string;
  confidence: LineConfidence | undefined;
  canReconcile: boolean;
  onDone: () => void;
}) {
  // One idempotency key per suggestion shown: a new suggestion (after the
  // list is refreshed) or a refusal gets a fresh one.
  const [idempotency, setIdempotency] = useState<{ suggestionKey: string; key: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!confidence) return null;
  const refused = error ? <Notice tone="error">{error}</Notice> : null;
  if (!confidence.suggestion) {
    if (confidence.possibleDuplicate) {
      return (
        <>
          <div className={ui.muted}>
            <Badge tone="amber">Possible duplicate</Badge> Open it to check. If it is one, exclude it.
          </div>
          {refused}
        </>
      );
    }
    if (confidence.competing) {
      return (
        <>
          <div className={ui.muted}>
            <Badge tone="amber">Another line has the same match</Badge> Open to choose.
          </div>
          {refused}
        </>
      );
    }
    if (confidence.candidateCount > 1) {
      return (
        <>
          <div className={ui.muted}>
            <Badge tone="amber">{confidence.candidateCount} possible matches</Badge> Open to choose.
          </div>
          {refused}
        </>
      );
    }
    return refused;
  }
  const suggestion = confidence.suggestion;
  async function ok() {
    const key = idempotency?.suggestionKey === suggestion.key ? idempotency.key : newIdempotencyKey("ok");
    setIdempotency({ suggestionKey: suggestion.key, key });
    setBusy(true);
    setError(null);
    try {
      await api(`/api/statement-lines/${confidence!.lineId}/ok`, {
        method: "POST",
        body: { organisationId, source: "ui", idempotencyKey: key, expect: suggestion.key },
      });
      onDone();
    } catch (caught) {
      setError(errorMessage(caught));
      setIdempotency(null);
      // The suggestion may have changed (e.g. the invoice was paid meanwhile):
      // show what's suggested now, and keep the reason on this line.
      onDone();
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className={ui.suggestion}>
        <span>{suggestionText(suggestion)}</span>
        {canReconcile ? (
          <Button size="small" onClick={() => void ok()} disabled={busy} aria-label={`OK: ${suggestionText(suggestion)}`}>
            {busy ? "…" : "OK"}
          </Button>
        ) : null}
      </div>
      {refused}
    </>
  );
}

/** "OK all confident matches": each line on its own, with what happened to each. */
export function OkAllBar({
  organisationId,
  accountId,
  ticked,
  confidences,
  lines,
  onDone,
}: {
  organisationId: string;
  accountId: string;
  ticked: string[];
  confidences: LineConfidence[];
  lines: StatementLine[];
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BulkResult | null>(null);
  const items = matchesInScope(confidences, lines.map(line => line.id), ticked);
  const [review, setReview] = useState<LineConfidence[] | null>(null);
  const all = confidences.filter(entry => entry.suggestion);
  const describe = (lineId: string) => {
    const line = lines.find((entry) => entry.id === lineId);
    return line ? `${formatDate(line.date)} ${line.description} ${formatMoney(line.amount)}` : `Line ${lineId}`;
  };
  async function okAll(batch: typeof items) {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const combined: BulkResult = { results: [], succeeded: 0, failed: 0 };
      setReview(null);
      for (let start = 0; start < batch.length; start += 100) {
        const page = await api<BulkResult>(`/api/bank-accounts/${accountId}/confident-matches`, {
          method: "POST",
          body: { organisationId, source: "ui", idempotencyKey: newIdempotencyKey("okall"), items: batch.slice(start, start + 100) },
        });
        combined.results = combined.results.concat(page.results);
        combined.succeeded += page.succeeded;
        combined.failed += page.failed;
        setResult({ ...combined });
      }
    } catch (caught) {
      setError(errorMessage(caught) + " Check remaining lines before retrying.");
    } finally {
      setBusy(false);
      onDone();
    }
  }
  return (
    <div style={{ display: "grid", gap: 8 }}>
      {!review && all.length > 0 ? (
        <div className={ui.actions} style={{ justifyContent: "flex-start", flexWrap: "wrap" }}>
          <Button onClick={() => void okAll(items)} disabled={busy || !items.length}>
            {busy ? "Reconciling…" : `Reconcile ${items.length} confident matches ${ticked.length ? "in selection" : "on this page"}`}
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => setReview(all)}>Review all {all.length} across this account</Button>
        </div>
      ) : null}
      {review ? (
        <section>
          <strong>All pages of this account, including unticked lines</strong>
          <ul style={{ maxHeight: 320, overflow: "auto" }}>
            {review.map(({lineId, review: detail, suggestion: match}) => (
              <li key={lineId}>
                {detail ? `${formatDate(detail.date)} ${detail.description} ${formatMoney(detail.amount)}` : describe(lineId)}
                {" → "}{match?.kind === "payment" ? `${match.contactName} ${match.number}` : match?.kind === "rule" ? match.ruleName : match?.reference}
              </li>
            ))}
          </ul>
          <Button disabled={busy} onClick={() => void okAll(matchesInScope(review, review.map(row => row.lineId), []))}>Reconcile all {review.length} reviewed matches</Button>
          <Button variant="secondary" onClick={() => setReview(null)}>Cancel</Button>
        </section>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {result ? (
        <Notice tone={result.failed ? "warning" : "success"}>
          {result.succeeded} reconciled{result.failed ? `, ${result.failed} not:` : "."}
          {result.failed ? (
            <ul>
              {result.results.flatMap((entry) => (entry.ok ? [] : [<li key={entry.lineId}>{describe(entry.lineId)}: {entry.error}</li>]))}
            </ul>
          ) : null}
        </Notice>
      ) : null}
    </div>
  );
}
