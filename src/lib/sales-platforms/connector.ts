import { HttpError } from "@/lib/errors";
import type { SalesPlatform } from "@/lib/sales-platforms/types";

/**
 * The connector framework (examples SPC1-SPC23): what Tohyee needs from each
 * sales platform. Shopify is the first; WooCommerce, Square and Stripe would
 * each be another connector. Connectors only talk to the platform; the
 * service decides what happens in Tohyee, and network calls never happen
 * inside a database transaction.
 */

/** A platform's customer, in the shape every connector returns. */
export type PlatformCustomer = {
  externalId: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  /** ISO 3166-1 alpha-2 country of the customer's default address (SPC16), if the platform said. */
  country?: string | null;
  /** ISO timestamp of the platform's last change. */
  updatedAt: string | null;
  /**
   * The platform has no name for them, so `name` is their email or phone
   *. Such a name is only used for a new contact; it never
   * renames one.
   */
  nameIsFallback?: boolean;
  /** The store's tags on the customer (Shopify), e.g. "test". */
  tags?: string[];
};

/** One sellable variant of a platform's product (an item in Tohyee). */
export type PlatformVariant = {
  externalId: string;
  productId: string;
  productTitle: string;
  variantTitle: string | null;
  sku: string | null;
  /** As the platform sends it, e.g. "8.50"; tax inclusive or not depends on the store. */
  price: string | null;
  /** Whether the platform tracks its stock (SPC17); null when it didn't say (e.g. a webhook). */
  tracked?: boolean | null;
  updatedAt: string | null;
};

export type StoreInfo = {
  storeName: string;
  currency: string;
  pricesIncludeTax: boolean;
  /** The access scopes the store gave the app. */
  scopes: string[];
};

export type AccessToken = { token: string; expiresAt: string | null };

/** What a connector is given for one connection. Credentials are decrypted only for the call. */
export type ConnectorContext = {
  storeDomain: string;
  credentials: Record<string, string>;
  /** The cached access token, if the platform hands out short-lived ones. */
  cachedToken: AccessToken | null;
  now: Date;
};

export type ChangesRequest = {
  customers: boolean;
  products: boolean;
  customersSince: string | null;
  productsSince: string | null;
};

export type Changes = {
  customers: PlatformCustomer[];
  variants: PlatformVariant[];
  /** The newest change seen, to ask from next time (null: nothing new). */
  customersUntil: string | null;
  productsUntil: string | null;
  /** Things worth telling people that aren't one record, e.g. a product with too many variants. */
  notes: string[];
};

/** A tax the platform charged on an order line or shipping line. Amounts are decimal strings in the store's currency. */
export type PlatformTaxLine = { title: string | null; rate: string; amount: string };

export type PlatformOrderLine = {
  externalId: string;
  variantId: string | null;
  sku: string | null;
  name: string;
  quantity: string;
  /** Before discounts (Shopify's originalTotalSet). */
  originalTotal: string;
  /** All the discounts allocated to the line. */
  discount: string;
  taxLines: PlatformTaxLine[];
  isGiftCard: boolean;
  /** Whether it's sent (Shopify's requiresShipping); left out, it is (SWS4). */
  requiresShipping?: boolean;
  /** What's left of it on the order after edits and refunds, and how much is still to send (WKL1). Left out when the shop didn't say. */
  currentQuantity?: string | null;
  unfulfilledQuantity?: string | null;
};

/** One order line as the shop now has it (WKL1): read for orders whose lines aren't known yet. */
export type PlatformOrderLineState = { externalId: string; name: string; quantity: string; currentQuantity: string | null; unfulfilledQuantity: string | null; requiresShipping: boolean };

/** A fulfilment's lines, for sales when sent (SWS2-SWS8): what was sent, when. */
export type PlatformSent = {
  externalId: string;
  /** SUCCESS counts; CANCELLED and the rest don't (SWS8). One cancelled after it was counted is reversed (SPF13). */
  status: string | null;
  createdAt: string | null;
  /** When it last changed: for a cancelled one, about when it was cancelled (SPF18). Left out by older callers. */
  updatedAt?: string | null;
  lines: Array<{ lineItemId: string; quantity: string }>;
  /** More lines than were asked for. */
  incomplete: boolean;
};

export type PlatformShippingLine = {
  externalId: string;
  title: string;
  /** After discounts (Shopify's discountedPriceSet). */
  amount: string;
  taxLines: PlatformTaxLine[];
  removed: boolean;
};

export type PlatformTransaction = {
  externalId: string;
  /** Shopify's kinds: SALE, CAPTURE, AUTHORIZATION, VOID, REFUND, CHANGE, EMV_AUTHORIZATION, SUGGESTED_REFUND. */
  kind: string;
  /** SUCCESS, PENDING, FAILURE, ERROR, AWAITING_RESPONSE, UNKNOWN. */
  status: string;
  gateway: string | null;
  amount: string;
  currency: string | null;
  processedAt: string | null;
  test: boolean;
};

