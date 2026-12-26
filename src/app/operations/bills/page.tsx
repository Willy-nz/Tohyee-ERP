"use client";

import { DocumentToolbar, useDocumentList } from "@/components/document-list-controls";
import { DocumentPhoneRows, phoneRowStyles } from "@/components/document-phone-rows";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { BillStatusBadge } from "@/components/bills/bill-editor";
import { Money, RequireOrganisation, OrganisationActions } from "@/components/books";
import { CustomValueCell, listColumns, useCustomFields } from "@/components/custom-fields";
import { useApiData } from "@/components/hooks";
import { ListSearch } from "@/components/list-search";
import { type ListSortState, SortableHeading, sortQuery } from "@/components/list-sort";
import { PaidStatusBadge } from "@/components/invoices/invoice-editor";
import { Button, Empty, Notice, Page, PageHeader, ui } from "@/components/ui";
import type { BillStatus, BillSummary } from "@/lib/bills/service";
import { api, errorMessage } from "@/lib/client/api";
import { formatDate } from "@/lib/format";
import { savedSearchFromList } from "@/lib/saved-searches/from-list";

type BillPage = { bills: BillSummary[]; nextBeforeId: string | null; nextOffset: number | null };

type Filter = { slug: string; label: string; status: BillStatus | null; awaitingPayment: boolean; empty: string };

const FILTERS: Filter[] = [
  { slug: "all", label: "All", status: null, awaitingPayment: false, empty: "No bills yet." },
  { slug: "drafts", label: "Drafts", status: "draft", awaitingPayment: false, empty: "No draft bills." },
  { slug: "approved", label: "Approved", status: "approved", awaitingPayment: false, empty: "No approved bills." },
  { slug: "awaiting", label: "Awaiting payment", status: null, awaitingPayment: true, empty: "No approved bills are awaiting payment." },
  { slug: "voided", label: "Voided", status: "voided", awaitingPayment: false, empty: "No voided bills." },
];

/** Which count belongs on which tab. */
const COUNT_KEYS: Record<string, string> = { all: "all", drafts: "draft", approved: "approved", awaiting: "awaitingPayment", voided: "voided" };

