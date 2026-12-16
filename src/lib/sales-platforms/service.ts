import { settleJobCosts } from "@/lib/workshop/costs";
import { applyShopStatus, makeJobsFromOrders } from "@/lib/workshop/jobs";
import { markSentPiecesBack } from "@/lib/workshop/sent-back";
import { ACCOUNTING_ON_SQL, accountingEnabled } from "@/lib/organisations/accounting-switch";
import { randomBytes } from "node:crypto";
import { parseAccountCodeInput } from "@/lib/accounts/service";
import { writeAuditEvent } from "@/lib/audit";
import { createAccount } from "@/lib/accounts/service";
import { createBankAccount } from "@/lib/bank/accounts";
import { createContact, updateContact } from "@/lib/contacts/service";
import { parseOptionalIsoDate, todayIsoDate } from "@/lib/dates";
import { type Actor, type OrgTx, assertOrganisationUsable, withOrganisationTransaction } from "@/lib/db/org-transaction";
import { ConflictError, HttpError, NotFoundError, UnavailableError, ValidationError } from "@/lib/errors";
import { isCountryCode } from "@/lib/contacts/countries";
import { ITEM_CODE_PATTERN, createItem, updateItem } from "@/lib/items/service";
import { cmp, dec, divideTruncated, isPositive, mul, parseDecimalInput, toPlainString } from "@/lib/money/decimal";
import { listOrganisationsForJobs } from "@/lib/organisations/admin";
import { getGstRegistration } from "@/lib/tax/registration";
import { storeGstSetup } from "@/lib/sales-platforms/setup";
import { type OrganisationRecord, getOrganisation, parseOrganisationId } from "@/lib/organisations/registry";
import {
  type AccessToken,
  type ConnectorContext,
  type ExtrasRequest,
  type ExtrasResult,
  type OrdersRequest,
  type OrdersResult,
  type PayoutsResult,
  type PlatformCustomer,
  type PlatformOrderLineState,
  type PlatformShippingPlace,
  type PlatformVariant,
  PlatformError,
  type SalesPlatformConnector,
} from "@/lib/sales-platforms/connector";
import { type StockView, ordersWithoutLines, ordersWithoutPlace, saveExtras, saveOlderOrderLines, saveOrderExtras, saveShippingPlaces, stockDifferences } from "@/lib/sales-platforms/extras-store";
import {
  forgetCustomerMatch,
  isWeakName,
  rememberCustomerMatch,
  sameNameMessage,
  suggestName,
  testCustomerReason,
} from "@/lib/sales-platforms/customer-matches";
import { needsReconnect } from "@/lib/sales-platforms/freshness";
import { writeLog } from "@/lib/sales-platforms/log";
import type { CoverageFacts } from "@/lib/sales-platforms/coverage-status";
import { type ShopifyPartKey, partOffMessage, partOn } from "@/lib/sales-platforms/parts";
import { itemNameFor, mergeField, priceCopyable } from "@/lib/sales-platforms/merge";
import { oldestFirst, SHOPIFY_PAYMENTS_GATEWAY, startOfLocalDate } from "@/lib/sales-platforms/orders";
import { possibleDoublePayouts, possibleDoublesMessage } from "@/lib/sales-platforms/payout-doubles";
import { markPayoutsForRecheck, payoutsRecheckFrom, savePayout } from "@/lib/sales-platforms/payout-store";
import { ordersStillToSend } from "@/lib/sales-platforms/to-send";
import { type PostingContext, loadPosting, ordersHeld, ordersToRetry, postOrder, postPayout, postedPayoutIds } from "@/lib/sales-platforms/posting";
import { shopifyConnector } from "@/lib/sales-platforms/shopify";
import { woocommerceConnector } from "@/lib/sales-platforms/woocommerce";
import {
  CUSTOMER_SCOPES,
  type CustomerScope,
  ORDER_SCOPE,
  PAYOUT_SCOPES,
  SALES_PLATFORMS,
  SALES_PLATFORM_LABELS,
  type SalesPlatform,
  type SalesPlatformConnection,
  type SyncLogAction,
  type SyncLogEntry,
  type SyncRecordKind,
  type SyncResult,
} from "@/lib/sales-platforms/types";
import { decryptSecret, encryptSecret, secretsAvailable } from "@/lib/secrets";
import { needsFullRead, olderOrdersGap, readableFrom } from "@/lib/sales-platforms/order-history";
import { asRecord, optionalBoolean, optionalString, requireArray, requireId, requireOneOf, requireString } from "@/lib/validation";

/**
 * Sales platform connections (examples SPC1-SPC23 in
 * docs/ACCOUNTING-EXAMPLES.md): connecting a store, the catch-up sync,
 * webhooks and disconnecting. Customers become contacts and products'
 * variants become items (stage 1). With "post to accounts" on, orders,
 * refunds and payouts are posted through Tohyee's own documents
 * (posting.ts, stage 2).
 *
 * Like CRM mail sync, nothing calls the platform inside a database
 * transaction: what's needed is read in one short transaction, the platform
 * is called with nothing open, and the result is written in a second.
 */

const CONNECTORS: Record<SalesPlatform, SalesPlatformConnector> = { shopify: shopifyConnector, woocommerce: woocommerceConnector };

/** Who the catch-up sync and webhooks act as (in the audit trail and the sync log). */
export const SALES_PLATFORM_ACTOR: Actor = { userId: null, email: "sales-platform-sync@tohyee" };

/** The command source of contacts and items brought in from a platform. */
const SOURCE = "sales-platform";
const PAUSE_AFTER_FAILURES = 3;
/** SHP3: older orders whose place is read at each sync (about 1 Shopify point each, 100 to a query). */
const PLACES_PER_SYNC = 500;
/** WKL2: older orders whose lines are read at each sync, while Workshop is on (four queries). */
const ORDER_LINES_PER_SYNC = 60;
const LOG_PAGE = 200;

type ConnectionRow = {
  id: string;
  platform: SalesPlatform;
  store_domain: string;
  store_name: string | null;
  store_currency: string | null;
  prices_include_tax: boolean | null;
  auth_method: string;
  credentials_ciphertext: string | null;
  access_token_ciphertext: string | null;
  access_token_expires_at: string | null;
  webhook_key: string;
  webhook_subscription_ids: string[];
  webhooks_note: string | null;
  sync_customers: boolean;
  customer_scope: CustomerScope;
  sync_products: boolean;
  variants_linked: number;
  variants_without_sku: number;
  status: "active" | "paused" | "disconnected";
  customers_synced_until: string | null;
  products_synced_until: string | null;
  last_sync_at: string | null;
  last_successful_sync_at: string | null;
  last_error: string | null;
  failures: number;
  connected_by_email: string;
  connected_at: string;
  disconnected_by_email: string | null;
  disconnected_at: string | null;
  post_to_accounts: boolean;
  stock_items: boolean;
  start_date: string | null;
  clearing_account_id: string | null;
  payout_account_id: string | null;
  fees_account_id: string | null;
  sales_account_id: string | null;
  shipping_account_id: string | null;
  chargebacks_account_id: string | null;
  reserve_account_id: string | null;
  sales_when_sent_account_id: string | null;
  gift_card_account_id: string | null;
  untaxed_tax_code_id: string | null;
  granted_scopes: string[];
  orders_synced_until: string | null;
  orders_read_from: string | null;
  full_read_after: string | null;
  full_read_from: string | null;
  payout_bank_words: string[];
  payouts_synced_until: string | null;
  extras_synced_at: string | null;
  stats_synced_at: string | null;
  clearing_account_code: string | null;
  payout_account_code: string | null;
  fees_account_code: string | null;
  sales_account_code: string | null;
  shipping_account_code: string | null;
  chargebacks_account_code: string | null;
  reserve_account_code: string | null;
  sales_when_sent_account_code: string | null;
  gift_card_account_code: string | null;
  untaxed_tax_code: string | null;
  tax_codes: Array<{ rate: string; taxCode: string }>;
  payment_methods: Array<{ method: string; title: string | null; accountCode: string | null; leftOwing: boolean }>;
  guest_contact_id: string | null;
  guest_contact_name: string | null;
  gift_card_items: Array<{ id: string; code: string; name: string }>;
  gift_card_item_suggestions: Array<{ id: string; code: string; name: string }>;
};

const accountCode = (column: string) => `(select a.code from accounts a where a.id = ${column}) as ${column.replace(/_id$/, "_code")}`;

const COLUMNS =
  "id, platform, store_domain, store_name, store_currency, prices_include_tax, auth_method, credentials_ciphertext, " +
  "access_token_ciphertext, access_token_expires_at, webhook_key, webhook_subscription_ids, webhooks_note, sync_customers, " +
  "sync_products, status, customers_synced_until, products_synced_until, last_sync_at, last_successful_sync_at, last_error, failures, connected_by_email, " +
  "connected_at, disconnected_by_email, disconnected_at, post_to_accounts, stock_items, start_date, clearing_account_id, payout_account_id, " +
  "fees_account_id, sales_account_id, shipping_account_id, chargebacks_account_id, reserve_account_id, sales_when_sent_account_id, gift_card_account_id, untaxed_tax_code_id, granted_scopes, " +
  "orders_synced_until, orders_read_from::text, full_read_after, full_read_from::text, payout_bank_words, payouts_synced_until, extras_synced_at, stats_synced_at, customer_scope, " +
  "(select count(*)::int from sales_platform_mappings v where v.connection_id = sales_platform_connections.id and v.record_kind = 'product_variant') as variants_linked, " +
  "(select count(*)::int from sales_platform_mappings v where v.connection_id = sales_platform_connections.id and v.record_kind = 'product_variant'" +
  " and coalesce(v.synced_values->>'sku', '') = '') as variants_without_sku, " +
  ["clearing_account_id", "payout_account_id", "fees_account_id", "sales_account_id", "shipping_account_id", "chargebacks_account_id", "reserve_account_id", "sales_when_sent_account_id", "gift_card_account_id"]
    .map(accountCode)
    .join(", ") +
  ", (select t.code from tax_codes t where t.id = untaxed_tax_code_id) as untaxed_tax_code" +
  ", guest_contact_id::text, (select g.name from contacts g where g.id = guest_contact_id) as guest_contact_name" +
  ", (select coalesce(json_agg(json_build_object('id', i.id::text, 'code', i.code, 'name', i.name) order by i.code), '[]'::json)" +
  "     from sales_platform_gift_card_items g join items i on i.id = g.item_id where g.connection_id = sales_platform_connections.id) as gift_card_items" +
  // GC6: the store's products whose names say gift card or voucher, not yet chosen.
  ", (select coalesce(json_agg(json_build_object('id', s.id, 'code', s.code, 'name', s.name) order by s.code), '[]'::json) from (" +
  "     select distinct i.id::text as id, i.code, i.name from sales_platform_mappings m join items i on i.id = m.item_id" +
  "      where m.connection_id = sales_platform_connections.id and m.record_kind = 'product_variant' and i.is_active" +
  "        and (i.name ~* 'gift ?(card|voucher|certificate)' or i.name ~* 'voucher')" +
  "        and not exists (select 1 from sales_platform_gift_card_items g where g.connection_id = m.connection_id and g.item_id = i.id)" +
  "      limit 50) s) as gift_card_item_suggestions" +
  ", (select coalesce(json_agg(json_build_object('rate', m.rate::text, 'taxCode', t.code) order by m.rate), '[]'::json)" +
  "     from sales_platform_tax_codes m join tax_codes t on t.id = m.tax_code_id where m.connection_id = sales_platform_connections.id) as tax_codes" +
  ", (select coalesce(json_agg(json_build_object('method', p.method, 'title', p.title, 'accountCode', a.code, 'leftOwing', p.left_owing) order by p.method), '[]'::json)" +
  "     from sales_platform_payment_methods p left join accounts a on a.id = p.account_id where p.connection_id = sales_platform_connections.id) as payment_methods";

const iso = (value: string | null): string | null => (value === null ? null : new Date(value).toISOString());

function toConnection(row: ConnectionRow): SalesPlatformConnection {
  return {
    id: row.id,
    platform: row.platform,
    storeDomain: row.store_domain,
    storeName: row.store_name,
    storeCurrency: row.store_currency,
    pricesIncludeTax: row.prices_include_tax,
    authMethod: row.auth_method,
    syncCustomers: row.sync_customers,
    customerScope: row.customer_scope,
    syncProducts: row.sync_products,
    productVariants: { linked: row.variants_linked, withoutSku: row.variants_without_sku },
    status: row.status,
    lastSyncAt: iso(row.last_sync_at),
    lastSuccessfulSyncAt: iso(row.last_successful_sync_at),
    lastError: row.last_error,
    needsReconnect: needsReconnect(row.status, row.last_error),
    failures: row.failures,
    webhooksActive: row.webhook_subscription_ids.length > 0,
    webhooksNote: row.webhooks_note,
    connectedByEmail: row.connected_by_email,
    connectedAt: iso(row.connected_at)!,
    disconnectedByEmail: row.disconnected_by_email,
    disconnectedAt: iso(row.disconnected_at),
    postToAccounts: row.post_to_accounts,
    stockItems: row.stock_items,
    startDate: row.start_date,
    clearingAccountCode: row.clearing_account_code,
    payoutAccountCode: row.payout_account_code,
    feesAccountCode: row.fees_account_code,
    salesAccountCode: row.sales_account_code,
    shippingAccountCode: row.shipping_account_code,
    chargebacksAccountCode: row.chargebacks_account_code,
    reserveAccountCode: row.reserve_account_code,
    salesWhenSentAccountCode: row.sales_when_sent_account_code,
    giftCardAccountCode: row.gift_card_account_code,
    paymentMethods: row.payment_methods,
    untaxedTaxCode: row.untaxed_tax_code,
    guestContactId: row.guest_contact_id,
    guestContactName: row.guest_contact_name,
    giftCardItems: row.gift_card_items,
    giftCardItemSuggestions: row.gift_card_item_suggestions,
    taxCodes: row.tax_codes.map((entry) => ({ rate: toPlainString(mul(dec(entry.rate), dec("100"))), taxCode: entry.taxCode })),
    grantedScopes: [...row.granted_scopes].sort(),
    ordersReadFrom: row.orders_read_from,
    olderOrders: olderOrdersGap(historyOf(row)),
    payoutBankWords: row.payout_bank_words,
  };
}

/** What order-history.ts needs of a connection. */
const historyOf = (row: ConnectionRow) => ({ platform: row.platform, startDate: row.start_date, grantedScopes: row.granted_scopes, ordersReadFrom: row.orders_read_from });

function connectorFor(platform: string): SalesPlatformConnector {
  const connector = CONNECTORS[platform as SalesPlatform];
  if (!connector) throw new ValidationError(`Tohyee can't connect to ${platform} yet.`);
  return connector;
}

const label = (platform: SalesPlatform): string => SALES_PLATFORM_LABELS[platform];

export async function listConnections(tx: OrgTx): Promise<SalesPlatformConnection[]> {
  const result = await tx.query<ConnectionRow>(
    `select ${COLUMNS} from sales_platform_connections order by (status = 'disconnected'), id desc`,
  );
  return result.rows.map(toConnection);
}

async function readConnection(tx: OrgTx, idInput: unknown, options: { lock?: boolean } = {}): Promise<ConnectionRow> {
  const id = requireId(idInput, "connectionId");
  const result = await tx.query<ConnectionRow>(
    `select ${COLUMNS} from sales_platform_connections where id = $1${options.lock ? " for update" : ""}`,
    [id],
  );
  const row = result.rows[0];
  if (!row) throw new NotFoundError("That sales platform connection wasn't found.");
  return row;
}

