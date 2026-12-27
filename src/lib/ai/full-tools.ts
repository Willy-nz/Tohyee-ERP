import { createAccount, updateAccount } from "@/lib/accounts/service";
import { documentWithLineIds, type LineDocument, linesForEdit, type SavedLine } from "@/lib/ai/document-lines";
import { boundedLimit, CURSOR, pageAfter } from "@/lib/ai/limits";
import { type AiTool, DATE, type JsonSchema, schema, type ToolContext } from "@/lib/ai/tools";
import { AMOUNTS_MODE, DOCUMENT_LINES, editFields, ID, IDEMPOTENCY, idempotencyKey, SALES_DOCUMENT_LINES } from "@/lib/ai/write-tools";
import type { OrgTx } from "@/lib/db/org-transaction";
import { approvalNeededForAi } from "@/lib/approvals/requests";
import { createBudget, getBudget, listBudgets, setBudgetAmounts } from "@/lib/budgets/service";
import { applyCreditNote } from "@/lib/credit-notes/applications";
import { refundCreditNote } from "@/lib/credit-notes/refunds";
import { approveCreditNote, createCreditNote, getCreditNote, listCreditNotes, updateCreditNote } from "@/lib/credit-notes/service";
import { approveExpenseClaim, EXPENSE_CLAIM_STATUSES, getExpenseClaim, listExpenseClaims, recordExpenseClaimPayment } from "@/lib/expense-claims/service";
import { DEPRECIATION_METHODS } from "@/lib/fixed-assets/depreciation";
import { previewDepreciationRun, runDepreciation } from "@/lib/fixed-assets/runs";
import {
  createFixedAsset,
  createFixedAssetType,
  getFixedAsset,
  listFixedAssets,
  listFixedAssetTypes,
  updateFixedAsset,
  updateFixedAssetType,
} from "@/lib/fixed-assets/service";
import { applyOverpayment, listOverpayments, refundOverpayment } from "@/lib/invoices/overpayments";
import { ITEM_TYPES } from "@/lib/items/pricing";
import { createItem, getItem, listItems, updateItem } from "@/lib/items/service";
import { approvePurchaseOrder, PURCHASE_ORDER_STATUSES, createPurchaseOrder, getPurchaseOrder, listPurchaseOrders, updatePurchaseOrder } from "@/lib/purchase-orders/service";
import { createQuote, finaliseQuote, getQuote, listQuotes, QUOTE_FILTERS, updateQuote } from "@/lib/quotes/service";
import { BILL_DUE_RULES } from "@/lib/repeating/bill-rules";
import { REPEATING_STATUSES, SAVE_AS } from "@/lib/repeating/runner";
import { REPEAT_PERIODS } from "@/lib/repeating/schedule";
import { createRepeatingBill, getRepeatingBill, listRepeatingBills, updateRepeatingBill } from "@/lib/repeating/bills";
import { createRepeatingInvoice, DUE_RULES, getRepeatingInvoice, listRepeatingInvoices, updateRepeatingInvoice } from "@/lib/repeating/service";
import { approveSalesOrder, SALES_ORDER_STATUSES, createSalesOrder, getSalesOrder, listSalesOrders, updateSalesOrder } from "@/lib/sales-orders/service";
import { applySupplierCreditNote } from "@/lib/supplier-credit-notes/applications";
import { refundSupplierCreditNote } from "@/lib/supplier-credit-notes/refunds";
import {
  approveSupplierCreditNote,
  createSupplierCreditNote,
  getSupplierCreditNote,
  listSupplierCreditNotes,
  updateSupplierCreditNote,
} from "@/lib/supplier-credit-notes/service";
import { createTrackingCategory, createTrackingValue, getTrackingSetup, updateTrackingCategory, updateTrackingValue } from "@/lib/tracking/service";
import { roleAtLeast } from "@/lib/auth/roles";
import { setChartMapping } from "@/lib/consolidation/mapping";
import { ConflictError, ForbiddenError, ValidationError } from "@/lib/errors";
import { setTaxDetails, type TaxAsset, type TaxDetails, taxDetailsByAsset } from "@/lib/tax/income/assets";
import { TAX_DEPRECIATION_METHODS } from "@/lib/tax/income/depreciation";
import { requireId } from "@/lib/validation";

/**
 * Full access, outside banking (examples AIF1-AIF6): the day-to-day accounting a key's Owner can do, through the
 * same services as the screens. Never: deleting, voiding, archiving or
 * switching anything off (no tool takes `isActive`), rolling back a
 * depreciation run or disposing of an asset, payroll, lock dates, GST
 * filing, users, roles or settings. A bill, purchase order or expense claim
 * an approval rule covers is approved by people only (AW13). Lists are capped; ask with filters for more.
 *
 * Fixed asset types and an asset's tax details (Investment Boost) go through
 * the same services as the asset types page and the Income tax page, with
 * their checks (examples AIF7-AIF9).
 */

const MAX_LIST = 200;
const LIMIT: JsonSchema = { type: "integer", minimum: 1, maximum: MAX_LIST, description: `Default 50, at most ${MAX_LIST}. Pass nextCursor back as cursor for the next page.` };
const MONEY = (what: string): JsonSchema => ({ type: "string", description: `${what}, a decimal, e.g. "115.00".` });
const BANK_CODE: JsonSchema = { type: "string", description: "A bank or credit card account's code from list_accounts." };
const EXCHANGE_RATE: JsonSchema = { type: "string", description: "Only for another currency: base currency per 1 unit. Left out, the last rate used." };

/** One page of a list the service returns whole, by id. */
function page<T extends { id: string }>(rows: readonly T[], args: Record<string, unknown>) {
  return pageAfter(rows, (row) => row.id, args.cursor, boundedLimit(args.limit, 50, MAX_LIST));
}

/** A page from a service that pages by id: its rows, and nextCursor to pass back as cursor. */
function cursorPage<T>(rows: T[], nextBeforeId: string | null) {
  return { rows, more: nextBeforeId !== null, nextCursor: nextBeforeId };
}

/** An edit tool's run: lines kept by lineId, and the answer with the new lineIds. */
function editDocument<D extends { id: string; lines: readonly SavedLine[] }>(
  document: LineDocument,
  idName: string,
  fields: Record<string, JsonSchema>,
  load: (tx: OrgTx, id: string) => Promise<D>,
  update: (tx: OrgTx, id: unknown, input: Record<string, unknown>) => Promise<D>,
) {
  return async (tx: OrgTx, args: Record<string, unknown>) => {
    const input = pick(args, Object.keys(fields));
    const lines = await linesForEdit(tx, document, args[idName], idName, load, args);
    if (lines !== undefined) input.lines = lines;
    return documentWithLineIds(tx, document, await update(tx, args[idName], input));
  };
}

/** Just the named fields, so nothing else (such as isActive) reaches the service. */
function pick(args: Record<string, unknown>, names: readonly string[]): Record<string, unknown> {
  const picked: Record<string, unknown> = {};
  for (const name of names) if (args[name] !== undefined) picked[name] = args[name];
  return picked;
}