function BillList({ organisationId, filter, search, visible, sort, onSort }: { organisationId: string; filter: Filter; search: string; visible: (name: string) => boolean; sort: ListSortState; onSort: (next: ListSortState) => void }) {
  const { status } = filter;
  const awaitingPayment = filter.awaitingPayment ? "true" : null;
  const list = useApiData<BillPage>("/api/bills", { organisationId, status, awaitingPayment, search: search || null, ...sortQuery(sort) });
  const columns = listColumns(useCustomFields(organisationId).data, "document", ["bill"]);
  const [more, setMore] = useState<BillPage | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);

  const bills = [...(list.data?.bills ?? []), ...(more?.bills ?? [])];
  const nextBeforeId = more ? more.nextBeforeId : (list.data?.nextBeforeId ?? null);
  // A sorted list pages by position instead of from the last id.
  const nextOffset = more ? more.nextOffset : (list.data?.nextOffset ?? null);

  async function loadMore() {
    if (loadingMore || (!nextBeforeId && nextOffset === null)) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await api<BillPage>("/api/bills", {
        query: { organisationId, status, awaitingPayment, search: search || null, beforeId: nextBeforeId, ...sortQuery(sort), offset: nextOffset },
      });
      setMore((current) => ({ bills: [...(current?.bills ?? []), ...page.bills], nextBeforeId: page.nextBeforeId, nextOffset: page.nextOffset }));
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
  if (bills.length === 0) {
    return <Empty>{search ? `No bills match “${search}”.` : filter.empty}</Empty>;
  }
  return (
    <>
      {moreError ? <Notice tone="error">{moreError}</Notice> : null}
      <DocumentPhoneRows
        sort={sort}
        onSort={onSort}
        rows={bills.map((bill) => ({
          id: bill.id,
          href: `/operations/bills/${bill.id}`,
          name: bill.contactName,
          number: bill.supplierInvoiceNumber ?? "(no number yet)",
          due: bill.dueDate,
          total: bill.total,
          status: bill.paidStatus ? <PaidStatusBadge status={bill.paidStatus} /> : <BillStatusBadge status={bill.status} />,
        }))}
      />
      <div className={`${ui.tableWrap} ${phoneRowStyles.notOnPhone}`}>
        <table className={ui.table}>
          <thead>
            <tr>
              <SortableHeading column="number" label="Supplier's invoice number" sort={sort} onSort={onSort} />
              <SortableHeading column="contact" label="Supplier" sort={sort} onSort={onSort} />
              {visible("Date") ? <SortableHeading column="date" label="Date" sort={sort} onSort={onSort} /> : null}
              {visible("Due") ? <SortableHeading column="due" label="Due" sort={sort} onSort={onSort} /> : null}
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
            {bills.map((bill) => (
              <tr key={bill.id}>
                <td>
                  <Link href={`/operations/bills/${bill.id}`}>{bill.supplierInvoiceNumber ?? "(no number yet)"}</Link>
                </td>
                <td>{bill.contactName}</td>
                {visible("Date") ? <td>{formatDate(bill.billDate)}</td> : null}
                {visible("Due") ? <td>{formatDate(bill.dueDate)}</td> : null}
                {visible("Custom fields") && columns.map((field) => (
                  <CustomValueCell key={field.id} field={field} values={bill.customFields} />
                ))}
                <td>
                  <BillStatusBadge status={bill.status} />
                </td>
                {visible("Payment") ? <td>{bill.paidStatus ? <PaidStatusBadge status={bill.paidStatus} /> : null}</td> : null}
                <td className={ui.num}>
                  <Money value={bill.total} />
                </td>
                <td className={ui.num}>{bill.amountDue !== null ? <Money value={bill.amountDue} /> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {nextBeforeId || nextOffset !== null ? (
        <div>
          <Button variant="secondary" disabled={loadingMore} onClick={() => void loadMore()}>
            Load older bills
          </Button>
        </div>
      ) : null}
    </>
  );
}

function Bills({ organisationId }: { organisationId: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const { controls, visible } = useDocumentList(organisationId, "bills");
  // The list shown is in the address (?show=), so the menus can open "Awaiting payment".
  const filter = FILTERS.find((entry) => entry.slug === params.get("show")) ?? FILTERS[0];
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<ListSortState>(null);
  const counts = useApiData<Record<string, number>>("/api/bills/counts", { organisationId }).data;
  return (
    <div className={ui.listSection}>
      <div className={ui.tabs} role="group" aria-label="Bill status">
        {FILTERS.map((entry) => (
          <button
            key={entry.label}
            type="button"
            aria-pressed={filter === entry}
            className={`${ui.tab} ${filter === entry ? ui.tabActive : ""}`}
            onClick={() => router.replace(entry.slug === "all" ? "/operations/bills" : `/operations/bills?show=${entry.slug}`, { scroll: false })}
          >
            {entry.label}
            {counts ? <span className={ui.tabCount}> {counts[COUNT_KEYS[entry.slug]] ?? 0}</span> : null}
          </button>
        ))}
      </div>
      <DocumentToolbar columns={controls} save={<Link href={savedSearchFromList("bill", { status: filter.status, awaitingPayment: filter.awaitingPayment, sort, search })}>Save this view</Link>}>
        <ListSearch label="Search bills" placeholder="Supplier or their invoice number" onSearch={setSearch} />
      </DocumentToolbar>
      <BillList visible={visible} key={`${organisationId}:${filter.label}:${search}:${sort?.column}:${sort?.direction}`} organisationId={organisationId} filter={filter} search={search} sort={sort} onSort={setSort} />
    </div>
  );
}

export default function BillsPage() {
  const router = useRouter();
  return (
    <Page>
      <PageHeader title="Bills" actions={<OrganisationActions>{({ can }) => <>
          <Button variant="secondary" onClick={() => router.push("/operations/bills/inbox")}>
            Bills inbox
          </Button>
          {can("bookkeeper") ? <Button onClick={() => router.push("/operations/bills/new")}>New bill</Button> : null}
        </>}</OrganisationActions>} />
      <Suspense fallback={null}>
        <RequireOrganisation>{(organisationId) => <Bills key={organisationId} organisationId={organisationId} />}</RequireOrganisation>
      </Suspense>
    </Page>
  );
}
