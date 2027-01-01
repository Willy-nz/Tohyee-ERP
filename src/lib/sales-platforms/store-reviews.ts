import { type Actor, withOrganisationTransaction } from "@/lib/db/org-transaction";
import type { OrganisationRecord } from "@/lib/organisations/registry";
import type { PlatformReviewWidget } from "@/lib/sales-platforms/connector";
import { connectorFor, contextFor, readConnection } from "@/lib/sales-platforms/service";

/** Connected stores that can be asked for their reviews. */
export const REVIEW_STORES_SQL = "select id::text from sales_platform_connections where platform = 'shopify' and status <> 'disconnected' order by sales_platform_connections.id";

/**
 * What the connected stores' review app keeps (MKT42), or null when no store
 * is connected. What's needed is read first; the store is asked with no
 * transaction open.
 */
export async function readStoreReviews(organisation: OrganisationRecord, actor: Actor, now = new Date()): Promise<PlatformReviewWidget[] | null> {
  const stores = await withOrganisationTransaction(organisation, actor, async (tx) => {
    const found = [];
    for (const { id } of (await tx.query<{ id: string }>(REVIEW_STORES_SQL)).rows) found.push(await readConnection(tx, id));
    return found;
  });
  if (!stores.length) return null;
  const widgets: PlatformReviewWidget[] = [];
  for (const store of stores) {
    const connector = connectorFor(store.platform);
    const context = contextFor(store, now);
    const { token } = await connector.accessToken(context);
    widgets.push(...((await connector.fetchReviewWidgets?.(context, token)) ?? []));
  }
  return widgets;
}