function assertConnected(row: ConnectionRow): void {
  if (row.status === "disconnected") {
    throw new ConflictError(`This ${label(row.platform)} connection is disconnected. Connect the store again to sync it.`);
  }
}

/** The sync log's filters: which part, and what happened. */
export const SYNC_LOG_KIND_FILTERS = ["customers", "products", "orders", "payouts", "connection"] as const;
export const SYNC_LOG_OUTCOME_FILTERS = ["problems", "skipped", "failed", "waiting", "posted", "brought_in"] as const;

const KIND_FILTER_SQL: Record<(typeof SYNC_LOG_KIND_FILTERS)[number], string> = {
  customers: "record_kind = 'customer'",
  products: "record_kind = 'product_variant'",
  orders: "record_kind in ('order', 'refund')",
  payouts: "record_kind = 'payout'",
  connection: "record_kind is null",
};
const OUTCOME_FILTER_SQL: Record<(typeof SYNC_LOG_OUTCOME_FILTERS)[number], string> = {
  problems: "action in ('skipped', 'failed', 'waiting')",
  skipped: "action = 'skipped'",
  failed: "action = 'failed'",
  waiting: "action = 'waiting'",
  posted: "action in ('posted', 'cancelled')",
  brought_in: "action in ('created', 'linked', 'updated', 'kept')",
};

/**
 * The sync log, newest first (viewers can read it), a page at a time
 *: `beforeId` is the oldest line already shown, so lines
 * added since don't shift the pages. `kind` and `outcome` filter it.
 * `hasMore` says whether older lines match.
 */
export async function listSyncLog(
  tx: OrgTx,
  connectionIdInput: unknown,
  options: { beforeId?: unknown; kind?: unknown; outcome?: unknown; limit?: number } = {},
): Promise<{ connection: SalesPlatformConnection; entries: SyncLogEntry[]; hasMore: boolean }> {
  const connection = await readConnection(tx, connectionIdInput);
  const blank = (value: unknown) => value === undefined || value === null || value === "";
  const beforeId = blank(options.beforeId) ? null : requireId(options.beforeId, "beforeId");
  const kind = blank(options.kind) ? null : requireOneOf(options.kind, "kind", SYNC_LOG_KIND_FILTERS);
  const outcome = blank(options.outcome) ? null : requireOneOf(options.outcome, "outcome", SYNC_LOG_OUTCOME_FILTERS);
  const limit = Math.min(Math.max(options.limit ?? LOG_PAGE, 1), LOG_PAGE);
  const filters = [kind ? KIND_FILTER_SQL[kind] : null, outcome ? OUTCOME_FILTER_SQL[outcome] : null].filter(Boolean).map((sql) => ` and ${sql}`).join("");
  const result = await tx.query<{
    id: string;
    logged_at: string;
    source: SyncLogEntry["source"];
    action: SyncLogAction;
    record_kind: SyncLogEntry["recordKind"];
    external_id: string | null;
    contact_id: string | null;
    item_id: string | null;
    document_type: SyncLogEntry["documentType"];
    document_id: string | null;
    message: string;
    actor_email: string;
  }>(
    `select id, logged_at, source, action, record_kind, external_id, contact_id, item_id, document_type, document_id, message, actor_email
       from sales_platform_sync_log
      where connection_id = $1 and ($2::bigint is null or id < $2::bigint)${filters}
      order by id desc limit ${limit + 1}`,
    [connection.id, beforeId],
  );
  const rows = result.rows.slice(0, limit);
  return {
    connection: toConnection(connection),
    hasMore: result.rows.length > limit,
    entries: rows.map((row) => ({
      id: row.id,
      loggedAt: iso(row.logged_at)!,
      source: row.source,
      action: row.action,
      recordKind: row.record_kind,
      externalId: row.external_id,
      contactId: row.contact_id,
      itemId: row.item_id,
      documentType: row.document_type,
      documentId: row.document_id,
      message: row.message,
      actorEmail: row.actor_email,
    })),
  };
}

/** How many still-outstanding records the coverage reads at most. */
const COVERAGE_OUTSTANDING_LIMIT = 5000;

/**
 * What each part has brought in: counts from
 * the mappings, the documents posted and, for records not brought in, the
 * newest log line about each one. Read only; nothing is fetched from the
 * store.
 */
export async function connectionCoverage(tx: OrgTx, connectionIdInput: unknown): Promise<{ connection: SalesPlatformConnection; facts: CoverageFacts }> {
  const row = await readConnection(tx, connectionIdInput);
  const counts = await tx.query<{ customers: string; variants: string; orders: string; refunds: string; payouts: string }>(
    `select
       (select count(*) from sales_platform_mappings where connection_id = $1 and record_kind = 'customer')::text as customers,
       (select count(*) from sales_platform_mappings where connection_id = $1 and record_kind = 'product_variant')::text as variants,
       (select count(*) from sales_platform_documents where connection_id = $1 and record_kind = 'order' and state = 'done')::text as orders,
       (select count(*) from sales_platform_documents where connection_id = $1 and record_kind = 'refund' and credit_note_id is not null)::text as refunds,
       (select count(*) from sales_platform_documents where connection_id = $1 and record_kind = 'payout' and state = 'done')::text as payouts`,
    [row.id],
  );
  const outstanding = await tx.query<{ record_kind: SyncRecordKind; action: SyncLogAction; message: string }>(
    `select record_kind, action, message from (
       select distinct on (record_kind, external_id) record_kind, external_id, action, message
         from sales_platform_sync_log
        where connection_id = $1 and record_kind is not null and external_id is not null
        order by record_kind, external_id, id desc
     ) newest
     where action in ('skipped', 'failed', 'waiting')
     limit ${COVERAGE_OUTSTANDING_LIMIT + 1}`,
    [row.id],
  );
  const c = counts.rows[0];
  return {
    connection: toConnection(row),
    facts: {
      linkedCustomers: Number(c.customers),
      linkedVariants: Number(c.variants),
      postedOrders: Number(c.orders),
      postedRefunds: Number(c.refunds),
      postedPayouts: Number(c.payouts),
      outstanding: outstanding.rows.slice(0, COVERAGE_OUTSTANDING_LIMIT).map((r) => ({ recordKind: r.record_kind, action: r.action, message: r.message })),
      outstandingCapped: outstanding.rows.length > COVERAGE_OUTSTANDING_LIMIT,
    },
  };
}

// ---------------------------------------------------------------------------
// Credentials

function requireSecrets(): void {
  if (!secretsAvailable()) {
    throw new UnavailableError(
      "Connecting a sales platform needs TOHYEE_SECRET_KEY set on the server, so the store's credentials can be stored encrypted. Ask whoever runs the server.",
    );
  }
}

function credentialsOf(row: ConnectionRow): Record<string, string> {
  if (row.credentials_ciphertext === null) assertConnected({ ...row, status: "disconnected" });
  return JSON.parse(decryptSecret(row.credentials_ciphertext!)) as Record<string, string>;
}

function contextFor(row: ConnectionRow, now: Date): ConnectorContext {
  const cachedToken =
    row.access_token_ciphertext && row.access_token_expires_at
      ? { token: decryptSecret(row.access_token_ciphertext), expiresAt: iso(row.access_token_expires_at) }
      : null;
  return { storeDomain: row.store_domain, credentials: credentialsOf(row), cachedToken, now };
}

/** Columns for a short-lived token that's worth keeping (null for tokens that don't expire). */
function tokenColumns(token: AccessToken): [string | null, string | null] {
  return token.expiresAt ? [encryptSecret(token.token), token.expiresAt] : [null, null];
}

function refusedAsValidation(error: unknown, platform: SalesPlatform): unknown {
  if (error instanceof PlatformError && error.refused) {
    return new ValidationError(`${label(platform)} refused these credentials: ${error.message}`);
  }
  return error;
}

/**
 * The address the platform sends webhooks to, or null when this server
 * has no public https address (the platform couldn't reach it).
 */
function webhookAddress(origin: string | null, organisationId: string, webhookKey: string): string | null {
  if (!origin) return null;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host === "[::1]" || /^(127|10)\./.test(host) || /^192\.168\./.test(host)) {
    return null;
  }
  return `${url.origin}/api/sales-platforms/webhooks/${organisationId}/${webhookKey}`;
}

const NO_WEBHOOKS_NOTE =
  "Webhooks aren't set up because this server has no public https address (Settings › Remote access), so the store couldn't reach it. The catch-up sync still runs every 15 minutes.";

/** Subscribes the platform's webhooks (network), then records the result. Never fails the caller. */
async function setUpWebhooks(
  organisation: OrganisationRecord,
  actor: Actor,
  row: ConnectionRow,
  context: ConnectorContext,
  token: AccessToken,
  origin: string | null,
  scopes: readonly string[],
): Promise<void> {
  const connector = connectorFor(row.platform);
  const address = webhookAddress(origin, organisation.id, row.webhook_key);
  let ids: string[] = [];
  let note: string | null = NO_WEBHOOKS_NOTE;
  let logMessage: string | null = null;
  if (address) {
    try {
      const orders = scopes.includes(ORDER_SCOPE);
      ids = await connector.registerWebhooks(context, token, address, { orders });
      note = null;
      const what = !connector.syncsRecords ? "order" : `customer${orders ? ", product and order" : " and product"}`;
      logMessage = `Asked ${label(row.platform)} to send ${what} changes to this server as they happen (${ids.length} webhooks).`;
    } catch (error) {
      note = `Webhooks couldn't be set up: ${error instanceof Error ? error.message : String(error)}. The catch-up sync still runs every 15 minutes.`;
      logMessage = note;
    }
  }
  const unwanted = await withOrganisationTransaction(organisation, actor, async (tx) => {
    const current = await readConnection(tx, row.id, { lock: true });
    // Disconnected meanwhile, or another request already set them up: the new ones aren't kept.
    if (current.status === "disconnected" || current.webhook_subscription_ids.length > 0) return ids;
    await tx.query(
      "update sales_platform_connections set webhook_subscription_ids = $2, webhooks_note = $3, updated_at = now() where id = $1",
      [row.id, ids, note?.slice(0, 1000) ?? null],
    );
    if (logMessage) await writeLog(tx, row.id, { source: "connection", action: "webhooks", message: logMessage });
    return [];
  });
  if (unwanted.length > 0) {
    await connector.removeWebhooks(context, token, unwanted).catch(() => undefined);
  }
}

async function assertNotConnected(tx: OrgTx, platform: SalesPlatform, storeDomain: string): Promise<void> {
  const existing = await tx.query(
    "select 1 from sales_platform_connections where platform = $1 and lower(store_domain) = lower($2) and status <> 'disconnected'",
    [platform, storeDomain],
  );
  if (existing.rowCount) throw new ConflictError(`${storeDomain} is already connected.`);
}

// ---------------------------------------------------------------------------
// Connecting, testing, settings, disconnecting (SPC1, SPC9, SPC10)

/** Checks the credentials with the platform, then stores them encrypted (SPC1). */
export async function connectStore(
  organisation: OrganisationRecord,
  actor: Actor,
  body: Record<string, unknown>,
  options: { webhookOrigin: string | null; now?: Date },
): Promise<SalesPlatformConnection> {
  requireSecrets();
  const platform = requireOneOf(body.platform ?? "shopify", "platform", SALES_PLATFORMS);
  const connector = connectorFor(platform);
  const input = connector.parseConnectInput(body);
  // WooCommerce has no customer or product sync: customers are matched by email and lines by SKU.
  const syncCustomers = connector.syncsRecords && (optionalBoolean(body.syncCustomers, "syncCustomers") ?? true);
  const syncProducts = connector.syncsRecords && (optionalBoolean(body.syncProducts, "syncProducts") ?? true);
  // (SSD1): "I keep stock in Shopify". Untick for made to order; tracked products then come in as non-stock.
  const stockItems = optionalBoolean(body.stockItems, "stockItems") ?? true;
  //: only customers who have ordered, unless "all" is chosen.
  const customerScope: CustomerScope = body.customerScope === undefined ? "buyers" : requireOneOf(body.customerScope, "customerScope", CUSTOMER_SCOPES);
  const now = options.now ?? new Date();

  // 1. A short read: is this store already connected? (No call to the store if so.)
  await withOrganisationTransaction(organisation, actor, (tx) => assertNotConnected(tx, platform, input.storeDomain));

  // 2. The store, with no transaction open.
  const context: ConnectorContext = { storeDomain: input.storeDomain, credentials: input.credentials, cachedToken: null, now };
  let token: AccessToken;
  let store: Awaited<ReturnType<SalesPlatformConnector["checkStore"]>>;
  try {
    token = (await connector.accessToken(context)).token;
    store = await connector.checkStore(context, token);
  } catch (error) {
    throw refusedAsValidation(error, platform);
  }

  // 3. Save it.
  const webhookKey = randomBytes(32).toString("base64url");
  const [tokenCiphertext, tokenExpiresAt] = tokenColumns(token);
  const row = await withOrganisationTransaction(organisation, actor, async (tx) => {
    await assertNotConnected(tx, platform, input.storeDomain);
    let inserted;
    try {
      inserted = await tx.query<ConnectionRow>(
        `insert into sales_platform_connections (platform, store_domain, store_name, store_currency, prices_include_tax, auth_method,
                                                 credentials_ciphertext, access_token_ciphertext, access_token_expires_at, webhook_key,
                                                 sync_customers, sync_products, connected_by_email, granted_scopes, customer_scope, stock_items)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
         returning ${COLUMNS}`,
        [
          platform,
          input.storeDomain,
          store.storeName.slice(0, 255),
          store.currency,
          store.pricesIncludeTax,
          input.authMethod,
          encryptSecret(JSON.stringify(input.credentials)),
          tokenCiphertext,
          tokenExpiresAt,
          webhookKey,
          syncCustomers,
          syncProducts,
          actor.email,
          store.scopes,
          customerScope,
          stockItems,
        ],
      );
    } catch (error) {
      if ((error as { code?: string }).code === "23505") throw new ConflictError(`${input.storeDomain} is already connected.`);
      throw error;
    }
    const saved = inserted.rows[0];
    await writeLog(tx, saved.id, {
      source: "connection",
      action: "connected",
      message: `Connected ${store.storeName} (${input.storeDomain}). Its prices are in ${store.currency} and ${store.pricesIncludeTax ? "include" : "exclude"} tax. Syncing customers: ${syncCustomers ? (customerScope === "buyers" ? "only those who have ordered" : "all") : "off"}; products: ${syncProducts ? (stockItems ? "on" : "on, as non-stock") : "off"}.`,
    });
    await writeAuditEvent(tx, {
      eventType: "sales_platform.connected",
      entityType: "sales_platform_connection",
      entityId: saved.id,
      details: { platform, storeDomain: input.storeDomain, authMethod: input.authMethod, syncCustomers, customerScope, syncProducts, stockItems },
    });
    return saved;
  });

  // 4. Webhooks (network again, nothing open).
  await setUpWebhooks(organisation, actor, row, context, token, options.webhookOrigin, store.scopes);
  return withOrganisationTransaction(organisation, actor, async (tx) => toConnection(await readConnection(tx, row.id)));
}

/**
 * Checks the stored credentials still work and refreshes the store's name,
 * currency and tax setting. Sets up webhooks if they aren't yet and the
 * server now has a public https address.
 */
