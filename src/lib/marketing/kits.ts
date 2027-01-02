import { writeAuditEvent } from "@/lib/audit";
import type { OrgTx } from "@/lib/db/org-transaction";
import { NotFoundError } from "@/lib/errors";
import { type KitLine, type KitOrder, type WaitingKit, waitingKits } from "@/lib/marketing/kit-rules";
import { requireMarketing } from "@/lib/organisations/marketing-switch";
import { optionalString, requireBoolean, requireId, requireString } from "@/lib/validation";
import type { ProductKind } from "@/lib/workshop/rules";

/** Customers who bought only a kit and haven't ordered a piece yet (MKT50), from the shop's orders. */

export type Kits = { waiting: WaitingKit[]; /** Ticked by a person as already ordered. */ ordered: WaitingKit[]; leaveOut: string };

/** Every shop order that wasn't cancelled, with what's on it: as the shop has it now, else as held or invoiced. */
async function shopOrders(tx: OrgTx): Promise<KitOrder[]> {
  const orders = await tx.query<Omit<KitOrder, "on" | "lines"> & { at: Date; lines: KitLine[] | null }>(
    `select d.connection_id::text as "connectionId", d.external_id as "orderId", coalesce(d.name, od.order_name, '') as "orderName", d.contact_id::text as "contactId", coalesce(c.name, '') as customer,
            coalesce(od.processed_at, i.invoice_date::timestamptz, d.created_at) as at, coalesce(l.now, l.held, l.invoiced) as lines
       from sales_platform_documents d
       left join sales_platform_order_details od on od.connection_id = d.connection_id and od.order_external_id = d.external_id
       left join contacts c on c.id = d.contact_id
       left join sales_invoices i on i.id = d.invoice_id
       cross join lateral (
         select (select jsonb_agg(jsonb_build_object('description', o.name, 'quantity', trim_scale(coalesce(o.current_quantity, o.quantity))::text) order by o.position)
                   from sales_platform_order_lines o where o.connection_id = d.connection_id and o.order_external_id = d.external_id and coalesce(o.current_quantity, o.quantity) > 0) as now,
                (select jsonb_agg(jsonb_build_object('description', h.description, 'quantity', trim_scale(h.quantity - h.refunded_quantity)::text) order by h.id)
                   from sales_platform_held_lines h where h.connection_id = d.connection_id and h.order_external_id = d.external_id and h.line_kind = 'line' and h.refunded_quantity < h.quantity
                    and not exists (select 1 from sales_platform_order_lines o where o.connection_id = d.connection_id and o.order_external_id = d.external_id)) as held,
                (select jsonb_agg(jsonb_build_object('description', n.description, 'quantity', trim_scale(n.quantity)::text) order by n.line_order)
                   from sales_invoice_lines n where n.invoice_id = d.invoice_id and n.quantity > 0
                    and not exists (select 1 from sales_platform_order_lines o where o.connection_id = d.connection_id and o.order_external_id = d.external_id)
                    and not exists (select 1 from sales_platform_held_lines h where h.connection_id = d.connection_id and h.order_external_id = d.external_id)) as invoiced
       ) l
      where d.record_kind = 'order' and d.state <> 'cancelled' and i.status is distinct from 'voided'
      order by at, d.id`,
  );
  return orders.rows.flatMap(({ at, lines, ...order }) => (lines ? [{ ...order, lines, on: new Date(at).toISOString() }] : []));
}

export async function listKits(tx: OrgTx): Promise<Kits> {
  await requireMarketing(tx);
  const leaveOut = (await tx.query<{ names: string }>("select kits_leave_out as names from marketing_settings")).rows[0]?.names ?? "";
  const chosen = await tx.query<{ key: string; kind: ProductKind }>("select product_key as key, kind from workshop_products");
  const ticked = new Set((await tx.query<{ key: string }>("select connection_id || ' ' || order_external_id as key from marketing_kits_ordered")).rows.map(({ key }) => key));
  const all = waitingKits(await shopOrders(tx), new Map(chosen.rows.map(({ key, kind }) => [key, kind])), leaveOut.split("\n"));
  const done = (kit: WaitingKit) => ticked.has(`${kit.connectionId} ${kit.orderId}`);
  return { waiting: all.filter((kit) => !done(kit)), ordered: all.filter(done), leaveOut };
}

/** Ticks an order as already having led to a piece, or takes the tick off. */
export async function tickKit(tx: OrgTx, input: { connectionId: unknown; orderId: unknown; ordered: unknown }): Promise<Kits> {
  await requireMarketing(tx);
  const connection = requireId(input.connectionId, "connectionId");
  const order = requireString(input.orderId, "orderId", { maxLength: 100 });
  const ordered = requireBoolean(input.ordered, "ordered");
  const found = await tx.query<{ name: string | null }>("select name from sales_platform_documents where record_kind = 'order' and connection_id = $1 and external_id = $2", [connection, order]);
  if (!found.rows.length) throw new NotFoundError("That order wasn't found.");
  const changed = ordered
    ? await tx.query("insert into marketing_kits_ordered (connection_id, order_external_id, ticked_by_email) values ($1, $2, $3) on conflict do nothing", [connection, order, tx.actor.email])
    : await tx.query("delete from marketing_kits_ordered where connection_id = $1 and order_external_id = $2", [connection, order]);
  if (changed.rowCount) await writeAuditEvent(tx, { eventType: ordered ? "marketing.kit_ordered" : "marketing.kit_not_ordered", entityType: "sales_platform_order", entityId: order, details: { orderName: found.rows[0].name } });
  return listKits(tx);
}

/** Names whose orders are never listed, one to a line. */
export async function saveLeaveOut(tx: OrgTx, input: unknown): Promise<Kits> {
  await requireMarketing(tx);
  const names = (optionalString(input, "The names", { maxLength: 2000 }) ?? "").split("\n").map((name) => name.trim()).filter(Boolean).join("\n");
  await tx.query("update marketing_settings set kits_leave_out = $1", [names]);
  await writeAuditEvent(tx, { eventType: "marketing.kits_leave_out_changed", entityType: "organisation", entityId: tx.organisationId, details: { names } });
  return listKits(tx);
}
