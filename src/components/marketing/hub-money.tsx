"use client";

import Link from "next/link";
import { useState } from "react";
import { useApiData } from "@/components/hooks";
import { Card, Notice, PageHeader } from "@/components/ui";
import { formatCurrency } from "@/lib/format";
import { barHeight } from "@/lib/marketing/hub-rules";
import type { MarketingMoney } from "@/lib/marketing/money";
import { dec, isZero } from "@/lib/money/decimal";
import { HubLook } from "./hub-look";
import { SalesCard } from "./hub-sales";
import { SubscriptionsCard } from "./hub-subscriptions";
import styles from "./hub.module.css";

/** Marketing › Money: this month from the books, and what's paid again and again (MKT33, MKT34). */
export function MoneyScreen({ organisationId }: { organisationId: string }) {
  const loaded = useApiData<{ money: MarketingMoney }>("/api/marketing/money", { organisationId });
  const [changed, setChanged] = useState<MarketingMoney | null>(null);
  const money = changed ?? loaded.data?.money ?? null;
  return (
    <HubLook organisationId={organisationId}>
      <PageHeader title="Money" />
      {loaded.error ? <Notice tone="error">{loaded.error}</Notice> : !money ? <p role="status">Loading…</p> : null}
      {money?.month ? (
        <div className={styles.pair}>
          <ThisMonth month={money.month} />
          <SalesCard organisationId={organisationId} money={money} onMoney={setChanged} link={false} />
        </div>
      ) : null}
      <SubscriptionsCard organisationId={organisationId} />
    </HubLook>
  );
}

function ThisMonth({ month }: { month: NonNullable<MarketingMoney["month"]> }) {
  const rows = [...month.costs.map((cost) => ({ key: cost.accountId, name: cost.name, amount: cost.amount })), ...(isZero(dec(month.otherCosts)) ? [] : [{ key: "other", name: "Everything else", amount: month.otherCosts }])];
  return (
    <Card title="This month so far" actions={<Link href="/operations/reports?report=pnl">Profit and loss</Link>}>
      <dl className={styles.totals}>
        <div><dt>In</dt><dd>{formatCurrency(month.in)}</dd></div>
        <div><dt>Out</dt><dd>{formatCurrency(month.out)}</dd></div>
        <div><dt>Kept</dt><dd>{formatCurrency(month.kept)}</dd></div>
      </dl>
      <p className={styles.quiet}>Excl. GST, counted when invoiced or billed.</p>
      {rows.length ? (
        <ul className={styles.costs} aria-label="Where it went">
          {rows.map(({ key, name, amount }) => (
            <li key={key}>
              <span>{name}</span><span>{formatCurrency(amount)}</span>
              <span className={styles.track} aria-hidden="true"><span style={{ width: `${barHeight(amount, month.out)}%` }} /></span>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}
