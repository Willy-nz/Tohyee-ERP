"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Money } from "@/components/books";
import type { ListSortState } from "@/components/list-sort";
import { formatDate } from "@/lib/format";
import styles from "./document-phone-rows.module.css";

export { styles as phoneRowStyles };

const SORTS = [
  ["", "Newest first"],
  ["due asc", "Due first"],
  ["contact asc", "Name"],
  ["total desc", "Largest total"],
] as const;

export type DocumentPhoneRow = { id: string; href: string; name: string; number: string; due: string | null; total: string; status: ReactNode };

/**
 * Invoices or bills on a phone: who and how much, then the number, when it's
 * due and where it's up to. The table with every column takes over on wider
 * screens (`notOnPhone`); the stylesheet shows one or the other.
 */
export function DocumentPhoneRows({ rows, sort, onSort }: { rows: DocumentPhoneRow[]; sort: ListSortState; onSort: (next: ListSortState) => void }) {
  const chosen = sort ? `${sort.column} ${sort.direction}` : "";
  return (
    <div className={styles.phone}>
      <select
        className={styles.sort}
        aria-label="Sort"
        value={chosen}
        onChange={(event) => {
          const [column, direction] = event.target.value.split(" ");
          onSort(column ? { column, direction: direction === "desc" ? "desc" : "asc" } : null);
        }}
      >
        {SORTS.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
        {/* A column sorted by before the screen got narrow. */}
        {SORTS.some(([value]) => value === chosen) ? null : <option value={chosen}>Sorted by {sort?.column}</option>}
      </select>
      <ul className={styles.rows}>
        {rows.map((row) => (
          <li key={row.id}>
            <Link href={row.href} className={styles.row}>
              <span className={styles.name}>{row.name}</span>
              <span className={styles.total}>
                <Money value={row.total} />
              </span>
              <span className={styles.detail}>
                {row.number}
                {row.due ? ` · due ${formatDate(row.due)}` : ""}
              </span>
              <span className={styles.status}>{row.status}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