const APPLICATIONS = (document: "invoice" | "bill"): JsonSchema => ({
  type: "array",
  minItems: 1,
  maxItems: 100,
  items: {
    type: "object",
    properties: { [`${document}Id`]: { type: "string" }, amount: { type: "string" } },
    required: [`${document}Id`, "amount"],
  },
  description: `The ${document}s to apply it to and how much to each.`,
});
const REFUND_FIELDS: Record<string, JsonSchema> = {
  refundDate: DATE,
  amount: MONEY("How much"),
  bankAccountCode: BANK_CODE,
  reference: { type: "string" },
  exchangeRate: EXCHANGE_RATE,
  idempotencyKey: IDEMPOTENCY,
};
const REFUND_NAMES = ["refundDate", "amount", "bankAccountCode", "reference", "exchangeRate"] as const;

// Documents. Each field is passed to the screen's service, which checks it.
const QUOTE_FIELDS: Record<string, JsonSchema> = {
  contactId: ID("customer"),
  quoteDate: DATE,
  expiryDate: DATE,
  reference: { type: "string" },
  terms: { type: "string" },
  amountsMode: AMOUNTS_MODE,
  lines: SALES_DOCUMENT_LINES,
};
const SALES_ORDER_FIELDS: Record<string, JsonSchema> = {
  contactId: ID("customer"),
  orderDate: DATE,
  expectedDate: DATE,
  reference: { type: "string" },
  memo: { type: "string" },
  amountsMode: AMOUNTS_MODE,
  lines: SALES_DOCUMENT_LINES,
};
const PURCHASE_ORDER_FIELDS: Record<string, JsonSchema> = {
  contactId: ID("supplier"),
  orderDate: DATE,
  deliveryDate: DATE,
  deliveryAddress: { type: "string" },
  deliveryInstructions: { type: "string" },
  reference: { type: "string" },
  amountsMode: AMOUNTS_MODE,
  lines: DOCUMENT_LINES,
};
const CREDIT_NOTE_FIELDS: Record<string, JsonSchema> = {
  contactId: ID("customer"),
  creditNoteDate: DATE,
  reference: { type: "string" },
  amountsMode: AMOUNTS_MODE,
  lines: SALES_DOCUMENT_LINES,
  exchangeRate: EXCHANGE_RATE,
};
const SUPPLIER_CREDIT_NOTE_FIELDS: Record<string, JsonSchema> = {
  contactId: ID("supplier"),
  creditNoteDate: DATE,
  supplierCreditNoteNumber: { type: "string", description: "The supplier's own credit note number." },
  reference: { type: "string" },
  amountsMode: AMOUNTS_MODE,
  lines: DOCUMENT_LINES,
  exchangeRate: EXCHANGE_RATE,
};
const SCHEDULE_FIELDS: Record<string, JsonSchema> = {
  period: { type: "string", enum: [...REPEAT_PERIODS], description: "Repeats every `every` weeks or months." },
  every: { type: "integer", minimum: 1 },
  startDate: { ...DATE, description: "The first one's date." },
  endDate: { ...DATE, description: "Left out, it repeats until stopped." },
  dueDays: { type: "integer", minimum: 0 },
  saveAs: { type: "string", enum: [...SAVE_AS], description: "Whether each one is saved as a draft or approved." },
};
const REPEATING_INVOICE_FIELDS: Record<string, JsonSchema> = {
  contactId: ID("customer"),
  reference: { type: "string" },
  amountsMode: AMOUNTS_MODE,
  lines: SALES_DOCUMENT_LINES,
  ...SCHEDULE_FIELDS,
  dueRule: { type: "string", enum: [...DUE_RULES], description: "The customer's payment terms, or dueDays after each invoice's date." },
};
const REPEATING_BILL_FIELDS: Record<string, JsonSchema> = {
  contactId: ID("supplier"),
  supplierInvoiceNumber: { type: "string" },
  amountsMode: AMOUNTS_MODE,
  lines: DOCUMENT_LINES,
  ...SCHEDULE_FIELDS,
  dueRule: { type: "string", enum: [...BILL_DUE_RULES], description: "How each bill's due date is worked out, as on the repeating bill screen." },
};
const ITEM_FIELDS: Record<string, JsonSchema> = {
  code: { type: "string" },
  name: { type: "string" },
  description: { type: "string" },
  itemType: { type: "string", enum: [...ITEM_TYPES] },
  salePrice: MONEY("The sale price"),
  purchasePrice: MONEY("The purchase price"),
  incomeAccountCode: { type: "string" },
  purchaseAccountCode: { type: "string" },
  salesTaxCode: { type: ["string", "null"] },
  purchaseTaxCode: { type: ["string", "null"] },
};
const ACCOUNT_FIELDS: Record<string, JsonSchema> = {
  code: { type: "string" },
  name: { type: "string" },
  accountType: { type: "string", description: "As in list_accounts, e.g. expense, revenue, current_asset, bank." },
  description: { type: "string" },
  currencyCode: { type: ["string", "null"], description: "Only for a bank or credit card account in another currency." },
  defaultTaxCode: { type: ["string", "null"] },
  reportingName: { type: ["string", "null"], description: "Shown on financial reports and statements instead of the name; empty for the name." },
};
const ASSET_FIELDS: Record<string, JsonSchema> = {
  name: { type: "string" },
  description: { type: "string" },
  typeId: ID("fixed asset type (list_fixed_asset_types)"),
  purchaseDate: DATE,
  cost: MONEY("Its cost"),
  billLineId: { type: "string", description: "The bill line it was bought on, when there is one." },
  method: { type: "string", enum: [...DEPRECIATION_METHODS], description: "Diminishing value, straight line or none; left out, the type's." },
  rate: { type: "string", description: "A yearly percentage, e.g. \"20\"; left out, the type's." },
  residualValue: MONEY("Its residual value"),
  openingDate: { ...DATE, description: "Only for an asset brought in part way through its life." },
  openingAccumulatedDepreciation: MONEY("Depreciation already taken before the opening date"),
};

const TYPE_FIELDS: Record<string, JsonSchema> = {
  name: { type: "string" },
  assetAccountCode: { type: "string", description: "A fixed or non-current asset account's code (list_accounts) for the assets' cost." },
  accumulatedDepreciationAccountCode: { type: "string", description: "Another fixed or non-current asset account's code for accumulated depreciation." },
  depreciationExpenseAccountCode: { type: "string", description: "An expense account's code for depreciation." },
  method: { type: "string", enum: [...DEPRECIATION_METHODS], description: "The default book depreciation method for assets of this type." },
  rate: { type: ["string", "null"], description: "The default yearly %, e.g. \"30\"; none for no depreciation." },
};