export async function testConnection(
  organisation: OrganisationRecord,
  actor: Actor,
  connectionIdInput: unknown,
  options: { webhookOrigin?: string | null; now?: Date } = {},
): Promise<{ ok: boolean; storeName: string | null; message: string; connection: SalesPlatformConnection }> {
  requireSecrets();
  const now = options.now ?? new Date();
  const row = await withOrganisationTransaction(organisation, actor, async (tx) => {
    const found = await readConnection(tx, connectionIdInput);
    assertConnected(found);
    return found;
  });
  const connector = connectorFor(row.platform);
  const context = contextFor(row, now);
  let token: AccessToken | null = null;
  let store: Awaited<ReturnType<SalesPlatformConnector["checkStore"]>> | null = null;
  let failure: string | null = null;
  try {
    token = (await connector.accessToken(context)).token;
    store = await connector.checkStore(context, token);
  } catch (error) {
    if (!(error instanceof HttpError)) throw error;
    failure = error.message;
  }
  const message = store
    ? `The connection works: ${store.storeName}, prices in ${store.currency} ${store.pricesIncludeTax ? "including" : "excluding"} tax.`
    : `The connection test failed: ${failure}`;
  await withOrganisationTransaction(organisation, actor, async (tx) => {
    const current = await readConnection(tx, row.id, { lock: true });
    assertConnected(current);
    if (store && token) {
      const [tokenCiphertext, tokenExpiresAt] = tokenColumns(token);
      await tx.query(
        `update sales_platform_connections
            set store_name = $2, store_currency = $3, prices_include_tax = $4,
                access_token_ciphertext = $5, access_token_expires_at = $6, granted_scopes = $7, updated_at = now()
          where id = $1`,
        [row.id, store.storeName.slice(0, 255), store.currency, store.pricesIncludeTax, tokenCiphertext, tokenExpiresAt, store.scopes],
      );
    }
    await writeLog(tx, row.id, { source: "connection", action: "tested", message });
  });
  if (store && token && row.webhook_subscription_ids.length === 0 && options.webhookOrigin !== undefined) {
    await setUpWebhooks(organisation, actor, row, context, token, options.webhookOrigin, store.scopes);
  }
  const connection = await withOrganisationTransaction(organisation, actor, async (tx) => toConnection(await readConnection(tx, row.id)));
  return { ok: store !== null, storeName: store?.storeName ?? null, message, connection };
}

/**
 * Reconnect: new credentials for the same store on the same
 * connection, after the store stopped accepting the old ones (a 401 or
 * 403). Checked with the store first (no transaction open), then saved
 * encrypted; the failures are cleared and the connection is active again,
 * so the next sync carries on from where the last good one stopped. The
 * store's address can't change here: a different store is a new
 * connection. Nothing is posted.
 */
export async function reconnectStore(
  organisation: OrganisationRecord,
  actor: Actor,
  connectionIdInput: unknown,
  body: Record<string, unknown>,
  options: { webhookOrigin?: string | null; now?: Date } = {},
): Promise<SalesPlatformConnection> {
  requireSecrets();
  const now = options.now ?? new Date();
  const row = await withOrganisationTransaction(organisation, actor, async (tx) => {
    const found = await readConnection(tx, connectionIdInput);
    assertConnected(found);
    return found;
  });
  const connector = connectorFor(row.platform);
  const input = connector.parseConnectInput({ ...body, platform: row.platform, storeDomain: row.store_domain });
  const context: ConnectorContext = { storeDomain: row.store_domain, credentials: input.credentials, cachedToken: null, now };
  let token: AccessToken;
  let store: Awaited<ReturnType<SalesPlatformConnector["checkStore"]>>;
  try {
    token = (await connector.accessToken(context)).token;
    store = await connector.checkStore(context, token);
  } catch (error) {
    throw refusedAsValidation(error, row.platform);
  }
  const [tokenCiphertext, tokenExpiresAt] = tokenColumns(token);
  await withOrganisationTransaction(organisation, actor, async (tx) => {
    const current = await readConnection(tx, row.id, { lock: true });
    assertConnected(current);
    await tx.query(
      `update sales_platform_connections
          set auth_method = $2, credentials_ciphertext = $3, access_token_ciphertext = $4, access_token_expires_at = $5,
              store_name = $6, store_currency = $7, prices_include_tax = $8, granted_scopes = $9,
              status = 'active', failures = 0, last_error = null, updated_at = now()
        where id = $1`,
      [
        row.id,
        input.authMethod,
        encryptSecret(JSON.stringify(input.credentials)),
        tokenCiphertext,
        tokenExpiresAt,
        store.storeName.slice(0, 255),
        store.currency,
        store.pricesIncludeTax,
        store.scopes,
      ],
    );
    await writeLog(tx, row.id, {
      source: "connection",
      action: "connected",
      message: `Reconnected ${store.storeName} (${row.store_domain}) with new credentials. The next sync carries on from where the last one that worked stopped.`,
    });
    await writeAuditEvent(tx, {
      eventType: "sales_platform.reconnected",
      entityType: "sales_platform_connection",
      entityId: row.id,
      details: { platform: row.platform, storeDomain: row.store_domain, authMethod: input.authMethod },
    });
  });
  if (row.webhook_subscription_ids.length === 0 && options.webhookOrigin !== undefined) {
    await setUpWebhooks(organisation, actor, row, context, token, options.webhookOrigin, store.scopes);
  }
  return withOrganisationTransaction(organisation, actor, async (tx) => toConnection(await readConnection(tx, row.id)));
}

type AccountChoice = { id: string; code: string; name: string };

/** An account chosen in the posting settings, checked for what it's used for. */
async function chooseAccount(
  tx: OrgTx,
  input: unknown,
  field: string,
  what: string,
  allowed: (row: { account_class: string; account_type: string; currency_code: string | null }) => string | null,
): Promise<AccountChoice | null> {
  if (input === null || input === "") return null;
  const code = parseAccountCodeInput(input, field);
  const found = await tx.query<{ id: string; code: string; name: string; account_class: string; account_type: string; currency_code: string | null; is_active: boolean }>(
    "select id, code, name, account_class, account_type, currency_code, is_active from accounts where lower(code) = lower($1)",
    [code],
  );
  const row = found.rows[0];
  if (!row) throw new ValidationError(`There's no account ${code} for the ${what}.`);
  if (!row.is_active) throw new ValidationError(`Account ${row.code} (${row.name}) is archived, so it can't be the ${what}.`);
  const problem = allowed(row);
  if (problem) throw new ValidationError(`Account ${row.code} (${row.name}) can't be the ${what}: ${problem}`);
  return { id: row.id, code: row.code, name: row.name };
}

const bankInBase = (baseCurrency: string) => (row: { account_type: string; currency_code: string | null }) =>
  row.account_type !== "bank"
    ? "it isn't a bank account."
    : row.currency_code && row.currency_code !== baseCurrency
      ? `it's in ${row.currency_code}, and orders come in ${baseCurrency}.`
      : null;

type TaxCodeChoice = { id: string; code: string; rate: string; category: string };

async function chooseTaxCode(tx: OrgTx, input: unknown, field: string): Promise<TaxCodeChoice | null> {
  const code = optionalString(input, field, { maxLength: 20 });
  if (code === null) return null;
  const found = await tx.query<TaxCodeChoice & { is_active: boolean; available_on: string }>(
    "select id, code, rate::text as rate, category, is_active, available_on from tax_codes where code = upper($1)",
    [code],
  );
  const row = found.rows[0];
  if (!row) throw new ValidationError(`There's no tax code ${code.toUpperCase()}.`);
  if (!row.is_active) throw new ValidationError(`Tax code ${row.code} is archived.`);
  if (row.available_on === "purchases") throw new ValidationError(`Tax code ${row.code} is for purchases only, so it can't be used on sales.`);
  return row;
}

/** SPC50: up to 5 words or phrases, each 3-60 characters, kept as typed (matched ignoring case). */
function parsePayoutBankWords(input: unknown): string[] {
  const list = requireArray(input, "payoutBankWords");
  if (list.length > 5) throw new ValidationError("Give at most 5 words or phrases that mean a payout.");
  const words: string[] = [];
  for (const entry of list) {
    const word = requireString(entry, "payoutBankWords").trim().replace(/\s+/g, " ");
    if (word.length < 3 || word.length > 60) throw new ValidationError("Each word or phrase that means a payout must be 3 to 60 characters.");
    if (!words.some((seen) => seen.toLowerCase() === word.toLowerCase())) words.push(word);
  }
  return words;
}

/** Shopify's rate typed as a percentage ("15") -> the fraction stored ("0.15"). */
function parsePercent(input: unknown, field: string): string {
  const percent = dec(parseDecimalInput(input, field, { maxScale: 4 }));
  if (!isPositive(percent) || cmp(percent, dec("100")) >= 0) throw new ValidationError(`${field} must be more than 0 and less than 100 (a percentage).`);
  return toPlainString(divideTruncated(percent, dec("100"), 6));
}

/**
 * What to sync, and the posting settings (admins; SPC11-SPC23 setup,
 * SPC21): the switch, the start date, the accounts, and which Tohyee tax
 * code each Shopify tax rate is. `newClearingAccount` ({ code, name }) adds
 * a bank account to use as the clearing account. Turning posting on needs
 * every account, a start date and read_orders granted to the app.
 */
