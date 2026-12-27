"use client";

import { DocumentToolbar, useDocumentList } from "@/components/document-list-controls";
import { DocumentPhoneRows, phoneRowStyles } from "@/components/document-phone-rows";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Money, RequireOrganisation, OrganisationActions } from "@/components/books";
import { CustomValueCell, listColumns, useCustomFields } from "@/components/custom-fields";
import { useApiData } from "@/components/hooks";
import { ListSearch } from "@/components/list-search";
import { type ListSortState, SortableHeading, sortQuery } from "@/components/list-sort";
import { useHomeSummary } from "@/components/home/home";
import { useSalespeople } from "@/components/salespeople";
import { InvoiceStatusBadge, PaidStatusBadge } from "@/components/invoices/invoice-editor";
import { Button, Empty, Notice, Page, PageHeader, ui } from "@/components/ui";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate } from "@/lib/format";
import type { InvoiceStatus, InvoiceSummary } from "@/lib/invoices/service";
import { savedSearchFromList } from "@/lib/saved-searches/from-list";

type InvoicePage = { invoices: InvoiceSummary[]; nextBeforeId: string | null; nextOffset: number | null };

type Filter = { slug: string; label: string; status: InvoiceStatus | null; awaitingPayment: boolean; empty: string };

const FILTERS: Filter[] = [
  { slug: "all", label: "All", status: null, awaitingPayment: false, empty: "No invoices yet." },
  { slug: "drafts", label: "Drafts", status: "draft", awaitingPayment: false, empty: "No draft invoices." },
  { slug: "approved", label: "Approved", status: "approved", awaitingPayment: false, empty: "No approved invoices." },
  { slug: "awaiting", label: "Awaiting payment", status: null, awaitingPayment: true, empty: "No approved invoices are awaiting payment." },
  { slug: "voided", label: "Voided", status: "voided", awaitingPayment: false, empty: "No voided invoices." },
];

/** Which count belongs on which tab. */
const COUNT_KEYS: Record<string, string> = { all: "all", drafts: "draft", approved: "approved", awaiting: "awaitingPayment", voided: "voided" };