const TAX_DETAIL_NAMES = ["method", "rate", "taxCost", "businessUsePercent", "availableOn", "newAsset", "investmentBoost", "openingIncomeYear", "openingAtv"] as const;
const TAX_DETAILS: JsonSchema = {
  type: "object",
  additionalProperties: false,
  description:
    "Its tax depreciation and Investment Boost, as on the Income tax page (owners and admins). On an edit, fields left out keep what's saved. Investment Boost is only for new (or new to New Zealand) assets first available for business use in New Zealand on or after 22 May 2025, depreciated by diminishing value or straight line.",
  properties: {
    method: { type: "string", enum: [...TAX_DEPRECIATION_METHODS], description: "Tax method: dv, sl, low_value (1,000.00 or less) or not_depreciable." },
    rate: { type: "string", description: "IRD's rate as a %, e.g. \"20\" (dv and sl only)." },
    taxCost: MONEY("Its cost for tax; left out, its cost"),
    businessUsePercent: { type: "string", description: "Left out, 100 (on an edit, what's saved). A change needs incomeYear." },
    incomeYear: { type: "integer", minimum: 2025, maximum: 2100, description: "On an edit that changes businessUsePercent: the income year it changes from. Earlier years keep theirs." },
    availableOn: { ...DATE, description: "When it was first available for use; left out, its purchase date." },
    newAsset: { type: "boolean", description: "New, or new to New Zealand. Needed for Investment Boost." },
    investmentBoost: { type: "boolean", description: "Claim Investment Boost: 20% of its tax cost in the income year it's first available." },
    openingIncomeYear: { type: ["integer", "null"], description: "Only for an asset with tax history before Tohyee: the income year openingAtv is at the start of." },
    openingAtv: { type: ["string", "null"], description: "Its adjusted tax value at the start of openingIncomeYear." },
    version: { type: "integer", description: "taxDetails.version from get_fixed_asset (0 when it has none). Needed on update_fixed_asset." },
  },
};

/** Income tax is for owners and admins, whatever the key's level. */
function canSeeTax(role: ToolContext["role"]): boolean {
  return roleAtLeast(role, "admin");
}

/** An asset with its tax details for owners and admins (null when it has none); others don't see them. */
function withTax<A extends { id: string }>(asset: A, details: Map<string, TaxDetails> | null) {
  return details ? { ...asset, taxDetails: details.get(asset.id) ?? null } : asset;
}

async function taxDetailsFor(tx: OrgTx, context: ToolContext, ids: readonly string[]): Promise<Map<string, TaxDetails> | null> {
  return canSeeTax(context.role) ? taxDetailsByAsset(tx, ids) : null;
}

/** Sets an asset's tax details through the Income tax page's service, keeping saved fields that aren't sent. */
async function saveTaxDetails(tx: OrgTx, context: ToolContext, assetId: string, input: unknown, version: unknown): Promise<TaxAsset> {
  if (!canSeeTax(context.role)) throw new ForbiddenError("Tax details are only for owners and admins, and this key's owner isn't one.");
  if (typeof input !== "object" || input === null || Array.isArray(input)) throw new ValidationError("taxDetails must be an object.");
  const unknown = Object.keys(input).filter((name) => name !== "version" && name !== "incomeYear" && !(TAX_DETAIL_NAMES as readonly string[]).includes(name));
  if (unknown.length > 0) throw new ValidationError(`taxDetails can't have ${unknown.join(", ")}. It takes ${TAX_DETAIL_NAMES.join(", ")}, incomeYear and version.`);
  const current = (await taxDetailsByAsset(tx, [assetId])).get(assetId);
  const saved: Record<string, unknown> = current ? Object.fromEntries(TAX_DETAIL_NAMES.map((name) => [name, current[name]])) : {};
  const sent = pick(input as Record<string, unknown>, TAX_DETAIL_NAMES);
  // The saved percentage is the latest year's: it isn't written into another year unasked.
  if ((input as Record<string, unknown>).incomeYear !== undefined && current && sent.businessUsePercent === undefined) {
    throw new ValidationError("Send businessUsePercent with incomeYear: it's the percentage from that year on.");
  }
  return setTaxDetails(tx, assetId, { ...saved, ...sent, method: sent.method ?? saved.method, incomeYear: (input as Record<string, unknown>).incomeYear, version });
}

/** What saving tax details answers with: the details and the figures for the income year it's first available. */
function taxAnswer(saved: TaxAsset) {
  return { taxDetails: saved.details, taxYear: saved.year };
}