export async function updateConnectionSettings(tx: OrgTx, connectionIdInput: unknown, body: Record<string, unknown>): Promise<SalesPlatformConnection> {
  const row = await readConnection(tx, connectionIdInput, { lock: true });
  assertConnected(row);
  const syncCustomers = optionalBoolean(body.syncCustomers, "syncCustomers") ?? row.sync_customers;
  const syncProducts = optionalBoolean(body.syncProducts, "syncProducts") ?? row.sync_products;
  const customerScope: CustomerScope = body.customerScope === undefined ? row.customer_scope : requireOneOf(body.customerScope, "customerScope", CUSTOMER_SCOPES);
  const postToAccounts = optionalBoolean(body.postToAccounts, "postToAccounts") ?? row.post_to_accounts;
  // SSD1: a made-to-order shop says no, and its products come in as non-stock even when Shopify tracks them.
  const stockItems = optionalBoolean(body.stockItems, "stockItems") ?? row.stock_items;
  const startDate = body.startDate === undefined ? row.start_date : parseOptionalIsoDate(body.startDate, "startDate");
  const payoutBankWords = body.payoutBankWords === undefined ? row.payout_bank_words : parsePayoutBankWords(body.payoutBankWords);
  const shop = label(row.platform);
  const changes: string[] = [];

  let clearing: AccountChoice | null | undefined;
  if (body.newClearingAccount !== undefined && body.newClearingAccount !== null) {
    if (body.clearingAccountCode !== undefined) throw new ValidationError("Choose a clearing account or add one, not both.");
    const fresh = asRecord(body.newClearingAccount, "newClearingAccount");
    const account = await createBankAccount(tx, { code: fresh.code, name: fresh.name ?? `${shop} clearing`, accountType: "bank" });
    clearing = { id: account.id, code: account.code, name: account.name };
    changes.push(`added bank account ${account.code} (${account.name})`);
  } else if (body.clearingAccountCode !== undefined) {
    clearing = await chooseAccount(tx, body.clearingAccountCode, "clearingAccountCode", "clearing account", bankInBase(tx.baseCurrency));
  }
  const payout =
    body.payoutAccountCode === undefined
      ? undefined
      : await chooseAccount(tx, body.payoutAccountCode, "payoutAccountCode", "account payouts arrive in", bankInBase(tx.baseCurrency));
  const fees =
    body.feesAccountCode === undefined
      ? undefined
      : await chooseAccount(tx, body.feesAccountCode, "feesAccountCode", "fees account", (a) => (a.account_class === "expense" ? null : "it isn't an expense account."));
  const revenue = (a: { account_class: string }) => (a.account_class === "revenue" ? null : "it isn't a revenue account.");
  const sales = body.salesAccountCode === undefined ? undefined : await chooseAccount(tx, body.salesAccountCode, "salesAccountCode", "sales account", revenue);
  const shipping =
    body.shippingAccountCode === undefined ? undefined : await chooseAccount(tx, body.shippingAccountCode, "shippingAccountCode", "shipping account", revenue);
  // Chargebacks and reserves (SPC25-SPC31): only needed once a payout has one.
  const chargebacks =
    body.chargebacksAccountCode === undefined
      ? undefined
      : await chooseAccount(tx, body.chargebacksAccountCode, "chargebacksAccountCode", "chargebacks account", (a) =>
          a.account_class === "expense" ? null : "it isn't an expense account.",
        );
  const reserve =
    body.reserveAccountCode === undefined ? undefined : await chooseAccount(tx, body.reserveAccountCode, "reserveAccountCode", "reserve account", bankInBase(tx.baseCurrency));

  // Sales when sent (SWS1-SWS9): Income in advance, a current liability; null turns it off. Shopify only.
  let whenSent: AccountChoice | null | undefined;
  const liability = (a: { account_class: string; account_type: string }) =>
    a.account_class === "liability" && a.account_type !== "bank" ? null : "it isn't a liability account (Income in advance is one).";
  if (body.newSalesWhenSentAccount !== undefined && body.newSalesWhenSentAccount !== null) {
    if (body.salesWhenSentAccountCode !== undefined) throw new ValidationError("Choose an Income in advance account or add one, not both.");
    const fresh = asRecord(body.newSalesWhenSentAccount, "newSalesWhenSentAccount");
    const account = await createAccount(tx, {
      code: fresh.code,
      name: fresh.name ?? "Income in advance",
      accountType: "current_liability",
    });
    whenSent = { id: account.id, code: account.code, name: account.name };
    changes.push(`added account ${account.code} (${account.name})`);
  } else if (body.salesWhenSentAccountCode !== undefined) {
    whenSent = await chooseAccount(tx, body.salesWhenSentAccountCode, "salesWhenSentAccountCode", "Income in advance account", liability);
  }
  if (whenSent && row.platform !== "shopify") throw new ValidationError(`Sales when sent is for Shopify only for now; ${shop} orders count when they're paid.`);

  // Gift cards (GC1-GC5): sold into a liability, redeemed out of it. Null refuses gift cards as before. Shopify only.
  let giftCards: AccountChoice | null | undefined;
  if (body.newGiftCardAccount !== undefined && body.newGiftCardAccount !== null) {
    if (body.giftCardAccountCode !== undefined) throw new ValidationError("Choose a gift card account or add one, not both.");
    const fresh = asRecord(body.newGiftCardAccount, "newGiftCardAccount");
    const account = await createAccount(tx, { code: fresh.code, name: fresh.name ?? "Gift cards", accountType: "current_liability" });
    giftCards = { id: account.id, code: account.code, name: account.name };
    changes.push(`added account ${account.code} (${account.name})`);
  } else if (body.giftCardAccountCode !== undefined) {
    giftCards = await chooseAccount(tx, body.giftCardAccountCode, "giftCardAccountCode", "gift card account", (a) =>
      a.account_class === "liability" && a.account_type !== "bank" ? null : "it isn't a liability account (gift cards sold are owed to whoever holds them).",
    );
  }
  if (giftCards && row.platform !== "shopify") throw new ValidationError(`Gift cards are for Shopify only for now.`);
  // GC6: the store's products sold as gift cards that Shopify doesn't mark as gift cards (a voucher app's, say).
  let giftCardItemIds: string[] | undefined;
  if (body.giftCardItemCodes !== undefined) {
    if (row.platform !== "shopify") throw new ValidationError("Gift cards are for Shopify only for now.");
    const typed = [...new Set(requireArray(body.giftCardItemCodes, "giftCardItemCodes", 200).map((code, index) => requireString(code, `giftCardItemCodes[${index}]`).trim()))];
    const codes = typed.map((code) => code.toLowerCase());
    const found = await tx.query<{ id: string; code: string }>(
      `select distinct i.id::text, i.code from sales_platform_mappings m join items i on i.id = m.item_id
        where m.connection_id = $1 and m.record_kind = 'product_variant' and lower(i.code) = any($2::text[])`,
      [row.id, codes],
    );
    const missing = typed.filter((code) => !found.rows.some((item) => item.code.toLowerCase() === code.toLowerCase()));
    if (missing.length > 0) throw new ValidationError(`${missing.join(", ")} ${missing.length === 1 ? "isn't an item" : "aren't items"} from this store.`);
    giftCardItemIds = found.rows.map((item) => item.id);
  }

  let untaxed: TaxCodeChoice | null | undefined;
  if (body.untaxedTaxCode !== undefined) {
    untaxed = await chooseTaxCode(tx, body.untaxedTaxCode, "untaxedTaxCode");
    // Zero-rated or exempt (no GST on them), or the standard GST code (SPC52: GST is in their price).
    const noGst = untaxed !== null && (untaxed.category === "zero_rated" || untaxed.category === "exempt") && !isPositive(dec(untaxed.rate));
    const inPrice = untaxed !== null && untaxed.category === "standard" && isPositive(dec(untaxed.rate));
    if (untaxed && !noGst && !inPrice) {
      throw new ValidationError(`Tax code ${untaxed.code} isn't zero-rated, exempt or the standard GST code, so it can't be the code for untaxed sales.`);
    }
  }

  let taxCodes: Array<{ rate: string; code: TaxCodeChoice }> | undefined;
  if (body.taxCodes !== undefined) {
    taxCodes = [];
    for (const [index, raw] of requireArray(body.taxCodes, "taxCodes", 20).entries()) {
      const entry = asRecord(raw, `Tax rate ${index + 1}`);
      const rate = parsePercent(entry.rate, `Tax rate ${index + 1}`);
      const code = await chooseTaxCode(tx, entry.taxCode, `Tax rate ${index + 1} taxCode`);
      if (!code) throw new ValidationError(`Choose a tax code for tax rate ${index + 1}.`);
      if (cmp(dec(code.rate), dec(rate)) !== 0) {
        throw new ValidationError(
          `Tax code ${code.code} is ${toPlainString(mul(dec(code.rate), dec("100")))}%, so it can't be ${shop}'s ${toPlainString(mul(dec(rate), dec("100")))}% tax.`,
        );
      }
      if (taxCodes.some((other) => cmp(dec(other.rate), dec(rate)) === 0)) throw new ValidationError(`${toPlainString(mul(dec(rate), dec("100")))}% is listed twice.`);
      taxCodes.push({ rate, code });
    }
  }

  // WooCommerce's payment methods (WC2): each method's bank account, or left owing; only methods already seen are listed.
  let paymentMethods: Array<{ method: string; account: AccountChoice | null; leftOwing: boolean }> | undefined;
  if (body.paymentMethods !== undefined) {
    // Shopify's payment gateways (SPC42-SPC46) use the same list, keyed by the gateway.
    if (!connectorFor(row.platform).usesPaymentMethods && row.platform !== "shopify") {
      throw new ValidationError(`${shop} orders' money goes through the clearing account, so there are no payment methods to choose.`);
    }
    paymentMethods = [];
    for (const [index, raw] of requireArray(body.paymentMethods, "paymentMethods", 50).entries()) {
      const entry = asRecord(raw, `Payment method ${index + 1}`);
      const method = requireString(entry.method, `Payment method ${index + 1}`, { maxLength: 100 });
      if (!row.payment_methods.some((known) => known.method === method)) throw new ValidationError(`${shop} hasn't sent an order paid by ${method} yet.`);
      const leftOwing = optionalBoolean(entry.leftOwing, `Payment method ${method} leftOwing`) ?? false;
      const account =
        entry.accountCode === undefined || entry.accountCode === null || entry.accountCode === ""
          ? null
          : await chooseAccount(tx, entry.accountCode, `paymentMethods[${index}].accountCode`, `account for ${method} payments`, bankInBase(tx.baseCurrency));
      if (leftOwing && account) throw new ValidationError(`${method} payments can go into an account or be left owing, not both.`);
      if (row.platform === "shopify" && method === SHOPIFY_PAYMENTS_GATEWAY && (account || leftOwing)) {
        throw new ValidationError("Shopify Payments money always goes into the clearing account, which its payouts clear.");
      }
      if (row.platform === "shopify" && account) {
        const clearingNow = clearing === undefined ? row.clearing_account_id : (clearing?.id ?? null);
        if (account.id === clearingNow) {
          throw new ValidationError(`${method} payments can't go into the Shopify clearing account: only Shopify Payments payouts clear it. Choose ${method}'s own clearing account.`);
        }
      }
      paymentMethods.push({ method, account, leftOwing });
    }
  }

  // Guest checkouts' contact: an active customer, or null to refuse guest checkouts.
  let guest: { id: string; name: string } | null | undefined;
  if (body.guestContactId !== undefined) {
    if (body.guestContactId === null || body.guestContactId === "") guest = null;
    else {
      const found = await tx.query<{ id: string; name: string; is_customer: boolean; is_archived: boolean }>(
        "select id::text, name, is_customer, is_archived from contacts where id::text = $1",
        [String(body.guestContactId)],
      );
      const contact = found.rows[0];
      if (!contact) throw new ValidationError("That contact for guest checkouts wasn't found.");
      if (contact.is_archived || !contact.is_customer) throw new ValidationError(`${contact.name} isn't an active customer, so guest checkouts can't go to it.`);
      guest = { id: contact.id, name: contact.name };
    }
  }

  const pick = <T,>(chosen: T | null | undefined, current: string | null) => (chosen === undefined ? current : chosen === null ? null : chosen);
  const next = {
    clearing: pick(clearing?.id ?? clearing, row.clearing_account_id),
    payout: pick(payout?.id ?? payout, row.payout_account_id),
    fees: pick(fees?.id ?? fees, row.fees_account_id),
    sales: pick(sales?.id ?? sales, row.sales_account_id),
    shipping: pick(shipping?.id ?? shipping, row.shipping_account_id),
    chargebacks: pick(chargebacks?.id ?? chargebacks, row.chargebacks_account_id),
    reserve: pick(reserve?.id ?? reserve, row.reserve_account_id),
    whenSent: pick(whenSent?.id ?? whenSent, row.sales_when_sent_account_id),
    giftCards: pick(giftCards?.id ?? giftCards, row.gift_card_account_id),
    untaxed: pick(untaxed?.id ?? untaxed, row.untaxed_tax_code_id),
    guest: pick(guest?.id ?? guest, row.guest_contact_id),
  };
  if (next.giftCards !== null && next.giftCards === next.whenSent) {
    throw new ValidationError("Use a different account for gift cards than for Income in advance, so each can be checked against Shopify.");
  }
  if (next.clearing !== null && next.clearing === next.payout) {
    throw new ValidationError("The clearing account and the account payouts arrive in must be different accounts.");
  }
  if (next.reserve !== null && (next.reserve === next.clearing || next.reserve === next.payout)) {
    throw new ValidationError("The reserve account must be different from the clearing account and the account payouts arrive in.");
  }
  if (postToAccounts) {
    // WooCommerce has no payouts, so no clearing, payout or fees account (WC2).
    const payouts = connectorFor(row.platform).hasPayouts;
    const missing = [
      ...(payouts
        ? [
            [next.clearing, "a clearing account"],
            [next.payout, "the account payouts arrive in"],
            [next.fees, "a fees account"],
          ]
        : []),
      [next.sales, "a sales account"],
      [next.shipping, "a shipping account"],
      [startDate, "a start date"],
    ]
      .filter(([value]) => value === null)
      .map(([, text]) => text);
    if (missing.length > 0) throw new ValidationError(`Posting to the accounts needs ${missing.join(", ")}.`);
    if (!row.granted_scopes.includes(ORDER_SCOPE)) {
      throw new ValidationError(
        `${shop} hasn't given the app the ${ORDER_SCOPE} scope, so orders can't be read. Add it to the app's access scopes in ${shop}, then test the connection and try again.`,
      );
    }
    //  (GSR6): only a confirmed registration covering the start date on needs GST codes; unconfirmed orders wait instead.
    if (storeGstSetup(await getGstRegistration(tx), startDate!, todayIsoDate()) === "registered" && next.untaxed === null) {
      throw new ValidationError("The organisation is GST registered, so posting needs a tax code for untaxed sales (zero-rated or exempt, or the GST code when GST is in their price).");
    }
  }

  if (syncCustomers !== row.sync_customers || syncProducts !== row.sync_products) {
    changes.push(`syncing customers: ${syncCustomers ? "on" : "off"}; products: ${syncProducts ? "on" : "off"}`);
  }
  if (customerScope !== row.customer_scope) {
    //: contacts already brought in stay, whichever is chosen.
    changes.push(customerScope === "buyers" ? "customers: only those who have ordered (contacts already brought in stay)" : "customers: all of the store's customers");
    // Switching to all customers reads them all again: customers who haven't ordered were passed over until now.
    await tx.query(
      `update sales_platform_connections
          set customer_scope = $2, customers_synced_until = case when $2 = 'all' then null else customers_synced_until end
        where id = $1`,
      [row.id, customerScope],
    );
  }
  if (postToAccounts !== row.post_to_accounts) changes.push(`posting to the accounts: ${postToAccounts ? "on" : "off"}`);
  if (stockItems !== row.stock_items) {
    changes.push(`stock items for tracked products: ${stockItems ? "yes" : "no"}`);
    await tx.query("update sales_platform_connections set stock_items = $2 where id = $1", [row.id, stockItems]);
  }
  if (startDate !== row.start_date) changes.push(`start date: ${startDate ?? "none"}`);
  if (payoutBankWords.join("\n") !== row.payout_bank_words.join("\n")) {
    // SPC50: words on a bank line that mean this store's payout, besides the platform's name.
    changes.push(`words that mean a payout on the bank line: ${payoutBankWords.length ? payoutBankWords.map((word) => `"${word}"`).join(", ") : "none"}`);
    await tx.query("update sales_platform_connections set payout_bank_words = $2 where id = $1", [row.id, payoutBankWords]);
  }
  const named = (choice: AccountChoice | null | undefined, current: string | null, text: string) => {
    if (choice !== undefined && (choice?.id ?? null) !== current) changes.push(`${text}: ${choice ? `${choice.code} ${choice.name}` : "none"}`);
  };
  named(clearing, row.clearing_account_id, "clearing account");
  named(payout, row.payout_account_id, "payouts into");
  named(fees, row.fees_account_id, "fees account");
  named(sales, row.sales_account_id, "sales account");
  named(shipping, row.shipping_account_id, "shipping account");
  named(chargebacks, row.chargebacks_account_id, "chargebacks account");
  named(reserve, row.reserve_account_id, "reserve account");
  if (whenSent !== undefined && (whenSent?.id ?? null) !== row.sales_when_sent_account_id) {
    changes.push(whenSent ? `sales when sent: on, held in ${whenSent.code} ${whenSent.name} (orders brought in from now)` : "sales when sent: off (orders already held count when sent)");
  }
  if (giftCardItemIds !== undefined) {
    const before = row.gift_card_items.map((item) => item.id).sort();
    const after = [...giftCardItemIds].sort();
    if (before.join(",") !== after.join(",")) {
      await tx.query("delete from sales_platform_gift_card_items where connection_id = $1 and not (item_id = any($2::bigint[]))", [row.id, after]);
      for (const id of after) {
        await tx.query(
          "insert into sales_platform_gift_card_items (connection_id, item_id, created_by_email) values ($1, $2, $3) on conflict do nothing",
          [row.id, id, tx.actor.email],
        );
      }
      changes.push(`products sold as gift cards: ${after.length === 0 ? "none" : after.length}`);
    }
  }
  if (giftCards !== undefined && (giftCards?.id ?? null) !== row.gift_card_account_id) {
    changes.push(giftCards ? `gift cards: sold into ${giftCards.code} ${giftCards.name}, redeemed out of it` : "gift cards: refused");
  }
  if (untaxed !== undefined && (untaxed?.id ?? null) !== row.untaxed_tax_code_id) changes.push(`untaxed sales: ${untaxed?.code ?? "none"}`);
  if (guest !== undefined && (guest?.id ?? null) !== row.guest_contact_id) changes.push(`guest checkouts: ${guest ? `to ${guest.name}` : "refused"}`);
  if (paymentMethods !== undefined) {
    for (const entry of paymentMethods) {
      const current = row.payment_methods.find((known) => known.method === entry.method)!;
      const now = entry.leftOwing ? "left owing" : entry.account ? `into ${entry.account.code} ${entry.account.name}` : "not chosen";
      const was = current.leftOwing ? "left owing" : current.accountCode ? `into ${current.accountCode}` : "not chosen";
      if ((entry.account?.code ?? null) === current.accountCode && entry.leftOwing === current.leftOwing) continue;
      changes.push(`${entry.method} payments: ${now} (was ${was})`);
      await tx.query(
        "update sales_platform_payment_methods set account_id = $3, left_owing = $4, updated_at = now() where connection_id = $1 and method = $2",
        [row.id, entry.method, entry.account?.id ?? null, entry.leftOwing],
      );
    }
  }
  if (taxCodes !== undefined) {
    const before = row.tax_codes.map((entry) => `${toPlainString(dec(entry.rate))}=${entry.taxCode}`).join(",");
    const after = [...taxCodes].sort((a, b) => cmp(dec(a.rate), dec(b.rate))).map((entry) => `${toPlainString(dec(entry.rate))}=${entry.code.code}`).join(",");
    if (before !== after) {
      changes.push(
        `${shop} tax rates: ${taxCodes.length === 0 ? "none" : taxCodes.map((entry) => `${toPlainString(mul(dec(entry.rate), dec("100")))}% → ${entry.code.code}`).join(", ")}`,
      );
      await tx.query("delete from sales_platform_tax_codes where connection_id = $1", [row.id]);
      for (const entry of taxCodes) {
        await tx.query("insert into sales_platform_tax_codes (connection_id, rate, tax_code_id) values ($1, $2::numeric, $3)", [row.id, entry.rate, entry.code.id]);
      }
    }
  }
  {
    // SPC53: orders refused for a setting that was missing (no tax code for untaxed sales, a tax rate not
    // matched, no contact for guest checkouts) are tried again at the next sync whenever the settings are
    // saved. One that's still refused gives its retry place up again, so nothing loops.
    const retried = await tx.query(
      `insert into sales_platform_documents (platform, store_domain, record_kind, external_id, connection_id, state, retry)
       select $2, $3, 'order', l.external_id, $1, 'open', true
         from (select distinct on (external_id) external_id, action, message from sales_platform_sync_log
                where connection_id = $1 and record_kind = 'order' and external_id is not null order by external_id, id desc) l
        where l.action = 'failed' and l.message ilike '%connection''s settings%'
       on conflict (platform, store_domain, record_kind, external_id) do update set retry = true, updated_at = now()
        where sales_platform_documents.state = 'open'`,
      [row.id, row.platform, row.store_domain],
    );
    if ((retried.rowCount ?? 0) > 0) changes.push(`${retried.rowCount} order${retried.rowCount === 1 ? "" : "s"} refused for a missing setting tried again at the next sync`);
  }
  if (changes.length === 0) return toConnection(row);
  await tx.query(
    `update sales_platform_connections
        set sync_customers = $2, sync_products = $3, post_to_accounts = $4, start_date = $5, clearing_account_id = $6, payout_account_id = $7,
            fees_account_id = $8, sales_account_id = $9, shipping_account_id = $10, untaxed_tax_code_id = $11, guest_contact_id = $12::bigint,
            chargebacks_account_id = $13, reserve_account_id = $14, sales_when_sent_account_id = $15, gift_card_account_id = $16, updated_at = now()
      where id = $1`,
    [
      row.id,
      syncCustomers,
      syncProducts,
      postToAccounts,
      startDate,
      next.clearing,
      next.payout,
      next.fees,
      next.sales,
      next.shipping,
      next.untaxed,
      next.guest,
      next.chargebacks,
      next.reserve,
      next.whenSent,
      next.giftCards,
    ],
  );
  if (startDate !== null && row.start_date !== null && startDate < row.start_date) {
    // SPF7: the start date moved back: payouts are read again from the new start date as well as orders
    // (a payout already posted is skipped by its record). A full read under way starts again.
    await tx.query("update sales_platform_connections set payouts_synced_until = null, full_read_after = null, full_read_from = null where id = $1", [row.id]);
  }
  if (next.giftCards !== null && next.giftCards !== row.gift_card_account_id) {
    // GC5: orders refused for a gift card are tried again at the next sync, now there's somewhere to hold it.
    const retried = await tx.query(
      `insert into sales_platform_documents (platform, store_domain, record_kind, external_id, connection_id, state, retry)
       select $2, $3, 'order', l.external_id, $1, 'open', true
         from (select distinct on (external_id) external_id, action, message from sales_platform_sync_log
                where connection_id = $1 and record_kind = 'order' and external_id is not null order by external_id, id desc) l
        where l.action = 'failed' and l.message ilike '%gift card%'
       on conflict (platform, store_domain, record_kind, external_id) do update set retry = true, updated_at = now()
        where sales_platform_documents.state = 'open'`,
      [row.id, row.platform, row.store_domain],
    );
    if ((retried.rowCount ?? 0) > 0) changes.push(`${retried.rowCount} order${retried.rowCount === 1 ? "" : "s"} refused for a gift card tried again at the next sync`);
  }
  const message = changes.join("; ");
  await writeLog(tx, row.id, { source: "connection", action: "settings", message: `${message.charAt(0).toUpperCase()}${message.slice(1)}.` });
  await writeAuditEvent(tx, {
    eventType: "sales_platform.settings_changed",
    entityType: "sales_platform_connection",
    entityId: row.id,
    details: { changes, syncCustomers, customerScope, syncProducts, postToAccounts, startDate },
  });
  return toConnection(await readConnection(tx, row.id));
}

