import { agentAccountIdsOf } from "@/lib/ai/agents";
import type { OrgTx } from "@/lib/db/org-transaction";
import { accountingEnabled } from "@/lib/organisations/accounting-switch";
import { describeEvent } from "@/lib/organisations/activity";
import { optionalId } from "@/lib/validation";

// Keep the scope deliberately narrow. Never return raw audit payloads, credentials or other users' activity.
const kinds = ["sales_invoice", "bill", "bank_statement_line", "bank_transaction", "bank_transfer",
  "ledger_journal", "journal_draft", "sales_credit_note", "supplier_credit_note", "customer_payment", "supplier_payment"];

type Row = { id: string; at: string; event_type: string; kind: string; entity_id: string | null; via: string };

export async function myAiActivity(tx: OrgTx, before: unknown) {
  if (!tx.actor.userId || !(await accountingEnabled(tx))) return { entries: [], next: null };
  const { rows } = await tx.query<Row>(
    `select a.id::text, a.created_at as at, a.event_type, a.entity_type as kind, a.entity_id, a.details->>'via' as via
       from audit_events a
      where a.actor_user_id = any($1::uuid[]) and a.entity_type = any($2::text[])
        and (a.details->>'via' like 'AI key "%' or a.details->>'via' like 'AI app "%')
        and ($3::bigint is null or a.id < $3)
      order by a.id desc limit 26`,
    // The person's own keys and sign-ins, and the agent accounts their AI works as (AGT6): that work is recorded as the agent account.
    [[tx.actor.userId, ...(await agentAccountIdsOf(tx.actor.userId))], kinds, optionalId(before, "before")],
  );
  return {
    entries: rows.slice(0, 25).map(row => ({
      id: row.id, at: row.at, what: describeEvent(row.event_type), via: row.via,
      kind: row.kind, entityId: row.entity_id,
    })),
    next: rows.length > 25 ? rows[24].id : null,
  };
}

export type AiActivity = Awaited<ReturnType<typeof myAiActivity>>;
