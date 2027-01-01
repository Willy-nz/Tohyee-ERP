import { listDashboards } from "@/lib/analytics/dashboards";
import { crmEnabled } from "@/lib/organisations/crm-switch";
import { todayIsoDate } from "@/lib/dates";
import type { OrgTx } from "@/lib/db/org-transaction";
import { requireOneOf } from "@/lib/validation";
import { SEARCH_FILTERS, type SearchFilter, type SearchGroup, type SearchKind, type SearchRecord, type SearchResponse } from "./types";

const PER_KIND = 5;
/** Searches start from two characters; one letter matches almost everything. */
const MIN_QUERY = 2;
const day = (column: string) => `to_char(${column}, 'FMDD Mon YYYY')`;
const money = (column: string) => `to_char(${column}, 'FM999,999,999,990.00')`;
const status = (column: string) => `initcap(replace(${column}, '_', ' '))`;
const DASHBOARDS_HREF = "/analytics";
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"] as const;

function escapeLike(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");
}

function amountTerm(query: string): string | null {
  const cleaned = query.replaceAll(",", "").trim();
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  return cleaned;
}

/**
 * The days a search could mean: "2026-10-04", "4 Oct 2026", or "4 Oct", which
 * is this year's and last year's, so that last October is still found in
 * January. Empty when it isn't a day.
 */
export function dateTerms(query: string, today: string): string[] {
  const trimmed = query.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return [trimmed];
  const match = /^(\d{1,2})\s+([A-Za-z]{3,9})(?:\s+(\d{4}))?$/.exec(trimmed);
  if (!match) return [];
  const day = Number(match[1]);
  const month = MONTHS.findIndex((name) => name === match[2].slice(0, 3).toLowerCase());
  if (month < 0) return [];
  const thisYear = Number(today.slice(0, 4));
  const years = match[3] ? [Number(match[3])] : [thisYear, thisYear - 1];
  return years
    .map((year) => `${String(year).padStart(4, "0")}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`)
    .filter((date) => {
      const real = new Date(`${date}T00:00:00Z`);
      return !Number.isNaN(real.getTime()) && real.toISOString().slice(0, 10) === date;
    });
}

function splitPrefix(query: string): { query: string; forcedFilter: SearchFilter | null } {
  const trimmed = query.trim();
  const lower = trimmed.toLowerCase();
  const prefixes: Array<{ starts: string[]; filter: SearchFilter }> = [
    { starts: ["c:", "contact "], filter: "contacts" },
    { starts: ["inv ", "invoice "], filter: "sales" },
    { starts: ["bill "], filter: "purchases" },
  ];
  for (const prefix of prefixes) {
    for (const start of prefix.starts) {
      if (lower.startsWith(start)) {
        return { query: trimmed.slice(start.length).trim(), forcedFilter: prefix.filter };
      }
    }
  }
  return { query: trimmed, forcedFilter: null };
}

type SearchInput = {
  query: string;
  filter: unknown;
  onlyDashboards: boolean;
  userId: string | null;
  /** A sales rep or manager: CRM records only, and only the opportunities of these owners. */
  salesOwners?: string[];
  /** A sales manager also finds unassigned leads. */
  salesManager?: boolean;
};

function whereParts(
  textColumns: string[],
  query: string,
  amountColumn: string | null,
  dateColumn: string | null,
): { sql: string; params: unknown[] } {
  const params: unknown[] = [];
  const words = query
    .toLowerCase()
    .split(/\s+/)
    .map((word) => word.trim())
    .filter(Boolean);
  const textConditions: string[] = [];
  for (const word of words) {
    params.push(`%${escapeLike(word)}%`);
    textConditions.push(`lower(concat_ws(' ', ${textColumns.join(", ")})) like $${params.length} escape '\\'`);
  }
  const matchers: string[] = [];
  if (textConditions.length > 0) {
    matchers.push(`(${textConditions.join(" and ")})`);
  }
  const amount = amountTerm(query);
  if (amountColumn && amount) {
    params.push(amount);
    matchers.push(`${amountColumn} = $${params.length}::numeric`);
  }
  const dates = dateTerms(query, todayIsoDate());
  if (dateColumn && dates.length > 0) {
    params.push(dates);
    matchers.push(`${dateColumn} = any($${params.length}::date[])`);
  }
  if (matchers.length === 0) return { sql: "true", params };
  return { sql: `(${matchers.join(" or ")})`, params };
}