/**
 * Disconnects a store (SPC9): asks the platform to stop sending webhooks
 * (best effort), then removes the credentials and the links to the
 * platform's records. Contacts, items and the sync log are kept.
 */
export async function disconnectStore(organisation: OrganisationRecord, actor: Actor, connectionIdInput: unknown): Promise<SalesPlatformConnection> {
  const row = await withOrganisationTransaction(organisation, actor, async (tx) => {
    const found = await readConnection(tx, connectionIdInput);
    assertConnected(found);
    return found;
  });
  let webhookProblem: string | null = null;
  if (row.webhook_subscription_ids.length > 0) {
    try {
      if (!secretsAvailable()) throw new Error("TOHYEE_SECRET_KEY isn't set");
      const connector = connectorFor(row.platform);
      const context = contextFor(row, new Date());
      const { token } = await connector.accessToken(context);
      await connector.removeWebhooks(context, token, row.webhook_subscription_ids);
    } catch (error) {
      webhookProblem = error instanceof Error ? error.message : String(error);
    }
  }
  return withOrganisationTransaction(organisation, actor, async (tx) => {
    const current = await readConnection(tx, row.id, { lock: true });
    assertConnected(current);
    const removed = await tx.query("delete from sales_platform_mappings where connection_id = $1", [row.id]);
    await tx.query("delete from sales_platform_customer_matches where connection_id = $1", [row.id]);
    // Shopify's stock was a picture of a store that's no longer connected; the rest is history and stays.
    await tx.query("delete from sales_platform_stock_levels where connection_id = $1", [row.id]);
    await tx.query("delete from sales_platform_locations where connection_id = $1", [row.id]);
    const updated = await tx.query<ConnectionRow>(
      `update sales_platform_connections
          set status = 'disconnected', credentials_ciphertext = null, access_token_ciphertext = null, access_token_expires_at = null,
              webhook_subscription_ids = '{}', webhooks_note = null, disconnected_by_email = $2, disconnected_at = now(), updated_at = now()
        where id = $1
        returning ${COLUMNS}`,
      [row.id, actor.email],
    );
    const webhooks =
      webhookProblem === null
        ? ""
        : ` ${label(row.platform)}'s webhooks couldn't be removed (${webhookProblem}); any it still sends are refused. Remove the app in the store to stop them.`;
    await writeLog(tx, row.id, {
      source: "connection",
      action: "disconnected",
      message: `Disconnected ${row.store_domain}. The contacts and items brought in are kept; the store's credentials and ${removed.rowCount ?? 0} links to its records were removed.${webhooks}`,
    });
    await writeAuditEvent(tx, {
      eventType: "sales_platform.disconnected",
      entityType: "sales_platform_connection",
      entityId: row.id,
      details: { platform: row.platform, storeDomain: row.store_domain, linksRemoved: removed.rowCount ?? 0 },
    });
    return toConnection(updated.rows[0]);
  });
}

// ---------------------------------------------------------------------------
// Applying the platform's records (SPC2-SPC7)

type ApplyContext = {
  connection: Pick<ConnectionRow, "id" | "platform" | "store_currency" | "prices_include_tax" | "customer_scope">;
  source: "sync" | "webhook";
  counts: SyncResult;
};

type Mapping = {
  id: string;
  contact_id: string | null;
  item_id: string | null;
  synced_values: Record<string, string | null>;
  external_updated_at: string | null;
};

function emptyCounts(): SyncResult {
  return { created: 0, linked: 0, updated: 0, kept: 0, skipped: 0, failed: 0 };
}

async function findMapping(tx: OrgTx, connectionId: string, kind: "customer" | "product_variant", externalId: string): Promise<Mapping | null> {
  const result = await tx.query<Mapping>(
    `select id, contact_id, item_id, synced_values, external_updated_at
       from sales_platform_mappings where connection_id = $1 and record_kind = $2 and external_id = $3 for update`,
    [connectionId, kind, externalId],
  );
  return result.rows[0] ?? null;
}

/** A change older than the one already copied (a late webhook or an overlapping sync) changes nothing. */
function isOlder(updatedAt: string | null, mapping: Mapping): boolean {
  if (!updatedAt || !mapping.external_updated_at) return false;
  return new Date(updatedAt).getTime() < new Date(mapping.external_updated_at).getTime();
}

async function saveMapping(
  tx: OrgTx,
  connectionId: string,
  kind: "customer" | "product_variant",
  externalId: string,
  target: { contactId?: string; itemId?: string },
  values: Record<string, string | null>,
  updatedAt: string | null,
): Promise<void> {
  await tx.query(
    `insert into sales_platform_mappings (connection_id, record_kind, external_id, contact_id, item_id, synced_values, external_updated_at)
     values ($1, $2, $3, $4, $5, $6::jsonb, $7)
     on conflict (connection_id, record_kind, external_id) do update
        set synced_values = excluded.synced_values,
            external_updated_at = greatest(sales_platform_mappings.external_updated_at, excluded.external_updated_at),
            updated_at = now()`,
    [connectionId, kind, externalId, target.contactId ?? null, target.itemId ?? null, JSON.stringify(values), updatedAt],
  );
  if (kind === "customer") await forgetCustomerMatch(tx, connectionId, externalId);
}

/** Runs one record's changes in a savepoint, so one bad record is logged and the rest carry on. */
async function applyOne(tx: OrgTx, context: ApplyContext, kind: "customer" | "product_variant", externalId: string, work: () => Promise<void>): Promise<void> {
  await tx.query("savepoint sales_platform_record");
  try {
    await work();
    await tx.query("release savepoint sales_platform_record");
  } catch (error) {
    await tx.query("rollback to savepoint sales_platform_record");
    await tx.query("release savepoint sales_platform_record");
    const expected = error instanceof HttpError || typeof (error as { code?: unknown }).code === "string";
    if (!expected) throw error;
    context.counts.failed += 1;
    await writeLog(tx, context.connection.id, {
      source: context.source,
      action: "failed",
      recordKind: kind,
      externalId,
      message: `${label(context.connection.platform)} ${kind === "customer" ? "customer" : "variant"} ${externalId} couldn't be copied: ${(error as Error).message}`,
    });
  }
}

type Merge = {
  changes: Record<string, string | null>;
  updatedText: string[];
  keptText: string[];
};

/** Decides each field with mergeField and describes the result for the log. */
function mergeFields(
  fields: Array<{ key: string; label: string; tohyee: string | null; incoming: string | null; same?: (a: string, b: string) => boolean }>,
  snapshot: Record<string, string | null> | undefined,
  platform: string,
): Merge {
  const merge: Merge = { changes: {}, updatedText: [], keptText: [] };
  for (const field of fields) {
    const last = snapshot === undefined || !(field.key in snapshot) ? undefined : snapshot[field.key];
    const decision = mergeField({ tohyee: field.tohyee, last, incoming: field.incoming, same: field.same });
    const show = (value: string | null) => (value === null ? "blank" : `"${value}"`);
    if (decision.kind === "apply") {
      merge.changes[field.key] = decision.value;
      merge.updatedText.push(`${field.label} ${show(field.tohyee)} → ${show(decision.value)}`);
    } else if (decision.kind === "keep") {
      merge.keptText.push(
        decision.changedInTohyee
          ? `Kept Tohyee's ${field.label} ${show(field.tohyee)}: it was changed in Tohyee, and ${platform} changed it to ${show(field.incoming)}.`
          : `Kept Tohyee's ${field.label} ${show(field.tohyee)} (${platform} has ${show(field.incoming)}).`,
      );
    }
  }
  return merge;
}

const sameIgnoringCase = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

async function logMerge(
  tx: OrgTx,
  context: ApplyContext,
  merge: Merge,
  record: { kind: "customer" | "product_variant"; externalId: string; contactId?: string; itemId?: string; what: string },
): Promise<void> {
  const target = { recordKind: record.kind, externalId: record.externalId, contactId: record.contactId ?? null, itemId: record.itemId ?? null };
  if (merge.updatedText.length > 0) {
    context.counts.updated += 1;
    await writeLog(tx, context.connection.id, {
      source: context.source,
      action: "updated",
      ...target,
      message: `Updated ${record.what}: ${merge.updatedText.join("; ")}.`,
    });
  }
  for (const text of merge.keptText) {
    if (await writeLog(tx, context.connection.id, { source: context.source, action: "kept", ...target, message: `${record.what}: ${text}` })) {
      context.counts.kept += 1;
    }
  }
}

async function skip(tx: OrgTx, context: ApplyContext, kind: "customer" | "product_variant", externalId: string, message: string): Promise<void> {
  context.counts.skipped += 1;
  await writeLog(tx, context.connection.id, { source: context.source, action: "skipped", recordKind: kind, externalId, message });
}

type ContactNow = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  billing_country: string;
  is_customer: boolean;
  is_archived: boolean;
};

const CONTACT_COLUMNS = "id, name, email, phone, billing_country, is_customer, is_archived";

async function readContact(tx: OrgTx, id: string): Promise<ContactNow> {
  const result = await tx.query<ContactNow>(`select ${CONTACT_COLUMNS} from contacts where id = $1`, [id]);
  return result.rows[0];
}

/**
 * A customer (SPC2, SPC5, SPC7, SPC16): linked by email, added, or skipped
 * when unclear. The country (a country code Tohyee knows) is copied like
 * the other fields; a country the platform doesn't give is left alone.
 */