function InvoiceList({ organisationId, filter, search, visible, sort, onSort }: { organisationId: string; filter: Filter; search: string; visible: (name: string) => boolean; sort: ListSortState; onSort: (next: ListSortState) => void }) {
  const { status } = filter;
  const awaitingPayment = filter.awaitingPayment ? "true" : null;
  const list = useApiData<InvoicePage>("/api/invoices", { organisationId, status, awaitingPayment, search: search || null, ...sortQuery(sort) });
  // The salesperson column shows while advanced features are on (SR1).
  const showSalesperson = useSalespeople(organisationId).data?.advancedFeatures ?? false;
  const columns = listColumns(useCustomFields(organisationId).data, "document", ["invoice"]);
  const [more, setMore] = useState<InvoicePage | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);

  const invoices = [...(list.data?.invoices ?? []), ...(more?.invoices ?? [])];
  const nextBeforeId = more ? more.nextBeforeId : (list.data?.nextBeforeId ?? null);
  // A sorted list pages by position instead of from the last id.
  const nextOffset = more ? more.nextOffset : (list.data?.nextOffset ?? null);

  async function loadMore() {
    if (loadingMore || (!nextBeforeId && nextOffset === null)) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await api<InvoicePage>("/api/invoices", {
        query: { organisationId, status, awaitingPayment, search: search || null, beforeId: nextBeforeId, ...sortQuery(sort), offset: nextOffset },
      });
      setMore((current) => ({ invoices: [...(current?.invoices ?? []), ...page.invoices], nextBeforeId: page.nextBeforeId, nextOffset: page.nextOffset }));
    } catch (caught) {
      setMoreError(errorMessage(caught));
    } finally {
      setLoadingMore(false);
    }
  }

  if (list.error) {
    return <Notice tone="error">{list.error}</Notice>;
  }
  if (!list.data) {
    return <p className={ui.muted}>Loading…</p>;
  }
  if (invoices.length === 0) {
    return <Empty>{search ? `No invoices match “${search}”.` : filter.empty}</Empty>;
  }
  return (
    <>
      {moreError ? <Notice tone="error">{moreError}</Notice> : null}
      <DocumentPhoneRows
        sort={sort}
        onSort={onSort}
        rows={invoices.map((invoice) => ({
          id: invoice.id,
          href: `/operations/invoices/${invoice.id}`,
          name: invoice.contactName,
          number: invoice.invoiceNumber ?? `Draft #${invoice.id}`,
          due: invoice.dueDate,
          total: invoice.total,
          status: invoice.paidStatus ? <PaidStatusBadge status={invoice.paidStatus} /> : <InvoiceStatusBadge status={invoice.status} />,
        }))}
      />
      <div className={`${ui.tableWrap} ${phoneRowStyles.notOnPhone}`}>
        <table className={ui.table}>
          <thead>
            <tr>
              <SortableHeading column="number" label="Number" sort={sort} onSort={onSort} />
              <SortableHeading column="contact" label="Customer" sort={sort} onSort={onSort} />
              {visible("Date") ? <SortableHeading column="date" label="Date" sort={sort} onSort={onSort} /> : null}
              {visible("Due") ? <SortableHeading column="due" label="Due" sort={sort} onSort={onSort} /> : null}
              {visible("Reference") ? <th>Reference</th> : null}
              {visible("Salesperson") && showSalesperson ? <th>Salesperson</th> : null}
              {visible("Custom fields") && columns.map((field) => (
                <th key={field.id}>{field.label}</th>
              ))}
              <th>Status</th>
              {visible("Payment") ? <th>Payment</th> : null}
              <SortableHeading column="total" label="Total" sort={sort} onSort={onSort} numeric />
              <th className={ui.num}>Amount due</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((invoice) => (
              <tr key={invoice.id}>
                <td>
                  <Link href={`/operations/invoices/${invoice.id}`}>{invoice.invoiceNumber ?? `Draft #${invoice.id}`}</Link>
                </td>
                <td>{invoice.contactName}</td>
                {visible("Date") ? <td>{formatDate(invoice.invoiceDate)}</td> : null}
                {visible("Due") ? <td>{formatDate(invoice.dueDate)}</td> : null}
                {visible("Reference") ? <td className={ui.muted}>{invoice.reference}</td> : null}
                {visible("Salesperson") && showSalesperson ? <td>{invoice.salespersonName ?? ""}</td> : null}
                {visible("Custom fields") && columns.map((field) => (
                  <CustomValueCell key={field.id} field={field} values={invoice.customFields} />
                ))}
                <td>
                  <InvoiceStatusBadge status={invoice.status} />
                </td>
                {visible("Payment") ? <td>{invoice.paidStatus ? <PaidStatusBadge status={invoice.paidStatus} /> : null}</td> : null}
                <td className={ui.num}>
                  <Money value={invoice.total} />
                </td>
                <td className={ui.num}>{invoice.amountDue !== null ? <Money value={invoice.amountDue} /> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {nextBeforeId || nextOffset !== null ? (
        <div>
          <Button variant="secondary" disabled={loadingMore} onClick={() => void loadMore()}>
            Load older invoices
          </Button>
        </div>
      ) : null}
    </>
  );
}

function Invoices({ organisationId }: { organisationId: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const { controls, visible } = useDocumentList(organisationId, "invoices");
  // The list shown is in the address (?show=), so the menus can open "Awaiting payment".
  const filter = FILTERS.find((entry) => entry.slug === params.get("show")) ?? FILTERS[0];
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<ListSortState>(null);
  const counts = useApiData<Record<string, number>>("/api/invoices/counts", { organisationId }).data;
  // What customers owe, on the Awaiting payment tab (the old Sales overview's figure).
  const owed = useHomeSummary(organisationId).data?.owedToYou ?? null;
  return (
    <div className={ui.listSection}>
      <div className={ui.tabs} role="group" aria-label="Invoice status">
        {FILTERS.map((entry) => (
          <button
            key={entry.label}
            type="button"
            aria-pressed={filter === entry}
            className={`${ui.tab} ${filter === entry ? ui.tabActive : ""}`}
            onClick={() => router.replace(entry.slug === "all" ? "/operations/invoices" : `/operations/invoices?show=${entry.slug}`, { scroll: false })}
          >
            {entry.label}
            {counts ? <span className={ui.tabCount}> {counts[COUNT_KEYS[entry.slug]] ?? 0}</span> : null}
            {entry.awaitingPayment && owed ? (
              <span className={ui.tabFigure}>
                {" "}
                <Money value={owed.total} />
              </span>
            ) : null}
          </button>
        ))}
      </div>
      <DocumentToolbar columns={controls} save={<Link href={savedSearchFromList("invoice", { status: filter.status, awaitingPayment: filter.awaitingPayment, sort, search })}>Save this view</Link>}>
        <ListSearch label="Search invoices" placeholder="Number, customer or reference" onSearch={setSearch} />
      </DocumentToolbar>
      <InvoiceList visible={visible} key={`${organisationId}:${filter.label}:${search}:${sort?.column}:${sort?.direction}`} organisationId={organisationId} filter={filter} search={search} sort={sort} onSort={setSort} />
    </div>
  );
}

export default function InvoicesPage() {
  const router = useRouter();
  return (
    <Page>
      <PageHeader title="Invoices" actions={<OrganisationActions>{({ can }) => can("bookkeeper") ? (
        <>
          <Button onClick={() => router.push("/operations/invoices/new")}>New invoice</Button>
          <Link className={`${ui.button} ${ui.secondary}`} href="/operations/repeating-invoices">Repeating invoices</Link>
          <Link className={`${ui.button} ${ui.secondary}`} href="/operations/credit-notes">Credit notes</Link>
          <Link className={`${ui.button} ${ui.secondary}`} href="/operations/customer-statements">Customer statements</Link>
        </>
      ) : null}</OrganisationActions>} />
      <Suspense fallback={null}>
        <RequireOrganisation>{(organisationId) => <Invoices key={organisationId} organisationId={organisationId} />}</RequireOrganisation>
      </Suspense>
    </Page>
  );
}
