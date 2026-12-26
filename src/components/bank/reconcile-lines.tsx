"use client";

import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { InOutCells, LineDetails } from "@/components/bank/common";
import { LineBaseValue } from "@/components/bank/foreign";
import { Badge, Button, ui } from "@/components/ui";
import { usePhone } from "@/components/use-phone";
import { useUnsavedForm } from "@/components/use-unsaved-form";
import type { BankAccount, StatementLine } from "@/lib/bank/accounts";
import { formatDate, formatMoney } from "@/lib/format";
import styles from "./reconcile-lines.module.css";

export { styles as reconcileStyles };

/** Told whether the open line's form has something typed in it, so closing it can ask first. */
export const LineTyping = createContext<(typed: boolean) => void>(() => undefined);

/** `useUnsavedForm` for a form inside an open line. */
export function useLineForm(values: unknown) {
  const { unsaved } = useUnsavedForm(values);
  const tell = useContext(LineTyping);
  useEffect(() => {
    tell(unsaved);
    return () => tell(false);
  }, [tell, unsaved]);
}

/**
 * The lines to reconcile: a table, or on a phone a card for each line with
 * its form at the page's full width below it. The open form is drawn once,
 * into an element that moves between the two layouts, so turning a phone
 * sideways doesn't lose what's typed.
 */
export function ReconcileLines({
  account,
  lines,
  baseCurrency,
  canReconcile,
  ticked,
  onTick,
  onTickAll,
  open,
  onToggle,
  suggestion,
  children,
}: {
  account: BankAccount;
  lines: StatementLine[];
  baseCurrency: string | undefined;
  canReconcile: boolean;
  ticked: string[];
  onTick: (lineId: string, ticked: boolean) => void;
  onTickAll: (ticked: boolean) => void;
  open: string | null;
  onToggle: (lineId: string) => void;
  suggestion: (line: StatementLine) => ReactNode;
  /** The open line's form. */
  children: ReactNode;
}) {
  const phone = usePhone();
  const [host] = useState(() => (typeof document === "undefined" ? null : document.createElement("div")));
  const place = useCallback(
    (node: HTMLElement | null) => {
      if (node && host) node.appendChild(host);
    },
    [host],
  );
  const allTicked = lines.length > 0 && lines.every((line) => ticked.includes(line.id));
  const currency = account.isForeign ? ` (${account.statementCurrency})` : "";

  const parts = (line: StatementLine) => ({
    tick: canReconcile ? (
      <input
        type="checkbox"
        aria-label={`Tick ${formatDate(line.date)} ${line.description} to bulk code`}
        checked={ticked.includes(line.id)}
        onChange={(event) => onTick(line.id, event.target.checked)}
      />
    ) : null,
    duplicate: line.possibleDuplicateOf ? (
      <>
        {" "}
        <Badge tone="amber">Possible duplicate</Badge>
      </>
    ) : null,
    base: baseCurrency ? <LineBaseValue line={line} baseCurrency={baseCurrency} /> : null,
    // "Review" only opens the line; OK is the one button that reconciles it.
    review: canReconcile ? (
      <Button
        size="small"
        variant="secondary"
        onClick={() => onToggle(line.id)}
        aria-expanded={open === line.id}
        aria-label={`${open === line.id ? "Close" : "Review"} ${formatDate(line.date)} ${line.description}`}
      >
        {open === line.id ? "Close" : "Review"}
      </Button>
    ) : null,
  });
  const tickAll = canReconcile ? (
    <input type="checkbox" aria-label="Tick every line on this page to bulk code" checked={allTicked} onChange={(event) => onTickAll(event.target.checked)} />
  ) : null;

  return (
    <>
      {phone ? (
        <div>
          {tickAll ? (
            <label className={styles.tickAll}>
              {tickAll} Select all
            </label>
          ) : null}
          <ul className={styles.cards}>
            {lines.map((line) => {
              const part = parts(line);
              return (
                <li key={line.id} className={styles.card}>
                  <div className={styles.line}>
                    {part.tick ? <label className={styles.tick}>{part.tick}</label> : null}
                    <div className={styles.what}>
                      {line.description}
                      {part.duplicate}
                    </div>
                    <div className={styles.amount}>
                      {formatMoney(line.amount)}
                      {account.isForeign ? ` ${account.statementCurrency}` : ""}
                    </div>
                    <div className={styles.detail}>
                      <div className={ui.muted}>{formatDate(line.date)}</div>
                      <LineDetails line={line} />
                      {part.base}
                    </div>
                    <div className={styles.review}>{part.review}</div>
                  </div>
                  {open === line.id ? <div ref={place} className={styles.form} /> : suggestion(line)}
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <div className={ui.tableWrap}>
          <table className={ui.table}>
            <thead>
              <tr>
                {tickAll ? <th style={{ width: 36 }}>{tickAll}</th> : null}
                <th>Date</th>
                <th>Description</th>
                <th className={ui.num}>Money in{currency}</th>
                <th className={ui.num}>Money out{currency}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => {
                const part = parts(line);
                return [
                  <tr key={line.id}>
                    {part.tick ? <td>{part.tick}</td> : null}
                    <td style={{ whiteSpace: "nowrap" }}>{formatDate(line.date)}</td>
                    <td>
                      {line.description}
                      {part.duplicate}
                      <LineDetails line={line} />
                      {part.base}
                      {open === line.id ? null : suggestion(line)}
                    </td>
                    <InOutCells amount={line.amount} />
                    <td style={{ textAlign: "right" }}>{part.review}</td>
                  </tr>,
                  open === line.id ? (
                    <tr key={`${line.id}-form`}>
                      <td colSpan={canReconcile ? 6 : 5} ref={place} />
                    </tr>
                  ) : null,
                ];
              })}
            </tbody>
          </table>
        </div>
      )}
      {open && host ? createPortal(children, host) : null}
    </>
  );
}