async function applyCustomer(tx: OrgTx, context: ApplyContext, customer: PlatformCustomer): Promise<void> {
  const platform = label(context.connection.platform);
  const connectionId = context.connection.id;
  const country = customer.country && isCountryCode(customer.country) ? customer.country : null;
  const who = customer.name ?? customer.email ?? `customer ${customer.externalId}`;
  const mapping = await findMapping(tx, connectionId, "customer", customer.externalId);
  //: an email or phone standing in for a name only names a new contact; it never renames one.
  const fallbackName = customer.nameIsFallback === true;
  const lastName = mapping && "name" in mapping.synced_values ? mapping.synced_values.name : undefined;
  const snapshot: Record<string, string | null> = {
    ...(fallbackName && mapping ? (lastName === undefined ? {} : { name: lastName }) : { name: customer.name }),
    email: customer.email,
    phone: customer.phone,
    ...(country ? { country } : {}),
  };

  const merge = async (contact: ContactNow, last: Record<string, string | null> | undefined) => {
    const result = mergeFields(
      [
        ...(fallbackName ? [] : [{ key: "name", label: "name", tohyee: contact.name, incoming: customer.name }]),
        { key: "email", label: "email", tohyee: contact.email, incoming: customer.email, same: sameIgnoringCase },
        { key: "phone", label: "phone", tohyee: contact.phone, incoming: customer.phone },
        ...(country ? [{ key: "country", label: "country", tohyee: contact.billing_country, incoming: country }] : []),
      ],
      last,
      platform,
    );
    // A contact's name can't be blank.
    if ("name" in result.changes && result.changes.name === null) delete result.changes.name;
    const { country: countryChange, ...changes }: Record<string, unknown> = { ...result.changes };
    if (typeof countryChange === "string") changes.billingCountry = countryChange;
    if (!contact.is_customer) changes.isCustomer = true;
    if (Object.keys(changes).length > 0) await updateContact(tx, contact.id, changes);
    await logMerge(tx, context, result, { kind: "customer", externalId: customer.externalId, contactId: contact.id, what: `contact ${contact.name}` });
    await saveMapping(tx, connectionId, "customer", customer.externalId, { contactId: contact.id }, snapshot, customer.updatedAt);
  };

  if (mapping) {
    if (isOlder(customer.updatedAt, mapping)) return;
    const contact = await readContact(tx, mapping.contact_id!);
    if (contact.is_archived) {
      const changed = Object.entries(snapshot).some(([key, value]) => (mapping.synced_values[key] ?? null) !== value);
      if (changed) await skip(tx, context, "customer", customer.externalId, `Contact ${contact.name} is archived, so ${platform}'s changes to ${who} weren't copied.`);
      await saveMapping(tx, connectionId, "customer", customer.externalId, { contactId: contact.id }, snapshot, customer.updatedAt);
      return;
    }
    await merge(contact, mapping.synced_values);
    return;
  }
  // Worked out afresh from what the store says now; remembered again below if the name still clashes.
  await forgetCustomerMatch(tx, connectionId, customer.externalId);

  if (customer.email) {
    const matches = await tx.query<ContactNow>(
      `select ${CONTACT_COLUMNS} from contacts where not is_archived and lower(email) = lower($1) order by id`,
      [customer.email],
    );
    if (matches.rows.length > 1) {
      await skip(
        tx,
        context,
        "customer",
        customer.externalId,
        `${platform} customer ${who} wasn't linked: there's more than one contact with the email ${customer.email} (${matches.rows.map((row) => row.name).join(", ")}).`,
      );
      return;
    }
    if (matches.rows.length === 1) {
      const contact = matches.rows[0];
      const linked = await tx.query<{ external_id: string }>(
        "select external_id from sales_platform_mappings where connection_id = $1 and contact_id = $2",
        [connectionId, contact.id],
      );
      if (linked.rows[0]) {
        await skip(tx, context, "customer", customer.externalId, `${platform} customer ${who} wasn't linked: contact ${contact.name} has the same email but is already linked to ${platform} customer ${linked.rows[0].external_id}.`);
        return;
      }
      context.counts.linked += 1;
      await writeLog(tx, connectionId, {
        source: context.source,
        action: "linked",
        recordKind: "customer",
        externalId: customer.externalId,
        contactId: contact.id,
        message: `Linked ${platform} customer ${who} to contact ${contact.name} (same email).`,
      });
      await merge(contact, undefined);
      return;
    }
    // Only an archived contact has this email: that's not clear enough to add another one or to bring it back.
    const archived = await tx.query<{ name: string }>("select name from contacts where is_archived and lower(email) = lower($1) order by id limit 1", [
      customer.email,
    ]);
    if (archived.rows[0]) {
      await skip(
        tx,
        context,
        "customer",
        customer.externalId,
        `${platform} customer ${who} wasn't linked or added: contact ${archived.rows[0].name} has the same email but is archived.`,
      );
      return;
    }
  }

  if (!customer.name) {
    await skip(tx, context, "customer", customer.externalId, `${platform} customer ${customer.externalId} has no name, so no contact was added.`);
    return;
  }
  const clash = await tx.query<{ id: string; name: string }>("select id::text as id, name from contacts where not is_archived and lower(name) = lower($1) limit 1", [
    customer.name,
  ]);
  let name = customer.name;
  let because = "";
  if (clash.rows[0] && isWeakName(customer.name, { email: customer.email, phone: customer.phone })) {
    //: a first name alone (or an email or phone as the name) doesn't suggest the same person, so the customer gets their own contact.
    name = await suggestName(tx, { name: customer.name, email: customer.email, platform: context.connection.platform, externalId: customer.externalId, weak: true });
    because = `: contact ${clash.rows[0].name} has the same name, but ${customer.name.includes("@") ? "an email as the name" : /\d/.test(customer.name) && !/[a-z]/i.test(customer.name) ? "a phone number as the name" : "a single name"} doesn't show they're the same person`;
  } else if (clash.rows[0]) {
    // Two people can share a name: nothing is linked or changed until an admin checks who they are.
    await rememberCustomerMatch(tx, connectionId, {
      externalId: customer.externalId,
      name: customer.name,
      email: customer.email,
      phone: customer.phone,
      country,
      updatedAt: customer.updatedAt,
      contactId: clash.rows[0].id,
    });
    await skip(tx, context, "customer", customer.externalId, sameNameMessage(platform, { name: customer.name, email: customer.email }, clash.rows[0].name));
    return;
  }
  const { contact } = await createContact(tx, {
    idempotencyKey: `sp-${connectionId}-customer-${customer.externalId}`,
    source: SOURCE,
    name,
    email: customer.email,
    phone: customer.phone,
    ...(country ? { billingCountry: country } : {}),
    isCustomer: true,
  });
  context.counts.created += 1;
  await writeLog(tx, connectionId, {
    source: context.source,
    action: "created",
    recordKind: "customer",
    externalId: customer.externalId,
    contactId: contact.id,
    message: `Added contact ${contact.name} from ${platform} customer ${customer.externalId}${country ? ` (billing country ${country})` : ""}${because}.`,
  });
  await saveMapping(tx, connectionId, "customer", customer.externalId, { contactId: contact.id }, snapshot, customer.updatedAt);
}

type ItemNow = { id: string; code: string; name: string; sale_price: string | null; is_active: boolean };

/** The code a variant without a SKU is added under, e.g. "SHOPIFY-44000001". */
export const idCode = (platform: SalesPlatform, variantId: string): string => `${platform.toUpperCase()}-${variantId}`.slice(0, 50);

const plainPrice = (value: string | null): string | null => (value === null ? null : toPlainString(dec(value)));

/**
 * A product's variant (SPC3, SPC5, SPC6, SPC7, SPC17): linked by SKU, added
 * as an item (a stock item when the platform tracks its inventory, else
 * non-stock), or skipped. A linked item keeps its type.
 */
async function applyVariant(tx: OrgTx, context: ApplyContext, variant: PlatformVariant): Promise<void> {
  const platform = label(context.connection.platform);
  const connectionId = context.connection.id;
  const name = itemNameFor(variant.productTitle, variant.variantTitle);
  const pricing = priceCopyable({
    storeCurrency: context.connection.store_currency,
    pricesIncludeTax: context.connection.prices_include_tax,
    baseCurrency: tx.baseCurrency,
  });
  let price: string | null = null;
  if (variant.price !== null) {
    try {
      price = plainPrice(variant.price);
    } catch {
      price = null;
    }
  }
  const snapshot: Record<string, string | null> = { name, sku: variant.sku, ...(pricing.copy ? { salePrice: price } : {}) };
  const mapping = await findMapping(tx, connectionId, "product_variant", variant.externalId);

  const merge = async (item: ItemNow, last: Record<string, string | null> | undefined) => {
    const result = mergeFields(
      [
        { key: "name", label: "name", tohyee: item.name, incoming: name },
        ...(pricing.copy ? [{ key: "salePrice", label: "sale price", tohyee: plainPrice(item.sale_price), incoming: price }] : []),
      ],
      last,
      platform,
    );
    if ("name" in result.changes && result.changes.name === null) delete result.changes.name;
    const changes: Record<string, unknown> = { ...result.changes };
    if (last !== undefined && "sku" in last && (last.sku ?? null) !== variant.sku) {
      //: a SKU added in the store replaces the code Tohyee made up for it (if no other item has it); any other code is kept.
      const madeUp = item.code.toLowerCase() === idCode(context.connection.platform, variant.externalId).toLowerCase();
      const free =
        madeUp && variant.sku !== null && ITEM_CODE_PATTERN.test(variant.sku)
          ? !(await tx.query("select 1 from items where lower(code) = lower($1) and id <> $2", [variant.sku, item.id])).rowCount
          : false;
      if (free) {
        changes.code = variant.sku;
        result.updatedText.push(`code "${item.code}" → "${variant.sku}" (${platform}'s new SKU)`);
      } else {
        result.keptText.push(`Kept the item's code ${item.code}: ${platform}'s SKU changed to ${variant.sku === null ? "nothing" : `"${variant.sku}"`}.`);
      }
    }
    if (Object.keys(changes).length > 0) await updateItem(tx, item.id, changes);
    await logMerge(tx, context, result, { kind: "product_variant", externalId: variant.externalId, itemId: item.id, what: `item ${item.code}` });
    await saveMapping(tx, connectionId, "product_variant", variant.externalId, { itemId: item.id }, snapshot, variant.updatedAt);
  };

  if (mapping) {
    if (isOlder(variant.updatedAt, mapping)) return;
    const item = (await tx.query<ItemNow>("select id, code, name, sale_price::text, is_active from items where id = $1", [mapping.item_id])).rows[0];
    if (!item.is_active) {
      const changed = Object.entries(snapshot).some(([key, value]) => (mapping.synced_values[key] ?? null) !== value);
      if (changed) await skip(tx, context, "product_variant", variant.externalId, `Item ${item.code} is archived, so ${platform}'s changes to ${name} weren't copied.`);
      await saveMapping(tx, connectionId, "product_variant", variant.externalId, { itemId: item.id }, snapshot, variant.updatedAt);
      return;
    }
    await merge(item, mapping.synced_values);
    return;
  }

  //: no SKU: added under a code made from the variant's ID, which never changes (a link already made is used above).
  const code = variant.sku ?? idCode(context.connection.platform, variant.externalId);
  if (variant.sku && !ITEM_CODE_PATTERN.test(variant.sku)) {
    await skip(
      tx,
      context,
      "product_variant",
      variant.externalId,
      `${platform} variant ${name} wasn't matched or added: its SKU "${variant.sku}" can't be an item code (1-50 letters, numbers, dots, dashes, slashes or underscores).`,
    );
    return;
  }
  // An item with the code made from the variant's ID (e.g. after connecting again) is linked like one with its SKU.
  const existing = (
    await tx.query<ItemNow>("select id, code, name, sale_price::text, is_active from items where lower(code) = lower($1) order by id limit 1", [code])
  ).rows[0];
  const sameWhat = variant.sku ? "the same SKU" : "the same made-up code";
  if (existing) {
    if (!existing.is_active) {
      await skip(tx, context, "product_variant", variant.externalId, `${platform} variant ${name} wasn't linked: item ${existing.code} has the same code but is archived.`);
      return;
    }
    const linked = await tx.query<{ external_id: string }>(
      "select external_id from sales_platform_mappings where connection_id = $1 and item_id = $2",
      [connectionId, existing.id],
    );
    if (linked.rows[0]) {
      await skip(tx, context, "product_variant", variant.externalId, `${platform} variant ${name} wasn't linked: item ${existing.code} is already linked to ${platform} variant ${linked.rows[0].external_id} with ${sameWhat}.`);
      return;
    }
    context.counts.linked += 1;
    await writeLog(tx, connectionId, {
      source: context.source,
      action: "linked",
      recordKind: "product_variant",
      externalId: variant.externalId,
      itemId: existing.id,
      message: variant.sku
        ? `Linked ${platform} variant ${name} (SKU ${variant.sku}) to item ${existing.code} (same code).`
        : `Linked ${platform} variant ${name} (no SKU) to item ${existing.code} (the code made from its ID).`,
    });
    await merge(existing, undefined);
    return;
  }

  // Webhooks don't say whether inventory is tracked; the catch-up sync adds the item once it knows.
  if (variant.tracked === null) return;
  // SSD1: only when the store keeps stock in Tohyee's books.
  const stockAllowed = (await tx.query<{ stock_items: boolean }>("select stock_items from sales_platform_connections where id = $1", [connectionId])).rows[0]?.stock_items ?? true;
  const itemType = variant.tracked && stockAllowed ? "stock" : "non_stock";
  const { item } = await createItem(tx, {
    idempotencyKey: `sp-${connectionId}-variant-${variant.externalId}`,
    source: SOURCE,
    code,
    name,
    itemType,
    salePrice: pricing.copy ? price : null,
  });
  context.counts.created += 1;
  const priceText = pricing.copy
    ? price === null
      ? ""
      : ` at ${price}`
    : price === null
      ? ""
      : `; its price (${variant.price}) wasn't copied because ${pricing.reason}`;
  await writeLog(tx, connectionId, {
    source: context.source,
    action: "created",
    recordKind: "product_variant",
    externalId: variant.externalId,
    itemId: item.id,
    message: `Added ${itemType === "stock" ? "stock" : "non-stock"} item ${item.code} "${item.name}" from ${platform}${itemType === "stock" ? " (its inventory is tracked there)" : ""}${priceText}${variant.sku ? "" : `. It has no SKU in ${platform}, so its code is made from the variant's ID; a SKU added there later becomes its code`}.`,
  });
  await saveMapping(tx, connectionId, "product_variant", variant.externalId, { itemId: item.id }, snapshot, variant.updatedAt);
}

async function linkedCustomer(tx: OrgTx, connectionId: string, externalId: string): Promise<boolean> {
  const found = await tx.query("select 1 from sales_platform_mappings where connection_id = $1 and record_kind = 'customer' and external_id = $2", [
    connectionId,
    externalId,
  ]);
  return (found.rowCount ?? 0) > 0;
}

/**
 * Customers remembered under "Customers to check" whose name is weak
 *: under they get their own contact, so they
 * are looked at again. With all customers synced they're brought in now;
 * otherwise they're forgotten, and a waiting order brings its customer in
 * when it's tried again.
 */
async function recheckWeakMatches(tx: OrgTx, context: ApplyContext, allCustomers: boolean): Promise<void> {
  const rows = await tx.query<{ external_id: string; name: string; email: string | null; phone: string | null; country: string | null; external_updated_at: string | null }>(
    `select external_id, name, email, phone, country, external_updated_at
       from sales_platform_customer_matches where connection_id = $1 order by first_seen_at, external_id`,
    [context.connection.id],
  );
  for (const row of rows.rows) {
    if (!isWeakName(row.name, row)) continue;
    if (!allCustomers) {
      await forgetCustomerMatch(tx, context.connection.id, row.external_id);
      continue;
    }
    const customer: PlatformCustomer = {
      externalId: row.external_id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      country: row.country,
      updatedAt: row.external_updated_at ? new Date(row.external_updated_at).toISOString() : null,
    };
    await applyOne(tx, context, "customer", customer.externalId, () => applyCustomer(tx, context, customer));
  }
}

async function applyRecords(
  tx: OrgTx,
  context: ApplyContext,
  records: { customers: readonly PlatformCustomer[]; variants: readonly PlatformVariant[] },
): Promise<void> {
  for (const customer of records.customers) {
    if (!(await linkedCustomer(tx, context.connection.id, customer.externalId))) {
      //: only customers who have ordered; their contact is added when their first order is posted.
      if (context.connection.customer_scope === "buyers") continue;
      //: test records aren't brought in by the customer sync (an order's customer always is).
      const test = testCustomerReason(customer);
      if (test) {
        await skip(tx, context, "customer", customer.externalId, `${label(context.connection.platform)} customer ${customer.name ?? customer.externalId} is a test customer (${test}), so no contact was added.`);
        continue;
      }
    }
    await applyOne(tx, context, "customer", customer.externalId, () => applyCustomer(tx, context, customer));
  }
  for (const variant of records.variants) {
    await applyOne(tx, context, "product_variant", variant.externalId, () => applyVariant(tx, context, variant));
  }
}

// ---------------------------------------------------------------------------
// The catch-up sync (SPC2-SPC6, SPC9)

function describeCounts(counts: SyncResult): string {
  const parts = [
    [counts.created, "added"],
    [counts.linked, "linked"],
    [counts.updated, "updated"],
    [counts.kept, "kept Tohyee's value"],
    [counts.posted ?? 0, "posted"],
    [counts.waiting ?? 0, "waiting"],
    [counts.skipped, "skipped"],
    [counts.failed, "failed"],
  ]
    .filter(([count]) => (count as number) > 0)
    .map(([count, text]) => `${count} ${text}`);
  return parts.join(", ");
}

/** A note about the sync as a whole, not repeated within a day (so "no payouts scope" isn't logged every 15 minutes). */
/**
 * Runs one record's posting in a savepoint (SPF10): an unexpected error
 * (not one of Tohyee's own refusals, which posting reports itself) undoes
 * only that record and is handed to `failed`, so the rest of the sync stays.
 */
async function isolated(tx: OrgTx, work: () => Promise<void>, failed: (error: Error) => Promise<void>): Promise<void> {
  await tx.query("savepoint sales_platform_record");
  try {
    await work();
    await tx.query("release savepoint sales_platform_record");
  } catch (error) {
    if (error instanceof ConflictError) throw error;
    await tx.query("rollback to savepoint sales_platform_record");
    await tx.query("release savepoint sales_platform_record");
    await failed(error instanceof Error ? error : new Error(String(error)));
  }
}

async function writeNote(tx: OrgTx, connectionId: string, source: "sync" | "webhook", message: string): Promise<void> {
  const recent = await tx.query(
    "select 1 from sales_platform_sync_log where connection_id = $1 and message = $2 and logged_at > now() - interval '1 day' limit 1",
    [connectionId, message],
  );
  if (!recent.rowCount) await writeLog(tx, connectionId, { source, action: "skipped", message });
}