export type PlatformRefund = {
  externalId: string;
  createdAt: string | null;
  processedAt: string | null;
  lines: Array<{ lineItemId: string; quantity: string; restocked: boolean; subtotal: string; tax: string }>;
  shipping: Array<{ shippingLineId: string | null; subtotal: string; tax: string }>;
  /** Order adjustments (refund discrepancies): Tohyee refuses refunds with any. */
  adjustments: number;
  transactions: PlatformTransaction[];
  /** More lines or transactions than were asked for. */
  incomplete: boolean;
};

export type PlatformOrder = {
  externalId: string;
  name: string;
  processedAt: string;
  updatedAt: string | null;
  cancelledAt: string | null;
  /** When Shopify archived (closed) it; null while it's open. Left out by platforms that don't say. */
  closedAt?: string | null;
  test: boolean;
  taxesIncluded: boolean;
  currency: string;
  presentmentCurrency: string | null;
  /** The total in the currency the customer paid in, when that isn't the shop's (for the note only: every amount brought in is the shop's). */
  presentmentTotal?: string | null;
  /** Shopify's displayFinancialStatus: PAID, PENDING, PARTIALLY_PAID, REFUNDED, VOIDED... */
  financialStatus: string | null;
  /** The total before returns, with taxes and discounts (Shopify's totalPriceSet). */
  total: string;
  customer: PlatformCustomer | null;
  /** WooCommerce: the payment method the customer chose (WC2-WC8); null for Shopify, whose money goes through the clearing account. */
  paymentMethod?: { id: string; title: string | null } | null;
  billingCountry: string | null;
  lines: PlatformOrderLine[];
  shipping: PlatformShippingLine[];
  transactions: PlatformTransaction[];
  refunds: PlatformRefund[];
  /** More lines, shipping lines, transactions or refunds than were asked for. */
  incomplete: string | null;
  /** Read-only extras, when their parts were asked for. Never posted. */
  extras?: PlatformOrderExtras;
  /** What's been sent, when sales when sent is on (SWS2); undefined when it wasn't asked for. */
  sent?: PlatformSent[];
};

/** One discount used on an order (SPD6): what Shopify allocated from it to the lines and shipping. */
export type PlatformDiscountApplication = {
  index: number;
  kind: "code" | "automatic" | "manual" | "script" | "other";
  code: string | null;
  title: string | null;
  valueType: "percentage" | "amount" | null;
  value: string | null;
  amount: string;
};

export type PlatformFulfilment = {
  externalId: string;
  status: string | null;
  createdAt: string | null;
  deliveredAt: string | null;
  carrier: string | null;
  trackingNumber: string | null;
};

/** Each field is null when its part wasn't asked for. */
export type PlatformOrderExtras = {
  discountApplications: PlatformDiscountApplication[] | null;
  discountsTotal: string | null;
  fulfilments: PlatformFulfilment[] | null;
  fulfilmentStatus: string | null;
  shippingCharged: string | null;
  fulfilmentOrderStatuses: string[] | null;
  /** The order's tags as the shop has them (WKS1): a shop that tracks its orders by tag keeps its status there. Null when not read. */
  tags?: string[] | null;
  /** Where it's going (SHP1): never the street, postcode or name. Null when its address hasn't one (or Shopify kept it back). */
  shippingPlace?: PlatformShippingPlace | null;
};

/** An order's region (Shopify's province, e.g. Otago), town or city, and country code, from its shipping address (SHP1). */
export type PlatformShippingPlace = { region: string | null; town: string | null; country: string | null };

export type PlatformLocation = { externalId: string; name: string; active: boolean };

/** A variant's stock at one location (SPD1). Quantities are whole numbers as decimal strings. */
export type PlatformStockLevel = {
  variantId: string;
  inventoryItemId: string;
  locationId: string;
  sku: string | null;
  productTitle: string | null;
  variantTitle: string | null;
  available: string;
  onHand: string;
};

export type PlatformDailyStats = {
  day: string;
  sessions: string | null;
  /** As Shopify sent it (a percentage). */
  conversionRate: string | null;
  orders: string | null;
  grossSales: string | null;
  netSales: string | null;
};

export type PlatformSalesBreakdown = {
  day: string;
  dimension: "product" | "channel";
  value: string;
  orders: string | null;
  grossSales: string | null;
  netSales: string | null;
};

/** A day's visits and sales from one source (SPD3a): the kind of source and its name, "(none)" where Shopify gives none. */
export type PlatformSourceStats = {
  day: string;
  source: string;
  name: string;
  sessions: string | null;
  orders: string | null;
  grossSales: string | null;
  netSales: string | null;
};

