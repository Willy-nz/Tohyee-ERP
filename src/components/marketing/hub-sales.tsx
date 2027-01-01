"use client";

import { type FormEvent, useState } from "react";
import { AmountInput } from "@/components/amount-input";
import { Button, Card, Field, FormError } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import { api, errorMessage } from "@/lib/client/api";
import { MONTH_NAMES } from "@/lib/financial-year";
import { formatMoney } from "@/lib/format";
import { barHeight, largest } from "@/lib/marketing/hub-rules";
import type { MarketingMoney } from "@/lib/marketing/money";
import { abs, dec, isNegative, isZero, sub, toPlainString } from "@/lib/money/decimal";
import styles from "./hub.module.css";

/** Whole dollars are enough at a glance. */
const round = (value: string) => `$${formatMoney(value, 0)}`;
const monthName = (month: string) => MONTH_NAMES[Number(month.slice(5, 7)) - 1];

/** This month's sales against the goal, and the 5 months before (MKT33). Nothing with Accounting off. */
export function SalesCard({ organisationId, money, onMoney, link = true }: { organisationId: string; money: MarketingMoney; onMoney: (money: MarketingMoney) => void; link?: boolean }) {
  const { can } = useWorkspace();
  const [goal, setGoal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!money.on) return null;
  const soFar = money.months[money.months.length - 1];
  const tallest = largest([...money.months.map(({ sales }) => sales), money.goal ?? "0"]);
  const against = sub(dec(soFar.sales), dec(money.lastMonthByNow));
  const before = monthName(money.months[money.months.length - 2].month);
  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onMoney((await api<{ money: MarketingMoney }>("/api/marketing/money", { method: "PATCH", body: { organisationId, salesAMonth: goal } })).money);
      setGoal(null);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card title="Sales this month" href={link ? "/marketing/money" : undefined} actions={can("bookkeeper") && goal === null ? <Button size="small" variant="secondary" onClick={() => setGoal(money.goal ?? "")}>{money.goal ? "Change goal" : "Set a goal"}</Button> : null}>
      <div>
        <strong className={styles.big}>{round(soFar.sales)}</strong> so far{money.goal ? ` of ${round(money.goal)}` : ""} <span className={styles.quiet}>excl. GST</span>
        <p className={styles.quiet}>
          {money.onPaceFor ? `On pace for about ${round(money.onPaceFor)}. ` : ""}
          {isZero(against) ? `The same as ${before} by now.` : `${round(toPlainString(abs(against)))} ${isNegative(against) ? "less" : "more"} than ${before} by now.`}
        </p>
      </div>
      <ol className={styles.months} aria-label="Sales by month">
        {money.goal ? <li className={styles.goalLine} style={{ bottom: `calc(20px + ${barHeight(money.goal, tallest)} * 1px)` }} aria-hidden="true" /> : null}
        {money.months.map(({ month, sales }) => (
          <li key={month} title={round(sales)} className={month === soFar.month ? styles.thisMonth : undefined}>
            <span aria-hidden="true" style={{ height: `${barHeight(sales, tallest)}px` }} />
            <span aria-hidden="true">{monthName(month).slice(0, 3)}</span>
            <span className={styles.said}>{monthName(month)}{month === soFar.month ? " so far" : ""}: {round(sales)}</span>
          </li>
        ))}
      </ol>
      {goal !== null ? (
        <form className={styles.line} onSubmit={(event) => void save(event)}>
          <Field label="Sales a month, excl. GST"><AmountInput value={goal} onChange={setGoal} negative={false} placeholder="None" /></Field>
          <Button type="submit" disabled={busy}>Save</Button>
          <Button variant="secondary" disabled={busy} onClick={() => { setGoal(null); setError(null); }}>Cancel</Button>
        </form>
      ) : null}
      <FormError error={error} />
    </Card>
  );
}