/** Posting through the same customer rules as the sync. */
function postingContext(tx: OrgTx, apply: ApplyContext, posting: NonNullable<Awaited<ReturnType<typeof loadPosting>>>): PostingContext {
  return {
    posting,
    source: apply.source,
    counts: apply.counts,
    contactFor: async (customer) => {
      await applyOne(tx, apply, "customer", customer.externalId, () => applyCustomer(tx, apply, customer));
      const mapped = await tx.query<{ contact_id: string | null }>(
        "select contact_id from sales_platform_mappings where connection_id = $1 and record_kind = 'customer' and external_id = $2",
        [apply.connection.id, customer.externalId],
      );
      return mapped.rows[0]?.contact_id ?? null;
    },
  };
}

/** Whether a connection fetches and posts orders: the switch is on and it has a start date (SPC21). */
const posts = (row: ConnectionRow) => row.post_to_accounts && row.start_date !== null;
const readsPayouts = (row: ConnectionRow) => connectorFor(row.platform).hasPayouts && PAYOUT_SCOPES.every((scope) => row.granted_scopes.includes(scope));

const NO_PAYOUT_SCOPES = `Payouts aren't brought in: the app hasn't been given ${PAYOUT_SCOPES.join(" and ")}. Add them to the app's access scopes and test the connection, or record payouts by hand.`;

/** Stock, discounts and gift cards are read at most this often by the catch-up sync ("Sync now" reads them whenever). */
const EXTRAS_EVERY_MS = 60 * 60 * 1000;
/** Shop stats at most this often (ShopifyQL); each read asks for the last 30 days, the first for 90. */
const STATS_EVERY_MS = 6 * 60 * 60 * 1000;
export const STATS_FIRST_DAYS = 90;
export const STATS_DAYS = 30;
const EXTRA_PARTS: ShopifyPartKey[] = ["stock", "stats", "discounts", "giftCards", "abandonedCheckouts", "customerMarketing"];

const due = (last: string | null, every: number, now: Date, force: boolean) => force || last === null || now.getTime() - Date.parse(last) >= every;

/** The order extras to ask for with each order, from the scopes the store gave. */
function orderParts(row: ConnectionRow): NonNullable<OrdersRequest["parts"]> {
  if (!connectorFor(row.platform).fetchExtras) return { discounts: false, fulfilments: false, fulfilmentOrders: false };
  return {
    discounts: partOn(row.granted_scopes, "discounts"),
    fulfilments: partOn(row.granted_scopes, "fulfilments"),
    fulfilmentOrders: partOn(row.granted_scopes, "fulfilments") && row.granted_scopes.includes("read_merchant_managed_fulfillment_orders"),
    // What's been sent (SWS2): read whenever posting is on, so orders already held are counted even after it's turned off.
    sent: row.post_to_accounts,
  };
}

type ExtrasRun = { result: ExtrasResult; extrasRead: boolean; statsRead: boolean };

/**
 * The read-only extras, each part asked for on its
 * own so one that fails (or that Shopify won't answer yet) is logged and
 * the rest, and the sync, carry on. Network; nothing open.
 */
async function fetchExtras(
  connector: SalesPlatformConnector,
  context: ConnectorContext,
  token: AccessToken,
  row: ConnectionRow,
  now: Date,
  force: boolean,
  hasStats: boolean,
): Promise<ExtrasRun | null> {
  if (!connector.fetchExtras) return null;
  const scopes = row.granted_scopes;
  const extrasDue = due(row.extras_synced_at, EXTRAS_EVERY_MS, now, force);
  const statsDue = partOn(scopes, "stats") && due(row.stats_synced_at, STATS_EVERY_MS, now, force);
  const result: ExtrasResult = { locations: null, stock: null, stockComplete: true, stats: null, discounts: null, giftCards: null, notes: [] };
  const none: ExtrasRequest = { stock: false, statsDays: null, discounts: false, giftCards: false };
  const asks: Array<[string, ExtrasRequest]> = [];
  if (extrasDue && partOn(scopes, "stock")) asks.push(["stock levels", { ...none, stock: true }]);
  if (statsDue) asks.push(["shop stats", { ...none, statsDays: hasStats ? STATS_DAYS : STATS_FIRST_DAYS }]);
  if (extrasDue && partOn(scopes, "discounts")) asks.push(["discounts", { ...none, discounts: true }]);
  if (extrasDue && partOn(scopes, "giftCards")) asks.push(["gift cards", { ...none, giftCards: true }]);
  if (extrasDue && partOn(scopes, "abandonedCheckouts")) asks.push(["abandoned checkouts", { ...none, abandonedCheckouts: true }]);
  if (extrasDue && partOn(scopes, "customerMarketing")) asks.push(["email sign-ups", { ...none, customerMarketing: true }]);
  for (const [what, request] of asks) {
    try {
      const part = await connector.fetchExtras(context, token, request);
      result.notes.push(...part.notes);
      if (request.stock) Object.assign(result, { locations: part.locations, stock: part.stock, stockComplete: part.stockComplete });
      if (request.statsDays !== null) result.stats = part.stats;
      if (request.discounts) result.discounts = part.discounts;
      if (request.giftCards) result.giftCards = part.giftCards;
      if (request.abandonedCheckouts) result.abandonedCheckouts = part.abandonedCheckouts ?? null;
      if (request.customerMarketing) result.customerMarketing = part.customerMarketing ?? null;
    } catch (error) {
      // A store that refuses the credentials fails the whole sync, as before.
      if (error instanceof PlatformError && error.refused && !(error as { accessDenied?: boolean }).accessDenied) throw error;
      result.notes.push(`Couldn't bring in ${what} this time: ${error instanceof Error ? error.message : String(error)}`.slice(0, 1000));
    }
  }
  return { result, extrasRead: extrasDue, statsRead: statsDue };
}
/**
 * Copies what changed in the store since the last sync and, with posting
 * on, posts orders, refunds and payouts (SPC11-SPC21). Reads the
 * connection, calls the platform with nothing open, then writes. A
 * failure is recorded on the connection; after three in a row it's paused.
 */
export async function syncConnection(
  organisation: OrganisationRecord,
  connectionIdInput: unknown,
  actor: Actor = SALES_PLATFORM_ACTOR,
  now: Date = new Date(),
): Promise<SyncResult> {
  requireSecrets();
  const { row, retryIds, postedPayouts, hasStats, recheckFrom, placeIds, lineIds } = await withOrganisationTransaction(organisation, actor, async (tx) => {
    const found = await readConnection(tx, connectionIdInput);
    assertConnected(found);
    // SHP3: orders brought in before their place was read, a batch at a time.
    const placeIds = connectorFor(found.platform).fetchShippingPlaces ? await ordersWithoutPlace(tx, found.id, PLACES_PER_SYNC) : [];
    // WKL2: Workshop makes its jobs from the orders' lines, so the lines of orders read before they were kept are read too.
    const wantsLines = connectorFor(found.platform).fetchOrderLines !== undefined && ((await tx.query("select 1 from workshop_settings where id = true and enabled")).rowCount ?? 0) > 0;
    const lineIds = wantsLines ? await ordersWithoutLines(tx, found.id, ORDER_LINES_PER_SYNC) : [];
    const stats = await tx.query("select 1 from sales_platform_shop_stats where connection_id = $1 limit 1", [found.id]);
    return {
      lineIds,
      row: found,
      hasStats: (stats.rowCount ?? 0) > 0,
      // SWS15: orders still on To send are read again too, as the changed-since search can miss them.
      retryIds: [...(posts(found) ? [...(await ordersToRetry(tx, found.id)), ...(await ordersHeld(tx, found.id))] : []), ...(await ordersStillToSend(tx, found.id))],
      postedPayouts: posts(found) && readsPayouts(found) ? await postedPayoutIds(tx, found.platform, found.store_domain) : new Set<string>(),
      // SPC39: payouts to read again (refused before a fix, or "Try again"); the earliest one's day.
      recheckFrom: posts(found) && readsPayouts(found) ? await payoutsRecheckFrom(tx, found.id) : null,
      placeIds,
    };
  });
  const connector = connectorFor(row.platform);
  // "Sync now" reads the extras whatever their last time; the 15-minute sync keeps to their own times.
  const force = actor.email !== SALES_PLATFORM_ACTOR.email;
  try {
    const context = contextFor(row, now);
    const { token } = await connector.accessToken(context);
    const changes = await connector.fetchChanges(context, token, {
      customers: row.sync_customers,
      products: row.sync_products,
      customersSince: iso(row.customers_synced_until),
      productsSince: iso(row.products_synced_until),
    });
    let orders: OrdersResult | null = null;
    let payouts: PayoutsResult | null = null;
    // SPC47-SPC48: every order from the start date when a read now reaches further back than before.
    const fullRead = posts(row) && needsFullRead(historyOf(row), row.orders_synced_until, now);
    const fullReach = fullRead ? readableFrom(historyOf(row), now) : null;
    if (posts(row)) {
      const startInstant = startOfLocalDate(row.start_date!);
      orders = await connector.fetchOrders(context, token, {
        // SPF5: a full read goes on from where the last one stopped, until it reaches the end.
        updatedSince: fullRead ? (row.full_read_from === fullReach ? iso(row.full_read_after) : null) : iso(row.orders_synced_until),
        processedFrom: startInstant,
        retryIds,
        parts: orderParts(row),
      });
      if (readsPayouts(row)) {
        const saved = iso(row.payouts_synced_until);
        const again = recheckFrom ? startOfLocalDate(recheckFrom) : null;
        const cursor = saved && again && Date.parse(again) < Date.parse(saved) ? again : saved;
        const issuedFrom = cursor && Date.parse(cursor) > Date.parse(startInstant) ? cursor : startInstant;
        payouts = await connector.fetchPayouts(context, token, { issuedFrom, alreadyPosted: (id) => postedPayouts.has(id) });
      }
    }
    const extras = await fetchExtras(connector, context, token, row, now, force, hasStats);
    // SHP3: a place that can't be read now is tried at the next sync; it doesn't stop this one.
    let places: Map<string, PlatformShippingPlace> | null = null;
    let placesNote: string | null = null;
    if (placeIds.length && connector.fetchShippingPlaces) {
      try {
        places = await connector.fetchShippingPlaces(context, token, placeIds);
      } catch (error) {
        placesNote = `Couldn't read where older orders were sent, for the region map: ${error instanceof Error ? error.message : String(error)} It's tried again at the next sync.`;
      }
    }
    // WKL2: like the places, lines that can't be read now are tried at the next sync.
    let olderLines: Map<string, PlatformOrderLineState[]> | null = null;
    let olderLinesNote: string | null = null;
    if (lineIds.length && connector.fetchOrderLines) {
      try {
        olderLines = await connector.fetchOrderLines(context, token, lineIds);
      } catch (error) {
        olderLinesNote = `Couldn't read the lines of older orders, for Workshop's jobs: ${error instanceof Error ? error.message : String(error)} It's tried again at the next sync.`;
      }
    }
    return await withOrganisationTransaction(organisation, actor, async (tx) => {
      const current = await readConnection(tx, row.id, { lock: true });
      assertConnected(current);
      const apply: ApplyContext = { connection: current, source: "sync", counts: emptyCounts() };
      const lastLine = await tx.query<{ id: string | null }>("select max(id)::text as id from sales_platform_sync_log where connection_id = $1", [row.id]);
      await applyRecords(tx, apply, {
        customers: current.sync_customers ? changes.customers : [],
        variants: current.sync_products ? changes.variants : [],
      });
      await recheckWeakMatches(tx, apply, current.sync_customers && current.customer_scope === "all");
      for (const note of changes.notes) {
        await writeLog(tx, row.id, { source: "sync", action: "skipped", message: note });
      }
      // Posting (stage 2): only if it's still on now the store has answered.
      const posting = orders && posts(current) ? await loadPosting(tx, current.id, startOfLocalDate) : null;
      let payoutsUntil: string | null = null;
      if (posting && orders) {
        const postContext = postingContext(tx, apply, posting);
        //: oldest first, so invoice numbers run in date order.
        // SPF10: one order that fails in an unexpected way is logged and tried again; it doesn't undo the others.
        for (const order of oldestFirst(orders.orders)) {
          await isolated(tx, () => postOrder(tx, postContext, order), async (error) => {
            await tx.query(
              `insert into sales_platform_documents (platform, store_domain, record_kind, external_id, connection_id, state, retry, name)
               values ($1, $2, 'order', $3, $4, 'open', true, $5)
               on conflict (platform, store_domain, record_kind, external_id) do update set retry = true, updated_at = now()`,
              [current.platform, current.store_domain, order.externalId, current.id, order.name.slice(0, 100)],
            );
            await writeLog(tx, row.id, { source: "sync", action: "failed", recordKind: "order", externalId: order.externalId, message: `${order.name} couldn't be brought in: ${error.message} It's tried again at the next sync.` });
          });
        }
        for (const note of orders.notes) await writeNote(tx, row.id, "sync", note);
        if (payouts) {
          // The next sync starts at the first payout not finished with (not paid yet, or stopped on Tohyee's side).
          let firstOpen: string | null = null;
          let last: string | null = null;
          for (const payout of [...payouts.payouts].sort((a, b) => Date.parse(a.issuedAt) - Date.parse(b.issuedAt))) {
            const result: { outcome: Awaited<ReturnType<typeof postPayout>> } = { outcome: "failed" };
            await isolated(
              tx,
              async () => {
                result.outcome = await postPayout(tx, postContext, payout);
              },
              async (error) => {
                await writeLog(tx, row.id, { source: "sync", action: "failed", recordKind: "payout", externalId: payout.externalId, message: `Payout ${payout.externalId} couldn't be posted: ${error.message} It's tried again at the next sync.` });
              },
            );
            // : its settlement, for matching the bank deposit (nothing posted).
            await savePayout(tx, { id: current.id, platform: current.platform, storeDomain: current.store_domain }, payout);
            const { outcome } = result;
            if ((outcome === "waiting" || outcome === "failed") && firstOpen === null) firstOpen = payout.issuedAt;
            last = payout.issuedAt;
          }
          payoutsUntil = firstOpen ?? last;
          for (const note of payouts.notes) await writeNote(tx, row.id, "sync", note);
          // SPF4: payouts posted before SPF3 that may have doubled a deposit entered by hand (read-only, once a day).
          const doubles = possibleDoublesMessage(await possibleDoublePayouts(tx, current.id), posting.payoutAccountCode);
          if (doubles) await writeNote(tx, row.id, "sync", doubles);
        } else if (connectorFor(current.platform).hasPayouts) {
          await writeNote(tx, row.id, "sync", NO_PAYOUT_SCOPES);
        }
      }
      if (posting && orders && fullRead && orders.complete === false) {
        // SPF5: not the end yet; the next sync reads on from the last order read.
        await tx.query(
          `update sales_platform_connections
              set full_read_after = case when full_read_from is not distinct from $3::date then greatest(full_read_after, $2::timestamptz) else $2::timestamptz end,
                  full_read_from = $3::date
            where id = $1`,
          [row.id, orders.until, fullReach],
        );
      } else if (posting && orders && fullRead) {
        await tx.query("update sales_platform_connections set full_read_after = null, full_read_from = null where id = $1", [row.id]);
        const reach = readableFrom(historyOf(current), now);
        if (reach !== null) {
          await tx.query("update sales_platform_connections set orders_read_from = least(coalesce(orders_read_from, $2::date), $2::date) where id = $1", [row.id, reach]);
          if (row.orders_read_from !== null) {
            await writeNote(tx, row.id, "sync", `Read every ${label(row.platform)} order from ${reach} again, to bring in any that weren't read before.`);
          }
        }
      }
      // The read-only extras: saved as Shopify said them, never posted.
      if (orders) {
        for (const order of orders.orders) await saveOrderExtras(tx, current.id, order);
      }
      if (places) await saveShippingPlaces(tx, current.id, placeIds, places);
      if (placesNote) await writeNote(tx, row.id, "sync", placesNote);
      if (olderLines) await saveOlderOrderLines(tx, current.id, lineIds, olderLines);
      if (olderLinesNote) await writeNote(tx, row.id, "sync", olderLinesNote);
      if (extras) {
        await saveExtras(tx, current.id, extras.result);
        for (const note of extras.result.notes) await writeNote(tx, row.id, "sync", note);
        for (const part of [...EXTRA_PARTS, "fulfilments" as const]) {
          if (!partOn(current.granted_scopes, part)) await writeNote(tx, row.id, "sync", partOffMessage(part, current.granted_scopes));
        }
        await tx.query(
          `update sales_platform_connections
              set extras_synced_at = case when $2 then $4::timestamptz else extras_synced_at end,
                  stats_synced_at = case when $3 then $4::timestamptz else stats_synced_at end
            where id = $1`,
          // A refusal counts as a read too, so Shopify is asked again in 6 hours, not every 15 minutes.
          [row.id, extras.extrasRead, extras.statsRead, now.toISOString()],
        );
      }
      const [tokenCiphertext, tokenExpiresAt] = tokenColumns(token);
      await tx.query(
        `update sales_platform_connections
            set customers_synced_until = greatest(customers_synced_until, $2::timestamptz),
                products_synced_until = greatest(products_synced_until, $3::timestamptz),
                orders_synced_until = case when $7::boolean then greatest(orders_synced_until, $8::timestamptz) else orders_synced_until end,
                payouts_synced_until = coalesce($9::timestamptz, payouts_synced_until),
                last_sync_at = $4, last_successful_sync_at = $4, last_error = null, failures = 0, status = 'active',
                access_token_ciphertext = $5, access_token_expires_at = $6, updated_at = now()
          where id = $1`,
        [
          row.id,
          changes.customersUntil,
          changes.productsUntil,
          now.toISOString(),
          tokenCiphertext,
          tokenExpiresAt,
          posting !== null,
          orders?.until ?? null,
          payoutsUntil,
        ],
      );
      // A summary only when this sync logged something new, so an unchanged store adds nothing to the log (SPC4).
      const newLines = await tx.query("select 1 from sales_platform_sync_log where connection_id = $1 and id > coalesce($2::bigint, 0) limit 1", [
        row.id,
        lastLine.rows[0].id,
      ]);
      const summary = describeCounts(apply.counts);
      if (newLines.rowCount || current.status === "paused") {
        await writeLog(tx, row.id, { source: "sync", action: "sync", message: `Synced ${row.store_domain}: ${summary || "nothing changed"}.` });
      }
      // JOB2: with Jobs on, each new order line that needs making gets its job.
      await makeJobsFromOrders(tx, row.id);
      // An order the shop's own status has moved on moves its jobs (WKS3).
      await applyShopStatus(tx, row.id);
      // A piece the shop has now sent is back from its casting or plating (WKL9)...
      await markSentPiecesBack(tx);
      // ...and has its cost moved out of work in progress (WKC6).
      await settleJobCosts(tx);
      return apply.counts;
    });
  } catch (error) {
    if (error instanceof ConflictError) throw error;
    const message = error instanceof Error ? error.message : String(error);
    await withOrganisationTransaction(organisation, actor, async (tx) => {
      const current = await readConnection(tx, row.id, { lock: true });
      if (current.status === "disconnected") return;
      // SPF10: only the store refusing Tohyee's login counts towards pausing; an outage or a store error keeps being tried.
      const refusedLogin = error instanceof PlatformError && error.refused;
      const updated = await tx.query<{ status: string }>(
        `update sales_platform_connections
            set failures = failures + 1, last_error = $2, last_sync_at = $3,
                status = case when $5::boolean and failures + 1 >= $4 then 'paused' else status end, updated_at = now()
          where id = $1 returning status`,
        [row.id, message.slice(0, 1000), now.toISOString(), PAUSE_AFTER_FAILURES, refusedLogin],
      );
      const paused = updated.rows[0].status === "paused" && current.status !== "paused";
      await writeLog(tx, row.id, {
        source: "sync",
        action: "failed",
        message: `The sync failed: ${message}${paused ? ` It's paused after ${PAUSE_AFTER_FAILURES} failures in a row; "Sync now" tries again.` : ""}`,
      });
    });
    throw error;
  }
}