export type PlatformDiscount = {
  externalId: string;
  method: "code" | "automatic";
  title: string;
  discountType: string;
  valueType: "percentage" | "amount" | null;
  /** "10" for 10%, or an amount. */
  value: string | null;
  startsAt: string | null;
  endsAt: string | null;
  status: string | null;
  timesUsed: number | null;
};

export type PlatformGiftCardTransaction = {
  externalId: string;
  kind: "credit" | "debit" | "cash_out" | "other";
  /** Credits positive, debits and cash outs negative. */
  amount: string;
  processedAt: string;
};

/** A gift card: only the last characters of its code, never the code. */
export type PlatformGiftCard = {
  externalId: string;
  lastCharacters: string;
  initialValue: string;
  balance: string;
  currency: string | null;
  expiresOn: string | null;
  enabled: boolean;
  createdAt: string | null;
  deactivatedAt: string | null;
  transactions: PlatformGiftCardTransaction[];
  moreTransactions: boolean;
};

/** Which read-only parts to fetch this sync; statsDays null leaves stats out. */
/** A checkout started and not finished (SPD12): the customer by the platform's id only. */
export type PlatformAbandonedCheckout = {
  externalId: string;
  name: string | null;
  createdAt: string;
  updatedAt: string | null;
  /** Finished after all: an order was made. */
  completedAt: string | null;
  customerExternalId: string | null;
  total: string | null;
  currency: string | null;
  itemCount: number | null;
  discountCodes: string[];
  items: Array<{ title: string; quantity: number }>;
};

/** A customer's email sign-up and lifetime orders, as the platform says (SPD14). */
export type PlatformCustomerMarketing = {
  customerExternalId: string;
  emailState: string | null;
  emailStateChangedAt: string | null;
  ordersCount: number;
  amountSpent: string | null;
  currency: string | null;
  createdAt: string | null;
};

/** A piece of a shop page holding reviews (MKT42), and the product it's for when it's one product's. Written by the shop's customers: never shown as HTML. */
export type PlatformReviewWidget = { product: string | null; html: string };

export type ExtrasRequest = { stock: boolean; statsDays: number | null; discounts: boolean; giftCards: boolean; abandonedCheckouts?: boolean; customerMarketing?: boolean };

/** Null: not fetched (what's stored stays). */
export type ExtrasResult = {
  locations: PlatformLocation[] | null;
  stock: PlatformStockLevel[] | null;
  /** False when there were more stock items than are read in one sync. */
  stockComplete: boolean;
  stats: { daily: PlatformDailyStats[]; breakdown: PlatformSalesBreakdown[]; sources?: PlatformSourceStats[]; days: number } | null;
  discounts: PlatformDiscount[] | null;
  giftCards: PlatformGiftCard[] | null;
  abandonedCheckouts?: PlatformAbandonedCheckout[] | null;
  customerMarketing?: PlatformCustomerMarketing[] | null;
  notes: string[];
};

export type PlatformBalanceTransaction = {
  externalId: string;
  /** Shopify's ShopifyPaymentsTransactionType: CHARGE, REFUND, ADJUSTMENT, CHARGEBACK... */
  type: string;
  amount: string;
  fee: string;
  net: string;
  currency: string | null;
  orderName: string | null;
  adjustmentReason: string | null;
  test: boolean;
};

export type PlatformPayout = {
  externalId: string;
  issuedAt: string;
  /** SCHEDULED, IN_TRANSIT, PAID, FAILED, CANCELED. */
  status: string;
  /** DEPOSIT or WITHDRAWAL. */
  direction: string;
  net: string;
  currency: string;
  transactions: PlatformBalanceTransaction[];
  /** More balance transactions than were asked for. */
  incomplete: boolean;
};

export type OrdersRequest = {
  /** Orders changed since (exclusive of nothing: overlapping is fine, posting is idempotent). */
  updatedSince: string | null;
  /** Only orders processed on or after this instant. */
  processedFrom: string;
  /** Orders to fetch again whatever their change time (ones that stopped part way). */
  retryIds: string[];
  /** Read-only extras to ask for with each order (Shopify). */
  parts?: { discounts: boolean; fulfilments: boolean; fulfilmentOrders: boolean; sent?: boolean };
};

export type OrdersResult = {
  orders: PlatformOrder[];
  until: string | null;
  notes: string[];
  /** Whether the read reached the last changed order (false when it stopped at its page limit). */
  complete?: boolean;
};

export type PayoutsRequest = { issuedFrom: string; alreadyPosted: (externalId: string) => boolean };

export type PayoutsResult = { payouts: PlatformPayout[]; notes: string[] };

