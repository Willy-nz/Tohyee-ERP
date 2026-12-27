"use client";

import { useState } from "react";
import { Money } from "@/components/books";
import { Badge, Button, Card, Notice, ui } from "@/components/ui";
import { api, errorMessage, newIdempotencyKey } from "@/lib/client/api";
import { formatDate } from "@/lib/format";
import type { GstAdjustment } from "@/lib/reports/gst-boxes";
import type { GstFinalReturn, GstGap } from "@/lib/reports/gst-return";
import { GST_BASIS_LABELS } from "@/lib/tax/categories";

const needsAnswer = (gap: GstGap) => gap.answer === null || gap.changedSinceAnswered;

/** Earlier periods with no return in Tohyee, for the warning before filing. */
export function unansweredGaps(gaps: readonly GstGap[]): string {
  return gaps
    .filter(needsAnswer)
    .map((gap) => `${formatDate(gap.periodStart)} to ${formatDate(gap.periodEnd)}`)
    .join(", ");
}

/**
 * Periods with no return in Tohyee (LG8-LG12): nothing in them is claimed
 * until someone says whether each was filed outside Tohyee or missed.
 */
export function GstGapsCard({ organisationId, gaps, canAnswer, onAnswered }: { organisationId: string; gaps: GstGap[]; canAnswer: boolean; onAnswered: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (gaps.length === 0) return null;
  const open = gaps.filter(needsAnswer);

  async function answer(periods: GstGap[], value: "filed_elsewhere" | "missed" | "cleared") {
    setBusy(true);
    setError(null);
    try {
      await api("/api/gst-returns/gaps", {
        method: "POST",
        body: {
          organisationId,
          source: "ui",
          idempotencyKey: newIdempotencyKey("gst-gap"),
          answer: value,
          periods: periods.map(({ periodStart, periodEnd }) => ({ periodStart, periodEnd })),
        },
      });
      onAnswered();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Periods with no return in Tohyee">
      {open.length > 0 ? (
        <Notice tone="warning">GST in these periods isn&apos;t in this return. Say whether each was filed outside Tohyee or missed.</Notice>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className={ui.tableWrap}>
        <table id="gst-return-gaps" className={ui.table}>
          <thead>
            <tr>
              <th>Period</th>
              <th className={ui.num}>Entries</th>
              <th className={ui.num}>GST on sales</th>
              <th className={ui.num}>GST on purchases</th>
              <th>Handled</th>
            </tr>
          </thead>
          <tbody>
            {gaps.map((gap) => (
              <tr key={gap.periodStart}>
                <td>
                  {formatDate(gap.periodStart)} to {formatDate(gap.periodEnd)}
                  <span className={ui.muted}> · {GST_BASIS_LABELS[gap.basis]}</span>
                </td>
                <td className={ui.num}>{gap.entries}</td>
                <td className={ui.num}>
                  <Money value={gap.salesGst} />
                </td>
                <td className={ui.num}>
                  <Money value={gap.purchasesGst} />
                </td>
                <td>
                  {gap.answer === "filed_elsewhere" ? <Badge>Filed outside Tohyee</Badge> : gap.answer === "missed" ? <Badge tone="amber">Missed: offered as late claims</Badge> : null}
                  {gap.changedSinceAnswered ? <div>Its entries have changed since. Check they were in the return filed outside Tohyee.</div> : null}
                  {canAnswer ? (
                    <div className={ui.actions}>
                      {gap.answer !== "filed_elsewhere" || gap.changedSinceAnswered ? (
                        <Button variant="secondary" size="small" disabled={busy} onClick={() => void answer([gap], "filed_elsewhere")}>
                          Filed outside Tohyee
                        </Button>
                      ) : null}
                      {gap.answer !== "missed" ? (
                        <Button variant="secondary" size="small" disabled={busy} onClick={() => void answer([gap], "missed")}>
                          Missed
                        </Button>
                      ) : null}
                      {gap.answer !== null ? (
                        <Button variant="secondary" size="small" disabled={busy} onClick={() => void answer([gap], "cleared")}>
                          Undo
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canAnswer && open.length > 1 ? (
        <Button variant="secondary" disabled={busy} onClick={() => void answer(open, "filed_elsewhere")}>
          All {open.length} filed outside Tohyee
        </Button>
      ) : null}
    </Card>
  );
}

/** NR9: GST on what's still owed at the end of the final return, to add as adjustments. */
export function FinalReturnNotice({ finalReturn, added, onAdd }: { finalReturn: GstFinalReturn; added: GstAdjustment[]; onAdd: (adjustment: GstAdjustment) => void }) {
  if (finalReturn.suggestions.length === 0) return null;
  return (
    <Notice tone="warning">
      <strong>GST on money still owed.</strong> It hasn&apos;t been counted yet, and no later return will count it.
      {finalReturn.suggestions.map((suggestion) => (
        <div key={suggestion.description}>
          Box {suggestion.box} <Money value={suggestion.amount} /> · {suggestion.description}{" "}
          {added.some((entry) => entry.box === suggestion.box && entry.amount === suggestion.amount && entry.description === suggestion.description) ? (
            <Badge tone="green">Added</Badge>
          ) : (
            <Button variant="secondary" size="small" onClick={() => onAdd(suggestion)}>
              Add this adjustment
            </Button>
          )}
        </div>
      ))}
    </Notice>
  );
}