/**
 * "Try again" on the store's payouts (SPC39, admins): every paid payout not
 * in the accounts is read from the store again, then the store is synced as
 * "Sync now" does. A payout posted already is skipped by its record, so none
 * is posted twice; one still refused keeps its reason in the log.
 */
export async function retryPayouts(
  organisation: OrganisationRecord,
  connectionIdInput: unknown,
  actor: Actor,
  now: Date = new Date(),
): Promise<{ payoutsToReadAgain: number; result: SyncResult }> {
  const marked = await withOrganisationTransaction(organisation, actor, async (tx) => {
    const row = await readConnection(tx, connectionIdInput, { lock: true });
    assertConnected(row);
    if (!connectorFor(row.platform).hasPayouts) throw new ValidationError(`${label(row.platform)} has no payouts.`);
    const count = await markPayoutsForRecheck(tx, row.id);
    if (count > 0) {
      await writeLog(tx, row.id, { source: "sync", action: "sync", message: `Reading ${count} payout${count === 1 ? "" : "s"} not in the accounts again ("Try again").` });
    }
    return { id: row.id, count };
  });
  const result = await syncConnection(organisation, marked.id, actor, now);
  return { payoutsToReadAgain: marked.count, result };
}

let running = false;

/** Syncs every active connection on the server, one at a time (every 15 minutes). */
export async function syncAllSalesPlatforms(): Promise<{ synced: number; failed: number }> {
  if (running || !secretsAvailable()) return { synced: 0, failed: 0 };
  running = true;
  let synced = 0;
  let failed = 0;
  try {
    for (const organisation of await listOrganisationsForJobs()) {
      if (!organisation.isActive || organisation.provisioningStatus !== "ready" || organisation.migrationStatus !== "current") continue;
      let ids: string[] = [];
      try {
        ids = await withOrganisationTransaction(organisation, SALES_PLATFORM_ACTOR, async (tx) =>
          (await tx.query<{ id: string }>(`select id from sales_platform_connections where status = 'active' and ${ACCOUNTING_ON_SQL} order by last_sync_at nulls first, id`)).rows.map(
            (row) => row.id,
          ),
        );
      } catch {
        continue;
      }
      for (const id of ids) {
        try {
          await syncConnection(organisation, id);
          synced += 1;
        } catch (error) {
          failed += 1;
          console.warn(`[tohyee] Sales platform sync failed for ${organisation.id} connection ${id}: ${error instanceof Error ? error.message : error}`);
        }
      }
    }
    return { synced, failed };
  } finally {
    running = false;
  }
}

let timer: NodeJS.Timeout | null = null;

export function startSalesPlatformScheduler(): void {
  if (timer) return;
  const tick = () => {
    syncAllSalesPlatforms().catch((error) => console.warn("[tohyee] Sales platform sync scheduler:", error));
  };
  timer = setInterval(tick, 15 * 60 * 1000);
  timer.unref?.();
  setTimeout(tick, 2 * 60 * 1000).unref?.();
}

// ---------------------------------------------------------------------------
// Webhooks (SPC7, SPC8)

export type WebhookOutcome = { status: 200 | 400 | 401; message: string };

const REFUSED: WebhookOutcome = { status: 401, message: "Refused." };
const WEBHOOK_KEY_PATTERN = /^[A-Za-z0-9_-]{32,100}$/;

/**
 * Handles a webhook delivery. It authenticates only by the platform's
 * signature with the connection's secret: nothing is read from the body or
 * written until the signature over the raw body checks out. Every refusal
 * looks the same, so the address can't be probed.
 */
export async function receiveWebhook(
  organisationIdInput: string,
  webhookKey: string,
  headers: Headers,
  rawBody: Buffer,
): Promise<WebhookOutcome> {
  let organisationId: string;
  try {
    organisationId = parseOrganisationId(organisationIdInput);
  } catch {
    return REFUSED;
  }
  // Without the key no connection's secret can be read. Checked before the organisation is looked up, and
  // an organisation that isn't usable (being set up or upgraded) gets the same refusal as one that doesn't
  // exist, so the address can't be used to learn which organisations are on the server or their state.
  // The platform sends a refused delivery again later.
  if (!WEBHOOK_KEY_PATTERN.test(webhookKey) || !secretsAvailable()) return REFUSED;
  const organisation = await getOrganisation(organisationId);
  if (!organisation) return REFUSED;
  try {
    assertOrganisationUsable(organisation);
  } catch {
    return REFUSED;
  }

  // 1. Find the connection and its secret.
  const row = await withOrganisationTransaction(organisation, SALES_PLATFORM_ACTOR, async (tx) => {
    const result = await tx.query<ConnectionRow>(`select ${COLUMNS} from sales_platform_connections where webhook_key = $1 and status <> 'disconnected'`, [
      webhookKey,
    ]);
    return result.rows[0] ?? null;
  });
  if (!row) return REFUSED;
  const connector = connectorFor(row.platform);

  // 2. Check the signature, with nothing open.
  // WooCommerce pings a new webhook's address before sending anything: answered, nothing done.
  if (connector.isPing?.(headers, rawBody)) return { status: 200, message: "Ping received." };
  const delivery = connector.checkWebhook(headers, rawBody, connector.webhookSecret(credentialsOf(row)), row.store_domain);
  if (!delivery) return REFUSED;
  // Paused while Accounting is off (MOD6): accepted, so the platform doesn't give up on the address, but
  // not recorded, so the catch-up sync brings it in once Accounting is back on.
  if (!(await withOrganisationTransaction(organisation, SALES_PLATFORM_ACTOR, (tx) => accountingEnabled(tx)))) {
    return { status: 200, message: "Accounting is off for this organisation; this is brought in once it's back on." };
  }
  let body: unknown;
  try {
    body = JSON.parse(rawBody.toString("utf8"));
  } catch {
    return { status: 400, message: "The body isn't JSON." };
  }
  let records;
  try {
    records = connector.webhookRecords(delivery.topic, body);
  } catch (error) {
    if (error instanceof ValidationError) return { status: 400, message: error.message };
    throw error;
  }
  if (records?.kind === "order") return receiveOrderWebhook(organisation, row, connector, delivery, records.orderId);

  // 3. Apply it, once.
  return withOrganisationTransaction(organisation, SALES_PLATFORM_ACTOR, async (tx) => {
    const current = await readConnection(tx, row.id, { lock: true });
    if (current.status === "disconnected") return REFUSED;
    const fresh = await tx.query(
      `insert into sales_platform_webhook_deliveries (connection_id, delivery_id, topic) values ($1, $2, $3)
       on conflict do nothing returning delivery_id`,
      [row.id, delivery.deliveryId.slice(0, 200), delivery.topic.slice(0, 100)],
    );
    if (!fresh.rowCount) return { status: 200, message: "Already handled." };
    if (!records) return { status: 200, message: "Not a topic Tohyee handles." };
    if ((records.kind === "customers" && !current.sync_customers) || (records.kind === "variants" && !current.sync_products)) {
      return { status: 200, message: "Syncing these is switched off." };
    }
    const apply: ApplyContext = { connection: current, source: "webhook", counts: emptyCounts() };
    if (records.kind === "customers") await applyRecords(tx, apply, { customers: records.records, variants: [] });
    else if (records.kind === "variants") await applyRecords(tx, apply, { customers: [], variants: records.records });
    return { status: 200, message: "Done." };
  });
}

const POSTING_OFF: WebhookOutcome = { status: 200, message: "Posting to the accounts is switched off." };

/**
 * An order or refund webhook (SPC18): the delivery only says which order
 * changed, so the whole order is fetched from the platform (nothing open),
 * then posted once. A delivery seen before, or with posting off, does
 * nothing and asks nothing of the platform (SPC21).
 */
async function receiveOrderWebhook(
  organisation: OrganisationRecord,
  row: ConnectionRow,
  connector: SalesPlatformConnector,
  delivery: { deliveryId: string; topic: string },
  orderId: string,
): Promise<WebhookOutcome> {
  const deliveryId = delivery.deliveryId.slice(0, 200);
  const remember = (tx: OrgTx) =>
    tx.query(
      `insert into sales_platform_webhook_deliveries (connection_id, delivery_id, topic) values ($1, $2, $3)
       on conflict do nothing returning delivery_id`,
      [row.id, deliveryId, delivery.topic.slice(0, 100)],
    );
  // 1. Seen before, or posting off: no call to the platform.
  const ready = await withOrganisationTransaction(organisation, SALES_PLATFORM_ACTOR, async (tx): Promise<WebhookOutcome | null> => {
    const current = await readConnection(tx, row.id, { lock: true });
    if (current.status === "disconnected") return REFUSED;
    const seen = await tx.query("select 1 from sales_platform_webhook_deliveries where connection_id = $1 and delivery_id = $2", [row.id, deliveryId]);
    if (seen.rowCount) return { status: 200, message: "Already handled." };
    if (!posts(current) || !current.granted_scopes.includes(ORDER_SCOPE)) {
      await remember(tx);
      return POSTING_OFF;
    }
    return null;
  });
  if (ready) return ready;

  // 2. The order, with nothing open.
  const context = contextFor(row, new Date());
  const { token, renewed } = await connector.accessToken(context);
  const order = await connector.fetchOrder(context, token, orderId, orderParts(row));

  // 3. Post it, once.
  return withOrganisationTransaction(organisation, SALES_PLATFORM_ACTOR, async (tx) => {
    const current = await readConnection(tx, row.id, { lock: true });
    if (current.status === "disconnected") return REFUSED;
    if (renewed) {
      const [tokenCiphertext, tokenExpiresAt] = tokenColumns(token);
      await tx.query("update sales_platform_connections set access_token_ciphertext = $2, access_token_expires_at = $3, updated_at = now() where id = $1", [
        row.id,
        tokenCiphertext,
        tokenExpiresAt,
      ]);
    }
    if (!(await remember(tx)).rowCount) return { status: 200, message: "Already handled." };
    if (!order) return { status: 200, message: "The order wasn't found." };
    const posting = posts(current) ? await loadPosting(tx, current.id, startOfLocalDate) : null;
    if (!posting) return POSTING_OFF;
    const apply: ApplyContext = { connection: current, source: "webhook", counts: emptyCounts() };
    await postOrder(tx, postingContext(tx, apply, posting), order);
    await saveOrderExtras(tx, current.id, order);
    return { status: 200, message: "Done." };
  });
}

/**
 * Shopify's stock beside Tohyee's for a connection (SPD2).
 * Read only: it changes neither. Everyone who can see the connection can
 * read it.
 */
export async function connectionStock(tx: OrgTx, connectionIdInput: unknown): Promise<StockView & { stockPartOn: boolean }> {
  const row = await readConnection(tx, connectionIdInput);
  return { ...(await stockDifferences(tx, row.id)), stockPartOn: row.platform === "shopify" && partOn(row.granted_scopes, "stock") };
}