/** Tools that only look: read-level ones any key sees, and expense claims for Full access (they're people's own spending). */
export const FULL_READ_TOOLS: readonly AiTool[] = [
  {
    name: "list_credit_notes",
    title: "Credit notes",
    level: "read",
    description: "Sales credit notes, newest first, with what's left to apply or refund. Filter by status (draft, approved, voided) or customer.",
    inputSchema: schema({ status: { type: "string", enum: ["draft", "approved", "voided"] }, contactId: ID("customer"), hasRemainingCredit: { type: "boolean" }, limit: LIMIT, cursor: CURSOR }),
    async run(tx, args) {
      const result = await listCreditNotes(tx, { status: args.status, contactId: args.contactId, hasRemainingCredit: args.hasRemainingCredit, beforeId: args.cursor, limit: boundedLimit(args.limit, 50, MAX_LIST) });
      const { rows, ...rest } = cursorPage(result.creditNotes, result.nextBeforeId);
      return { creditNotes: rows, ...rest };
    },
  },
  {
    name: "get_credit_note",
    title: "One credit note",
    level: "read",
    description: "One sales credit note with its lines.",
    inputSchema: schema({ creditNoteId: ID("credit note") }, ["creditNoteId"]),
    run: async (tx, args) => documentWithLineIds(tx, "credit_note", await getCreditNote(tx, args.creditNoteId)),
  },
  {
    name: "list_supplier_credit_notes",
    title: "Supplier credit notes",
    level: "read",
    description: "Credit notes from suppliers, newest first. Filter by status or supplier.",
    inputSchema: schema({ status: { type: "string", enum: ["draft", "approved", "voided"] }, contactId: ID("supplier"), hasRemainingCredit: { type: "boolean" }, limit: LIMIT, cursor: CURSOR }),
    async run(tx, args) {
      const result = await listSupplierCreditNotes(tx, { status: args.status, contactId: args.contactId, hasRemainingCredit: args.hasRemainingCredit, beforeId: args.cursor, limit: boundedLimit(args.limit, 50, MAX_LIST) });
      const { rows, ...rest } = cursorPage(result.creditNotes, result.nextBeforeId);
      return { creditNotes: rows, ...rest };
    },
  },
  {
    name: "get_supplier_credit_note",
    title: "One supplier credit note",
    level: "read",
    description: "One supplier credit note with its lines.",
    inputSchema: schema({ creditNoteId: ID("supplier credit note") }, ["creditNoteId"]),
    run: async (tx, args) => documentWithLineIds(tx, "supplier_credit_note", await getSupplierCreditNote(tx, args.creditNoteId)),
  },
  {
    name: "list_overpayments",
    title: "Customer overpayments",
    level: "read",
    description: "Customer payments that paid more than was due, with what's left to apply or refund.",
    inputSchema: schema({ contactId: ID("customer"), hasRemainingCredit: { type: "boolean" }, limit: LIMIT, cursor: CURSOR }),
    async run(tx, args) {
      const { rows, ...rest } = page(await listOverpayments(tx, { contactId: args.contactId, hasRemainingCredit: args.hasRemainingCredit }), args);
      return { overpayments: rows, ...rest };
    },
  },
  {
    name: "list_quotes",
    title: "Quotes",
    level: "read",
    description: "Quotes, newest first. Filter by status or customer.",
    inputSchema: schema({ status: { type: "string", enum: [...QUOTE_FILTERS] }, contactId: ID("customer"), limit: LIMIT, cursor: CURSOR }),
    async run(tx, args) {
      const result = await listQuotes(tx, { status: args.status, contactId: args.contactId, beforeId: args.cursor, limit: boundedLimit(args.limit, 50, MAX_LIST) });
      const { rows, ...rest } = cursorPage(result.quotes, result.nextBeforeId);
      return { quotes: rows, ...rest };
    },
  },
  {
    name: "get_quote",
    title: "One quote",
    level: "read",
    description: "One quote with its lines.",
    inputSchema: schema({ quoteId: ID("quote") }, ["quoteId"]),
    run: async (tx, args) => documentWithLineIds(tx, "quote", await getQuote(tx, args.quoteId)),
  },
  {
    name: "list_sales_orders",
    title: "Sales orders",
    level: "read",
    description: "Sales orders, newest first. Filter by status or customer.",
    inputSchema: schema({ status: { type: "string", enum: [...SALES_ORDER_STATUSES] }, contactId: ID("customer"), limit: LIMIT, cursor: CURSOR }),
    async run(tx, args) {
      const result = await listSalesOrders(tx, { status: args.status, contactId: args.contactId, beforeId: args.cursor, limit: boundedLimit(args.limit, 50, MAX_LIST) });
      const { rows, ...rest } = cursorPage(result.salesOrders, result.nextBeforeId);
      return { salesOrders: rows, ...rest };
    },
  },
  {
    name: "get_sales_order",
    title: "One sales order",
    level: "read",
    description: "One sales order with its lines.",
    inputSchema: schema({ salesOrderId: ID("sales order") }, ["salesOrderId"]),
    run: async (tx, args) => documentWithLineIds(tx, "sales_order", await getSalesOrder(tx, args.salesOrderId)),
  },
  {
    name: "list_purchase_orders",
    title: "Purchase orders",
    level: "read",
    description: "Purchase orders, newest first. Filter by status or supplier.",
    inputSchema: schema({ status: { type: "string", enum: [...PURCHASE_ORDER_STATUSES] }, contactId: ID("supplier"), limit: LIMIT, cursor: CURSOR }),
    async run(tx, args) {
      const result = await listPurchaseOrders(tx, { status: args.status, contactId: args.contactId, beforeId: args.cursor, limit: boundedLimit(args.limit, 50, MAX_LIST) });
      const { rows, ...rest } = cursorPage(result.purchaseOrders, result.nextBeforeId);
      return { purchaseOrders: rows, ...rest };
    },
  },
  {
    name: "get_purchase_order",
    title: "One purchase order",
    level: "read",
    description: "One purchase order with its lines.",
    inputSchema: schema({ purchaseOrderId: ID("purchase order") }, ["purchaseOrderId"]),
    run: async (tx, args) => documentWithLineIds(tx, "purchase_order", await getPurchaseOrder(tx, args.purchaseOrderId)),
  },
  {
    name: "list_repeating_invoices",
    title: "Repeating invoices",
    level: "read",
    description: "Repeating invoice templates and when each next runs.",
    inputSchema: schema({ status: { type: "string", enum: [...REPEATING_STATUSES] }, contactId: ID("customer"), limit: LIMIT, cursor: CURSOR }),
    async run(tx, args) {
      const { rows, ...rest } = page((await listRepeatingInvoices(tx, { status: args.status, contactId: args.contactId })).repeatingInvoices, args);
      return { repeatingInvoices: rows, ...rest };
    },
  },
  {
    name: "get_repeating_invoice",
    title: "One repeating invoice",
    level: "read",
    description: "One repeating invoice template with its lines and schedule.",
    inputSchema: schema({ repeatingInvoiceId: ID("repeating invoice") }, ["repeatingInvoiceId"]),
    run: async (tx, args) => documentWithLineIds(tx, "repeating_invoice", await getRepeatingInvoice(tx, args.repeatingInvoiceId)),
  },
  {
    name: "list_repeating_bills",
    title: "Repeating bills",
    level: "read",
    description: "Repeating bill templates and when each next runs.",
    inputSchema: schema({ status: { type: "string", enum: [...REPEATING_STATUSES] }, contactId: ID("supplier"), limit: LIMIT, cursor: CURSOR }),
    async run(tx, args) {
      const { rows, ...rest } = page((await listRepeatingBills(tx, { status: args.status, contactId: args.contactId })).repeatingBills, args);
      return { repeatingBills: rows, ...rest };
    },
  },
  {
    name: "get_repeating_bill",
    title: "One repeating bill",
    level: "read",
    description: "One repeating bill template with its lines and schedule.",
    inputSchema: schema({ repeatingBillId: ID("repeating bill") }, ["repeatingBillId"]),
    run: async (tx, args) => documentWithLineIds(tx, "repeating_bill", await getRepeatingBill(tx, args.repeatingBillId)),
  },
  {
    name: "list_items",
    title: "Items",
    level: "read",
    description: "Products and services with their prices, accounts and GST codes.",
    inputSchema: schema({ search: { type: "string" }, includeArchived: { type: "boolean" }, limit: LIMIT, cursor: CURSOR }),
    async run(tx, args) {
      const list = await listItems(tx, { search: args.search, includeArchived: args.includeArchived === true });
      const { rows, ...rest } = page(list.items, args);
      return { items: rows, ...rest };
    },
  },
  {
    name: "get_item",
    title: "One item",
    level: "read",
    description: "One product or service.",
    inputSchema: schema({ itemId: ID("item") }, ["itemId"]),
    run: (tx, args) => getItem(tx, args.itemId),
  },
  {
    name: "list_tracking",
    title: "Tracking categories",
    level: "read",
    description: "Tracking categories (e.g. Region) and their options.",
    inputSchema: schema({ limit: LIMIT, cursor: CURSOR }),
    async run(tx, args) {
      const setup = await getTrackingSetup(tx);
      const { rows, ...rest } = page(setup.categories, args);
      return { advancedFeatures: setup.advancedFeatures, categories: rows, ...rest };
    },
  },
  {
    name: "list_fixed_assets",
    title: "Fixed assets",
    level: "read",
    description:
      "The fixed asset register: each asset's cost, depreciation so far and book value. For owners and admins, also taxDetails (tax method and rate, and investmentBoost), or null when it has none.",
    inputSchema: schema({ status: { type: "string", enum: ["registered", "disposed", "archived", "all"], description: "Default registered." }, limit: LIMIT, cursor: CURSOR }),
    async run(tx, args, context) {
      const { rows, ...rest } = page(await listFixedAssets(tx, { status: args.status }), args);
      const details = await taxDetailsFor(tx, context, rows.map((row) => row.id));
      return { assets: rows.map((row) => withTax(row, details)), ...rest };
    },
  },
  {
    name: "get_fixed_asset",
    title: "One fixed asset",
    level: "read",
    description: "One fixed asset with its depreciation. For owners and admins, also taxDetails (tax method and rate, investmentBoost and version), or null when it has none.",
    inputSchema: schema({ assetId: ID("fixed asset") }, ["assetId"]),
    async run(tx, args, context) {
      const asset = await getFixedAsset(tx, args.assetId);
      return withTax(asset, await taxDetailsFor(tx, context, [asset.id]));
    },
  },
  {
    name: "list_fixed_asset_types",
    title: "Fixed asset types",
    level: "read",
    description: "Fixed asset types with their accounts and default depreciation.",
    inputSchema: schema({ limit: LIMIT, cursor: CURSOR }),
    async run(tx, args) {
      const { rows, ...rest } = page(await listFixedAssetTypes(tx), args);
      return { types: rows, ...rest };
    },
  },
  {
    name: "preview_depreciation",
    title: "Preview a depreciation run",
    level: "read",
    description: "What a depreciation run up to a month end would post, without posting it.",
    inputSchema: schema({ periodEnd: { ...DATE, description: "A month end." } }, ["periodEnd"]),
    run: (tx, args) => previewDepreciationRun(tx, args.periodEnd),
  },
  {
    name: "list_budgets",
    title: "Budgets",
    level: "read",
    description: "Budgets (not archived ones).",
    inputSchema: schema({ limit: LIMIT, cursor: CURSOR }),
    async run(tx, args) {
      const { rows, ...rest } = page(await listBudgets(tx), args);
      return { budgets: rows, ...rest };
    },
  },
  {
    name: "get_budget",
    title: "One budget",
    level: "read",
    description: "A budget's amounts by account and month, and budget.version (send it back with set_budget_amounts).",
    inputSchema: schema({ budgetId: ID("budget"), from: { type: "string", description: "First month, YYYY-MM." }, months: { type: "integer", minimum: 1, maximum: 24 } }, ["budgetId"]),
    run: (tx, args) => getBudget(tx, args.budgetId, { from: args.from, months: args.months }),
  },
  {
    name: "list_expense_claims",
    title: "Expense claims",
    level: "full",
    readOnly: true,
    description: "Expense claims, filtered by status.",
    inputSchema: schema({ status: { type: "string", enum: [...EXPENSE_CLAIM_STATUSES] }, limit: LIMIT, cursor: CURSOR }),
    async run(tx, args) {
      const { rows, ...rest } = page(await listExpenseClaims(tx, { status: args.status }), args);
      return { claims: rows, ...rest };
    },
  },
  {
    name: "get_expense_claim",
    title: "One expense claim",
    level: "full",
    readOnly: true,
    description: "One expense claim with its lines.",
    inputSchema: schema({ claimId: ID("expense claim") }, ["claimId"]),
    run: (tx, args) => getExpenseClaim(tx, args.claimId),
  },
];

