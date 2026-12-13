"use client";

import Link from "next/link";
import { useState } from "react";
import { useApiData } from "@/components/hooks";
import { Button, Card, Notice, ui } from "@/components/ui";
import { useWorkspace } from "@/components/workspace";
import type { AiActivity } from "@/lib/ai/activity";
import { formatDateTime } from "@/lib/format";

function recordLink(kind: string, id: string | null) {
  if (!id || !/^\d+$/.test(id)) return null;
  if (kind === "sales_invoice") return `/operations/invoices/${id}`;
  if (kind === "bill") return `/operations/bills/${id}`;
  if (kind === "ledger_journal") return `/operations/ledger-journals?journal=${id}`;
  return null;
}

export function MyAiChanges({ organisationId }: { organisationId: string }) {
  const { can } = useWorkspace();
  const [pages, setPages] = useState<string[]>([]);
  const enabled = can("viewer");
  const { data, loading, error, reload } = useApiData<AiActivity>(enabled ? "/api/ai/activity" : null,
    { organisationId, before: pages.at(-1) ?? null });
  if (!enabled) return null;
  return (
    <Card title="My AI accounting activity"
      description="Changes to invoices, bills, bank entries, payments, credit notes and journals recorded through your AI apps and keys. One action can create several entries."
      actions={<Button variant="secondary" size="small" onClick={() => { setPages([]); reload(); }}>Latest</Button>}>
      {loading ? <p>Loading activity…</p> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {data && !data.entries.length ? <p>No changes to show.</p> : null}
      {data?.entries.length ? <div className={ui.tableWrap}>
        <table className={ui.table}>
          <thead><tr><th>When</th><th>Change</th><th>Record ID</th><th>Connection</th></tr></thead>
          <tbody>{data.entries.map(entry => {
            const href = recordLink(entry.kind, entry.entityId);
            return <tr key={entry.id}>
              <td>{formatDateTime(entry.at)}</td><td>{entry.what}</td>
              <td>{href ? <Link href={href}>{entry.entityId}</Link> : entry.entityId}</td><td>{entry.via}</td>
            </tr>;
          })}</tbody>
        </table>
      </div> : null}
      <div className={ui.actions}>
        {pages.length ? <Button variant="secondary" onClick={() => setPages(pages.slice(0,-1))}>Newer</Button> : null}
        {data?.next ? <Button variant="secondary" onClick={() => setPages([...pages, data.next!])}>Older</Button> : null}
      </div>
    </Card>
  );
}