async function queryRecords(
  tx: OrgTx,
  kind: SearchKind,
  label: string,
  sql: string,
  params: unknown[],
): Promise<SearchGroup> {
  const found = await tx.query<{ title: string; subtitle: string; status: string | null; href: string }>(sql, params);
  return {
    key: kind,
    label,
    records: found.rows.map((row) => ({ kind, title: row.title, subtitle: row.subtitle, status: row.status, href: row.href })),
  };
}

export async function searchEverything(tx: OrgTx, input: SearchInput): Promise<SearchResponse> {
  const requested = requireOneOf(input.filter, "kind", SEARCH_FILTERS);
  const withPrefix = splitPrefix(input.query);
  const query = withPrefix.query;
  const filter = withPrefix.forcedFilter ?? requested;
  if (query.length < MIN_QUERY) return { query, filter, groups: [] };
  if (input.onlyDashboards) {
    const dashboards = await listDashboards(tx, { userId: input.userId, reportViewer: true });
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const records = dashboards
      .filter((dashboard) => words.every((word) => dashboard.name.toLowerCase().includes(word)))
      .slice(0, PER_KIND)
      .map<SearchRecord>((dashboard) => ({
        kind: "dashboard",
        title: dashboard.name,
        subtitle: "Analytics dashboard",
        status: null,
        href: DASHBOARDS_HREF,
      }));
    return { query, filter, groups: [{ key: "dashboard", label: "Reports", records }] };
  }

  const groups: SearchGroup[] = [];
  const crmOn = await crmEnabled(tx);
  const sales = input.salesOwners !== undefined;
  const include = (name: SearchFilter) => (sales ? name === "crm" && (filter === "all" || filter === "crm") : filter === "all" || filter === name);

  if (include("contacts")) {
    const where = whereParts(["c.name", "coalesce(c.email, '')", "coalesce(c.phone, '')"], query, null, null);
    groups.push(
      await queryRecords(
        tx,
        "contact",
        "Contacts",
        `select c.name as title,
                concat_ws(' · ', case when c.is_customer and c.is_supplier then 'Customer and supplier'
                                     when c.is_customer then 'Customer'
                                     when c.is_supplier then 'Supplier'
                                     else 'Prospect' end, c.email, c.phone) as subtitle,
                null::text as status,
                '/operations/contacts' as href
           from contacts c
          where not c.is_archived and ${where.sql}
          order by c.id desc
          limit ${PER_KIND}`,
        where.params,
      ),
    );
  }

  if (include("sales")) {
    const invoiceWhere = whereParts(["i.invoice_number", "coalesce(i.reference, '')", "c.name", "coalesce(c.email, '')", "coalesce(c.phone, '')"], query, "i.total", "i.invoice_date");
    groups.push(
      await queryRecords(
        tx,
        "invoice",
        "Invoices",
        `select coalesce(i.invoice_number, concat('Draft invoice #', i.id::text)) as title,
                concat_ws(' · ', ${day("i.invoice_date")}, ${money("i.total")}, c.name) as subtitle,
                ${status("i.status")} as status,
                '/operations/invoices/' || i.id::text as href
           from sales_invoices i
           join contacts c on c.id = i.contact_id
          where ${invoiceWhere.sql}
          order by i.invoice_date desc, i.id desc
          limit ${PER_KIND}`,
        invoiceWhere.params,
      ),
    );
    const creditWhere = whereParts(["coalesce(n.credit_note_number, '')", "coalesce(n.reference, '')", "c.name", "coalesce(c.email, '')", "coalesce(c.phone, '')"], query, "n.total", "n.credit_note_date");
    groups.push(
      await queryRecords(
        tx,
        "sales_credit_note",
        "Sales credit notes",
        `select coalesce(n.credit_note_number, concat('Draft credit note #', n.id::text)) as title,
                concat_ws(' · ', ${day("n.credit_note_date")}, ${money("n.total")}, c.name) as subtitle,
                ${status("n.status")} as status,
                '/operations/credit-notes/' || n.id::text as href
           from sales_credit_notes n
           join contacts c on c.id = n.contact_id
          where ${creditWhere.sql}
          order by n.credit_note_date desc, n.id desc
          limit ${PER_KIND}`,
        creditWhere.params,
      ),
    );
    const quoteWhere = whereParts(["coalesce(q.quote_number, '')", "coalesce(q.reference, '')", "c.name", "coalesce(c.email, '')", "coalesce(c.phone, '')"], query, "q.total", "q.quote_date");
    groups.push(
      await queryRecords(
        tx,
        "quote",
        "Quotes",
        `select coalesce(q.quote_number, concat('Draft quote #', q.id::text)) as title,
                concat_ws(' · ', ${day("q.quote_date")}, ${money("q.total")}, c.name) as subtitle,
                ${status("q.status")} as status,
                '/operations/quotes/' || q.id::text as href
           from quotes q
           join contacts c on c.id = q.contact_id
          where ${quoteWhere.sql}
          order by q.quote_date desc, q.id desc
          limit ${PER_KIND}`,
        quoteWhere.params,
      ),
    );
    const salesOrderWhere = whereParts(["coalesce(s.so_number, '')", "coalesce(s.reference, '')", "c.name", "coalesce(c.email, '')", "coalesce(c.phone, '')"], query, "s.total", "s.order_date");
    groups.push(
      await queryRecords(
        tx,
        "sales_order",
        "Sales orders",
        `select coalesce(s.so_number, concat('Draft sales order #', s.id::text)) as title,
                concat_ws(' · ', ${day("s.order_date")}, ${money("s.total")}, c.name) as subtitle,
                ${status("s.status")} as status,
                '/operations/sales-orders/' || s.id::text as href
           from sales_orders s
           join contacts c on c.id = s.contact_id
          where ${salesOrderWhere.sql}
          order by s.order_date desc, s.id desc
          limit ${PER_KIND}`,
        salesOrderWhere.params,
      ),
    );
  }

  if (include("purchases")) {
    const billWhere = whereParts(["b.supplier_invoice_number", "c.name", "coalesce(c.email, '')", "coalesce(c.phone, '')"], query, "b.total", "b.bill_date");
    groups.push(
      await queryRecords(
        tx,
        "bill",
        "Bills",
        `select b.supplier_invoice_number as title,
                concat_ws(' · ', ${day("b.bill_date")}, ${money("b.total")}, c.name) as subtitle,
                ${status("b.status")} as status,
                '/operations/bills/' || b.id::text as href
           from bills b
           join contacts c on c.id = b.contact_id
          where ${billWhere.sql}
          order by b.bill_date desc, b.id desc
          limit ${PER_KIND}`,
        billWhere.params,
      ),
    );
    const supplierCreditWhere = whereParts(["s.supplier_credit_note_number", "coalesce(s.reference, '')", "c.name", "coalesce(c.email, '')", "coalesce(c.phone, '')"], query, "s.total", "s.credit_note_date");
    groups.push(
      await queryRecords(
        tx,
        "supplier_credit_note",
        "Supplier credit notes",
        `select s.supplier_credit_note_number as title,
                concat_ws(' · ', ${day("s.credit_note_date")}, ${money("s.total")}, c.name) as subtitle,
                ${status("s.status")} as status,
                '/operations/supplier-credit-notes/' || s.id::text as href
           from supplier_credit_notes s
           join contacts c on c.id = s.contact_id
          where ${supplierCreditWhere.sql}
          order by s.credit_note_date desc, s.id desc
          limit ${PER_KIND}`,
        supplierCreditWhere.params,
      ),
    );
    const purchaseOrderWhere = whereParts(["coalesce(p.po_number, '')", "coalesce(p.reference, '')", "c.name", "coalesce(c.email, '')", "coalesce(c.phone, '')"], query, "p.total", "p.order_date");
    groups.push(
      await queryRecords(
        tx,
        "purchase_order",
        "Purchase orders",
        `select coalesce(p.po_number, concat('Draft purchase order #', p.id::text)) as title,
                concat_ws(' · ', ${day("p.order_date")}, ${money("p.total")}, c.name) as subtitle,
                ${status("p.status")} as status,
                '/operations/purchase-orders/' || p.id::text as href
           from purchase_orders p
           join contacts c on c.id = p.contact_id
          where ${purchaseOrderWhere.sql}
          order by p.order_date desc, p.id desc
          limit ${PER_KIND}`,
        purchaseOrderWhere.params,
      ),
    );
  }

  if (include("banking")) {
    const customerPaymentWhere = whereParts(["coalesce(p.reference, '')", "c.name", "a.name", "a.code"], query, "p.amount", "p.payment_date");
    groups.push(
      await queryRecords(
        tx,
        "customer_payment",
        "Customer payments",
        `select coalesce(p.reference, concat('Payment #', p.id::text)) as title,
                concat_ws(' · ', ${day("p.payment_date")}, ${money("p.amount")}, c.name) as subtitle,
                ${status("p.status")} as status,
                '/operations/customer-payments/' || p.id::text as href
           from customer_payment_batches p
           join contacts c on c.id = p.contact_id
           join accounts a on a.id = p.bank_account_id
          where ${customerPaymentWhere.sql}
          order by p.payment_date desc, p.id desc
          limit ${PER_KIND}`,
        customerPaymentWhere.params,
      ),
    );
    const supplierPaymentWhere = whereParts(["coalesce(p.reference, '')", "c.name", "a.name", "a.code"], query, "p.amount", "p.payment_date");
    groups.push(
      await queryRecords(
        tx,
        "supplier_payment",
        "Supplier payments",
        `select coalesce(p.reference, concat('Payment #', p.id::text)) as title,
                concat_ws(' · ', ${day("p.payment_date")}, ${money("p.amount")}, c.name) as subtitle,
                ${status("p.status")} as status,
                '/operations/supplier-payments/' || p.id::text as href
           from supplier_payment_batches p
           join contacts c on c.id = p.contact_id
           join accounts a on a.id = p.bank_account_id
          where ${supplierPaymentWhere.sql}
          order by p.payment_date desc, p.id desc
          limit ${PER_KIND}`,
        supplierPaymentWhere.params,
      ),
    );
    const bankLineWhere = whereParts(["s.description", "coalesce(s.payee, '')", "coalesce(s.reference, '')", "a.name", "a.code"], query, "abs(s.amount)", "s.line_date");
    groups.push(
      await queryRecords(
        tx,
        "bank_statement_line",
        "Bank statement lines",
        `select s.description as title,
                concat_ws(' · ', ${day("s.line_date")}, ${money("abs(s.amount)")}, a.name) as subtitle,
                ${status("s.status")} as status,
                '/operations/bank-accounts/' || s.account_id::text as href
           from bank_statement_lines s
           join accounts a on a.id = s.account_id
          where s.status <> 'deleted' and ${bankLineWhere.sql}
          order by s.line_date desc, s.id desc
          limit ${PER_KIND}`,
        bankLineWhere.params,
      ),
    );
  }

  if (include("accounts")) {
    const journalWhere = whereParts(["j.reference", "coalesce(j.description, '')"], query, "j.total_debit", "j.posting_date");
    groups.push(
      await queryRecords(
        tx,
        "journal",
        "Manual journals",
        `select j.reference as title,
                concat_ws(' · ', ${day("j.posting_date")}, ${money("j.total_debit")}, coalesce(j.description, 'Manual journal')) as subtitle,
                null::text as status,
                '/operations/ledger-journals' as href
           from ledger_journals j
          where j.origin in ('manual', 'correction') and ${journalWhere.sql}
          order by j.posting_date desc, j.id desc
          limit ${PER_KIND}`,
        journalWhere.params,
      ),
    );
    const itemWhere = whereParts(["i.code", "i.name", "coalesce(i.description, '')"], query, null, null);
    groups.push(
      await queryRecords(
        tx,
        "item",
        "Items",
        `select concat(i.code, ' · ', i.name) as title,
                coalesce(i.description, i.item_type) as subtitle,
                case when i.is_active then 'Active' else 'Archived' end as status,
                '/operations/items' as href
           from items i
          where ${itemWhere.sql}
          order by i.id desc
          limit ${PER_KIND}`,
        itemWhere.params,
      ),
    );
    const accountWhere = whereParts(["a.code", "a.name", "coalesce(a.description, '')"], query, null, null);
    groups.push(
      await queryRecords(
        tx,
        "account",
        "Accounts",
        `select concat(a.code, ' · ', a.name) as title,
                a.account_type as subtitle,
                case when a.is_active then 'Active' else 'Archived' end as status,
                '/operations/accounts' as href
           from accounts a
          where ${accountWhere.sql}
          order by a.id desc
          limit ${PER_KIND}`,
        accountWhere.params,
      ),
    );
    const fixedAssetWhere = whereParts(["f.asset_number", "f.name", "coalesce(f.description, '')"], query, "f.cost", "f.purchase_date");
    groups.push(
      await queryRecords(
        tx,
        "fixed_asset",
        "Fixed assets",
        `select concat(f.asset_number, ' · ', f.name) as title,
                concat_ws(' · ', ${day("f.purchase_date")}, ${money("f.cost")}) as subtitle,
                ${status("f.status")} as status,
                '/operations/fixed-assets/' || f.id::text as href
           from fixed_assets f
          where ${fixedAssetWhere.sql}
          order by f.purchase_date desc, f.id desc
          limit ${PER_KIND}`,
        fixedAssetWhere.params,
      ),
    );
  }

  if (crmOn && include("crm")) {
    // With "All", companies are already in Contacts (the same records); a sales role has no Contacts group.
    if (filter === "crm" || sales) {
    const companyWhere = whereParts(["c.name", "coalesce(c.email, '')", "coalesce(c.phone, '')"], query, null, null);
    groups.push(
      await queryRecords(
        tx,
        "crm_company",
        "CRM companies",
        `select c.name as title,
                concat_ws(' · ', c.email, c.phone) as subtitle,
                null::text as status,
                '/crm/companies/' || c.id::text as href
           from contacts c
          where not c.is_archived and ${companyWhere.sql}
          order by c.id desc
          limit ${PER_KIND}`,
        companyWhere.params,
      ),
    );
    }
    const personWhere = whereParts(["p.first_name", "coalesce(p.last_name, '')", "coalesce(p.email, '')", "coalesce(p.phone, '')"], query, null, null);
    groups.push(
      await queryRecords(
        tx,
        "crm_person",
        "CRM people",
        `select concat_ws(' ', p.first_name, p.last_name) as title,
                concat_ws(' · ', c.name, p.email, p.phone) as subtitle,
                null::text as status,
                '/crm/people/' || p.id::text as href
           from crm_people p
           left join contacts c on c.id = p.contact_id
          where not p.is_archived and ${personWhere.sql}
          order by p.id desc
          limit ${PER_KIND}`,
        personWhere.params,
      ),
    );
    const opportunityWhere = whereParts(["o.name", "c.name"], query, "o.amount", "o.close_date");
    if (input.salesOwners) {
      opportunityWhere.params.push(input.salesOwners);
      opportunityWhere.sql = `(${opportunityWhere.sql}) and o.owner_user_id = any($${opportunityWhere.params.length}::text[])`;
    }
    groups.push(
      await queryRecords(
        tx,
        "crm_opportunity",
        "CRM opportunities",
        `select o.name as title,
                concat_ws(' · ', c.name, ${day("o.close_date")}, ${money("o.amount")}) as subtitle,
                ${status("o.stage")} as status,
                '/crm/opportunities/' || o.id::text as href
           from crm_opportunities o
           join contacts c on c.id = o.contact_id
          where ${opportunityWhere.sql}
          order by coalesce(o.close_date, '1900-01-01'::date) desc, o.id desc
          limit ${PER_KIND}`,
        opportunityWhere.params,
      ),
    );
  }

  if (crmOn && include("crm")) {
    // Leads: a sales rep's own; a manager's, their teams' and unassigned ones.
    const leadWhere = whereParts(["coalesce(l.first_name, '')", "coalesce(l.last_name, '')", "coalesce(l.company_name, '')", "coalesce(l.email, '')", "coalesce(l.phone, '')"], query, null, null);
    if (input.salesOwners) {
      leadWhere.params.push(input.salesOwners);
      leadWhere.sql = `(${leadWhere.sql}) and (l.owner_user_id = any($${leadWhere.params.length}::text[])${input.salesManager ? " or l.owner_user_id is null" : ""})`;
    }
    groups.push(
      await queryRecords(
        tx,
        "crm_lead",
        "CRM leads",
        `select coalesce(nullif(concat_ws(' ', l.first_name, l.last_name), ''), l.company_name, l.email) as title,
                concat_ws(' · ', l.company_name, l.email, l.phone) as subtitle,
                l.status as status,
                '/crm/leads/' || l.id::text as href
           from crm_leads l
          where ${leadWhere.sql}
          order by l.id desc
          limit ${PER_KIND}`,
        leadWhere.params,
      ),
    );
  }

  return { query, filter, groups: groups.filter((group) => group.records.length > 0) };
}