export type WebhookRecords =
  | { kind: "customers"; records: PlatformCustomer[] }
  | { kind: "variants"; records: PlatformVariant[] }
  /** An order changed or was refunded: the order is fetched again from the platform. */
  | { kind: "order"; orderId: string };

export type ConnectInput = {
  storeDomain: string;
  authMethod: string;
  credentials: Record<string, string>;
};

export interface SalesPlatformConnector {
  readonly platform: SalesPlatform;
  /** Whether the platform pays out itself (Shopify Payments); WooCommerce doesn't (WC6). */
  readonly hasPayouts: boolean;
  /** Whether orders' money goes where their payment method is mapped (WooCommerce) rather than to the clearing account. */
  readonly usesPaymentMethods: boolean;
  /** Whether it can sync customers and products (Shopify's stage 1); WooCommerce matches by email and SKU instead. */
  readonly syncsRecords: boolean;
  /** A delivery that only checks the address works (WooCommerce's ping when a webhook is made): answered, nothing done. */
  isPing?(headers: Headers, rawBody: Buffer): boolean;
  /** Checks what an admin typed: the store's address and the credentials. No network. */
  parseConnectInput(body: Record<string, unknown>): ConnectInput;
  /** A usable access token, asking the platform for a new one when needed. Network. */
  accessToken(context: ConnectorContext): Promise<{ token: AccessToken; renewed: boolean }>;
  /** Reads the store's name, currency and tax setting, and checks the access granted. Network. */
  checkStore(context: ConnectorContext, token: AccessToken): Promise<StoreInfo>;
  /** Customers and variants changed since the last sync. Network. */
  fetchChanges(context: ConnectorContext, token: AccessToken, request: ChangesRequest): Promise<Changes>;
  /** Orders changed since the last sync, with their lines, transactions and refunds (SPC11-SPC23). Network. */
  fetchOrders(context: ConnectorContext, token: AccessToken, request: OrdersRequest): Promise<OrdersResult>;
  /** One order, or null when the platform doesn't have it. Network. */
  fetchOrder(context: ConnectorContext, token: AccessToken, orderId: string, parts?: OrdersRequest["parts"]): Promise<PlatformOrder | null>;
  /** Where these orders are going (SHP3), by order ID; an order the platform doesn't have is left out. Network. */
  fetchShippingPlaces?(context: ConnectorContext, token: AccessToken, orderIds: readonly string[]): Promise<Map<string, PlatformShippingPlace>>;
  /** WKL2: the lines of orders read before lines were kept, a few at a time. An order the shop no longer has is left out. */
  fetchOrderLines?(context: ConnectorContext, token: AccessToken, orderIds: readonly string[]): Promise<Map<string, PlatformOrderLineState[]>>;
  /** Read-only extras: stock, shop stats, discounts, gift cards (Shopify only). Network. */
  fetchExtras?(context: ConnectorContext, token: AccessToken, request: ExtrasRequest): Promise<ExtrasResult>;
  /** Reviews as the store's review app keeps them (MKT42; Shopify only). Network. */
  fetchReviewWidgets?(context: ConnectorContext, token: AccessToken): Promise<PlatformReviewWidget[]>;
  /** Payouts issued since `issuedFrom` with their balance transactions (SPC15). Network. */
  fetchPayouts(context: ConnectorContext, token: AccessToken, request: PayoutsRequest): Promise<PayoutsResult>;
  /** Subscribes the platform's webhooks to `callbackUrl` (order topics too when `orders`); returns their IDs. Network. */
  registerWebhooks(context: ConnectorContext, token: AccessToken, callbackUrl: string, options?: { orders?: boolean }): Promise<string[]>;
  removeWebhooks(context: ConnectorContext, token: AccessToken, ids: readonly string[]): Promise<void>;
  /** The secret the platform signs webhooks with. */
  webhookSecret(credentials: Record<string, string>): string;
  /**
   * Checks a webhook delivery's signature against the raw body before
   * anything else. Null when it fails or isn't for this store.
   */
  checkWebhook(headers: Headers, rawBody: Buffer, secret: string, storeDomain: string): { deliveryId: string; topic: string } | null;
  /** The records in a verified delivery, or null for a topic Tohyee doesn't handle. */
  webhookRecords(topic: string, body: unknown): WebhookRecords | null;
}

/** The platform answered with an error (or couldn't be reached). */
export class PlatformError extends HttpError {
  /** The platform's HTTP status, or 0 when it couldn't be reached. */
  readonly platformStatus: number;
  constructor(platformStatus: number, message: string) {
    super(502, "platform_error", message);
    this.platformStatus = platformStatus;
  }

  /** The platform refused the credentials. */
  get refused(): boolean {
    return this.platformStatus === 400 || this.platformStatus === 401 || this.platformStatus === 403;
  }
}