export const FULL_WRITE_TOOLS: readonly AiTool[] = [
  // Sales.
  {
    name: "create_quote",
    title: "Make a quote",
    level: "full",
    description: "Makes a draft quote. Nothing is posted by quotes.",
    inputSchema: schema({ ...QUOTE_FIELDS, idempotencyKey: IDEMPOTENCY }, ["contactId", "quoteDate", "amountsMode", "lines"]),
    run: (tx, args, context) => createQuote(tx, { ...pick(args, Object.keys(QUOTE_FIELDS)), source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey) }),
  },
  {
    name: "update_quote",
    title: "Edit a quote",
    level: "full",
    description: "Edits a draft quote. Lines are kept by lineId (from get_quote); only the line fields sent change.",
    inputSchema: schema({ quoteId: ID("quote"), ...editFields(QUOTE_FIELDS) }, ["quoteId"]),
    run: editDocument("quote", "quoteId", QUOTE_FIELDS, getQuote, updateQuote),
  },
  {
    name: "finalise_quote",
    title: "Finalise a quote",
    level: "full",
    description: "Gives a draft quote its number so it can be sent. Posts nothing.",
    inputSchema: schema({ quoteId: ID("quote"), idempotencyKey: IDEMPOTENCY }, ["quoteId"]),
    run: (tx, args, context) => finaliseQuote(tx, args.quoteId, { source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey) }),
  },
  {
    name: "create_sales_order",
    title: "Make a sales order",
    level: "full",
    description: "Makes a draft sales order. Posts nothing.",
    inputSchema: schema({ ...SALES_ORDER_FIELDS, idempotencyKey: IDEMPOTENCY }, ["contactId", "orderDate", "amountsMode", "lines"]),
    run: (tx, args, context) => createSalesOrder(tx, { ...pick(args, Object.keys(SALES_ORDER_FIELDS)), source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey) }),
  },
  {
    name: "update_sales_order",
    title: "Edit a sales order",
    level: "full",
    description: "Edits a draft sales order. Lines are kept by lineId (from get_sales_order); only the line fields sent change.",
    inputSchema: schema({ salesOrderId: ID("sales order"), ...editFields(SALES_ORDER_FIELDS) }, ["salesOrderId"]),
    run: editDocument("sales_order", "salesOrderId", SALES_ORDER_FIELDS, getSalesOrder, updateSalesOrder),
  },
  {
    name: "approve_sales_order",
    title: "Approve a sales order",
    level: "full",
    description: "Approves a draft sales order. Posts nothing.",
    inputSchema: schema({ salesOrderId: ID("sales order"), idempotencyKey: IDEMPOTENCY }, ["salesOrderId"]),
    run: (tx, args, context) => approveSalesOrder(tx, args.salesOrderId, { source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey) }),
  },
  {
    name: "create_credit_note",
    title: "Make a credit note",
    level: "full",
    description: "Makes a draft sales credit note for a customer. Posts nothing until approved.",
    inputSchema: schema({ ...CREDIT_NOTE_FIELDS, idempotencyKey: IDEMPOTENCY }, ["contactId", "creditNoteDate", "amountsMode", "lines"]),
    run: (tx, args, context) => createCreditNote(tx, { ...pick(args, Object.keys(CREDIT_NOTE_FIELDS)), source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey) }),
  },
  {
    name: "update_credit_note",
    title: "Edit a credit note",
    level: "full",
    description: "Edits a draft sales credit note. Lines are kept by lineId (from get_credit_note); only the line fields sent change.",
    inputSchema: schema({ creditNoteId: ID("credit note"), ...editFields(CREDIT_NOTE_FIELDS) }, ["creditNoteId"]),
    run: editDocument("credit_note", "creditNoteId", CREDIT_NOTE_FIELDS, getCreditNote, updateCreditNote),
  },
  {
    name: "approve_credit_note",
    title: "Approve a credit note",
    level: "full",
    description: "Approves a draft sales credit note: it's numbered and posted (Dr sales and GST / Cr accounts receivable).",
    inputSchema: schema({ creditNoteId: ID("credit note"), idempotencyKey: IDEMPOTENCY }, ["creditNoteId"]),
    run: (tx, args, context) => approveCreditNote(tx, args.creditNoteId, { source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey) }),
  },
  {
    name: "apply_credit_note",
    title: "Apply a credit note",
    level: "full",
    description: "Applies an approved credit note's credit to the customer's invoices, reducing what they owe.",
    inputSchema: schema({ creditNoteId: ID("credit note"), applicationDate: DATE, applications: APPLICATIONS("invoice"), idempotencyKey: IDEMPOTENCY }, ["creditNoteId", "applicationDate", "applications"]),
    run: (tx, args, context) =>
      applyCreditNote(tx, args.creditNoteId, { source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey), applicationDate: args.applicationDate, applications: args.applications }),
  },
  {
    name: "refund_credit_note",
    title: "Refund a credit note",
    level: "full",
    description: "Records money paid back to a customer for an approved credit note, from a bank account.",
    inputSchema: schema({ creditNoteId: ID("credit note"), ...REFUND_FIELDS }, ["creditNoteId", "refundDate", "amount", "bankAccountCode"]),
    run: (tx, args, context) =>
      refundCreditNote(tx, args.creditNoteId, { ...pick(args, REFUND_NAMES), source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey), refundDate: args.refundDate, amount: args.amount, bankAccountCode: args.bankAccountCode }),
  },
  {
    name: "apply_overpayment",
    title: "Apply an overpayment",
    level: "full",
    description: "Applies what's left of a customer's overpayment (list_overpayments) to their invoices.",
    inputSchema: schema({ paymentId: ID("overpayment"), applicationDate: DATE, applications: APPLICATIONS("invoice"), idempotencyKey: IDEMPOTENCY }, ["paymentId", "applicationDate", "applications"]),
    run: (tx, args, context) =>
      applyOverpayment(tx, args.paymentId, { source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey), applicationDate: args.applicationDate, applications: args.applications }),
  },
  {
    name: "refund_overpayment",
    title: "Refund an overpayment",
    level: "full",
    description: "Records money paid back to a customer for their overpayment, from a bank account.",
    inputSchema: schema({ paymentId: ID("overpayment"), ...REFUND_FIELDS }, ["paymentId", "refundDate", "amount", "bankAccountCode"]),
    run: (tx, args, context) =>
      refundOverpayment(tx, args.paymentId, { ...pick(args, REFUND_NAMES), source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey), refundDate: args.refundDate, amount: args.amount, bankAccountCode: args.bankAccountCode }),
  },
  {
    name: "create_repeating_invoice",
    title: "Make a repeating invoice",
    level: "full",
    description: "Makes a repeating invoice template. Each invoice it makes is saved as saveAs says.",
    inputSchema: schema({ ...REPEATING_INVOICE_FIELDS, idempotencyKey: IDEMPOTENCY }, ["contactId", "amountsMode", "lines", "period", "every", "startDate"]),
    run: (tx, args, context) =>
      createRepeatingInvoice(tx, { ...pick(args, Object.keys(REPEATING_INVOICE_FIELDS)), source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey) }),
  },
  {
    name: "update_repeating_invoice",
    title: "Edit a repeating invoice",
    level: "full",
    description: "Edits a repeating invoice template (not pause or stop it; that's for people). Lines are kept by lineId (from get_repeating_invoice).",
    inputSchema: schema({ repeatingInvoiceId: ID("repeating invoice"), ...editFields(REPEATING_INVOICE_FIELDS) }, ["repeatingInvoiceId"]),
    run: editDocument("repeating_invoice", "repeatingInvoiceId", REPEATING_INVOICE_FIELDS, getRepeatingInvoice, updateRepeatingInvoice),
  },

  // Purchases.
  {
    name: "create_purchase_order",
    title: "Make a purchase order",
    level: "full",
    description: "Makes a draft purchase order. Posts nothing.",
    inputSchema: schema({ ...PURCHASE_ORDER_FIELDS, idempotencyKey: IDEMPOTENCY }, ["contactId", "orderDate", "amountsMode", "lines"]),
    run: (tx, args, context) =>
      createPurchaseOrder(tx, { ...pick(args, Object.keys(PURCHASE_ORDER_FIELDS)), source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey) }),
  },
  {
    name: "update_purchase_order",
    title: "Edit a purchase order",
    level: "full",
    description: "Edits a draft purchase order. Lines are kept by lineId (from get_purchase_order); only the line fields sent change.",
    inputSchema: schema({ purchaseOrderId: ID("purchase order"), ...editFields(PURCHASE_ORDER_FIELDS) }, ["purchaseOrderId"]),
    run: editDocument("purchase_order", "purchaseOrderId", PURCHASE_ORDER_FIELDS, getPurchaseOrder, updatePurchaseOrder),
  },
  {
    name: "approve_purchase_order",
    title: "Approve a purchase order",
    level: "full",
    description: "Approves a draft purchase order. One an approval rule covers is for people to approve (submit_for_approval instead).",
    inputSchema: schema({ purchaseOrderId: ID("purchase order"), idempotencyKey: IDEMPOTENCY }, ["purchaseOrderId"]),
    async run(tx, args, context) {
      const needed = await approvalNeededForAi(tx, "purchase_order", requireId(args.purchaseOrderId, "purchaseOrderId"));
      if (needed) throw new ConflictError(needed);
      return approvePurchaseOrder(tx, args.purchaseOrderId, { source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey) });
    },
  },
  {
    name: "create_supplier_credit_note",
    title: "Make a supplier credit note",
    level: "full",
    description: "Makes a draft credit note from a supplier. Posts nothing until approved.",
    inputSchema: schema({ ...SUPPLIER_CREDIT_NOTE_FIELDS, idempotencyKey: IDEMPOTENCY }, ["contactId", "creditNoteDate", "amountsMode", "lines"]),
    run: (tx, args, context) =>
      createSupplierCreditNote(tx, { ...pick(args, Object.keys(SUPPLIER_CREDIT_NOTE_FIELDS)), source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey) }),
  },
  {
    name: "update_supplier_credit_note",
    title: "Edit a supplier credit note",
    level: "full",
    description: "Edits a draft supplier credit note. Lines are kept by lineId (from get_supplier_credit_note); only the line fields sent change.",
    inputSchema: schema({ creditNoteId: ID("supplier credit note"), ...editFields(SUPPLIER_CREDIT_NOTE_FIELDS) }, ["creditNoteId"]),
    run: editDocument("supplier_credit_note", "creditNoteId", SUPPLIER_CREDIT_NOTE_FIELDS, getSupplierCreditNote, updateSupplierCreditNote),
  },
  {
    name: "approve_supplier_credit_note",
    title: "Approve a supplier credit note",
    level: "full",
    description: "Approves a draft supplier credit note: it's posted (Dr accounts payable / Cr expense and GST).",
    inputSchema: schema({ creditNoteId: ID("supplier credit note"), idempotencyKey: IDEMPOTENCY }, ["creditNoteId"]),
    run: (tx, args, context) => approveSupplierCreditNote(tx, args.creditNoteId, { source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey) }),
  },
  {
    name: "apply_supplier_credit_note",
    title: "Apply a supplier credit note",
    level: "full",
    description: "Applies an approved supplier credit note to that supplier's bills, reducing what you owe.",
    inputSchema: schema({ creditNoteId: ID("supplier credit note"), applicationDate: DATE, applications: APPLICATIONS("bill"), idempotencyKey: IDEMPOTENCY }, ["creditNoteId", "applicationDate", "applications"]),
    run: (tx, args, context) =>
      applySupplierCreditNote(tx, args.creditNoteId, { source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey), applicationDate: args.applicationDate, applications: args.applications }),
  },
  {
    name: "refund_supplier_credit_note",
    title: "Record a supplier refund",
    level: "full",
    description: "Records money a supplier paid back for an approved supplier credit note, into a bank account.",
    inputSchema: schema({ creditNoteId: ID("supplier credit note"), ...REFUND_FIELDS }, ["creditNoteId", "refundDate", "amount", "bankAccountCode"]),
    run: (tx, args, context) =>
      refundSupplierCreditNote(tx, args.creditNoteId, { ...pick(args, REFUND_NAMES), source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey), refundDate: args.refundDate, amount: args.amount, bankAccountCode: args.bankAccountCode }),
  },
  {
    name: "create_repeating_bill",
    title: "Make a repeating bill",
    level: "full",
    description: "Makes a repeating bill template. Each bill it makes is saved as saveAs says; one an approval rule covers is submitted for people to approve (AW14).",
    inputSchema: schema({ ...REPEATING_BILL_FIELDS, idempotencyKey: IDEMPOTENCY }, ["contactId", "amountsMode", "lines", "period", "every", "startDate"]),
    run: (tx, args, context) =>
      createRepeatingBill(tx, { ...pick(args, Object.keys(REPEATING_BILL_FIELDS)), source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey) }),
  },
  {
    name: "update_repeating_bill",
    title: "Edit a repeating bill",
    level: "full",
    description: "Edits a repeating bill template (not pause or stop it; that's for people). Lines are kept by lineId (from get_repeating_bill).",
    inputSchema: schema({ repeatingBillId: ID("repeating bill"), ...editFields(REPEATING_BILL_FIELDS) }, ["repeatingBillId"]),
    run: editDocument("repeating_bill", "repeatingBillId", REPEATING_BILL_FIELDS, getRepeatingBill, updateRepeatingBill),
  },
  {
    name: "approve_expense_claim",
    title: "Approve an expense claim",
    level: "full",
    description: "Approves a submitted expense claim, which posts it. One an approval rule covers is for people to approve.",
    inputSchema: schema({ claimId: ID("expense claim"), claimDate: { ...DATE, description: "The date it's posted on, as on the screen." }, idempotencyKey: IDEMPOTENCY }, ["claimId", "claimDate"]),
    async run(tx, args, context) {
      const needed = await approvalNeededForAi(tx, "expense_claim", requireId(args.claimId, "claimId"));
      if (needed) throw new ConflictError(needed);
      return approveExpenseClaim(tx, context.role, args.claimId, { source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey), claimDate: args.claimDate });
    },
  },
  {
    name: "record_expense_claim_payment",
    title: "Pay an expense claim",
    level: "full",
    description: "Records paying back an approved expense claim, from a bank account.",
    inputSchema: schema(
      { claimId: ID("expense claim"), paymentDate: DATE, amount: MONEY("How much"), bankAccountCode: BANK_CODE, reference: { type: "string" }, idempotencyKey: IDEMPOTENCY },
      ["claimId", "paymentDate", "amount", "bankAccountCode"],
    ),
    run: (tx, args, context) =>
      recordExpenseClaimPayment(tx, context.role, args.claimId, {
        source: context.source,
        idempotencyKey: idempotencyKey(args.idempotencyKey),
        paymentDate: args.paymentDate,
        amount: args.amount,
        bankAccountCode: args.bankAccountCode,
        reference: args.reference,
      }),
  },

  // Set-up.
  {
    name: "create_item",
    title: "Add an item",
    level: "full",
    description: "Adds a product or service with its prices, accounts and GST codes.",
    inputSchema: schema({ ...ITEM_FIELDS, idempotencyKey: IDEMPOTENCY }, ["code", "name"]),
    run: (tx, args, context) => createItem(tx, { ...pick(args, Object.keys(ITEM_FIELDS)), source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey) }),
  },
  {
    name: "update_item",
    title: "Edit an item",
    level: "full",
    description: "Edits a product or service (not archive it).",
    inputSchema: schema({ itemId: ID("item"), ...ITEM_FIELDS }, ["itemId"]),
    run: (tx, args) => updateItem(tx, args.itemId, pick(args, Object.keys(ITEM_FIELDS))),
  },
  {
    name: "create_tracking_category",
    title: "Add a tracking category",
    level: "full",
    description: "Adds a tracking category, e.g. Region.",
    inputSchema: schema({ name: { type: "string" }, isRequired: { type: "boolean" } }, ["name"]),
    run: (tx, args) => createTrackingCategory(tx, { name: args.name, isRequired: args.isRequired }),
  },
  {
    name: "update_tracking_category",
    title: "Rename a tracking category",
    level: "full",
    description: "Renames a tracking category or changes whether it's required (not switch it off).",
    inputSchema: schema({ categoryId: ID("tracking category"), name: { type: "string" }, isRequired: { type: "boolean" } }, ["categoryId"]),
    run: (tx, args) => updateTrackingCategory(tx, args.categoryId, { name: args.name, isRequired: args.isRequired }),
  },
  {
    name: "create_tracking_option",
    title: "Add a tracking option",
    level: "full",
    description: "Adds an option to a tracking category, e.g. Otago under Region.",
    inputSchema: schema({ categoryId: ID("tracking category"), name: { type: "string" }, parentId: ID("parent option") }, ["categoryId", "name"]),
    run: (tx, args) => createTrackingValue(tx, { categoryId: args.categoryId, name: args.name, parentId: args.parentId }),
  },
  {
    name: "update_tracking_option",
    title: "Rename a tracking option",
    level: "full",
    description: "Renames or moves a tracking option (not switch it off).",
    inputSchema: schema({ optionId: ID("tracking option"), name: { type: "string" }, parentId: ID("parent option") }, ["optionId"]),
    run: (tx, args) => updateTrackingValue(tx, args.optionId, { name: args.name, parentId: args.parentId }),
  },
  {
    name: "create_account",
    title: "Add an account",
    level: "full",
    description: "Adds an account to the chart of accounts. Check list_accounts first: codes must be new.",
    inputSchema: schema(ACCOUNT_FIELDS, ["code", "name", "accountType"]),
    run: (tx, args) => createAccount(tx, { code: args.code, name: args.name, accountType: args.accountType, ...pick(args, ["description", "currencyCode", "defaultTaxCode", "reportingName"]) }),
  },
  {
    name: "update_account",
    title: "Edit an account",
    level: "full",
    description: "Edits an account's code, name, type, description, reporting name or default GST code (not archive it).",
    inputSchema: schema({ accountId: ID("account"), ...ACCOUNT_FIELDS }, ["accountId"]),
    run: (tx, args) => updateAccount(tx, args.accountId, pick(args, Object.keys(ACCOUNT_FIELDS))),
  },
  {
    name: "create_budget",
    title: "Make a budget",
    level: "full",
    description: "Makes an empty budget, optionally for one tracking option. Fill it with set_budget_amounts.",
    inputSchema: schema({ name: { type: "string" }, trackingValueId: ID("tracking option"), idempotencyKey: IDEMPOTENCY }, ["name"]),
    run: (tx, args, context) =>
      createBudget(tx, { source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey), name: args.name, trackingValueId: args.trackingValueId }),
  },
  {
    name: "set_budget_amounts",
    title: "Set budget amounts",
    level: "full",
    description: "Sets a budget's amounts by account and month. Send budget.version from get_budget; if someone changed it since, it's refused.",
    inputSchema: schema(
      {
        budgetId: ID("budget"),
        version: { type: "integer", description: "budget.version from get_budget." },
        amounts: {
          type: "array",
          maxItems: 2000,
          items: { type: "object", properties: { accountCode: { type: "string" }, month: { type: "string", description: "YYYY-MM" }, amount: { type: "string" } }, required: ["accountCode", "month", "amount"] },
        },
      },
      ["budgetId", "version", "amounts"],
    ),
    run: (tx, args) => setBudgetAmounts(tx, args.budgetId, { version: args.version, amounts: args.amounts }),
  },
  {
    name: "set_consolidation_chart_mapping",
    title: "Set a group's chart mapping",
    level: "full",
    description:
      "Sends accounts of one organisation in a consolidation group (not the parent) to the parent's accounts, so they add up on the parent's lines in the group's reports whatever their own codes. Read get_consolidation_chart_mapping first for the account ids. Each account goes to a parent account of the same accountClass, or parentAccountId null puts it back on its own code. Only the accounts named change, and nothing in any organisation's books does. The key's owner must be an admin or owner of every organisation in the group. Map only what you're sure is the same thing: tell the person which ones you weren't sure of instead of guessing.",
    inputSchema: schema(
      {
        groupId: { type: "string", description: "From list_consolidations." },
        organisationId: { type: "string", description: "The member whose accounts these are (not the parent)." },
        maps: {
          type: "array",
          maxItems: 2000,
          items: {
            type: "object",
            properties: { accountId: { type: "string", description: "The member's account." }, parentAccountId: { type: ["string", "null"], description: "The parent's account, or null for the account's own code." } },
            required: ["accountId", "parentAccountId"],
          },
        },
      },
      ["groupId", "organisationId", "maps"],
    ),
    async run(tx, args) {
      if (!tx.actor.userId) throw new ConflictError("This key has no person behind it, so it can't change a consolidation group.");
      const mapping = await setChartMapping({ id: tx.actor.userId, email: tx.actor.email }, args.groupId, { organisationId: args.organisationId, maps: args.maps });
      const sent = new Set((Array.isArray(args.maps) ? args.maps : []).map((map) => String((map as { accountId?: unknown }).accountId)));
      return {
        member: mapping.member,
        parent: mapping.parent,
        changed: mapping.accounts.filter((account) => sent.has(account.id)),
        toLookAtCount: mapping.accounts.filter((account) => account.stale || (account.mappedTo === null && account.sameCode === null && !account.archived)).length,
      };
    },
  },
  {
    name: "create_fixed_asset_type",
    title: "Add a fixed asset type",
    level: "full",
    description: "Adds a fixed asset type (e.g. Computer equipment): its asset, accumulated depreciation and depreciation expense accounts, and default method and rate. Check list_fixed_asset_types first: names must be new.",
    inputSchema: schema({ ...TYPE_FIELDS, idempotencyKey: IDEMPOTENCY }, ["name", "assetAccountCode", "accumulatedDepreciationAccountCode", "depreciationExpenseAccountCode", "method"]),
    run: (tx, args, context) =>
      createFixedAssetType(tx, { ...pick(args, Object.keys(TYPE_FIELDS)), source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey) }),
  },
  {
    name: "update_fixed_asset_type",
    title: "Edit a fixed asset type",
    level: "full",
    description: "Edits a fixed asset type's name or default method and rate (for assets registered afterwards), or its accounts while it has no assets (not archive it).",
    inputSchema: schema({ typeId: ID("fixed asset type (list_fixed_asset_types)"), ...TYPE_FIELDS }, ["typeId"]),
    run: (tx, args) => updateFixedAssetType(tx, args.typeId, pick(args, Object.keys(TYPE_FIELDS))),
  },
  {
    name: "register_fixed_asset",
    title: "Register a fixed asset",
    level: "full",
    description:
      "Adds an asset to the fixed asset register, optionally with its taxDetails (including Investment Boost). Posts nothing (its cost is already in the books). Sent again with the same idempotencyKey, nothing changes.",
    inputSchema: schema({ ...ASSET_FIELDS, taxDetails: TAX_DETAILS, idempotencyKey: IDEMPOTENCY }, ["name", "typeId", "purchaseDate", "cost"]),
    async run(tx, args, context) {
      const result = await createFixedAsset(tx, { ...pick(args, Object.keys(ASSET_FIELDS)), source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey) });
      if (args.taxDetails !== undefined && result.created) {
        const saved = await saveTaxDetails(tx, context, result.asset.id, args.taxDetails, 0);
        return { ...result, asset: { ...result.asset, taxDetails: saved.details }, taxYear: saved.year };
      }
      return { ...result, asset: withTax(result.asset, await taxDetailsFor(tx, context, [result.asset.id])) };
    },
  },
  {
    name: "update_fixed_asset",
    title: "Edit a fixed asset",
    level: "full",
    description:
      "Edits a registered asset's details or depreciation settings (not dispose of or archive it), and its taxDetails (including Investment Boost; send taxDetails.version from get_fixed_asset). Tax details can change after depreciation has run; the other settings can't.",
    inputSchema: schema({ assetId: ID("fixed asset"), ...ASSET_FIELDS, taxDetails: TAX_DETAILS }, ["assetId"]),
    async run(tx, args, context) {
      const fields = pick(args, Object.keys(ASSET_FIELDS));
      const asset = Object.keys(fields).length > 0 || args.taxDetails === undefined ? await updateFixedAsset(tx, args.assetId, fields) : await getFixedAsset(tx, args.assetId);
      if (args.taxDetails === undefined) return withTax(asset, await taxDetailsFor(tx, context, [asset.id]));
      const tax = args.taxDetails as Record<string, unknown> | null;
      const saved = await saveTaxDetails(tx, context, asset.id, args.taxDetails, typeof tax === "object" && tax !== null ? tax.version : undefined);
      return { ...(await getFixedAsset(tx, asset.id)), ...taxAnswer(saved) };
    },
  },
  {
    name: "run_depreciation",
    title: "Run depreciation",
    level: "full",
    description: "Posts depreciation for every registered asset up to a month end (check preview_depreciation first). Refused in a locked period.",
    inputSchema: schema({ periodEnd: { ...DATE, description: "A month end." }, idempotencyKey: IDEMPOTENCY }, ["periodEnd"]),
    run: (tx, args, context) => runDepreciation(tx, { source: context.source, idempotencyKey: idempotencyKey(args.idempotencyKey), periodEnd: args.periodEnd }),
  },
];
